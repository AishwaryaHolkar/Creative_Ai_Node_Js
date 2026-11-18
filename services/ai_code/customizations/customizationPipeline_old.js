import { StreamingFileWriter }
  from "../core/artifactEmitter.js";

import { stream as streamOpenAI }
  from "../core/providers/openai.js";

import { buildProjectContext }
  from "./context/projectContext_old.js";

import { customizeProject }
  from "./customizeProject.js";

import { customizeStaticElement } from "./customizeStaticElement.js";

import { runBuildValidation } from "../core/qualityGate.js";

import { runBuildRepairLoop } from "../core/projectRecovery.js";

import { deployClaudeReactBuild } from "../../claude-ai_project-generation/deployClaudeReactBuild.js";

import { instrumentReactProject } from "../utils/instrumentReactProject.js";

import { customizeDynamicElement } from "./utils/customizeDynamicElement.js";
import { runLightweightFileCustomization } from "./runLightweightFileCustomization.js";
import {
  applyDataPatch
} from "./utils/applyDataPatch.js";
/**
 * V2 Customization Pipeline
 *
 * Controller
 *   -> buildProjectContext
 *   -> customizeProject
 *   -> StreamingFileWriter
 *   -> return result
 */
export async function customizationPipeline({
  projectId,
  projectPath,

  customizationRequest,
  analyzerOutput = null,
  previewId,
  userId = null,

  onProgress = async () => { }
}) {

  const startedAt =
    Date.now();


  if (!projectId) {
    throw new Error(
      "projectId is required"
    );
  }


  if (!projectPath) {
    throw new Error(
      "projectPath is required"
    );
  }


  if (
    !customizationRequest ||
    typeof customizationRequest !== "object"
  ) {

    throw new Error(
      "customizationRequest is required"
    );
  }


  const {
    requestId = null,
    resolvedInstruction = "",
    customizationTier = null,
    elements = [],
    attachments = []
  } = customizationRequest;


  if (
    !resolvedInstruction &&
    elements.length === 0 &&
    attachments.length === 0
  ) {

    throw new Error(
      "Customization request is empty"
    );
  }


  const writer =
    new StreamingFileWriter(
      projectPath
    );


  const context = {
    project: {
      projectId,
      projectPath,
      userId
    },
    request: {
      requestId,
      instruction: resolvedInstruction,
      customizationTier,
      elements,
      attachments
    },
    analyzer: analyzerOutput,
    projectContext: null,
    customizationResult: null,
    metadata: { startedAt: new Date().toISOString() }
  };


  try {

    context.projectContext =
      await buildProjectContext({
        projectId,
        projectPath,
        prompt: context.request.instruction,
        assets: context.request.attachments,
        analyzerOutput,
        customizationTier: context.request.customizationTier,
        elements: context.request.elements
      });


    // console.log("context.projectContext.elementContexts----->>>", context.projectContext.elementContexts);

    if (!context.projectContext) {

      throw new Error(
        "Unable to build project context"
      );
    }


    if (
      context.request.customizationTier === "TIER_0" &&
      Array.isArray(context.request.elements) &&
      context.request.elements.length > 0
    ) {

      try {

        const staticElements =
          context.projectContext.elementContexts.filter(
            (element) =>
              !element.arrayVar &&
              !element.arrayItemKey &&
              !element.arrayItemIndex
          );

        if (staticElements.length > 0) {

          console.log("STATIC FLOW STARTED", staticElements);

          const results = [];

          for (const element of staticElements) {

            const result = await customizeStaticElement({
              instruction:
                element.instruction ||
                context.request.instruction,

              element,

              elementCode:
                element.elementCode,

              attachments:
                context.request.attachments,

              model: "gpt-5.6-luna",
            });

            console.log(
              "[STATIC PATCH]",
              {
                filePath: element.filePath,
                start: element.elementStart,
                end: element.elementEnd,
                replacement: result.replacement
              }
            );

            const patchResult =
              writer.patchFile({
                relativePath:
                  element.filePath,

                start:
                  element.elementStart,

                end:
                  element.elementEnd,

                replacement:
                  result.replacement
              });

            results.push({
              ...result,
              patch: patchResult
            });
          }

          context.customizationResult = results;
        }


        const dynamicElements =
          context.projectContext.elementContexts.filter(
            (element) =>
              !!element.arrayVar &&
              (
                element.arrayItemKey != null ||
                element.arrayItemIndex != null
              )
          );

        if (dynamicElements.length > 0) {

          const dependencyResults =
            context.projectContext.dependencyResults || [];

          const results = [];

          for (const element of dynamicElements) {

            console.log(
              "===== DEPENDENCY MATCH DEBUG ====="
            );

            console.log("ELEMENT:", {
              id: element.id,
              arrayVar: element.arrayVar,
              arrayItemIndex: element.arrayItemIndex,
              arrayItemKey: element.arrayItemKey,
              arrayPathIndices: element.arrayPathIndices,
              nestedProperty: element.nestedProperty,
            });

            console.log(
              "DEPENDENCY RESULTS:",
              dependencyResults.map((result) => ({
                array: result?.scope?.array,
                itemKey: result?.scope?.itemKey,
                itemIndex: result?.scope?.itemIndex,
                arrayPathIndices:
                  result?.scope?.arrayPathIndices,
                nestedProperty:
                  result?.scope?.nestedProperty,
              }))
            );

            const dependencyResult =
              dependencyResults.find(
                (result) => {

                  const elementPath =
                    Array.isArray(element.arrayPathIndices)
                      ? element.arrayPathIndices.map(Number)
                      : element.arrayPathIndices != null
                        ? String(element.arrayPathIndices)
                          .split(",")
                          .map((value) => Number(value.trim()))
                        : [];

                  const resultPath =
                    Array.isArray(result?.arrayPathIndices)
                      ? result.arrayPathIndices.map(Number)
                      : result?.arrayPathIndices != null
                        ? String(result.arrayPathIndices)
                          .split(",")
                          .map((value) => Number(value.trim()))
                        : [];

                  if (
                    elementPath.length > 0 &&
                    resultPath.length > 0
                  ) {
                    return (
                      elementPath.length === resultPath.length &&
                      elementPath.every(
                        (value, index) =>
                          Number.isInteger(value) &&
                          value === resultPath[index]
                      )
                    );
                  }

                  const sameArray =
                    result?.array === element.arrayVar ||
                    result?.dataSource?.array === element.arrayVar ||
                    result?.array === element.arrayRoot;

                  if (!sameArray) {
                    return false;
                  }

                  return (
                    String(result?.itemKey ?? "") ===
                    String(element.arrayItemKey ?? "") ||
                    String(result?.itemIndex ?? "") ===
                    String(element.arrayItemIndex ?? "")
                  );
                }
              );

            if (!dependencyResult) {
              throw new Error(
                `Dynamic dependency result not found for ${element.id}`
              );
            }

            if (!dependencyResult) {
              throw new Error(
                `Dynamic dependency result not found for ${element.id}`
              );
            }

            console.log(
              "[DYNAMIC RESOLVED DEPENDENCY]",
              dependencyResult
            );

            const llmResult =
              await customizeDynamicElement({
                instruction:
                  element.instruction ||
                  context.request.instruction,

                element,

                elementCode:
                  element.elementCode,

                dependencyResult,

                attachments:
                  context.request.attachments,

                model:
                  "gpt-5.3-codex"
              });

            console.log(
              "[DYNAMIC LLM RESULT]",
              llmResult
            );

            let result;

            if (
              llmResult.operation ===
              "update-data"
            ) {

              result =
                applyDataPatch({
                  projectRoot:
                    projectPath,

                  result:
                    llmResult,

                  writer
                });

            } else if (
              llmResult.operation ===
              "replace-jsx"
            ) {

              result = {
                ...llmResult,

                patch:
                  writer.patchFile({
                    relativePath:
                      element.filePath,

                    start:
                      element.elementStart,

                    end:
                      element.elementEnd,

                    replacement:
                      llmResult.replacement
                  })
              };

            } else {

              throw new Error(
                `Unsupported LLM operation: ${llmResult.operation}`
              );
            }

            console.log(
              "[DYNAMIC PATCH RESULT]",
              result
            );

            results.push(result);
          }

          context.customizationResult =
            results;
        }

      } catch (tier0Error) {

        console.warn(
          "[TIER_0 FALLBACK]",
          tier0Error.message
        );

        const fallbackFiles =
          [
            ...new Set(
              context.request.elements
                .map(
                  (element) =>
                    element.filePath
                )
                .filter(Boolean)
            )
          ];

        const fallbackResults = [];

        for (const filePath of fallbackFiles) {

          const absolutePath =
            path.isAbsolute(filePath)
              ? filePath
              : path.join(
                projectPath,
                filePath
              );

          if (!fs.existsSync(absolutePath)) {
            throw new Error(
              `Fallback source file not found: ${filePath}`
            );
          }

          const sourceCode =
            fs.readFileSync(
              absolutePath,
              "utf8"
            );

          const result =
            await runLightweightFileCustomization({
              filePath,
              sourceCode,

              instruction:
                context.request.instruction,

              elements:
                context.request.elements.filter(
                  (element) =>
                    element.filePath ===
                    filePath
                ),

              attachments:
                context.request.attachments,

              model:
                "gpt-5.1"
            });

          const patchResult =
            writer.patchFile({
              relativePath:
                filePath,

              start: 0,

              end:
                sourceCode.length,

              replacement:
                result.replacement
            });

          fallbackResults.push({
            ...result,
            patch:
              patchResult
          });
        }

        context.customizationResult =
          fallbackResults;
      }
    }


    if (context.request.customizationTier == "TIER_2" || context.request.customizationTier == "TIER_3") {
      context.customizationResult =
        await customizeProject({

          projectId,
          projectPath,
          userRequest: context.request.instruction,
          customizationTier: context.request.customizationTier,
          elements: context.request.elements,
          attachments:
            context.request.attachments,
          analyzerContext:
            analyzerOutput,
          projectContext:
            context.projectContext,

          writer,

          streamLLM:
            streamOpenAI
        });


      if (
        !context.customizationResult
      ) {

        throw new Error(
          "Customization AI returned no result"
        );
      }
    }

    await instrumentReactProject(projectPath);

    const buildResult = runBuildValidation(projectPath);

    if (!buildResult.success) {

      const repaired =
        await runBuildRepairLoop({
          projectRoot: projectPath,
          writer,
          maxIterations: 3
        });

      if (!repaired) {
        throw new Error(
          "Customization build validation failed"
        );
      }

      const finalBuild =
        runBuildValidation(projectPath);

      if (!finalBuild.success) {
        throw new Error(
          "Customization build failed after repair"
        );
      }
    }

    const previewUrl = await deployClaudeReactBuild(projectPath, previewId);


    context.metadata.completedAt =
      new Date().toISOString();


    context.metadata.durationMs =
      Date.now() - startedAt;


    return {
      success: true,
      projectId,
      previewId,
      previewUrl,
      requestId,
      customization: context.customizationResult,
      assets: context.request.attachments,
      metadata: context.metadata
    };

  } catch (error) {

    context.metadata.completedAt =
      new Date().toISOString();

    context.metadata.durationMs =
      Date.now() - startedAt;

    throw error;
  }
}