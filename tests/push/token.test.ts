import { describe, expect, it } from 'vitest';
import { PushScenario } from '../support/push-scenario.ts';

describe('the token', () => {
    it('is taken from the environment', async () => {
        const scenario = new PushScenario();
        await scenario.push();
        expect(scenario.github.requests[0]?.authorization).toBe('Bearer token-of-the-app');

        scenario.environment = { ...scenario.environment, GH_TOKEN: '', GITHUB_TOKEN: 'of-ci' };
        await scenario.push();
        expect(scenario.github.requests.at(-1)?.authorization).toBe('Bearer of-ci');
    });

    it('is asked to Git, for this repository, when the environment has none', async () => {
        const scenario = new PushScenario();
        delete scenario.environment['GH_TOKEN'];
        scenario.git('config', 'credential.https://github.com.useHttpPath', 'true');
        scenario.git(
            'config',
            'credential.helper',
            '!f() { [ "$1" = get ] && sed -n "s/^path=/password=/p" && echo username=x; }; f'
        );

        await scenario.push();

        expect(scenario.github.requests[0]?.authorization).toBe('Bearer acme/tools.git');
    });

    it('has to be somewhere', async () => {
        const scenario = new PushScenario();
        delete scenario.environment['GH_TOKEN'];

        const { exitCode, errors } = await scenario.push();

        expect(exitCode).toBe(1);
        expect(errors).toContain('there is no token for acme/tools');
    });
});
