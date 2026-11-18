import path from "path";

import { collectSourceFiles, readCompleteFiles }
  from "../utils/projectFiles.js";

import {
  buildSelectionSystemPrompt,
  buildSelectionUserPrompt,
} from "../prompts/fileSelectionPrompts.js";

import { generate }
  from "../../core/providers/openai.js";

import { parseSelectedFiles }
  from "../utils/responseParsers.js";

import { normalizeProjectFilePath }
  from "../utils/pathUtils.js";


const FILE_SELECTION_MODEL_ID =
  "gpt-5-mini";

const MAX_RELEVANT_FILES = 12;

const STYLING_FILES = [
  "src/index.css",
  "tailwind.config.js",
  "tailwind.config.cjs",
  "tailwind.config.ts",
];


export async function buildTier2ProjectContext({

  projectPath,

  prompt = "",

  assets = [],

  elements = [],

}) {

  if (!projectPath) {
    throw new Error(
      "projectPath is required"
    );
  }


  const projectRoot =
    path.resolve(projectPath);


  const sourceFiles =
    await collectSourceFiles(
      projectRoot
    );


  /*
   * ---------------------------------------------------------
   * Select relevant application files
   * ---------------------------------------------------------
   */

  const selectedPaths =
    await selectRelevantFiles({

      prompt,

      assets,

      elements,

      sourceFiles,

    });


  /*
   * ---------------------------------------------------------
   * Always include styling context
   * ---------------------------------------------------------
   */

  const stylingPaths =
    STYLING_FILES.filter(
      (file) =>
        sourceFiles.includes(file)
    );


  const relevantPaths = [
    ...new Set([
      ...selectedPaths,
      ...stylingPaths,
    ]),
  ];


  /*
   * ---------------------------------------------------------
   * Read complete files
   * ---------------------------------------------------------
   */

  const relevantFiles =
    await readCompleteFiles({

      projectRoot,

      selectedPaths:
        relevantPaths,

      allowedPaths:
        sourceFiles,

    });


  return {

    projectRoot,

    fileTree:
      sourceFiles,

    relevantFiles,

    relevantPaths,

    stylingFiles:
      stylingPaths,

    elements,

    assets,

  };

}


/*
 * -----------------------------------------------------------
 * FILE SELECTION
 * -----------------------------------------------------------
 */

 export async function selectRelevantFiles({

  prompt,

  assets,

  elements,

  sourceFiles,

}) {

  if (!sourceFiles.length) {
    return [];
  }


  const response =
    await generate({

      model:
        FILE_SELECTION_MODEL_ID,

      systemPrompt:
        buildSelectionSystemPrompt({

          maxRelevantFiles:
            MAX_RELEVANT_FILES,

          alwaysIncludeFiles:
            STYLING_FILES,

        }),

      userPrompt:
        buildSelectionUserPrompt({

          prompt,

          assets,

          analyzerOutput: null,

          sourceFiles,

          elements,

        }),

      maxOutputTokens:
        2000,

    });


  const parsedFiles =
    parseSelectedFiles(
      response
    );


  const normalizedFiles =
    parsedFiles.map(
      normalizeProjectFilePath
    );


  const allowed =
    new Set(sourceFiles);


  return normalizedFiles

    .filter(
      (filePath) =>
        allowed.has(filePath)
    )

    .slice(
      0,
      MAX_RELEVANT_FILES
    );

}