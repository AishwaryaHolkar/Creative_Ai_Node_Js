import { customAlphabet } from "nanoid";
const nanoid = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 6);

import { buildWithAutoRepair } from "./buildAndDeployProject.js";
import { callCustomizationApi } from "./callCustomizationApi.js";
import { getProjectWorkDir } from "./getProjectWorkDir.js";
import { insertBuildErrorReport } from "../../models/buildErrorReport.model.js";
import {
  getSecureSelectedColumn,
  updateSecureData,
} from "../../models/common.js";

async function getCustomizationContext(templatePublicId, userId) {
  const rows = await getSecureSelectedColumn(
    `
      ut.id AS templateId,
      ut.public_template_id AS templatePublicId,
      ut.preview_id AS previewId,
      ut.react_build_url AS reactBuildUrl,
      ut.variation_no AS variation,
      q.id AS inquiryId,
      q.public_id AS inquiryPublicId
    `,
    "user_templates_no ut INNER JOIN tbl_clientlnqueries q ON q.id = ut.inquiry_id",
    `WHERE ut.public_template_id = ? AND ut.user_id = ? LIMIT 1`,
    [templatePublicId, userId],
  );

  return rows?.[0] || null;
}

export async function customizeClaudeProject(payload, onProgress) {
  console.log(`[CustomizeProject DEBUG] A. Function entry`);
  const {
    templatePublicId,
    prompt,
    userId,
    customizationPromptHistoryId = null,
    decision = null,
    agentMemory = null,
    projectSnapshot = null,
    executionPlan = [],
    confirmedRequirements = [],
    safeAssumptions = [],
    questionType = null,
    needsProjectInspection = false,
  } = payload;
  const context = await getCustomizationContext(templatePublicId, userId);

  console.log(`[CustomizeProject DEBUG] B. Execution context summary:`, {
    projectPath: `E:\\Yogesh-CTI\\YOGESH_GITHUB\\Creative_ai_Projects\\CREATIVE_AI_BACKEND\\creative_ai_Prod_Dev\\creative_ai_dev_server_code\\tmp\\react-gen\\${templatePublicId}`,
    templatePublicId,
    inquiryPublicId: context?.inquiryPublicId || null,
    promptLength: prompt?.length || 0,
    executionPlanCount: executionPlan?.length || 0,
    confirmedRequirementsCount: confirmedRequirements?.length || 0,
    safeAssumptionsCount: safeAssumptions?.length || 0,
    isSnapshotPresent: !!projectSnapshot,
    isMemoryPresent: !!agentMemory
  });

  console.log(`[CustomizeProject DEBUG] B. Execution context summary:`, {
    projectPath: `E:\\Yogesh-CTI\\YOGESH_GITHUB\\Creative_ai_Projects\\CREATIVE_AI_BACKEND\\creative_ai_Prod_Dev\\creative_ai_dev_server_code\\tmp\\react-gen\\${templatePublicId}`,
    templatePublicId,
    inquiryPublicId: context?.inquiryPublicId || null,
    promptLength: prompt?.length || 0,
    executionPlanCount: executionPlan?.length || 0,
    confirmedRequirementsCount: confirmedRequirements?.length || 0,
    safeAssumptionsCount: safeAssumptions?.length || 0,
    isSnapshotPresent: !!projectSnapshot,
    isMemoryPresent: !!agentMemory
  });

  if (!context) {
    const error = new Error("Template not found");
    error.statusCode = 404;
    throw error;
  }

  if (onProgress) {
    await onProgress("started", "Customization process has started...", 2);
  }

  try {
    const workDir = await getProjectWorkDir(templatePublicId);

    if (onProgress) {
      await onProgress("customizing", "Claude is preparing the requested project changes...", 2);
    }

    console.log(`[CustomizeProject DEBUG] C. Python customization API request start`);
    const apiResponse = await callCustomizationApi({
      project_path: workDir,
      prompt,
      templatePublicId,
      customizationPromptHistoryId,
      decision,
      agentMemory,
      projectSnapshot,
      executionPlan,
      confirmedRequirements,
      safeAssumptions,
      questionType,
      needsProjectInspection,
    });

    console.log(`[CustomizeProject DEBUG] D. Python customization API response summary:`, {
      success: apiResponse?.success ?? false,
      changedFilesCount: apiResponse?.changedFiles?.length || 0,
      changedComponentsCount: apiResponse?.changedComponents?.length || 0,
      buildStatus: apiResponse?.buildStatus || null,
      error: apiResponse?.error || apiResponse?.message || null
    });

    if (apiResponse?.success === false) {
      const serviceError = new Error(
        apiResponse.error ||
          apiResponse.message ||
          "Project customization failed",
      );
      serviceError.statusCode = apiResponse.statusCode || 500;
      serviceError.details = apiResponse.details || {};
      serviceError.templatePublicId = templatePublicId;
      throw serviceError;
    }

    if (onProgress) {
      await onProgress("files_updated", "Project files were updated by the customization agent.", 2);
    }

    if (onProgress) {
      await onProgress("building", "Running the repair-aware build pipeline...", 2);
    }

    const newPreviewId = nanoid();

    const buildResponse = await buildWithAutoRepair({
      maxAttempts: 2,
      buildPayload: {
        project_uuid: templatePublicId,
        templateId: context.templateId,
        previewId: newPreviewId,
        inquiryPublicId: context.inquiryPublicId,
        userId,
        onProgress,
      },
    });

    console.log(`[CustomizeProject DEBUG] E. Build/repair pipeline result summary:`, {
      buildStatus: buildResponse.buildStatus,
      repaired: buildResponse.repaired,
      repairAttempts: buildResponse.repairAttempts,
      finalBuildStatus: buildResponse.finalBuildStatus,
      previewUrl: buildResponse.previewUrl
    });

    return {
      success: true,
      message: apiResponse?.message || "Project customized successfully",
      preview: buildResponse.previewUrl,
      previewUrl: buildResponse.previewUrl,
      templateId: templatePublicId,
      variation: context.variation,
      inquiryId: context.inquiryId,
      inquiryPublicId: context.inquiryPublicId,
      uuid: apiResponse?.uuid || templatePublicId,
      newPreviewId,
      previousPreviewId: context.previewId,
      previousReactBuildUrl: context.reactBuildUrl,
      buildStatus: buildResponse.buildStatus || "success",
      repaired: Boolean(buildResponse.repaired),
      repairAttempts: Number(buildResponse.repairAttempts || 0),
      finalBuildStatus: buildResponse.finalBuildStatus || "success",
      provenance: {
        changedFiles: buildResponse.changedFiles
          ? "build_response"
          : apiResponse?.changedFiles
            ? "python_response"
            : "none",
        changedComponents: buildResponse.changedComponents
          ? "build_response"
          : apiResponse?.changedComponents
            ? "python_response"
            : "none",
        completedChanges: buildResponse.completedChanges
          ? "build_response"
          : apiResponse?.completedChanges
            ? "python_response"
            : "none",
        skippedChanges: buildResponse.skippedChanges
          ? "build_response"
          : apiResponse?.skippedChanges
            ? "python_response"
            : "none",
        verification: buildResponse.verification
          ? "build_response"
          : apiResponse?.verification
            ? "python_response"
            : "none",
      },
      summary: {
        changedFiles: buildResponse.changedFiles || apiResponse?.changedFiles || [],
        changedComponents: buildResponse.changedComponents || apiResponse?.changedComponents || [],
        requestedChanges: confirmedRequirements || [],
        completedChanges: buildResponse.completedChanges || apiResponse?.completedChanges || [],
        skippedChanges: buildResponse.skippedChanges || apiResponse?.skippedChanges || [],
        assumptions: safeAssumptions || [],
        questionsAsked: apiResponse?.questionsAsked || [],
        buildStatus: buildResponse.buildStatus || "success",
        repaired: Boolean(buildResponse.repaired),
        repairAttempts: Number(buildResponse.repairAttempts || 0),
        verification: buildResponse.verification || apiResponse?.verification || {},
        previewUrl: buildResponse.previewUrl || "",
        provenance: {
          changedFiles: buildResponse.changedFiles
            ? "build_response"
            : apiResponse?.changedFiles
              ? "python_response"
              : "none",
          changedComponents: buildResponse.changedComponents
            ? "build_response"
            : apiResponse?.changedComponents
              ? "python_response"
              : "none",
          completedChanges: buildResponse.completedChanges
            ? "build_response"
            : apiResponse?.completedChanges
              ? "python_response"
              : "none",
          skippedChanges: buildResponse.skippedChanges
            ? "build_response"
            : apiResponse?.skippedChanges
              ? "python_response"
              : "none",
          verification: buildResponse.verification
            ? "build_response"
            : apiResponse?.verification
              ? "python_response"
              : "none",
        },
      },
    };
  } catch (error) {
    try {
      await updateSecureData(
        "user_templates_no",
        { build_status: 0 },
        `where id = ?`,
        [context.templateId],
      );
    } catch (statusError) {
      console.error(
        "Failed to update user_templates_no build_status during customization:",
        statusError,
      );
    }

    try {
      let finalErrorMessage = "Internal Server Error";
      if (error?.errorsMessage) {
        if (typeof error.errorsMessage === "object") {
          finalErrorMessage = JSON.stringify(error.errorsMessage);
        } else {
          finalErrorMessage = String(error.errorsMessage);
        }
      } else if (error?.message) {
        finalErrorMessage = error.message;
      }

      await insertBuildErrorReport(
        templatePublicId,
        finalErrorMessage,
      );
      error.buildErrorLogged = true;
    } catch (logError) {
      console.error(
        "Failed to insert build_error_report from customizeClaudeProject:",
        logError,
      );
    }

    if (!error?.templatePublicId) {
      error.templatePublicId = templatePublicId;
    }

    if (!error?.templateId) {
      error.templateId = context.templateId;
    }

    throw error;
  }
}
