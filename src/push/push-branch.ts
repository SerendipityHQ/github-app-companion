import type { BranchOverwriteType } from './branch-overwrite.type.ts';
import type { BranchUpdateInterface } from './branch-update.interface.ts';
import type { HostedRepositoryInterface } from './hosted-repository.interface.ts';
import type { LocalRepositoryInterface } from './local-repository.interface.ts';
import { planBranchUpdate } from './plan-branch-update.ts';
import { publishCommit } from './publish-commit.ts';
import { PushRefusedError } from './push-refused.error.ts';

export interface PushRequestInterface {
    /** Left out, it is the branch checked out. */
    readonly branchName?: string;
    readonly overwrite: BranchOverwriteType;
    readonly isDryRun: boolean;
}

const EFFECT_DESCRIPTIONS = {
    nothing: 'is up to date',
    create: 'is a new branch',
    append: 'has new commits',
    replace: 'is replaced',
} as const satisfies Record<BranchUpdateInterface['effect'], string>;

/**
 * Publishes a branch with commits signed by the host. Every commit is created and checked before the
 * branch moves, once, at the end: whatever stops the push earlier leaves the published branch untouched.
 */
export async function pushBranch(
    request: PushRequestInterface,
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface,
    report: (line: string) => void
): Promise<void> {
    const update = await planBranchUpdate(request.branchName, request.overwrite, local, hosted);
    const summary = `${update.branchName} ${EFFECT_DESCRIPTIONS[update.effect]}`;

    if (update.effect === 'nothing' || request.isDryRun) {
        for (const commit of update.commits) report(describeCommit(commit.id, commit.message));
        report(request.isDryRun ? `${summary} (dry run: nothing was published)` : summary);
        return;
    }

    const commitId = await publishCommits(update, local, hosted, report);
    await moveBranch(update, commitId, hosted);
    report(`${summary}: ${commitId}`);
    local.followPublishedBranch(update.branchName, update.localCommitId, commitId);
}

/** Returns the id of the commit the branch has to end on. */
async function publishCommits(
    update: BranchUpdateInterface,
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface,
    report: (line: string) => void
): Promise<string> {
    const publishedIds = new Map<string, string>();

    for (const commit of update.commits) {
        const parentIds = commit.parentIds.map(
            (parentId) => publishedIds.get(parentId) ?? parentId
        );
        const publishedId = await publishCommit(commit, parentIds, local, hosted);
        publishedIds.set(commit.id, publishedId);
        report(`${describeCommit(commit.id, commit.message)} -> ${shortenId(publishedId)}`);
    }

    return publishedIds.get(update.localCommitId) ?? update.localCommitId;
}

async function moveBranch(
    update: BranchUpdateInterface,
    commitId: string,
    hosted: HostedRepositoryInterface
): Promise<void> {
    const { branchName, publishedCommitId } = update;

    try {
        if (publishedCommitId === undefined) {
            await hosted.createBranch(branchName, commitId);
            return;
        }
        await hosted.moveBranch({
            branchName,
            toCommitId: commitId,
            ...(update.isPublishedCommitChecked && { fromCommitId: publishedCommitId }),
            canLoseCommits: update.effect === 'replace',
        });
    } catch (error) {
        // The host does not always say that the branch moved in the meantime: look at where it is now.
        const currentCommitId = await hosted.findBranchCommitId(branchName);
        if (currentCommitId === publishedCommitId) throw error;

        throw new PushRefusedError(
            `${branchName} was changed while its commits were being published, and it is now at ` +
                `${currentCommitId ?? 'no commit: it was deleted'}. Fetch it and look at what changed`,
            { cause: error }
        );
    }
}

function describeCommit(id: string, message: string): string {
    const [subject = ''] = message.split('\n', 1);

    return `${shortenId(id)} ${subject}`;
}

function shortenId(id: string): string {
    return id.slice(0, 9);
}
