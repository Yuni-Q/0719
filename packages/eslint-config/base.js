import eslint from "@eslint/js";
import typescriptEslint from "typescript-eslint";

export default [
  {
    ignores: [
      "**/src/generated/schema.ts",
      "**/dist/**",
      "**/.next/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
    ],
  },
  eslint.configs.recommended,
  ...typescriptEslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },
  {
    ...typescriptEslint.configs.disableTypeChecked,
    files: ["**/*.{js,mjs,cjs}"],
  },
];
