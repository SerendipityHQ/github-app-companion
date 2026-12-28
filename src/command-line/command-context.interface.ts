import type { RequestSenderType } from '../third-party/github/github-client.ts';
import type { TerminalInterface } from './terminal.interface.ts';

/** What the command reaches outside itself. */
export interface CommandContextInterface {
    readonly workingDirectory: string;
    readonly environment: NodeJS.ProcessEnv;
    readonly terminal: TerminalInterface;
    readonly sendRequest: RequestSenderType;
}
