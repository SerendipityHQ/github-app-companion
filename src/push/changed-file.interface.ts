export interface ChangedFileInterface {
    readonly path: string;
    /** As Git writes it: `100755` for an executable file, for instance. */
    readonly mode: string;
    /** A commit of another repository, of which this one keeps only the id: it has no content to store. */
    readonly isSubmodule: boolean;
    /** Left out when the commit deletes the file. */
    readonly contentId?: string;
}
