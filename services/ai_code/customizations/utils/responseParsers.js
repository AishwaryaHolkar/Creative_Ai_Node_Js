export function parseSelectedFiles(response) {
  const cleaned =
    String(response || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");

  try {
    const parsed =
      JSON.parse(cleaned);

    return Array.isArray(parsed.relevantFiles)
      ? parsed.relevantFiles
      : [];
  } catch {
    const start =
      cleaned.indexOf("{");

    const end =
      cleaned.lastIndexOf("}");

    if (
      start === -1 ||
      end === -1 ||
      end <= start
    ) {
      return [];
    }

    try {
      const parsed =
        JSON.parse(
          cleaned.slice(start, end + 1)
        );

      return Array.isArray(parsed.relevantFiles)
        ? parsed.relevantFiles
        : [];
    } catch {
      return [];
    }
  }
}
