/** The push stops, with a reason to tell whoever started it, and the published branch stays as it was. */
export class PushRefusedError extends Error {
    override readonly name = 'PushRefusedError';
}
