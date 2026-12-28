import { describe, expect, it } from 'vitest';
import { startWithPublishedBranch } from '../support/push-scenario.ts';

describe('a branch with new commits', () => {
    it('receives files of every kind exactly as they are', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.writeFile('bin/run', '#!/bin/sh\n', 0o755);
        scenario.writeFile('città è/ñ "quoted".bin', Buffer.from([0, 255, 10, 13]));
        scenario.git('rm', '--quiet', 'src/old.txt');
        scenario.git('mv', 'a.txt', 'moved.txt');
        const localId = scenario.commit('every kind');
        const localTree = scenario.git('rev-parse', `${localId}^{tree}`);

        const { exitCode, output } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(output).toContain('topic has new commits');
        expect(scenario.github.git(['rev-parse', 'topic^{tree}'])).toBe(localTree);
        expect(scenario.github.git(['ls-tree', 'topic', 'bin/run'])).toMatch(/^100755 /);
        expect(scenario.isInStep('topic')).toBe(true);
    });

    it('receives a submodule', async () => {
        const scenario = await startWithPublishedBranch();
        const id = scenario.git('rev-parse', 'HEAD');
        scenario.git('update-index', '--add', '--cacheinfo', `160000,${id},vendor/lib`);
        scenario.git('commit', '--quiet', '--message', 'submodule');

        const { exitCode } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(scenario.github.git(['ls-tree', 'topic', 'vendor/lib'])).toContain(
            `160000 commit ${id}`
        );
    });

    it('receives an empty commit, and what is not committed stays here', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.commit('empty');
        scenario.writeFile('a.txt', 'not committed\n');

        const { exitCode } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(scenario.listPublishedSubjects('topic')[0]).toBe('empty');
        expect(scenario.git('status', '--porcelain')).toBe('M a.txt');
    });

    it('is up to date when there are none', async () => {
        const scenario = await startWithPublishedBranch();
        const publishedId = scenario.getPublishedId('topic');

        const { exitCode, output } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(output).toBe('topic is up to date');
        expect(scenario.getPublishedId('topic')).toBe(publishedId);
    });

    it('is refused when somebody pushed to it, and the last fetched commit is not touched', async () => {
        const scenario = await startWithPublishedBranch();
        const fetchedId = scenario.git('rev-parse', 'origin/topic');
        const otherId = scenario.commitOnGitHub('topic', 'from somebody else');
        scenario.commit('third', { 'b.txt': 'b\n' });

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('topic would lose commits');
        expect(scenario.getPublishedId('topic')).toBe(otherId);
        expect(scenario.git('rev-parse', 'origin/topic')).toBe(fetchedId);
    });

    it('is refused when a commit is not signed', async () => {
        const scenario = await startWithPublishedBranch();
        const publishedId = scenario.getPublishedId('topic');
        scenario.commit('third', { 'b.txt': 'b\n' });
        scenario.github.isSigning = false;

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('is not signed (unsigned)');
        expect(scenario.getPublishedId('topic')).toBe(publishedId);
    });

    it.each(['/git/blobs', '/git/trees'])(
        'is refused when %s stores something else',
        async (changedPath) => {
            const scenario = await startWithPublishedBranch();
            const publishedId = scenario.getPublishedId('topic');
            scenario.commit('third', { 'b.txt': 'b\n' });
            scenario.github.answerInstead = (path) =>
                path === changedPath ? Response.json({ sha: 'other' }) : undefined;

            const { exitCode, errors } = await scenario.push();

            expect(exitCode).toBe(1);
            expect(errors).toContain('was stored as other, different from the local one');
            expect(scenario.getPublishedId('topic')).toBe(publishedId);
        }
    );
});
