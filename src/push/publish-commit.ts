import type { ChangedFileInterface } from './changed-file.interface.ts';
import type { HostedRepositoryInterface } from './hosted-repository.interface.ts';
import type { LocalCommitInterface } from './local-commit.interface.ts';
import type { LocalRepositoryInterface } from './local-repository.interface.ts';
import { PushRefusedError } from './push-refused.error.ts';

const PARALLEL_UPLOADS = 5;

/**
 * Creates on the host the same commit, signed, and returns its id.
 *
 * An id is worked out of what it names, so an equal id proves an equal content: that is how each file
 * and the whole tree are checked against the local ones. No branch points to the new commit yet.
 */
export async function publishCommit(
    commit: LocalCommitInterface,
    publishedParentIds: readonly string[],
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface
): Promise<string> {
    const changedFiles = local.listChangedFiles(commit);
    await storeContents(changedFiles, local, hosted);
    await storeTree(commit, changedFiles, local, hosted);

    const publishedCommit = await hosted.createCommit({
        message: commit.message,
        treeId: commit.treeId,
        parentIds: publishedParentIds,
    });
    if (!publishedCommit.isSigned) {
        throw new PushRefusedError(
            `the commit created for ${commit.id} is not signed (${publishedCommit.signatureReason}): ` +
                'only the token of a GitHub App has its commits signed'
        );
    }

    return publishedCommit.id;
}

async function storeContents(
    changedFiles: readonly ChangedFileInterface[],
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface
): Promise<void> {
    const files = changedFiles.filter(({ isSubmodule }) => !isSubmodule);
    const contentIds = [...new Set(files.flatMap(({ contentId }) => contentId ?? []))];

    for (let start = 0; start < contentIds.length; start += PARALLEL_UPLOADS) {
        const uploads = contentIds.slice(start, start + PARALLEL_UPLOADS).map(async (contentId) => {
            const storedContentId = await hosted.storeContent(local.readContent(contentId));
            refuseDifference(`content ${contentId}`, contentId, storedContentId);
        });
        await Promise.all(uploads);
    }
}

async function storeTree(
    commit: LocalCommitInterface,
    changedFiles: readonly ChangedFileInterface[],
    local: LocalRepositoryInterface,
    hosted: HostedRepositoryInterface
): Promise<void> {
    // An empty commit: its tree is its parent's, already stored.
    if (changedFiles.length === 0) return;

    const [parentId] = commit.parentIds;
    const baseTreeId = parentId === undefined ? undefined : local.getTreeId(parentId);
    const storedTreeId = await hosted.storeTree(baseTreeId, changedFiles);
    refuseDifference(`tree of ${commit.id}`, commit.treeId, storedTreeId);
}

function refuseDifference(subject: string, localId: string, storedId: string): void {
    if (localId === storedId) return;

    throw new PushRefusedError(
        `the ${subject} was stored as ${storedId}, different from the local one`
    );
}
