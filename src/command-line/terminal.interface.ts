/** Where the command writes for whoever started it. */
export interface TerminalInterface {
    writeOutput(text: string): void;
    writeError(text: string): void;
}
