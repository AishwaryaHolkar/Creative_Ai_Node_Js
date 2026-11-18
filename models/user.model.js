import db from "../config/db.js";
const CUSTOMIZATION_HISTORY_JSON_COLUMNS = [
  "decision_json",
  "project_snapshot_json",
  "execution_plan_json",
  "assumptions_json",
  "pending_questions_json",
  "changed_files_json",
  "verification_json",
  "result_summary_json",
];

let customizationHistoryColumnCache = null;

function safeParseJson(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "object") {
    return value;
  }

  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function serializeCustomizationAiResponse(value) {
  if (value === undefined) {
    return null;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === "string") {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

async function getCustomizationHistoryWritableColumns() {
  if (customizationHistoryColumnCache) {
    return customizationHistoryColumnCache;
  }

  try {
    const placeholders = CUSTOMIZATION_HISTORY_JSON_COLUMNS.map(() => "?").join(", ");
    const rows = await db.query(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = DATABASE()
         AND table_name = 'customization_prompt_history'
         AND column_name IN (${placeholders})`,
      CUSTOMIZATION_HISTORY_JSON_COLUMNS,
    );

    customizationHistoryColumnCache = new Set(
      (rows || []).map((row) => String(row.column_name || "").trim()).filter(Boolean),
    );
  } catch (error) {
    console.warn("[DB INFO] customization_prompt_history column probe failed:", error?.message || error);
    customizationHistoryColumnCache = new Set();
  }

  return customizationHistoryColumnCache;
}

function buildStructuredCustomizationStatePayload(state = {}) {
  const payload = {};
  const columnValueMap = {
    decision_json: state.decision ?? state.decision_json ?? null,
    project_snapshot_json: state.project_snapshot ?? state.projectSnapshot ?? state.project_snapshot_json ?? null,
    execution_plan_json: state.execution_plan ?? state.executionPlan ?? state.execution_plan_json ?? null,
    assumptions_json: state.safe_assumptions ?? state.safeAssumptions ?? state.assumptions_json ?? null,
    pending_questions_json: state.pending_questions ?? state.pendingQuestions ?? state.pending_questions_json ?? null,
    changed_files_json: state.changed_files ?? state.changedFiles ?? state.changed_files_json ?? null,
    verification_json: state.verification ?? state.verification_json ?? null,
    result_summary_json: state.result_summary ?? state.resultSummary ?? state.result_summary_json ?? null,
  };

  for (const key of CUSTOMIZATION_HISTORY_JSON_COLUMNS) {
    const value = columnValueMap[key] ?? state[key];
    if (value !== undefined && value !== null) {
      payload[key] = serializeCustomizationAiResponse(value);
    }
  }

  payload.ai_response = serializeCustomizationAiResponse(state);
  return payload;
}

async function mergeStructuredCustomizationState(id, patch = {}) {
  const rows = await db.query(
    "SELECT ai_response FROM customization_prompt_history WHERE id = ? LIMIT 1",
    [id],
  );
  const current = safeParseJson(rows?.[0]?.ai_response);
  const merged =
    current && typeof current === "object" && !Array.isArray(current)
      ? { ...current, ...patch }
      : { ...patch };

  return merged;
}
/**=======================user model start =====================================*/
export const isUsersExistsOrNot = async (email) => {
  return db.query("SELECT * FROM tbl_users WHERE email = ?", [email]);
};
export const isUsersExistsBoth = async (emailOrPhone) => {
  return db.query(
    "SELECT * FROM tbl_users WHERE email = ? OR phoneNumber = ?",
    [emailOrPhone, emailOrPhone],
  );
};

export const userRegistration = async (data) => {
  return db.query("INSERT INTO tbl_users SET ?", [data]);
};

export const getUserDetails = async (data) => {
  return db.query("SELECT * FROM tbl_users WHERE email = ?", [data]);
};

export const updateUserToken = async (token, email) => {
  const query = "UPDATE tbl_users SET genToken = ? WHERE email = ?";
  return db.query(query, [token, email]);
};

export const fetchUsersByToken = async (genToken) => {
  return db.query("SELECT * FROM tbl_users WHERE genToken = ?", [genToken]);
};

export const updateUserPassword = async (password, token) => {
  const query =
    "UPDATE tbl_users SET password = ?, genToken = '' WHERE genToken = ?";
  return db.query(query, [password, token]);
};

export const fetchUsersById = async (id) => {
  return db.query("SELECT * FROM tbl_users WHERE id = ?", [id]);
};

export const changePassword = async (password, id) => {
  const query = "UPDATE tbl_users SET password = ? WHERE id = ?";
  return db.query(query, [password, id]);
};

export const fetchProjectDeatils = async () => {
  return db.query("SELECT * FROM builder_projects");
};

export const insertFreeDemo = async (data) => {
  return db.query("INSERT INTO tbl_usersfreedemo SET ?", [data]);
};

export const fetchUsersFreeDemo = async () => {
  return db.query("SELECT * FROM tbl_usersfreedemo");
};

export const fetchUsersFreeDemoByid = async (id) => {
  return db.query("SELECT * FROM tbl_usersfreedemo WHERE id = ?", [id]);
};

export const insertTellaboutUs = async (updatedFields, id) => {
  const keys = Object.keys(updatedFields);
  const values = Object.values(updatedFields);
  const setClause = keys.map((key) => `${key} = ?`).join(", ");
  values.push(id);
  const query = `UPDATE tbl_usersfreedemo SET ${setClause} WHERE id = ?`;
  return db.query(query, values);
};

export const fetchProjectFeaturesDeatils = async (id) => {
  const query = `SELECT sf.subFeaturesName, f.featuresName, f.id AS featuredId,
                   p.estimated_time,sf.price AS subFeaturedPrice
                   FROM tbl_projectsfeatures pf
                   JOIN tbl_subfeatures sf ON sf.id = pf.subFeatureId
                   JOIN tbl_features f ON f.id = sf.featureId
                   JOIN tbl_projectdeatils p ON p.id = pf.projectId
                   WHERE projectId = ?`;
  return db.query(query, [id]);
};

export const fetchFeaturesAndSubFeatures = async () => {
  const query = `SELECT f.id , sf.subFeaturesName, f.featuresName 
                   FROM builder_features f
                   JOIN builder_subfeatures sf ON sf.featureId = f.id`;
  return db.query(query);
};

export const countProductSubFeatures = async (id) => {
  return db.query(
    "SELECT * FROM project_subfeatures_mapping WHERE projectId = ?",
    [id],
  );
};

export const addClientsQuries = async (updatedFields, publicId) => {
  const keys = Object.keys(updatedFields);

  if (keys.length === 0) {
    throw new Error("No fields to update");
  }

  const values = Object.values(updatedFields);

  const setClause = keys.map((key) => `${key} = ?`).join(", ");

  const query = `
      UPDATE tbl_clientlnqueries 
      SET ${setClause} 
      WHERE public_id = ?
    `;

  return db.query(query, [...values, publicId]);
};

export const insertClientInquries = async (data) => {
  return db.query("INSERT INTO tbl_clientlnqueries SET ?", [data]);
};
export const insertUserPayment = async (data) => {
  return db.query("INSERT INTO tbl_userpaymentdetails SET ?", [data]);
};

export const fetchClientsInquriesById = async (id) => {
  return db.query("SELECT * FROM tbl_clientlnqueries WHERE id = ?", [id]);
};

export const insertClientInstallmentPlan = async (values) => {
  return db.query(`INSERT INTO tbl_installmentplan (clientInqueryId, dueDate, projectStage, amount) 
    VALUES ${values}`);
};

export const fetchAllProjectsClientId = async (id) => {

  const result = await db.query(
    `SELECT
       q.*,
       (
         SELECT utn.public_template_id
         FROM user_templates_no utn
         WHERE utn.inquiry_id = q.id
         ORDER BY
           COALESCE(utn.selected_deployment, 0) DESC,
           COALESCE(utn.build_status, 0) DESC,
           utn.id DESC
         LIMIT 1
       ) AS public_template_id,
       (
         SELECT cdr.created_at
         FROM custom_domain_deployment_requests cdr
         WHERE cdr.user_id = q.userId
           AND cdr.inquiry_id = q.id
         ORDER BY cdr.created_at DESC
         LIMIT 1
       ) AS deployment_start_at
     FROM tbl_clientlnqueries q
     WHERE q.userId = ?
       AND q.build_status = 1
     ORDER BY q.id DESC`,
    [id]
  );

  if (!result.length) {
    return [];
  }

  const inquiryIds =
    result
      .map(item => item.public_id)
      .filter(Boolean);

  const conversations =
    await findLatestCustomizationConversationByInquiryIds(
      inquiryIds,
      id
    );

  /*
   * Latest conversation per inquiry
   */
  const conversationMap = new Map();

  for (const conversation of conversations) {

    if (
      !conversationMap.has(
        conversation.inquiry_id
      )
    ) {
      conversationMap.set(
        conversation.inquiry_id,
        conversation.customization_conversation_id
      );
    }
  }

  return result.map(item => ({
    ...item,

    customization_conversation_id:
      conversationMap.get(
        item.public_id
      ) || null
  }));
};


export async function findLatestCustomizationConversationByInquiryIds(
  inquiryIds = [],
  userId
) {
  if (!inquiryIds.length || !userId) {
    return [];
  }

  const placeholders =
    inquiryIds.map(() => "?").join(",");

  return db.query(
    `
      SELECT
        inquiry_id,
        public_id AS customization_conversation_id
      FROM customization_conversations
      WHERE user_id = ?
        AND inquiry_id IN (${placeholders})
      ORDER BY id DESC
    `,
    [
      userId,
      ...inquiryIds
    ]
  );
}
export const inserUpdateCurrencyRate = async (
  currency_code,
  rate,
  todays_date,
) => {
  const query = `
        INSERT INTO currency_rates (currency_code, rate, todays_date)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE
            rate = VALUES(rate),
            todays_date = VALUES(todays_date)
    `;

  return db.query(query, [currency_code, rate, todays_date]);
};
export const fetchProjectSubfeaturesCount = async (
  limit,
  offset,
  searchKey,
) => {
  let query = `
      SELECT 
        bp.id,
        bp.projectName,
        bp.projectImage,
        bp.contain,
        COUNT(bpm.id) AS subFeaturesCount
      FROM builder_projects bp
      LEFT JOIN project_subfeatures_mapping bpm 
        ON bp.id = bpm.projectId
      WHERE (? IS NULL OR LOWER(bp.projectName) LIKE LOWER(?)) and bp.status =1
      GROUP BY bp.id
      LIMIT ? OFFSET ?;
    `;

  const params = [searchKey || null, `%${searchKey || ""}%`, limit, offset];

  return db.query(query, params);
};
export const fetchProjectSubfeaturesCountByIds = async (ids) => {
  if (!ids || ids.length === 0) return [];

  const placeholders = ids.map(() => "?").join(", "); // ?, ?, ?, ...
  return db.query(
    `
        SELECT 
            bp.id,
            bp.projectName,
            bp.projectImage,
            bp.contain,
            COUNT(bpm.id) AS subFeaturesCount
        FROM builder_projects bp
        LEFT JOIN project_subfeatures_mapping bpm 
            ON bp.id = bpm.projectId
        WHERE bp.id IN (${placeholders})
        GROUP BY bp.id 
      `,
    ids,
  );
};

export const getAllfeatureSubfeatures = async (limit, offset) => {
  return db.query(
    `SELECT 
            f.id AS featureId,
            f.embeddings,
            f.featuresName,
            COALESCE(
                (SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                        'id', sf.id,
                        'subFeatureName', sf.subFeaturesName,
                        'estimated_time', sf.estimated_time
                    )
                )
                FROM builder_subfeatures sf 
                WHERE sf.featureId = f.id
                ORDER BY sf.id ASC),
                JSON_ARRAY()
            ) AS subFeatures
        FROM builder_features f
        GROUP BY f.id, f.featuresName
        `,
  );
};

export const fetchProjectsFeaturesSubfeatures = async (id) => {
  return db.query(
    `SELECT 
    f.id   AS featureId,
    f.featuresName AS featureName,
    COALESCE(
        JSON_ARRAYAGG(
            JSON_OBJECT(
                'id', sf.id,
                'subFeatureName', sf.subFeaturesName,
                'estimated_time', sf.estimated_time
            )
        ), JSON_ARRAY()
    ) AS subFeatures
FROM project_subfeatures_mapping pfs
JOIN builder_features f     ON f.id = pfs.featureId
JOIN builder_subfeatures sf ON sf.id = pfs.subFeatureId
WHERE pfs.projectId = ?
GROUP BY f.id, f.featuresName
ORDER BY MIN(pfs.id);`,
    [id],
  );
};

export const fetchCartItems = async (user_id) => {
  return db.query(
    "SELECT c.id, c.product_id, c.quantity, p.name, p.price, p.image_url FROM cart c JOIN products p ON c.product_id = p.id WHERE c.user_id = ?",
    [user_id],
  );
};
export const insert_project_layout = async (
  user_id,
  inquiryId,
  project_id,
  sub_feature_id,
  trigger_id,
  base_layout_id,
  selectedStructure,
  templateId,
) => {
  return db.query(
    `
    INSERT INTO user_template_layouts
    (
      user_id,
      inquiry_id,
      project_id,
      template_id,
      sub_feature_id,
      trigger_id,
      base_layout_id,
      structure_json
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      base_layout_id = VALUES(base_layout_id),
      structure_json = VALUES(structure_json),
      trigger_id = VALUES(trigger_id)
    `,
    [
      user_id,
      inquiryId,
      project_id,
      templateId,
      sub_feature_id,
      trigger_id,
      base_layout_id,
      JSON.stringify(selectedStructure),
    ],
  );
};

export const insert_user_design = async (
  user_id,
  inquiryId,
  project_id,
  template_id,
  response,
  react_files,
) => {
  return db.query(
    `
    INSERT INTO user_completed_template
    (
      user_id,
      project_id,
      inquiry_id,
      template_id,
      preview_html_css,
      react_code_file
    )
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      preview_html_css = VALUES(preview_html_css)
    `,
    [
      user_id,
      project_id,
      inquiryId,
      template_id,
      JSON.stringify(response),
      JSON.stringify(react_files),
    ],
  );
};

export const getUserSubscriptionPlan = async (user_id) => {
  return db.query(
    `SELECT 
      us.subscription_id,
      us.status,
      us.start_date,
      us.next_charge_date,
      us.plan_type AS user_plan_type,
      us.is_intro,
      sp.plan_key,
      sp.plan_type,
      sp.amount AS charged_amount,
      sp.currency AS charged_currency,
      sp.display_amount,
      sp.display_currency,
      sp.discount_percent,
      sp.billing_interval,
      COALESCE(cp.max_projects, 1) AS project_limit,
      COALESCE(cp.max_pages, 1) AS template_limit,
      COALESCE(cp.max_pages, 1) AS variation_limit,
      COALESCE(cp.credit_points, 0) AS credits_per_cycle,
      CASE
        WHEN cp.grant_cycle = 'YEARLY' OR sp.billing_interval = 'YEAR' THEN 'YEAR'
        WHEN cp.grant_cycle = 'QUARTERLY' OR sp.billing_interval = 'QUARTER' THEN 'QUARTER'
        ELSE 'MONTH'
      END AS credit_grant_interval,
      COALESCE(cp.max_projects, 1) AS max_projects,
      COALESCE(cp.max_pages, 1) AS max_pages,
      COALESCE(cp.topup_allowed, 0) AS topup_allowed,
      COALESCE(cp.can_deploy, 0) AS can_deploy,
      COALESCE(cp.support_type, 'NONE') AS support_type,
      COALESCE(cp.github_integration, 0) AS github_integration,
      COALESCE(cp.custom_features, 0) AS custom_features,
      COALESCE(cp.can_delete, 0) AS can_delete
    FROM user_subscriptions us
    JOIN subscription_plans sp 
      ON us.plan_key = sp.plan_key
    LEFT JOIN credit_plans cp
      ON cp.subscription_plan_id = sp.id
      AND cp.plan_source_type = 'SUBSCRIPTION'
      AND cp.is_active = 1
    WHERE us.user_id = ?
      AND sp.is_active = 1
    ORDER BY
      CASE
        WHEN us.status = 'ACTIVE' THEN 0
        WHEN us.status = 'BANK_APPROVAL_PENDING' THEN 1
        WHEN us.status = 'CANCELLED' THEN 2
        WHEN us.status = 'SCHEDULED' THEN 3
        WHEN us.status = 'PENDING' THEN 4
        WHEN us.status = 'FAILED' THEN 5
        WHEN us.status = 'USER_NOT_PROCESSED' THEN 6
        ELSE 7
      END,
      CASE WHEN sp.plan_type = 'FREE' THEN 1 ELSE 0 END,
      us.created_at DESC
    LIMIT 1`,
    [user_id],
  );
};
export const getUserSubscription = async (user_id) => {
  return db.query(
    `SELECT 
      us.subscription_id,
      us.status,
      us.plan_key,
      us.plan_type AS user_plan_type,
      us.is_intro,
      sp.plan_name,
      sp.plan_type,
      COALESCE(cp.max_projects, 1) AS project_limit,
      COALESCE(cp.max_pages, 1) AS template_limit,
      COALESCE(cp.max_pages, 1) AS variation_limit,
      COALESCE(cp.credit_points, 0) AS credits_per_cycle,
      CASE
        WHEN cp.grant_cycle = 'YEARLY' OR sp.billing_interval = 'YEAR' THEN 'YEAR'
        WHEN cp.grant_cycle = 'QUARTERLY' OR sp.billing_interval = 'QUARTER' THEN 'QUARTER'
        ELSE 'MONTH'
      END AS credit_grant_interval,
      COALESCE(cp.max_projects, 1) AS max_projects,
      COALESCE(cp.max_pages, 1) AS max_pages,
      COALESCE(cp.topup_allowed, 0) AS topup_allowed,
      COALESCE(cp.can_deploy, 0) AS can_deploy,
      COALESCE(cp.support_type, 'NONE') AS support_type,
      COALESCE(cp.github_integration, 0) AS github_integration,
      COALESCE(cp.custom_features, 0) AS custom_features,
      COALESCE(cp.can_delete, 0) AS can_delete,
      sp.display_amount,
      sp.discount_percent,
      sp.billing_interval,
      us.start_date,
      us.next_charge_date
    FROM user_subscriptions us
    JOIN subscription_plans sp 
      ON us.plan_key = sp.plan_key
    LEFT JOIN credit_plans cp
      ON cp.subscription_plan_id = sp.id
      AND cp.plan_source_type = 'SUBSCRIPTION'
      AND cp.is_active = 1
    WHERE us.user_id = ?
      AND sp.is_active = 1
    ORDER BY
      CASE
        WHEN us.status = 'ACTIVE' THEN 0
        WHEN us.status = 'BANK_APPROVAL_PENDING' THEN 1
        WHEN us.status = 'CANCELLED' THEN 2
        WHEN us.status = 'SCHEDULED' THEN 3
        WHEN us.status = 'PENDING' THEN 4
        WHEN us.status = 'FAILED' THEN 5
        WHEN us.status = 'USER_NOT_PROCESSED' THEN 6
        ELSE 7
      END,
      CASE WHEN sp.plan_type = 'FREE' THEN 1 ELSE 0 END,
      us.created_at DESC
    LIMIT 1`,
    [user_id],
  );
};
export const getUserProjectCountDeployedCount = async (user_id) => {
  return db.query(
    `
      SELECT
        (
          SELECT COUNT(*)
          FROM user_templates_no
          WHERE user_id = ?
            AND COALESCE(build_status, 0) = 1
        ) AS total_projects,
        (
          SELECT COALESCE(
            SUM(
              CASE
                WHEN COALESCE(build_status, 0) = 1 THEN project_deployed
                ELSE 0
              END
            ),
            0
          )
          FROM tbl_clientlnqueries
          WHERE userId = ?
        ) AS deployed_projects;
    `,
    [user_id, user_id],
  );
};

export const getLatestPayment = async (subscription_id) => {
  return db.query(
    `
        SELECT *
        FROM subscription_payments
        WHERE subscription_id = ?
         ORDER BY cycle_number DESC, created_at DESC
        LIMIT 1
      `,
    [subscription_id],
  );
};

export const getTemplateByPublicId = async (publicId) => {
  return db.query(
    "SELECT * FROM user_templates_no WHERE public_template_id = ?",
    [publicId],
  );
};

export const insertCustomizationPromptHistory = async (data) => {
  return db.query("INSERT INTO customization_prompt_history SET ?", [data]);
};

export const updateCustomizationPromptHistoryBuildStatus = async (
  id,
  build_status,
) => {
  return db.query(
    "UPDATE customization_prompt_history SET build_status = ? WHERE id = ?",
    [build_status, id],
  );
};

export const updateCustomizationPromptAiResponse = async (
  id,
  ai_response,
) => {
  const structuredValue =
    typeof ai_response === "object" && ai_response !== null
      ? ai_response
      : safeParseJson(ai_response);

  if (structuredValue && typeof structuredValue === "object" && !Array.isArray(structuredValue)) {
    const writableColumns = await getCustomizationHistoryWritableColumns();
    const payload = buildStructuredCustomizationStatePayload(structuredValue);

    for (const column of CUSTOMIZATION_HISTORY_JSON_COLUMNS) {
      if (!writableColumns.has(column)) {
        delete payload[column];
      }
    }

    return db.query(
      "UPDATE customization_prompt_history SET ? WHERE id = ?",
      [payload, id],
    );
  }

  return db.query(
    "UPDATE customization_prompt_history SET ai_response = ? WHERE id = ?",
    [serializeCustomizationAiResponse(ai_response), id],
  );
};

export const updateCustomizationPromptStep = async (id, step, buildStatus, errorMessage = null) => {
  try {
    if (step === "completed" || step === "failed") {
      try {
        const rows = await db.query(
          "SELECT ai_response FROM customization_prompt_history WHERE id = ? LIMIT 1",
          [id],
        );
        const rawResponse = rows?.[0]?.ai_response;
        const parsed = safeParseJson(rawResponse);

        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const nextState = {
            ...parsed,
            current_step: step,
            build_status: buildStatus,
            final_message:
              errorMessage ||
              parsed.final_message ||
              (step === "completed"
                ? "Customization completed successfully."
                : "Customization build encountered an error."),
          };

          await updateCustomizationPromptAiResponse(id, nextState);
        } else if (step === "failed" && errorMessage) {
          await db.query(
            "UPDATE customization_prompt_history SET ai_response = ? WHERE id = ?",
            [errorMessage, id],
          );
          console.log(`[DB Sync] Stored real failure error message for customization ID ${id}: "${errorMessage}"`);
        } else if (step === "completed") {
          await db.query(
            "UPDATE customization_prompt_history SET ai_response = ? WHERE id = ?",
            ["Customization completed successfully.", id],
          );
        }
      } catch (parseErr) {
        // Preserve old behavior if structured state cannot be loaded.
      }
    }

    return await db.query(
      "UPDATE customization_prompt_history SET current_step = ?, build_status = ? WHERE id = ?",
      [step, buildStatus, id]
    );
  } catch (error) {
    if (error?.code === "ER_BAD_FIELD_ERROR" || String(error?.message).includes("current_step")) {
      console.warn("[DB WARNING] 'current_step' column missing in customization_prompt_history, falling back to build_status only.");
      return db.query(
        "UPDATE customization_prompt_history SET build_status = ? WHERE id = ?",
        [buildStatus, id]
      );
    }
    throw error;
  }
};

export const getCustomizationPromptHistoryById = async (id) => {
  return db.query(
    "SELECT * FROM customization_prompt_history WHERE id = ?",
    [id]
  );
};

export const getInquiryDetailsByTemplatePublicId = async (templatePublicId, userId) => {
  return db.query(
    `SELECT q.id AS inquiry_id, q.public_id AS inquiry_public_id
     FROM user_templates_no ut
     INNER JOIN tbl_clientlnqueries q ON q.id = ut.inquiry_id
     WHERE ut.public_template_id = ? AND ut.user_id = ?
     LIMIT 1`,
    [templatePublicId, userId]
  );
};


export const getInquiryIdByTemplateAndUser = async (
  public_template_id,
  user_id,
) => {
  return db.query(
    `SELECT inquiry_id
     FROM user_templates_no
     WHERE public_template_id = ? AND user_id = ?
     LIMIT 1`,
    [public_template_id, user_id],
  );
};

export const getInquiryByPublicIdAndUser = async (public_id, user_id) => {
  return db.query(
    `SELECT id, public_id
     FROM tbl_clientlnqueries
     WHERE public_id = ? AND userId = ?
     LIMIT 1`,
    [public_id, user_id],
  );
};

export const getCustomizationPromptHistoryByInquiryId = async (
  inquiry_id,
  user_id,
) => {
  return db.query(
    `SELECT
       id,
       user_id,
       inquiry_id,
       public_template_id,
       prompt,
       ai_response,
       build_status,
       created_at,
       updated_at
     FROM customization_prompt_history
     WHERE inquiry_id = ? AND user_id = ? AND COALESCE(is_deleted, 0) = 0
     ORDER BY id DESC`,
    [inquiry_id, user_id],
  );
};

export const getCustomizationPromptStructuredStateById = async (id) => {
  const rows = await getCustomizationPromptHistoryById(id);
  const row = rows?.[0] || null;
  const parsed = safeParseJson(row?.ai_response);

  return {
    row,
    state:
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {
            reply: typeof row?.ai_response === "string" ? row.ai_response : "",
          },
  };
};

export const updateCustomizationPromptStructuredState = async (id, patch = {}) => {
  const merged = await mergeStructuredCustomizationState(id, patch);
  return updateCustomizationPromptAiResponse(id, merged);
};

export const parseCustomizationPromptAiResponse = safeParseJson;

export const getUserTemplatesByInquiry = async (user_id, inquiryId) => {
  return db.query(
    ` 
        SELECT 
          ut.public_template_id,
          ut.selected_deployment,
          ut.variation_no
        FROM user_templates_no ut
        WHERE ut.user_id = ? and ut.inquiry_id = ?
        ORDER BY ut.created_at ASC
      `,
    [user_id, inquiryId],
  );
};

export const getProjectStatusByUrl = async (previewId) => {
  const rows = await db.query(
    "SELECT build_status FROM user_templates_no WHERE preview_id = ?",
    [previewId],
  );
  return rows;
};

export const fetchSubfeaturesProjects = async (id) => {
  return db.query(
    `
  SELECT 
    f.id AS featureId,
    f.featuresName AS featureName,
    GROUP_CONCAT(sf.subFeaturesName) AS subFeatures
  FROM project_subfeatures_mapping pfs
  JOIN builder_features f     ON f.id = pfs.featureId
  JOIN builder_subfeatures sf ON sf.id = pfs.subFeatureId
  WHERE pfs.projectId = ?
  GROUP BY f.id, f.featuresName
  ORDER BY MIN(pfs.id)
`,
    [id],
  );
};

export const getInquiryPromptByIdAndUser = async (inquiryIdOrPublicId, userId) => {
  const isUuid = typeof inquiryIdOrPublicId === "string" && inquiryIdOrPublicId.includes("-");
  if (isUuid) {
    return db.query(
      "SELECT id, public_id, user_prompt FROM tbl_clientlnqueries WHERE public_id = ? AND userId = ? LIMIT 1",
      [inquiryIdOrPublicId, userId]
    );
  } else {
    return db.query(
      "SELECT id, public_id, user_prompt FROM tbl_clientlnqueries WHERE id = ? AND userId = ? LIMIT 1",
      [Number(inquiryIdOrPublicId), userId]
    );
  }
};


export const getInquiryDetailsByInquiryId = async (user_id, inquiryId) => {
  return db.query(
    `
      SELECT
        i.*,
        ut.public_template_id
      FROM tbl_clientlnqueries i
      LEFT JOIN user_templates_no ut
        ON ut.inquiry_id = i.id
      WHERE i.public_id = ?
    `,
    [user_id, inquiryId]
  );
};

export const insertUserFeedback = async (userId, feedback_type, rating, reason, feedback_text, project_template_id) => {
  return db.query(
    `INSERT INTO user_feedback (user_id, feedback_type, rating, reason, feedback_text, project_template_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      userId,
      feedback_type,
      rating ? Number(rating) : null,
      reason ? String(reason).trim() : null,
      feedback_text ? String(feedback_text).trim() : null,
      project_template_id ? String(project_template_id).trim() : null,
    ]
  );
};

export const getProjectCodeGraph = async (project_template_id) => {
  return db.query(
    "SELECT code_graph_json FROM ai_generation_logs WHERE template_public_id = ?",
    [project_template_id],
  );
};

/**========================model end========================= */
