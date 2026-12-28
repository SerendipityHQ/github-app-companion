import { describe, expect, it } from 'vitest';
import { runCommandLine } from '../src/command-line/run-command-line.ts';

async function runAndCollect(
    ...commandArguments: string[]
): Promise<{ exitCode: number; output: string; errors: string }> {
    const output: string[] = [];
    const errors: string[] = [];
    const exitCode = await runCommandLine(commandArguments, {
        workingDirectory: '/',
        environment: {},
        terminal: {
            writeOutput: (text) => output.push(text),
            writeError: (text) => errors.push(text),
        },
        sendRequest: () => Promise.reject(new Error('nothing is sent')),
    });

    return { exitCode, output: output.join('\n'), errors: errors.join('\n') };
}

describe('runCommandLine', () => {
    it.each(['-h', '--help'])('prints how to use the command with %s', async (option) => {
        const { exitCode, output, errors } = await runAndCollect(option);

        expect(exitCode).toBe(0);
        expect(output).toContain('Usage: git as-app');
        expect(errors).toBe('');
    });

    it('prints the version of the package', async () => {
        const { exitCode, output } = await runAndCollect('--version');

        expect(exitCode).toBe(0);
        expect(output).toMatch(/^\d+\.\d+\.\d+$/);
    });

    it.each([
        [[], 'no command was given'],
        [['pull'], 'there is no command pull'],
        [['push', '--mirror'], "Unknown option '--mirror'"],
        [['push', 'origin', 'one', 'two'], 'only one branch at a time'],
        [['push', 'origin', 'one:two'], 'pushed under its own name'],
        [['push', 'origin', '+one'], 'pushed under its own name'],
        [['push', '--force-with-lease=topic'], '--force-with-lease takes a commit'],
        [['push', '--force-with-lease='], '--force-with-lease takes a commit'],
    ])('refuses %j and says how to use the command', async (given, reason) => {
        const { exitCode, output, errors } = await runAndCollect(...given);

        expect(exitCode).toBe(2);
        expect(output).toBe('');
        expect(errors).toContain(reason);
        expect(errors).toContain('Usage: git as-app');
    });
});
