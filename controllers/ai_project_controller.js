import { handleError, handleSuccess } from "../utils/responseHandler.js";
import db from "../config/db.js";
import crypto from "node:crypto";
// import { generateProjectAI } from "../services/aiGenerateFlow.js";
import { generateClaudeProject } from "../services/claude-ai_project-generation/generateProject.js";
import { repairClaudeProjectBuild } from "../services/claude-ai_project-generation/repairBuild.js";
import { customizeClaudeProject } from "../services/claude-ai_project-generation/customizeProject.js";
import {
  downloadProjectService,
  isGeneratedProjectAvailable,
} from "../services/users/downloadProject.js";
import {
  buildAndDeployProject,
  buildWithAutoRepair,
} from "../services/claude-ai_project-generation/buildAndDeployProject.js";
import { getIO } from "../index.js";
import {
  ensureCreditWalletForUser,
  getCreditBalanceByUserId,
  getCreditActionCost,
  debitUserCredits,
} from "../services/credit_wallet_service.js";
import {
  getCustomizationPromptHistoryByInquiryId,
  getInquiryByPublicIdAndUser,
  getInquiryIdByTemplateAndUser,
  getUserProjectCountDeployedCount,
  insertCustomizationPromptHistory,
  updateCustomizationPromptHistoryBuildStatus,
  getCustomizationPromptHistoryById,
  updateCustomizationPromptStep,
  getInquiryDetailsByTemplatePublicId,
  getInquiryDetailsByInquiryId,
} from "../models/user.model.js";
import { insertBuildErrorReport } from "../models/buildErrorReport.model.js";
import {
  createProjectGenerationJob,
  findActiveProjectGenerationJob,
  getProjectGenerationJobByJobId,
  updateProjectGenerationJob,
} from "../models/projectGenerationJob.model.js";

import { findMatchingPrebuiltProject } from "../services/ai_code/utils/prebuiltProjectMatcher.js";

import { generateReactApp } from "../services/ai_code/generationPipeline.js";
import { generateFullStackApp } from "../services/ai_code/full_stack_generation/tanstack_generation_pipeline.js";

import { createTemplate } from "../services/build/saveTemplatePreviewsDB.js";
import {
  updateSecureData,
  getSecureData,
  insertData,
} from "../models/common.js";
import { updateProjectGenerationJobMeta } from "../models/projectGenerationJob.model.js";

import { generateSuggestions } from "../services/customization-suggestions/index.js";

import * as aiProjectService from "../services/users/ai_project.service.js";
import { notifyBuildSuccess } from "../utils/emailService.js";

const repair_console_url = process.env.PYTHON_API_BASE_URL;
import dotenv from "dotenv";
dotenv.config();

async function logBuildErrorIfPossible(templatePublicId, errorMessage) {
  if (!templatePublicId || !errorMessage) {
    return;
  }

  try {
    await insertBuildErrorReport(templatePublicId, errorMessage);
  } catch (logError) {
    console.error("Failed to insert build error report:", logError);
  }
}

export async function logBuildErrorFromErrorObject(
  error,
  fallbackTemplatePublicId = null,
) {
  if (error?.buildErrorLogged) {
    return;
  }

  await logBuildErrorIfPossible(
    error?.templatePublicId || fallbackTemplatePublicId || null,
    error?.message || "Internal Server Error",
  );
}

export function buildPreviewUrl(previewPath) {
  const baseUrl = String(process.env.BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const normalizedPreviewPath = `/${String(previewPath || "")
    .trim()
    .replace(/^\/+/, "")}`;

  if (!baseUrl) {
    return normalizedPreviewPath;
  }

  return `${baseUrl}${normalizedPreviewPath}`;
}
export function buildTanStackPreviewUrl(previewPath) {
  const baseUrl = String(process.env.BASE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const normalizedPreviewPath = `/${String(previewPath || "")
    .trim()
    .replace(/^\/+/, "")}`;

  if (!baseUrl) {
    return normalizedPreviewPath;
  }

  return `${baseUrl}/projects/${normalizedPreviewPath}`;
}

function sendRepairableBuildError(res, error) {
  return res.status(error?.statusCode || 422).json({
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
  });
}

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

function getJobPages(job) {
  return Array.isArray(job?.meta_json?.pages) ? job.meta_json.pages : [];
}

function buildInProgressPayload(
  job,
  defaultMessage = "Project generation in progress",
) {
  return {
    success: true,
    status: 202,
    message: defaultMessage,
    data: {
      jobId: job.job_id,
      jobStatus: job.status,
      jobStage: job.stage,
      progressMessage: job.progress_message || defaultMessage,
      templatePublicId: job.template_public_id || null,
      creditsRequired: Number(job.credits_required || 0),
      creditsDebited: Number(job.credits_debited_amount || 0),
      canRepairBuild: Boolean(job.can_repair_build),
      buildStage: job.build_stage || null,
      pages: getJobPages(job),
    },
  };
}

async function markBuildJobFailed(jobId, projectUuid, error) {
  await logBuildErrorFromErrorObject(error, projectUuid);

  const errorPayload = error?.canRepairBuild
    ? buildRepairableErrorPayload(error)
    : buildStandardErrorPayload(error);

  await updateProjectGenerationJob(jobId, {
    status: "FAILED",
    stage: "ERROR",
    progress_message: errorPayload.message,
    failed_at: new Date(),
    template_public_id: error?.templatePublicId || error?.template_id || null,
    can_repair_build: error?.canRepairBuild ? 1 : 0,
    build_stage: error?.buildStage || null,
    result_json: null,
    error_json: JSON.stringify(errorPayload),
  });
}

async function runGenerateProjectJob({
  jobId,
  payload,
  userId,
  requiredCredits,
  isFirstProject,
  currentCredits,
  currentPlanCredits,
  currentTopupCredits,
  ai_model,
  projectMode,
  assets,
}) {
  await updateProjectGenerationJob(jobId, {
    status: "RUNNING",
    stage: "GENERATING",
    progress_message: "Project generation started",
    started_at: new Date(),
  });

  const currentJob = await getProjectGenerationJobByJobId(jobId, userId);

  if (currentJob?.build_source === "TEMPLATE_BUILD") {
    return await aiProjectService.runTemplateBuildJob({
      jobId,
      payload,
      userId,
      requiredCredits,
      isFirstProject,
      currentCredits,
      currentPlanCredits,
      currentTopupCredits,
      currentJob,
    });
  }

  if (ai_model == "claude" && projectMode == "frontend_demo") {
    try {
      console.log(
        "generateProject: calling generateClaudeProject in background",
        {
          jobId,
        },
      );

      const result = await generateClaudeProject(
        { ...payload, jobId },
        {
          onTemplateCreated: async (createdTemplate) => {
            await updateProjectGenerationJob(jobId, {
              template_public_id: createdTemplate?.publicTemplateId || null,
              progress_message:
                "Template created, project generation in progress",
            });
          },
        },
      );

      console.log("Response from python generateAPi", result.data);

      const successResponse = {
        success: true,
        status: 200,
        message: "Project generated successfully",
        data: result,
      };

      return successResponse;
    } catch (error) {
      console.error("generateProject background job error:", {
        jobId,
        error,
      });
      await logBuildErrorFromErrorObject(error, payload?.project_id || null);

      const errorPayload = error?.canRepairBuild
        ? buildRepairableErrorPayload(error)
        : buildStandardErrorPayload(error);

      await updateProjectGenerationJob(jobId, {
        status: "FAILED",
        stage: "ERROR",
        progress_message: errorPayload.message,
        failed_at: new Date(),
        template_public_id:
          error?.templatePublicId || error?.template_id || null,
        can_repair_build: error?.canRepairBuild ? 1 : 0,
        build_stage: error?.buildStage || null,
        result_json: null,
        error_json: JSON.stringify(errorPayload),
      });
    }
  } else if (ai_model == "openai" && projectMode == "frontend_demo") {
    try {
      console.log(
        "generateProject: calling generateOPENAIProject in background",
        {
          jobId,
        },
      );

      // Create template record, then run the OpenAI-based generator
      const createdTemplate = await createTemplate(
        userId,
        payload?.inquiryPublicId,
      );

      await updateProjectGenerationJob(jobId, {
        template_public_id: createdTemplate?.publicTemplateId || null,
        progress_message: "Template created, project generation in progress",
      });

      let result = await generateReactApp(
        payload?.prompt || payload?.userPrompt,
        jobId,
        {
          templateId: createdTemplate?.templateId,
          publicTemplateId: createdTemplate?.publicTemplateId,
          previewId: createdTemplate?.previewId,
          variation_no: createdTemplate?.variation_no,
          inquiryPublicId: payload?.inquiryPublicId,
          userId,
        },
      );

      const previewUrl = buildPreviewUrl(result?.preview);

      await updateSecureData(
        "tbl_clientlnqueries",
        { build_status: 1 },
        `where public_id = ? and userId = ?`,
        [payload?.inquiryPublicId, userId],
      );
      await updateSecureData(
        "user_templates_no",
        {
          build_status: 1,
          react_build_url: previewUrl,
          preview_id: createdTemplate.previewId,
        },
        `where id = ?`,
        [createdTemplate?.templateId],
      );

      console.log("result from generateOpenAICallResponse ====>", result);

      // Ensure result exposes a templateId for downstream debit/reference logic
      if (!result) result = {};
      if (!result.templateId)
        result.templateId = createdTemplate?.publicTemplateId || null;

      const debitReferenceId =
        result?.templateId ||
        payload.inquiryPublicId ||
        `${userId}_${Date.now()}`;
      const debitResult = await debitUserCredits({
        userId,
        credits: requiredCredits,
        sourceKey: "NEW_PROJECT_GENERATION",
        referenceType: "PROJECT_INQUIRY",
        referenceId: String(debitReferenceId),
        metaJson: {
          is_first_project_pricing: isFirstProject ? 1 : 0,
          charged_credits: requiredCredits,
          flow: "AI_BUILD",
          job_id: jobId,
        },
      });

      if (
        !debitResult.debited &&
        debitResult.reason === "INSUFFICIENT_CREDITS"
      ) {
        const insufficientCreditsError = new Error(
          `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
        );
        insufficientCreditsError.statusCode = 403;
        insufficientCreditsError.templatePublicId = result?.templateId || null;
        throw insufficientCreditsError;
      }

      const aiPayload = {
        success: true,
        message: "Project generated successfully",
        ...(result || {}),
        preview: previewUrl,
        creditsDebited: debitResult.debited ? requiredCredits : 0,
        creditsBalance: Number(debitResult.balanceCredits || currentCredits),
        planCreditsBalance: Number(
          debitResult.planCreditsBalance || currentPlanCredits,
        ),
        topupCreditsBalance: Number(
          debitResult.topupCreditsBalance || currentTopupCredits,
        ),
      };

      const successResponse = {
        success: true,
        status: 200,
        message: "Project generated successfully",
        data: aiPayload,
      };

      await updateProjectGenerationJob(jobId, {
        status: "COMPLETED",
        stage: "DONE",
        progress_message: "Project generated successfully",
        completed_at: new Date(),
        template_public_id: result?.templateId || null,
        credits_debited: debitResult.debited ? 1 : 0,
        credits_debited_amount: debitResult.debited ? requiredCredits : 0,
        result_json: JSON.stringify(successResponse),
        error_json: null,
        can_repair_build: 0,
        build_stage: null,
      });

      // 📧 Send Build Success email to user
      const templatePublicId =
        result?.templateId ||
        createdTemplate?.publicTemplateId ||
        payload?.inquiryPublicId;
      const cleanProjectTitle =
        result?.clientProjectName || result?.projectName || null;
      notifyBuildSuccess(userId, templatePublicId, cleanProjectTitle).catch(
        (e) =>
          console.warn("[Build Success Email Alert Error]:", e?.message || e),
      );
    } catch (error) {
      console.error("generateProject background job error:", {
        jobId,
        error,
      });
      await logBuildErrorFromErrorObject(error, payload?.project_id || null);

      const errorPayload = error?.canRepairBuild
        ? buildRepairableErrorPayload(error)
        : buildStandardErrorPayload(error);

      await updateProjectGenerationJob(jobId, {
        status: "FAILED",
        stage: "ERROR",
        progress_message: errorPayload.message,
        failed_at: new Date(),
        template_public_id:
          error?.templatePublicId || error?.template_id || null,
        can_repair_build: error?.canRepairBuild ? 1 : 0,
        build_stage: error?.buildStage || null,
        result_json: null,
        error_json: JSON.stringify(errorPayload),
      });
    }
  } else {
    console.log(
      "generateTanstack Project: calling Generate fullstack Generator in background",
      {
        jobId,
      },
    );

    // Create template record, then run the OpenAI-based generator
    const createdTemplate = await createTemplate(
      userId,
      payload?.inquiryPublicId,
    );

    await updateProjectGenerationJob(jobId, {
      template_public_id: createdTemplate?.publicTemplateId || null,
      progress_message: "Template created, project generation in progress",
    });

    let result = await generateFullStackApp(
      payload?.prompt || payload?.userPrompt,
      jobId,
      {
        templateId: createdTemplate?.templateId,
        publicTemplateId: createdTemplate?.publicTemplateId,
        previewId: createdTemplate?.previewId,
        variation_no: createdTemplate?.variation_no,
        inquiryPublicId: payload?.inquiryPublicId,
        userId,
      },
    );

    const baseUrl = process.env.BASE_URL?.replace(/\/+$/, "");

    if (!baseUrl || !createdTemplate?.previewId) {
      throw new Error("Preview URL configuration is missing.");
    }

    const previewUrl = `${baseUrl}/projects/${createdTemplate.previewId}`;

    await updateSecureData(
      "tbl_clientlnqueries",
      { build_status: 1 },
      `where public_id = ? and userId = ?`,
      [payload?.inquiryPublicId, userId]
    );
    await updateSecureData(
      "user_templates_no",
      {
        build_status: 1,
        react_build_url: previewUrl,
        preview_id: createdTemplate.previewId,
      },
      `where id = ?`,
      [createdTemplate?.templateId]
    );

    console.log("result from generateOpenAICallResponse ====>", result);

    // Ensure result exposes a templateId for downstream debit/reference logic
    if (!result) result = {};
    if (!result.templateId)
      result.templateId = createdTemplate?.publicTemplateId || null;

    const debitReferenceId =
      result?.templateId ||
      payload.inquiryPublicId ||
      `${userId}_${Date.now()}`;
    const debitResult = await debitUserCredits({
      userId,
      credits: requiredCredits,
      sourceKey: "NEW_PROJECT_GENERATION",
      referenceType: "PROJECT_INQUIRY",
      referenceId: String(debitReferenceId),
      metaJson: {
        is_first_project_pricing: isFirstProject ? 1 : 0,
        charged_credits: requiredCredits,
        flow: "AI_BUILD",
        job_id: jobId,
      },
    });

    if (!debitResult.debited && debitResult.reason === "INSUFFICIENT_CREDITS") {
      const insufficientCreditsError = new Error(
        `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
      insufficientCreditsError.statusCode = 403;
      insufficientCreditsError.templatePublicId = result?.templateId || null;
      throw insufficientCreditsError;
    }

    const aiPayload = {
      success: true,
      message: "Project generated successfully",
      ...(result || {}),
      preview: previewUrl,
      creditsDebited: debitResult.debited ? requiredCredits : 0,
      creditsBalance: Number(debitResult.balanceCredits || currentCredits),
      planCreditsBalance: Number(
        debitResult.planCreditsBalance || currentPlanCredits,
      ),
      topupCreditsBalance: Number(
        debitResult.topupCreditsBalance || currentTopupCredits,
      ),
    };

    const successResponse = {
      success: true,
      status: 200,
      message: "Project generated successfully",
      data: aiPayload,
    };

    await updateProjectGenerationJob(jobId, {
      status: "COMPLETED",
      stage: "DONE",
      progress_message: "Project generated successfully",
      completed_at: new Date(),
      template_public_id: result?.templateId || null,
      credits_debited: debitResult.debited ? 1 : 0,
      credits_debited_amount: debitResult.debited ? requiredCredits : 0,
      result_json: JSON.stringify(successResponse),
      error_json: null,
      can_repair_build: 0,
      build_stage: null,
    });

    // 📧 Send Build Success email to user
    const templatePublicId =
      result?.templateId ||
      createdTemplate?.publicTemplateId ||
      payload?.inquiryPublicId;
    const cleanProjectTitle =
      result?.clientProjectName || result?.projectName || null;
    notifyBuildSuccess(userId, templatePublicId, cleanProjectTitle).catch((e) =>
      console.warn("[Build Success Email Alert Error]:", e?.message || e),
    );
  }
}

export async function generateProject(req, res) {
  try {
    const payload = {
      ...req.body,
      userId: req.user.id,
    };

    const userId = req.user.id;
    const finalPromptData = String(payload.prompt).trim();
    const inquiryPublicId = String(payload.inquiryPublicId).trim();
    const ai_model = String(payload.ai_model).trim();
    const ai_model_version = String(payload.ai_model_version).trim();

    const prompt = JSON.parse(finalPromptData)?.prompt || "";
    const projectMode = JSON.parse(finalPromptData)?.projectMode || "";
    const assets = JSON.parse(finalPromptData)?.assets || [];

    if (!ai_model) {
      return handleError(res, 400, "ai_model is required");
    }

    if (!prompt) {
      return handleError(res, 400, "prompt is required");
    }

    if (!inquiryPublicId) {
      return handleError(res, 400, "inquiryPublicId is required");
    }

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);
    const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
    const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

    const projectCountRows = await getUserProjectCountDeployedCount(userId);
    const totalProjects = Number(projectCountRows?.[0]?.total_projects || 0);
    const isFirstProject = totalProjects === 0;

    const standardProjectCost = await getCreditActionCost(
      "NEW_PROJECT_GENERATION",
      100,
    );
    const requiredCredits = isFirstProject ? 30 : standardProjectCost;

    if (currentCredits < requiredCredits) {
      return handleError(
        res,
        403,
        `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
      );
    }
    const updateGenerationModel = await updateSecureData(
      "tbl_clientlnqueries",
      { ai_model: ai_model, model_version: ai_model_version },
      `WHERE public_id = ?`,
      [payload.inquiryPublicId],
    );

    const activeJob = await findActiveProjectGenerationJob(
      userId,
      inquiryPublicId,
    );

    if (activeJob) {
      return res
        .status(202)
        .json(
          buildInProgressPayload(
            activeJob,
            "Project generation already in progress",
          ),
        );
    }

    let projectTemplate = null;
    let matchedTemplate = null;

    if (projectMode !== "full_stack") {
      const getProjectTemplate = await getSecureData(
        "project_templates",
        "",
        [],
      );

      const candidates = getProjectTemplate.map((template) => ({
        projectId: template.public_id,
        prompt: template.prompt,
      }));

      projectTemplate = await findMatchingPrebuiltProject({
        userPrompt: prompt,
        candidates,
      });

      if (projectTemplate?.matched) {
        matchedTemplate = getProjectTemplate.find(
          (t) => t.public_id === projectTemplate.project?.projectId,
        );
      }
    }

    if (projectTemplate?.matched && matchedTemplate) {
      await updateSecureData(
        "tbl_clientlnqueries",
        {
          clientProjectName: matchedTemplate.name,
          ai_model: "Template Build",
          model_version: "",
          projectId: matchedTemplate.id,
        },
        `where public_id = ?`,
        [inquiryPublicId],
      );

      const tempalte_pages =
        typeof matchedTemplate?.pages === "string"
          ? JSON.parse(matchedTemplate.pages)
          : matchedTemplate?.pages || [];

      const jobId = crypto.randomUUID();
      const createdJob = await createProjectGenerationJob({
        job_id: jobId,
        user_id: userId,
        inquiry_public_id: inquiryPublicId,
        build_source: "TEMPLATE_BUILD",
        status: "PENDING",
        stage: "QUEUED",
        prompt,
        ai_model,
        credits_required: requiredCredits,
        credits_debited: 0,
        credits_debited_amount: 0,
        can_repair_build: 0,
        progress_message: "Project generation queued",
        meta_json: JSON.stringify({
          is_first_project_pricing: isFirstProject ? 1 : 0,

          charged_credits: requiredCredits,

          flow: "TEMPLATE_BUILD",
          pages: tempalte_pages,

          matched_project_id: matchedTemplate.public_id,

          match_similarity: projectTemplate.similarity,
        }),
      });

      setImmediate(() => {
        runGenerateProjectJob({
          jobId,
          payload,
          userId,
          requiredCredits,
          isFirstProject,
          currentCredits,
          currentPlanCredits,
          currentTopupCredits,
          ai_model,
          projectMode,
          assets,
        }).catch((backgroundError) => {
          console.error("Unhandled generateProject background error:", {
            jobId,
            backgroundError,
          });
        });
      });

      return res
        .status(202)
        .json(buildInProgressPayload(createdJob, "Project generation started"));
    }

    if (ai_model == "claude" && projectMode == "frontend_demo") {
      const jobId = crypto.randomUUID();
      const createdJob = await createProjectGenerationJob({
        job_id: jobId,
        user_id: userId,
        inquiry_public_id: inquiryPublicId,
        build_source: "AI_BUILD",
        status: "PENDING",
        stage: "QUEUED",
        prompt,
        ai_model,
        credits_required: requiredCredits,
        credits_debited: 0,
        credits_debited_amount: 0,
        can_repair_build: 0,
        progress_message: "Project generation queued",
        meta_json: JSON.stringify({
          is_first_project_pricing: isFirstProject ? 1 : 0,
          charged_credits: requiredCredits,
          flow: "AI_BUILD",
        }),
      });

      setImmediate(() => {
        runGenerateProjectJob({
          jobId,
          payload,
          userId,
          requiredCredits,
          isFirstProject,
          currentCredits,
          currentPlanCredits,
          currentTopupCredits,
          ai_model,
          projectMode,
          assets,
        }).catch((backgroundError) => {
          console.error("Unhandled generateProject background error:", {
            jobId,
            backgroundError,
          });
        });
      });

      return res
        .status(202)
        .json(buildInProgressPayload(createdJob, "Project generation started"));
    } else if (ai_model == "openai" && projectMode == "frontend_demo") {
      const jobId = crypto.randomUUID();
      const createdJob = await createProjectGenerationJob({
        job_id: jobId,
        user_id: userId,
        inquiry_public_id: inquiryPublicId,
        build_source: "AI_BUILD",
        status: "PENDING",
        stage: "QUEUED",
        prompt,
        ai_model,
        credits_required: requiredCredits,
        credits_debited: 0,
        credits_debited_amount: 0,
        can_repair_build: 0,
        progress_message: "Project generation queued",
        meta_json: JSON.stringify({
          is_first_project_pricing: isFirstProject ? 1 : 0,
          charged_credits: requiredCredits,
          flow: "AI_BUILD",
        }),
      });

      setImmediate(() => {
        runGenerateProjectJob({
          jobId,
          payload,
          userId,
          requiredCredits,
          isFirstProject,
          currentCredits,
          currentPlanCredits,
          currentTopupCredits,
          ai_model,
          projectMode,
          assets,
        }).catch((backgroundError) => {
          console.error("Unhandled generateProject background error:", {
            jobId,
            backgroundError,
          });
        });
      });

      return res
        .status(202)
        .json(buildInProgressPayload(createdJob, "Project generation started"));
    } else {
      const jobId = crypto.randomUUID();
      const createdJob = await createProjectGenerationJob({
        job_id: jobId,
        user_id: userId,
        inquiry_public_id: inquiryPublicId,
        build_source: "AI_BUILD",
        status: "PENDING",
        stage: "QUEUED",
        prompt,
        ai_model,
        credits_required: requiredCredits,
        credits_debited: 0,
        credits_debited_amount: 0,
        can_repair_build: 0,
        progress_message: "Project generation queued",
        meta_json: JSON.stringify({
          is_first_project_pricing: isFirstProject ? 1 : 0,
          charged_credits: requiredCredits,
          flow: "AI_BUILD",
        }),
      });

      setImmediate(() => {
        runGenerateProjectJob({
          jobId,
          payload,
          userId,
          requiredCredits,
          isFirstProject,
          currentCredits,
          currentPlanCredits,
          currentTopupCredits,
          ai_model,
          projectMode,
          assets,
        }).catch((backgroundError) => {
          console.error("Unhandled generateProject background error:", {
            jobId,
            backgroundError,
          });
        });
      });

      return res
        .status(202)
        .json(buildInProgressPayload(createdJob, "Project generation started"));
    }
  } catch (error) {
    console.error("generate Project Combined error====>>>:", error);
    await logBuildErrorFromErrorObject(error, req.body?.project_id || null);

    if (error?.canRepairBuild) {
      return sendRepairableBuildError(res, error);
    }

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}

export async function getGenerateProjectStatus(req, res) {
  try {
    const userId = req.user.id;
    const jobId = String(req.params?.jobId || req.query?.jobId || "").trim();

    if (!jobId) {
      return handleError(res, 400, "jobId is required");
    }

    const job = await getProjectGenerationJobByJobId(jobId, userId);

    if (!job) {
      return handleError(res, 404, "Project generation job not found");
    }

    if (job.status === "COMPLETED" && job.result_json) {
      const result =
        typeof job.result_json === "string"
          ? JSON.parse(job.result_json)
          : job.result_json;

      return res.status(result.status || 200).json({
        ...result,
        data: {
          ...(result.data || {}),
          pages: getJobPages(job),
        },
      });
    }

    if (job.status === "FAILED" && job.error_json) {
      return res.status(Number(job.error_json.status || 500)).json({
        ...job.error_json,
        data: {
          ...(job.error_json?.data || {}),
          pages: getJobPages(job),
        },
      });
    }

    const getPreviewId = await getSecureData(
      "user_templates_no",
      "WHERE public_template_id  = ?",
      [job.template_public_id],
    );
    const project_uuid = job.template_public_id;
    const inquiryPublicId = job.inquiry_public_id;
    const previewId = getPreviewId[0]?.preview_id;
    const templatePublicId = job.template_public_id;
    const templateId = getPreviewId[0]?.id;

    if (job.ai_model == "claude") {
      await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
      const wallet = await getCreditBalanceByUserId(userId);
      const currentCredits = Number(wallet?.balance_credits || 0);
      const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
      const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

      const projectCountRows = await getUserProjectCountDeployedCount(userId);
      const totalProjects = Number(projectCountRows?.[0]?.total_projects || 0);
      const isFirstProject = totalProjects === 0;

      const standardProjectCost = await getCreditActionCost(
        "NEW_PROJECT_GENERATION",
        100,
      );
      const requiredCredits = isFirstProject ? 30 : standardProjectCost;

      if (currentCredits < requiredCredits) {
        return handleError(
          res,
          403,
          `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
        );
      }

      const checkProjectStatus = await getSecureData(
        "python_project_generation_jobs",
        "WHERE id  = ?",
        [job.template_public_id],
      );
      console.log(
        "checking claude status",
        checkProjectStatus.length > 0 ? checkProjectStatus[0]?.status : "",
      );
      if (checkProjectStatus[0]?.status == "running") {
        return res
          .status(202)
          .json(buildInProgressPayload(job, "Project generation in progress"));
      } else if (checkProjectStatus[0]?.status == "completed") {
        const extractAnaslsyPages =
          await aiProjectService.extractAnalysisAndPages(checkProjectStatus[0]);

        console.log("extract", extractAnaslsyPages);

        const updateProjectName = await updateSecureData(
          "tbl_clientlnqueries",
          {
            clientProjectName:
              extractAnaslsyPages.analysis.project_title || `Creative AI`,
          },
          `where public_id = ?`,
          [inquiryPublicId],
        );

        const newAnalysis = {
          inquiry_id: inquiryPublicId,
          template_public_id: project_uuid,
          planner_json: JSON.stringify(extractAnaslsyPages.analysis),
        };

        await insertData("ai_generation_logs", newAnalysis, "");

        await updateProjectGenerationJobMeta(jobId, userId, {
          pages: extractAnaslsyPages.pages,
        });

        let buildResponse;

        try {
          buildResponse = await buildWithAutoRepair({
            buildPayload: {
              project_uuid,
              templateId,
              previewId,
              inquiryPublicId,
              userId,
            },
          });
        } catch (error) {
          await markBuildJobFailed(jobId, project_uuid, error);
          throw error;
        }

        try {
          const repairPayload = {
            project_url: buildResponse?.previewUrl || null,
            project_path: project_uuid,
          };

          console.log(
            "generateClaudeProject: calling repair_console",
            repairPayload,
          );

          const repairRes = await fetch(
            `${repair_console_url}/repair_console`,
            {
              method: "POST",
              headers: {
                accept: "application/json",
                "Content-Type": "application/json",
              },
              body: JSON.stringify(repairPayload),
            },
          );

          let repairJson = null;
          try {
            repairJson = await repairRes.json();
          } catch (parseErr) {
            console.warn(
              "generateClaudeProject: repair_console returned non-json response",
              parseErr,
            );
          }

          console.log(
            "generateClaudeProject: repair_console response",
            repairRes.status,
            repairJson,
          );

          // Run build+deploy again after repair step
          console.log(
            "generateClaudeProject: running second buildAndDeployProject after repair",
            {
              templatePublicId: project_uuid,
              templateId: templateId,
              previewId: previewId,
            },
          );

          let secondBuild;

          try {
            secondBuild = await buildAndDeployProject({
              project_uuid,
              templateId,
              previewId,
              inquiryPublicId,
              userId,
            });
          } catch (error) {
            await markBuildJobFailed(jobId, project_uuid, error);
            throw error;
          }

          if (secondBuild?.previewUrl) {
            buildResponse.previewUrl = secondBuild.previewUrl;
          }
        } catch (repairErr) {
          console.error(
            "generateClaudeProject: repair_console or second build failed:",
            repairErr,
          );
          // proceed — original buildResponse will be returned below and error will be handled by outer catch
        }

        const debitReferenceId = inquiryPublicId || `${userId}_${Date.now()}`;
        const debitResult = await debitUserCredits({
          userId,
          credits: requiredCredits,
          sourceKey: "NEW_PROJECT_GENERATION",
          referenceType: "PROJECT_INQUIRY",
          referenceId: String(debitReferenceId),
          metaJson: {
            is_first_project_pricing: isFirstProject ? 1 : 0,
            charged_credits: requiredCredits,
            flow: "AI_BUILD",
            job_id: jobId,
          },
        });

        if (
          !debitResult.debited &&
          debitResult.reason === "INSUFFICIENT_CREDITS"
        ) {
          const insufficientCreditsError = new Error(
            `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
          );
          insufficientCreditsError.statusCode = 403;
          insufficientCreditsError.templatePublicId = templatePublicId || null;
          throw insufficientCreditsError;
        }

        const aiPayload = {
          success: true,
          message: "Project generated successfully",
          preview: buildResponse?.previewUrl || null,
          templateId: templateId,
          variation: 1,
          generatedPages: extractAnaslsyPages.pages,
          creditsDebited: debitResult.debited ? requiredCredits : 0,
          creditsBalance: Number(debitResult.balanceCredits || currentCredits),
          planCreditsBalance: Number(
            debitResult.planCreditsBalance || currentPlanCredits,
          ),
          topupCreditsBalance: Number(
            debitResult.topupCreditsBalance || currentTopupCredits,
          ),
        };

        const successResponse = {
          success: true,
          status: 200,
          message: "Project generated successfully",
          data: aiPayload,
        };

        await updateProjectGenerationJob(jobId, {
          status: "COMPLETED",
          stage: "DONE",
          progress_message: "Project generated successfully",
          completed_at: new Date(),
          template_public_id: templatePublicId || null,
          credits_debited: debitResult.debited ? 1 : 0,
          credits_debited_amount: debitResult.debited ? requiredCredits : 0,
          result_json: JSON.stringify(successResponse),
          error_json: null,
          can_repair_build: 0,
          build_stage: null,
        });

        // 📧 Send Build Success email to user
        notifyBuildSuccess(
          userId,
          templatePublicId,
          extractAnaslsyPages?.analysis?.project_title,
        ).catch((e) =>
          console.warn("[Build Success Email Alert Error]:", e?.message || e),
        );

        return res.status(200).json({
          ...successResponse,
          data: {
            ...successResponse.data,
            pages: extractAnaslsyPages.pages,
          },
        });
      } else if (checkProjectStatus[0]?.status === "failed") {
        const errorResult =
          typeof job.error_json === "string"
            ? JSON.parse(job.error_json)
            : job.error_json;

        if (!errorResult) {
          return handleError(res, 500, "Project generation failed.");
        }

        return res.status(errorResult.status || 500).json({
          ...errorResult,
          data: {
            ...(errorResult.data || {}),
            pages: getJobPages(job),
          },
        });
      }
    }

    if (job.status === "COMPLETED" && job.result_json) {
      return res.status(Number(job.result_json.status || 200)).json({
        ...job.result_json,
        data: {
          ...(job.result_json?.data || {}),
          pages: getJobPages(job),
        },
      });
    }

    return res
      .status(202)
      .json(buildInProgressPayload(job, "Project generation in progress"));
  } catch (error) {
    console.error("getGenerateProjectStatus error:", error);

    if (error?.canRepairBuild) {
      return res
        .status(error.statusCode || 422)
        .json(buildRepairableErrorPayload(error));
    }

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}

export async function repairBuild(req, res) {
  try {
    const payload = {
      ...req.body,
      userId: req.user.id,
    };
    const userId = req.user.id;
    const templatePublicId = String(payload.templatePublicId || "").trim();
    const inquiryPublicId = String(payload.inquiryPublicId || "").trim();

    let errorsMessage;

    if (payload.isPreBuild) {
      errorsMessage = payload.errorsMessage;
    } else {
      errorsMessage = String(
        payload.errorsMessage ?? payload.error_message ?? "",
      ).trim();
    }

    console.log("typeof errorsMessage:", typeof errorsMessage);
    console.log("Array.isArray(errorsMessage):", Array.isArray(errorsMessage));
    const buildStage = String(payload.buildStage || "").trim();
    const isPreBuild =
      typeof payload.isPreBuild === "boolean"
        ? payload.isPreBuild
        : String(payload.isPreBuild || "")
            .trim()
            .toLowerCase() === "true";

    if (!templatePublicId) {
      return handleError(res, 400, "templatePublicId is required");
    }

    if (isPreBuild) {
      if (!Array.isArray(errorsMessage) || errorsMessage.length === 0) {
        return handleError(res, 400, "error messages are required");
      }
    } else {
      if (!errorsMessage) {
        return handleError(res, 400, "error messages is required");
      }
    }

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);
    const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
    const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

    const projectCountRows = await getUserProjectCountDeployedCount(userId);
    const totalProjects = Number(projectCountRows?.[0]?.total_projects || 0);
    const isFirstProject = totalProjects === 0;

    const standardProjectCost = await getCreditActionCost(
      "NEW_PROJECT_GENERATION",
      100,
    );
    const requiredCredits = isFirstProject ? 30 : standardProjectCost;

    if (currentCredits < requiredCredits) {
      return handleError(
        res,
        403,
        `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
      );
    }

    const result = await repairClaudeProjectBuild({
      templatePublicId,
      inquiryPublicId,
      errorsMessage,
      error_message: errorsMessage,
      buildStage,
      isPreBuild,
      errorsMessage,
      error_message: errorsMessage,
      buildStage,
      isPreBuild,
      userId,
    });

    const debitReferenceId = inquiryPublicId || `${userId}_${Date.now()}`;
    const debitResult = await debitUserCredits({
      userId,
      credits: requiredCredits,
      sourceKey: "NEW_PROJECT_GENERATION",
      referenceType: "PROJECT_INQUIRY",
      referenceId: String(debitReferenceId),
      metaJson: {
        is_first_project_pricing: isFirstProject ? 1 : 0,
        charged_credits: requiredCredits,
        flow: "AI_BUILD",
        action: "REPAIR_BUILD",
        template_public_id: templatePublicId,
        build_stage: buildStage || null,
        is_pre_build: isPreBuild ? 1 : 0,
        build_stage: buildStage || null,
        is_pre_build: isPreBuild ? 1 : 0,
      },
    });

    if (!debitResult.debited && debitResult.reason === "INSUFFICIENT_CREDITS") {
      await logBuildErrorIfPossible(
        result?.templateId || templatePublicId,
        `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
      return handleError(
        res,
        403,
        `Project created but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
    }

    const repairPayload = {
      success: true,
      message: result.message || "Build repaired successfully",
      ...(result || {}),
      creditsDebited: debitResult.debited ? requiredCredits : 0,
      creditsBalance: Number(debitResult.balanceCredits || currentCredits),
      planCreditsBalance: Number(
        debitResult.planCreditsBalance || currentPlanCredits,
      ),
      topupCreditsBalance: Number(
        debitResult.topupCreditsBalance || currentTopupCredits,
      ),
    };

    return handleSuccess(
      res,
      200,
      result.message || "Build repaired successfully",
      repairPayload,
    );
  } catch (error) {
    console.error("repairBuild error:", error);
    await logBuildErrorFromErrorObject(
      error,
      String(req.body?.templatePublicId || "").trim() || null,
    );

    if (error?.canRepairBuild) {
      return sendRepairableBuildError(res, error);
    }

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}

const activeCustomizationBuilds = new Set();

export async function customizeProject(req, res) {
  let customizationPromptHistoryId = null;
  let inquiryPublicId = "";
  const templatePublicId = String(req.body.templatePublicId || "").trim();

  if (!templatePublicId) {
    return handleError(res, 400, "templatePublicId is required");
  }

  if (activeCustomizationBuilds.has(templatePublicId)) {
    console.warn(
      `[Customization Block] Rejecting concurrent build request for template ${templatePublicId}`,
    );
    return handleError(
      res,
      429,
      "A customization build is already in progress for this project. Please wait until it completes.",
    );
  }

  activeCustomizationBuilds.add(templatePublicId);

  try {
    const payload = {
      ...req.body,
      userId: req.user.id,
    };

    const userId = req.user.id;
    const prompt = String(payload.prompt || "").trim();

    if (!prompt) {
      return handleError(res, 400, "prompt is required");
    }

    const inquiryPayloadRows = await getInquiryDetailsByTemplatePublicId(
      templatePublicId,
      userId,
    );
    const inquiryId = Number(inquiryPayloadRows?.[0]?.inquiry_id || 0);
    inquiryPublicId = String(
      inquiryPayloadRows?.[0]?.inquiry_public_id || "",
    ).trim();

    if (!inquiryId) {
      return handleError(res, 404, "Template not found");
    }

    // Robust retrieval of history ID supporting various naming conventions
    customizationPromptHistoryId =
      req.body.customizationPromptHistoryId ||
      req.body.customization_prompt_history_id ||
      req.body.historyId ||
      req.body.history_id ||
      req.body.customizationHistoryId ||
      req.query.customizationPromptHistoryId ||
      req.query.customization_prompt_history_id ||
      req.query.historyId ||
      payload.customizationPromptHistoryId ||
      null;

    if (customizationPromptHistoryId) {
      customizationPromptHistoryId = Number(customizationPromptHistoryId);
    }

    console.log("[Customization Controller] Incoming request details:", {
      templatePublicId,
      prompt,
      userId,
      passedHistoryId: customizationPromptHistoryId,
    });

    // Auto-recovery fallback: If the frontend failed to send the history ID, query the latest created history row
    if (!customizationPromptHistoryId) {
      try {
        const latestHistory = await db.query(
          "SELECT * FROM customization_prompt_history WHERE user_id = ? AND public_template_id = ? ORDER BY id DESC LIMIT 1",
          [userId, templatePublicId],
        );
        if (latestHistory && latestHistory.length > 0) {
          const timeDiffSeconds =
            (Date.now() - new Date(latestHistory[0].created_at).getTime()) /
            1000;
          // If created in the last 45 seconds, assume it was generated by the socket classification phase
          if (timeDiffSeconds < 45) {
            customizationPromptHistoryId = latestHistory[0].id;
            console.log(
              `[Customization Debug] Auto-recovered historyId: ${customizationPromptHistoryId} (created ${timeDiffSeconds.toFixed(1)}s ago)`,
            );
          }
        }
      } catch (err) {
        console.error(
          "[Customization] Failed to auto-recover latest history ID:",
          err,
        );
      }
    }

    let localizedProgress = null;

    if (customizationPromptHistoryId) {
      try {
        const historyRows = await getCustomizationPromptHistoryById(
          customizationPromptHistoryId,
        );
        console.log(
          `[Customization Debug] historyId: ${customizationPromptHistoryId}, rows count: ${historyRows?.length}`,
        );
        if (historyRows && historyRows.length > 0) {
          const aiResponseVal = historyRows[0].ai_response;
          console.log(
            `[Customization Debug] ai_response raw val:`,
            aiResponseVal,
          );
          if (aiResponseVal) {
            localizedProgress = JSON.parse(aiResponseVal);
            console.log(
              `[Customization Debug] parsed localizedProgress successfully:`,
              typeof localizedProgress,
              Object.keys(localizedProgress),
            );
          } else {
            console.log(`[Customization Debug] ai_response was empty/falsy`);
          }
        } else {
          console.log(
            `[Customization Debug] No history row found for ID: ${customizationPromptHistoryId}`,
          );
        }
      } catch (err) {
        console.error(
          "[Customization] Failed to parse localized progress from history row:",
          err,
        );
      }
    } else {
      // Direct API hit fallback: Create new record
      console.log(
        `[Customization Debug] No historyId passed or recovered. Creating new fallback history record.`,
      );
      const customizationPromptHistoryInsertResult =
        await insertCustomizationPromptHistory({
          user_id: userId,
          inquiry_id: inquiryId,
          public_template_id: templatePublicId,
          prompt,
          build_status: 0,
        });
      customizationPromptHistoryId = Number(
        customizationPromptHistoryInsertResult?.insertId || 0,
      );
    }

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);
    const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
    const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

    const requiredCredits = await getCreditActionCost(
      "PROJECT_CUSTOMIZATION",
      8,
    );

    if (currentCredits < requiredCredits) {
      if (customizationPromptHistoryId) {
        await updateCustomizationPromptStep(
          customizationPromptHistoryId,
          "failed",
          0,
        );
      }
      return handleError(
        res,
        403,
        `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
      );
    }

    // Setup progress tracking using sockets and database
    const io = getIO();
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const onProgress = async (step, defaultMsg, buildStatus = 2) => {
      // 1. Minimum delay for realistic agent pacing
      await delay(5000);

      let message = defaultMsg;
      let percentage =
        step === "started"
          ? 10
          : step === "ai_processing"
            ? 40
            : step === "compiling"
              ? 70
              : step === "deploying"
                ? 90
                : step === "completed"
                  ? 100
                  : 0;
      let consoleLogs = [];

      const stepData = localizedProgress?.[step];
      if (stepData) {
        if (typeof stepData === "object" && !Array.isArray(stepData)) {
          message = stepData.message || defaultMsg;
          percentage = stepData.percentage ?? percentage;
          consoleLogs = stepData.console_logs || [];
        } else if (typeof stepData === "string") {
          message = stepData;
        }
      }

      console.log(
        `[Customization Progress] Emitting '${step}': "${message}" (Percentage: ${percentage}%) to room ${inquiryPublicId}`,
      );

      // Emit socket update with rich progress data
      if (io && inquiryPublicId) {
        if (consoleLogs && consoleLogs.length > 0) {
          // Emit initial step state with no logs first
          io.to(inquiryPublicId).emit("customization-progress", {
            historyId: customizationPromptHistoryId,
            step,
            message,
            percentage,
            console_logs: [],
          });

          // Stream each console log line with a small realistic delay
          const accumulatedLogs = [];
          for (const log of consoleLogs) {
            await delay(450); // 450ms delay between log lines
            accumulatedLogs.push(log);
            io.to(inquiryPublicId).emit("customization-progress", {
              historyId: customizationPromptHistoryId,
              step,
              message,
              percentage,
              console_logs: [...accumulatedLogs],
            });
          }
        } else {
          // Fallback if no logs are generated
          io.to(inquiryPublicId).emit("customization-progress", {
            historyId: customizationPromptHistoryId,
            step,
            message,
            percentage,
            console_logs: [],
          });
        }
      }

      // Update database status log
      if (customizationPromptHistoryId) {
        try {
          await updateCustomizationPromptStep(
            customizationPromptHistoryId,
            step,
            buildStatus,
          );
        } catch (err) {
          console.error(
            "[Customization Progress] Failed to update progress step in database:",
            err,
          );
        }
      }
    };

    // Run the actual customization with progress hook
    const result = await customizeClaudeProject(
      {
        templatePublicId,
        prompt,
        userId,
      },
      onProgress,
    );

    // Mark completion in DB and send completed socket event
    await onProgress("completed", "Project customized successfully", 1);

    const debitReferenceId = `${templatePublicId}_${Date.now()}`;
    const debitResult = await debitUserCredits({
      userId,
      credits: requiredCredits,
      sourceKey: "PROJECT_CUSTOMIZATION",
      referenceType: "PROJECT_TEMPLATE",
      referenceId: String(debitReferenceId),
      metaJson: {
        action: "CUSTOMIZE_PROJECT",
        template_public_id: templatePublicId,
        charged_credits: requiredCredits,
      },
    });

    if (!debitResult.debited && debitResult.reason === "INSUFFICIENT_CREDITS") {
      await logBuildErrorIfPossible(
        templatePublicId,
        `Customization completed but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
      return handleError(
        res,
        403,
        `Customization completed but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
    }

    const responsePayload = {
      success: true,
      message: result.message || "Project customized successfully",
      ...(result || {}),
      creditsDebited: debitResult.debited ? requiredCredits : 0,
      creditsBalance: Number(debitResult.balanceCredits || currentCredits),
      planCreditsBalance: Number(
        debitResult.planCreditsBalance || currentPlanCredits,
      ),
      topupCreditsBalance: Number(
        debitResult.topupCreditsBalance || currentTopupCredits,
      ),
    };

    return handleSuccess(
      res,
      200,
      result.message || "Project customized successfully",
      responsePayload,
    );
  } catch (error) {
    console.error("customizeProject error:", error);
    if (customizationPromptHistoryId) {
      try {
        await updateCustomizationPromptStep(
          customizationPromptHistoryId,
          "failed",
          0,
        );

        // Also emit socket failure update
        const io = getIO();
        if (io && inquiryPublicId) {
          io.to(inquiryPublicId).emit("customization-progress", {
            historyId: customizationPromptHistoryId,
            step: "failed",
            message: error?.message || "Customization failed",
            percentage: 0,
            console_logs: [
              "Error: Process compile failed.",
              error?.message || "Internal server error",
            ],
          });
        }
      } catch (updateError) {
        console.error(
          "Failed to update customization prompt history step/status:",
          updateError,
        );
      }
    }
    await logBuildErrorFromErrorObject(
      error,
      String(req.body?.templatePublicId || "").trim() || null,
    );

    if (error?.canRepairBuild) {
      return sendRepairableBuildError(res, error);
    }

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  } finally {
    activeCustomizationBuilds.delete(templatePublicId);
  }
}

export async function downloadProject(req, res) {
  try {
    const payload = {
      ...req.body,
      userId: req.user.id,
    };
    const userId = req.user.id;
    const templatePublicId = String(payload.templatePublicId || "").trim();

    if (!templatePublicId) {
      return handleError(res, 400, "templatePublicId is required");
    }

    if (!isGeneratedProjectAvailable(templatePublicId)) {
      return handleError(res, 404, "Project not found");
    }

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);
    const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
    const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

    const requiredCredits = await getCreditActionCost("DOWNLOAD_PROJECT", 100);

    if (currentCredits < requiredCredits) {
      return handleError(
        res,
        403,
        `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
      );
    }

    const debitReferenceId = `${templatePublicId}_${Date.now()}`;
    const debitResult = await debitUserCredits({
      userId,
      credits: requiredCredits,
      sourceKey: "DOWNLOAD_PROJECT",
      referenceType: "PROJECT_TEMPLATE",
      referenceId: String(debitReferenceId),
      metaJson: {
        action: "DOWNLOAD_PROJECT",
        template_public_id: templatePublicId,
        charged_credits: requiredCredits,
      },
    });

    if (!debitResult.debited && debitResult.reason === "INSUFFICIENT_CREDITS") {
      await logBuildErrorIfPossible(
        templatePublicId,
        `Project download blocked due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
      return handleError(
        res,
        403,
        `Project download blocked due to insufficient credits. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      );
    }

    return await downloadProjectService(templatePublicId, res);
  } catch (error) {
    console.error("downloadProject error:", error);
    await logBuildErrorFromErrorObject(
      error,
      String(req.body?.templatePublicId || "").trim() || null,
    );

    if (error?.canRepairBuild) {
      return sendRepairableBuildError(res, error);
    }

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}

export async function getCustomizationPromptHistory(req, res) {
  try {
    const userId = req.user.id;
    const inquiryPublicId = String(req.query?.inquiryPublicId || "").trim();

    if (!inquiryPublicId) {
      return handleError(res, 400, "inquiryPublicId is required");
    }

    const inquiryRows = await getInquiryByPublicIdAndUser(
      inquiryPublicId,
      userId,
    );
    const inquiryId = Number(inquiryRows?.[0]?.id || 0);

    if (!inquiryId) {
      return handleError(res, 404, "Inquiry not found");
    }

    const historyRows = await getCustomizationPromptHistoryByInquiryId(
      inquiryId,
      userId,
    );

    return handleSuccess(
      res,
      200,
      "Customization prompt history fetched successfully",
      {
        inquiryPublicId,
        inquiryId,
        history: historyRows || [],
      },
      Number(historyRows?.length || 0),
    );
  } catch (error) {
    console.error("getCustomizationPromptHistory error:", error);
    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}

export async function generateCustomizationSuggestions(req, res) {
  try {
    return handleSuccess(
      res,
      200,
      "Customization prompt history fetched successfully",
    );
    const userId = req.user.id;
    const inquiryPublicId = String(req.body?.inquiryPublicId || "").trim();

    if (!inquiryPublicId) {
      return handleError(res, 400, "inquiryPublicId is required");
    }

    const inquiryRows = await getInquiryDetailsByInquiryId(
      inquiryPublicId,
      userId,
    );

    const projectPlanner = await getSecureData(
      "ai_generation_logs",
      `WHERE inquiry_id = ? LIMIT 1`,
      [inquiryPublicId],
    );

    const plannerData = projectPlanner?.[0];

    const inquiry = inquiryRows?.[0];

    if (!inquiry) {
      return handleError(res, 404, "Inquiry not found");
    }

    const suggestions = await generateSuggestions({
      projectPath: inquiry.public_template_id,
      originalPrompt: inquiry.user_prompt,
      analyzerOutput: plannerData?.planner_json ?? {},
    });

    for (const category of suggestions.categories) {
      for (const suggestion of category.suggestions) {
        suggestion.customization_prompt = `
Objective:
${suggestion.objective}

Modify ONLY the following project files:

${suggestion.targets.map((file) => `- ${file}`).join("\n")}

Do not modify unrelated files unless absolutely necessary.
`.trim();
      }
    }

    return handleSuccess(
      res,
      200,
      "Customization suggestions generated successfully",
      suggestions,
    );
  } catch (error) {
    console.error("generateCustomizationSuggestions error:", error);

    return handleError(
      res,
      error?.statusCode || 500,
      error?.message || "Internal Server Error",
    );
  }
}
