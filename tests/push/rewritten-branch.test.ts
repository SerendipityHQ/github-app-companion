import { describe, expect, it } from 'vitest';
import { PushScenario, startWithPublishedBranch } from '../support/push-scenario.ts';

describe('a rewritten branch', () => {
    async function startWithRebasedBranch(): Promise<PushScenario> {
        const scenario = await startWithPublishedBranch();
        scenario.commitOnGitHub('master', 'master moved');
        scenario.git('fetch', '--quiet', 'origin', 'master');
        scenario.git('rebase', '--quiet', 'origin/master');

        return scenario;
    }

    it('is refused without an option that allows it', async () => {
        const scenario = await startWithRebasedBranch();
        const publishedId = scenario.getPublishedId('topic');

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('push with --force-with-lease');
        expect(scenario.getPublishedId('topic')).toBe(publishedId);
    });

    it.each(['--force-with-lease', '--force', '-f'])('is replaced with %s', async (option) => {
        const scenario = await startWithRebasedBranch();

        const { exitCode, output } = await scenario.push(option);

        expect(exitCode).toBe(0);
        expect(output).toContain('topic is replaced');
        expect(scenario.listPublishedSubjects('topic')).toEqual([
            'second',
            'master moved',
            'first',
        ]);
        expect(scenario.isInStep('topic')).toBe(true);
    });

    it('is replaced when it only goes back', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.git('reset', '--quiet', '--hard', 'HEAD~1');

        const { exitCode } = await scenario.push('--force-with-lease');

        expect(exitCode).toBe(0);
        expect(scenario.listPublishedSubjects('topic')).toEqual(['first']);
    });

    it('is not replaced with a lease when somebody else changed it, and is with --force', async () => {
        const scenario = await startWithRebasedBranch();
        const otherId = scenario.commitOnGitHub('topic', 'from somebody else');

        const refused = await scenario.push('--force-with-lease');
        expect(refused.exitCode).toBe(1);
        expect(refused.errors).toContain('topic is not where you last saw it');
        expect(scenario.getPublishedId('topic')).toBe(otherId);

        const forced = await scenario.push('--force');
        expect(forced.exitCode).toBe(0);
        expect(scenario.listPublishedSubjects('topic')).not.toContain('from somebody else');
    });

    it('is not replaced with a lease when it was never fetched', async () => {
        const scenario = await startWithRebasedBranch();
        scenario.git('update-ref', '-d', 'refs/remotes/origin/topic');

        const { exitCode, errors } = await scenario.push('--force-with-lease');

        expect(exitCode).toBe(1);
        expect(errors).toContain('expected no branch');
    });

    it('is replaced when it is at the commit the lease names', async () => {
        const scenario = await startWithRebasedBranch();
        const otherId = scenario.commitOnGitHub('topic', 'seen on the page');

        const { exitCode } = await scenario.push(`--force-with-lease=topic:${otherId}`);

        expect(exitCode).toBe(0);
        expect(scenario.isInStep('topic')).toBe(true);
    });

    it('is not replaced when somebody changes it at the last moment', async () => {
        const scenario = await startWithRebasedBranch();
        let otherId = '';
        scenario.github.beforeBranchMoves = () => {
            otherId = scenario.commitOnGitHub('topic', 'at the last moment');
        };

        const { exitCode, errors } = await scenario.push('--force-with-lease');

        expect(exitCode).toBe(1);
        expect(errors).toContain(`it is now at ${otherId}`);
        expect(scenario.getPublishedId('topic')).toBe(otherId);
    });

    it('is not brought back when somebody deletes it', async () => {
        const scenario = await startWithRebasedBranch();
        scenario.github.beforeBranchMoves = () => {
            scenario.github.git(['branch', '-D', 'topic']);
        };
        const { errors } = await scenario.push('--force-with-lease');
        expect(errors).toContain('it was deleted');

        scenario.github.beforeBranchMoves = () => undefined;
        const { errors: laterErrors } = await scenario.push('--force-with-lease');
        expect(laterErrors).toContain('found no branch');
    });

    it('is the default one: a lease is not enough, --force is', async () => {
        const scenario = new PushScenario();
        scenario.git('commit', '--quiet', '--amend', '--message', 'amended');

        const { exitCode, errors } = await scenario.push('--force-with-lease');
        expect(exitCode).toBe(1);
        expect(errors).toContain('master is the default branch');
        expect(scenario.listPublishedSubjects('master')).toEqual(['first']);

        expect((await scenario.push('--force')).exitCode).toBe(0);
        expect(scenario.listPublishedSubjects('master')).toEqual(['amended']);
    });
});
