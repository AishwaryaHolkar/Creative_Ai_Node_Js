

import { handleError, handleSuccess } from "../utils/responseHandler.js";
import db from "../config/db.js";
import crypto from "node:crypto";

import { buildAndDeployProject, buildWithAutoRepair } from "../services/claude-ai_project-generation/buildAndDeployProject.js";
import { getIO } from "../index.js";

import { insertBuildErrorReport } from "../models/buildErrorReport.model.js";

import { customizationPipeline } from "../services/ai_code/customizations/customizationPipeline.js";
import { createTemplate } from "../services/build/saveTemplatePreviewsDB.js"; import { updateProjectGenerationJobMeta } from "../models/projectGenerationJob.model.js";

import * as aiProjectService from "../services/users/ai_project.service.js";

import { getData, insertData, getSelectedColumn, updateData, deleteData, getSecureData, getSecureSelectedColumn, updateSecureData, deleteSecureData } from "../models/common.js";

import { assetUrl } from "../services/ai_code/customizations/utils/helper.js";

import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";


// const REACT_PROJECTS_ROOT =
//   "/home/ubuntu/creative_ai/tmp/react-gen";

const REACT_PROJECTS_ROOT = path.resolve(
    process.cwd(),
    "tmp",
    "react-gen"
);

export const customizeProject = async (req, res) => {
    try {

        const {
            requestId,
            resolvedInstruction,
            customizationTier,
            elements,
            attachments
        } = req.body;

        const { projectId } =
            req.params;

        if (!projectId) {
            return res.status(400).json({
                success: false,
                message: "projectId is required"
            });
        }


        if (
            !resolvedInstruction &&
            !(
                Array.isArray(elements) &&
                elements.length
            ) &&
            !(
                Array.isArray(attachments) &&
                attachments.length
            )
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Customization instruction is required"
            });
        }


        const projectPath =
            path.join(
                REACT_PROJECTS_ROOT,
                projectId
            );


        const getAnalyzerOutput =
            await getSecureData(
                "ai_generation_logs",
                `WHERE template_public_id = ?
                 ORDER BY id DESC
                 LIMIT 1`,
                [projectId]
            );


        const getPreivewID =
            await getSecureSelectedColumn(
                "preview_id",
                "user_templates_no",
                `WHERE public_template_id = ?
                 ORDER BY id DESC
                 LIMIT 1`,
                [projectId]
            );


        const previewId =
            getPreivewID?.[0]?.preview_id ||
            null;


        const analyzerOutput =
            getAnalyzerOutput?.[0]?.planner_json ||
            null;


        /*
         * Final request received from
         * the customization chatbot.
         */
        const customizationRequest = {

            requestId:
                requestId || null,

            resolvedInstruction:
                resolvedInstruction || "",

            customizationTier:
                customizationTier || null,

            elements:
                Array.isArray(elements)
                    ? elements
                    : [],

            attachments:
                Array.isArray(attachments)
                    ? attachments
                    : []
        };


        console.log(
            "[Customize API] Request:",
            customizationRequest
        );


        const result =
            await customizationPipeline({

                projectId,

                projectPath,

                customizationRequest,

                analyzerOutput,

                previewId,

                userId:
                    req.user?.id || null
            });


        return res.status(202).json({

            success: true,

            projectId,

            previewId,

            requestId:
                requestId || null,

            customization:
                result.customization,

            assets:
                result.assets || []
        });

    } catch (error) {

        console.error(
            "customizeProject error:",
            error
        );

        return res.status(500).json({

            success: false,

            message:
                "Customization failed"
        });
    }
};


export const uploadCustomizationAssets = async (req, res) => {
    try {

        
        const { projectId } = req.params;
        const files = req.files || [];

        if (!projectId) {
            return res.status(400).json({
                success: false,
                message: "projectId is required"
            });
        }

        if (files.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one file is required"
            });
        }

        const projectPath = path.join(
            REACT_PROJECTS_ROOT,
            projectId
        );

        const customAssetsPath = path.join(
            projectPath,
            "public",
            "assets",
            "custom"
        );

        /*
         * Make sure custom asset directory exists.
         */
        await fs.promises.mkdir(
            customAssetsPath,
            {
                recursive: true
            }
        );


        /*
         * Get preview ID because the frontend
         * needs a public asset URL.
         */
        const getPreivewID =
            await getSecureSelectedColumn(
                "preview_id",
                "user_templates_no",
                `WHERE public_template_id = ?
                 ORDER BY id DESC LIMIT 1`,
                [projectId]
            );

        
        const previewId =
            getPreivewID?.[0]?.preview_id ||
            null;


        if (!previewId) {
            return res.status(404).json({
                success: false,
                message: "Preview not found for this project"
            });
        }


        const assets = [];


        /*
         * Process multiple uploaded files.
         */
        for (const file of files) {

            const extension =
                path
                    .extname(
                        file.originalname
                    )
                    .toLowerCase();


            const assetId =
                crypto.randomUUID();


            const fileName =
                `${assetId}${extension}`;


            const finalPath =
                path.join(
                    customAssetsPath,
                    fileName
                );


            /*
             * Move uploaded temporary file
             * into project's custom assets folder.
             */
            await fs.promises.rename(
                file.path,
                finalPath
            );


            /*
             * Determine file type.
             */
            let type = "other";

            if (
                file.mimetype &&
                file.mimetype.startsWith(
                    "image/"
                )
            ) {
                type = "image";

            } else if (
                file.mimetype &&
                file.mimetype.startsWith(
                    "video/"
                )
            ) {
                type = "video";

            } else if (
                file.mimetype &&
                file.mimetype.startsWith(
                    "audio/"
                )
            ) {
                type = "audio";
            }


            const url = assetUrl(
                `/project/${projectId}/assets/custom/${fileName}`
            );


            assets.push({
                id: assetId,

                type,

                mimeType:
                    file.mimetype ||
                    null,

                originalName:
                    file.originalname,

                fileName,

                url
            });
        }


        return res.status(200).json({
            success: true,

            projectId,

            assets
        });

    } catch (error) {

        console.error(
            "uploadCustomizationAssets error:",
            error
        );

        return res.status(500).json({
            success: false,
            message:
                "File upload failed"
        });
    }
};

