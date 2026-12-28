/** Where the command writes for whoever started it. */
export interface TerminalInterface {
    readonly writeOutput: (text: string) => void;
    readonly writeError: (text: string) => void;
}
