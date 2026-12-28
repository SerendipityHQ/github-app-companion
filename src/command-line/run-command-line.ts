import { readPackageVersion } from './read-package-version.ts';
import type { TerminalInterface } from './terminal.interface.ts';

// `-h` and not `--help`: Git keeps `git as-app --help` for itself, and looks for a manual page.
const USAGE = `Usage: git as-app -h | --version

Work with Git as a GitHub App.`;

const EXIT_CODE_SUCCESS = 0;
const EXIT_CODE_WRONG_USAGE = 2;

/** Runs what the arguments ask for, and returns the exit code of the process. */
export function runCommandLine(
    commandArguments: readonly string[],
    terminal: TerminalInterface
): number {
    const [command] = commandArguments;

    switch (command) {
        case '-h':
        case '--help':
            terminal.writeOutput(USAGE);
            return EXIT_CODE_SUCCESS;
        case '--version':
            terminal.writeOutput(readPackageVersion());
            return EXIT_CODE_SUCCESS;
        default:
            terminal.writeError(USAGE);
            return EXIT_CODE_WRONG_USAGE;
    }
}
