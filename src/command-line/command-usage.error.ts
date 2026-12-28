/** The command was written in a way it does not understand. */
export class CommandUsageError extends Error {
    override readonly name = 'CommandUsageError';
}
