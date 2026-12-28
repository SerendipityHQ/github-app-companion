import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, onTestFinished } from 'vitest';
import { runCommandLine } from '../../src/command-line/run-command-line.ts';
import { FakeGitHub } from './fake-github.ts';

const REMOTE_URL = 'https://github.com/acme/tools.git';

export interface PushResultInterface {
    exitCode: number;
    output: string;
    errors: string;
}

/** A repository on disk with `master` published on a GitHub that is not there. */
export class PushScenario {
    readonly github: FakeGitHub;
    readonly #folder: string;
    environment: NodeJS.ProcessEnv;

    constructor() {
        this.#folder = mkdtempSync(join(tmpdir(), 'git-as-app-'));
        onTestFinished(() => {
            rmSync(this.#folder, { recursive: true, force: true });
        });
        this.environment = {
            PATH: process.env['PATH'],
            HOME: this.#folder,
            GIT_CONFIG_NOSYSTEM: '1',
            GIT_AUTHOR_NAME: 'Local',
            GIT_AUTHOR_EMAIL: 'local@acme.test',
            GIT_COMMITTER_NAME: 'Local',
            GIT_COMMITTER_EMAIL: 'local@acme.test',
            GH_TOKEN: 'token-of-the-app',
        };
        mkdirSync(join(this.#folder, 'local'));
        mkdirSync(join(this.#folder, 'github'));
        this.github = new FakeGitHub(join(this.#folder, 'github'));
        this.github.git(['init', '--quiet', '--bare', '--initial-branch=master']);
        this.git('init', '--quiet', '--initial-branch=master');
        this.git('remote', 'add', 'origin', REMOTE_URL);
        this.git('config', `url.${join(this.#folder, 'github')}.insteadOf`, REMOTE_URL);
        this.commit('first', { 'README.md': 'hello\n', 'src/old.txt': 'old\n' });
        this.git('push', '--quiet', 'origin', 'master');
    }

    git(...commandArguments: string[]): string {
        return this.gitWithInput('', ...commandArguments);
    }

    gitWithInput(input: string | Buffer, ...commandArguments: string[]): string {
        const result = spawnSync('git', commandArguments, {
            cwd: join(this.#folder, 'local'),
            env: this.environment,
            input,
        });
        if (result.status !== 0) throw new Error(result.stderr.toString());

        return result.stdout.toString().trim();
    }

    writeFile(path: string, content: string | Buffer, mode = 0o644): void {
        const target = join(this.#folder, 'local', path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
        chmodSync(target, mode);
    }

    commit(message: string, files: Record<string, string> = {}): string {
        for (const [path, content] of Object.entries(files)) this.writeFile(path, content);
        this.git('add', '--all');
        this.git('commit', '--quiet', '--allow-empty', '--message', message);

        return this.git('rev-parse', 'HEAD');
    }

    /** What somebody else would do: a commit straight on the published branch. */
    commitOnGitHub(branchName: string, message: string): string {
        const reference = `refs/heads/${branchName}`;
        const identity = {
            GIT_AUTHOR_NAME: 'Other',
            GIT_AUTHOR_EMAIL: 'other@acme.test',
            GIT_COMMITTER_NAME: 'Other',
            GIT_COMMITTER_EMAIL: 'other@acme.test',
        };
        const id = this.github.git(
            ['commit-tree', `${reference}^{tree}`, '-p', reference, '-m', message],
            undefined,
            identity
        );
        this.github.git(['update-ref', reference, id]);

        return id;
    }

    async push(...commandArguments: string[]): Promise<PushResultInterface> {
        const output: string[] = [];
        const errors: string[] = [];
        const exitCode = await runCommandLine(['push', ...commandArguments], {
            workingDirectory: join(this.#folder, 'local'),
            environment: this.environment,
            terminal: {
                writeOutput: (text) => output.push(text),
                writeError: (text) => errors.push(text),
            },
            sendRequest: this.github.sendRequest,
        });

        return { exitCode, output: output.join('\n'), errors: errors.join('\n') };
    }

    getPublishedId(branchName: string): string {
        return this.github.git(['rev-parse', `refs/heads/${branchName}`]);
    }

    listPublishedSubjects(branchName: string): string[] {
        return this.github.git(['log', '--format=%s', `refs/heads/${branchName}`]).split('\n');
    }

    /** The published branch and the local one hold the same files, and the local one follows it. */
    isInStep(branchName: string): boolean {
        const id = this.getPublishedId(branchName);

        return (
            this.git('rev-parse', `refs/heads/${branchName}`) === id &&
            this.git('rev-parse', `refs/remotes/origin/${branchName}`) === id &&
            this.git('status', '--porcelain') === ''
        );
    }
}

/** A scenario where `topic` is checked out, published, and has one commit more than `master`. */
export async function startWithPublishedBranch(): Promise<PushScenario> {
    const scenario = new PushScenario();
    scenario.git('switch', '--quiet', '--create', 'topic');
    scenario.commit('second', { 'a.txt': 'a\n' });
    const { exitCode } = await scenario.push();
    expect(exitCode).toBe(0);

    return scenario;
}
