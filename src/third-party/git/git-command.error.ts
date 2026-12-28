export class GitCommandError extends Error {
    override readonly name = 'GitCommandError';
    readonly exitCode: number | null;

    constructor(commandArguments: readonly string[], exitCode: number | null, reason: string) {
        super(`git ${commandArguments.join(' ')}: ${reason}`);
        this.exitCode = exitCode;
    }
}
