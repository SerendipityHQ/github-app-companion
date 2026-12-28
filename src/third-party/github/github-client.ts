import { GitHubRequestError } from './github-request.error.ts';

export type RequestSenderType = (url: string, init: RequestInit) => Promise<Response>;

interface GraphQlAnswerInterface {
    readonly errors?: readonly { readonly message: string }[];
}

const DEFAULT_HOST = 'github.com';
const DATA_RESIDENCY_DOMAIN = '.ghe.com';

/** Speaks to the API of one GitHub host, with one token. */
export class GitHubClient {
    readonly #restUrl: string;
    readonly #graphQlUrl: string;
    readonly #token: string;
    readonly #sendRequest: RequestSenderType;

    constructor(host: string, token: string, sendRequest: RequestSenderType) {
        // A GitHub Enterprise Server answers under its own address, the others at `api.<host>`.
        const hasApiHost = host === DEFAULT_HOST || host.endsWith(DATA_RESIDENCY_DOMAIN);
        this.#restUrl = hasApiHost ? `https://api.${host}` : `https://${host}/api/v3`;
        this.#graphQlUrl = hasApiHost ? `${this.#restUrl}/graphql` : `https://${host}/api/graphql`;
        this.#token = token;
        this.#sendRequest = sendRequest;
    }

    async get(path: string): Promise<unknown> {
        return await this.#send('GET', `${this.#restUrl}${path}`, path);
    }

    async post(path: string, body: object): Promise<unknown> {
        return await this.#send('POST', `${this.#restUrl}${path}`, path, body);
    }

    async mutate(mutation: string, input: object): Promise<void> {
        const body = { query: mutation, variables: { input } };
        const answer = await this.#send('POST', this.#graphQlUrl, 'the mutation', body);
        const { errors = [] } = answer as GraphQlAnswerInterface;
        if (errors.length === 0) return;

        throw new GitHubRequestError(
            'the mutation',
            200,
            errors.map(({ message }) => message).join('; ')
        );
    }

    async #send(method: string, url: string, subject: string, body?: object): Promise<unknown> {
        const response = await this.#sendRequest(url, {
            method,
            headers: {
                accept: 'application/vnd.github+json',
                authorization: `Bearer ${this.#token}`,
                'content-type': 'application/json',
                'user-agent': 'github-app-companion',
                'x-github-api-version': '2022-11-28',
            },
            ...(body !== undefined && { body: JSON.stringify(body) }),
        });
        const text = await response.text();
        if (!response.ok) {
            throw new GitHubRequestError(`${method} ${subject}`, response.status, readReason(text));
        }

        return JSON.parse(text);
    }
}

/** GitHub explains itself in JSON, but what stands before it may answer with a page. */
function readReason(text: string): string {
    try {
        const { message } = JSON.parse(text) as { message?: string };

        return message ?? text;
    } catch {
        return text;
    }
}
