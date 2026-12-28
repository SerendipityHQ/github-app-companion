import type { CommandContextInterface } from './command-context.interface.ts';
import { CommandUsageError } from './command-usage.error.ts';
import { readPackageVersion } from './read-package-version.ts';
import { runPush } from './run-push.ts';

// `-h` and not `--help`: Git keeps `git as-app --help` for itself, and looks for a manual page.
const USAGE = `Usage: git as-app push [<options>] [<remote> [<branch>]]
       git as-app -h | --version

Publishes a branch as a GitHub App, with commits signed by GitHub.
The remote is origin and the branch is the one checked out, unless they are named.

    --force-with-lease[=<commit>]  replace the branch, if it is still where it was last fetched,
                                   or at <commit>
    -f, --force                    replace the branch, wherever it is
    -n, --dry-run                  say what would be done, and publish nothing`;

const EXIT_CODE_SUCCESS = 0;
const EXIT_CODE_FAILURE = 1;
const EXIT_CODE_WRONG_USAGE = 2;

/** Runs what the arguments ask for, and returns the exit code of the process. */
export async function runCommandLine(
    commandArguments: readonly string[],
    context: CommandContextInterface
): Promise<number> {
    try {
        await runCommand(commandArguments, context);
        return EXIT_CODE_SUCCESS;
    } catch (error) {
        context.terminal.writeError(`git as-app: ${(error as Error).message}`);
        if (!(error instanceof CommandUsageError)) return EXIT_CODE_FAILURE;

        context.terminal.writeError(`\n${USAGE}`);
        return EXIT_CODE_WRONG_USAGE;
    }
}

async function runCommand(
    [command, ...commandArguments]: readonly string[],
    context: CommandContextInterface
): Promise<void> {
    switch (command) {
        case 'push':
            await runPush(commandArguments, context);
            return;
        case '-h':
        case '--help':
            context.terminal.writeOutput(USAGE);
            return;
        case '--version':
            context.terminal.writeOutput(readPackageVersion());
            return;
        default:
            throw new CommandUsageError(
                command === undefined ? 'no command was given' : `there is no command ${command}`
            );
    }
}
