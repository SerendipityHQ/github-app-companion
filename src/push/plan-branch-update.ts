import type { BranchOverwriteType } from './branch-overwrite.type.ts';
import type { BranchUpdateInterface } from './branch-update.interface.ts';
import type { HostedRepositoryInterface } from './hosted-repository.interface.ts';
import type { LocalCommitInterface } from './local-commit.interface.ts';
import type { LocalRepositoryInterface } from './local-repository.interface.ts';
import { PushRefusedError } from './push-refused.error.ts';

/** Decides what the push has to do, or refuses it. Nothing is published yet. */
export async function planBranchUpdate(
    requestedBranchName: string | undefined,
    overwrite: BranchOverwriteType,
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface
): Promise<BranchUpdateInterface> {
    const branchName = requestedBranchName ?? local.findCurrentBranchName();
    if (branchName === undefined) {
        throw new PushRefusedError('no branch is checked out: name the one to push');
    }
    const localCommitId = local.findBranchCommitId(branchName);
    if (localCommitId === undefined) {
        throw new PushRefusedError(`there is no local branch ${branchName}`);
    }

    // The default branch is asked first: it fails, and says why, when the repository cannot be reached,
    // while a branch that cannot be read looks the same as one that does not exist.
    const defaultBranchName = await hosted.getDefaultBranchName();
    const publishedCommitId = await hosted.findBranchCommitId(branchName);
    if (overwrite.policy === 'if-unchanged') {
        const expectedCommitId =
            overwrite.expectedCommitId ?? local.findLastFetchedCommitId(branchName);
        refuseChangedBranch(branchName, expectedCommitId, publishedCommitId);
    }
    if (publishedCommitId !== undefined) local.downloadBranch(branchName);

    const effect = readEffect(localCommitId, publishedCommitId, local);
    if (effect === 'replace') refuseReplacement(branchName, overwrite, defaultBranchName);

    const commits = local.listUnpublishedCommits(localCommitId, publishedCommitId);
    refuseMergeCommits(commits);

    return {
        branchName,
        localCommitId,
        ...(publishedCommitId !== undefined && { publishedCommitId }),
        effect,
        isPublishedCommitChecked: overwrite.policy !== 'always',
        commits,
    };
}

function readEffect(
    localCommitId: string,
    publishedCommitId: string | undefined,
    local: LocalRepositoryInterface
): BranchUpdateInterface['effect'] {
    if (publishedCommitId === undefined) return 'create';
    if (publishedCommitId === localCommitId) return 'nothing';

    return local.isAncestor(publishedCommitId, localCommitId) ? 'append' : 'replace';
}

function refuseChangedBranch(
    branchName: string,
    expectedCommitId: string | undefined,
    publishedCommitId: string | undefined
): void {
    if (expectedCommitId === publishedCommitId) return;

    throw new PushRefusedError(
        `${branchName} is not where you last saw it: expected ${expectedCommitId ?? 'no branch'}, ` +
            `found ${publishedCommitId ?? 'no branch'}. Fetch it and look at what changed`
    );
}

function refuseReplacement(
    branchName: string,
    overwrite: BranchOverwriteType,
    defaultBranchName: string
): void {
    if (overwrite.policy === 'never') {
        throw new PushRefusedError(
            `${branchName} would lose commits it has on the remote. After a rebase or an amend, ` +
                'push with --force-with-lease; otherwise fetch it and rebase onto it'
        );
    }
    if (overwrite.policy === 'if-unchanged' && branchName === defaultBranchName) {
        throw new PushRefusedError(
            `${branchName} is the default branch, and it would lose commits: only --force replaces it`
        );
    }
}

function refuseMergeCommits(commits: readonly LocalCommitInterface[]): void {
    const mergeCommit = commits.find(({ parentIds }) => parentIds.length > 1);
    if (mergeCommit === undefined) return;

    throw new PushRefusedError(
        `${mergeCommit.id} is a merge commit, which is never published: rebase the branch instead`
    );
}
