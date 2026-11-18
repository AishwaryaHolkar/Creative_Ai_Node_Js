import fs from "fs/promises";
import path from "path";
import { runReactBuild } from "./runReactBuild.js";
import { fixBuildErrorWithAI } from "./fixBuildErrorWithAI.js";
import { loadBuildContextFiles, parseBuildError, summarizeBuildAttempt, toProjectRelativePath } from "./buildErrorUtils.js";

const MAX_FILES_PER_ATTEMPT = 3;
const MAX_EDITS_PER_FILE = 3;

function isValidCode(code = "", filePath = "") {
  const value = String(code || "").trim();
  if (value.length < 30) return false;

  if (/\/src\/.*\.(js|jsx|ts|tsx)$/i.test(`/${filePath}`)) {
    return /export\s+(default\s+)?/i.test(value);
  }

  return true;
}

async function applyAiFixes(workDir, files = [], touchedFileCounts = new Map()) {
  const applied = [];

  for (const file of files.slice(0, MAX_FILES_PER_ATTEMPT)) {
    const relativePath = toProjectRelativePath(workDir, file?.path);
    if (!relativePath) continue;
    if ((touchedFileCounts.get(relativePath) || 0) >= MAX_EDITS_PER_FILE) {
      continue;
    }
    if (!isValidCode(file?.updatedCode, relativePath)) {
      continue;
    }

    const absolutePath = path.join(workDir, relativePath);
    const backupPath = `${absolutePath}.bak`;
    await fs.copyFile(absolutePath, backupPath);
    await fs.writeFile(absolutePath, String(file.updatedCode || "").trimEnd() + "\n", "utf8");
    applied.push({
      path: relativePath,
      reason: String(file?.reason || "").trim(),
      backupPath
    });
  }

  return applied;
}

export async function autoFixBuild(workDir, options = {}) {
  const {
    maxRetries = 4,
    initialBuildResult = null,
    onAttempt = null,
    usageTracker = null
  } = options;

  let buildResult = initialBuildResult || await runReactBuild(workDir);
  const touchedFileCounts = new Map();
  let lastAppliedFiles = [];

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const buildError = parseBuildError(buildResult, workDir);
    const fileContexts = await loadBuildContextFiles(workDir, buildError.files);

    const attemptLog = {
      attempt,
      stage: "build_failed",
      build: summarizeBuildAttempt(buildResult),
      error: {
        type: buildError.type,
        summary: buildError.summary,
        files: buildError.files
      }
    };

    if (typeof onAttempt === "function") {
      await onAttempt(attemptLog);
    }

    if (fileContexts.length === 0) {
      return {
        success: false,
        attempts: attempt,
        reason: "No affected files could be identified from the build output",
        buildResult
      };
    }

    const aiFix = await fixBuildErrorWithAI({
      buildError,
      fileContexts,
      attemptNumber: attempt,
      usageTracker
    });

    const candidateFiles = Array.isArray(aiFix?.files) ? aiFix.files.slice(0, MAX_FILES_PER_ATTEMPT) : [];
    const allowedPaths = new Set(fileContexts.map((file) => file.path));
    const filteredFiles = candidateFiles.filter((file) => {
      const relativePath = toProjectRelativePath(workDir, file?.path);
      return relativePath && allowedPaths.has(relativePath);
    });

    if (filteredFiles.length === 0) {
      if (typeof onAttempt === "function") {
        await onAttempt({
          attempt,
          stage: "ai_no_fix",
          summary: aiFix?.summary || "",
          llmUsage: aiFix?.usage || null,
          files: []
        });
      }

      return {
        success: false,
        attempts: attempt,
        reason: "AI did not return a safe file-level fix",
        buildResult
      };
    }

    const appliedFiles = await applyAiFixes(workDir, filteredFiles, touchedFileCounts);
    for (const file of appliedFiles) {
      touchedFileCounts.set(file.path, (touchedFileCounts.get(file.path) || 0) + 1);
    }
    lastAppliedFiles = appliedFiles;

    if (appliedFiles.length === 0) {
      if (typeof onAttempt === "function") {
        await onAttempt({
          attempt,
          stage: "unsafe_fix_skipped",
          summary: "AI returned only unsafe, blank, or over-edited file changes",
          llmUsage: aiFix?.usage || null,
          files: filteredFiles.map((file) => ({ path: String(file?.path || "").trim() }))
        });
      }

      return {
        success: false,
        attempts: attempt,
        reason: "AI returned only unsafe or over-edited fixes",
        buildResult
      };
    }

    if (typeof onAttempt === "function") {
      await onAttempt({
        attempt,
        stage: "fix_applied",
        summary: aiFix?.summary || "",
        llmUsage: aiFix?.usage || null,
        files: appliedFiles.map((file) => ({
          path: file.path,
          reason: file.reason,
          repeatedFixWarning: touchedFileCounts.get(file.path) >= 2
            ? "This file has needed multiple fixes; next attempt should prefer simplification/removal of the smallest broken section."
            : ""
        }))
      });
    }

    buildResult = await runReactBuild(workDir);

    if (buildResult.success) {
      for (const file of lastAppliedFiles) {
        if (file.backupPath) {
          await fs.rm(file.backupPath, { force: true });
        }
      }

      if (typeof onAttempt === "function") {
        await onAttempt({
          attempt,
          stage: "build_recovered",
          build: summarizeBuildAttempt(buildResult)
        });
      }

      return {
        success: true,
        attempts: attempt,
        buildResult
      };
    }

    for (const file of lastAppliedFiles) {
      const backupPath = file?.backupPath;
      if (!backupPath) continue;

      const absolutePath = path.join(workDir, file.path);
      await fs.copyFile(backupPath, absolutePath);
      await fs.rm(backupPath, { force: true });
    }

    if (typeof onAttempt === "function") {
      await onAttempt({
        attempt,
        stage: "rollback_applied",
        summary: "Latest AI fix did not recover the build, so the previous file versions were restored.",
        files: lastAppliedFiles.map((file) => ({ path: file.path, reason: file.reason }))
      });
    }
  }

  return {
    success: false,
    attempts: maxRetries,
    reason: "Build still failing after auto-fix retries",
    buildResult
  };
}
