export function extractJson(text) {
  let clean = String(text ?? "").trim();

  // Remove opening code fence
  if (clean.startsWith("```")) {
    clean = clean.includes("\n")
      ? clean.split("\n").slice(1).join("\n")
      : clean.slice(3);
  }

  // Remove closing code fence
  const trailingFenceIndex = clean.lastIndexOf("```");
  if (trailingFenceIndex !== -1) {
    clean = clean.slice(0, trailingFenceIndex);
  }

  clean = clean.trim();

  // Find first JSON object
  const start = clean.indexOf("{");

  if (start === -1) {
    return clean;
  }

  let depth = 0;
  let inString = false;
  let escapeNext = false;

  for (let i = start; i < clean.length; i++) {
    const ch = clean[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }

    if (ch === "\\" && inString) {
      escapeNext = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (ch === "{") {
      depth++;
    } else if (ch === "}") {
      depth--;

      if (depth === 0) {
        return clean.slice(start, i + 1);
      }
    }
  }

  // Fallback
  return clean.slice(start);
}