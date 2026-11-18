import db from "../config/db.js";

const TABLE_NAME = "build_error_report";

export async function getNextBuildErrorAttempt(templatePublicId) {
  const rows = await db.query(
    `SELECT COALESCE(MAX(attempt), 0) + 1 AS nextAttempt
     FROM ${TABLE_NAME}
     WHERE template_public_id = ?`,
    [templatePublicId]
  );

  return Number(rows?.[0]?.nextAttempt || 1);
}

export async function insertBuildErrorReport(
  templatePublicId,
  errorMessage = ""
) {
  if (!templatePublicId) {
    return null;
  }

  const attempt = await getNextBuildErrorAttempt(templatePublicId);

  return db.query(
    `INSERT INTO ${TABLE_NAME} (template_public_id, attempt, error_messages)
     VALUES (?, ?, ?)`,
    [templatePublicId, attempt, String(errorMessage || "").trim()]
  );
}
