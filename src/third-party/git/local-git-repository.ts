import type { ChangedFileInterface } from '../../push/changed-file.interface.ts';
import type { LocalCommitInterface } from '../../push/local-commit.interface.ts';
import type { LocalRepositoryInterface } from '../../push/local-repository.interface.ts';
import { PushRefusedError } from '../../push/push-refused.error.ts';
import type { GitClient } from './git-client.ts';

const SUBMODULE_MODE = '160000';

// How `git diff-tree -r -z` writes each change.
const CHANGE =
    /:(?<oldMode>\d+) (?<newMode>\d+) \S+ (?<newId>\S+) (?<status>[A-Z])\0(?<path>[^\0]+)\0/g;

type ChangeGroupsType = Record<'oldMode' | 'newMode' | 'newId' | 'status' | 'path', string>;

export class LocalGitRepository implements LocalRepositoryInterface {
    readonly #git: GitClient;
    readonly #remoteName: string;

    constructor(git: GitClient, remoteName: string) {
        this.#git = git;
        this.#remoteName = remoteName;
    }

    findCurrentBranchName(): string | undefined {
        return this.#git.findText(['symbolic-ref', '--quiet', '--short', 'HEAD']);
    }

    findBranchCommitId(branchName: string): string | undefined {
        return this.#findCommitId(`refs/heads/${branchName}`);
    }

    findLastFetchedCommitId(branchName: string): string | undefined {
        return this.#findCommitId(this.#getRemoteReference(branchName));
    }

    downloadBranch(branchName: string): void {
        // The empty map keeps Git from moving the remote-tracking branch, which is where the user last
        // saw it: --force-with-lease compares against it, and a refused push must not change it.
        this.#git.readText([
            'fetch',
            '--quiet',
            '--no-tags',
            '--no-write-fetch-head',
            '--refmap=',
            this.#remoteName,
            `refs/heads/${branchName}`,
        ]);
    }

    isAncestor(ancestorId: string, descendantId: string): boolean {
        const answer = this.#git.findText([
            'merge-base',
            '--is-ancestor',
            ancestorId,
            descendantId,
        ]);

        return answer !== undefined;
    }

    listUnpublishedCommits(
        commitId: string,
        publishedCommitId: string | undefined
    ): LocalCommitInterface[] {
        const publishedReferences = [
            `--remotes=${this.#remoteName}`,
            publishedCommitId ?? [],
        ].flat();
        const commitIds = this.#git
            .readText([
                'rev-list',
                '--reverse',
                '--topo-order',
                commitId,
                '--not',
                ...publishedReferences,
            ])
            .split('\n')
            .filter((id) => id !== '');

        return commitIds.map((id) => this.#readCommit(id));
    }

    getTreeId(commitId: string): string {
        return this.#git.readText(['rev-parse', '--verify', `${commitId}^{tree}`]);
    }

    listChangedFiles(commit: LocalCommitInterface): ChangedFileInterface[] {
        const output = this.#git.readBytes([
            'diff-tree',
            '-r',
            '-z',
            '--root',
            '--no-renames',
            '--no-commit-id',
            commit.id,
        ]);
        const changes = readUtf8(output, commit.id).matchAll(CHANGE);

        return Array.from(changes, ({ groups }) =>
            readChangedFile(groups as unknown as ChangeGroupsType)
        );
    }

    readContent(contentId: string): Buffer {
        return this.#git.readBytes(['cat-file', 'blob', contentId]);
    }

    followPublishedBranch(branchName: string, fromCommitId: string, toCommitId: string): void {
        this.#git.readText([
            'fetch',
            '--quiet',
            '--no-tags',
            this.#remoteName,
            `+refs/heads/${branchName}:${this.#getRemoteReference(branchName)}`,
        ]);
        // The files are the same, so the index and the working tree need no change, and what is not
        // committed yet stays as it is.
        this.#git.readText([
            'update-ref',
            '-m',
            'as-app push: follow the signed commits',
            `refs/heads/${branchName}`,
            toCommitId,
            fromCommitId,
        ]);
    }

    #getRemoteReference(branchName: string): string {
        return `refs/remotes/${this.#remoteName}/${branchName}`;
    }

    #findCommitId(reference: string): string | undefined {
        return this.#git.findText(['rev-parse', '--quiet', '--verify', `${reference}^{commit}`]);
    }

    #readCommit(commitId: string): LocalCommitInterface {
        const text = this.#git.readText(['show', '--no-patch', '--format=%T%n%P%n%B', commitId]);
        const [treeId = '', parents = '', ...messageLines] = text.split('\n');

        return {
            id: commitId,
            message: messageLines.join('\n').trimEnd(),
            parentIds: parents.split(' ').filter((id) => id !== ''),
            treeId,
        };
    }
}

function readUtf8(bytes: Buffer, commitId: string): string {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (error) {
        throw new PushRefusedError(
            `${commitId} changes a file whose name is not written in UTF-8, which cannot be published`,
            { cause: error }
        );
    }
}

function readChangedFile(change: ChangeGroupsType): ChangedFileInterface {
    const isDeleted = change.status === 'D';
    const mode = isDeleted ? change.oldMode : change.newMode;

    return {
        path: change.path,
        mode,
        isSubmodule: mode === SUBMODULE_MODE,
        ...(!isDeleted && { contentId: change.newId }),
    };
}
