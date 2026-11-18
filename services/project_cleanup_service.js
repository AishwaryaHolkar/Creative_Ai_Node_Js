import fs from "fs/promises";
import path from "path";
import db from "../config/db.js";

const DEFAULT_REACT_GEN_ROOT = "/home/ubuntu/creative_ai_dev/tmp/react-gen";

const resolveCleanupRoot = () => {
  const configured =
    process.env.REACT_GEN_CLEANUP_PATH ||
    process.env.REACT_GEN_TMP_PATH ||
    DEFAULT_REACT_GEN_ROOT;
  return path.resolve(configured);
};

const isPathInsideRoot = (rootPath, targetPath) => {
  const normalizedRoot = path.resolve(rootPath);
  const normalizedTarget = path.resolve(targetPath);
  return (
    normalizedTarget === normalizedRoot ||
    normalizedTarget.startsWith(`${normalizedRoot}${path.sep}`)
  );
};

export const cleanupOldUnsubscribedGeneratedProjects = async () => {
  const rootPath = resolveCleanupRoot();

  let eligibleRows = [];
  try {
    eligibleRows = await db.query(
      `
        SELECT
          ut.public_template_id,
          ut.user_id,
          ut.created_at
        FROM user_templates_no ut
        WHERE ut.public_template_id IS NOT NULL
          AND TRIM(ut.public_template_id) <> ''
          AND ut.created_at < (NOW() - INTERVAL 30 DAY)
          AND NOT EXISTS (
            SELECT 1
            FROM user_subscriptions us
            JOIN subscription_plans sp ON sp.plan_key = us.plan_key
            WHERE us.user_id = ut.user_id
              AND UPPER(COALESCE(sp.plan_type, 'FREE')) <> 'FREE'
          )
      `,
    );
  } catch (error) {
    console.error(
      "Generated project cleanup query failed:",
      error?.message || error,
    );
    return;
  }

  if (!Array.isArray(eligibleRows) || eligibleRows.length === 0) {
    console.log(
      `[cleanup] No eligible generated projects found under ${rootPath}`,
    );
    return;
  }

  let deletedCount = 0;
  let missingCount = 0;
  let failedCount = 0;

  for (const row of eligibleRows) {
    const templateId = String(row?.public_template_id || "").trim();
    if (!templateId) continue;

    const targetPath = path.resolve(rootPath, templateId);
    if (!isPathInsideRoot(rootPath, targetPath)) {
      failedCount += 1;
      console.warn(
        `[cleanup] Skipped unsafe path for template ${templateId}: ${targetPath}`,
      );
      continue;
    }

    try {
      await fs.access(targetPath);
    } catch (_err) {
      missingCount += 1;
      continue;
    }

    try {
      await fs.rm(targetPath, { recursive: true, force: true });
      deletedCount += 1;
    } catch (error) {
      failedCount += 1;
      console.error(
        `[cleanup] Failed to remove ${targetPath}:`,
        error?.message || error,
      );
    }
  }

  console.log(
    `[cleanup] Generated projects cleanup done. eligible=${eligibleRows.length}, deleted=${deletedCount}, missing=${missingCount}, failed=${failedCount}`,
  );
};
