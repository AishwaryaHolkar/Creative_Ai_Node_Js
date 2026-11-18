import { buildAndDeployProject } from "./buildAndDeployProject.js";
import { callRepairBuildApi } from "./callRepairBuildApi.js";
import { getProjectWorkDir } from "./getProjectWorkDir.js";
import { insertBuildErrorReport } from "../../models/buildErrorReport.model.js";
import {
  getSecureSelectedColumn,
  updateSecureData,
} from "../../models/common.js";
import fetch from "node-fetch";

import dotenv from "dotenv";
dotenv.config();
const repair_console_url = process.env.PYTHON_API_BASE_URL;

async function getRepairBuildContext(templatePublicId, userId) {
  const rows = await getSecureSelectedColumn(
    `
      ut.id AS templateId,
      ut.public_template_id AS templatePublicId,
      ut.preview_id AS previewId,
      ut.variation_no AS variation,
      q.public_id AS inquiryPublicId
    `,
    "user_templates_no ut INNER JOIN tbl_clientlnqueries q ON q.id = ut.inquiry_id",
    `WHERE ut.public_template_id = ? AND ut.user_id = ? LIMIT 1`,
    [templatePublicId, userId],
  );
 
  return rows?.[0] || null;
}
 
export async function repairClaudeProjectBuild(payload) {
  const {
    templatePublicId,
    inquiryPublicId,
    errorsMessage,
    error_message,
    buildStage,
    isPreBuild,
    userId,
  } = payload;
  

  const repairContext = await getRepairBuildContext(templatePublicId, userId);
 
  if (!repairContext) {
    const error = new Error("Template not found");
    error.statusCode = 404;
    throw error;
  }
 
  try {
    const workDir = await getProjectWorkDir(templatePublicId);
 
    console.log("repairClaudeProjectBuild: calling callRepairBuildApi", {
      templatePublicId,
      projectPath: templatePublicId,
      workDir,
    });
 
      const apiResponse = await callRepairBuildApi({

      project_path: templatePublicId,
      templatePublicId,
      inquiryPublicId:
        String(inquiryPublicId || "").trim() || repairContext.inquiryPublicId,
      errorsMessage: isPreBuild
        ? errorsMessage
        : String(errorsMessage ?? error_message ?? "").trim(),
      buildStage: String(buildStage || "").trim(),
      isPreBuild: Boolean(isPreBuild),
      templatePublicId,

    });

 
 
    if (apiResponse?.success === false) {
      const serviceError = new Error(
        apiResponse.error || apiResponse.message || "Build repair failed",
      );
      serviceError.statusCode = apiResponse.statusCode || 500;
      serviceError.details = apiResponse.details || {};
      serviceError.templatePublicId = templatePublicId;
      throw serviceError;
    }
 
    console.log("repairClaudeProjectBuild: calling buildAndDeployProject", {
      templatePublicId,
      templateId: repairContext.templateId,
      previewId: repairContext.previewId,
    });
 
    const buildResponse = await buildAndDeployProject({
      project_uuid: templatePublicId,
      templateId: repairContext.templateId,
      previewId: repairContext.previewId,
      inquiryPublicId: repairContext.inquiryPublicId,
      userId,
    });

    try {
      const repairPayload = {
        project_url: buildResponse?.previewUrl || null,
        project_path: templatePublicId,
      };

      console.log("repairClaudeProjectBuild: calling repair_console", repairPayload);

      const repairRes = await fetch(`${repair_console_url}/repair_console`, {
        method: "POST",
        headers: {
          accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(repairPayload),
      });

      let repairJson;
      try {
        repairJson = await repairRes.json();
      } catch (parseErr) {
        repairJson = await repairRes.text();
        console.warn("repairClaudeProjectBuild: repair_console returned non-json response", parseErr);
      }

      console.log("repairClaudeProjectBuild: repair_console response", repairRes.status, repairJson);

      console.log("repairClaudeProjectBuild: running second buildAndDeployProject after repair", {
        templatePublicId,
        templateId: repairContext.templateId,
        previewId: repairContext.previewId,
      });

      const secondBuildResponse = await buildAndDeployProject({
        project_uuid: templatePublicId,
        templateId: repairContext.templateId,
        previewId: repairContext.previewId,
        inquiryPublicId: repairContext.inquiryPublicId,
        userId,
      });

      if (secondBuildResponse?.previewUrl) {
        buildResponse.previewUrl = secondBuildResponse.previewUrl;
      }
    } catch (repairErr) {
      console.error("repairClaudeProjectBuild: repair_console or second build failed:", repairErr);
    }

    return {
      success: true,
      message: apiResponse?.message || "Repair applied successfully",
      preview: buildResponse.previewUrl,
      templateId: templatePublicId,
      variation: repairContext.variation,
      inquiryPublicId:
        apiResponse?.inquiryPublicId || repairContext.inquiryPublicId,
      inquiryPublicId:
        apiResponse?.inquiryPublicId || repairContext.inquiryPublicId,
      uuid: apiResponse?.uuid || templatePublicId,
      projectName: apiResponse?.projectName || null,
    };
  } catch (error) {
    try {
      await updateSecureData(
        "user_templates_no",
        { build_status: 0 },
        `where id = ?`,
        [repairContext.templateId],
      );
    } catch (statusError) {
      console.error(
        "Failed to update user_templates_no build_status during repair:",
        statusError,
      );
    }
 
    try {
      await insertBuildErrorReport(
        templatePublicId,
        error?.message || "Internal Server Error",
      );
      error.buildErrorLogged = true;
    } catch (logError) {
      console.error(
        "Failed to insert build_error_report from repairClaudeProjectBuild:",
        logError,
      );
    }
 
    if (!error?.templatePublicId) {
      error.templatePublicId = templatePublicId;
    }
 
    if (!error?.templateId) {
      error.templateId = repairContext.templateId;
    }
 
    throw error;
  }
}