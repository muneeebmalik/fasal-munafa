// ESLint flat config. Run with: npx eslint src tests
export default [
  {
    files: ["src/**/*.js", "tests/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        localStorage: "readonly",
        console: "readonly",
        module: "writable",
        require: "readonly",
        process: "readonly",
      },
    },
    rules: {
      "no-unused-vars": ["warn", { "argsIgnorePattern": "^_" }],
      "no-undef": "warn",
      "eqeqeq": ["error", "smart"],
      "no-var": "error",
      "prefer-const": "warn",
    },
  },
];
