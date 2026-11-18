import { openai } from "../../utils/openai.js";
import { trackLlmUsage } from "../llmUsageTracker.js";

const MAX_FILES = 1;
const SNIPPET_LINES = 20;

// ─────────────────────────────────────────────
// ✅ Helpers
// ─────────────────────────────────────────────

function cleanJson(text = "") {
  return String(text || "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
}

function extractSnippet(content, errorLine) {
  if (!content || !errorLine) return content;

  const lines = content.split("\n");
  const start = Math.max(0, errorLine - SNIPPET_LINES);
  const end = Math.min(lines.length, errorLine + SNIPPET_LINES);

  return [
    `... (lines ${start + 1}-${end}) ...`,
    ...lines.slice(start, end)
  ].join("\n");
}

function trimFileContent(content, maxLines = 80) {
  const lines = content.split("\n");

  if (lines.length <= maxLines) return content;

  return [
    ...lines.slice(0, 40),
    "\n...trimmed...\n",
    ...lines.slice(-40)
  ].join("\n");
}

function compressError(raw = "") {
  const lines = raw.split("\n");

  return [
    ...lines.slice(0, 20),
    "...",
    ...lines.slice(-20)
  ].join("\n");
}

// ─────────────────────────────────────────────
// ✅ Smart file selection (ONLY relevant file)
// ─────────────────────────────────────────────

function pickRelevantFile(fileContexts, buildError) {
  if (!Array.isArray(fileContexts)) return [];

  const matched = fileContexts.find(f =>
    buildError?.raw?.includes(f.path)
  );

  return matched ? [matched] : fileContexts.slice(0, 1);
}

// ─────────────────────────────────────────────
// ✅ Build file context (STRICT MINIMAL)
// ─────────────────────────────────────────────

function buildFileContext(file, attemptNumber) {
  if (!file) return "";

  const { path, content, line } = file;

  const code =
    line
      ? extractSnippet(content, line)
      : trimFileContent(content);

  return `FILE: ${path}
----- START -----
${code}
----- END -----`;
}

// ─────────────────────────────────────────────
// 🚀 MAIN FUNCTION
// ─────────────────────────────────────────────

export async function fixBuildErrorWithAI({
  buildError,
  fileContexts,
  attemptNumber,
  usageTracker
}) {

  // ✅ pick only 1 relevant file
  const [file] = pickRelevantFile(fileContexts, buildError);

  const fileContent = buildFileContext(file, attemptNumber);
  const errorText = compressError(buildError?.raw || "");

  // ✅ ultra-lean prompt
  const prompt = `
You are a senior React engineer fixing a build error.

ERROR:
${buildError?.summary || ""}

TYPE:
${buildError?.type || ""}

LOG:
${errorText}

FILE:
${fileContent}

RULES:
- Fix ONLY this file
- Make minimal change
- Keep UI structure
- Ensure JSX compiles
- Do not add new dependencies

Return JSON:
{
  "summary": "what you fixed",
  "files": [
    {
      "path": "${file?.path || ""}",
      "reason": "why",
      "updatedCode": "full code"
    }
  ]
}
`;

  const model = attemptNumber >= 3 ? "gpt-5" : "gpt-5-mini";

  const response = await openai.chat.completions.create({
    model,
    messages: [
      { role: "user", content: prompt }
    ],
    response_format: { type: "json_object" }
  });

  const usageEntry = trackLlmUsage(
    usageTracker,
    {
      stage: "build_auto_fix",
      model,
      attempt: attemptNumber
    },
    response
  );

  const raw = response.choices?.[0]?.message?.content || "{}";

  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(cleanJson(jsonMatch?.[0] || "{}"));

    const files = Array.isArray(parsed?.files)
      ? parsed.files.slice(0, MAX_FILES)
      : [];

    return {
      summary: String(parsed?.summary || "").trim(),
      usage: usageEntry,
      files: files
        .map(file => ({
          path: String(file?.path || "").trim(),
          reason: String(file?.reason || "").trim(),
          updatedCode: String(file?.updatedCode || "")
        }))
        .filter(file =>
          file.path &&
          file.updatedCode &&
          file.updatedCode.length > 50
        )
    };

  } catch {
    return { summary: "", usage: usageEntry, files: [] };
  }
}