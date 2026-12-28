import { describe, expect, it } from 'vitest';
import { PushScenario, startWithPublishedBranch } from '../support/push-scenario.ts';

describe('the branch and the remote', () => {
    it('has to exist, or be checked out', async () => {
        const scenario = new PushScenario();
        expect((await scenario.push('origin', 'missing')).errors).toContain(
            'no local branch missing'
        );

        scenario.git('checkout', '--quiet', '--detach');
        expect((await scenario.push()).errors).toContain('no branch is checked out');
    });

    it('has to be on GitHub', async () => {
        const scenario = new PushScenario();
        scenario.git('remote', 'add', 'disk', '/srv/git/tools');

        expect((await scenario.push('disk')).errors).toContain(
            'disk is not a repository on GitHub'
        );
        expect((await scenario.push('missing')).errors).toContain('No such remote');
    });

    it('has to answer: what GitHub refuses is told as it says it', async () => {
        const scenario = new PushScenario();
        scenario.github.answerInstead = () =>
            Response.json({ message: 'Bad credentials' }, { status: 401 });
        expect((await scenario.push()).errors).toContain('(401): Bad credentials');

        scenario.github.answerInstead = (path) =>
            path === '' ? undefined : new Response('<h1>Down</h1>', { status: 502 });
        expect((await scenario.push()).errors).toContain('(502): <h1>Down</h1>');

        scenario.github.answerInstead = () => Response.json({ code: 1 }, { status: 500 });
        expect((await scenario.push()).errors).toContain('{"code":1}');
    });

    it('may refuse to move the branch for a reason of its own', async () => {
        const scenario = await startWithPublishedBranch();
        scenario.commit('third', { 'b.txt': 'b\n' });
        scenario.github.answerInstead = (path) =>
            path === '/graphql' ? Response.json({ errors: [{ message: 'by a rule' }] }) : undefined;

        expect((await scenario.push()).errors).toContain('by a rule');
    });
});
