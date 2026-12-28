import { spawnSync } from 'node:child_process';

const API_URL = 'https://api.github.com';
const REPOSITORY_PATH = '/repos/acme/tools';

interface TreeEntryInterface {
    path: string;
    mode: string;
    type: string;
    sha: string | null;
}

/**
 * GitHub's API over a bare repository on disk, which Git itself reads and writes. Ids are therefore the
 * real ones, and a push can be checked by looking at the repository.
 */
export class FakeGitHub {
    readonly #repositoryPath: string;
    readonly requests: { method: string; path: string; authorization: string }[] = [];
    isSigning = true;
    /** Runs right before a branch is created or moved, as somebody else's push would. */
    beforeBranchMoves: () => void = () => undefined;
    /** Changes what a request is answered, when it returns something. */
    answerInstead: (path: string) => Response | undefined = () => undefined;

    constructor(repositoryPath: string) {
        this.#repositoryPath = repositoryPath;
    }

    git(commandArguments: string[], input?: string | Buffer, environment = {}): string {
        const result = spawnSync('git', commandArguments, {
            cwd: this.#repositoryPath,
            env: { ...process.env, ...environment },
            ...(input !== undefined && { input }),
        });
        if (result.status !== 0) throw new Error(result.stderr.toString());

        return result.stdout.toString().trim();
    }

    readonly sendRequest = async (url: string, init: RequestInit): Promise<Response> => {
        const { method = 'GET', body } = init;
        const path = url.replace(API_URL, '').replace(REPOSITORY_PATH, '');
        const authorization = new Headers(init.headers).get('authorization') ?? '';
        this.requests.push({ method, path, authorization });
        await Promise.resolve();

        const answer = this.answerInstead(path);
        if (answer !== undefined) return answer;

        return this.#answer(method, path, typeof body === 'string' ? JSON.parse(body) : undefined);
    };

    #answer(method: string, path: string, body: unknown): Response {
        if (method === 'GET' && path === '') {
            return Response.json({ node_id: 'R_1', default_branch: 'master' });
        }
        if (method === 'GET') return this.#answerReference(decodeURIComponent(path));

        switch (path) {
            case '/git/blobs':
                return this.#answerBlob(body as { content: string });
            case '/git/trees':
                return this.#answerTree(body as { base_tree?: string; tree: TreeEntryInterface[] });
            case '/git/commits':
                return this.#answerCommit(
                    body as { message: string; tree: string; parents: string[] }
                );
            case '/git/refs':
                return this.#answerNewReference(body as { ref: string; sha: string });
            case '/graphql':
                return this.#answerUpdateRefs(body as Parameters<typeof this.updateReference>[0]);
            default:
                return Response.json({ message: `unexpected ${method} ${path}` }, { status: 500 });
        }
    }

    #answerReference(path: string): Response {
        try {
            const reference = path.replace('/git/ref/', 'refs/');
            const sha = this.git(['rev-parse', '--verify', '--quiet', reference]);

            return Response.json({ object: { sha } });
        } catch {
            return Response.json({ message: 'Not Found' }, { status: 404 });
        }
    }

    #answerBlob({ content }: { content: string }): Response {
        const sha = this.git(['hash-object', '-w', '--stdin'], Buffer.from(content, 'base64'));

        return Response.json({ sha }, { status: 201 });
    }

    #answerTree(body: { base_tree?: string; tree: TreeEntryInterface[] }): Response {
        const index = { GIT_INDEX_FILE: `${this.#repositoryPath}/index-of-the-api` };
        this.git(
            body.base_tree === undefined ? ['read-tree', '--empty'] : ['read-tree', body.base_tree],
            undefined,
            index
        );
        const lines = body.tree.map(({ path, mode, sha }) =>
            sha === null ? `0 ${'0'.repeat(40)}\t${path}\0` : `${mode} ${sha}\t${path}\0`
        );
        this.git(['update-index', '-z', '--index-info'], lines.join(''), index);

        return Response.json({ sha: this.git(['write-tree'], undefined, index) }, { status: 201 });
    }

    #answerCommit(body: { message: string; tree: string; parents: string[] }): Response {
        const parents = body.parents.flatMap((parent) => ['-p', parent]);
        const identity = {
            GIT_AUTHOR_NAME: 'acme[bot]',
            GIT_AUTHOR_EMAIL: 'bot@acme.test',
            GIT_COMMITTER_NAME: 'GitHub',
            GIT_COMMITTER_EMAIL: 'noreply@github.com',
        };
        const sha = this.git(['commit-tree', body.tree, ...parents], body.message, identity);
        const verification = this.isSigning
            ? { verified: true, reason: 'valid' }
            : { verified: false, reason: 'unsigned' };

        return Response.json({ sha, verification }, { status: 201 });
    }

    #answerNewReference({ ref, sha }: { ref: string; sha: string }): Response {
        this.beforeBranchMoves();
        try {
            this.git(['update-ref', ref, sha, '0'.repeat(40)]);

            return Response.json({}, { status: 201 });
        } catch {
            return Response.json({ message: 'Reference already exists' }, { status: 422 });
        }
    }

    updateReference(body: {
        variables: {
            input: {
                refUpdates: {
                    name: string;
                    beforeOid?: string;
                    afterOid: string;
                    force: boolean;
                }[];
            };
        };
    }): string | undefined {
        for (const { name, beforeOid, afterOid, force } of body.variables.input.refUpdates) {
            const current = this.git(['rev-parse', name]);
            // GitHub gives no better reason than this one.
            if (beforeOid !== undefined && beforeOid !== current) return 'Something went wrong';
            const isForward = this.git(['rev-list', afterOid]).split('\n').includes(current);
            if (!isForward && !force) return 'rejecting non-fast forward update';
            this.git(['update-ref', name, afterOid]);
        }

        return undefined;
    }

    #answerUpdateRefs(body: Parameters<typeof this.updateReference>[0]): Response {
        this.beforeBranchMoves();
        const message = this.updateReference(body);

        return Response.json(message === undefined ? { data: {} } : { errors: [{ message }] });
    }
}
