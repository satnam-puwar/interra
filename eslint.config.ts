import tseslint from 'typescript-eslint';
import checkFile from 'eslint-plugin-check-file';
import stylisticJs from '@stylistic/eslint-plugin';
import boundaries from 'eslint-plugin-boundaries';
import { recommended } from 'eslint-plugin-boundaries/config';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';

export default [
  {
    ignores: [
      '**/node_modules/',
      '.git',
      './data',
      '**/coverage/',
      '.vscode',
      'pnpm*',
      './dist',
      // Ignore compiled Azure Functions JS bundles
      'services/**/dist/**',
      // Ignore helper scripts under proximity-alerts (used only for local testing)
      'services/proximity-alerts/**/scripts/**',
      './pnpm-store',
    ],
  },
  {
    files: ['services/**/*.ts', 'lib/**/*.ts'],
    ignores: [
      // 'services/**/*.spec.ts',
      'services/**/vitest.config.ts',
    ],
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: './tsconfig.json',
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      'check-file': checkFile,
      '@stylistic': stylisticJs,
      boundaries,
    },
    settings: {
      ...recommended.settings,
      // Define DDD layers element types; order from most specific file patterns to broader folders
      'boundaries/elements': [
        // Capture service name so future cross-service restrictions are possible
        {
          type: 'composition-root',
          pattern: 'services/*/di.ts',
          mode: 'file',
          capture: ['service'],
        },
        { type: 'entrypoint', pattern: 'services/*/main.ts', mode: 'file', capture: ['service'] },
        { type: 'domain', pattern: 'services/*/domain', mode: 'folder', capture: ['service'] },
        { type: 'app', pattern: 'services/*/app', mode: 'folder', capture: ['service'] },
        { type: 'adapters', pattern: 'services/*/adapters', mode: 'folder', capture: ['service'] },
        {
          type: 'infrastructure',
          pattern: 'services/*/infrastructure',
          mode: 'folder',
          capture: ['service'],
        },
        { type: 'shared', pattern: 'lib', mode: 'folder' },
      ],
      'boundaries/dependency-nodes': ['import', 'export'],
      'boundaries/ignore': ['**/*.spec.ts', '**/tests/**'],
      // Enable TS path alias resolution so @domain/* etc are resolved to files
      'import/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: ['./tsconfig.json'],
        },
      },
    },
    rules: {
      /**
       * Base rules
       */
      semi: 'error',
      'prefer-const': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/class-methods-use-this': 'error',
      '@typescript-eslint/dot-notation': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'variable',
          format: ['camelCase', 'UPPER_CASE'],
        },
        {
          selector: 'function',
          format: ['camelCase'],
        },
        {
          selector: 'typeLike',
          format: ['PascalCase'],
        },
      ],
      'lines-between-class-members': [
        'error',
        {
          enforce: [
            {
              prev: 'method',
              next: 'method',
              blankLine: 'always',
            },
          ],
        },
      ],
      '@typescript-eslint/strict-boolean-expressions': 'error',
      '@typescript-eslint/consistent-type-exports': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-base-to-string': 'error',
      '@typescript-eslint/no-dupe-class-members': 'error',
      '@typescript-eslint/no-duplicate-enum-values': 'error',
      '@typescript-eslint/no-duplicate-type-constituents': 'error',
      '@typescript-eslint/no-empty-function': 'error',
      '@typescript-eslint/no-empty-interface': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-for-in-array': 'error',
      '@typescript-eslint/no-loop-func': 'error',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
      '@typescript-eslint/no-misused-spread': 'error',
      '@typescript-eslint/no-require-imports': 'error',
      'no-use-before-define': 'off',
      '@typescript-eslint/no-use-before-define': ['error', { functions: false, classes: false }],
      'no-useless-constructor': 'off',
      '@typescript-eslint/no-useless-constructor': 'error',
      '@typescript-eslint/no-useless-empty-export': 'error',
      '@typescript-eslint/no-wrapper-object-types': 'error',
      'prefer-destructuring': 'off',
      '@typescript-eslint/prefer-destructuring': 'error',
      '@typescript-eslint/prefer-find': 'error',
      '@typescript-eslint/prefer-for-of': 'error',
      '@typescript-eslint/prefer-nullish-coalescing': 'error',
      '@typescript-eslint/prefer-optional-chain': 'error',
      'prefer-promise-reject-errors': 'off',
      '@typescript-eslint/prefer-promise-reject-errors': 'error',
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/prefer-string-starts-ends-with': 'error',
      '@typescript-eslint/promise-function-async': 'error',
      'require-await': 'off',
      '@typescript-eslint/require-await': 'error',
      '@typescript-eslint/restrict-plus-operands': 'error',
      '@typescript-eslint/restrict-template-expressions': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/use-unknown-in-catch-callback-variable': 'error',

      /**
       * The rules for stylistic linting can be found here https://eslint.style/packages/default
       */
      '@stylistic/indent': ['error', 2, { SwitchCase: 1 }],
      '@stylistic/max-len': [
        'error',
        {
          code: 120,
          ignoreUrls: true,
          ignoreTemplateLiterals: true,
          ignoreStrings: true,
          ignoreRegExpLiterals: true,
        },
      ],
      '@stylistic/wrap-regex': 'error',
      '@stylistic/array-bracket-spacing': 'error',
      '@stylistic/arrow-spacing': 'error',
      '@stylistic/block-spacing': 'error',
      '@stylistic/comma-spacing': 'error',
      '@stylistic/function-call-spacing': 'error',
      '@stylistic/key-spacing': 'error',
      '@stylistic/keyword-spacing': 'error',
      '@stylistic/no-mixed-spaces-and-tabs': 'error',
      '@stylistic/no-multi-spaces': 'error',
      '@stylistic/no-trailing-spaces': 'error',
      '@stylistic/no-whitespace-before-property': 'error',
      '@stylistic/rest-spread-spacing': 'error',
      '@stylistic/semi-spacing': 'error',
      '@stylistic/space-before-blocks': 'error',
      '@stylistic/space-in-parens': 'error',
      '@stylistic/space-infix-ops': 'error',
      '@stylistic/space-unary-ops': 'error',
      '@stylistic/switch-colon-spacing': 'error',
      '@stylistic/nonblock-statement-body-position': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      /**
       * File naming conventions
       */
      'check-file/filename-naming-convention': [
        'error',
        {
          '*.{js,ts}': 'KEBAB_CASE',
        },
      ],
      // Architectural boundaries (DDD layers)
      ...recommended.rules,
      'boundaries/element-types': [
        'error',
        {
          // Start restrictive and explicitly allow safe directions
          default: 'disallow',
          message: '${file.type} cannot import ${dependency.type}',
          rules: [
            {
              from: ['domain'],
              allow: ['domain', 'shared'],
            },
            {
              from: ['app'],
              allow: ['app', 'domain', 'shared'],
            },
            {
              from: ['adapters'],
              allow: ['adapters', 'app', 'domain', 'shared', 'composition-root'],
              // still disallow infra even if allowed list broader later
              disallow: ['infrastructure'],
              message: 'Adapters must not depend directly on infrastructure layer',
            },
            {
              from: ['infrastructure'],
              allow: ['infrastructure', 'domain', 'shared'],
              disallow: ['app', 'adapters'],
            },
            {
              from: ['composition-root'],
              allow: ['domain', 'app', 'adapters', 'infrastructure', 'shared', 'composition-root'],
            },
            {
              from: ['entrypoint'],
              allow: ['composition-root', 'shared', 'adapters'],
            },
          ],
        },
      ],
      'boundaries/no-private': 'error',
    },
  },
  {
    // Rules that apply only to test specification files and related test configs
    files: [
      'services/**/*.spec.ts',
      'services/**/__tests__/**/*.ts',
      'services/**/vitest.config.ts',
      'lib/**/*.spec.ts',
    ],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        // Let tests be linted even if excluded from tsconfig projects
        allowDefaultProject: true,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  eslintPluginPrettierRecommended,
];
