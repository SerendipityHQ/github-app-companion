export interface LocalCommitInterface {
    readonly id: string;
    readonly message: string;
    readonly parentIds: readonly string[];
    /** The id of the whole content of the repository at this commit. */
    readonly treeId: string;
}
