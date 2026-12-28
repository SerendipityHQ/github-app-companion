import { describe, expect, it } from 'vitest';
import { GitClient } from '../src/third-party/git/git-client.ts';
import { GitHubClient } from '../src/third-party/github/github-client.ts';
import { findRepositoryAddress } from '../src/third-party/github/repository-address.ts';

describe('findRepositoryAddress', () => {
    it.each([
        ['https://github.com/acme/tools.git', 'github.com'],
        ['https://x-access-token:secret@github.com/acme/tools', 'github.com'],
        ['git@github.com:acme/tools.git', 'github.com'],
        ['ssh://git@GitHub.acme.test:2222/acme/tools.git/', 'github.acme.test'],
    ])('reads %s', (url, host) => {
        expect(findRepositoryAddress(url)).toEqual({ host, owner: 'acme', name: 'tools' });
    });

    it.each(['', '/srv/git/acme/tools', '../tools', 'https://github.com/acme', 'file:///srv/a/b'])(
        'finds none in "%s"',
        (url) => {
            expect(findRepositoryAddress(url)).toBeUndefined();
        }
    );
});

describe('GitHubClient', () => {
    it.each([
        ['github.com', 'https://api.github.com', 'https://api.github.com/graphql'],
        ['acme.ghe.com', 'https://api.acme.ghe.com', 'https://api.acme.ghe.com/graphql'],
        ['git.acme.test', 'https://git.acme.test/api/v3', 'https://git.acme.test/api/graphql'],
    ])('knows where the API of %s is', async (host, restUrl, graphQlUrl) => {
        const urls: string[] = [];
        const github = new GitHubClient(host, 'token', (url) => {
            urls.push(url);
            return Promise.resolve(Response.json({}));
        });

        await github.get('/user');
        await github.mutate('mutation', {});

        expect(urls).toEqual([`${restUrl}/user`, graphQlUrl]);
    });
});

describe('GitClient', () => {
    it('says so when Git cannot be started', () => {
        const git = new GitClient('/there/is/no/such/folder', {});

        expect(() => git.readText(['status'])).toThrow(/^git status: .*ENOENT/);
    });

    it('tells a failure from an answer that is "no"', () => {
        const git = new GitClient('/', process.env);

        expect(() => git.findText(['cat-file', '-e', 'nothing'])).toThrow(/^git cat-file/);
    });
});
