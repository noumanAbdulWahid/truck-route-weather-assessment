import js from '@eslint/js';
import ts from 'typescript-eslint';

export default [
    { ignores: ['dist/**'] },
    ...[js.configs.recommended, ...ts.configs.recommendedTypeChecked].map(
        (config) => ({
            ...config,
            files: ['src/**/*.{ts,tsx}', 'vite.config.ts'],
        }),
    ),
    {
        files: ['src/**/*.{ts,tsx}', 'vite.config.ts'],
        languageOptions: {
            parserOptions: {
                projectService: true,
                tsconfigRootDir: import.meta.dirname,
            },
        },
    },
];
