/** Whether a push may take commits away from the published branch, as its options say. */
export type BranchOverwriteType =
    | { readonly policy: 'never' }
    | {
          readonly policy: 'if-unchanged';
          /** Where the published branch has to be. Left out, it is where it was at the last fetch. */
          readonly expectedCommitId?: string;
      }
    | { readonly policy: 'always' };
