import { describe, expect, it } from 'vitest';
import { startWithPublishedBranch } from '../support/push-scenario.ts';

describe('what is never published', () => {
    it('a merge commit, not even with --force', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.git('switch', '--quiet', '--create', 'side', 'master');
        scenario.commit('side', { 'side.txt': 'side\n' });
        scenario.git('switch', '--quiet', 'topic');
        scenario.git('merge', '--quiet', '--no-edit', 'side');

        const { exitCode, errors } = await scenario.push('--force');

        expect(exitCode).toBe(1);
        expect(errors).toContain('is a merge commit');
    });

    it('anything, in a dry run', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.commit('third', { 'b.txt': 'b\n' });
        scenario.github.requests.length = 0;

        const { exitCode, output } = await scenario.push('--dry-run');

        expect(exitCode).toBe(0);
        expect(output).toMatch(/^[0-9a-f]{9} third\ntopic has new commits \(dry run/);
        expect(scenario.github.requests.every(({ method }) => method === 'GET')).toBe(true);
    });

    it('a file whose name is not UTF-8', async () => {
        const scenario = await startWithPublishedBranch();
        const id = scenario.git('rev-parse', 'HEAD:a.txt');
        // Latin-1 for "è": the file system of a Mac refuses such a name, so only the index holds it.
        const line = Buffer.concat([Buffer.from(`100644 ${id}\t`), Buffer.from([0xe8, 0x0a])]);
        scenario.gitWithInput(line, 'update-index', '--index-info');
        scenario.git('commit', '--quiet', '--message', 'latin');

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('not written in UTF-8');
    });
});
