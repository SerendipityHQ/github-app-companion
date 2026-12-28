import { describe, expect, it } from 'vitest';
import { runCommandLine } from '../src/command-line/run-command-line.ts';

function runAndCollect(...commandArguments: string[]): {
    exitCode: number;
    output: string[];
    errors: string[];
} {
    const output: string[] = [];
    const errors: string[] = [];
    const exitCode = runCommandLine(commandArguments, {
        writeOutput: (text) => output.push(text),
        writeError: (text) => errors.push(text),
    });

    return { exitCode, output, errors };
}

describe('runCommandLine', () => {
    it.each(['-h', '--help'])('prints how to use the command with %s', (option) => {
        const { exitCode, output, errors } = runAndCollect(option);

        expect(exitCode).toBe(0);
        expect(output.join('\n')).toContain('Usage: git as-app');
        expect(errors).toEqual([]);
    });

    it('prints the version of the package', () => {
        const { exitCode, output } = runAndCollect('--version');

        expect(exitCode).toBe(0);
        expect(output).toEqual([expect.stringMatching(/^\d+\.\d+\.\d+$/)]);
    });

    it.each([[[]], [['unknown']]])('refuses %j and says how to use the command', (given) => {
        const { exitCode, output, errors } = runAndCollect(...given);

        expect(exitCode).toBe(2);
        expect(output).toEqual([]);
        expect(errors.join('\n')).toContain('Usage: git as-app');
    });
});
