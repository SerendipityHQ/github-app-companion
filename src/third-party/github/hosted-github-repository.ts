import type { ChangedFileInterface } from '../../push/changed-file.interface.ts';
import type {
    BranchMoveInterface,
    CommitToCreateInterface,
    HostedRepositoryInterface,
} from '../../push/hosted-repository.interface.ts';
import type { PublishedCommitInterface } from '../../push/published-commit.interface.ts';
import type { GitHubClient } from './github-client.ts';
import { GitHubRequestError } from './github-request.error.ts';
import type { RepositoryAddressInterface } from './repository-address.ts';

const NOT_FOUND = 404;

const UPDATE_REFS = `mutation ($input: UpdateRefsInput!) {
    updateRefs(input: $input) { clientMutationId }
}`;

interface RepositoryAnswerInterface {
    readonly node_id: string;
    readonly default_branch: string;
}

interface CommitAnswerInterface {
    readonly sha: string;
    readonly verification: { readonly verified: boolean; readonly reason: string };
}

export class HostedGitHubRepository implements HostedRepositoryInterface {
    readonly #github: GitHubClient;
    readonly #path: string;

    constructor(github: GitHubClient, address: RepositoryAddressInterface) {
        this.#github = github;
        this.#path = `/repos/${address.owner}/${address.name}`;
    }

    async getDefaultBranchName(): Promise<string> {
        const { default_branch: defaultBranchName } = await this.#getRepository();

        return defaultBranchName;
    }

    async findBranchCommitId(branchName: string): Promise<string | undefined> {
        const encodedName = branchName.split('/').map(encodeURIComponent).join('/');
        try {
            const answer = await this.#github.get(`${this.#path}/git/ref/heads/${encodedName}`);

            return (answer as { object: { sha: string } }).object.sha;
        } catch (error) {
            if (error instanceof GitHubRequestError && error.status === NOT_FOUND) return undefined;
            throw error;
        }
    }

    async storeContent(content: Buffer): Promise<string> {
        const answer = await this.#github.post(`${this.#path}/git/blobs`, {
            content: content.toString('base64'),
            encoding: 'base64',
        });

        return (answer as { sha: string }).sha;
    }

    async storeTree(
        baseTreeId: string | undefined,
        changedFiles: readonly ChangedFileInterface[]
    ): Promise<string> {
        const answer = await this.#github.post(`${this.#path}/git/trees`, {
            ...(baseTreeId !== undefined && { base_tree: baseTreeId }),
            tree: changedFiles.map(({ path, mode, isSubmodule, contentId }) => ({
                path,
                mode,
                type: isSubmodule ? 'commit' : 'blob',
                // A null id is how GitHub is told to delete the file.
                sha: contentId ?? null,
            })),
        });

        return (answer as { sha: string }).sha;
    }

    async createCommit(commit: CommitToCreateInterface): Promise<PublishedCommitInterface> {
        // GitHub signs for an App only when no author, committer or signature is given.
        const answer = await this.#github.post(`${this.#path}/git/commits`, {
            message: commit.message,
            tree: commit.treeId,
            parents: commit.parentIds,
        });
        const { sha, verification } = answer as CommitAnswerInterface;

        return { id: sha, isSigned: verification.verified, signatureReason: verification.reason };
    }

    async createBranch(branchName: string, commitId: string): Promise<void> {
        await this.#github.post(`${this.#path}/git/refs`, {
            ref: `refs/heads/${branchName}`,
            sha: commitId,
        });
    }

    async moveBranch(move: BranchMoveInterface): Promise<void> {
        // REST cannot ask that the branch be where it is expected: only this mutation can.
        const { node_id: repositoryId } = await this.#getRepository();
        await this.#github.mutate(UPDATE_REFS, {
            repositoryId,
            refUpdates: [
                {
                    name: `refs/heads/${move.branchName}`,
                    afterOid: move.toCommitId,
                    ...(move.fromCommitId !== undefined && { beforeOid: move.fromCommitId }),
                    force: move.canLoseCommits,
                },
            ],
        });
    }

    async #getRepository(): Promise<RepositoryAnswerInterface> {
        return (await this.#github.get(this.#path)) as RepositoryAnswerInterface;
    }
}
