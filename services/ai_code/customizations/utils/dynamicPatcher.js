import fs from "fs/promises";
import path from "path";

/**
 * Deterministic Tier-0 dynamic/array-backed patcher.
 *
 * Uses resolver output:
 *
 * dependencyResult = {
 *   target,
 *   dataSource,
 *   selectedItem,
 *   arrayItem
 * }
 *
 * NO LLM.
 */
export async function patchDynamicElement({
  projectRoot,
  dependencyResult,
  instruction,
  attachments = [],
  writer,
}) {
  if (!projectRoot) {
    throw new Error("Dynamic patch: projectRoot is required");
  }

  if (!dependencyResult) {
    throw new Error("Dynamic patch: dependencyResult is required");
  }

  const {
    target,
    dataSource,
    selectedItem,
    arrayItem,
  } = dependencyResult;

  if (!dataSource?.filePath) {
    throw new Error("Dynamic patch: dataSource.filePath missing");
  }

  if (!dataSource?.array) {
    throw new Error("Dynamic patch: dataSource.array missing");
  }

  if (!target?.propertyName) {
    throw new Error("Dynamic patch: target.propertyName missing");
  }

  if (!arrayItem) {
    throw new Error("Dynamic patch: arrayItem missing");
  }

  if (
    typeof arrayItem.start !== "number" ||
    typeof arrayItem.end !== "number"
  ) {
    throw new Error("Dynamic patch: arrayItem.start/end missing");
  }

  const propertyPath =
    target.propertyName
      .split(".")
      .filter(Boolean);

  if (!propertyPath.length) {
    throw new Error("Dynamic patch: invalid property path");
  }

  /**
   * ---------------------------------------------------------
   * EXTRACT NEW VALUE
   * ---------------------------------------------------------
   */

  const isImageProperty =
    propertyPath.includes("image") &&
    (
      propertyPath.includes("url") ||
      propertyPath.length === 1
    );

  const attachmentUrl =
    isImageProperty
      ? attachments.find(
          (attachment) =>
            typeof attachment?.url === "string" &&
            attachment.url.trim()
        )?.url?.trim()
      : null;

  const newValue =
    attachmentUrl ||
    extractNewValue(instruction);

  if (newValue == null) {
    throw new Error(
      `Dynamic patch: could not extract new value from instruction: ${instruction}`
    );
  }

  /**
   * ---------------------------------------------------------
   * READ SOURCE
   * ---------------------------------------------------------
   */

  const sourceFile = path.resolve(
    projectRoot,
    dataSource.filePath
  );

  const source =
    await fs.readFile(
      sourceFile,
      "utf8"
    );

  const objectSource =
    source.slice(
      arrayItem.start,
      arrayItem.end
    );

  /**
   * ---------------------------------------------------------
   * PATCH PROPERTY
   * ---------------------------------------------------------
   */

  const patchedObject =
    patchObjectProperty(
      objectSource,
      propertyPath,
      newValue,
      arrayItem.object
    );

  if (!patchedObject.changed) {
    throw new Error(
      `Dynamic patch: property "${target.propertyName}" could not be patched`
    );
  }

  /**
   * ---------------------------------------------------------
   * WRITE
   * ---------------------------------------------------------
   */

  const patchResult =
    writer.patchFile({
      relativePath: dataSource.filePath,
      start: arrayItem.start,
      end: arrayItem.end,
      replacement: patchedObject.code,
    });

  return {
    success: true,
    type: "dynamic-element",
    filePath: dataSource.filePath,
    array: dataSource.array,
    selectedItem,
    property: target.propertyName,
    oldValue: getNestedValue(
      arrayItem.object,
      propertyPath
    ),
    newValue,
    start: arrayItem.start,
    end: arrayItem.end,
    replacement: patchedObject.code,
    patch: patchResult,
  };
}


/**
 * -----------------------------------------------------------
 * PATCH OBJECT PROPERTY
 * -----------------------------------------------------------
 */
function patchObjectProperty(
  objectSource,
  propertyPath,
  newValue,
  originalObject
) {
  const propertyName =
    propertyPath[propertyPath.length - 1];

  /**
   * For a direct property:
   *
   * description: "old"
   *
   * image.url:
   *
   * image: {
   *   url: "old"
   * }
   *
   * We locate the actual property using its
   * nested object region.
   */

  let searchRegion =
    objectSource;

  let regionOffset = 0;

  for (
    let i = 0;
    i < propertyPath.length - 1;
    i++
  ) {
    const parentProperty =
      propertyPath[i];

    const parentMatch =
      findObjectPropertyRegion(
        searchRegion,
        parentProperty
      );

    if (!parentMatch) {
      return {
        changed: false,
        code: objectSource,
      };
    }

    regionOffset +=
      parentMatch.contentStart;

    searchRegion =
      parentMatch.content;
  }

  const match =
    findValueProperty(
      searchRegion,
      propertyName
    );

  if (!match) {
    return {
      changed: false,
      code: objectSource,
    };
  }

  const serialized =
    serializeValue(
      newValue,
      match.quote
    );

  const replacement =
    searchRegion.slice(
      0,
      match.valueStart
    ) +
    serialized +
    searchRegion.slice(
      match.valueEnd
    );

  const result =
    objectSource.slice(
      0,
      regionOffset
    ) +
    replacement +
    objectSource.slice(
      regionOffset +
      searchRegion.length
    );

  return {
    changed: true,
    code: result,
  };
}


/**
 * -----------------------------------------------------------
 * FIND NESTED OBJECT REGION
 * -----------------------------------------------------------
 */
function findObjectPropertyRegion(
  source,
  propertyName
) {
  const propertyRegex =
    new RegExp(
      `(?:^|[,{\\n]\\s*)${escapeRegExp(
        propertyName
      )}\\s*:\\s*\\{`,
      "m"
    );

  const match =
    propertyRegex.exec(source);

  if (!match) {
    return null;
  }

  const braceStart =
    source.indexOf(
      "{",
      match.index
    );

  if (braceStart === -1) {
    return null;
  }

  const braceEnd =
    findMatchingBrace(
      source,
      braceStart
    );

  if (braceEnd === -1) {
    return null;
  }

  return {
    contentStart:
      braceStart + 1,

    contentEnd:
      braceEnd,

    content:
      source.slice(
        braceStart + 1,
        braceEnd
      ),
  };
}


/**
 * -----------------------------------------------------------
 * FIND VALUE PROPERTY
 * -----------------------------------------------------------
 */
function findValueProperty(
  source,
  propertyName
) {
  const regex =
    new RegExp(
      `(?:^|[,{\\n]\\s*)${escapeRegExp(
        propertyName
      )}\\s*:\\s*(?:(["'\`])([^"'\\\`]*?)\\1|([^,}\\n]+))`,
      "m"
    );

  const match =
    regex.exec(source);

  if (!match) {
    return null;
  }

  const full =
    match[0];

  const colonIndex =
    full.indexOf(":");

  const valuePart =
    full.slice(
      colonIndex + 1
    );

  const leadingWhitespace =
    valuePart.search(
      /\S/
    );

  const valueStart =
    match.index +
    colonIndex +
    1 +
    leadingWhitespace;

  const quote =
    match[1] || null;

  let valueEnd;

  if (quote) {
    valueEnd =
      valueStart +
      match[2].length +
      2;
  } else {
    valueEnd =
      valueStart +
      match[3].trim().length;
  }

  /**
   * For quoted values we want to replace
   * only the inside of the quotes.
   */
  if (quote) {
    return {
      valueStart:
        valueStart + 1,

      valueEnd:
        valueEnd - 1,

      quote,
    };
  }

  return {
    valueStart,
    valueEnd,
    quote: null,
  };
}


/**
 * -----------------------------------------------------------
 * FIND MATCHING BRACE
 * -----------------------------------------------------------
 */
function findMatchingBrace(
  source,
  start
) {
  let depth = 0;

  let quote = null;
  let escaped = false;

  for (
    let i = start;
    i < source.length;
    i++
  ) {
    const char =
      source[i];

    if (quote) {
      if (escaped) {
        escaped = false;
        continue;
      }

      if (char === "\\") {
        escaped = true;
        continue;
      }

      if (char === quote) {
        quote = null;
      }

      continue;
    }

    if (
      char === '"' ||
      char === "'" ||
      char === "`"
    ) {
      quote = char;
      continue;
    }

    if (char === "{") {
      depth++;
    }

    if (char === "}") {
      depth--;

      if (depth === 0) {
        return i;
      }
    }
  }

  return -1;
}


/**
 * -----------------------------------------------------------
 * EXTRACT NEW VALUE
 * -----------------------------------------------------------
 */
function extractNewValue(
  instruction
) {
  if (
    typeof instruction !==
    "string"
  ) {
    return null;
  }

  const patterns = [
    /change\s+(?:this|it)(?:\s+\w+)?\s+to\s+["'](.+?)["']\s*$/i,

    /change\s+(?:this|it)(?:\s+\w+)?\s+to\s+(.+?)\s*$/i,

    /replace\s+(?:this|it)\s+with\s+["'](.+?)["']\s*$/i,

    /replace\s+(?:this|it)\s+with\s+(.+?)\s*$/i,
  ];

  for (
    const regex of patterns
  ) {
    const match =
      instruction.match(regex);

    if (
      match?.[1]
    ) {
      return match[1]
        .trim()
        .replace(
          /^["']|["']$/g,
          ""
        );
    }
  }

  return null;
}


/**
 * -----------------------------------------------------------
 * SERIALIZE VALUE
 * -----------------------------------------------------------
 */
function serializeValue(
  value,
  quote = '"'
) {
  const stringValue =
    String(value);

  if (quote === "'") {
    return stringValue
      .replace(
        /\\/g,
        "\\\\"
      )
      .replace(
        /'/g,
        "\\'"
      );
  }

  if (quote === "`") {
    return stringValue
      .replace(
        /\\/g,
        "\\\\"
      )
      .replace(
        /`/g,
        "\\`"
      );
  }

  return stringValue
    .replace(
      /\\/g,
      "\\\\"
    )
    .replace(
      /"/g,
      '\\"'
    );
}


/**
 * -----------------------------------------------------------
 * GET NESTED VALUE
 * -----------------------------------------------------------
 */
function getNestedValue(
  object,
  propertyPath
) {
  let current =
    object;

  for (
    const key of propertyPath
  ) {
    if (
      current == null
    ) {
      return undefined;
    }

    current =
      current[key];
  }

  return current;
}


/**
 * -----------------------------------------------------------
 * ESCAPE REGEX
 * -----------------------------------------------------------
 */
function escapeRegExp(
  value
) {
  return String(value).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
}