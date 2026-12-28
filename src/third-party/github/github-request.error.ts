export class GitHubRequestError extends Error {
    override readonly name = 'GitHubRequestError';
    readonly status: number;

    constructor(request: string, status: number, reason: string) {
        super(`GitHub refused ${request} (${status.toString()}): ${reason}`);
        this.status = status;
    }
}
