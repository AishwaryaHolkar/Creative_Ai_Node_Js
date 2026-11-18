import path from "path";

import { generate }
  from "../../core/providers/openai.js";

import {
  buildSelectionSystemPrompt,
  buildSelectionUserPrompt,
} from "../prompts/fileSelectionPrompts.js";

import {
  collectSourceFiles,
  readCompleteFiles,
} from "../utils/projectFiles.js";

import {
  parseSelectedFiles
} from "../utils/responseParsers.js";

import {
  normalizeProjectFilePath
} from "../utils/pathUtils.js";


const FILE_SELECTION_MODEL_ID =
  "gpt-5.6-luna";

const MAX_RELEVANT_FILES =
  12;

const ALWAYS_INCLUDE_FILES = [
  "tailwind.config.js",
  "src/index.css",
];


export async function buildProjectContext({

  projectPath,

  prompt = "",

  assets = [],

  analyzerOutput = null,

}) {

  if (!projectPath) {
    throw new Error(
      "projectPath is required"
    );
  }


  const projectRoot =
    path.resolve(
      projectPath
    );


  /*
   * -------------------------------------------------------
   * COLLECT PROJECT FILES
   * -------------------------------------------------------
   */

  const sourceFiles =
    await collectSourceFiles(
      projectRoot
    );


  /*
   * -------------------------------------------------------
   * SELECT RELEVANT FILES
   *
   * OLD / HEAVY FLOW
   * -------------------------------------------------------
   */

  const selectedPaths =
    await selectRelevantFiles({

      prompt,

      assets,

      analyzerOutput,

      sourceFiles,

    });


  /*
   * -------------------------------------------------------
   * ALWAYS INCLUDED FILES
   * -------------------------------------------------------
   */

  const relevantPaths = [

    ...new Set([

      ...selectedPaths,

      ...ALWAYS_INCLUDE_FILES.filter(
        (file) =>
          sourceFiles.includes(file)
      ),

    ]),

  ].slice(

    0,

    MAX_RELEVANT_FILES +
      ALWAYS_INCLUDE_FILES.length

  );


  /*
   * -------------------------------------------------------
   * READ COMPLETE RELEVANT FILES
   * -------------------------------------------------------
   */

  const relevantFiles =
    await readCompleteFiles({

      projectRoot,

      selectedPaths:
        relevantPaths,

      allowedPaths:
        sourceFiles,

    });


  /*
   * -------------------------------------------------------
   * RETURN FULL PROJECT CONTEXT
   * -------------------------------------------------------
   */

  return {

    projectRoot,

    fileTree:
      sourceFiles,

    relevantFiles,

    assets,

    analyzerOutput,

  };

}


/*
 * =========================================================
 * FILE SELECTION
 * =========================================================
 */

async function selectRelevantFiles({

  prompt,

  assets,

  analyzerOutput,

  sourceFiles,

}) {

  if (!sourceFiles.length) {

    return [];

  }


  /*
   * -------------------------------------------------------
   * FILE SELECTION LLM
   * -------------------------------------------------------
   */

  const response =
    await generate({

      model:
        FILE_SELECTION_MODEL_ID,

      systemPrompt:
        buildSelectionSystemPrompt({

          maxRelevantFiles:
            MAX_RELEVANT_FILES,

          alwaysIncludeFiles:
            ALWAYS_INCLUDE_FILES,

        }),

      userPrompt:
        buildSelectionUserPrompt({

          prompt,

          assets,

          analyzerOutput,

          sourceFiles,

        }),

      maxOutputTokens:
        2000,

    });


  /*
   * -------------------------------------------------------
   * PARSE LLM RESPONSE
   * -------------------------------------------------------
   */

  const parsedFiles =
    parseSelectedFiles(
      response
    );


  /*
   * -------------------------------------------------------
   * NORMALIZE PATHS
   * -------------------------------------------------------
   */

  const normalizedFiles =
    parsedFiles.map(
      normalizeProjectFilePath
    );


  /*
   * -------------------------------------------------------
   * VALID SOURCE FILES
   * -------------------------------------------------------
   */

  const allowed =
    new Set(
      sourceFiles
    );


  /*
   * -------------------------------------------------------
   * DEBUG
   * -------------------------------------------------------
   */

  for (
    const filePath
    of normalizedFiles
  ) {

    console.log(

      filePath,

      "=>",

      allowed.has(
        filePath
      )

    );

  }


  /*
   * -------------------------------------------------------
   * FINAL SELECTION
   * -------------------------------------------------------
   */

  const selectedFiles =
    normalizedFiles

      .filter(
        (filePath) =>
          allowed.has(
            filePath
          )
      )

      .slice(
        0,
        MAX_RELEVANT_FILES
      );


  console.log(
    "🔍 Customization AI selected files:",
    selectedFiles
  );


  return selectedFiles;

}