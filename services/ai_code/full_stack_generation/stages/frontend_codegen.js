import fs from "fs-extra";
import path from "node:path";
import crypto from "node:crypto";

import { generateTanStackCode } from "../../core/modelGateway.js";

import { StreamingFileWriter } from "../../core/artifactEmitter.js";

const MODEL_CONFIG = {
  modelId: "gpt-6.1-sol",
  provider: "openai",
  maxTokens: 50000,
};

const MAX_CONTEXT_FILE_CHARS = 24000;
const MAX_TOTAL_PROJECT_CONTEXT_CHARS = 100000;

export function createProjectStructure(projectRoot) {
  const dirs = [
    "src/routes",
    "src/components/layout",
    "src/components/ui",
    "src/hooks",
    "src/lib",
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
  if (!shapeName || collected.has(shapeName) || !shapes[shapeName]) {
    return collected;
  }

  collected.add(shapeName);

  for (const nested of shapes[shapeName].nested || []) {
    getShapeDependencies(nested.shape, shapes, collected);
  }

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
    for (const name of [...(page.loaders || []), ...(page.mutations || [])]) {
      usedFunctionNames.add(name);
    }

    for (const names of Object.values(page.role_scoped_calls || {})) {
      for (const name of Array.isArray(names) ? names : [names]) {
        if (name) usedFunctionNames.add(name);
      }
    }
  }

  const relevantFunctions = serverFunctions.filter((fn) =>
    usedFunctionNames.has(fn.name),
  );

  const relevantPages = pageWiring.map((page) => ({
    ...page,
    route: normalizeRoute(page.route),
  }));

  const usedShapes = new Set();

  for (const fn of relevantFunctions) {
    if (fn.output && fn.output.shape) {
      getShapeDependencies(fn.output.shape, shapeMap, usedShapes);
    }
  }

  const relevantEntities = new Set();

  for (const fn of relevantFunctions) {
    for (const entity of fn.touches_entities || []) {
      relevantEntities.add(entity);
    }
  }

  const entities = (planner.data_model?.entities || []).filter((entity) =>
    relevantEntities.has(entity.name),
  );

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
      const roleUsed = relevantFunctions.some((fn) =>
        (fn.allowed_roles || []).includes(permission.role),
      );

      return roleUsed && relevantEntities.has(permission.entity);
    }),
    page_wiring: relevantPages,
    native_integrations: planner.native_integrations || [],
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
    ) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      await walkFiles(fullPath, result);
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name)) {
      result.push(fullPath);
    }
  }

  return result;
}

async function addContextFile(projectRoot, relativePath, files, totalChars) {
  const absolutePath = path.join(projectRoot, relativePath);

  let content;

  try {
    content = await fs.readFile(absolutePath, "utf8");
  } catch {
    return "missing";
  }

  const clipped =
    content.length > MAX_CONTEXT_FILE_CHARS
      ? `${content.slice(0, MAX_CONTEXT_FILE_CHARS)}\n/* CONTEXT TRUNCATED */`
      : content;

  if (totalChars.value + clipped.length > MAX_TOTAL_PROJECT_CONTEXT_CHARS) {
    console.warn(`[Frontend CodeGen] Context budget reached: ${relativePath}`);

    return "budget_exceeded";
  }

  files.push({
    path: relativePath.split(path.sep).join("/"),
    content: clipped,
  });

  totalChars.value += clipped.length;

  return "added";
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

  for (const relativePath of fixedFiles) {
    await addContextFile(projectRoot, relativePath, files, totalChars);
  }

  const allSourceFiles = await walkFiles(path.join(projectRoot, "src"));

  const authBasenames = new Set([
    "auth-client.ts",
    "auth.functions.ts",
    "guards.server.ts",
  ]);

  for (const fullPath of allSourceFiles) {
    if (!authBasenames.has(path.basename(fullPath))) continue;

    const relativePath = path
      .relative(projectRoot, fullPath)
      .split(path.sep)
      .join("/");

    if (!files.some((file) => file.path === relativePath)) {
      await addContextFile(projectRoot, relativePath, files, totalChars);
    }
  }

  // Collect relevant backend server functions.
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
      const relativePath = path
        .relative(projectRoot, fullPath)
        .split(path.sep)
        .join("/");

      if (!files.some((file) => file.path === relativePath)) {
        await addContextFile(projectRoot, relativePath, files, totalChars);
      }
    }
  }

  // Collect native file upload integration context.
  // Collect native file upload integration context.
  const missingIntegrationFiles = [];
  const contextBudgetExceededFiles = [];

  if (
    compactPlanner.native_integrations?.some(
      (integration) =>
        integration.name === "file_upload" && integration.required === true,
    )
  ) {
    const uploadContextFiles = [
      "src/routes/api/upload.ts",
      "src/server/functions/media.functions.ts",
    ];

    for (const relativePath of uploadContextFiles) {
      if (files.some((file) => file.path === relativePath)) {
        continue;
      }

      const result = await addContextFile(
        projectRoot,
        relativePath,
        files,
        totalChars,
      );

      if (result === "missing") {
        missingIntegrationFiles.push(relativePath);
      } else if (result === "budget_exceeded") {
        contextBudgetExceededFiles.push(relativePath);
      }
    }
  }

  // Detect missing backend server functions.
  const missingOperations = [...operationNames].filter((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    return !files.some((file) =>
      new RegExp(
        `export\\s+(?:const|async\\s+function|function)\\s+${escaped}\\b`,
      ).test(file.content),
    );
  });

  console.log("\n========== FRONTEND CONTEXT SUMMARY ==========");

console.log(
  "File Upload Required:",
  compactPlanner.native_integrations?.some(
    (integration) =>
      integration.name === "file_upload" &&
      integration.required === true
  ) === true
);

  console.log("Total Context Files:", files.length);
  console.log("Total Context Characters:", totalChars.value);

  console.log(
    "Upload API:",
    files.some((f) => f.path === "src/routes/api/upload.ts"),
  );

  console.log(
    "Media Functions:",
    files.some((f) => f.path === "src/server/functions/media.functions.ts"),
  );

  console.log(
    "Posts Functions:",
    files
      .filter((f) => f.path.endsWith("posts.functions.ts"))
      .map((f) => f.path),
  );

  console.log("Missing Operations:", missingOperations);
  console.log("Missing Integration Files:", missingIntegrationFiles);
  console.log("Budget Exceeded Files:", contextBudgetExceededFiles);

  console.log("\nAll Context Files:");

  files.forEach((file) => {
    console.log(`- ${file.path} (${file.content.length} chars)`);
  });

  console.log("==============================================\n");

  return {
    files,
    missingOperations,
    missingIntegrationFiles,
    contextBudgetExceededFiles,
  };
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
  ) {
    return false;
  }

  if (normalized === "src/index.css" || normalized === "tailwind.config.js") {
    return true;
  }

  if (normalized.startsWith("src/routes/api/")) return false;

  if (
    [
      "src/routeTree.gen.ts",
      "src/router.tsx",
      "src/entry-client.tsx",
      "src/lib/auth-client.ts",
      "src/lib/auth-schema.ts",
      "src/lib/app-config.ts",
    ].includes(normalized)
  ) {
    return false;
  }

  if (
    normalized.startsWith("src/routes/") ||
    normalized.startsWith("src/components/") ||
    normalized.startsWith("src/hooks/") ||
    normalized.startsWith("src/lib/")
  ) {
    return /\.(tsx?|jsx?)$/.test(normalized);
  }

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
      ) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        allFiles.push(fullPath);
      }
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

/**
 * Frontend CodeGen pipeline stage.
 *
 * All planning data is passed as arguments.
 * Existing backend project files are read for integration context.
 */
export async function frontendCodegenStage({
  projectRoot,
  projectSpec,
  designTheme,
  backendPlanner,
}) {
  if (!projectRoot || !path.isAbsolute(projectRoot)) {
    throw new Error("Frontend CodeGen requires an absolute projectRoot.");
  }

  if (!projectSpec || typeof projectSpec !== "object") {
    throw new Error("Frontend CodeGen requires projectSpec.");
  }

  if (!designTheme || typeof designTheme !== "object") {
    throw new Error("Frontend CodeGen requires designTheme.");
  }

  if (!backendPlanner || typeof backendPlanner !== "object") {
    throw new Error("Frontend CodeGen requires backendPlanner.");
  }

  if (!(await fs.pathExists(projectRoot))) {
    throw new Error(`Project directory not found: ${projectRoot}`);
  }
  console.log("\n========== RAW BACKEND PLANNER ==========");

  console.log("Planner keys:", Object.keys(backendPlanner));

  console.log(
    "Raw native_integrations:",
    JSON.stringify(backendPlanner.native_integrations, null, 2),
  );

  console.log(
    "Raw integrations:",
    JSON.stringify(backendPlanner.integrations, null, 2),
  );

  console.log("=========================================\n");

  const backendContext = compactBackendPlanner(backendPlanner);

  const existingProjectContext = await collectExistingProjectContext(
    projectRoot,
    backendContext,
  );

  if (existingProjectContext.missingOperations.length) {
    console.warn(
      "[Frontend CodeGen] Planner operations not found in existing source:",
      existingProjectContext.missingOperations.join(", "),
    );
  }

  const runId = crypto.randomUUID();
  const stagingRoot = path.join(
    path.dirname(projectRoot),
    `.frontend-staging-${runId}`,
  );

  await fs.ensureDir(stagingRoot);
  createProjectStructure(stagingRoot);

  const writer = new StreamingFileWriter(stagingRoot);

  try {
    console.log("[Pipeline] Starting Frontend CodeGen:", projectRoot);
    
    await generateTanStackCode({
      applicationPlan: projectSpec,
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

    if (result.truncated) {
      throw new Error(
        `Frontend generation was truncated at ${result.filePath || "unknown file"}.`,
      );
    }

    const mergeResult = await mergeAllowedFrontendFiles(
      stagingRoot,
      projectRoot,
    );

    console.log("[Pipeline] Frontend CodeGen completed.", {
      copied: mergeResult.copied.length,
      skipped: mergeResult.skipped.length,
    });

    return {
      projectRoot,
      filesWritten: writer.filesWritten,
      copiedFiles: mergeResult.copied,
      skippedFiles: mergeResult.skipped,
      missingOperations: existingProjectContext.missingOperations,
      missingIntegrationFiles: existingProjectContext.missingIntegrationFiles,
    };
  } finally {
    if (process.env.KEEP_FRONTEND_STAGING !== "1") {
      await fs.remove(stagingRoot);
    } else {
      console.log("[Pipeline] Frontend staging retained:", stagingRoot);
    }
  }
}
