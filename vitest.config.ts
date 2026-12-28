import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/**/*.ts'],
            // The entry point only hands the process to the command line, which the tests start directly.
            exclude: ['src/main.ts'],
            thresholds: { lines: 100, functions: 100, statements: 100, branches: 100 },
        },
    },
});
