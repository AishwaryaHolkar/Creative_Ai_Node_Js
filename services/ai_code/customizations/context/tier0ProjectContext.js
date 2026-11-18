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
  "gpt-5.6-luna";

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


export async function buildTier0ProjectContext({
  projectId,
  projectPath,
  assets = [],
  analyzerOutput = null,
  elements = []
}) {

  if (!projectPath) {
    throw new Error("projectPath is required");
  }

  const projectRoot =
    path.resolve(projectPath);

  const codeGraphJson =
    await getProjectCodeGraph(projectId);

  const codeGraph =
    codeGraphJson?.[0]?.code_graph_json;

  const sourceFiles =
    await collectSourceFiles(projectRoot);

  let elementContexts = [];

  if (
    Array.isArray(elements) &&
    elements.length > 0
  ) {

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

            const extractedElement =
              await extractSelectedElementCode({
                projectRoot,
                filePath:
                  element.filePath,
                lineNumber:
                  element.lineNumber ??
                  element.selectedLine ??
                  null,
                column:
                  element.column,
                id:
                  element.id,
              });

            if (!extractedElement) {
              return null;
            }

            return {
              ...extracted,

              elementCode:
                extractedElement.code,

              selectedElementCode:
                extractedElement.selectedElementCode,

              elementStart:
                extractedElement.start,

              elementEnd:
                extractedElement.end,

              id:
                element.id ?? null,

              dynamic:
                element.dynamic ?? null,

              arrayVar:
                element.arrayVar ?? null,

              arrayRoot:
                element.arrayRoot ?? null,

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

    const dependencyResults =
      await Promise.all(
        elements.map(
          async (element) => {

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
                  elementContext:
                    element,

                  codeGraph,

                  sourceFiles,
                });

              if (!dependencies) {
                return null;
              }

              const dataSource =
                dependencies.dataSource;

              let sourceFile =
                dataSource?.filePath ||
                null;

              let arrayName =
                dataSource?.array ||
                null;

              if (
                !arrayName &&
                element.arrayRoot
              ) {
                arrayName =
                  element.arrayRoot;
              }

              if (
                !arrayName &&
                element.arrayVar
              ) {
                arrayName =
                  element.arrayVar;
              }

              if (
                !sourceFile &&
                element.sourceFileAbs
              ) {
                sourceFile =
                  element.sourceFileAbs;
              }

              if (
                !arrayName &&
                element.arrayVar
              ) {
                arrayName =
                  element.arrayVar;
              }

              if (
                !sourceFile ||
                !arrayName
              ) {

                console.warn(
                  "[TIER_0] Could not resolve array source",
                  {
                    arrayVar:
                      element.arrayVar,

                    sourceFileAbs:
                      element.sourceFileAbs,

                    dataSource
                  }
                );

                return dependencies;
              }

              const arrayItem =
                await extractArrayItem({
                  sourceFile,

                  array:
                    arrayName,

                  itemKey:
                    dependencies.selectedItem?.key ??
                    element.arrayItemKey ??
                    null,

                  itemIndex:
                    dependencies.selectedItem?.index ??
                    (
                      element.arrayItemIndex != null
                        ? Number(
                          element.arrayItemIndex
                        )
                        : null
                    ),

                  projectRoot,

                  nestedProperty:
                    dependencies.selectedItem
                      ?.nestedProperty ??
                    element.nestedProperty ??
                    null,

                  nestedItemKey:
                    element.nestedItemKey ??
                    null,

                  nestedItemIndex:
                    element.nestedItemIndex != null
                      ? Number(
                        element.nestedItemIndex
                      )
                      : null,

                  pathIndices:
                    element.arrayPathIndices ??
                    null,
                });

              return {
                ...dependencies,

                arrayItem,

                dataSource: {
                  ...dependencies.dataSource,

                  filePath:
                    sourceFile,

                  array:
                    arrayName
                }
              };
            }


            const extractedElement =
              await extractSelectedElementCode({
                projectRoot,

                filePath:
                  element.filePath,

                lineNumber:
                  element.lineNumber ??
                  element.selectedLine ??
                  null,

                column:
                  element.column,

                id:
                  element.id,
              });

            return {

              type:
                "static-element",

              target: {
                filePath:
                  element.filePath,

                component:
                  element.component,

                property:
                  null,

                propertyName:
                  null,
              },

              elementCode:
                extractedElement?.code ??
                null,

              elementStart:
                extractedElement?.start ??
                null,

              elementEnd:
                extractedElement?.end ??
                null,

              instruction:
                element.instruction,

              dependencies:
                null,
            };
          }
        )
      );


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

      customizationTier:
        "TIER_0"
    };
  }


  throw new Error(
    "TIER_0 elements are required"
  );
}