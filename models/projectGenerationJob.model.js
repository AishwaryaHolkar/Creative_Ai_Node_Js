import { getSecureData, insertData, updateSecureData } from "./common.js";

const TABLE_NAME = "project_generation_jobs";

function parseJsonValue(value) {
  if (!value) {
    return null;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}

function normalizeJobRow(row) {
  if (!row) {
    return null;
  }

  return {
    ...row,
    result_json: parseJsonValue(row.result_json),
    error_json: parseJsonValue(row.error_json),
    meta_json: parseJsonValue(row.meta_json),
  };
}

export async function createProjectGenerationJob(payload) {
  const result = await insertData(TABLE_NAME, payload);
  return {
    id: result?.insertId || null,
    ...payload,
  };
}

export async function findActiveProjectGenerationJob(userId, inquiryPublicId) {
  const rows = await getSecureData(
    TABLE_NAME,
    `WHERE user_id = ? AND inquiry_public_id = ? AND status IN ('PENDING', 'RUNNING')
     ORDER BY id DESC LIMIT 1`,
    [userId, inquiryPublicId],
  );

  return normalizeJobRow(rows?.[0] || null);
}

export async function findAnyActiveProjectGenerationJobByUser(userId) {
  const rows = await getSecureData(
    TABLE_NAME,
    `WHERE user_id = ? ORDER BY id DESC LIMIT 1`,
    [userId],
  );

  const latestJob = normalizeJobRow(rows?.[0] || null);
  if (!latestJob) {
    return null;
  }

  return ["PENDING", "RUNNING"].includes(String(latestJob.status || "").toUpperCase())
    ? latestJob
    : null;
}

export async function getProjectGenerationJobByJobId(jobId, userId) {
  const rows = await getSecureData(
    TABLE_NAME,
    `WHERE job_id = ? AND user_id = ? LIMIT 1`,
    [jobId, userId],
  );

  return normalizeJobRow(rows?.[0] || null);
}

export async function updateProjectGenerationJob(jobId, data) {
  return updateSecureData(TABLE_NAME, data, `WHERE job_id = ?`, [jobId]);
}

export async function updateProjectGenerationJobMeta(
  jobId,
  userId,
  partialMeta = {}
) {
  const job = await getProjectGenerationJobByJobId(jobId, userId);

  let existingMeta = {};

  if (job?.meta_json) {
    try {
      existingMeta =
        typeof job.meta_json === "string"
          ? JSON.parse(job.meta_json)
          : job.meta_json;
    } catch (err) {
      existingMeta = {};
    }
  }

  return updateProjectGenerationJob(jobId, {
    meta_json: JSON.stringify({
      ...existingMeta,
      ...partialMeta,
    }),
  });
}
