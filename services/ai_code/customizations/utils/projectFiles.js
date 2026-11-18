import fs from "fs/promises";
import path from "path";

import {
  isPathInsideProject,
  normalizeProjectFilePath,
} from "./pathUtils.js";

const SOURCE_EXTENSIONS =
  new Set([
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".css",
    ".scss",
    ".json",
    ".html",
  ]);

const IGNORED_DIRS =
  new Set([
    ".git",
    "dist",
    "build",
    "node_modules",
    ".next",
    "coverage",
  ]);

export async function collectSourceFiles(projectRoot) {
  const allFiles =
    await collectProjectFiles(projectRoot);

  return allFiles.filter((filePath) =>
    SOURCE_EXTENSIONS.has(
      path.extname(filePath).toLowerCase()
    )
  );
}

export async function readCompleteFiles({
  projectRoot,
  selectedPaths,
  allowedPaths,
}) {
  const allowed =
    new Set(allowedPaths);

  const files = [];

  for (const filePath of selectedPaths) {
    const safePath =
      normalizeProjectFilePath(filePath);

    if (
      !allowed.has(safePath) ||
      !isPathInsideProject({
        projectRoot,
        filePath: safePath,
      })
    ) {
      continue;
    }

    try {
      const content =
        await fs.readFile(
          path.join(projectRoot, safePath),
          "utf8"
        );

      files.push({
        path: safePath,
        content,
      });
    } catch (error) {
      console.warn(
        `Failed to read customization file ${safePath}: ${error.message}`
      );
    }
  }

  return files;
}

async function collectProjectFiles(projectRoot) {
  const files = [];

  async function walk(currentDir) {
    const entries =
      await fs.readdir(
        currentDir,
        {
          withFileTypes: true,
        }
      );

    for (const entry of entries) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }

      const absolutePath =
        path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        await walk(absolutePath);
        continue;
      }

      files.push(
        path
          .relative(projectRoot, absolutePath)
          .replace(/\\/g, "/")
      );
    }
  }

  await walk(projectRoot);

  return files.sort();
}
