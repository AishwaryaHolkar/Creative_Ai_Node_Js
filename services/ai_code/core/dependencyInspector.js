import fs from "fs-extra";
import path from "path";

/**
 * Regex to capture relative imports
 */
const IMPORT_REGEX =
  /(?:import\s+(?:.*?\s+from\s+)?|require\(|import\()\s*['"](\.\.?\/[^'"]+)['"]/g;

const JS_EXTENSIONS = [".js", ".jsx", ".ts", ".tsx"];

const SKIP_EXTENSIONS = [
  ".css", ".scss", ".png", ".jpg", ".svg",
  ".json", ".woff", ".woff2", ".ttf"
];

/**
 * Check if file exists with any extension
 */
function fileExistsWithExt(basePath) {
  if (fs.existsSync(basePath)) return true;

  for (const ext of JS_EXTENSIONS) {
    if (fs.existsSync(basePath + ext)) return true;
    if (fs.existsSync(path.join(basePath, "index" + ext))) return true;
  }

  return false;
}

/**
 * Get all JS files recursively
 */
function getAllJSFiles(dir) {
  let results = [];

  const list = fs.readdirSync(dir);
  for (const file of list) {
    const fullPath = path.join(dir, file);

    if (
      fullPath.includes("node_modules") ||
      fullPath.includes(".git") ||
      fullPath.includes("dist")
    ) continue;

    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      results = results.concat(getAllJSFiles(fullPath));
    } else if (JS_EXTENSIONS.includes(path.extname(file))) {
      results.push(fullPath);
    }
  }

  return results;
}

/**
 * Scan project for missing imports
 */
export function scanProjectImports(projectRoot) {
  const allFiles = getAllJSFiles(projectRoot);

  const missingMap = {};

  for (const file of allFiles) {
    const content = fs.readFileSync(file, "utf-8");

    // IMPORTANT
    // reset regex state for each file
    IMPORT_REGEX.lastIndex = 0;

    const dir = path.dirname(file);

    let match;

    while ((match = IMPORT_REGEX.exec(content)) !== null) {
      const importPath = match[1];

      const ext = path.extname(importPath);

      // skip css/images/fonts/json
      if (SKIP_EXTENSIONS.includes(ext)) {
        continue;
      }

      const resolved = path.resolve(dir, importPath);

      // already exists
      if (fileExistsWithExt(resolved)) {
        continue;
      }

      // fix .jsx.jsx bug
      let finalResolved = resolved;

      if (!path.extname(finalResolved)) {
        finalResolved += ".jsx";
      }

      const relPath = path
        .relative(projectRoot, finalResolved)
        .replace(/\\/g, "/");

      // create missing entry
      if (!missingMap[relPath]) {
        missingMap[relPath] = {
          missing_path: relPath,
          imported_by: [],
          import_string: importPath,
        };
      }

      const importerRel = path
        .relative(projectRoot, file)
        .replace(/\\/g, "/");

      // track importers
      if (
        !missingMap[relPath].imported_by.includes(
          importerRel
        )
      ) {
        missingMap[relPath].imported_by.push(
          importerRel
        );
      }
    }
  }

  const result = Object.values(missingMap);

  if (result.length > 0) {
    console.log("❌ Missing files detected:");

    result.forEach((m) => {
      console.log(`  - ${m.missing_path}`);
    });
  } else {
    console.log("✅ All imports resolved");
  }

  return result;
}

/**
 * Read file safely (for repair context)
 */
function readFileSafe(filePath, maxChars = 3000) {
  try {
    const content = fs.readFileSync(filePath, "utf-8");
    return content.length > maxChars
      ? content.slice(0, maxChars) + "\n...truncated..."
      : content;
  } catch {
    return "";
  }
}

/**
 * Collect context for repair
 */
export function collectRepairContext(projectRoot) {
  const context = {};
  const src = path.join(projectRoot, "src");

  const candidates = {
    "App.jsx": path.join(src, "App.jsx"),
    "main.jsx": path.join(src, "main.jsx"),
    "index.css": path.join(src, "index.css"),
    "tailwind.config.js": path.join(projectRoot, "tailwind.config.js"),
    "package.json": path.join(projectRoot, "package.json"),
    "Navbar.jsx": path.join(src, "components/layout/Navbar.jsx"),
    "Button.jsx": path.join(src, "components/ui/Button.jsx"),
    "LoginPage.jsx": path.join(src, "pages/LoginPage.jsx"),
  };

  for (const [key, filePath] of Object.entries(candidates)) {
    const content = readFileSafe(filePath);
    if (content) {
      context[key] = content;
    }
  }

  console.log(`📦 Repair context: ${Object.keys(context).length} files`);

  return context;
}


export function runStaticProjectAudit(
  projectRoot
) {
  const warnings = [];

  const indexCssPath = path.join(
    projectRoot,
    "src",
    "index.css"
  );

  if (fs.existsSync(indexCssPath)) {
    const css = fs.readFileSync(
      indexCssPath,
      "utf-8"
    );

    const hasTailwind =
      css.includes("@tailwind base") &&
      css.includes("@tailwind components") &&
      css.includes("@tailwind utilities");

    if (!hasTailwind) {
      warnings.push({
        type: "missing_tailwind_directives",
        file: "src/index.css",
      });

      console.warn(
        "⚠️ Missing Tailwind directives in src/index.css"
      );
    }
  }

  const packageJsonPath = path.join(
    projectRoot,
    "package.json"
  );

  if (fs.existsSync(packageJsonPath)) {
    try {
      const pkg = JSON.parse(
        fs.readFileSync(
          packageJsonPath,
          "utf-8"
        )
      );

      const deps = {
        ...(pkg.dependencies || {}),
        ...(pkg.devDependencies || {}),
      };

      const requiredPackages = [
        "react",
        "react-dom",
        "vite",
      ];

      for (const dep of requiredPackages) {
        if (!deps[dep]) {
          warnings.push({
            type: "missing_dependency",
            dependency: dep,
          });

          console.warn(
            `⚠️ Missing dependency: ${dep}`
          );
        }
      }
    } catch {
      console.warn(
        "⚠️ Failed to parse package.json"
      );
    }
  }

  const appPath = path.join(
    projectRoot,
    "src",
    "App.jsx"
  );

  if (!fs.existsSync(appPath)) {
    warnings.push({
      type: "missing_app_file",
    });

    console.warn(
      "⚠️ Missing src/App.jsx"
    );
  }

  const mainPath = path.join(
    projectRoot,
    "src",
    "main.jsx"
  );

  if (!fs.existsSync(mainPath)) {
    warnings.push({
      type: "missing_main_file",
    });

    console.warn(
      "⚠️ Missing src/main.jsx"
    );
  }

  const missingImports =
    scanProjectImports(projectRoot);

  warnings.push(
    ...missingImports.map((item) => ({
      type: "missing_import",
      ...item,
    }))
  );

  return warnings;
}