import path from "path";
import fs from "fs-extra";
import dotenv from "dotenv";
import { runBuildValidation } from "./core/qualityGate.js";
import { runNpmInstall } from "./core/packageManager.js";
import { buildProjectCodeIndex } from "./core/code-index/indexProject.js";
import { plannerRequirements, generateCode, designThemeCall, sectionCompositionCall } from "./core/modelGateway.js";
import { createProjectStructure, StreamingFileWriter, } from "./core/artifactEmitter.js";
import { runStaticProjectAudit } from "./core/dependencyInspector.js";
import { runMissingFileRepairLoop } from "./core/artifactRecovery.js";
import { loadAiCodeConfig } from "./config.js";
import { instrumentReactProject } from "./utils/instrumentReactProject.js";
import { injectEditorLayer } from "./utils/injectEditorLayer.js";
import { enrichProjectImages } from "./image/imageEnrichmentService.js";
import { deployClaudeReactBuild } from "../claude-ai_project-generation/deployClaudeReactBuild.js";
import { getSecureSelectedColumn, updateSecureData, deleteSecureData, insertData } from "../../models/common.js";
import { insertBuildErrorReport } from "../../models/buildErrorReport.model.js";
import { updateProjectGenerationJobMeta } from "../../models/projectGenerationJob.model.js";
import { patchViteBase, patchReactRouterBasename, ensureScrollToTopComponent, buildProjectGraph } from "./utils/fileHelpers.js";
import { getIO } from "../../index.js";

import { ensureESLintConfig } from "./core/eslintValidator.js";

import {
  runBuildRepairLoop,
  runESLintRepairLoop,
} from "./core/projectRecovery.js";

const PLANNER_MODEL_ID = "gpt-5.4";
const GENERATION_MODEL_ID = "claude-sonnet-4-6";
// const GENERATION_MODEL_ID = "gpt-5.4";
const PAGE_CREATED_EVENT_DELAY_MS = 2000;
const PAGES_GENERATION_COMPLETE_EVENT = "pages-generation-complete";
/**
 * MAIN GENERATION FUNCTION
 */
export async function generateReactApp(userPrompt, jobId, templateInfo) {
  const templatePublicId = templateInfo.publicTemplateId;
  try {

    const io = getIO();
    const config = loadAiCodeConfig();
    const previewId = templateInfo.previewId;
    const inquiryPublicId = templateInfo.inquiryPublicId;
    const projectRoot = path.join("tmp/react-gen", templatePublicId);
    const variationNo = templateInfo?.variation;
    const userId = templateInfo?.userId;

    const analysisConfig = {
      ...config,
      modelId: PLANNER_MODEL_ID,
    };

    const generationConfig = {
      ...config,
      modelId: GENERATION_MODEL_ID
    };

    console.log("Starting AI React Generator");

    /**
     * 1. Analyze
     */
    const analysis = await plannerRequirements({
      userPrompt,
      config: analysisConfig
    });


    const designTheme = await designThemeCall(analysis, {
      modelId: "gpt-6-luna",
      provider: "openai",
    });

    await insertData("ai_generation_logs", {
      inquiry_id: inquiryPublicId,
      template_public_id: templatePublicId,
      planner_json: JSON.stringify(analysis),
      design_json: JSON.stringify(designTheme),
    });

    const applicationPlan = await sectionCompositionCall(analysis, designTheme, {
        modelId: "gpt-6.1-terra",
        provider: "openai"
      });

    const generatedPages = Array.isArray(analysis?.pages)
      ? analysis.pages
        .map((page) => page.page_name || page.pageName)
        .filter(Boolean)
      : [];

    for (const page of generatedPages) {
      io.to(inquiryPublicId).emit("page-created", {
        page,
      });

      await new Promise((r) =>
        setTimeout(r, PAGE_CREATED_EVENT_DELAY_MS)
      );
    }


    const updateProjectName = await updateSecureData(
      "tbl_clientlnqueries", { clientProjectName: analysis.project_title || `Creative AI` }, `where public_id = ?`, [inquiryPublicId],
    );

    await updateProjectGenerationJobMeta(jobId, userId, {
      pages: generatedPages,
    });

    await updateSecureData(
      "ai_generation_logs", { composition_planner: JSON.stringify(applicationPlan) }, `where template_public_id = ?`, [templatePublicId],
    );


    /**
     * 2. Create project
     */

    await fs.ensureDir(projectRoot);

    createProjectStructure(projectRoot);

    console.log(`Project: ${projectRoot}`);

    //  * 3. Writer setup
    const writer =
      new StreamingFileWriter(
        projectRoot
      );

    //  * 4. Generate
    await generateCode({
      applicationPlan,
      designTheme,
      config: generationConfig,
      onChunk: (chunk) => {
        writer.feed(chunk);
        return !writer.duplicateDetected;
      },
    });

    io.to(inquiryPublicId).emit(PAGES_GENERATION_COMPLETE_EVENT, {
      totalPages: generatedPages.length,
      completed: true,
    });


    const finishResult = writer.finish();

    let shouldRegenerate = false;

    console.log(
      "FINISH RESULT",
      finishResult
    );

    console.log(
      "GENERATED PAGES",
      writer.filesWritten
        .filter((f) =>
          f.path.includes("/pages/")
        )
        .map((f) => f.path)
    );

    const generatedPageFiles =
      writer.filesWritten.filter((file) =>
        file.path.includes("/pages/")
      );

    const generatedPageCount = generatedPageFiles.length;

    const expectedPageCount = generatedPages.length;

    const completionRatio = expectedPageCount > 0 ? generatedPageCount / expectedPageCount : 1;

    if (
      finishResult.truncated ||
      (
        expectedPageCount > 0 &&
        completionRatio < 0.5
      )
    ) {

      const pages =
        analysis?.pages || [];

      const generatedPageCount =
        pages.filter((page) => {

          const pageName =
            page.page_name ||
            page.pageName ||
            page.name;

          return writer.filesWritten.some(
            (file) =>
              file.path ===
              `src/pages/${pageName}.jsx`
          );

        }).length;

      const completionRatio =
        pages.length
          ? generatedPageCount /
          pages.length
          : 0;

      console.log({
        truncatedFile:
          finishResult.filePath,
        generatedPageCount,
        totalPages:
          pages.length,
        completionRatio
      });

      if (finishResult.filePath === "src/index.css") {
        console.log("Critical foundation file truncated. Triggering regeneration.");
        shouldRegenerate = true;
      } else {
        shouldRegenerate = completionRatio < 0.5;
      }

    }

    console.log("Initial generation complete");

    if (shouldRegenerate) {

      const retryResult =
        await regenerateProject({
          projectRoot,
          applicationPlan,
          designTheme,
          generationConfig
        });

      if (!retryResult.success) {

        return {
          success: false,
          stage: "regeneration_failed",
          projectPath: projectRoot,
          analysis,
          error: "Project regeneration failed after retries"
        };

      }

      writer.filesWritten =
        retryResult.writer.filesWritten;

      writer.writtenPaths =
        retryResult.writer.writtenPaths;
    }

    //  * 5. Missing file repair
    const missingFilesRepaired =
      await runMissingFileRepairLoop({
        projectRoot,
        writer,
        maxIterations: 3,
      });

    if (!missingFilesRepaired) {
      return {
        success: false,
        stage: "missing_file_repair",
        projectPath: projectRoot,
        analysis,
        error: "Missing imports remain after repair loop",
      };
    }

    // 6. Adding ScrollToTop Component
    await ensureScrollToTopComponent(projectRoot);

    //  * 6. Static audit
    const auditWarnings = runStaticProjectAudit(projectRoot);

    console.log(`Static audit warnings: ${auditWarnings}`);

    const blockingWarnings = auditWarnings.filter((warning) =>
      [
        "missing_import",
        "missing_app_file",
        "missing_main_file",
        "missing_dependency",
        "missing_tailwind_directives",
      ].includes(warning.type)
    );

    if (blockingWarnings.length) {
      return {
        success: false,
        stage: "static_project_audit",
        projectPath: projectRoot,
        analysis,
        error: blockingWarnings,
      };
    }

    //  * 7. Build code index and dependency graph
    const { index, graph } = await buildProjectGraph(projectRoot);

    /**
   * 8. Inject Creative AI editor layer
   */
    console.log("\nStarting Creative AI editor instrumentation...");

    const instrumentationResult = await instrumentReactProject(projectRoot);

    console.log("Editor instrumentation complete:",instrumentationResult);

    console.log("\nInjecting Creative AI editor runtime...");

    const editorLayerResult =
      await injectEditorLayer(projectRoot);

    console.log(
      "Editor runtime injection complete:",
      editorLayerResult
    );

    //  * 7. ESLint setup
    //  await ensureESLintConfig(projectRoot);

    //  * 9. npm install
    const installResult = runNpmInstall(projectRoot);

    if (!installResult.success) {
      console.error("\nnpm install failed");

      console.error(installResult.errors);

      return {
        success: false,
        stage: "npm_install",
        projectPath: projectRoot,
        analysis,
        error: installResult.errors,
      };
    }

    /**
     * 10. Build validation
     */
    const buildResult = runBuildValidation(projectRoot);

    if (!buildResult.success) {
      const repaired =
        await runBuildRepairLoop({
          projectRoot,
          writer,
          maxIterations:
            config.maxRepairRounds,
        });

      if (!repaired) {
        return {
          success: false,
          stage: "build_repair_failed",
          projectPath: projectRoot,
          analysis,
          error: buildResult.errors,
        };
      }

      const finalBuild =
        runBuildValidation(projectRoot);

      if (!finalBuild.success) {
        return {
          success: false,
          stage: "final_build_validation",
          projectPath: projectRoot,
          analysis,
          error: finalBuild.errors,
        };
      }

      console.log(
        "Pre Build repaired successfully"
      );
    } else {
      console.log(
        "Pre Build validation passed"
      );
    }

    console.log(
      "Starting image enrichment..."
    );

    await enrichProjectImages(
      projectRoot
    );

    console.log(
      "Image enrichment complete"
    );

    console.log("\nProject ready for deployment!");

    await patchViteBase(projectRoot, previewId);

    await patchReactRouterBasename(projectRoot, previewId);

    const finalBuild =
      runBuildValidation(
        projectRoot
      );

    if (!finalBuild.success) {

      return {
        success: false,
        stage: "final_image_build",
        projectPath: projectRoot,
        analysis,
        error: finalBuild.errors
      };

    }
    console.log("Deploying build...");

    await updateSecureData("ai_generation_logs",
      {
        code_index_json: JSON.stringify(index),
        code_graph_json: JSON.stringify(graph),
        code_index_version: "v1",
      }, `WHERE template_public_id = ?`, [templatePublicId]
    );

    const previewUrl = await deployClaudeReactBuild(projectRoot, previewId);

    console.log(
      "Deployment complete:",
      previewUrl
    );

    console.log(`\ncd ${projectRoot}`);

    console.log("npm run dev");

    return {
      success: true,
      preview: previewUrl,
      templateId: templatePublicId,
      variation: variationNo,
      generatedPages
    };
  } catch (error) {
    console.log(error);
    if (templatePublicId) {

      await insertBuildErrorReport(
        templatePublicId,
        error.message ||
        "Internal Server Error"
      );

    }


    console.error(error);
    throw error;
  }
}

/**
 * TEST RUN (CLI)
 */
if (process.argv[2]) {
  const userPrompt = process.argv.slice(2).join(" ");
  generateReactApp(userPrompt);
}



async function regenerateProject({
  projectRoot,
  applicationPlan,
  designTheme,
  generationConfig,
  maxAttempts = 2
}) {

  let attempt = 1;

  while (
    attempt <= maxAttempts
  ) {

    console.log(
      `Regeneration attempt ${attempt}`
    );

    await fs.remove(projectRoot);

    await fs.ensureDir(projectRoot);

    createProjectStructure(
      projectRoot
    );

    const writer =
      new StreamingFileWriter(
        projectRoot
      );

    await generateCode({
      applicationPlan,
      designTheme,
      config: generationConfig,
      onChunk: (chunk) => {

        writer.feed(chunk);

        return !writer.duplicateDetected;

      }
    });

    const finishResult =
      writer.finish();

    if (
      !finishResult.truncated
    ) {

      return {
        success: true,
        writer,
        finishResult
      };

    }

    attempt++;
  }

  return {
    success: false
  };
}