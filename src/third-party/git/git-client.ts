import { spawnSync } from 'node:child_process';
import { GitCommandError } from './git-command.error.ts';

const MAX_OUTPUT_BYTES = 1024 ** 3;

/** Runs Git in one folder. */
export class GitClient {
    readonly #workingDirectory: string;
    readonly #environment: NodeJS.ProcessEnv;

    constructor(workingDirectory: string, environment: NodeJS.ProcessEnv) {
        this.#workingDirectory = workingDirectory;
        // Nobody may be there to answer: a missing credential has to fail instead of waiting.
        this.#environment = { ...environment, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C.UTF-8' };
    }

    /** Returns the output as it is, for what may not be text. */
    readBytes(commandArguments: readonly string[], input?: string): Buffer {
        const result = spawnSync('git', commandArguments, {
            cwd: this.#workingDirectory,
            env: this.#environment,
            maxBuffer: MAX_OUTPUT_BYTES,
            ...(input !== undefined && { input }),
        });
        if (result.error !== undefined) {
            throw new GitCommandError(commandArguments, null, result.error.message);
        }
        if (result.status !== 0) {
            const reason = result.stderr.toString('utf8').trim();
            throw new GitCommandError(commandArguments, result.status, reason);
        }

        return result.stdout;
    }

    /** Returns the output without the line break Git ends it with. */
    readText(commandArguments: readonly string[], input?: string): string {
        return this.readBytes(commandArguments, input).toString('utf8').replace(/\n$/, '');
    }

    /** For the commands that answer "no", or "there is none", by exiting with 1. */
    findText(commandArguments: readonly string[]): string | undefined {
        try {
            return this.readText(commandArguments);
        } catch (error) {
            if (error instanceof GitCommandError && error.exitCode === 1) return undefined;
            throw error;
        }
    }
}
