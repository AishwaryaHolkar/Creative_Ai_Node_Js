
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Tested package compatibility rules.
 * Add overrides only after verifying compatibility.
 */
const PACKAGE_COMPATIBILITY = {
  "tesseract.js": {
    version: "*",
    overrides: {
      "wasm-feature-detect": "1.8.0",
    },
  },
};

/**
 * Adds npm packages declared in CONTRACT.external_integrations
 * and applies known dependency compatibility overrides.
 *
 * @param {string} projectRoot
 * @param {Array} externalIntegrations
 * @returns {Promise<{
 *   added: string[],
 *   existing: string[],
 *   overrides: string[]
 * }>}
 */
export async function updateProjectDependencies(
  projectRoot,
  externalIntegrations = []
) {
  const packageJsonPath = path.join(projectRoot, "package.json");

  const content = await fs.readFile(packageJsonPath, "utf8");
  const packageJson = JSON.parse(content);

  packageJson.dependencies ??= {};

  const added = [];
  const existing = [];
  const appliedOverrides = {};

  for (const integration of externalIntegrations) {
    if (integration.mode !== "npm_package") continue;

    for (const pkg of integration.package_requirements ?? []) {
      const { name, version } = pkg;

      if (!name) continue;

      const compatibility = PACKAGE_COMPATIBILITY[name];

      if (packageJson.dependencies[name]) {
        existing.push(name);
      } else {
        packageJson.dependencies[name] =
          version || compatibility?.version || "*";

        added.push(name);
      }

      // Apply verified transitive dependency overrides.
      if (compatibility?.overrides) {
        Object.assign(appliedOverrides, compatibility.overrides);
      }
    }
  }

  if (Object.keys(appliedOverrides).length > 0) {
    packageJson.overrides ??= {};

    Object.assign(
      packageJson.overrides,
      appliedOverrides
    );
  }

  await fs.writeFile(
    packageJsonPath,
    JSON.stringify(packageJson, null, 2) + "\n",
    "utf8"
  );

  return {
    added,
    existing,
    overrides: Object.keys(appliedOverrides),
  };
}
