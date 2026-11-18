
import fs from "fs-extra";
import path from "path";

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  ".tanstack",
  ".output",
  "dist",
  "build",
  "coverage",
]);

/**
 * Initialize a generated project from a starter template.
 *
 * Copies the starter only if the destination does not exist.
 * Existing project directories are never deleted or overwritten.
 *
 * @param {Object} options
 * @param {string} options.starterDir
 * @param {string} options.projectRoot
 * @param {string} options.projectId
 */
export async function initializeTanstackProject({
  starterDir,
  projectRoot,
  projectId,
}) {
  if (!starterDir || !projectRoot) {
    throw new Error(
      "starterDir and projectRoot are required."
    );
  }

  const resolvedStarter = path.resolve(starterDir);
  const resolvedProject = path.resolve(projectRoot);

  if (resolvedStarter === resolvedProject) {
    throw new Error(
      "Starter directory and project directory must be different."
    );
  }

  if (!(await fs.pathExists(resolvedStarter))) {
    throw new Error(
      `TanStack starter not found: ${resolvedStarter}`
    );
  }

  if (projectId && !/^[a-zA-Z0-9_-]+$/.test(projectId)) {
    throw new Error("Invalid projectId.");
  }

  // Never overwrite an existing project.
  if (await fs.pathExists(resolvedProject)) {
    throw new Error(
      `Project already exists: ${resolvedProject}`
    );
  }

  await fs.ensureDir(path.dirname(resolvedProject));

  try {
    await fs.copy(resolvedStarter, resolvedProject, {
      overwrite: false,
      errorOnExist: false,

      filter: (src) => {
        const relative = path.relative(
          resolvedStarter,
          src
        );

        if (!relative) {
          return true;
        }

        return !relative
          .split(path.sep)
          .some((part) => EXCLUDED_DIRS.has(part));
      },
    });

    console.log("[Project Initializer] Project initialized:", {
      projectId: projectId || null,
      projectRoot: resolvedProject,
    });

    return {
      projectId: projectId || null,
      projectRoot: resolvedProject,
      initialized: true,
    };
  } catch (error) {
    // Remove only a destination created by this failed attempt.
    await fs.remove(resolvedProject).catch(() => {});

    throw new Error(
      `Failed to initialize project: ${error.message}`
    );
  }
}
