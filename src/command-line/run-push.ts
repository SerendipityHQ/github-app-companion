import { pushBranch } from '../push/push-branch.ts';
import { PushRefusedError } from '../push/push-refused.error.ts';
import { GitClient } from '../third-party/git/git-client.ts';
import { findPassword } from '../third-party/git/git-credentials.ts';
import { LocalGitRepository } from '../third-party/git/local-git-repository.ts';
import { GitHubClient } from '../third-party/github/github-client.ts';
import { HostedGitHubRepository } from '../third-party/github/hosted-github-repository.ts';
import {
    findRepositoryAddress,
    type RepositoryAddressInterface,
} from '../third-party/github/repository-address.ts';
import type { CommandContextInterface } from './command-context.interface.ts';
import { readPushOptions } from './read-push-options.ts';

const DEFAULT_REMOTE_NAME = 'origin';

/** Starts `git as-app push` with its arguments. */
export async function runPush(
    commandArguments: readonly string[],
    context: CommandContextInterface
): Promise<void> {
    const { remoteName = DEFAULT_REMOTE_NAME, ...request } = readPushOptions(commandArguments);
    const git = new GitClient(context.workingDirectory, context.environment);
    const address = readRemoteAddress(git, remoteName);
    const token = readToken(git, address, context.environment);
    const github = new GitHubClient(address.host, token, context.sendRequest);

    await pushBranch(
        request,
        new LocalGitRepository(git, remoteName),
        new HostedGitHubRepository(github, address),
        context.terminal.writeOutput
    );
}

function readRemoteAddress(git: GitClient, remoteName: string): RepositoryAddressInterface {
    // Git can be told to rewrite addresses, so the one written in the configuration may be only a nickname
    // for the real one, or the real one may be a mirror: whichever is on GitHub is the right one.
    const urls = [
        git.readText(['config', '--default', '', '--get', `remote.${remoteName}.url`]),
        git.readText(['remote', 'get-url', '--push', remoteName]),
    ];
    for (const url of urls) {
        const address = findRepositoryAddress(url);
        if (address !== undefined) return address;
    }

    throw new PushRefusedError(`the remote ${remoteName} is not a repository on GitHub`);
}

function readToken(
    git: GitClient,
    address: RepositoryAddressInterface,
    environment: NodeJS.ProcessEnv
): string {
    const { GH_TOKEN: ghToken = '', GITHUB_TOKEN: githubToken = '' } = environment;
    const token =
        [ghToken, githubToken].find((candidate) => candidate !== '') ??
        findPassword(git, address.host, `${address.owner}/${address.name}.git`);
    if (token !== undefined) return token;

    throw new PushRefusedError(
        `there is no token for ${address.owner}/${address.name}: set GH_TOKEN, ` +
            'or give Git a credential helper that knows it'
    );
}
