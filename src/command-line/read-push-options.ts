import { parseArgs } from 'node:util';
import type { BranchOverwriteType } from '../push/branch-overwrite.type.ts';
import { CommandUsageError } from './command-usage.error.ts';

export interface PushOptionsInterface {
    readonly remoteName?: string;
    readonly branchName?: string;
    readonly overwrite: BranchOverwriteType;
    readonly isDryRun: boolean;
}

const LEASE_OPTION = '--force-with-lease';

/** Reads the arguments of `push`, which are written as those of `git push`. */
export function readPushOptions(commandArguments: readonly string[]): PushOptionsInterface {
    // The lease is the one option whose value is optional, which `parseArgs` does not know.
    const isLease = (argument: string): boolean =>
        argument === LEASE_OPTION || argument.startsWith(`${LEASE_OPTION}=`);
    const lease = commandArguments.findLast(isLease);
    const { values, positionals } = parseKnownArguments(
        commandArguments.filter((argument) => !isLease(argument))
    );

    const [remoteName, branchName, ...others] = positionals;
    if (others.length > 0) throw new CommandUsageError('only one branch at a time can be pushed');
    if (branchName?.includes(':') === true || branchName?.startsWith('+') === true) {
        throw new CommandUsageError(
            `${branchName} is not the name of a branch: it is pushed under its own name`
        );
    }

    return {
        ...(remoteName !== undefined && { remoteName }),
        ...(branchName !== undefined && { branchName }),
        overwrite: readOverwrite(values.force, lease),
        isDryRun: values['dry-run'],
    };
}

function parseKnownArguments(commandArguments: string[]): {
    values: { force: boolean; 'dry-run': boolean };
    positionals: string[];
} {
    try {
        return parseArgs({
            args: commandArguments,
            allowPositionals: true,
            options: {
                force: { type: 'boolean', short: 'f', default: false },
                'dry-run': { type: 'boolean', short: 'n', default: false },
            },
        });
    } catch (error) {
        throw new CommandUsageError((error as Error).message, { cause: error });
    }
}

function readOverwrite(isForced: boolean, lease: string | undefined): BranchOverwriteType {
    // As in Git, --force also turns off the check of the lease.
    if (isForced) return { policy: 'always' };
    if (lease === undefined) return { policy: 'never' };

    const [, value] = lease.split('=', 2);
    if (value === undefined) return { policy: 'if-unchanged' };

    // Git writes the value as `<branch>:<commit>`. One branch is pushed at a time, so its name adds nothing.
    const expectedCommitId = value.slice(value.lastIndexOf(':') + 1);
    if (!/^[0-9a-f]{40}$/.test(expectedCommitId)) {
        throw new CommandUsageError(`${LEASE_OPTION} takes a commit, as its full id`);
    }

    return { policy: 'if-unchanged', expectedCommitId };
}
