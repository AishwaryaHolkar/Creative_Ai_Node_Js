import fs from "fs/promises";
import path from "path";
import db from "../../config/db.js";
import crypto from "crypto";
import { customAlphabet } from "nanoid";
const nanoid = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 6);
const publicTemplateId = crypto.randomUUID();
const previewId = nanoid();
import {
  getSecureSelectedColumn,
  updateSecureData,
  deleteSecureData,
  insertData,
} from "../../models/common.js";

export const generateProjectCode = async (req, res) => {
    try {
        const {
            clientEnquryId,
        } = req.body;

        const user_id = req.user.id;

        const publicTemplateId = crypto.randomUUID();
        const previewId = nanoid();

        // 🔹 1. Get project info
        const userProject = await getSelectedColumn(
            "id,type,description",
            "builder_projects",
            `WHERE id = '${project_id}'`,
        );

        if (!userProject.length) {
            return handleError(res, 404, "Project not found");
        }

        const clientID = await getSelectedColumn(
            "id",
            "tbl_clientlnqueries",
            `WHERE public_id = '${clientEnquryId}'`,
        );

        if (!clientID.length) {
            return handleError(res, 404, "Client inquiry not found");
        }

        const project_type = userProject[0].type;
        const project_description = userProject[0].description;

        const subFeaturesData = await fetchSubfeaturesProjects(project_id);
        const subFeaturesName = [
            ...new Set(
                subFeaturesData.flatMap((item) =>
                    item.subFeatures
                        ? item.subFeatures.split(",").map((s) => s.trim())
                        : [],
                ),
            ),
        ];
        // 🔹 3. Run AI in background (optional)
        if (socket_id) {
            runAIPreview(socket_id, project_type, subFeaturesName);
        }

        // 🔹 5. Insert template tracking
        const templateTracking = await insertData("user_templates_no", {
            user_id,
            public_template_id: publicTemplateId,
            preview_id: previewId,
            inquiry_id: clientID[0].id,
        });

        const templateId = templateTracking.insertId;

        let query = `
      SELECT id, variation_no, url
      FROM builder_projects_react_build
      WHERE project_id = ?
    `;

        let params = [project_id];

        // 🔹 Exclude already used variations
        if (excludeVariations.length > 0) {
            const placeholders = excludeVariations.map(() => "?").join(",");
            query += ` AND variation_no NOT IN (${placeholders})`;
            params.push(...excludeVariations);
        }

        query += ` ORDER BY RAND() LIMIT 1`;

        const rows = await db.query(query, params);

        // 🔴 Edge case: all variations exhausted
        if (!rows.length) {
            return handleSuccess(res, 200, "All variations exhausted", {
                done: true,
                variationsUsed: excludeVariations,
            });
        }

        const selected = rows[0];

        const compltedData = {
            user_id,
            project_id,
            react_build_url: selected.url,
            inquiry_id: clientID[0].id,
            react_build_status: 1,
            template_id: templateId,
            variation_no: selected.variation_no,
        };

        const tempalteNo = await insertData(
            "user_completed_template",
            compltedData,
        );

        if (tempalteNo.insertId > 1) {
            // await updateSecureData("tbl_clientlnqueries", { currentRoutes: `/ai-preview/${clientEnquryId}` }, `WHERE id = ${clientEnquryId}`);
            await updateSecureData(
                "tbl_clientlnqueries",
                { currentRoutes: `/code-generator/${clientEnquryId}` },
                "WHERE public_id = ?",
                [clientEnquryId],
            );
        }
        return handleSuccess(res, 200, "Preview generated", {
            variation: selected.variation_no,
            previewId,
            templateId: publicTemplateId,
        });
    } catch (err) {
        console.error("❌ generateProjectCode error:", err);
        return handleError(res, 500, err.message);
    }
};


export async function createTemplate(userId, clientEnquryId) {
    try {
        const user_id = userId;

        const publicTemplateId = crypto.randomUUID();
        const previewId = nanoid();

        const clientID = await getSecureSelectedColumn(
            "id",
            "tbl_clientlnqueries",
            `WHERE public_id = ? and userId = ?`,
            [clientEnquryId, userId]
        );

        if (!clientID.length) {
            const error = new Error("Client inquiry not found");
            error.statusCode = 404;
            throw error;
        }

        const getVariationNo = await getSecureSelectedColumn(
            "COALESCE(MAX(variation_no), 0) AS max_variation_no",
            "user_templates_no",
            `WHERE user_id = ? AND inquiry_id = ?`,
            [userId, clientID[0].id]
        );

        const variation_no =
            Number(getVariationNo?.[0]?.max_variation_no || 0) + 1;


        // 🔹 5. Insert template tracking
        const templateTracking = await insertData("user_templates_no", {
            user_id,
            public_template_id: publicTemplateId,
            preview_id: previewId,
            inquiry_id: clientID[0].id,
            build_by: "ai",
            variation_no
        });

        const templateId = templateTracking.insertId;

        return { templateId, publicTemplateId, previewId , variation_no};

    } catch (err) {
        console.error("❌ generateProjectCode error:", err);
        const error = err instanceof Error
            ? err
            : new Error(String(err || "Failed to create template"));

        if (!error.message?.startsWith("Failed to create template:")) {
            error.message = `Failed to create template: ${error.message}`;
        }

        throw error;
    }
};
