import { createTemplate } from "../build/saveTemplatePreviewsDB.js";
import { callGenerateProjectApi } from "./callGenerateProjectApi.js";
import { buildAndDeployProject } from "./buildAndDeployProject.js";
import { insertBuildErrorReport } from "../../models/buildErrorReport.model.js";
import fetch from "node-fetch";

import { getIO } from "../../index.js";
import {
  getSecureSelectedColumn,
  updateSecureData,
  deleteSecureData,
  insertData,
} from "../../models/common.js";

import dotenv from "dotenv";
dotenv.config();
const repair_console_url = process.env.PYTHON_API_BASE_URL

export async function generateClaudeProject(payload, options = {}) {
  const { prompt, inquiryPublicId, userId } = payload;
  const { onTemplateCreated } = options;
  let createdTemplate = null;
  let project_uuid = null;

  try {
    console.log("generateClaudeProject: creating template");
    createdTemplate = await createTemplate(userId, inquiryPublicId);
    project_uuid = createdTemplate.publicTemplateId;

    if (typeof onTemplateCreated === "function") {
      await onTemplateCreated(createdTemplate);
    }

    console.log("generateClaudeProject: calling callGenerateProjectApi", {
      templatePublicId: project_uuid,
    });
    const apiResponse = await callGenerateProjectApi({
      prompt,
      inquiryPublicId,
      project_uuid,
      jobId: payload?.jobId,
      userId,
    });

    console.log("Python Generate Project API Respones=======>>",apiResponse );

    if (apiResponse?.success === false) {
      const serviceError = new Error(
        apiResponse.error || "Project generation failed",
      );
      serviceError.statusCode = apiResponse.statusCode || 500;
      serviceError.details = apiResponse.details || {};
      serviceError.templatePublicId = project_uuid;
      throw serviceError;
    }

    const updateProjectName = await updateSecureData(
      "tbl_clientlnqueries",
      { clientProjectName: apiResponse.projectName || `Creative AI` },
      `where public_id = ?`,
      [inquiryPublicId],
    );

    // await insertData("ai_generation_logs", {
    //   inquiry_id: inquiryPublicId,
    //   planner_json: JSON.stringify(apiResponse.analysis || {}),
    // });

    // const buildResponse = await buildAndDeployProject({
    //   project_uuid,
    //   templateId: createdTemplate.templateId,
    //   previewId: createdTemplate.previewId,
    //   inquiryPublicId,
    //   userId,
    // });

    // try {
    //   const repairPayload = {
    //     project_url: buildResponse?.previewUrl || null,
    //     project_path: createdTemplate.publicTemplateId,
    //   };

    //   console.log("generateClaudeProject: calling repair_console", repairPayload);

    //   const repairRes = await fetch(`${repair_console_url}/repair_console`, {
    //     method: "POST",
    //     headers: {
    //       accept: "application/json",
    //       "Content-Type": "application/json",
    //     },
    //     body: JSON.stringify(repairPayload),
    //   });

    //   let repairJson = null;
    //   try {
    //     repairJson = await repairRes.json();
    //   } catch (parseErr) {
    //     console.warn("generateClaudeProject: repair_console returned non-json response", parseErr);
    //   }

    //   console.log("generateClaudeProject: repair_console response", repairRes.status, repairJson);

    //   // Run build+deploy again after repair step
    //   console.log("generateClaudeProject: running second buildAndDeployProject after repair", {
    //     templatePublicId: project_uuid,
    //     templateId: createdTemplate.templateId,
    //     previewId: createdTemplate.previewId,
    //   });

    //   const secondBuild = await buildAndDeployProject({
    //     project_uuid,
    //     templateId: createdTemplate.templateId,
    //     previewId: createdTemplate.previewId,
    //     inquiryPublicId,
    //     userId,
    //   });

    //   // prefer the updated preview URL if available
    //   if (secondBuild?.previewUrl) {
    //     buildResponse.previewUrl = secondBuild.previewUrl;
    //   }
    // } catch (repairErr) {
    //   console.error("generateClaudeProject: repair_console or second build failed:", repairErr);
    //   // proceed — original buildResponse will be returned below and error will be handled by outer catch
    // }

    return {
      success: true,
      templateId: createdTemplate.publicTemplateId,
      variation: createdTemplate.variation_no,
      generatedPages: apiResponse?.generatedPages || []
    };
  } catch (error) {
    if (createdTemplate?.templateId) {
      try {
        await updateSecureData(
          "user_templates_no",
          { build_status: 0 },
          `where id = ?`,
          [createdTemplate.templateId],
        );
      } catch (statusError) {
        console.error(
          "Failed to update user_templates_no build_status:",
          statusError,
        );
      }
    }

    if (project_uuid) {
      try {
        await insertBuildErrorReport(
          project_uuid,
          error?.message || "Internal Server Error",
        );
        error.buildErrorLogged = true;
      } catch (logError) {
        console.error(
          "Failed to insert build_error_report from generateClaudeProject:",
          logError,
        );
      }
    }

    if (project_uuid && !error?.templatePublicId) {
      error.templatePublicId = project_uuid;
    }

    if (createdTemplate?.templateId && !error?.templateId) {
      error.templateId = createdTemplate.templateId;
    }

    throw error;
  }
}

