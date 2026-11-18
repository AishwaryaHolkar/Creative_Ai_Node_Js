
import fs from "fs-extra";
import path from "path";
import os from "os";

import { StreamingFileWriter } from "../../core/artifactEmitter.js";
import { repairFrontendCode } from "../../core/modelGateway.js";

const MAX_REPAIR_FILES = 20;
const MAX_FILE_SIZE = 150 * 1024;

const BLOCKED_FILES = new Set([
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  ".env.example",
]);

const BLOCKED_DIRS = new Set([
  "node_modules",
  ".git",
  ".output",
  "dist",
  "build",
]);

const ALLOWED_EXTENSIONS = new Set([
  ".tsx",
  ".ts",
  ".jsx",
  ".js",
  ".css",
  ".scss",
  ".json",
]);

function normalizePath(filePath) {
  return String(filePath || "")
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .trim();
}

function isInsideDirectory(parent, target) {
  const relative = path.relative(
    path.resolve(parent),
    path.resolve(target)
  );

  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function isSafeFrontendPath(filePath) {
  const normalized = normalizePath(filePath);

  if (!normalized || normalized.includes("\0")) {
    return false;
  }

  if (
    path.isAbsolute(normalized) ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.startsWith("/")
  ) {
    return false;
  }

  const segments = normalized.split("/");

  if (segments.some(segment => segment === ".." || segment === ".")) {
    return false;
  }

  if (segments.some(segment => BLOCKED_DIRS.has(segment))) {
    return false;
  }

  const fileName = segments[segments.length - 1];

  if (BLOCKED_FILES.has(fileName)) {
    return false;
  }

  const extension = path.extname(fileName).toLowerCase();

  return ALLOWED_EXTENSIONS.has(extension);
}

function extractErrorFilePaths(validationErrors = []) {
  const foundFiles = new Set();

  const filePattern =
    /(?:\.{1,2}\/)?(?:[a-zA-Z0-9_@.-]+\/)*[a-zA-Z0-9_.@-]+\.(?:tsx?|jsx?|css|scss|json)/g;

  for (const error of validationErrors) {
    const errorText = [
      error.message,
      error.error,
      error.stderr,
      error.stdout,
      error.output,
      error.details,
    ]
      .filter(Boolean)
      .join("\n");

    const matches = errorText.match(filePattern) || [];

    for (const match of matches) {
      const normalized = normalizePath(match);

      if (isSafeFrontendPath(normalized)) {
        foundFiles.add(normalized);
      }
    }

    if (error.file) {
      const normalized = normalizePath(error.file);

      if (isSafeFrontendPath(normalized)) {
        foundFiles.add(normalized);
      }
    }

    if (Array.isArray(error.files)) {
      for (const file of error.files) {
        const normalized = normalizePath(file);

        if (isSafeFrontendPath(normalized)) {
          foundFiles.add(normalized);
        }
      }
    }
  }

  return [...foundFiles].slice(0, MAX_REPAIR_FILES);
}

async function buildFrontendRepairContext(
  projectRoot,
  validationErrors
) {
  const errorFiles = extractErrorFilePaths(validationErrors);

  if (!errorFiles.length) {
    throw new Error(
      "Frontend repair could not identify affected files from validation errors."
    );
  }

  const files = [];
  const allowedFiles = [];

  const realProjectRoot = await fs.realpath(projectRoot);

  for (const relativePath of errorFiles) {
    if (!isSafeFrontendPath(relativePath)) {
      continue;
    }

    const absolutePath = path.resolve(projectRoot, relativePath);

    if (!isInsideDirectory(projectRoot, absolutePath)) {
      continue;
    }

    if (!(await fs.pathExists(absolutePath))) {
      continue;
    }

    const stats = await fs.lstat(absolutePath);

    // Do not follow symlinks while reading repair files.
    if (!stats.isFile() || stats.isSymbolicLink()) {
      continue;
    }

    const realFilePath = await fs.realpath(absolutePath);

    if (!isInsideDirectory(realProjectRoot, realFilePath)) {
      continue;
    }

    if (stats.size > MAX_FILE_SIZE) {
      continue;
    }

    const content = await fs.readFile(absolutePath, "utf8");

    files.push({
      path: relativePath,
      content,
    });

    allowedFiles.push(relativePath);
  }

  if (!files.length) {
    throw new Error(
      "No valid frontend source files were found for repair."
    );
  }

  return {
    files,
    allowedFiles,
    errorFiles,
  };
}

function validateRepairFilePath(filePath, allowedFiles) {
  const normalized = normalizePath(filePath);

  if (!isSafeFrontendPath(normalized)) {
    return false;
  }

  return allowedFiles.includes(normalized);
}

function normalizeWrittenFiles(filesWritten = []) {
  return filesWritten.map(file => {
    if (typeof file === "string") {
      return normalizePath(file);
    }

    if (file && typeof file.path === "string") {
      return normalizePath(file.path);
    }

    return "";
  }).filter(Boolean);
}

async function copyValidatedFiles({
  tempRoot,
  projectRoot,
  filesWritten,
  allowedFiles,
}) {
  const copiedFiles = [];

  for (const relativePath of filesWritten) {
    if (!validateRepairFilePath(relativePath, allowedFiles)) {
      throw new Error(
        `Frontend repair generated an unauthorized file: ${relativePath}`
      );
    }

    const sourcePath = path.resolve(tempRoot, relativePath);
    const destinationPath = path.resolve(projectRoot, relativePath);

    if (!isInsideDirectory(tempRoot, sourcePath)) {
      throw new Error(
        `Invalid temporary output path: ${relativePath}`
      );
    }

    if (!isInsideDirectory(projectRoot, destinationPath)) {
      throw new Error(
        `Invalid project output path: ${relativePath}`
      );
    }

    if (!(await fs.pathExists(sourcePath))) {
      throw new Error(
        `Generated frontend file not found: ${relativePath}`
      );
    }

    const sourceStats = await fs.lstat(sourcePath);

    if (!sourceStats.isFile() || sourceStats.isSymbolicLink()) {
      throw new Error(
        `Invalid generated frontend file: ${relativePath}`
      );
    }

    const projectRealRoot = await fs.realpath(projectRoot);

    // Check existing parent directories to avoid writing through symlinks.
    let current = projectRoot;

    const segments = relativePath.split("/");
    const fileName = segments.pop();

    for (const segment of segments) {
      current = path.join(current, segment);

      if (await fs.pathExists(current)) {
        const stats = await fs.lstat(current);

        if (stats.isSymbolicLink() || !stats.isDirectory()) {
          throw new Error(
            `Unsafe frontend output directory: ${current}`
          );
        }
      } else {
        await fs.mkdir(current);
      }
    }

    const realParent = await fs.realpath(current);

    if (!isInsideDirectory(projectRealRoot, realParent)) {
      throw new Error(
        `Frontend output directory escapes project root: ${relativePath}`
      );
    }

    const destination = path.join(current, fileName);

    if (await fs.pathExists(destination)) {
      const destinationStats = await fs.lstat(destination);

      if (destinationStats.isSymbolicLink() || !destinationStats.isFile()) {
        throw new Error(
          `Unsafe frontend destination file: ${relativePath}`
        );
      }
    }

    await fs.copy(sourcePath, destination, {
      overwrite: true,
      errorOnExist: false,
    });

    copiedFiles.push(relativePath);
  }

  return copiedFiles;
}

export async function frontendRepairStage({
  analysis,
  backendPlanner,
  projectRoot,
  validationResult,
  previousAttempts = [],
  config = {},
}) {
  console.log("[Tanstack Frontend Repair] Starting frontend repair...");

  if (!analysis || typeof analysis !== "object") {
    throw new Error("Frontend repair requires valid analysis.");
  }

  if (!backendPlanner || typeof backendPlanner !== "object") {
    throw new Error("Frontend repair requires valid backendPlanner.");
  }

  if (!projectRoot) {
    throw new Error("Frontend repair requires projectRoot.");
  }

  if (!validationResult || validationResult.success !== false) {
    throw new Error(
      "Frontend repair requires a failed frontend validation result."
    );
  }

  const validationErrors = (validationResult.steps || []).filter(
    step => step.success === false
  );

  if (!validationErrors.length) {
    throw new Error(
      "No failed frontend validation steps were provided."
    );
  }

  console.log("========== FRONTEND REPAIR DEBUG ==========");
console.log("Validation Errors:", JSON.stringify(validationErrors, null, 2));

const errorFiles = extractErrorFilePaths(validationErrors);

console.log("Extracted Error Files:", errorFiles);

for (const file of errorFiles) {
  const absolutePath = path.resolve(projectRoot, file);

  console.log("File Check:", {
    file,
    absolutePath,
    exists: await fs.pathExists(absolutePath),
    safe: isSafeFrontendPath(file),
  });
}

console.log("============================================");



  const repairContext = await buildFrontendRepairContext(
    projectRoot,
    validationErrors
  );

  // Use the same model configuration as backend repair.
  const generationConfig = {
    ...config,
    provider: "openai",
    modelId: "gpt-6-luna",
    maxTokens: 30000,
  };

  const tempRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "tanstack-frontend-repair-")
  );

  try {
    const writer = new StreamingFileWriter(tempRoot);

    let chunkCount = 0;

    await repairFrontendCode({
      analysis,
      backendPlanner,
      repairContext,
      validationErrors,
      previousAttempts,
      config: generationConfig,

      onChunk: chunk => {
        chunkCount++;
        writer.feed(chunk);

        return !writer.duplicateDetected;
      },
    });

    const finishResult = writer.finish();

    if (finishResult && finishResult.truncated) {
      throw new Error(
        "Frontend repair output was truncated. Files were not applied."
      );
    }

    const filesWritten = normalizeWrittenFiles(
      writer.filesWritten || []
    );

    if (!filesWritten.length) {
      throw new Error(
        "Frontend repair did not generate any files."
      );
    }

    // Validate every generated file before copying anything
    // into the actual project.
    const unauthorizedFiles = filesWritten.filter(
      file => !validateRepairFilePath(
        file,
        repairContext.allowedFiles
      )
    );

    if (unauthorizedFiles.length) {
      throw new Error(
        `Frontend repair generated unauthorized files: ${unauthorizedFiles.join(", ")}`
      );
    }

    const repairedFiles = await copyValidatedFiles({
      tempRoot,
      projectRoot,
      filesWritten,
      allowedFiles: repairContext.allowedFiles,
    });

    console.log(
      `[Tanstack Frontend Repair] Completed. Files repaired: ${repairedFiles.length}`
    );

    return {
      success: true,
      stage: "frontend",
      projectRoot,
      filesWritten,
      repairedFiles,
      chunkCount,
      errorFiles: repairContext.errorFiles,
    };
  } finally {
    await fs.remove(tempRoot);
  }
}
