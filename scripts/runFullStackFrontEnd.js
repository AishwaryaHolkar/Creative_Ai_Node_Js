import fs from "fs-extra";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { generateTanStackCode } from "../services/ai_code/core/modelGateway.js";
import { StreamingFileWriter } from "../services/ai_code/core/artifactEmitter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_DIR = path.join(__dirname, "output");

const MODEL_CONFIG = {
  modelId: "gpt-6.1-sol",
  provider: "openai",
  maxTokens: 50000,
};

const MAX_CONTEXT_FILE_CHARS = 24000;
const MAX_TOTAL_PROJECT_CONTEXT_CHARS = 100000;

function safeProjectPath(inputPath) {
  if (!inputPath)
    throw new Error(
      "Pass the existing backend project path as the first CLI argument.",
    );
  const resolved = path.isAbsolute(inputPath)
    ? path.resolve(inputPath)
    : path.resolve(OUTPUT_DIR, inputPath);
  const outputResolved = path.resolve(OUTPUT_DIR);
  // The generated project must be inside output/ to avoid accidental writes to unrelated folders.
  if (
    resolved === outputResolved ||
    !resolved.startsWith(outputResolved + path.sep)
  ) {
    throw new Error(
      `Project path must be a child of ${outputResolved}. Received: ${resolved}`,
    );
  }
  return resolved;
}

async function readJson(filePath, label) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    throw new Error(`Unable to read ${label} at ${filePath}: ${error.message}`);
  }
}

export function createProjectStructure(projectRoot) {
  const dirs = [
    // TanStack file-based routing
    "src/routes",

    // Reusable UI components
    "src/components/layout",
    "src/components/ui",

    // Shared frontend logic
    "src/hooks",
    "src/lib",

    // Static assets
    "public",
  ];

  for (const dir of dirs) {
    fs.ensureDirSync(path.join(projectRoot, dir));
  }
}

function normalizeRoute(route = "") {
  return String(route).replace(/:([A-Za-z0-9_]+)/g, "$$$1");
}

function getShapeDependencies(shapeName, shapes, collected = new Set()) {
  if (!shapeName || collected.has(shapeName) || !shapes[shapeName])
    return collected;
  collected.add(shapeName);
  const shape = shapes[shapeName];
  for (const nested of shape.nested || [])
    getShapeDependencies(nested.shape, shapes, collected);
  return collected;
}

function compactBackendPlanner(planner) {
  const pageWiring = Array.isArray(planner.page_wiring)
    ? planner.page_wiring
    : [];
  const serverFunctions = Array.isArray(planner.server_functions)
    ? planner.server_functions
    : [];
  const shapeMap = planner.shapes || {};
  const permissions = Array.isArray(planner.permissions)
    ? planner.permissions
    : [];

  const usedFunctionNames = new Set();
  for (const page of pageWiring) {
    for (const name of [...(page.loaders || []), ...(page.mutations || [])])
      usedFunctionNames.add(name);
    for (const names of Object.values(page.role_scoped_calls || {})) {
      for (const name of Array.isArray(names) ? names : [names])
        if (name) usedFunctionNames.add(name);
    }
  }

  const relevantFunctions = serverFunctions.filter((fn) =>
    usedFunctionNames.has(fn.name),
  );
  // Keep any functions explicitly marked as auth/account integrations when the plan has account pages.
  const relevantPages = pageWiring.map((page) => ({
    ...page,
    route: normalizeRoute(page.route),
  }));

  const usedShapes = new Set();
  for (const fn of relevantFunctions) {
    if (fn.output && fn.output.shape)
      getShapeDependencies(fn.output.shape, shapeMap, usedShapes);
  }

  const relevantEntities = new Set();
  for (const fn of relevantFunctions) {
    for (const entity of fn.touches_entities || [])
      relevantEntities.add(entity);
  }
  const entities = (
    (planner.data_model && planner.data_model.entities) ||
    []
  ).filter((entity) => relevantEntities.has(entity.name));

  return {
    auth: planner.auth || null,
    entities,
    shapes: Object.fromEntries(
      [...usedShapes]
        .filter((name) => shapeMap[name])
        .map((name) => [name, shapeMap[name]]),
    ),
    server_functions: relevantFunctions,
    permissions: permissions.filter((permission) => {
      if (
        relevantFunctions.some((fn) =>
          (fn.allowed_roles || []).includes(permission.role),
        )
      ) {
        return relevantEntities.has(permission.entity);
      }
      return false;
    }),
    page_wiring: relevantPages,
    integrations: planner.integrations || [],
  };
}

async function walkFiles(dir, result = []) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return result;
  }
  for (const entry of entries) {
    if (
      ["node_modules", ".git", ".output", "dist", "build", "coverage"].includes(
        entry.name,
      )
    )
      continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) await walkFiles(fullPath, result);
    else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name))
      result.push(fullPath);
  }
  return result;
}

async function addContextFile(projectRoot, relativePath, files, totalChars) {
  const absolutePath = path.join(projectRoot, relativePath);
  try {
    const content = await fs.readFile(absolutePath, "utf8");
    const clipped =
      content.length > MAX_CONTEXT_FILE_CHARS
        ? `${content.slice(0, MAX_CONTEXT_FILE_CHARS)}\n/* CONTEXT TRUNCATED: original file had ${content.length} characters. Read the actual file when exact details are required. */`
        : content;
    if (totalChars.value + clipped.length > MAX_TOTAL_PROJECT_CONTEXT_CHARS) {
      console.warn(
        `Skipping context file because context budget was reached: ${relativePath}`,
      );
      return;
    }
    files.push({
      path: relativePath.split(path.sep).join("/"),
      content: clipped,
    });
    totalChars.value += clipped.length;
  } catch {
    // Missing optional template files are expected; actual server functions are checked separately.
  }
}

async function collectExistingProjectContext(projectRoot, compactPlanner) {
  const files = [];
  const totalChars = { value: 0 };
  const fixedFiles = [
    "package.json",
    "src/router.tsx",
    "src/routes/__root.tsx",
    "src/routes/index.tsx",
    "src/index.css",
    "tailwind.config.js",
    "postcss.config.js",
    "src/lib/auth-client.ts",
    "src/server/auth.functions.ts",
    "src/server/guards.server.ts",
  ];

  for (const relativePath of fixedFiles)
    await addContextFile(projectRoot, relativePath, files, totalChars);

  // Discover auth/template files by basename, in case this starter uses slightly different folders.
  const allSourceFiles = await walkFiles(path.join(projectRoot, "src"));
  const authBasenames = new Set([
    "auth-client.ts",
    "auth.functions.ts",
    "guards.server.ts",
  ]);
  for (const fullPath of allSourceFiles) {
    if (!authBasenames.has(path.basename(fullPath))) continue;
    const relativePath = path.relative(projectRoot, fullPath);
    if (
      !files.some(
        (file) => file.path === relativePath.split(path.sep).join("/"),
      )
    ) {
      await addContextFile(projectRoot, relativePath, files, totalChars);
    }
  }

  // Include the actual server-function files exporting operations referenced by page_wiring.
  const operationNames = new Set(
    (compactPlanner.server_functions || []).map((fn) => fn.name),
  );
  const serverFunctionFiles = await walkFiles(
    path.join(projectRoot, "src/server/functions"),
  );
  for (const fullPath of serverFunctionFiles) {
    let content;
    try {
      content = await fs.readFile(fullPath, "utf8");
    } catch {
      continue;
    }
    const hasRelevantExport = [...operationNames].some((name) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(
        `export\\s+(?:const|async\\s+function|function)\\s+${escaped}\\b`,
      ).test(content);
    });
    if (hasRelevantExport) {
      const relativePath = path.relative(projectRoot, fullPath);
      if (
        !files.some(
          (file) => file.path === relativePath.split(path.sep).join("/"),
        )
      ) {
        await addContextFile(projectRoot, relativePath, files, totalChars);
      }
    }
  }

  // Include the actual exports' containing modules even if the planner's module label differs.
  const missingOperations = [...operationNames].filter(
    (name) =>
      !files.some((file) => {
        const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(
          `export\\s+(?:const|async\\s+function|function)\\s+${escaped}\\b`,
        ).test(file.content);
      }),
  );

  return { files, missingOperations };
}

function isAllowedFrontendFile(relativePath) {
  const normalized = relativePath
    .split(path.sep)
    .join("/")
    .replace(/^\.\//, "");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    normalized.split("/").includes("..")
  )
    return false;
  if (
    normalized === "src/index.css" ||
    normalized === "tailwind.config.js"
  ) {
    return true;
  }
  if (normalized.startsWith("src/routes/api/")) return false;
  if (
    normalized === "src/routeTree.gen.ts" ||
    normalized === "src/router.tsx" ||
    normalized === "src/entry-client.tsx"
  )
    return false;
  if (
    [
      "src/lib/auth-client.ts",
      "src/lib/auth-schema.ts",
      "src/lib/app-config.ts",
    ].includes(normalized)
  )
    return false;
  if (normalized.startsWith("src/routes/"))
    return /\.(tsx?|jsx?)$/.test(normalized);
  if (normalized.startsWith("src/components/"))
    return /\.(tsx?|jsx?)$/.test(normalized);
  if (normalized.startsWith("src/hooks/"))
    return /\.(tsx?|jsx?)$/.test(normalized);
  if (normalized.startsWith("src/lib/"))
    return /\.(tsx?|jsx?)$/.test(normalized);
  return false;
}

async function mergeAllowedFrontendFiles(stagingRoot, projectRoot) {
  const allFiles = [];
  async function walk(dir) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (
        ["node_modules", ".git", ".output", "dist", "build"].includes(
          entry.name,
        )
      )
        continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(fullPath);
      else if (entry.isFile()) allFiles.push(fullPath);
    }
  }
  await walk(stagingRoot);

  const copied = [];
  const skipped = [];
  for (const sourcePath of allFiles) {
    const relativePath = path.relative(stagingRoot, sourcePath);
    if (!isAllowedFrontendFile(relativePath)) {
      skipped.push(relativePath.split(path.sep).join("/"));
      continue;
    }
    const destination = path.join(projectRoot, relativePath);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(sourcePath, destination);
    copied.push(relativePath.split(path.sep).join("/"));
  }
  return { copied, skipped };
}

async function run() {
  const projectRoot = safeProjectPath(process.argv[2]);
  const resolveInputPath = (inputPath, defaultPath) => {
    if (!inputPath) return defaultPath;
    if (path.isAbsolute(inputPath)) return path.resolve(inputPath);
    // Bare filenames such as "prod-spec.json" are expected inside output/.
    if (!inputPath.includes("/") && !inputPath.includes("\\")) {
      return path.resolve(OUTPUT_DIR, inputPath);
    }
    return path.resolve(__dirname, inputPath);
  };
  const specPath = resolveInputPath(
    process.argv[3],
    path.join(OUTPUT_DIR, "project-spec.json"),
  );
  const themePath = resolveInputPath(
    process.argv[4],
    path.join(OUTPUT_DIR, "design-theme.json"),
  );
  const plannerPath = resolveInputPath(
    process.argv[5],
    path.join(OUTPUT_DIR, "backend-planner.json"),
  );

  const [applicationPlan, designTheme, fullBackendPlanner] = await Promise.all([
    readJson(specPath, "Application Plan / project-spec.json"),
    readJson(themePath, "Design Theme"),
    readJson(plannerPath, "Backend Planner"),
  ]);

  const backendContext = compactBackendPlanner(fullBackendPlanner);

  const existingProjectContext = await collectExistingProjectContext(
    projectRoot,
    backendContext,
  );

  if (existingProjectContext.missingOperations.length) {
    console.warn(
      "Planner operations not found in scanned server-function source files:",
      existingProjectContext.missingOperations.join(", "),
    );
    console.warn(
      "Verify module paths or export names before generation. The model must not invent these functions.",
    );
  }

  const runId = crypto.randomUUID();
  const stagingRoot = path.join(OUTPUT_DIR, `.frontend-staging-${runId}`);
  await createProjectStructure(stagingRoot);
  const writer = new StreamingFileWriter(stagingRoot);

  try {
    console.log(
      "Generating frontend against existing backend project:",
      projectRoot,
    );
    console.log("Project context files:", existingProjectContext.files.length);
    console.log(
      "Relevant backend functions:",
      backendContext.server_functions.length,
    );
    console.log("Page wiring entries:", backendContext.page_wiring.length);

    await generateTanStackCode({
      applicationPlan,
      designTheme,
      backendContext,
      existingProjectContext: existingProjectContext.files,
      generationMode: "frontend_only_existing_backend",
      config: MODEL_CONFIG,
      onChunk(chunk) {
        writer.feed(chunk);
      },
    });

    const result = writer.finish();
    console.log(
      "Generation stream complete. Files staged:",
      writer.filesWritten.length,
    );
    console.log("Duplicate detected:", writer.duplicateDetected);
    console.log("Truncated:", result.truncated);
    if (result.truncated) {
      throw new Error(
        `Generation output was truncated; staged file may be incomplete: ${result.filePath || "unknown"}. Existing project was not modified.`,
      );
    }

    const mergeResult = await mergeAllowedFrontendFiles(
      stagingRoot,
      projectRoot,
    );
    console.log("\n=========================");
    console.log("Frontend Integration Complete");
    console.log("=========================");
    console.log("Frontend files copied:", mergeResult.copied.length);
    console.log(
      "Disallowed/protected files skipped:",
      mergeResult.skipped.length,
    );
    if (mergeResult.skipped.length)
      console.log("Skipped:", mergeResult.skipped.join(", "));
    console.log("Backend source files were not copied from staging.");
  } finally {
    // Keep staging only if you need to inspect generated output; set KEEP_FRONTEND_STAGING=1 to retain it.
    if (process.env.KEEP_FRONTEND_STAGING !== "1") {
      await fs.rm(stagingRoot, { recursive: true, force: true });
    } else {
      console.log("Frontend staging retained at:", stagingRoot);
    }
  }
}

run().catch((error) => {
  console.error("Full-stack frontend generation failed:");
  console.error(error);
  process.exitCode = 1;
});
