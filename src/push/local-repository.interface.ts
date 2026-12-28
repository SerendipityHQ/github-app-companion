import type { ChangedFileInterface } from './changed-file.interface.ts';
import type { LocalCommitInterface } from './local-commit.interface.ts';

/** The repository on this computer, seen together with the remote the push goes to. */
export interface LocalRepositoryInterface {
    findCurrentBranchName(): string | undefined;
    findBranchCommitId(branchName: string): string | undefined;
    /** Where the published branch was when it was last fetched. */
    findLastFetchedCommitId(branchName: string): string | undefined;
    /** Brings the commits of the published branch here, without recording that they were fetched. */
    downloadBranch(branchName: string): void;
    isAncestor(ancestorId: string, descendantId: string): boolean;
    /** The commits that lead to `commitId` and are not published, from the oldest. */
    listUnpublishedCommits(
        commitId: string,
        publishedCommitId: string | undefined
    ): LocalCommitInterface[];
    getTreeId(commitId: string): string;
    listChangedFiles(commit: LocalCommitInterface): ChangedFileInterface[];
    readContent(contentId: string): Buffer;
    /** Moves the branch onto the commits just published, and records where the published branch is. */
    followPublishedBranch(branchName: string, fromCommitId: string, toCommitId: string): void;
}
