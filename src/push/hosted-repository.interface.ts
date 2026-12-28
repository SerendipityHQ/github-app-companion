import type { ChangedFileInterface } from './changed-file.interface.ts';
import type { PublishedCommitInterface } from './published-commit.interface.ts';

export interface CommitToCreateInterface {
    readonly message: string;
    readonly treeId: string;
    readonly parentIds: readonly string[];
}

export interface BranchMoveInterface {
    readonly branchName: string;
    readonly toCommitId: string;
    /** Where the branch has to be for the move to happen. Left out, it moves from wherever it is. */
    readonly fromCommitId?: string;
    readonly canLoseCommits: boolean;
}

/** The repository the push publishes to, whose host signs the commits it creates. */
export interface HostedRepositoryInterface {
    getDefaultBranchName(): Promise<string>;
    findBranchCommitId(branchName: string): Promise<string | undefined>;
    /** Returns the id of the stored content. */
    storeContent(content: Buffer): Promise<string>;
    /** Applies the changes to a tree already stored, or to an empty one, and returns the id of the result. */
    storeTree(
        baseTreeId: string | undefined,
        changedFiles: readonly ChangedFileInterface[]
    ): Promise<string>;
    createCommit(commit: CommitToCreateInterface): Promise<PublishedCommitInterface>;
    createBranch(branchName: string, commitId: string): Promise<void>;
    moveBranch(move: BranchMoveInterface): Promise<void>;
}
