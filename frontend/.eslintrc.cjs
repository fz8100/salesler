module.exports = {
  extends: ['next/core-web-vitals', 'next/typescript'],
  parserOptions: {
    tsconfigRootDir: __dirname,
  },
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]",
        message: 'Use Tailwind classes or designTokens.ts. No inline hex colors.',
      },
    ],
  },
  overrides: [
    {
      files: ['src/lib/designTokens.ts', 'src/app/manifest.ts'],
      rules: {
        'no-restricted-syntax': 'off',
      },
    },
  ],
};
