import fs from "fs-extra";
import path from "path";

import { StreamingFileWriter } from "../../core/artifactEmitter.js";
import { repairBackendCode } from "../../core/modelGateway.js";
import { buildBoilerplateContext } from "./backend_codegen.js";
/**
 * Maximum number of files that should be included in one repair request.
 */
const MAX_REPAIR_FILES = 20;

/**
 * Files that must never be modified by Backend Repair.
 */
const PROTECTED_FILES = [
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
];

/**
 * Normalize file paths to project-relative paths.
 */
function normalizePath(filePath) {
  return filePath
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .trim();
}

/**
 * Check whether a path is safe to read or write.
 */
function isSafeProjectPath(filePath) {
  const normalized = normalizePath(filePath);

  if (!normalized || path.isAbsolute(normalized)) {
    return false;
  }

  const segments = normalized.split("/");

  if (segments.includes("..")) {
    return false;
  }

  if (
    PROTECTED_FILES.some(
      (protectedFile) =>
        normalized === protectedFile ||
        normalized.endsWith(`/${protectedFile}`),
    )
  ) {
    return false;
  }

  if (
    normalized.startsWith("node_modules/") ||
    normalized.startsWith(".git/") ||
    normalized.startsWith("dist/") ||
    normalized.startsWith("build/")
  ) {
    return false;
  }

  return true;
}

/**
 * Extract file paths from validation errors.
 *
 * Supports common TypeScript, Prisma and build error formats.
 */
function extractErrorFilePaths(validationErrors = []) {
  const paths = new Set();

  const patterns = [
    /(?:^|\s)((?:[\w@.-]+\/)*[\w@.-]+\.(?:ts|tsx|js|jsx|json|prisma|css|sql))\(\d+,\d+\)/gm,
    /(?:^|\s)((?:[\w@.-]+\/)*[\w@.-]+\.(?:ts|tsx|js|jsx|json|prisma|css|sql)):\d+:\d+/gm,
    /(?:^|\s)((?:[\w@.-]+\/)*[\w@.-]+\.(?:ts|tsx|js|jsx|json|prisma|css|sql))(?:\s|$)/gm,
  ];

  function scanText(value) {
    if (typeof value !== "string") return;

    for (const pattern of patterns) {
      let match;

      while ((match = pattern.exec(value)) !== null) {
        const filePath = normalizePath(match[1]);

        if (isSafeProjectPath(filePath)) {
          paths.add(filePath);
        }
      }
    }
  }

  for (const error of validationErrors) {
    scanText(error?.stdout);
    scanText(error?.stderr);
    scanText(error?.message);
    scanText(error?.output);

    if (error?.file) {
      const filePath = normalizePath(error.file);

      if (isSafeProjectPath(filePath)) {
        paths.add(filePath);
      }
    }
  }

  return [...paths];
}

/**
 * Read actual source files from the generated project.
 *
 * These are the files Backend Repair is allowed to modify.
 */
async function buildRepairContext(projectRoot, validationErrors) {
  const errorFilePaths = extractErrorFilePaths(validationErrors);

  if (!errorFilePaths.length) {
    throw new Error(
      "Backend repair could not identify affected files from validation errors.",
    );
  }

  if (errorFilePaths.length > MAX_REPAIR_FILES) {
    throw new Error(
      `Backend repair identified ${errorFilePaths.length} files. Maximum allowed is ${MAX_REPAIR_FILES}.`,
    );
  }

  const files = [];

  for (const relativePath of errorFilePaths) {
    const normalizedPath = normalizePath(relativePath);

    if (!isSafeProjectPath(normalizedPath)) {
      continue;
    }

    const absolutePath = path.resolve(projectRoot, normalizedPath);
    const resolvedRoot = path.resolve(projectRoot);

    if (!absolutePath.startsWith(`${resolvedRoot}${path.sep}`)) {
      continue;
    }

    if (!(await fs.pathExists(absolutePath))) {
      continue;
    }

    const stat = await fs.stat(absolutePath);

    if (!stat.isFile()) {
      continue;
    }

    const content = await fs.readFile(absolutePath, "utf8");

    files.push({
      path: normalizedPath,
      content,
    });
  }

  if (!files.length) {
    throw new Error("Backend repair could not read any affected source files.");
  }

  return {
    files,
    allowedFiles: files.map((file) => file.path),
    errorFiles: files.map((file) => file.path),
  };
}
/**
 * Validate repair output before writing files.
 *
 * Repair must only modify files supplied in repairContext.
 */
function validateRepairFilePath(filePath, allowedFiles) {
  const normalized = normalizePath(filePath);

  if (!isSafeProjectPath(normalized)) {
    throw new Error(
      `Backend repair attempted to modify an unsafe file: ${filePath}`,
    );
  }

  if (!allowedFiles.includes(normalized)) {
    throw new Error(
      `Backend repair attempted to modify an unauthorized file: ${normalized}`,
    );
  }

  return normalized;
}

/**
 * Backend Repair Stage
 *
 * Repairs backend implementation issues detected during
 * backend installation, typechecking, Prisma validation,
 * or build validation.
 */
export async function backendRepairStage({
  contract,
  projectRoot,
  validationResult,
  previousAttempts = [],
  config = {},
}) {
  console.log("[Backend Repair] Starting backend repair...");

  if (!contract) {
    throw new Error(
      "Backend repair failed: backend contract is missing.",
    );
  }

  if (!projectRoot) {
    throw new Error("Backend repair failed: projectRoot is required.");
  }

  if (!validationResult || validationResult.success !== false) {
    throw new Error(
      "Backend repair requires a failed backend validation result.",
    );
  }

  const validationErrors = (validationResult.steps || []).filter(
    (step) => step.success === false,
  );

  if (!validationErrors.length) {
    throw new Error(
      "Backend repair failed: no validation errors were provided.",
    );
  }

  // console.log("Validation Errors", validationErrors);

  const repairContext = await buildRepairContext(projectRoot, validationErrors);

  const boilerplateContext = await buildBoilerplateContext(
    projectRoot,
    contract,
  );

  console.log(
    `[Backend Repair] Identified ${repairContext.files.length} affected files:`,
    repairContext.allowedFiles,
  );

  const writer = new StreamingFileWriter(projectRoot);

  const generationConfig = {
    ...config,
    maxTokens: 30000,
    provider: "openai",
    modelId: "gpt-6-luna",
  };

  console.log("generationConfig", generationConfig);

  let chunkCount = 0;

  try {
    await repairBackendCode({
      contract,
      boilerplateContext,
      repairContext,
      validationErrors,
      previousAttempts,
      config: generationConfig,

      onChunk: (chunk) => {
        chunkCount++;

        writer.feed(chunk);

        return !writer.duplicateDetected;
      },
    });

    const finishResult = writer.finish();

    if (finishResult.truncated) {
      throw new Error(
        "Backend repair output was truncated. Inspect model output and incomplete files.",
      );
    }

    const filesWritten = writer.filesWritten || [];

    if (filesWritten.length === 0) {
      throw new Error("Backend Repair did not generate any files.");
    }

    console.log("[Backend Repair] Completed.", {
      totalFiles: filesWritten.length,
      files: filesWritten.map((file) =>
        typeof file === "string"
          ? file
          : file.path || file.filePath || "unknown",
      ),
    });

    // Ensure only the originally authorized files were modified.
    const unauthorizedFiles = filesWritten.filter((file) => {
      const filePath =
        typeof file === "string" ? file : file?.path || file?.filePath;

      if (!filePath) return true;

      try {
        validateRepairFilePath(filePath, repairContext.allowedFiles);

        return false;
      } catch {
        return true;
      }
    });

    if (unauthorizedFiles.length) {
      throw new Error(
        `Backend repair attempted to write unauthorized files: ${JSON.stringify(
          unauthorizedFiles,
        )}`,
      );
    }

    console.log("[Backend Repair] Repair completed successfully.");

    return {
      success: true,
      projectRoot,
      filesWritten,
      repairedFiles: filesWritten.map((file) =>
        typeof file === "string" ? file : file.path || file.filePath,
      ),
      validationErrors,
      chunksReceived: chunkCount,
      repairContext,
    };
  } catch (error) {
    console.error("[Backend Repair] Repair failed:", error.message);

    throw error;
  }
}
