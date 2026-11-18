import fs from "fs-extra";
import path from "path";

/**
 * Regex for detecting file blocks
 */
const FILE_START_REGEX = /<<<FILE:\s*(.*?)>>>/;

const FILE_END = "<<<ENDFILE>>>";
const FILE_END_REGEX = /<<<\s*END\s*FILE\s*>>>/i;
const SUMMARY_START = "<<<SUMMARY>>>";
const SUMMARY_END = "<<<ENDSUMMARY>>>";

export function createProjectStructure(projectRoot) {
  const dirs = [
    "src/context",
    "src/services",
    "src/hooks",
    "src/components/layout",
    "src/components/ui",
    "src/pages",
    "src/utils",
    "public",
  ];

  for (const dir of dirs) {
    fs.ensureDirSync(path.join(projectRoot, dir));
  }
}

/**
 * Clean content before writing
 */
function cleanContent(content, filePath) {
  // remove markdown fences
  content = content.replace(/^```[a-zA-Z]*\n/, "");

  content = content.replace(/\n```$/, "");

  // remove leaked file markers
  content = content.replace(/<<<FILE:[\s\S]*?>>>/g, "");

  content = content.trim();

  // fix JSON trailing commas
  if (filePath.endsWith(".json")) {
    content = content.replace(/,(\s*[}\]])/g, "$1");
  }

  return content;
}

function normalizeRelativePath(relativePath) {
  const normalized = String(relativePath || "")
    .trim()
    .replace(/\\/g, "/");

  if (
    !normalized ||
    path.isAbsolute(normalized) ||
    normalized.split("/").includes("..")
  ) {
    throw new Error(`Unsafe file path rejected: ${relativePath}`);
  }

  return normalized;
}

/**
 * Streaming File Writer
 */
export class StreamingFileWriter {
  constructor(projectRoot) {
    this.duplicateDetected = false;
    this.projectRoot = projectRoot;

    this.buffer = "";

    this.filesWritten = [];

    this.writtenPaths = new Set();

    this.allowedPaths = null;

    this.allowOverwrite = false;

    this.currentStreamPaths = new Set();
    this.summary = null;
  }

  setAllowedPaths(paths = null) {
    this.allowedPaths = paths
      ? new Set(paths.map((item) => normalizeRelativePath(item)))
      : null;
  }

  setAllowOverwrite(allowOverwrite = false) {
    this.allowOverwrite = Boolean(allowOverwrite);
    this.currentStreamPaths.clear();
  }

  // 👇 YAHAN ADD KARO
  patchFile({ relativePath, start, end, replacement }) {
    relativePath = normalizeRelativePath(relativePath);

    const fullPath = path.join(this.projectRoot, relativePath);

    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found: ${relativePath}`);
    }

    const content = fs.readFileSync(fullPath, "utf-8");

    if (typeof start !== "number" || typeof end !== "number") {
      throw new Error("Patch start/end must be numbers");
    }

    if (start < 0 || end < start || end > content.length) {
      throw new Error(`Invalid patch range: ${start}-${end}`);
    }

    const updatedContent =
      content.slice(0, start) + replacement + content.slice(end);

    fs.writeFileSync(fullPath, updatedContent, "utf-8");

    console.log(`✏️ Patched ${relativePath} (${start}-${end})`);

    return {
      success: true,
      path: relativePath,
      start,
      end,
    };
  }

  /**
   * Write file to disk
   */
  writeFile(relativePath, content) {
    relativePath = normalizeRelativePath(relativePath);

    if (this.allowedPaths && !this.allowedPaths.has(relativePath)) {
      throw new Error(`Unexpected file path rejected: ${relativePath}`);
    }

    const finalContent = cleanContent(content, relativePath);

    const duplicateInCurrentStream = this.currentStreamPaths.has(relativePath);

    // duplicate file detection
    if (
      duplicateInCurrentStream ||
      (!this.allowOverwrite && this.writtenPaths.has(relativePath))
    ) {
      this.duplicateDetected = true;
      console.warn(`⚠️ Duplicate file block detected: ${relativePath}`);

      return;
    }

    this.currentStreamPaths.add(relativePath);

    if (!finalContent.trim() && this.filesWritten.length > 35) {
      console.warn(
        `⚠️ Runaway empty file generation detected: ${relativePath}`,
      );

      this.duplicateDetected = true;

      return;
    }

    this.writtenPaths.add(relativePath);

    // empty file detection
    if (!finalContent.trim()) {
      console.warn(`⚠️ Empty file detected: ${relativePath}`);
    }

    // suspicious tiny file
    if (finalContent.length < 120) {
      console.warn(
        `⚠️ Suspicious tiny file: ${relativePath} (${finalContent.length} chars)`,
      );
    }

    // markdown fence leak
    if (finalContent.includes("```")) {
      console.warn(`⚠️ Markdown fence leak: ${relativePath}`);
    }

    // leaked nested marker
    if (finalContent.includes("<<<FILE:")) {
      console.warn(`⚠️ Nested file marker leak: ${relativePath}`);
    }

    // malformed jsx heuristic
    if (relativePath.endsWith(".jsx") && !/export\s+/.test(finalContent)) {
      console.warn(`⚠️ JSX file missing export: ${relativePath}`);
    }

    const fullPath = path.join(this.projectRoot, relativePath);

    const resolvedRoot = path.resolve(this.projectRoot);

    const resolvedPath = path.resolve(fullPath);

    if (
      resolvedPath !== resolvedRoot &&
      !resolvedPath.startsWith(resolvedRoot + path.sep)
    ) {
      throw new Error(`File path escapes project root: ${relativePath}`);
    }

    fs.ensureDirSync(path.dirname(fullPath));

    fs.writeFileSync(fullPath, finalContent, "utf-8");

    const size = Buffer.byteLength(finalContent);

    this.filesWritten.push({
      path: relativePath,
      size,
    });

    console.log(`✅ ${relativePath} (${size} bytes)`);
  }

  /**
   * Extract files from stream buffer
   */
  extractFiles() {
    while (true) {
      const startMatch = this.buffer.match(FILE_START_REGEX);

      if (!startMatch) {
        break;
      }

      const startIndex = startMatch.index;

      const filePath = startMatch[1].trim();

      const contentStart = startIndex + startMatch[0].length;

      const remaining = this.buffer.slice(contentStart);
      const endMatch = FILE_END_REGEX.exec(remaining);

      if (!endMatch) break;

      const endIndex = contentStart + endMatch.index;

      let content = this.buffer.substring(contentStart, endIndex);

      // remove leading newline
      if (content.startsWith("\n")) {
        content = content.slice(1);
      }

      // remove accidental nested markers
      content = content.replace(/<<<FILE:[\s\S]*?>>>/g, "");

      // write file
      this.writeFile(filePath, content);

      // remove processed chunk
      this.buffer = this.buffer.slice(endIndex + endMatch[0].length);

      // cleanup whitespace
      this.buffer = this.buffer.trimStart();
    }
  }

  extractSummary() {
    const startIndex = this.buffer.indexOf(SUMMARY_START);

    if (startIndex === -1) {
      return false;
    }

    const contentStart = startIndex + SUMMARY_START.length;

    const endIndex = this.buffer.indexOf(SUMMARY_END, contentStart);

    if (endIndex === -1) {
      return false;
    }

    const summaryContent = this.buffer.substring(contentStart, endIndex).trim();

    if (summaryContent) {
      try {
        this.summary = JSON.parse(summaryContent);
      } catch (error) {
        console.warn(
          "[StreamingFileWriter] Invalid customization summary:",
          error.message,
        );

        this.summary = null;
      }
    }

    this.buffer = this.buffer.slice(endIndex + SUMMARY_END.length);

    this.buffer = this.buffer.trimStart();

    return true;
  }

  /**
   * Feed stream chunks
   */
  feed(chunk) {
    this.buffer += chunk;

    this.extractFiles();

    this.extractSummary();
  }

  resetForRetry() {
    this.buffer = "";
    this.duplicateDetected = false;
    this.currentStreamPaths.clear();
    this.summary = null;
    this.allowOverwrite = true;
  }

  /**
   * Finish stream
   */
  finish() {
    this.extractFiles();

    this.extractSummary();

    const leftover = this.buffer.trim();

    if (leftover.includes("<<<FILE:")) {
      console.warn("⚠️ Incomplete file detected (LLM truncated)");

      console.warn(leftover.slice(0, 300));

      const match = leftover.match(FILE_START_REGEX);

      const filePath = match?.[1]?.trim() || null;

      this.buffer = "";

      return {
        truncated: true,
        filePath,
        leftoverLength: leftover.length,
      };
    }

    return {
      truncated: false,
      filePath: null,
      leftoverLength: leftover.length,
      summary: this.summary,
    };
  }
}
