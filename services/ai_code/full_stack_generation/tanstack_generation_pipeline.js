import path from "node:path";

import * as stages from "./stages/index.js";

import { fullStackPlannerRequirements } from "../../ai_code/core/modelGateway.js";

import { loadAiCodeConfig } from "../config.js";

import { insertData, updateSecureData } from "../../../models/common.js";

import { insertBuildErrorReport } from "../../../models/buildErrorReport.model.js";

import { updateProjectGenerationJobMeta } from "../../../models/projectGenerationJob.model.js";
import * as utility from "./utility/index.js";
import { getIO } from "../../../index.js";

import { enrichProjectImages } from "../../ai_code/image/imageEnrichmentService.js";

const PLANNER_MODEL_ID = "claude-sonnet-5-5";
const GENERATION_MODEL_ID = "claude-sonnet-5-5";

const PAGE_CREATED_EVENT_DELAY_MS = 2000;
const PAGES_GENERATION_COMPLETE_EVENT = "pages-generation-complete";

/**
 * Full-stack generation pipeline.
 *
 * Flow:
 * Analyzer
 * -> Design Theme
 * -> Section Composition
 * -> Backend Planner
 * -> Backend CodeGen
 * -> Frontend CodeGen
 *
 * Database logging, metadata updates, socket events, and error reporting
 * are preserved.
 *
 * Build, repair, audit, npm install, editor injection, image enrichment,
 * Vite configuration patching, and deployment are excluded.
 */
export async function generateFullStackApp(userPrompt, jobId, templateInfo) {
  const templatePublicId = templateInfo.publicTemplateId;

  try {
    const io = getIO();
    const config = loadAiCodeConfig();

    const inquiryPublicId = templateInfo.inquiryPublicId;
    const userId = templateInfo.userId;
    const variationNo = templateInfo.variation;
    const previewId = templateInfo.previewId;

    const starterDir = path.resolve(
      process.cwd(),
      "tmp",
      "tanstack-domain-starter",
    );

    const projectRoot = path.resolve(
      process.cwd(),
      "tmp",
      "fullstack-generated-projects",
      templatePublicId,
    );

    const generationConfig = {
      ...config,
      modelId: GENERATION_MODEL_ID,
    };

    console.log("[Pipeline] Starting full-stack generation.");

    // 1. Analyzer
    const analysis = await fullStackPlannerRequirements({
      userPrompt,
      config: {
        modelId: "claude-sonnet-5-5",
        provider: "anthropic",
      },
    });

    // const analysis = await utility.loadFixture("analyzer");
    // console.log(
    //   "Analyser Output ---->>>>>>>>",
    //   JSON.stringify(analysis, null, 2),
    // );

    // return false;

    if (!analysis || typeof analysis !== "object") {
      throw new Error("Analyzer returned an invalid result.");
    }

    console.log("[Pipeline] Analyzer completed.");

    // 2. Design Theme
    const designTheme = await stages.designThemeStage({
      analysis,
      config: {
        modelId: "gpt-6-luna",
        provider: "openai",
      },
    });

    // const designTheme = await utility.loadFixture("designTheme");

    if (!designTheme || typeof designTheme !== "object") {
      throw new Error("Design Theme stage returned an invalid result.");
    }

    // console.log("designTheme---->", JSON.stringify(designTheme, null, 2));

    console.log("[Pipeline] Design Theme completed.");

    // 3. Section Composition

    const { composition, projectSpec } = await stages.sectionCompositionStage({
      analysis,
      designTheme,
      config: {
        modelId: "gpt-6.1-terra",
        provider: "openai",
      },
    });

    // console.log("projectSpec RES------>>", JSON.stringify(projectSpec, null, 2));

    // return false

    // const projectSpec = await utility.loadFixture("projectSpec");

    if (!projectSpec || typeof projectSpec !== "object") {
      throw new Error(
        "Section Composition did not return a valid projectSpec.",
      );
    }

    console.log("[Pipeline] Section Composition completed.");

    // Starter Project Created
    await utility.initializeTanstackProject({
      starterDir,
      projectRoot,
      projectId: templatePublicId,
    });

    console.log(
      `[Pipeline] Tanstack starter project created with ID :${templatePublicId}`,
    );

    // 4. Backend Planner
    const backendPlanner = await stages.backendPlannerStage({
      analysis,
      config: {
        modelId: "gpt-6.1-terra",
        provider: "openai",
      },
    });

    // const backendPlanner = await utility.loadFixture("backendPlanner");

    if (!backendPlanner || typeof backendPlanner !== "object") {
      throw new Error("Backend Planner returned an invalid result.");
    }

    // console.log("Bakcned planner---->", JSON.stringify(backendPlanner, null ,2))

    console.log("[Pipeline] Backend Planner completed.");

    // Preserve existing database insert.
    await insertData("ai_generation_logs", {
      inquiry_id: inquiryPublicId,
      template_public_id: templatePublicId,
      planner_json: JSON.stringify(analysis),
      design_json: JSON.stringify(designTheme),
      composition_planner: JSON.stringify(projectSpec),
      backend_planner: JSON.stringify(backendPlanner),
    });

    // 4.5 Update Project Dependencies
    const dependencyResult = await utility.updateProjectDependencies(
      projectRoot,
      backendPlanner.external_integrations,
    );

    console.log("Packages added:", dependencyResult.added);
    console.log("Packages already present:", dependencyResult.existing);

    const result = await utility.updateViteNativePackages(
      projectRoot,
      backendPlanner.external_integrations,
    );

    console.log("Vite native packages:", result);

    // 5. Backend CodeGen
    // This stage creates the project from the TanStack starter.
    const backendResult = await stages.backendCodegenStage({
      contract: backendPlanner,
      generatedAppDir: projectRoot,
      config: {
        modelId: "claude-sonnet-5-5",
        provider: "anthropic",
      },
    });

    await enrichProjectImages(projectRoot);

    console.log("[Pipeline] Backend CodeGen completed.");

    // 5.1 Allocate Project Port
    const assignedPort = await utility.getOrAssignProjectPort(previewId);

    console.log("[Pipeline] Assigned Port:", assignedPort);

    // 5.2 Setup Project Environment
    const environmentResult = await utility.setupProjectEnvironment({
      projectRoot,
      projectTitle: analysis.project_title,
      previewId,
      port: assignedPort,
      appUrl: `https://dev-api.creativethoughts.ai/projects/${previewId}`,
    });

    if (!environmentResult.success) {
      throw new Error("Project environment setup failed.");
    }

    console.log("[Pipeline] Project environment configured.");

    // 5.2 Backend Install & Validation
    const backendValidation = await validateWithRepair(
      projectRoot,
      {
        stage: "backend",
        contract: backendPlanner,
      },
      generationConfig,
    );

    console.log("[Pipeline] Backend validation completed successfully.");

    // Frontend CodeGen
    const frontendResult = await stages.frontendCodegenStage({
      projectRoot,
      projectSpec,
      designTheme,
      backendPlanner,
      config: generationConfig
    });

    console.log("[Pipeline] Frontend CodeGen completed.");

    // Frontend Validation + Repair
    const frontendValidation = await validateFrontendWithRepair(
      projectRoot,
      {
        analysis,
        backendPlanner,
      },
      generationConfig
    );

    console.log("[Pipeline] Frontend validation completed.");

    // 7. Notify the client about generated pages.
    const generatedPages = Array.isArray(analysis.pages)
      ? analysis.pages
          .map((page) => page.page_name || page.pageName || page.name)
          .filter(Boolean)
      : [];

    for (const page of generatedPages) {
      io.to(inquiryPublicId).emit("page-created", {
        page,
      });

      await new Promise((resolve) =>
        setTimeout(resolve, PAGE_CREATED_EVENT_DELAY_MS),
      );
    }

    io.to(inquiryPublicId).emit(PAGES_GENERATION_COMPLETE_EVENT, {
      totalPages: generatedPages.length,
      completed: true,
    });

    // 8. Preserve project-name database update.
    await updateSecureData(
      "tbl_clientlnqueries",
      {
        clientProjectName: analysis.project_title || "Creative AI",
      },
      "where public_id = ?",
      [inquiryPublicId],
    );

    // 9. Preserve generation-job metadata update.
    await updateProjectGenerationJobMeta(jobId, userId, {
      pages: generatedPages,
    });

    console.log("[Pipeline] Full-stack generation completed.");

    // 6.1 Image Enrichment
    await enrichProjectImages(projectRoot);

    const deployment = await utility.deployTanstackProject({
      projectRoot,
      projectId: previewId,
      port: assignedPort,
    });

    console.log("[Pipeline] Image enrichment completed.");

    return {
      success: true,
      projectPath: projectRoot,
      templateId: templatePublicId,
      variation: variationNo,
      generatedPages
    };
  } catch (error) {
    console.error("[Pipeline] Full-stack generation failed:", error);

    // Preserve existing database error reporting.
    if (templatePublicId) {
      try {
        await insertBuildErrorReport(
          templatePublicId,
          error?.message || "Internal Server Error",
        );
      } catch (reportError) {
        console.error("[Pipeline] Failed to save error report:", reportError);
      }
    }

    throw error;
  }
}

async function validateWithRepair(projectRoot, context, config) {
  let result = await utility.validateAndSetupBackend(projectRoot);
  console.log("Bakcend Validation ===>>", result);

  const previousAttempts = [];

  const contract = context.contract || {};

  for (let i = 0; !result.success && i < 3; i++) {

    // console.log("Result 1 fixation", result);
    const repairResult = await stages.backendRepairStage({
      contract,
      projectRoot,
      validationResult: result,
      previousAttempts,
      config,
    });

    previousAttempts.push({
      attempt: i + 1,
      errors: result.steps
        ?.filter((step) => !step.success)
        .map((step) => ({
          name: step.name,
          stdout: step.stdout,
          stderr: step.stderr,
        })),
      repairedFiles: repairResult?.filesWritten || [],
    });

    result = await utility.validateAndSetupBackend(projectRoot);
  }

  if (!result.success) {
    const error = new Error(
      "TanStack validation failed after 3 repair attempts.",
    );

    error.validation = result;
    error.repairAttempts = previousAttempts;

    throw error;
  }

  return {
    ...result,
    repairAttempts: previousAttempts,
  };
}

async function validateFrontendWithRepair(projectRoot, context, config) {
  let result = await utility.validateFrontend(projectRoot);

  const previousAttempts = [];

  for (let i = 0; !result.success && i < 3; i++) {
    const repairResult = await stages.frontendRepairStage({
      analysis: context.analysis,
      backendPlanner: context.backendPlanner,
      projectRoot,
      validationResult: result,
      previousAttempts,
      config,
    });

    previousAttempts.push({
      attempt: i + 1,
      errors: result.steps
        ?.filter((step) => !step.success)
        .map((step) => ({
          name: step.name,
          message: step.message,
          stdout: step.stdout,
          stderr: step.stderr,
        })),

      repairedFiles: repairResult?.filesWritten || [],
    });

    result = await utility.validateFrontend(projectRoot);
  }

  if (!result.success) {
    const error = new Error(
      "Frontend validation failed after 3 repair attempts.",
    );

    error.validation = result;
    error.repairAttempts = previousAttempts;

    throw error;
  }

  return {
    ...result,
    repairAttempts: previousAttempts,
  };
}
