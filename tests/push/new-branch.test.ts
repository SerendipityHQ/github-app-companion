import { describe, expect, it } from 'vitest';
import { PushScenario } from '../support/push-scenario.ts';

describe('a new branch', () => {
    it('is created with a signed commit for each local one', async () => {
        const scenario = new PushScenario();
        scenario.git('switch', '--quiet', '--create', 'feat/topic');
        const localId = scenario.commit('second\n\nWith a body.', { 'a.txt': 'a\n' });
        scenario.commit('third', { 'b.txt': 'b\n' });

        const { exitCode, output } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(output).toContain(`${localId.slice(0, 9)} second -> `);
        expect(output).toContain('feat/topic is a new branch');
        expect(scenario.listPublishedSubjects('feat/topic')).toEqual(['third', 'second', 'first']);
        expect(scenario.github.git(['log', '-1', '--format=%an|%B', 'feat/topic~1'])).toBe(
            'acme[bot]|second\n\nWith a body.'
        );
        expect(scenario.isInStep('feat/topic')).toBe(true);
    });

    it('is created even when it has no commit of its own', async () => {
        const scenario = new PushScenario();
        scenario.git('branch', 'topic');

        const { exitCode } = await scenario.push('origin', 'topic');

        expect(exitCode).toBe(0);
        expect(scenario.getPublishedId('topic')).toBe(scenario.getPublishedId('master'));
    });

    it('can start from a commit with no parent', async () => {
        const scenario = new PushScenario();
        scenario.git('switch', '--quiet', '--orphan', 'pages');
        scenario.commit('pages', { 'index.html': 'hi\n' });

        const { exitCode } = await scenario.push();

        expect(exitCode).toBe(0);
        expect(scenario.listPublishedSubjects('pages')).toEqual(['pages']);
    });

    it('is refused when somebody creates it in the meantime', async () => {
        const scenario = new PushScenario();
        scenario.git('switch', '--quiet', '--create', 'topic');
        scenario.commit('second', { 'a.txt': 'a\n' });
        scenario.github.beforeBranchMoves = () => {
            scenario.github.git(['branch', 'topic', 'master']);
        };

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('topic was changed while its commits were being published');
        expect(scenario.listPublishedSubjects('topic')).toEqual(['first']);
    });
});
