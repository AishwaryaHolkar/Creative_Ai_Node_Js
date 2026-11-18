import {
  createProjectGenerationJob,
  findActiveProjectGenerationJob,
  getProjectGenerationJobByJobId,
  updateProjectGenerationJob,
} from "../../models/projectGenerationJob.model.js";

import { instrumentReactProject } from "../ai_code/utils/instrumentReactProject.js";
import { injectEditorLayer } from "../ai_code/utils/injectEditorLayer.js";

import dotenv from "dotenv";
import { runBuildValidation } from "../ai_code/core/qualityGate.js";
import { runNpmInstall } from "../ai_code/core/packageManager.js";

import path from "path";
import fs from "fs-extra";

import { createTemplate } from "../../services/build/saveTemplatePreviewsDB.js";
import { updateSecureData, getSecureData, insertData } from "../../models/common.js";

import { deployClaudeReactBuild } from "../claude-ai_project-generation/deployClaudeReactBuild.js";

import {
  ensureCreditWalletForUser,
  getCreditBalanceByUserId,
  getCreditActionCost,
  debitUserCredits,
} from "../../services/credit_wallet_service.js";

import {
  runBuildRepairLoop,
  runESLintRepairLoop,
} from "../ai_code/core/projectRecovery.js";

import { logBuildErrorFromErrorObject, buildPreviewUrl } from "../../controllers/ai_project_controller.js";

import { patchViteBase, patchReactRouterBasename, buildProjectGraph } from "../ai_code/utils/fileHelpers.js";
import { notifyBuildSuccess } from "../../utils/emailService.js";


function buildRepairableErrorPayload(error) {
  return {
    success: false,
    status: error?.statusCode || 422,
    message: error?.message || "Build failed please try again later",
    data: {
      canRepairBuild: true,
      buildStage: error?.buildStage || "unknown",
      errorsMessage:
        error?.errorsMessage ??
        error?.message ??
        "Build failed please try again later",
      templatePublicId: error?.templatePublicId || null,
      templateId: error?.templateId || null,
      previewId: error?.previewId || null,
    },
  };
}

function buildStandardErrorPayload(error) {
  return {
    success: false,
    status: error?.statusCode || 500,
    message: error?.message || "Internal Server Error",
  };
}


export function extractAnalysisAndPages(item) {
  if (!item || !item.generation_response) {
    return {
      analysis: null,
      pages: []
    };
  }

  try {
    const response = JSON.parse(item.generation_response);

    return {
      analysis: response.analysis || null,
      pages: (response.analysis?.pages || []).map(function (page) {
        return page.page_name;
      })
    };
  } catch (err) {
    console.error("Invalid generation_response JSON:", err);

    return {
      analysis: null,
      pages: []
    };
  }
}


export async function runTemplateBuildJob({
  jobId,
  payload,
  userId,
  requiredCredits,
  isFirstProject,
  currentCredits,
  currentPlanCredits,
  currentTopupCredits,
  currentJob,
}) {
  try {
    console.log(
      "generateProject: running TEMPLATE_BUILD in background", { jobId }
    );

    const jobMeta =
      typeof currentJob?.meta_json === "string"
        ? JSON.parse(currentJob.meta_json)
        : (currentJob?.meta_json || {});

    const matchedProjectId =
      jobMeta?.matched_project_id;

    if (!matchedProjectId) {
      throw new Error(
        "Matched prebuilt project id not found"
      );
    }

    // ----------------------------------------------------------
    // 1. Create new template record
    // ----------------------------------------------------------

    const createdTemplate = await createTemplate(
      userId,
      payload?.inquiryPublicId
    );

    await updateProjectGenerationJob(jobId, {
      template_public_id: createdTemplate?.publicTemplateId || null,
      progress_message: "Template created, preparing project",
    });
    
    const getApplicationPlan = await getSecureData(
      "project_templates",
      `where public_id = ?`,
      [matchedProjectId]
    );

    const analysisJson =
      typeof getApplicationPlan[0]?.analysis_json === "string"
        ? JSON.parse(getApplicationPlan[0].analysis_json)
        : getApplicationPlan[0]?.analysis_json || {};

    const newAnalysis = {
      inquiry_id: payload?.inquiryPublicId,
      template_public_id:
        createdTemplate?.publicTemplateId || null,
      planner_json: JSON.stringify(analysisJson),
    };

    await insertData("ai_generation_logs",newAnalysis,"");
    

    const templatePublicId = createdTemplate?.publicTemplateId;

    const previewId = createdTemplate?.previewId;

    const templateId = createdTemplate?.templateId;

    // ----------------------------------------------------------
    // 2. Source / target project paths
    // ----------------------------------------------------------

    const sourceProjectPath = path.join(
      "tmp",
      "prebuilt-projects",
      String(matchedProjectId)
    );

    const projectRoot = path.join(
      "tmp",
      "react-gen",
      String(templatePublicId)
    );


    // ----------------------------------------------------------
    // 3. Copy prebuilt project
    // ----------------------------------------------------------

    await fs.ensureDir(
      path.dirname(projectRoot)
    );

    await fs.copy(
      sourceProjectPath,
      projectRoot,
      {
        overwrite: true
      }
    );

      //  * 7. Build code index and dependency graph
       console.log(
      "\nStarting Creative AI code graph build..."
    );
     const { index, graph } = await buildProjectGraph(projectRoot);

    // ----------------------------------------------------------
    // Creative AI editor instrumentation
    // ----------------------------------------------------------

    console.log(
      "\nStarting Creative AI editor instrumentation..."
    );

    const instrumentationResult = await instrumentReactProject(projectRoot);

    console.log(
      "\nInjecting Creative AI editor runtime..."
    );

    const editorLayerResult =
      await injectEditorLayer(projectRoot);

    // ----------------------------------------------------------
    // 4. npm install
    // ----------------------------------------------------------

    await updateProjectGenerationJob(jobId, {
      stage: "BUILDING",
      progress_message:
        "Installing project dependencies",
    });

    const installResult =
      runNpmInstall(projectRoot);

    if (!installResult.success) {
      throw Object.assign(
        new Error("npm install failed"),
        {
          stage: "npm_install",
          details: installResult.errors
        }
      );
    }


    // ----------------------------------------------------------
    // 5. npm run build
    // ----------------------------------------------------------

    await updateProjectGenerationJob(jobId, {
      stage: "BUILDING",
      progress_message:
        "Building project",
    });

    let buildResult =
      runBuildValidation(projectRoot);

    if (!buildResult.success) {

      console.log(
        "Template project build failed, running repair loop"
      );

      const repaired =
        await runBuildRepairLoop({
          projectRoot,
          writer: null,
          maxIterations: 3,
        });

      if (!repaired) {
        throw Object.assign(
          new Error(
            "Template project build repair failed"
          ),
          {
            stage: "build_repair_failed",
            details: buildResult.errors
          }
        );
      }

      buildResult =
        runBuildValidation(projectRoot);

      if (!buildResult.success) {
        throw Object.assign(
          new Error(
            "Template project final build validation failed"
          ),
          {
            stage: "final_build_validation",
            details: buildResult.errors
          }
        );
      }
    }


    // ----------------------------------------------------------
    // 7. Base name / Vite base
    // ----------------------------------------------------------

    await patchViteBase(
      projectRoot,
      previewId
    );


    // ----------------------------------------------------------
    // 8. React Router basename
    // ----------------------------------------------------------

    await patchReactRouterBasename(
      projectRoot,
      previewId,
      false
    );


    // ----------------------------------------------------------
    // 9. Final npm build after base/router patch
    // ----------------------------------------------------------

    await updateProjectGenerationJob(jobId, {
      stage: "BUILDING",
      progress_message:
        "Running final project build",
    });

    const finalBuild =
      runBuildValidation(projectRoot);

    if (!finalBuild.success) {
      throw Object.assign(
        new Error(
          "Final project build failed"
        ),
        {
          stage: "final_build_validation",
          details: finalBuild.errors
        }
      );
    }


    // ----------------------------------------------------------
    // 10. Deploy
    // ----------------------------------------------------------

    await updateProjectGenerationJob(jobId, {
      stage: "DEPLOYING",
      progress_message:
        "Deploying project",
    });

    await updateSecureData("ai_generation_logs",
      {
        code_index_json: JSON.stringify(index),
        code_graph_json: JSON.stringify(graph),
        code_index_version: "v1",
      }, `WHERE template_public_id = ?`, [templatePublicId]
    );

    const preview = await deployClaudeReactBuild(projectRoot, previewId);

    const previewUrl = buildPreviewUrl(preview);

    console.log("Template deployment complete:", previewUrl );


    // ----------------------------------------------------------
    // 11. Update project DB
    // ----------------------------------------------------------

    await updateSecureData(
      "tbl_clientlnqueries",
      {
        build_status: 1
      },
      `where public_id = ? and userId = ?`,
      [
        payload?.inquiryPublicId,
        userId
      ]
    );

    await updateSecureData(
      "user_templates_no",
      {
        build_status: 1,
        react_build_url: previewUrl,
        preview_id: previewId
      },
      `where id = ?`,
      [
        templateId
      ]
    );


    // ----------------------------------------------------------
    // 12. Debit credits
    // ----------------------------------------------------------

    const debitReferenceId =
      templatePublicId ||
      payload?.inquiryPublicId ||
      `${userId}_${Date.now()}`;

    const debitResult =
      await debitUserCredits({
        userId,
        credits: requiredCredits,
        sourceKey: "NEW_PROJECT_GENERATION",
        referenceType: "PROJECT_INQUIRY",
        referenceId:
          String(debitReferenceId),

        metaJson: {
          is_first_project_pricing:
            isFirstProject ? 1 : 0,

          charged_credits:
            requiredCredits,

          flow:
            "TEMPLATE_BUILD",

          job_id:
            jobId,

          matched_project_id:
            matchedProjectId
        }
      });


    if (
      !debitResult.debited &&
      debitResult.reason ===
      "INSUFFICIENT_CREDITS"
    ) {
      const error =
        new Error(
          `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`
        );

      error.statusCode = 403;
      error.templatePublicId =
        templatePublicId;

      throw error;
    }


    // ----------------------------------------------------------
    // 13. SAME RESPONSE STRUCTURE
    // ----------------------------------------------------------

    const aiPayload = {
      success: true,
      message:
        "Project generated successfully",

      preview:
        previewUrl,

      templateId:
        templatePublicId,

      variation:
        createdTemplate?.variation_no || 1,

      creditsDebited:
        debitResult.debited
          ? requiredCredits
          : 0,

      creditsBalance:
        Number(
          debitResult.balanceCredits ||
          currentCredits
        ),

      planCreditsBalance:
        Number(
          debitResult.planCreditsBalance ||
          currentPlanCredits
        ),

      topupCreditsBalance:
        Number(
          debitResult.topupCreditsBalance ||
          currentTopupCredits
        )
    };


    const successResponse = {
      success: true,
      status: 200,
      message:
        "Project generated successfully",

      data:
        aiPayload
    };


    // ----------------------------------------------------------
    // 14. COMPLETE JOB
    // ----------------------------------------------------------

    await updateProjectGenerationJob(jobId, {
      status: "COMPLETED",
      stage: "DONE",
      progress_message:
        "Project generated successfully",

      completed_at:
        new Date(),

      template_public_id:
        templatePublicId,

      credits_debited:
        debitResult.debited ? 1 : 0,

      credits_debited_amount:
        debitResult.debited
          ? requiredCredits
          : 0,

      result_json:
        JSON.stringify(
          successResponse
        ),

      error_json:
        null,

      can_repair_build:
        0,

      build_stage:
        null
    });

    // 📧 Send Build Success email to user
    notifyBuildSuccess(userId, templatePublicId, null).catch((e) =>
      console.warn("[Build Success Email Alert Error]:", e?.message || e)
    );

    console.log(
      "generateProject: TEMPLATE_BUILD completed",
      { jobId }
    );

    return successResponse;

  } catch (error) {

    console.error(
      "generateProject TEMPLATE_BUILD background job error:",
      {
        jobId,
        error
      }
    );

    await logBuildErrorFromErrorObject(
      error,
      payload?.project_id || null
    );

    const errorPayload =
      error?.canRepairBuild
        ? buildRepairableErrorPayload(error)
        : buildStandardErrorPayload(error);

    await updateProjectGenerationJob(jobId, {
      status: "FAILED",
      stage: "ERROR",

      progress_message:
        errorPayload.message,

      failed_at:
        new Date(),

      template_public_id:
        error?.templatePublicId ||
        error?.template_id ||
        null,

      can_repair_build:
        error?.canRepairBuild ? 1 : 0,

      build_stage:
        error?.buildStage ||
        error?.stage ||
        null,

      result_json:
        null,

      error_json:
        JSON.stringify(errorPayload)
    });

    return;
  }
}