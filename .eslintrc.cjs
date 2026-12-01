module.exports = {
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
  ],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
  },
  plugins: ['react'],
  settings: {
    react: { version: 'detect' },
  },
  rules: {
    // Enforce snake_case for variables, functions, and parameters
    camelcase: 'off',
    'id-match': [
      'error',
      '^_?[a-z][a-z0-9]*(_[a-z0-9]+)*$|^[A-Z][a-zA-Z0-9]*$',
      {
        properties: false,
        onlyDeclarations: false,
        ignoreDestructuring: false,
      },
    ],
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
  },
};
