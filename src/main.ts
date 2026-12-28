#!/usr/bin/env node
import { runCommandLine } from './command-line/run-command-line.ts';

process.exitCode = await runCommandLine(process.argv.slice(2), {
    workingDirectory: process.cwd(),
    environment: process.env,
    terminal: {
        writeOutput: (text) => process.stdout.write(`${text}\n`),
        writeError: (text) => process.stderr.write(`${text}\n`),
    },
    sendRequest: fetch,
});
