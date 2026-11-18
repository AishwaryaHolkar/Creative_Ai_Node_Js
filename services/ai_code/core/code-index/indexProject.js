import fs from "fs/promises";
import path from "path";

import { parseJavaScript } from "./parser.js";
import { extractFileStructure } from "./extract.js";

const SOURCE_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
]);

const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  "dist",
  "build",
  ".git",
]);


async function collectFiles(dir) {

  const entries =
    await fs.readdir(
      dir,
      {
        withFileTypes: true,
      }
    );

  const files = [];

  for (const entry of entries) {

    if (
      IGNORED_DIRECTORIES.has(
        entry.name
      )
    ) {
      continue;
    }

    const fullPath =
      path.join(
        dir,
        entry.name
      );

    if (entry.isDirectory()) {

      files.push(
        ...(await collectFiles(
          fullPath
        ))
      );

      continue;
    }

    const extension =
      path
        .extname(entry.name)
        .toLowerCase();

    if (
      SOURCE_EXTENSIONS.has(
        extension
      )
    ) {
      files.push(fullPath);
    }
  }

  return files;
}


export async function buildProjectCodeIndex(
  projectRoot
) {

  if (!projectRoot) {
    throw new Error(
      "projectRoot is required"
    );
  }

  const files =
    await collectFiles(
      projectRoot
    );

  const index = [];

  for (const filePath of files) {

    const relativePath =
      path
        .relative(
          projectRoot,
          filePath
        )
        .replaceAll(
          path.sep,
          "/"
        );

    const source =
      await fs.readFile(
        filePath,
        "utf8"
      );

    try {

      const tree =
        parseJavaScript(
          source
        );

      const structure =
        extractFileStructure(
          tree,
          source
        );

      index.push({
        filePath:
          relativePath,

        ...structure,
      });

    } catch (error) {

      console.error(
        `[Code Index] Failed to parse ${relativePath}:`,
        error.message || error
      );

      index.push({
        filePath:
          relativePath,

        parseError:
          error.message ||
          String(error),
      });
    }
  }

  console.log(
    `[Code Index] Indexed ${index.length} files`
  );

  return index;
}