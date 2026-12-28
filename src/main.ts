#!/usr/bin/env node
import { runCommandLine } from './command-line/run-command-line.ts';

process.exitCode = runCommandLine(process.argv.slice(2), {
    writeOutput: (text) => process.stdout.write(`${text}\n`),
    writeError: (text) => process.stderr.write(`${text}\n`),
});
