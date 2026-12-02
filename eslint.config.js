import js from '@eslint/js';
import ts from 'typescript-eslint';
export default ts.config({ignores:['dist/**','node_modules/**','.runtime/**','test-results/**','playwright-report/**']}, js.configs.recommended, ts.configs.recommended, {files:['**/*.ts','**/*.tsx'], rules:{'no-undef':'off'}});
