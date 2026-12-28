import type { GitClient } from './git-client.ts';

/** Finds the password Git would send to an address, from the credential helpers it is configured with. */
export function findPassword(git: GitClient, host: string, path: string): string | undefined {
    try {
        const answer = git.readText(
            ['credential', 'fill'],
            `protocol=https\nhost=${host}\npath=${path}\n\n`
        );

        return /^password=(?<password>.+)$/m.exec(answer)?.groups?.['password'];
    } catch {
        // With no helper that knows the address, Git wants to ask a person, and fails.
        return undefined;
    }
}
