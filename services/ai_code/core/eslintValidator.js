import fs from "fs-extra";
import path from "path";
import { spawnSync } from "child_process";

const ESLINT_CONFIG = `import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default [
  {
    ignores: ["dist", "node_modules"],
  },

  js.configs.recommended,

  {
    files: ["**/*.{js,jsx}"],

    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",

      globals: {
        ...globals.browser,
        ...globals.node,
      },

      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },

    plugins: {
      react,
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },

    settings: {
      react: {
        version: "detect",
      },
    },

    rules: {
      "no-unused-vars": "off",
      "no-undef": "error",

      "react/react-in-jsx-scope": "off",
      "react/prop-types": "off",

      ...reactHooks.configs.recommended.rules,

      "react-refresh/only-export-components": "off",
    },
  },
];
`;

export async function ensureESLintConfig(projectRoot) {
  const configPath = path.join(
    projectRoot,
    "eslint.config.js"
  );

  await fs.writeFile(
    configPath,
    ESLINT_CONFIG,
    "utf8"
  );

  console.log(
    "ESLint config created:",
    configPath
  );

  return configPath;
}

export function runESLintValidation(projectRoot) {
  const eslintCommand =
    process.platform === "win32"
      ? "node_modules/.bin/eslint.cmd"
      : "node_modules/.bin/eslint";

  const result = spawnSync(
    eslintCommand,
    ["src", "--format", "json"],
    {
      cwd: projectRoot,
      encoding: "utf8",
      shell: false,
    }
  );

  if (result.error) {
    return {
      success: false,
      errors: [
        {
          type: "eslint_execution",
          message: result.error.message,
        },
      ],
    };
  }

  let files = [];

  try {
    files = JSON.parse(
      result.stdout || "[]"
    );
  } catch {
    return {
      success: false,
      errors: [
        {
          type: "eslint_execution",
          message:
            result.stderr ||
            "Failed to parse ESLint output",
        },
      ],
    };
  }

  const errors = [];

  for (const file of files) {
    for (const message of file.messages || []) {
      // Only actual errors go to repair.
      if (message.severity !== 2) {
        continue;
      }

      errors.push({
        file: path.relative(
          projectRoot,
          file.filePath
        ).replace(/\\/g, "/"),
        line: message.line,
        column: message.column,
        rule: message.ruleId,
        message: message.message,
      });
    }
  }

  return {
    success: errors.length === 0,
    errors,
    raw: files,
  };
}