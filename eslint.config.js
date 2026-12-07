// @ts-check
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const tseslint = require('typescript-eslint');
const angular = require('angular-eslint');


// ---- Architecture boundaries (PRD §8.2) ----
const firebaseOnlyInDataLayer = {
  paths: [
    { name: 'firebase/firestore', message: 'Use a repository in src/app/data instead.' },
    { name: 'firebase/firestore/lite', message: 'Use a repository in src/app/data instead.' },
    { name: 'firebase/auth', message: 'Use AuthStore from core/auth instead.' },
  ],
};
const areas = ['hero', 'patient', 'doctor', 'admin'];
const areaBoundaries = areas.map((area) => ({
  files: [`src/app/features/${area}/**/*.ts`],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        ...firebaseOnlyInDataLayer,
        patterns: [
          {
            regex: `^(\\.\\./)+(features/)?(${areas.filter((a) => a !== area).join('|')})(/|$)`,
            message: 'Feature areas must not import each other. Move shared code to shared/, core/ or data/.',
          },
        ],
      },
    ],
  },
}));

module.exports = defineConfig([
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
    },
  },
  ...areaBoundaries,
  {
    files: ['src/app/shared/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', firebaseOnlyInDataLayer] },
  },
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {},
  },
]);
