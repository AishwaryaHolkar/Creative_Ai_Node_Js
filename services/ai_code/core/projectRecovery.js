import fs from "fs-extra";
import path from "path";

import { runBuildValidation }
  from "./qualityGate.js";

import {
  repairCodeErrors
} from "./modelGateway.js";

import {
  runESLintValidation
} from "./eslintValidator.js";

export async function runBuildRepairLoop({
  projectRoot,
  writer,
  maxIterations = 3,
}) {
  let iteration = 0;

  while (iteration < maxIterations) {
    iteration++;

    console.log(
      `\nBuild Repair Iteration ${iteration}`
    );

    const buildResult =
      runBuildValidation(projectRoot);

    if (buildResult.success) {
      console.log(
        "Build repair successful"
      );

      return true;
    }

    const errorText = [
      buildResult.errors,
      buildResult.output,
    ]
      .filter(Boolean)
      .join("\n");

    const failingFiles =
      extractFailingFiles(
        errorText
      );

    if (!failingFiles.length) {
      console.log(
        "Could not identify failing files"
      );

      return false;
    }

    const files = [];

    for (const filePath of failingFiles) {
      try {
        const absolutePath =
          path.join(
            projectRoot,
            filePath
          );

        const content =
          await fs.readFile(
            absolutePath,
            "utf8"
          );

        files.push({
          filePath,
          content,
        });
      } catch (err) {
        console.warn(
          `Failed to read ${filePath}: ${err.message}`
        );
      }
    }

    if (!files.length) {
      return false;
    }

    try {
      writer.setAllowedPaths(
        files.map((file) => file.filePath)
      );

      writer.setAllowOverwrite(true);

      await repairCodeErrors({
        errors: errorText,
        errorType: "build",
        files,
        onChunk: (chunk) =>
          writer.feed(chunk),
      });

      writer.finish();
    } finally {
      writer.setAllowOverwrite(false);
      writer.setAllowedPaths(null);
    }

    const repairedBuildResult =
      runBuildValidation(projectRoot);

    if (repairedBuildResult.success) {
      console.log(
        "Build repair successful"
      );

      return true;
    }
  }

  console.log(
    "Max build repair iterations reached"
  );

  return false;
}

function extractFailingFiles(buildErrors = "") {
  const matches =
    String(buildErrors).match(
      /src[\\/][^\s:)"'`]+/g
    ) || [];

  return [
    ...new Set(
      matches
        .map((filePath) =>
          filePath
            .replace(/\\/g, "/")
            .replace(/[)"'`.,;]+$/g, "")
        )
        .filter((filePath) =>
          /\.(jsx?|tsx?|css|json)$/.test(filePath)
        )
    ),
  ];
}


export async function runESLintRepairLoop({
  projectRoot,
  writer,
  maxIterations = 3,
}) {
  let iteration = 0;

  while (iteration < maxIterations) {
    iteration++;

    console.log(
      `\nESLint Repair Iteration ${iteration}`
    );

    const lintResult =
      runESLintValidation(projectRoot);

    if (lintResult.success) {
      console.log(
        "ESLint validation successful"
      );

      return true;
    }

    const failingFiles = [
      ...new Set(
        lintResult.errors
          .map((error) => error.file)
          .filter(Boolean)
      ),
    ];

    if (!failingFiles.length) {
      console.log(
        "Could not identify ESLint failing files"
      );

      return false;
    }

    const files = [];

    for (const filePath of failingFiles) {
      try {
        const absolutePath =
          path.join(
            projectRoot,
            filePath
          );

        const content =
          await fs.readFile(
            absolutePath,
            "utf8"
          );

        files.push({
          filePath,
          content,
        });
      } catch (err) {
        console.warn(
          `Failed to read ${filePath}: ${err.message}`
        );
      }
    }

    if (!files.length) {
      return false;
    }

    const errorText =
      lintResult.errors
        .map((error) =>
          [
            `${error.file}:${error.line}:${error.column}`,
            error.rule
              ? `[${error.rule}]`
              : "",
            error.message,
          ]
            .filter(Boolean)
            .join(" ")
        )
        .join("\n");

    try {
      writer.setAllowedPaths(
        files.map(
          (file) => file.filePath
        )
      );

      writer.setAllowOverwrite(true);

      await repairCodeErrors({
        errors: errorText,
        errorType: "eslint",
        files,
        onChunk: (chunk) =>
          writer.feed(chunk),
      });

      writer.finish();
    } finally {
      writer.setAllowOverwrite(false);
      writer.setAllowedPaths(null);
    }
  }

  console.log(
    "Max ESLint repair iterations reached"
  );

  return false;
}
