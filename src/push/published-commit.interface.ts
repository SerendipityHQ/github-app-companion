export interface PublishedCommitInterface {
    readonly id: string;
    readonly isSigned: boolean;
    /** Why the signature is missing or not valid, in the words of whoever checked it. */
    readonly signatureReason: string;
}
