import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import vue from 'eslint-plugin-vue';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
    {
        ignores: ['dist/**', 'node_modules/**', 'coverage/**']
    },

    js.configs.recommended,
    ...tseslint.configs.recommended,
    ...vue.configs['flat/recommended'],

    {
        files: ['**/*.{js,ts,vue}'],

        languageOptions: {
            globals: {
                ...globals.browser
            }
        },

        rules: {
            'no-var': 'error',
            'prefer-const': 'error',
            'no-debugger': 'warn',
            '@typescript-eslint/no-explicit-any': 'warn',
            'vue/multi-word-component-names': 'off'
        }
    },

    {
        files: ['**/*.vue'],

        languageOptions: {
            parserOptions: {
                parser: tseslint.parser
            }
        }
    },

    prettier
];