// ESLint flat config. Run with: npx eslint src tests
export default [
  {
    // src/modules/*.js are build fragments concatenated into src/app.js;
    // they are linted via the built bundle.
    ignores: ["src/modules/**"],
  },
  {
    files: ["src/**/*.js", "tests/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        localStorage: "readonly",
        sessionStorage: "readonly",
        console: "readonly",
        navigator: "readonly",
        location: "readonly",
        history: "readonly",
        fetch: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        Blob: "readonly",
        Event: "readonly",
        IntersectionObserver: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        getComputedStyle: "readonly",
        performance: "readonly",
        confirm: "readonly",
        alert: "readonly",
        pdfjsLib: "readonly",
        mammoth: "readonly",
        module: "writable",
        require: "readonly",
        process: "readonly",
        __dirname: "readonly",
        global: "readonly",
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
