import type { LocalCommitInterface } from './local-commit.interface.ts';

/** What a push has to do, decided before anything is published. */
export interface BranchUpdateInterface {
    readonly branchName: string;
    readonly localCommitId: string;
    /** Left out when the branch is not published yet. */
    readonly publishedCommitId?: string;
    readonly effect: 'nothing' | 'create' | 'append' | 'replace';
    readonly isPublishedCommitChecked: boolean;
    readonly commits: readonly LocalCommitInterface[];
}
