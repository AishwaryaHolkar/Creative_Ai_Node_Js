import path from "path";
import fs from "fs/promises";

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

import { parseSelectedFiles }
  from "../utils/responseParsers.js";

import { normalizeProjectFilePath }
  from "../utils/pathUtils.js";

import { resolveCandidateFiles }
  from "../utils/resolveCandidatesFiles.js";

import {
  extractElementContext
} from "../utils/extractElementContext.js";

import {
  extractSelectedElementCode
} from "../utils/extractElementCode.js";

import {
  resolveElementDependencies
} from "../utils/resolveElementDependencies.js";

import {
  getProjectCodeGraph
} from "../../../../models/user.model.js";


import { extractArrayItem } from "../utils/extractArrayItem.js";

const FILE_SELECTION_MODEL_ID =
  "gpt-5-mini";

const MAX_RELEVANT_FILES =
  12;

const ALWAYS_INCLUDE_FILES = [
  "tailwind.config.js",
  "src/index.css",
];


function hasJSXExpression(code = "") {
  return /\{[\s\S]*?\}/.test(code);
}

function isDynamicElement(element) {
  return String(element?.dynamic).toLowerCase() === "true";
}

export async function buildProjectContext({
  projectId,
  projectPath,
  prompt = "",
  assets = [],
  analyzerOutput = null,
  customizationTier = null,
  elements = []
}) {

  if (!projectPath) {
    throw new Error("projectPath is required");
  }

  const projectRoot = path.resolve(projectPath);

  // Global project context
  const codeGraphJson = await getProjectCodeGraph(projectId);
  const codeGraph = codeGraphJson?.[0]?.code_graph_json;

  /*
   * -------------------------------------------------------
   * PROJECT FILES
   * -------------------------------------------------------
   */

  const sourceFiles = await collectSourceFiles(projectRoot);

  /*
   * =======================================================
   * TIER 0
   * =======================================================
   *
   * Selected editor element exists.
   *
   * Do NOT:
   * - load code-index
   * - resolve candidate files
   * - run file-selection LLM
   * - read complete home.jsx
   *
   * Extract only the relevant code around the element.
   */
  let elementContexts = [];
  if (
    customizationTier === "TIER_0" &&
    Array.isArray(elements) &&
    elements.length > 0
  ) {

    /*
     * -------------------------------------------------------
     * EXTRACT SELECTED ELEMENT CONTEXT
     * -------------------------------------------------------
     */

    elementContexts =
      await Promise.all(
        elements.map(
          async (element) => {

            const extracted =
              await extractElementContext({
                projectRoot,
                element,
                contextLines: 3
              });

            if (!extracted) {
              return null;
            }

            /*
             * IMPORTANT:
             * Preserve editor metadata from the original
             * selected element.
             *
             * extractElementContext() mainly gives us the
             * source-code context. It does not necessarily
             * preserve the editor's array/item metadata.
             */

            const extractedElement =
              await extractSelectedElementCode({
                projectRoot,
                filePath: element.filePath,
                lineNumber: element.lineNumber ?? element.selectedLine ?? null,
                column: element.column,
                id: element.id,
              });

            if (!extractedElement) {
              return null;
            }


            return {
              ...extracted,
              elementCode: extractedElement.code,
              elementStart: extractedElement.start,
              elementEnd: extractedElement.end,
              id:
                element.id ?? null,
              dynamic:
                element.dynamic ?? null,
              arrayVar:
                element.arrayVar ?? null,
              arrayItemParam:
                element.arrayItemParam ?? null,
              arrayItemIndex:
                element.arrayItemIndex ?? null,
              arrayItemKey:
                element.arrayItemKey ?? null,
              arrayPathIndices:
                element.arrayPathIndices ?? null,
              sourceType:
                element.sourceType ?? null,
              sourceFileAbs:
                element.sourceFileAbs ?? null,
              arrayLine:
                element.arrayLine ?? null,
              instruction:
                element.instruction ?? null,
              fileName:
                element.fileName ??
                extracted.fileName ??
                null,

              editorFilePath:
                element.filePath ?? null
            };
          }
        )
      );

    elementContexts = elementContexts.filter(Boolean);
    /*
     * -------------------------------------------------------
     * RESOLVE DEPENDENCIES
     * -------------------------------------------------------
     */

    const dependencyResults = await Promise.all(
      elements.map(async (element) => {
        /*
         * ARRAY-BACKED ELEMENT
         *
         * dynamic string par depend nahi karna.
         * Array metadata available hai to array flow use hoga.
         */
        const isArrayBacked =
          !!element.arrayVar &&
          (
            element.arrayItemKey != null ||
            element.arrayItemIndex != null ||
            element.arrayPathIndices != null
          );

        if (isArrayBacked) {
          const dependencies =
            resolveElementDependencies({
              elementContext: element,
              codeGraph,
              sourceFiles,
            });

          if (!dependencies) {
            return null;
          }

          const dataSource = dependencies.dataSource;

          let sourceFile = dataSource?.filePath || null;
          let arrayName = dataSource?.array || null;

          if (!arrayName && element.arrayRoot) {
            arrayName = element.arrayRoot;
          }

          if (!arrayName && element.arrayVar) {
            arrayName = element.arrayVar;
          }

          if (!sourceFile && element.sourceFileAbs) sourceFile = element.sourceFileAbs;
          if (!arrayName && element.arrayVar) arrayName = element.arrayVar;

          if (!sourceFile || !arrayName) {
            console.warn("[TIER_0] Could not resolve array source", {
              arrayVar: element.arrayVar,
              sourceFileAbs: element.sourceFileAbs,
              dataSource
            });
            return dependencies;
          }

          const arrayItem = await extractArrayItem({
            sourceFile,
            array: arrayName,
            itemKey: dependencies.selectedItem?.key ?? element.arrayItemKey ?? null,
            itemIndex: dependencies.selectedItem?.index ?? (element.arrayItemIndex != null ? Number(element.arrayItemIndex) : null),
            projectRoot,
            nestedProperty:
              dependencies.selectedItem?.nestedProperty ??
              element.nestedProperty ??
              null,
            nestedItemKey:
              element.nestedItemKey ?? null,
            nestedItemIndex:
              element.nestedItemIndex != null
                ? Number(element.nestedItemIndex)
                : null,
            pathIndices:
              element.arrayPathIndices ?? null,
          });

          return {
            ...dependencies,
            arrayItem,
            dataSource: {
              ...dependencies.dataSource,
              filePath: sourceFile,
              array: arrayName
            }
          };


        }

        /*
         * STATIC / DIRECT ELEMENT
         *
         * Is case mein dependency resolver
         * chalane ki zarurat nahi hai.
         */
        const extractedElement =
          await extractSelectedElementCode({
            projectRoot,
            filePath: element.filePath,
            lineNumber: element.lineNumber ?? element.selectedLine ?? null,
            column: element.column,
            id: element.id,
          });

        return {
          type: "static-element",

          target: {
            filePath: element.filePath,
            component: element.component,
            property: null,
            propertyName: null,
          },

          elementCode:
            extractedElement?.code ?? null,

          elementStart:
            extractedElement?.start ?? null,

          elementEnd:
            extractedElement?.end ?? null,

          instruction:
            element.instruction,

          dependencies: null,
        };
      })
    );

    /*
     * -------------------------------------------------------
     * COLLECT DEPENDENCY FILES
     * -------------------------------------------------------
     *
     * Resolver returns:
     *
     * dependencies: {
     *   mapFlow,
     *   dataSource
     * }
     *
     * So don't flatMap dependencies directly.
     */

    const dependencyPaths =
      [
        ...new Set(
          dependencyResults.flatMap(
            (result) => {

              const paths = [];

              if (
                result?.component?.filePath
              ) {
                paths.push(
                  result.component.filePath
                );
              }

              if (
                result?.dataSource?.filePath
              ) {
                paths.push(
                  result.dataSource.filePath
                );
              }

              if (
                result?.dependencies?.dataSource
                  ?.filePath
              ) {
                paths.push(
                  result.dependencies.dataSource.filePath
                );
              }

              if (
                result?.dependencies?.mapFlow
                  ?.filePath
              ) {
                paths.push(
                  result.dependencies.mapFlow.filePath
                );
              }

              return paths;
            }
          )
        )
      ];

    console.dir(
      dependencyResults,
      {
        depth: null
      }
    );
    // console.log("dependencyPaths", dependencyPaths);


    /*
     * -------------------------------------------------------
     * READ ONLY DEPENDENCY FILES
     * -------------------------------------------------------
     */

    const dependencyFiles =
      await readCompleteFiles({
        projectRoot,

        selectedPaths:
          dependencyPaths,

        allowedPaths:
          sourceFiles
      });


    return {

      projectRoot,

      fileTree:
        sourceFiles,

      relevantFiles: [
        ...elementContexts.map(
          (context) => ({
            filePath:
              context.filePath,

            code:
              context.code
          })
        ),

        ...dependencyFiles
      ],

      elementContexts,

      dependencyResults,

      assets,

      analyzerOutput,

      customizationTier

    };

  }




  return false;

  /*
   * =======================================================
   * TIER 1+
   * =======================================================
   *
   * No direct element-context optimization.
   *
   * Use Tree-sitter/code-index to find
   * candidate files locally.
   */

  const codeIndexPath =
    path.join(
      projectRoot,
      "code-index.json"
    );


  let codeIndex = [];


  try {

    const raw =
      await fs.readFile(
        codeIndexPath,
        "utf8"
      );

    codeIndex =
      JSON.parse(raw);

  } catch (error) {

    console.warn(
      "[Code Index] Could not load:",
      error.message
    );

  }


  /*
   * -------------------------------------------------------
   * LOCAL CANDIDATE RESOLUTION
   * -------------------------------------------------------
   */

  const candidateFiles =
    resolveCandidateFiles({

      prompt,

      elements,

      codeIndex,

      sourceFiles,

      maxCandidates:
        MAX_RELEVANT_FILES

    });


  console.log(
    "[Code Index] Candidate files:",
    candidateFiles
  );




  /*
   * -------------------------------------------------------
   * LLM FILE SELECTION
   * -------------------------------------------------------
   */

  const selectedPaths =
    await selectRelevantFiles({

      prompt,

      assets,

      analyzerOutput,

      sourceFiles:
        candidateFiles.length
          ? candidateFiles
          : sourceFiles

    });


  /*
   * -------------------------------------------------------
   * FINAL FILE SET
   * -------------------------------------------------------
   */

  const relevantPaths = [

    ...new Set([

      ...selectedPaths,

      ...ALWAYS_INCLUDE_FILES.filter(
        (file) =>
          sourceFiles.includes(file)
      )

    ])

  ].slice(

    0,

    MAX_RELEVANT_FILES +
    ALWAYS_INCLUDE_FILES.length

  );


  /*
   * -------------------------------------------------------
   * READ ACTUAL SOURCE
   * -------------------------------------------------------
   */

  const relevantFiles =
    await readCompleteFiles({

      projectRoot,

      selectedPaths:
        relevantPaths,

      allowedPaths:
        sourceFiles

    });


  return {

    projectRoot,

    fileTree:
      sourceFiles,

    relevantFiles,

    assets,

    analyzerOutput,

    customizationTier,

    candidateFiles

  };
}

async function selectRelevantFiles({
  prompt,
  assets,
  analyzerOutput,
  sourceFiles,
}) {

  if (!sourceFiles.length) {
    return [];
  }

  const response =
    await generate({
      model: FILE_SELECTION_MODEL_ID,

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

      maxOutputTokens: 2000,
    });


  /*
   * DEBUG 1:
   * What did the Selection LLM actually return?
   */

  /*
   * DEBUG 2:
   * What does our parser extract from it?
   */
  const parsedFiles =
    parseSelectedFiles(response);


  /*
   * DEBUG 3:
   * What happens after normalization?
   */
  const normalizedFiles =
    parsedFiles.map(
      normalizeProjectFilePath
    );


  /*
   * DEBUG 4:
   * Check whether those paths actually exist
   * in the collected source file list.
   */
  const allowed =
    new Set(sourceFiles);



  for (const filePath of normalizedFiles) {

    console.log(
      filePath,
      "=>",
      allowed.has(filePath)
    );
  }


  /*
   * FINAL SELECTION
   */
  const selectedFiles =
    normalizedFiles
      .filter((filePath) =>
        allowed.has(filePath)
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



// NEW Pipeline:

import { buildTier0ProjectContext } from "./tier0ProjectContext.js";
import { buildTier1ProjectContext } from "./tier1ProjectContext.js";
import { buildFullProjectContext } from "./fullProjectContext.js";


export async function buildProjectContext({
  projectId,
  projectPath,
  prompt = "",
  assets = [],
  analyzerOutput = null,
  customizationTier = null,
  elements = []
}) {

  if (!projectPath) {
    throw new Error("projectPath is required");
  }

  if (customizationTier === "TIER_0") {
    return buildTier0ProjectContext({
      projectId,
      projectPath,
      prompt,
      assets,
      analyzerOutput,
      elements
    });
  }

  if (customizationTier === "TIER_1") {
    return buildTier1ProjectContext({
      projectId,
      projectPath,
      prompt,
      assets,
      analyzerOutput,
      elements
    });
  }

  return buildFullProjectContext({
    projectId,
    projectPath,
    prompt,
    assets,
    analyzerOutput,
    customizationTier,
    elements
  });
}
