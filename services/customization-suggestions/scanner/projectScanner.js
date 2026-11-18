import fs from "fs/promises";
import path from "path";

const IGNORE_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  ".idea",
  ".vscode",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx"
]);

export async function projectScanner(projectUuid) {

  // UUID -> Project Path
  const projectRoot = path.join(
    process.cwd(),
    "tmp",
    "react-gen",
    String(projectUuid)
  );

  const result = {
    framework: "Unknown",
    packageJson: null,

    pages: [],
    components: [],
    layouts: [],
    hooks: [],
    services: [],

    packageNames: []
  };

  result.packageJson = await readPackageJson(projectRoot);
  result.framework = detectFramework(result.packageJson);
  result.packageNames = getPackageNames(result.packageJson);

  await scanDirectory(projectRoot, projectRoot, result);

  return result;
}

async function scanDirectory(root, current, result) {

  const entries = await fs.readdir(current, {
    withFileTypes: true
  });

  for (const entry of entries) {

    if (IGNORE_DIRECTORIES.has(entry.name)) {
      continue;
    }

    const absolutePath = path.join(current, entry.name);

    if (entry.isDirectory()) {
      await scanDirectory(root, absolutePath, result);
      continue;
    }

    const extension = path.extname(entry.name);

    if (!ALLOWED_EXTENSIONS.has(extension)) {
      continue;
    }

    const relativePath = path.relative(root, absolutePath).replace(/\\/g, "/");

    const file = {
      name: path.basename(entry.name, extension),
      relativePath,
      absolutePath
    };

    const lower = relativePath.toLowerCase();

    if (lower.includes("/pages/")) {
      result.pages.push(file);
    } else if (lower.includes("/components/")) {
      result.components.push(file);
    } else if (lower.includes("/layouts/")) {
      result.layouts.push(file);
    } else if (lower.includes("/hooks/")) {
      result.hooks.push(file);
    } else if (lower.includes("/services/")) {
      result.services.push(file);
    }

  }

}

async function readPackageJson(projectRoot) {
  try {
    const packagePath = path.join(projectRoot, "package.json");
    const raw = await fs.readFile(packagePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function detectFramework(packageJson) {
  if (!packageJson) return "Unknown";

  const deps = {
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {})
  };

  if (deps.next) return "Next.js";
  if (deps.react) return "React";
  if (deps.vue) return "Vue";

  return "Unknown";
}

function getPackageNames(packageJson) {
  if (!packageJson) return [];

  return Object.keys({
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {})
  }).sort();
}