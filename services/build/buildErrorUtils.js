import fs from "fs/promises";
import path from "path";

const MAX_FILES_PER_ATTEMPT = 3;
const SOURCE_FILE_PATTERN = /(?:^|[(/\\\s])((?:src|public)[/\\][^\s:()]+?\.(?:jsx|js|tsx|ts|css|json))/g;
const LINE_PATTERN = /:(\d+):(\d+)/;
const ESLINT_LINE_PATTERN = /Line\s+(\d+):(\d+)/i;

function inferBuildErrorType(rawError = "") {
  const value = String(rawError || "");

  if (/Module not found/i.test(value) || /Can't resolve/i.test(value)) {
    return "IMPORT_ERROR";
  }

  if (/Unexpected token/i.test(value) || /SyntaxError/i.test(value) || /Adjacent JSX elements/i.test(value)) {
    return "SYNTAX_ERROR";
  }

  if (/Hooks can only be called/i.test(value) || /Rendered more hooks than/i.test(value) || /Rendered fewer hooks than/i.test(value)) {
    return "HOOK_ERROR";
  }

  return "BUILD_ERROR";
}

export function toProjectRelativePath(workDir, absoluteOrRelativePath = "") {
  const value = String(absoluteOrRelativePath || "").trim();
  if (!value) return "";

  const normalizedWorkDir = path.resolve(workDir);
  const absolutePath = path.isAbsolute(value) ? value : path.resolve(workDir, value);

  if (!absolutePath.startsWith(normalizedWorkDir)) {
    return "";
  }

  return path.relative(workDir, absolutePath).replace(/\\/g, "/");
}

export function parseBuildError(buildResult = {}, workDir) {
  const combined = String(buildResult?.combined || buildResult?.stderr || buildResult?.stdout || "").trim();
  const matchedFiles = new Map();
  let match;

  while ((match = SOURCE_FILE_PATTERN.exec(combined)) !== null) {
    const candidate = match[1]?.replace(/\\/g, "/");
    const relativePath = toProjectRelativePath(workDir, candidate);
    if (!relativePath) continue;

    const tail = combined.slice(match.index, match.index + 200);
    const location = tail.match(LINE_PATTERN) || tail.match(ESLINT_LINE_PATTERN);

    matchedFiles.set(relativePath, {
      path: relativePath,
      line: location ? Number(location[1]) : null,
      column: location ? Number(location[2]) : null
    });
  }

  return {
    type: inferBuildErrorType(combined),
    summary: combined.split("\n").slice(0, 12).join("\n").trim(),
    raw: combined,
    files: Array.from(matchedFiles.values()).slice(0, MAX_FILES_PER_ATTEMPT)
  };
}

export async function loadBuildContextFiles(workDir, files = []) {
  const contexts = [];

  for (const file of files.slice(0, MAX_FILES_PER_ATTEMPT)) {
    const relativePath = toProjectRelativePath(workDir, file?.path);
    if (!relativePath) continue;

    const absolutePath = path.join(workDir, relativePath);

    try {
      const content = await fs.readFile(absolutePath, "utf8");
      contexts.push({
        path: relativePath,
        line: file?.line || null,
        column: file?.column || null,
        content
      });
    } catch {
      // Skip unreadable files; the AI loop can still proceed with the remaining context.
    }
  }

  return contexts;
}

export function summarizeBuildAttempt(buildResult = {}) {
  return {
    success: !!buildResult.success,
    command: buildResult.command || "npm run build",
    summary: String(buildResult.combined || buildResult.stderr || buildResult.stdout || "").split("\n").slice(0, 20).join("\n").trim()
  };
}
