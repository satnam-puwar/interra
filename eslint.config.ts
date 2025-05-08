import typescriptParser from '@typescript-eslint/parser';
import typescriptPlugin from '@typescript-eslint/eslint-plugin';
// @ts-ignore
import checkFile from 'eslint-plugin-check-file';
import stylisticJs from '@stylistic/eslint-plugin-js';

export default [
  { ignores: ['**/node_modules/', '.git', './data'] },
  {
    files: ['**/*.ts'],
    ignores: ['**/node_modules/', '.git', './data'],
    linterOptions: {
      reportUnusedDisableDirectives: 'error'
    },
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        projectService: './tsconfig.json',
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': typescriptPlugin,
      'check-file': checkFile,
      '@stylistic/js': stylisticJs
    },
    rules: {
      /**
       * Base rules
       */
      'semi': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/explicit-function-return-type": "error",
      '@typescript-eslint/class-methods-use-this': 'error',
      '@typescript-eslint/dot-notation': 'error',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          'selector': 'variable',
          'format': [
            'camelCase',
            'UPPER_CASE'
          ]
        },
        {
          'selector': 'function',
          'format': [
            'camelCase',
          ]
        },
        {
          'selector': 'typeLike',
          'format': [
            'PascalCase'
          ]
        }
      ],
      'lines-between-class-members': [
        'error',
        {
          'enforce': [
            {
              'prev': 'method',
              'next': 'method',
              'blankLine': 'always'
            }
          ]
        }
      ],
      "@typescript-eslint/strict-boolean-expressions": "error",
      "@typescript-eslint/consistent-type-exports": "error",
      "@typescript-eslint/consistent-type-imports": 'error',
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
      '@stylistic/js/indent': [
        'error',
        2,
        { "SwitchCase": 1 }
      ],
      '@stylistic/js/max-len': [
        'error',
        {
          code: 120,
          ignoreUrls: true,
          ignoreTemplateLiterals: true,
          ignoreStrings: true,
          ignoreRegExpLiterals: true,
        }],
      '@stylistic/js/wrap-regex': 'error',
      '@stylistic/js/array-bracket-spacing': 'error',
      '@stylistic/js/arrow-spacing': 'error',
      '@stylistic/js/block-spacing': 'error',
      '@stylistic/js/comma-spacing': 'error',
      '@stylistic/js/function-call-spacing': 'error',
      '@stylistic/js/key-spacing': 'error',
      '@stylistic/js/keyword-spacing': 'error',
      '@stylistic/js/no-mixed-spaces-and-tabs': 'error',
      '@stylistic/js/no-multi-spaces': 'error',
      '@stylistic/js/no-trailing-spaces': 'error',
      '@stylistic/js/no-whitespace-before-property': 'error',
      '@stylistic/js/rest-spread-spacing': 'error',
      '@stylistic/js/semi-spacing': 'error',
      '@stylistic/js/space-before-blocks': 'error',
      '@stylistic/js/space-in-parens': 'error',
      '@stylistic/js/space-infix-ops': 'error',
      '@stylistic/js/space-unary-ops': 'error',
      '@stylistic/js/switch-colon-spacing': 'error',
      '@stylistic/js/nonblock-statement-body-position': 'error',
      /**
       * File naming conventions
       */
      'check-file/filename-naming-convention': [
        "error",
        {
          '*.{js,ts}': 'KEBAB_CASE'
        }
      ]
    },
  },
  //globally applied file and ignore rules
  {
    ignores: ['node_modules/', '.git', 'dist/', 'build/', 'coverage/', '**/cdk.out/', 'vitest.config.ts', 'eslint.config.ts', '*.sql'],
  },
];