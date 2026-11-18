// services/ai_code/customizations/context/tier1ProjectContext.js

import path from "path";

import {
  collectSourceFiles,
  readCompleteFiles,
} from "../utils/projectFiles.js";

import {
  normalizeProjectFilePath
} from "../utils/pathUtils.js";

import { generate } from "../../core/providers/openai.js";
import { parseSelectedFiles } from "../utils/responseParsers.js";

const TIER1_FILE_SELECTION_MODEL_ID = "gpt-5-mini";
const TIER1_MAX_RELEVANT_FILES = 2;

function parseTier1SelectedFiles(response) {
    try {
        if (!response) return [];

        const text =
            typeof response === "string"
                ? response
                    .replace(/^```json\s*/i, "")
                    .replace(/^```\s*/i, "")
                    .replace(/\s*```$/i, "")
                    .trim()
                : response;

        const parsed =
            typeof text === "string"
                ? JSON.parse(text)
                : text;

        return Array.isArray(parsed?.selectedFiles)
            ? parsed.selectedFiles
            : [];
    } catch (error) {
        console.warn(
            "[TIER_1] Failed to parse selected files:",
            error
        );
        return [];
    }
}


export function buildTier1SelectionSystemPrompt({
    maxRelevantFiles = 2,
}) {
    return `
You are a senior React source-file selection agent.

Your ONLY task is to determine the minimum set of source files
that should be provided to the customization model.

The element metadata has already been fully resolved upstream.
It may contain exact file paths, source files, array information,
item indexes, item keys, properties, nested properties, component
information, and other resolved relationships.

USE ALL OF THIS INFORMATION.

Do NOT re-resolve or guess the element target.

==================================================
SELECTION RULES
==================================================

- Prefer ONE file whenever the requested change can be completed in one file. If the request applies to multiple locations or shared
  components, select all relevant files required for those locations.
- Use the resolved element information to identify the actual implementation source.
- Do not include a data/source file merely because the UI reads data from it.
- Include another file only when the requested change genuinely requires modifying or understanding that file.
- Do not select unrelated files.
- Do not select files because they contain similar text.
- The goal is to minimize the code context sent to the customization model.
- Never invent file paths.
- Select only from the provided candidate files.
- For cross-site requests such as branding, site-wide naming, navigation,or shared visual identity, select all provided files that are relevant
  to that shared change, such as header/navbar and footer files.
- Maximum selected files: ${maxRelevantFiles}.

Return ONLY valid JSON:

{
  "selectedFiles": [
    "src/path/file.jsx"
  ]
}
`;
}

export function buildTier1SelectionUserPrompt({
    prompt = "",
    elements = [],
    sourceFiles = [],
}) {
    return `
USER REQUEST
============
${prompt}

RESOLVED ELEMENT CONTEXT
========================
${JSON.stringify(elements, null, 2)}

PROJECT SOURCE FILES
====================
${sourceFiles.join("\n")}

Use the complete resolved element context to identify the actual
implementation source.

Select the minimum number of files required for the requested change.
Prefer ONE file whenever possible.

Return ONLY valid JSON.
`;
}
export async function selectTier1RelevantFiles({
    prompt,
    elements = [],
    sourceFiles = [],
}) {

    if (!sourceFiles.length) {
        console.warn(
            "[TIER_1 SELECTOR] No source files available"
        );

        return [];
    }

    // ---------------------------------------------------------
    // SELECTION LLM
    // ---------------------------------------------------------

    const response = await generate({
        model: TIER1_FILE_SELECTION_MODEL_ID,

        systemPrompt: buildTier1SelectionSystemPrompt({
            maxRelevantFiles: TIER1_MAX_RELEVANT_FILES,
        }),

        userPrompt: buildTier1SelectionUserPrompt({
            prompt,
            elements,
            sourceFiles,
        }),

        maxOutputTokens: 500,
    });



    // ---------------------------------------------------------
    // PARSE LLM RESPONSE
    // ---------------------------------------------------------

    const parsedFiles =
        parseTier1SelectedFiles(response);

    if (!parsedFiles.length) {
        console.warn(
            "[TIER_1 SELECTOR] LLM returned no selected files"
        );

        return [];
    }

    // ---------------------------------------------------------
    // NORMALIZE SELECTED FILE PATHS
    // ---------------------------------------------------------

    const normalizedFiles = parsedFiles
        .map((filePath) =>
            normalizeProjectFilePath(filePath)
        )
        .filter(Boolean);



    // ---------------------------------------------------------
    // NORMALIZE PROJECT SOURCE FILES
    // IMPORTANT:
    // Both sides must use the same path format.
    // ---------------------------------------------------------

    const normalizedSourceFiles = sourceFiles
        .map((filePath) =>
            normalizeProjectFilePath(filePath)
        )
        .filter(Boolean);



    // ---------------------------------------------------------
    // ALLOWED FILES
    // ---------------------------------------------------------

    const allowed = new Set(
        normalizedSourceFiles
    );



    // ---------------------------------------------------------
    // MATCH SELECTED FILES AGAINST PROJECT FILES
    // ---------------------------------------------------------

    const finalFiles = normalizedFiles
        .filter((filePath) => {
            const isAllowed =
                allowed.has(filePath);

            console.log(
                "[TIER_1 SELECTOR] File match:",
                {
                    filePath,
                    isAllowed,
                }
            );

            return isAllowed;
        })
        .slice(
            0,
            TIER1_MAX_RELEVANT_FILES
        );





    return finalFiles;
}

/**
 =========================================================
 * TIER 1 PROJECT CONTEXT
 *
 * Lightweight context for TIER_1 customization.
 *
 * Unlike full buildProjectContext:
 *
 * - No file-selection LLM
 * - No analyzer context required
 * - Selected elements are optional
 * - Target files are resolved directly when possible
 * - CodeGraph can be plugged in later
 * - Only relevant source files are loaded
 * =========================================================
 */

export async function buildTier1ProjectContext({
  projectPath,
  prompt = "",
  elements = [],
  assets = [],
}) {
  if (!projectPath) {
    throw new Error("projectPath is required");
  }

  const projectRoot = path.resolve(projectPath);

  /*
   * ---------------------------------------------------------
   * SOURCE FILE TREE
   * ---------------------------------------------------------
   */

  const sourceFiles =
    await collectSourceFiles(projectRoot);

  if (!sourceFiles.length) {
    throw new Error(
      "No source files found in project"
    );
  }

  /*
   * ---------------------------------------------------------
   * TIER 1 FILE SELECTION
   *
   * Selection LLM receives:
   * - complete resolved elements
   * - complete source file list
   *
   * The LLM decides the final minimum files.
   * ---------------------------------------------------------
   */

  const finalPaths =
    await selectTier1RelevantFiles({
      prompt,
      elements,
      sourceFiles,
    });

  if (!finalPaths.length) {
    throw new Error(
      "TIER_1 could not determine target source files"
    );
  }

  /*
   * ---------------------------------------------------------
   * READ COMPLETE SELECTED FILES
   * ---------------------------------------------------------
   */

  const relevantFiles =
    await readCompleteFiles({
      projectRoot,
      selectedPaths: finalPaths,
      allowedPaths: sourceFiles,
    });

  /*
   * ---------------------------------------------------------
   * RESULT
   * ---------------------------------------------------------
   */

  return {
    projectRoot,

    fileTree:
      sourceFiles,

    relevantFiles,

    relevantPaths:
      finalPaths,

    elementContexts:
      elements,

    elements,

    assets,

    prompt,

    codeGraph: {
      enabled: false,
      files: [],
    },
  };
}