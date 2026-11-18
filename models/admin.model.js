import db from "../config/db.js";

import {
  getCustomizationConversationsByInquiryId
} from "./customizationConversation.model.js";
/**=======================user model start =====================================*/
export const isAdminExistsOrNot = async (email) => {
  return db.query("SELECT * FROM tbl_admin WHERE email = ?", [email]);
};

export const userRegistration = async (data) => {
  return db.query("INSERT INTO tbl_users SET ?", [data]);
};

export const updateAdminToken = async (token, email) => {
  const query = "UPDATE tbl_admin SET genToken = ? WHERE email = ?";
  return db.query(query, [token, email]);
};

export const fetchAdminByToken = async (genToken) => {
  return db.query("SELECT * FROM tbl_admin WHERE genToken = ?", [genToken]);
};

export const updateAdminPassword = async (password, token) => {
  const query =
    "UPDATE tbl_admin SET password = ?, genToken = '' WHERE genToken = ?";
  return db.query(query, [password, token]);
};

export const fetchAdminById = async (id) => {
  return db.query("SELECT * FROM tbl_admin WHERE id = ?", [id]);
};

export const changePassword = async (password, id) => {
  const query = "UPDATE tbl_admin SET password = ? WHERE id = ?";
  return db.query(query, [password, id]);
};

export const fetchAllUsers = async () => {
  return db.query("SELECT * FROM tbl_users ORDER BY id DESC");
};
export const fetchAllUsersAdmin = async ({
  page = 1,
  limit = 10,
  search = "",
  signup_from = "",
  signup_to = "",
  plan = "",
  status = "",
  includeTestingData = false,
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.max(Number.parseInt(limit, 10) || 10, 1);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  if (!includeTestingData) {
    whereClauses.push("u.email IS NOT NULL");
    whereClauses.push("TRIM(u.email) <> ''");
    whereClauses.push("UPPER(TRIM(u.email)) NOT IN ('N/A', 'NA', 'NULL')");
    whereClauses.push("LOWER(TRIM(u.email)) NOT LIKE '%ctinfotech@gmail.com%'");
    whereClauses.push("LOWER(TRIM(u.email)) NOT LIKE '%@yopmail.com%'");
    whereClauses.push("LOWER(TRIM(u.email)) NOT LIKE '%@mailinator.com%'");
  }

  const normalizedSearch = String(search || "").trim();
  const normalizedFrom = String(signup_from || "").trim();
  const normalizedTo = String(signup_to || "").trim();
  const normalizedPlan = String(plan || "").trim().toLowerCase();
  const normalizedStatus = String(status || "").trim().toLowerCase();

  if (normalizedSearch) {
    const likeSearch = `%${normalizedSearch}%`;
    whereClauses.push(
      "(u.name LIKE ? OR u.email LIKE ? OR u.phoneNumber LIKE ? OR CONCAT(COALESCE(u.country_code, ''), ' ', COALESCE(u.phoneNumber, '')) LIKE ?)",
    );
    params.push(likeSearch, likeSearch, likeSearch, likeSearch);
  }

  if (normalizedFrom) {
    whereClauses.push("DATE(u.createdAt) >= ?");
    params.push(normalizedFrom);
  }

  if (normalizedTo) {
    whereClauses.push("DATE(u.createdAt) <= ?");
    params.push(normalizedTo);
  }

  if (normalizedPlan && normalizedPlan !== "all") {
    if (normalizedPlan.includes("free")) {
      whereClauses.push("(LOWER(COALESCE(us.plan_key, '')) LIKE ? OR LOWER(COALESCE(sp.plan_name, '')) LIKE ? OR us.plan_key IS NULL)");
      params.push(`%${normalizedPlan}%`, `%${normalizedPlan}%`);
    } else {
      whereClauses.push("(LOWER(COALESCE(us.plan_key, '')) LIKE ? OR LOWER(COALESCE(sp.plan_name, '')) LIKE ?)");
      params.push(`%${normalizedPlan}%`, `%${normalizedPlan}%`);
    }
  }

  if (normalizedStatus && normalizedStatus !== "all") {
    if (normalizedStatus === "active") {
      whereClauses.push("UPPER(COALESCE(us.status, 'INACTIVE')) = 'ACTIVE'");
    } else if (normalizedStatus === "inactive") {
      whereClauses.push("UPPER(COALESCE(us.status, 'INACTIVE')) <> 'ACTIVE'");
    } else {
      whereClauses.push("LOWER(COALESCE(us.status, 'inactive')) = ?");
      params.push(normalizedStatus);
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT 
        u.*,
        COALESCE(pc.total_projects, 0) AS total_projects,
        COALESCE(cu.credits_used, 0) AS credits_used,
        COALESCE(cb.remaining_credits, 0) AS remaining_credits,
        us.id AS current_subscription_row_id,
        us.subscription_id AS current_subscription_id,
        us.plan_key AS current_subscription_plan_key,
        COALESCE(sp.plan_name, '') AS current_subscription_plan_name,
        COALESCE(sp.plan_type, us.plan_type) AS current_subscription_plan_type,
        us.status AS current_subscription_status,
        us.start_date AS current_subscription_start_date,
        us.next_charge_date AS current_subscription_next_charge_date,
        us.is_intro AS current_subscription_is_intro,
        sp.amount AS current_subscription_amount,
        sp.display_amount AS current_subscription_display_amount,
        sp.currency AS current_subscription_currency,
        DATE(u.createdAt) AS signup_date,
        CONCAT(COALESCE(u.country_code, ''), ' ', COALESCE(u.phoneNumber, '')) AS full_phone,
        COALESCE(sp.plan_name, 'Free Plan') AS plan,
        CASE
          WHEN UPPER(COALESCE(us.status, 'INACTIVE')) = 'ACTIVE' THEN 'Active'
          ELSE 'Inactive'
        END AS user_status
      FROM tbl_users u
      LEFT JOIN (
        SELECT userId, COUNT(*) AS total_projects
        FROM tbl_clientlnqueries
        GROUP BY userId
      ) pc ON pc.userId = u.id
      LEFT JOIN (
        SELECT
          ct.user_id,
          COALESCE(SUM(CASE WHEN ct.credit_delta < 0 THEN ABS(ct.credit_delta) ELSE 0 END), 0) AS credits_used
        FROM credit_transactions ct
        GROUP BY ct.user_id
      ) cu ON cu.user_id = u.id
      LEFT JOIN (
        SELECT ctb.user_id, ctb.balance_after AS remaining_credits
        FROM credit_transactions ctb
        INNER JOIN (
          SELECT user_id, MAX(id) AS max_ct_id
          FROM credit_transactions
          GROUP BY user_id
        ) latest_ct
          ON latest_ct.user_id = ctb.user_id
         AND latest_ct.max_ct_id = ctb.id
      ) cb ON cb.user_id = u.id
      LEFT JOIN user_subscriptions us
        ON us.id = (
          SELECT us2.id
          FROM user_subscriptions us2
          LEFT JOIN subscription_plans sp2
            ON sp2.plan_key = us2.plan_key
          WHERE us2.user_id = u.id
          ORDER BY
            CASE
              WHEN UPPER(us2.status) = 'ACTIVE' THEN 0
              WHEN UPPER(us2.status) = 'BANK_APPROVAL_PENDING' THEN 1
              WHEN UPPER(us2.status) = 'AUTH_PENDING' THEN 2
              WHEN UPPER(us2.status) = 'SCHEDULED' THEN 3
              WHEN UPPER(us2.status) = 'PENDING' THEN 4
              WHEN UPPER(us2.status) = 'CANCELLED' THEN 5
              WHEN UPPER(us2.status) = 'FAILED' THEN 6
              WHEN UPPER(us2.status) = 'INACTIVE' THEN 7
              ELSE 8
            END,
            CASE
              WHEN UPPER(COALESCE(sp2.plan_type, us2.plan_type, '')) = 'FREE' THEN 1
              ELSE 0
            END,
            us2.id DESC
          LIMIT 1
        )
      LEFT JOIN subscription_plans sp
        ON sp.plan_key = us.plan_key
      WHERE ${whereSql}
      ORDER BY u.id DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const totalRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM tbl_users u
      LEFT JOIN user_subscriptions us
        ON us.id = (
          SELECT us2.id
          FROM user_subscriptions us2
          LEFT JOIN subscription_plans sp2
            ON sp2.plan_key = us2.plan_key
          WHERE us2.user_id = u.id
          ORDER BY
            CASE
              WHEN UPPER(us2.status) = 'ACTIVE' THEN 0
              WHEN UPPER(us2.status) = 'BANK_APPROVAL_PENDING' THEN 1
              WHEN UPPER(us2.status) = 'AUTH_PENDING' THEN 2
              WHEN UPPER(us2.status) = 'SCHEDULED' THEN 3
              WHEN UPPER(us2.status) = 'PENDING' THEN 4
              WHEN UPPER(us2.status) = 'CANCELLED' THEN 5
              WHEN UPPER(us2.status) = 'FAILED' THEN 6
              WHEN UPPER(us2.status) = 'INACTIVE' THEN 7
              ELSE 8
            END,
            CASE
              WHEN UPPER(COALESCE(sp2.plan_type, us2.plan_type, '')) = 'FREE' THEN 1
              ELSE 0
            END,
            us2.id DESC
          LIMIT 1
        )
      LEFT JOIN subscription_plans sp
        ON sp.plan_key = us.plan_key
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    total: Number(totalRows?.[0]?.total || 0),
  };
};

export const fetchUserDetailsByIdAdmin = async (userId) => {
  const numericUserId = Number.parseInt(userId, 10);
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    return null;
  }

  const summaryRows = await db.query(
    `
      SELECT
        u.id AS user_id,
        u.name,
        u.email,
        u.country_code,
        u.phoneNumber,
        CONCAT(COALESCE(u.country_code, ''), ' ', COALESCE(u.phoneNumber, '')) AS full_phone,
        COALESCE(sp.plan_name, 'Free Plan') AS current_plan,
        COALESCE(cb.remaining_credits, 0) AS remaining_credits,
        COALESCE(pc.total_projects, 0) AS total_projects,
        COALESCE(dr.total_drafts, 0) AS drafts,
        COALESCE(dp.total_deploys, 0) AS deploys
      FROM tbl_users u
      LEFT JOIN (
        SELECT userId, COUNT(*) AS total_projects
        FROM tbl_clientlnqueries
        GROUP BY userId
      ) pc ON pc.userId = u.id
      LEFT JOIN (
        SELECT userId, COUNT(*) AS total_drafts
        FROM tbl_clientlnqueries
        WHERE COALESCE(build_status, 0) = 0
        GROUP BY userId
      ) dr ON dr.userId = u.id
      LEFT JOIN (
        SELECT t.user_id, COUNT(*) AS total_deploys
        FROM user_templates_no t
        WHERE COALESCE(t.selected_deployment, 0) = 1
        GROUP BY t.user_id
      ) dp ON dp.user_id = u.id
      LEFT JOIN (
        SELECT ctb.user_id, ctb.balance_after AS remaining_credits
        FROM credit_transactions ctb
        INNER JOIN (
          SELECT user_id, MAX(id) AS max_ct_id
          FROM credit_transactions
          GROUP BY user_id
        ) latest_ct
          ON latest_ct.user_id = ctb.user_id
         AND latest_ct.max_ct_id = ctb.id
      ) cb ON cb.user_id = u.id
      LEFT JOIN user_subscriptions us
        ON us.id = (
          SELECT us2.id
          FROM user_subscriptions us2
          LEFT JOIN subscription_plans sp2 ON sp2.plan_key = us2.plan_key
          WHERE us2.user_id = u.id
          ORDER BY
            CASE
              WHEN UPPER(us2.status) = 'ACTIVE' THEN 0
              WHEN UPPER(us2.status) = 'BANK_APPROVAL_PENDING' THEN 1
              WHEN UPPER(us2.status) = 'AUTH_PENDING' THEN 2
              WHEN UPPER(us2.status) = 'SCHEDULED' THEN 3
              WHEN UPPER(us2.status) = 'PENDING' THEN 4
              WHEN UPPER(us2.status) = 'CANCELLED' THEN 5
              WHEN UPPER(us2.status) = 'FAILED' THEN 6
              WHEN UPPER(us2.status) = 'INACTIVE' THEN 7
              ELSE 8
            END,
            CASE
              WHEN UPPER(COALESCE(sp2.plan_type, us2.plan_type, '')) = 'FREE' THEN 1
              ELSE 0
            END,
            us2.id DESC
          LIMIT 1
        )
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      WHERE u.id = ?
      LIMIT 1
    `,
    [numericUserId],
  );

  if (!summaryRows.length) {
    return null;
  }

  const transactionHistoryRows = await db.query(
    `
      SELECT
        t.date_time,
        t.type,
        t.plan,
        t.credits,
        t.payment_mode,
        t.detail,
        t.status
      FROM (
        SELECT
          ct.created_at AS date_time,
          CASE
            WHEN ct.source_key = 'SUBSCRIPTION_MONTHLY_GRANT' THEN 'Plan Renew'
            WHEN ct.source_key = 'TOPUP_PURCHASE' THEN 'Top Up'
            WHEN ct.source_key = 'NEW_PROJECT_GENERATION' THEN 'AI Usage'
            WHEN ct.source_key = 'DEPLOYMENT_SETUP' THEN 'Build Cost'
            WHEN ct.source_key = 'DOWNLOAD_PROJECT' THEN 'Download Project'
            WHEN ct.source_key = 'SIGNUP_BONUS' THEN 'Signup Bonus'
            ELSE REPLACE(ct.source_key, '_', ' ')
          END AS type,
          COALESCE(sp.plan_name, 'N/A') AS plan,
          ct.credit_delta AS credits,
          COALESCE(
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(ct.meta_json, '$.payment_method')), ''),
            NULLIF(spy.payment_method, ''),
            'N/A'
          ) AS payment_mode,
          CASE
            WHEN ct.source_key = 'NEW_PROJECT_GENERATION' THEN 'Landing page generation'
            WHEN ct.source_key = 'DEPLOYMENT_SETUP' THEN CONCAT('Deploy: ', COALESCE(p.clientProjectName COLLATE utf8mb4_unicode_ci, 'Project'))
            WHEN ct.source_key = 'TOPUP_PURCHASE' THEN 'Manual admin credit add'
            WHEN ct.source_key = 'SUBSCRIPTION_MONTHLY_GRANT' THEN 'Monthly renewal'
            WHEN ct.source_key = 'DOWNLOAD_PROJECT' THEN 'Project source download'
            WHEN ct.source_key = 'SIGNUP_BONUS' THEN 'SIGNUP_BONUS'
            ELSE COALESCE(ct.source_key, '-')
          END COLLATE utf8mb4_unicode_ci AS detail,
          'SUCCESS' AS status
        FROM credit_transactions ct
        LEFT JOIN user_subscriptions us
          ON us.id = (
            SELECT us2.id FROM user_subscriptions us2
            WHERE us2.user_id = ct.user_id
            ORDER BY us2.id DESC
            LIMIT 1
          )
        LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
        LEFT JOIN tbl_clientlnqueries p
          ON p.public_id = ct.reference_id COLLATE utf8mb4_general_ci
        LEFT JOIN (
          SELECT subscription_id, payment_method, DATE(created_at) as spy_date
          FROM subscription_payments
          WHERE status IN ('SUCCESS', 'AUTH')
          GROUP BY subscription_id, DATE(created_at), payment_method
        ) spy
          ON spy.subscription_id = us.subscription_id
         AND spy.spy_date = DATE(ct.created_at)
        WHERE ct.user_id = ?

        UNION ALL

        SELECT
          spy.created_at AS date_time,
          'Payment Failed' AS type,
          COALESCE(sp.plan_name, 'N/A') AS plan,
          0 AS credits,
          COALESCE(NULLIF(spy.payment_method, ''), 'N/A') AS payment_mode,
          CONCAT('Failed: ', COALESCE(NULLIF(spy.failure_reason, ''), 'Payment declined / auto-debit failed')) COLLATE utf8mb4_unicode_ci AS detail,
          'FAILED' AS status
        FROM subscription_payments spy
        JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
        LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
        WHERE us.user_id = ?
          AND spy.status = 'FAILED'
      ) t
      ORDER BY t.date_time DESC
      LIMIT 100
    `,
    [numericUserId, numericUserId],
  );

  const projectHistoryRows = await db.query(
    `
      SELECT
        p.id,
        p.public_id,
        CONCAT('PRJ-', p.id) AS project_id,
        COALESCE(p.clientProjectName, '-') AS project,
        CASE
          WHEN COALESCE(p.build_status, 0) = 1 THEN 'Deploy'
          ELSE 'Draft'
        END AS type,
        p.createdAt AS date_time,
        CASE
          WHEN COALESCE(p.build_status, 0) = 0 THEN 'Draft Saved'
          WHEN COALESCE(p.project_deployed, 0) = 1 THEN 'Success'
          ELSE 'Failed'
        END AS status,
        p.projectStatus,
        p.build_status,
        p.project_deployed,
        p.deployed_url,
        p.payment_status,
        p.createdAt,
        p.updatedAt
      FROM tbl_clientlnqueries p
      WHERE p.userId = ?
      ORDER BY p.id DESC
      LIMIT 200
    `,
    [numericUserId],
  );

  return {
    summary: summaryRows[0],
    transaction_history: transactionHistoryRows,
    project_history: projectHistoryRows,
  };
};

export const fetchAllUserSubscriptionsAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  userId = null,
  status = "",
  planKey = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(
    Math.max(Number.parseInt(limit, 10) || 20, 1),
    100,
  );
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedUserId = Number.parseInt(userId, 10);
  if (Number.isInteger(normalizedUserId) && normalizedUserId > 0) {
    whereClauses.push("us.user_id = ?");
    params.push(normalizedUserId);
  }

  const normalizedStatus = String(status || "")
    .trim()
    .toUpperCase();
  if (normalizedStatus) {
    whereClauses.push("UPPER(us.status) = ?");
    params.push(normalizedStatus);
  }

  const normalizedPlanKey = String(planKey || "").trim();
  if (normalizedPlanKey) {
    whereClauses.push("us.plan_key = ?");
    params.push(normalizedPlanKey);
  }

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
          u.name LIKE ?
          OR u.email LIKE ?
          OR us.subscription_id LIKE ?
          OR us.plan_key LIKE ?
          OR IFNULL(sp.plan_name, '') LIKE ?
        )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike, searchLike);
  }

  const whereSql = whereClauses.join(" AND ");

  const countRows = await db.query(
    `
        SELECT COUNT(*) AS total
        FROM user_subscriptions us
        LEFT JOIN tbl_users u ON u.id = us.user_id
        LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
        WHERE ${whereSql}
      `,
    params,
  );

  const rows = await db.query(
    `
        SELECT
          us.id AS user_subscription_row_id,
          us.user_id,
          u.name AS user_name,
          u.email AS user_email,
          us.subscription_id,
          us.plan_key,
          us.plan_type AS user_plan_type,
          us.status AS subscription_status,
          us.start_date,
          us.next_charge_date,
          us.is_intro,
          us.created_at AS subscription_created_at,
          us.updated_at AS subscription_updated_at,
          sp.plan_name,
          sp.plan_type AS subscription_plan_type,
          sp.amount AS plan_amount,
          sp.display_amount AS plan_display_amount,
          sp.currency AS plan_currency,
          sp.billing_interval,
          sp.discount_percent,
          sp.intro_amount,
          pay.id AS payment_row_id,
          pay.cycle_number,
          pay.amount AS payment_amount,
          pay.currency AS payment_currency,
          pay.status AS payment_status,
          pay.gateway_payment_id,
          pay.cf_payment_id,
          pay.cf_txn_id,
          pay.cf_subscription_id,
          pay.payment_method,
          pay.upi_id,
          pay.card_network,
          pay.card_country,
          pay.card_bank_name,
          pay.card_number,
          pay.created_at AS payment_created_at,
          COALESCE(pay.cf_txn_id, pay.cf_payment_id, pay.gateway_payment_id) AS transaction_id
        FROM user_subscriptions us
        LEFT JOIN tbl_users u ON u.id = us.user_id
        LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
        LEFT JOIN (
          SELECT sp1.*
          FROM subscription_payments sp1
          INNER JOIN (
            SELECT subscription_id, MAX(id) AS max_id
            FROM subscription_payments
            GROUP BY subscription_id
          ) latest ON latest.max_id = sp1.id
        ) pay ON pay.subscription_id = us.subscription_id
        WHERE ${whereSql}
        ORDER BY us.id DESC
        LIMIT ? OFFSET ?
      `,
    [...params, safeLimit, offset],
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchUserSubscriptionsByUserIdAdmin = async (userId) => {
  const numericUserId = Number.parseInt(userId, 10);
  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    return [];
  }

  return db.query(
    `
      SELECT
        us.id AS user_subscription_row_id,
        us.user_id,
        u.name AS user_name,
        u.email AS user_email,
        us.subscription_id,
        us.plan_key,
        us.plan_type AS user_plan_type,
        us.status AS subscription_status,
        us.start_date,
        us.next_charge_date,
        us.is_intro,
        us.created_at AS subscription_created_at,
        us.updated_at AS subscription_updated_at,
        sp.plan_name,
        sp.plan_type AS subscription_plan_type,
        sp.amount AS plan_amount,
        sp.display_amount AS plan_display_amount,
        sp.currency AS plan_currency,
        sp.billing_interval,
        sp.discount_percent,
        sp.intro_amount,
        pay.id AS payment_row_id,
        pay.cycle_number,
        pay.amount AS payment_amount,
        pay.currency AS payment_currency,
        pay.status AS payment_status,
        pay.gateway_payment_id,
        pay.cf_payment_id,
        pay.cf_txn_id,
        pay.cf_subscription_id,
        pay.payment_method,
        pay.upi_id,
        pay.card_network,
        pay.card_country,
        pay.card_bank_name,
        pay.card_number,
        pay.created_at AS payment_created_at,
        COALESCE(pay.cf_txn_id, pay.cf_payment_id, pay.gateway_payment_id) AS transaction_id
      FROM user_subscriptions us
      LEFT JOIN tbl_users u ON u.id = us.user_id
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      LEFT JOIN (
        SELECT sp1.*
        FROM subscription_payments sp1
        INNER JOIN (
          SELECT subscription_id, MAX(id) AS max_id
          FROM subscription_payments
          GROUP BY subscription_id
        ) latest ON latest.max_id = sp1.id
      ) pay ON pay.subscription_id = us.subscription_id
      WHERE us.user_id = ?
      ORDER BY us.id DESC
    `,
    [numericUserId],
  );
};

export const fetchUserSubscriptionDetailByIdAdmin = async (subscriptionRowId) => {
  const numericSubscriptionRowId = Number.parseInt(subscriptionRowId, 10);
  if (!Number.isInteger(numericSubscriptionRowId) || numericSubscriptionRowId <= 0) {
    return null;
  }

  const rows = await db.query(
    `
      SELECT
        us.id AS user_subscription_row_id,
        us.user_id,
        u.name AS user_name,
        u.email AS user_email,
        us.subscription_id,
        us.plan_key,
        us.plan_type AS user_plan_type,
        us.status AS subscription_status,
        us.start_date,
        us.next_charge_date,
        us.is_intro,
        us.created_at AS subscription_created_at,
        us.updated_at AS subscription_updated_at,
        sp.plan_name,
        sp.plan_type AS subscription_plan_type,
        sp.amount AS plan_amount,
        sp.display_amount AS plan_display_amount,
        sp.currency AS plan_currency,
        sp.billing_interval,
        sp.discount_percent,
        sp.intro_amount,
        pay.id AS payment_row_id,
        pay.cycle_number,
        pay.amount AS payment_amount,
        pay.currency AS payment_currency,
        pay.status AS payment_status,
        pay.gateway_payment_id,
        pay.cf_payment_id,
        pay.cf_txn_id,
        pay.cf_subscription_id,
        pay.payment_method,
        pay.upi_id,
        pay.card_network,
        pay.card_country,
        pay.card_bank_name,
        pay.card_number,
        pay.created_at AS payment_created_at,
        COALESCE(pay.cf_txn_id, pay.cf_payment_id, pay.gateway_payment_id) AS transaction_id
      FROM user_subscriptions us
      LEFT JOIN tbl_users u ON u.id = us.user_id
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      LEFT JOIN (
        SELECT sp1.*
        FROM subscription_payments sp1
        INNER JOIN (
          SELECT subscription_id, MAX(id) AS max_id
          FROM subscription_payments
          GROUP BY subscription_id
        ) latest ON latest.max_id = sp1.id
      ) pay ON pay.subscription_id = us.subscription_id
      WHERE us.id = ?
      LIMIT 1
    `,
    [numericSubscriptionRowId],
  );

  return rows[0] || null;
};

export const fetchUsersAllBillingInfo = async () => {
  return db.query("SELECT * FROM tbl_users_billinginfo ");
};
export const getProjectsFeatures = async () => {
  return db.query("SELECT * FROM tbl_users_billinginfo ");
};
// services/projectService.js or similar
export const getProjectsFeaturesById = async (
  projectId,
  page = 1,
  limit = 10,
) => {
  const offset = (page - 1) * limit;

  // Get the project
  const projects = await db.query(
    `SELECT id AS projectId, projectName FROM builder_projects WHERE id = ?`,
    [projectId],
  );

  const project = projects[0];
  if (!project) return [];

  // Get total feature count for pagination
  const total = await db.query(
    `
       SELECT COUNT(DISTINCT featureId) AS total
        FROM project_subfeatures_mapping 
      
        WHERE projectId = ?
    `,
    [projectId],
  );

  // Get paginated features
  const features = await db.query(
    `
        SELECT DISTINCT f.id AS featureId, f.featuresName AS featureName
        FROM builder_features f
        JOIN project_subfeatures_mapping psm ON psm.featureId = f.id
        WHERE psm.projectId = ?
        LIMIT ? OFFSET ?
    `,
    [projectId, limit, offset],
  );

  // Attach subfeatures to each feature (all, no pagination)
  for (const feature of features) {
    const subFeatures = await db.query(
      `
            SELECT sf.id AS subFeatureId, sf.subFeaturesName AS subFeatureName, psm.status
            FROM builder_subfeatures sf
            JOIN project_subfeatures_mapping psm ON psm.subFeatureId = sf.id
            WHERE sf.featureId = ? AND psm.projectId = ?
        `,
      [feature.featureId, projectId],
    );

    feature.subFeatures = subFeatures;
  }

  // Attach features and pagination to project
  project.features = features;
  project.pagination = {
    page,
    limit,
    total,
  };

  return [project];
};

export const addProjectSubfeatures = async (values) => {
  return db.query(
    `INSERT INTO project_subfeatures_mapping (projectId,featureId, subFeatureId) VALUES ?`,
    [values],
  );
};
export const getRevenueStats = async () => {
  return db.query(`
      SELECT 
        COALESCE(SUM(amount), 0) AS total_revenue,
        COALESCE(SUM(CASE 
            WHEN MONTH(created_at) = MONTH(CURRENT_DATE())
            AND YEAR(created_at) = YEAR(CURRENT_DATE())
            THEN amount 
        END), 0) AS current_month_revenue,
        COUNT(DISTINCT subscription_id) AS total_paying_subscriptions
      FROM subscription_payments
      WHERE status = 'SUCCESS'
      AND cycle_number > 0
    `);
};
export const getSubFeatureByFId = async (featureIds) => {
  return db.query(`SELECT * FROM builder_subfeatures WHERE featureId IN (?)`, [
    featureIds,
  ]);
};
export const fetchUsersByDate = async (year, month) => {
  return db.query(
    `
          SELECT 
        DAY(DATE_ADD(createdAt, INTERVAL 330 MINUTE)) AS day,
        COUNT(*) AS count
      FROM tbl_users
      WHERE 
        YEAR(DATE_ADD(createdAt, INTERVAL 330 MINUTE)) = ? 
        AND MONTH(DATE_ADD(createdAt, INTERVAL 330 MINUTE)) = ?
      GROUP BY DAY(DATE_ADD(createdAt, INTERVAL 330 MINUTE))
      ORDER BY day
      `,
    [year, month],
  );
};
export const getFeatureNameBySubFeature = async (
  subFeatureName,
  featureId = null,
) => {
  if (featureId) {
    return db.query(
      `SELECT bs.id, bs.subFeaturesName, bs.featureId, bf.featuresName
            FROM builder_subfeatures bs
            JOIN builder_features bf ON bs.featureId = bf.id
            WHERE bs.subFeaturesName = ? AND bs.featureId = ?`,
      [subFeatureName, featureId],
    );
  } else {
    return db.query(
      `SELECT bs.id, bs.subFeaturesName, bs.featureId, bf.featuresName
            FROM builder_subfeatures bs
            JOIN builder_features bf ON bs.featureId = bf.id
            WHERE bs.subFeaturesName = ?`,
      [subFeatureName],
    );
  }
};

export const getYearlyMonthlyRevenue = async (year) => {
  return db.query(
    `
      SELECT 
        MONTH(created_at) AS month,
        COALESCE(SUM(amount), 0) AS revenue
      FROM subscription_payments
      WHERE status = 'SUCCESS'
      AND cycle_number > 0
      AND YEAR(created_at) = ?
      GROUP BY MONTH(created_at)
      ORDER BY month ASC
    `,
    [year],
  );
};

const DASHBOARD_ALLOWED_RANGE = new Set(["today", "7d", "30d"]);

const toIsoDateOnly = (value) => {
  if (!value) return null;
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
};

const buildDashboardDateRange = ({ range, from, to }) => {
  const normalizedRange = String(range || "").trim().toLowerCase();
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);

  if (DASHBOARD_ALLOWED_RANGE.has(normalizedRange)) {
    if (normalizedRange === "today") {
      return { from: todayIso, to: todayIso, range: "today" };
    }
    const days = normalizedRange === "7d" ? 7 : 30;
    const fromDate = new Date(today);
    fromDate.setDate(fromDate.getDate() - (days - 1));
    return {
      from: fromDate.toISOString().slice(0, 10),
      to: todayIso,
      range: normalizedRange,
    };
  }

  const safeFrom = toIsoDateOnly(from) || todayIso;
  const safeTo = toIsoDateOnly(to) || todayIso;
  return safeFrom <= safeTo
    ? { from: safeFrom, to: safeTo, range: "custom" }
    : { from: safeTo, to: safeFrom, range: "custom" };
};

const buildProjectFilterWhere = (filters = {}, alias = "p") => {
  const clauses = [
    `DATE(${alias}.createdAt) BETWEEN ? AND ?`,
  ];
  const params = [filters.from, filters.to];

  if (Number.isInteger(filters.userId) && filters.userId > 0) {
    clauses.push(`${alias}.userId = ?`);
    params.push(filters.userId);
  }

  if (filters.buildStatus === "success") {
    clauses.push(`COALESCE(ts.build_status, ${alias}.build_status) = 1`);
  } else if (filters.buildStatus === "failed") {
    clauses.push(`COALESCE(ts.build_status, ${alias}.build_status) = 0`);
  }

  if (filters.planKey) {
    clauses.push(`COALESCE(sp.plan_key, us.plan_key, '') = ?`);
    params.push(filters.planKey);
  }

  return {
    whereSql: clauses.join(" AND "),
    params,
  };
};

const formatDateLocal = (date) => {
  if (!date) return "";
  if (date instanceof Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const str = String(date);
  if (str.length > 10) {
    return str.slice(0, 10);
  }
  return str;
};

export const getAdminDashboardOverview = async ({
  range = "",
  from = "",
  to = "",
  userId = null,
  planKey = "",
  buildStatus = "",
} = {}) => {
  const dateRange = buildDashboardDateRange({ range, from, to });
  const numericUserId = Number.parseInt(userId, 10);
  const normalizedBuildStatus = String(buildStatus || "").trim().toLowerCase();
  const normalizedPlanKey = String(planKey || "").trim();

  const filterConfig = {
    from: dateRange.from,
    to: dateRange.to,
    userId: Number.isInteger(numericUserId) && numericUserId > 0 ? numericUserId : null,
    planKey: normalizedPlanKey || "",
    buildStatus: normalizedBuildStatus === "success" || normalizedBuildStatus === "failed"
      ? normalizedBuildStatus
      : "",
  };

  const { whereSql, params } = buildProjectFilterWhere(filterConfig, "p");

  const baseFromClause = `
    FROM tbl_clientlnqueries p
    LEFT JOIN (
      SELECT t1.*
      FROM user_templates_no t1
      INNER JOIN (
        SELECT inquiry_id, MAX(id) AS max_id
        FROM user_templates_no
        GROUP BY inquiry_id
      ) latest_t ON latest_t.max_id = t1.id
    ) ts ON ts.inquiry_id = p.id
    LEFT JOIN user_subscriptions us ON us.id = (
      SELECT us2.id
      FROM user_subscriptions us2
      WHERE us2.user_id = p.userId
      ORDER BY
        CASE
          WHEN UPPER(COALESCE(us2.status, '')) = 'ACTIVE' THEN 0
          WHEN UPPER(COALESCE(us2.status, '')) = 'BANK_APPROVAL_PENDING' THEN 1
          WHEN UPPER(COALESCE(us2.status, '')) = 'AUTH_PENDING' THEN 2
          WHEN UPPER(COALESCE(us2.status, '')) = 'SCHEDULED' THEN 3
          WHEN UPPER(COALESCE(us2.status, '')) = 'PENDING' THEN 4
          ELSE 5
        END,
        us2.id DESC
      LIMIT 1
    )
    LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
  `;

  const summaryRows = await db.query(
    `
      SELECT
        COUNT(DISTINCT p.userId) AS total_users,
        COUNT(DISTINCT p.id) AS total_projects,
        SUM(CASE WHEN COALESCE(ts.build_status, p.build_status) = 1 THEN 1 ELSE 0 END) AS total_builds,
        SUM(CASE WHEN COALESCE(ts.build_status, p.build_status) = 0 THEN 1 ELSE 0 END) AS failed_builds
      ${baseFromClause}
      WHERE ${whereSql}
    `,
    params,
  );

  const totalRegisteredUsersRows = await db.query(
    `
      SELECT COUNT(*) AS total_registered_users
      FROM tbl_users u
      ${filterConfig.userId ? "WHERE u.id = ?" : ""}
    `,
    filterConfig.userId ? [filterConfig.userId] : [],
  );

  const allTimeProjectsRows = await db.query(
    `
      SELECT COUNT(*) AS total_projects
      FROM tbl_clientlnqueries
    `,
  );

  const allTimeBuildRows = await db.query(
    `
      SELECT
        COUNT(*) AS total_builds,
        SUM(CASE WHEN COALESCE(build_status, 0) = 0 THEN 1 ELSE 0 END) AS failed_builds
      FROM user_templates_no
    `,
  );

  const allTimeCreditsRows = await db.query(
    `
      SELECT
        COALESCE(SUM(CASE WHEN credit_delta < 0 THEN ABS(credit_delta) ELSE 0 END), 0) AS credits_used
      FROM credit_transactions
    `,
  );

  const allTimeSubscriptionRevenueRows = await db.query(
    `
      SELECT COALESCE(SUM(spy.amount), 0) AS revenue
      FROM subscription_payments spy
      JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
      WHERE spy.status IN ('SUCCESS', 'AUTH')
        AND DATE(spy.created_at) >= '2026-07-25'
        ${filterConfig.userId ? "AND us.user_id = ?" : ""}
        ${filterConfig.planKey ? "AND us.plan_key = ?" : ""}
    `,
    [
      ...(filterConfig.userId ? [filterConfig.userId] : []),
      ...(filterConfig.planKey ? [filterConfig.planKey] : [])
    ],
  );

  const allTimeTopupRevenueRows = await db.query(
    `
      SELECT COALESCE(SUM(ct.amount_inr), 0) AS revenue
      FROM credit_transactions ct
      WHERE ct.transaction_type = 'TOPUP'
        AND DATE(ct.created_at) >= '2026-07-25'
        ${filterConfig.userId ? "AND ct.user_id = ?" : ""}
    `,
    [
      ...(filterConfig.userId ? [filterConfig.userId] : [])
    ],
  );

  const creditsRows = await db.query(
    `
      SELECT
        COALESCE(SUM(CASE WHEN ct.credit_delta < 0 THEN ABS(ct.credit_delta) ELSE 0 END), 0) AS credits_used
      FROM credit_transactions ct
      WHERE DATE(ct.created_at) BETWEEN ? AND ?
        AND (
          ct.user_id IN (
            SELECT DISTINCT p.userId
            ${baseFromClause}
            WHERE ${whereSql}
          )
        )
    `,
    [filterConfig.from, filterConfig.to, ...params],
  );

  const revenueFromDate = filterConfig.from;

  const revenueSubscriptionRows = await db.query(
    `
      SELECT COALESCE(SUM(spy.amount), 0) AS revenue
      FROM subscription_payments spy
      JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
      WHERE spy.status IN ('SUCCESS', 'AUTH')
        AND DATE(spy.created_at) BETWEEN ? AND ?
        ${filterConfig.userId ? "AND us.user_id = ?" : ""}
        ${filterConfig.planKey ? "AND us.plan_key = ?" : ""}
    `,
    [
      revenueFromDate,
      filterConfig.to,
      ...(filterConfig.userId ? [filterConfig.userId] : []),
      ...(filterConfig.planKey ? [filterConfig.planKey] : [])
    ],
  );

  const revenueTopupRows = await db.query(
    `
      SELECT COALESCE(SUM(ct.amount_inr), 0) AS revenue
      FROM credit_transactions ct
      WHERE ct.transaction_type = 'TOPUP'
        AND DATE(ct.created_at) BETWEEN ? AND ?
        ${filterConfig.userId ? "AND ct.user_id = ?" : ""}
    `,
    [
      revenueFromDate,
      filterConfig.to,
      ...(filterConfig.userId ? [filterConfig.userId] : [])
    ],
  );

  const overviewPlans = await db.query(
    `
      SELECT
        plan_key,
        plan_name
      FROM subscription_plans
      WHERE is_active = 1
      ORDER BY id ASC
    `,
  );

  const overviewPlanCountRows = await db.query(
    `
      SELECT
        COALESCE(us.plan_key, 'free_plan') AS plan_key,
        COUNT(*) AS value
      FROM tbl_users u
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        WHERE us2.user_id = u.id
        ORDER BY us2.id DESC
        LIMIT 1
      )
      WHERE 1=1
      AND DATE(u.createdAt) BETWEEN ? AND ?
      ${filterConfig.userId ? "AND u.id = ?" : ""}
      ${filterConfig.planKey ? "AND COALESCE(us.plan_key, 'free_plan') = ?" : ""}
      GROUP BY COALESCE(us.plan_key, 'free_plan')
    `,
    [
      filterConfig.from,
      filterConfig.to,
      ...(filterConfig.userId ? [filterConfig.userId] : []),
      ...(filterConfig.planKey ? [filterConfig.planKey] : []),
    ],
  );

  const overviewPlanCountMap = new Map(
    overviewPlanCountRows.map((row) => [row.plan_key, Number(row.value || 0)]),
  );

  const planMixRows = [
    {
      plan_key: "free_plan",
      label: "Free Plan",
      value: overviewPlanCountMap.get("free_plan") || 0,
    },
    ...overviewPlans
      .filter((plan) => String(plan.plan_key || "").toLowerCase() !== "free_plan")
      .map((plan) => ({
      plan_key: plan.plan_key,
      label: plan.plan_name,
      value: overviewPlanCountMap.get(plan.plan_key) || 0,
    })),
  ];

  const buildDailyRows = await db.query(
    `
      SELECT
        DATE(p.createdAt) AS day,
        SUM(CASE WHEN COALESCE(ts.build_status, p.build_status) = 1 THEN 1 ELSE 0 END) AS success_count,
        SUM(CASE WHEN COALESCE(ts.build_status, p.build_status) = 0 THEN 1 ELSE 0 END) AS failed_count
      ${baseFromClause}
      WHERE ${whereSql}
      GROUP BY DATE(p.createdAt)
      ORDER BY day ASC
    `,
    params,
  );

  const usersDailyRows = await db.query(
    `
      SELECT
        DATE(u.createdAt) AS day,
        COUNT(*) AS value
      FROM tbl_users u
      WHERE DATE(u.createdAt) BETWEEN ? AND ?
      ${filterConfig.userId ? "AND u.id = ?" : ""}
      GROUP BY DATE(u.createdAt)
      ORDER BY day ASC
    `,
    filterConfig.userId ? [filterConfig.from, filterConfig.to, filterConfig.userId] : [filterConfig.from, filterConfig.to],
  );

  const subscriptionDailyRows = await db.query(
    `
      SELECT
        DATE(spy.created_at) AS day,
        COALESCE(SUM(spy.amount), 0) AS value
      FROM subscription_payments spy
      JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
      WHERE spy.status IN ('SUCCESS', 'AUTH')
        AND DATE(spy.created_at) BETWEEN ? AND ?
        ${filterConfig.userId ? "AND us.user_id = ?" : ""}
        ${filterConfig.planKey ? "AND us.plan_key = ?" : ""}
      GROUP BY DATE(spy.created_at)
    `,
    [
      revenueFromDate,
      filterConfig.to,
      ...(filterConfig.userId ? [filterConfig.userId] : []),
      ...(filterConfig.planKey ? [filterConfig.planKey] : [])
    ],
  );

  const topupDailyRows = await db.query(
    `
      SELECT
        DATE(ct.created_at) AS day,
        COALESCE(SUM(ct.amount_inr), 0) AS value
      FROM credit_transactions ct
      WHERE ct.transaction_type = 'TOPUP'
        AND DATE(ct.created_at) BETWEEN ? AND ?
        ${filterConfig.userId ? "AND ct.user_id = ?" : ""}
        ${filterConfig.planKey ? "AND 1=0" : ""}
      GROUP BY DATE(ct.created_at)
    `,
    [
      revenueFromDate,
      filterConfig.to,
      ...(filterConfig.userId ? [filterConfig.userId] : [])
    ],
  );

  const dailyRevenueMap = new Map();

  subscriptionDailyRows.forEach((row) => {
    const dateStr = formatDateLocal(row.day);
    dailyRevenueMap.set(dateStr, Number(row.value || 0));
  });

  topupDailyRows.forEach((row) => {
    const dateStr = formatDateLocal(row.day);
    const existing = dailyRevenueMap.get(dateStr) || 0;
    dailyRevenueMap.set(dateStr, existing + Number(row.value || 0));
  });

  const revenueDailyRows = Array.from(dailyRevenueMap.entries()).map(([day, value]) => ({
    day,
    value,
  })).sort((a, b) => a.day.localeCompare(b.day));

  const summary = summaryRows[0] || {};
  const totalRegisteredUsers = Number(totalRegisteredUsersRows?.[0]?.total_registered_users || 0);
  const totalUsers = totalRegisteredUsers;
  const activeUsersInRange = Number(summary.total_users || 0);
  const totalProjects = Number(allTimeProjectsRows?.[0]?.total_projects || 0);
  const totalBuilds = Number(allTimeBuildRows?.[0]?.total_builds || 0);
  const failedBuilds = Number(allTimeBuildRows?.[0]?.failed_builds || 0);
  const creditsUsed = Number(creditsRows?.[0]?.credits_used || 0);
  const allTimeCreditsUsed = Number(allTimeCreditsRows?.[0]?.credits_used || 0);
  const revenue = Number(revenueSubscriptionRows?.[0]?.revenue || 0) + Number(revenueTopupRows?.[0]?.revenue || 0);
  const allTimeRevenue = Number(allTimeSubscriptionRevenueRows?.[0]?.revenue || 0) + Number(allTimeTopupRevenueRows?.[0]?.revenue || 0);
  const failureRate = totalBuilds > 0 ? Number(((failedBuilds / totalBuilds) * 100).toFixed(2)) : 0;
  const successRate = totalBuilds > 0 ? Number((((totalBuilds - failedBuilds) / totalBuilds) * 100).toFixed(2)) : 0;

  return {
    filtersApplied: {
      range: dateRange.range,
      from: filterConfig.from,
      to: filterConfig.to,
      userId: filterConfig.userId,
      planKey: filterConfig.planKey || "all",
      buildStatus: filterConfig.buildStatus || "all",
    },
    cards: {
      totalUsers,
      activeUsersInRange,
      totalRegisteredUsers,
      totalProjects,
      totalBuilds,
      failedBuilds,
      failureRate,
      creditsUsed: allTimeCreditsUsed,
      filteredCreditsUsed: creditsUsed,
      avgCreditsPerUser: totalUsers > 0 ? Number((allTimeCreditsUsed / totalUsers).toFixed(2)) : 0,
      revenue,
      allTimeRevenue,
    },
    charts: {
      userGrowth: usersDailyRows.map((row) => ({
        label: formatDateLocal(row.day),
        value: Number(row.value || 0),
      })),
      revenueTrend: revenueDailyRows.map((row) => ({
        label: row.day,
        value: Number(row.value || 0),
      })),
      planMix: planMixRows.map((row) => ({
        planKey: row.plan_key,
        label: row.label,
        value: Number(row.value || 0),
      })),
      buildSuccessVsFailed: buildDailyRows.map((row) => ({
        label: formatDateLocal(row.day),
        success: Number(row.success_count || 0),
        failed: Number(row.failed_count || 0),
      })),
      successRate: {
        successRate,
        failureRate,
      },
    },
  };
};

export const getAdminDashboardDeepDive = async ({
  range = "",
  from = "",
  to = "",
  userId = null,
  planKey = "",
  buildStatus = "",
  limit = 10,
} = {}) => {
  const hasDateInput = Boolean(String(range || "").trim() || String(from || "").trim() || String(to || "").trim());
  const dateRange = hasDateInput ? buildDashboardDateRange({ range, from, to }) : null;
  const numericUserId = Number.parseInt(userId, 10);
  const normalizedBuildStatus = String(buildStatus || "").trim().toLowerCase(); // success | failed | all
  const normalizedPlanKey = String(planKey || "").trim();
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 50, 1), 500);
  const safeUserId = Number.isInteger(numericUserId) && numericUserId > 0 ? numericUserId : null;
  const safePlanKey = normalizedPlanKey || "";
  const safeBuildStatus = normalizedBuildStatus === "success" || normalizedBuildStatus === "failed"
    ? normalizedBuildStatus
    : "";

  const rangeClause = hasDateInput ? "DATE(%COLUMN%) BETWEEN ? AND ?" : "1=1";
  const rangeParams = hasDateInput ? [dateRange.from, dateRange.to] : [];

  const projectFilters = [];
  const projectParams = [...rangeParams];
  projectFilters.push(rangeClause.replace("%COLUMN%", "p.createdAt"));
  if (safeUserId) {
    projectFilters.push("p.userId = ?");
    projectParams.push(safeUserId);
  }

  const planInventoryRows = await db.query(
    `
      SELECT
        SUM(CASE WHEN LOWER(COALESCE(plan_key, '')) = 'free_plan' THEN 1 ELSE 0 END) AS free_plan_count,
        SUM(CASE WHEN UPPER(COALESCE(billing_interval, '')) = 'MONTH' AND LOWER(COALESCE(plan_key, '')) <> 'free_plan' THEN 1 ELSE 0 END) AS monthly_count,
        SUM(CASE WHEN UPPER(COALESCE(billing_interval, '')) = 'YEAR' THEN 1 ELSE 0 END) AS yearly_count,
        SUM(CASE WHEN UPPER(COALESCE(plan_type, '')) = 'BUSINESS' THEN 1 ELSE 0 END) AS business_count
      FROM subscription_plans
      WHERE is_active = 1
    `,
  );
  const planInventory = planInventoryRows?.[0] || {};
  const planDistribution = [
    {
      planKey: "free_plan",
      label: "Free Plan",
      value: Number(planInventory.free_plan_count || 0),
    },
    {
      planKey: "monthly",
      label: "Monthly",
      value: Number(planInventory.monthly_count || 0),
    },
    {
      planKey: "yearly",
      label: "Yearly",
      value: Number(planInventory.yearly_count || 0),
    },
    {
      planKey: "business",
      label: "Business",
      value: Number(planInventory.business_count || 0),
    },
  ];

  const topCreditConsumersRows = await db.query(
    `
      SELECT
        u.id AS userId,
        u.name AS userName,
        COALESCE(sp.plan_name, 'Free') AS planName,
        COALESCE(SUM(CASE WHEN ct.credit_delta < 0 THEN ABS(ct.credit_delta) ELSE 0 END), 0) AS creditsUsed
      FROM credit_transactions ct
      JOIN tbl_users u ON u.id = ct.user_id
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = u.id ORDER BY us2.id DESC LIMIT 1
      )
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      WHERE 1=1
      ${hasDateInput ? "AND DATE(ct.created_at) BETWEEN ? AND ?" : ""}
      ${safeUserId ? "AND u.id = ?" : ""}
      ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
      GROUP BY u.id, u.name, COALESCE(sp.plan_name, 'Free')
      ORDER BY creditsUsed DESC
      LIMIT 10
    `,
    [
      ...rangeParams,
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
    ],
  );

  const signupsRows = await db.query(
    `
      SELECT COUNT(*) AS value
      FROM tbl_users u
      WHERE 1=1
      ${hasDateInput ? "AND DATE(u.createdAt) BETWEEN ? AND ?" : ""}
      ${safeUserId ? "AND u.id = ?" : ""}
    `,
    [
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
    ],
  );

  const projectCreatedRows = await db.query(
    `
      SELECT COUNT(*) AS value
      FROM tbl_clientlnqueries p
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = p.userId ORDER BY us2.id DESC LIMIT 1
      )
      WHERE ${projectFilters.join(" AND ")}
      ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
    `,
    [...projectParams, ...(safePlanKey ? [safePlanKey] : [])],
  );

  const buildTriggeredRows = await db.query(
    `
      SELECT COUNT(*) AS value
      FROM user_templates_no ut
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = ut.user_id ORDER BY us2.id DESC LIMIT 1
      )
      WHERE 1=1
      ${hasDateInput ? "AND DATE(ut.created_at) BETWEEN ? AND ?" : ""}
      ${safeUserId ? "AND ut.user_id = ?" : ""}
      ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
      ${safeBuildStatus === "success" ? "AND COALESCE(ut.build_status, 0) = 1" : ""}
      ${safeBuildStatus === "failed" ? "AND COALESCE(ut.build_status, 0) = 0" : ""}
    `,
    [
      ...rangeParams,
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
    ],
  );

  const paidRows = await db.query(
    `
      SELECT COUNT(DISTINCT us.user_id) AS value
      FROM subscription_payments spy
      JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
      WHERE spy.status = 'SUCCESS'
        AND spy.cycle_number > 0
      ${hasDateInput ? "AND DATE(spy.created_at) BETWEEN ? AND ?" : ""}
      ${safeUserId ? "AND us.user_id = ?" : ""}
      ${safePlanKey ? "AND us.plan_key = ?" : ""}
    `,
    [
      ...rangeParams,
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
    ],
  );

  const paymentModeRows = await db.query(
    `
      SELECT
        CASE
          WHEN LOWER(COALESCE(spy.payment_method, '')) LIKE '%upi%' THEN 'UPI'
          WHEN LOWER(COALESCE(spy.payment_method, '')) LIKE '%card%' OR spy.card_network IS NOT NULL THEN 'Card'
          WHEN LOWER(COALESCE(spy.payment_method, '')) LIKE '%net%' OR LOWER(COALESCE(spy.payment_method, '')) LIKE '%bank%' THEN 'Net Banking'
          WHEN LOWER(COALESCE(spy.payment_method, '')) LIKE '%wallet%' THEN 'Wallet'
          ELSE 'Other'
        END AS mode,
        COUNT(*) AS transactions
      FROM subscription_payments spy
      JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
      WHERE spy.status = 'SUCCESS'
      ${hasDateInput ? "AND DATE(spy.created_at) BETWEEN ? AND ?" : ""}
      ${safeUserId ? "AND us.user_id = ?" : ""}
      ${safePlanKey ? "AND us.plan_key = ?" : ""}
      GROUP BY mode
      ORDER BY transactions DESC
    `,
    [
      ...rangeParams,
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
    ],
  );

  const userWiseDetailedRows = await db.query(
    `
      SELECT
        u.id AS userId,
        u.name AS userName,
        COALESCE(sp.plan_name, 'Free') AS planName,
        COUNT(DISTINCT p.id) AS projects,
        COALESCE((
          SELECT COUNT(*)
          FROM user_templates_no ut
          WHERE ut.user_id = u.id
          ${hasDateInput ? "AND DATE(ut.created_at) BETWEEN ? AND ?" : ""}
        ), 0) AS builds,
        COALESCE((
          SELECT COUNT(*)
          FROM user_templates_no ut
          WHERE ut.user_id = u.id
            AND COALESCE(ut.build_status, 0) = 0
          ${hasDateInput ? "AND DATE(ut.created_at) BETWEEN ? AND ?" : ""}
        ), 0) AS failures,
        COALESCE((
          SELECT SUM(CASE WHEN ct.credit_delta < 0 THEN ABS(ct.credit_delta) ELSE 0 END)
          FROM credit_transactions ct
          WHERE ct.user_id = u.id
          ${hasDateInput ? "AND DATE(ct.created_at) BETWEEN ? AND ?" : ""}
        ), 0) AS creditsUsed,
        COALESCE((
          SELECT SUM(spy.amount)
          FROM subscription_payments spy
          JOIN user_subscriptions usx ON usx.subscription_id = spy.subscription_id
          WHERE usx.user_id = u.id
            AND spy.status = 'SUCCESS'
            AND spy.cycle_number > 0
          ${hasDateInput ? "AND DATE(spy.created_at) BETWEEN ? AND ?" : ""}
        ), 0) AS revenue
      FROM tbl_users u
      LEFT JOIN tbl_clientlnqueries p ON p.userId = u.id
      ${hasDateInput ? "AND DATE(p.createdAt) BETWEEN ? AND ?" : ""}
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = u.id ORDER BY us2.id DESC LIMIT 1
      )
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      WHERE 1=1
      ${safeUserId ? "AND u.id = ?" : ""}
      ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
      GROUP BY u.id, u.name, COALESCE(sp.plan_name, 'Free')
      ORDER BY creditsUsed DESC, revenue DESC, projects DESC
      LIMIT ?
    `,
    [
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
      safeLimit,
    ],
  );

  const liveActivityRows = await db.query(
    `
      SELECT * FROM (
        SELECT
          CAST('PROJECT_CREATED' AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS type,
          COALESCE(CONVERT(u.name USING utf8mb4), 'User') COLLATE utf8mb4_unicode_ci AS userName,
          COALESCE(CONVERT(p.clientProjectName USING utf8mb4), 'Project') COLLATE utf8mb4_unicode_ci AS detail,
          p.createdAt AS occurredAt
        FROM tbl_clientlnqueries p
        LEFT JOIN tbl_users u ON u.id = p.userId
        LEFT JOIN user_subscriptions us ON us.id = (
          SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = p.userId ORDER BY us2.id DESC LIMIT 1
        )
        WHERE 1=1
        ${hasDateInput ? "AND DATE(p.createdAt) BETWEEN ? AND ?" : ""}
        ${safeUserId ? "AND p.userId = ?" : ""}
        ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
        UNION ALL
        SELECT
          (CASE WHEN COALESCE(ut.build_status, 0) = 0 THEN 'BUILD_FAILED' ELSE 'BUILD_SUCCESS' END) COLLATE utf8mb4_unicode_ci AS type,
          COALESCE(CONVERT(u.name USING utf8mb4), 'User') COLLATE utf8mb4_unicode_ci AS userName,
          CONCAT('template: ', COALESCE(CONVERT(ut.public_template_id USING utf8mb4), '-')) COLLATE utf8mb4_unicode_ci AS detail,
          ut.created_at AS occurredAt
        FROM user_templates_no ut
        LEFT JOIN tbl_users u ON u.id = ut.user_id
        LEFT JOIN user_subscriptions us ON us.id = (
          SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = ut.user_id ORDER BY us2.id DESC LIMIT 1
        )
        WHERE 1=1
        ${hasDateInput ? "AND DATE(ut.created_at) BETWEEN ? AND ?" : ""}
        ${safeUserId ? "AND ut.user_id = ?" : ""}
        ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
        UNION ALL
        SELECT
          CAST('CREDITS_DEDUCTED' AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS type,
          COALESCE(CONVERT(u.name USING utf8mb4), 'User') COLLATE utf8mb4_unicode_ci AS userName,
          CONCAT(ABS(ct.credit_delta), ' credits used') COLLATE utf8mb4_unicode_ci AS detail,
          ct.created_at AS occurredAt
        FROM credit_transactions ct
        LEFT JOIN tbl_users u ON u.id = ct.user_id
        LEFT JOIN user_subscriptions us ON us.id = (
          SELECT us2.id FROM user_subscriptions us2 WHERE us2.user_id = ct.user_id ORDER BY us2.id DESC LIMIT 1
        )
        WHERE ct.credit_delta < 0
        ${hasDateInput ? "AND DATE(ct.created_at) BETWEEN ? AND ?" : ""}
        ${safeUserId ? "AND ct.user_id = ?" : ""}
        ${safePlanKey ? "AND COALESCE(us.plan_key, '') = ?" : ""}
        UNION ALL
        SELECT
          CAST('PAYMENT_SUCCESS' AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS type,
          COALESCE(CONVERT(u.name USING utf8mb4), 'User') COLLATE utf8mb4_unicode_ci AS userName,
          CONCAT('INR ', spy.amount, ' via ', COALESCE(NULLIF(CONVERT(spy.payment_method USING utf8mb4), ''), 'UNKNOWN')) COLLATE utf8mb4_unicode_ci AS detail,
          spy.created_at AS occurredAt
        FROM subscription_payments spy
        JOIN user_subscriptions us ON us.subscription_id = spy.subscription_id
        LEFT JOIN tbl_users u ON u.id = us.user_id
        WHERE spy.status = 'SUCCESS'
          AND spy.cycle_number > 0
        ${hasDateInput ? "AND DATE(spy.created_at) BETWEEN ? AND ?" : ""}
        ${safeUserId ? "AND us.user_id = ?" : ""}
        ${safePlanKey ? "AND us.plan_key = ?" : ""}
      ) a
      ORDER BY occurredAt DESC
      LIMIT 50
    `,
    [
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
      ...(hasDateInput ? [dateRange.from, dateRange.to] : []),
      ...(safeUserId ? [safeUserId] : []),
      ...(safePlanKey ? [safePlanKey] : []),
    ],
  );

  return {
    filtersApplied: {
      mode: hasDateInput ? "filtered" : "all_time",
      range: dateRange?.range || "all_time",
      from: dateRange?.from || null,
      to: dateRange?.to || null,
      userId: safeUserId,
      planKey: safePlanKey || "all",
      buildStatus: safeBuildStatus || "all",
      limit: safeLimit,
    },
    planDistribution,
    topCreditConsumers: topCreditConsumersRows.map((row) => ({
      userId: Number(row.userId || 0),
      userName: row.userName || "Unknown",
      planName: row.planName || "Free",
      creditsUsed: Number(row.creditsUsed || 0),
    })),
    conversionFunnel: {
      signup: Number(signupsRows?.[0]?.value || 0),
      projectCreated: Number(projectCreatedRows?.[0]?.value || 0),
      buildTriggered: Number(buildTriggeredRows?.[0]?.value || 0),
      paid: Number(paidRows?.[0]?.value || 0),
    },
    paymentModeBreakdown: paymentModeRows.map((row) => ({
      mode: row.mode,
      transactions: Number(row.transactions || 0),
    })),
    userWiseDetailedBreakdown: userWiseDetailedRows.map((row) => ({
      userId: Number(row.userId || 0),
      userName: row.userName || "Unknown",
      planName: row.planName || "Free",
      projects: Number(row.projects || 0),
      builds: Number(row.builds || 0),
      failures: Number(row.failures || 0),
      creditsUsed: Number(row.creditsUsed || 0),
      revenue: Number(row.revenue || 0),
    })),
    liveActivityFeed: liveActivityRows.map((row) => ({
      type: row.type,
      userName: row.userName,
      detail: row.detail,
      occurredAt: row.occurredAt,
    })),
  };
};
export const getUserProjects = async (page = 1, limit = 10, filters = {}) => {
  const offset = (page - 1) * limit;
  const whereClauses = ["1=1"];
  const params = [];

  const search = String(filters.search || "").trim();
  const user = String(filters.user || "").trim();
  const buildStatus = String(filters.build_status || filters.status || "").trim().toLowerCase();
  const createdFrom = String(filters.created_from || "").trim();
  const createdTo = String(filters.created_to || "").trim();

  if (search) {
    whereClauses.push("(projects.clientProjectName LIKE ? OR users.name LIKE ?)");
    const searchLike = `%${search}%`;
    params.push(searchLike, searchLike);
  }

  if (user) {
    whereClauses.push("users.name LIKE ?");
    params.push(`%${user}%`);
  }

  if (createdFrom) {
    whereClauses.push("DATE(projects.createdAt) >= ?");
    params.push(createdFrom);
  }

  if (createdTo) {
    whereClauses.push("DATE(projects.createdAt) <= ?");
    params.push(createdTo);
  }

  if (buildStatus && buildStatus !== "all") {
    if (buildStatus === "1" || buildStatus === "success" || buildStatus === "live" || buildStatus === "active") {
      whereClauses.push("COALESCE(projects.build_status, 0) = 1");
    } else if (buildStatus === "0" || buildStatus === "failed" || buildStatus === "draft") {
      whereClauses.push("COALESCE(projects.build_status, 0) = 0");
    } else {
      whereClauses.push("COALESCE(projects.build_status, 0) = ?");
      params.push(buildStatus);
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const projects = await db.query(
    `SELECT
      projects.*,
      users.name,
      COALESCE(users.name, '') AS user_name,
      COALESCE(projects.clientProjectName, '') AS project_name,
      DATE(projects.createdAt) AS created_date,
      DATE(projects.updatedAt) AS last_updated,
      COUNT(ts.id) AS total_builds,
      CASE
        WHEN COALESCE(projects.projectStatus, 0) = 0 THEN 'Draft'
        WHEN COALESCE(projects.projectStatus, 0) = 1 THEN 'Live'
        WHEN COALESCE(projects.projectStatus, 0) = 2 THEN 'Expired'
        WHEN COALESCE(projects.projectStatus, 0) = 3 THEN 'Disabled'
        ELSE 'Draft'
      END AS status,
      COALESCE(
        JSON_ARRAYAGG(
          JSON_OBJECT(
            'public_template_id', ts.public_template_id,
            'build_status', ts.build_status,
            'react_build_url', ts.react_build_url,
            'variation_no', ts.variation_no,
            'created_at', ts.created_at,
            'build_by', ts.build_by,
            'selected_deployment', ts.selected_deployment,
            'project_seen',ts.project_seen,
            'customization_reports',
              COALESCE(
                (
                  SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                      'id', cph.id,
                      'user_id', cph.user_id,
                      'inquiry_id', cph.inquiry_id,
                      'public_template_id', cph.public_template_id,
                      'prompt', cph.prompt,
                      'created_at', cph.created_at,
                      'updated_at', cph.updated_at,
                      'ai_response', cph.ai_response,
                      'build_status', cph.build_status,
                      'current_step', cph.current_step,
                      'preview_id', cph.preview_id,
                      'preview_react_build_url', cph.preview_react_build_url,
                      'previous_preview_id', cph.previous_preview_id,
                      'previous_react_build_url', cph.previous_react_build_url,
                      'credits_deducted',
                        CASE
                          WHEN cph.build_status = 1 THEN
                            COALESCE(
                              (
                                SELECT ABS(ct.credit_delta)
                                FROM credit_transactions ct
                                WHERE ct.source_key = 'PROJECT_CUSTOMIZATION'
                                  AND ct.reference_type = 'PROJECT_TEMPLATE'
                                  AND ct.reference_id COLLATE utf8mb4_unicode_ci LIKE CONCAT(cph.public_template_id, '%')
                                  AND ct.user_id = cph.user_id
                                  AND ct.credit_delta < 0
                                ORDER BY ABS(TIMESTAMPDIFF(SECOND, cph.created_at, ct.created_at)) ASC, ct.id DESC
                                LIMIT 1
                              ),
                              0
                            )
                          ELSE 0
                        END,
                      'error_reports',
                        COALESCE(
                          (
                            SELECT JSON_ARRAYAGG(
                              JSON_OBJECT(
                                'id', ber.id,
                                'attempt', ber.attempt,
                                'error_messages', ber.error_messages,
                                'created_at', ber.created_at,
                                'updated_at', ber.updated_at
                              )
                            )
                            FROM build_error_report ber
                            WHERE ber.template_public_id COLLATE utf8mb4_unicode_ci = cph.public_template_id COLLATE utf8mb4_unicode_ci
                              AND ber.created_at >= cph.created_at
                              AND ber.created_at <= DATE_ADD(cph.updated_at, INTERVAL 5 SECOND)
                          ),
                          JSON_ARRAY()
                        )
                    )
                  )
                  FROM customization_prompt_history cph
                  WHERE cph.public_template_id COLLATE utf8mb4_unicode_ci = ts.public_template_id COLLATE utf8mb4_unicode_ci
                    AND cph.inquiry_id = projects.id
                    AND COALESCE(cph.is_deleted, 0) = 0
                ),
                JSON_ARRAY()
              ),
            'customization_credits_total',
              COALESCE(
                (
                  SELECT ABS(SUM(ct2.credit_delta))
                  FROM credit_transactions ct2
                  WHERE ct2.source_key = 'PROJECT_CUSTOMIZATION'
                    AND ct2.reference_type = 'PROJECT_TEMPLATE'
                    AND ct2.reference_id COLLATE utf8mb4_unicode_ci LIKE CONCAT(ts.public_template_id, '%')
                    AND ct2.credit_delta < 0
                ),
                0
              ),
            'error_reports',
              COALESCE(
                (
                  SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                      'id', ber.id,
                      'attempt', ber.attempt,
                      'error_messages', ber.error_messages,
                      'created_at', ber.created_at,
                      'updated_at', ber.updated_at
                    )
                  )
                  FROM build_error_report ber
                  WHERE ber.template_public_id COLLATE utf8mb4_unicode_ci = ts.public_template_id COLLATE utf8mb4_unicode_ci
                ),
                JSON_ARRAY()
              )
          )
        ), JSON_ARRAY()
      ) AS templates
    FROM tbl_clientlnqueries AS projects
    LEFT JOIN tbl_users AS users
      ON projects.userId = users.id
    LEFT JOIN user_templates_no ts
      ON ts.inquiry_id = projects.id
    WHERE ${whereSql}
    GROUP BY projects.id
    ORDER BY projects.id DESC
    LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)],
  );

  const totalResult = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM tbl_clientlnqueries AS projects
      LEFT JOIN tbl_users AS users
        ON projects.userId = users.id
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    projects,
    total: totalResult[0].total,
  };
};

export const fetchBuildsByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  from = "",
  to = "",
  status = "",
  project = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(p.clientProjectName, '') LIKE ?
      OR COALESCE(ut.public_template_id, '') LIKE ?
      OR CONCAT('BLD-', LPAD(ut.id, 5, '0')) LIKE ?
    )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike);
  }

  const normalizedProject = String(project || "").trim();
  if (normalizedProject) {
    whereClauses.push("(COALESCE(p.clientProjectName, '') LIKE ? OR COALESCE(p.public_id, '') LIKE ?)");
    const projectLike = `%${normalizedProject}%`;
    params.push(projectLike, projectLike);
  }

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && normalizedStatus !== "all") {
    if (normalizedStatus === "success") {
      whereClauses.push("COALESCE(ut.build_status, 0) = 1");
    } else if (normalizedStatus === "failed") {
      whereClauses.push("COALESCE(ut.build_status, 0) = 0");
    }
  }

  const normalizedFrom = String(from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(ut.created_at) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(ut.created_at) <= ?");
    params.push(normalizedTo);
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        CONCAT('BLD-', LPAD(ut.id, 5, '0')) AS build_id,
        COALESCE(u.name, 'Unknown') AS user,
        COALESCE(p.clientProjectName, '-') AS project,
        CASE
          WHEN COALESCE(ut.build_status, 0) = 1 THEN 'Success'
          ELSE 'Failed'
        END AS status,
        CAST('N/A' AS CHAR) AS time_taken,
        COALESCE((
          SELECT SUM(ABS(ct.credit_delta))
          FROM credit_transactions ct
          WHERE ct.user_id = ut.user_id
            AND ct.credit_delta < 0
            AND ct.source_key IN ('NEW_PROJECT_GENERATION', 'DEPLOYMENT_SETUP')
            AND (
              CONVERT(ct.reference_id USING utf8mb4) COLLATE utf8mb4_unicode_ci =
                CONVERT(p.public_id USING utf8mb4) COLLATE utf8mb4_unicode_ci
              OR CONVERT(ct.reference_id USING utf8mb4) COLLATE utf8mb4_unicode_ci LIKE
                CONCAT(CONVERT(p.public_id USING utf8mb4) COLLATE utf8mb4_unicode_ci, ':%')
            )
        ), 0) AS credits_used,
        ut.created_at AS timestamp
      FROM user_templates_no ut
      LEFT JOIN tbl_users u ON u.id = ut.user_id
      LEFT JOIN tbl_clientlnqueries p ON p.id = ut.inquiry_id
      WHERE ${whereSql}
      ORDER BY ut.id DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM user_templates_no ut
      LEFT JOIN tbl_users u ON u.id = ut.user_id
      LEFT JOIN tbl_clientlnqueries p ON p.id = ut.inquiry_id
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchDeployRequestsByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  requested_from = "",
  requested_to = "",
  status = "",
  user = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(d.user, '') LIKE ?
      OR COALESCE(d.project_id, '') LIKE ?
      OR COALESCE(d.project_name, '') LIKE ?
      OR COALESCE(d.public_template_id, '') LIKE ?
      OR COALESCE(d.domain, '') LIKE ?
    )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike, searchLike);
  }

  const normalizedUser = String(user || "").trim();
  if (normalizedUser) {
    whereClauses.push("COALESCE(d.user, '') LIKE ?");
    const userLike = `%${normalizedUser}%`;
    params.push(userLike);
  }

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && normalizedStatus !== "all") {
    if (normalizedStatus === "success") {
      whereClauses.push("LOWER(d.status) = 'success'");
    } else if (normalizedStatus === "failed") {
      whereClauses.push("LOWER(d.status) = 'failed'");
    } else if (normalizedStatus === "pending") {
      whereClauses.push("LOWER(d.status) = 'pending'");
    }
  }

  const normalizedFrom = String(requested_from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(d.requested_at) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(requested_to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(d.requested_at) <= ?");
    params.push(normalizedTo);
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        d.user,
        d.project_id,
        d.project_name,
        d.public_template_id,
        d.domain,
        d.environment,
        d.requested_at,
        d.status
      FROM (
        SELECT
          CONVERT(COALESCE(u.name, 'Unknown') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS user,
          CONVERT(COALESCE(p.public_id, CONCAT('PRJ-', p.id)) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_id,
          CONVERT(COALESCE(p.clientProjectName, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_name,
          CONVERT(COALESCE(ut.public_template_id, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS public_template_id,
          CONVERT(SUBSTRING_INDEX(
            SUBSTRING_INDEX(
              REPLACE(REPLACE(COALESCE(p.deployed_url, ''), 'https://', ''), 'http://', ''),
              '/',
              1
            ),
            CHAR(63),
            1
          ) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS domain,
          CASE
            WHEN LOWER(COALESCE(ut.build_by, '')) = 'db' THEN 'Staging'
            ELSE 'Production'
          END COLLATE utf8mb4_unicode_ci AS environment,
          COALESCE(ut.created_at, p.updatedAt, p.createdAt) AS requested_at,
          CASE
            WHEN COALESCE(p.project_deployed, 0) = 1 THEN 'Success'
            WHEN COALESCE(p.project_deployed, 0) = 0 THEN 'Failed'
            ELSE 'Pending'
          END COLLATE utf8mb4_unicode_ci AS status
        FROM tbl_clientlnqueries p
        LEFT JOIN tbl_users u ON u.id = p.userId
        LEFT JOIN user_templates_no ut ON ut.id = p.deployed_template_id
        WHERE p.deployed_url IS NOT NULL
          AND p.deployed_url <> ''
          AND p.deployed_template_id IS NOT NULL

        UNION ALL

        SELECT
          CONVERT(COALESCE(u2.name, 'Unknown') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS user,
          CONVERT(COALESCE(p2.public_id, c.public_inquiry_id, CONCAT('PRJ-', p2.id)) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_id,
          CONVERT(COALESCE(p2.clientProjectName, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_name,
          CONVERT(COALESCE(c.public_template_id, ut2.public_template_id, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS public_template_id,
          CONVERT(COALESCE(c.custom_domain, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS domain,
          CASE
            WHEN LOWER(COALESCE(ut2.build_by, '')) = 'db' THEN 'Staging'
            ELSE 'Production'
          END COLLATE utf8mb4_unicode_ci AS environment,
          COALESCE(c.requested_at, c.created_at) AS requested_at,
          CASE
            WHEN UPPER(COALESCE(c.request_status, '')) IN ('SUCCESS', 'APPROVED', 'COMPLETED') THEN 'Success'
            WHEN UPPER(COALESCE(c.request_status, '')) IN ('FAILED', 'REJECTED') THEN 'Failed'
            ELSE 'Pending'
          END COLLATE utf8mb4_unicode_ci AS status
        FROM custom_domain_deployment_requests c
        LEFT JOIN tbl_users u2 ON u2.id = c.user_id
        LEFT JOIN tbl_clientlnqueries p2 ON p2.id = c.inquiry_id
        LEFT JOIN user_templates_no ut2 ON ut2.id = c.template_id
      ) d
      WHERE ${whereSql}
      ORDER BY d.requested_at DESC
      LIMIT ?, ?
    `,
    [...params, offset, safeLimit],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM (
        SELECT
          CONVERT(COALESCE(u.name, 'Unknown') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS user,
          CONVERT(COALESCE(p.public_id, CONCAT('PRJ-', p.id)) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_id,
          CONVERT(COALESCE(p.clientProjectName, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_name,
          CONVERT(COALESCE(ut.public_template_id, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS public_template_id,
          CONVERT(SUBSTRING_INDEX(
            SUBSTRING_INDEX(
              REPLACE(REPLACE(COALESCE(p.deployed_url, ''), 'https://', ''), 'http://', ''),
              '/',
              1
            ),
            CHAR(63),
            1
          ) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS domain,
          CASE
            WHEN LOWER(COALESCE(ut.build_by, '')) = 'db' THEN 'Staging'
            ELSE 'Production'
          END COLLATE utf8mb4_unicode_ci AS environment,
          COALESCE(ut.created_at, p.updatedAt, p.createdAt) AS requested_at,
          CASE
            WHEN COALESCE(p.project_deployed, 0) = 1 THEN 'Success'
            WHEN COALESCE(p.project_deployed, 0) = 0 THEN 'Failed'
            ELSE 'Pending'
          END COLLATE utf8mb4_unicode_ci AS status
        FROM tbl_clientlnqueries p
        LEFT JOIN tbl_users u ON u.id = p.userId
        LEFT JOIN user_templates_no ut ON ut.id = p.deployed_template_id
        WHERE p.deployed_url IS NOT NULL
          AND p.deployed_url <> ''
          AND p.deployed_template_id IS NOT NULL

        UNION ALL

        SELECT
          CONVERT(COALESCE(u2.name, 'Unknown') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS user,
          CONVERT(COALESCE(p2.public_id, c.public_inquiry_id, CONCAT('PRJ-', p2.id)) USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_id,
          CONVERT(COALESCE(p2.clientProjectName, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS project_name,
          CONVERT(COALESCE(c.public_template_id, ut2.public_template_id, '') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS public_template_id,
          CONVERT(COALESCE(c.custom_domain, '-') USING utf8mb4) COLLATE utf8mb4_unicode_ci AS domain,
          CASE
            WHEN LOWER(COALESCE(ut2.build_by, '')) = 'db' THEN 'Staging'
            ELSE 'Production'
          END COLLATE utf8mb4_unicode_ci AS environment,
          COALESCE(c.requested_at, c.created_at) AS requested_at,
          CASE
            WHEN UPPER(COALESCE(c.request_status, '')) IN ('SUCCESS', 'APPROVED', 'COMPLETED') THEN 'Success'
            WHEN UPPER(COALESCE(c.request_status, '')) IN ('FAILED', 'REJECTED') THEN 'Failed'
            ELSE 'Pending'
          END COLLATE utf8mb4_unicode_ci AS status
        FROM custom_domain_deployment_requests c
        LEFT JOIN tbl_users u2 ON u2.id = c.user_id
        LEFT JOIN tbl_clientlnqueries p2 ON p2.id = c.inquiry_id
        LEFT JOIN user_templates_no ut2 ON ut2.id = c.template_id
      ) d
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchCallbackRequestsByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  request_from = "",
  request_to = "",
  priority = "",
  status = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(pcr.full_name, '') LIKE ?
      OR COALESCE(pcr.work_email, '') LIKE ?
      OR COALESCE(pcr.phone_number, '') LIKE ?
      OR COALESCE(pcr.description, '') LIKE ?
      OR COALESCE(pcr.public_template_id, '') LIKE ?
    )`);
    const like = `%${normalizedSearch}%`;
    params.push(like, like, like, like, like);
  }

  const normalizedFrom = String(request_from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(COALESCE(pcr.request_date, pcr.created_at)) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(request_to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(COALESCE(pcr.request_date, pcr.created_at)) <= ?");
    params.push(normalizedTo);
  }

  const normalizedPriority = String(priority || "").trim().toLowerCase();
  if (normalizedPriority && normalizedPriority !== "all") {
    if (normalizedPriority === "high") {
      whereClauses.push("(LOWER(COALESCE(pcr.description, '')) LIKE '%urgent%' OR LOWER(COALESCE(pcr.description, '')) LIKE '%asap%' OR LOWER(COALESCE(pcr.description, '')) LIKE '%immediate%')");
    } else if (normalizedPriority === "medium") {
      whereClauses.push("(LOWER(COALESCE(pcr.description, '')) NOT LIKE '%urgent%' AND LOWER(COALESCE(pcr.description, '')) NOT LIKE '%asap%' AND LOWER(COALESCE(pcr.description, '')) NOT LIKE '%immediate%')");
    } else if (normalizedPriority === "low") {
      whereClauses.push("LOWER(COALESCE(pcr.description, '')) LIKE '%general%'");
    }
  }

  const normalizedStatus = String(status || "").trim().toLowerCase();
  if (normalizedStatus && normalizedStatus !== "all") {
    if (normalizedStatus === "open") {
      whereClauses.push("1=1");
    } else if (normalizedStatus === "closed") {
      whereClauses.push("1=0");
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        COALESCE(pcr.full_name, '-') AS name,
        COALESCE(pcr.work_email, '-') AS email,
        TRIM(CONCAT(COALESCE(pcr.country_code, ''), ' ', COALESCE(pcr.phone_number, ''))) AS phone,
        COALESCE(pcr.description, '-') AS message,
        COALESCE(pcr.request_date, pcr.created_at) AS requested_at,
        CASE
          WHEN LOWER(COALESCE(pcr.description, '')) LIKE '%urgent%'
            OR LOWER(COALESCE(pcr.description, '')) LIKE '%asap%'
            OR LOWER(COALESCE(pcr.description, '')) LIKE '%immediate%'
          THEN 'High'
          WHEN LOWER(COALESCE(pcr.description, '')) LIKE '%general%'
          THEN 'Low'
          ELSE 'Medium'
        END AS priority,
        'Open' AS status
      FROM project_callback_requests pcr
      WHERE ${whereSql}
      ORDER BY COALESCE(pcr.request_date, pcr.created_at) DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM project_callback_requests pcr
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchUsageCreditsByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  usage_from = "",
  usage_to = "",
  plan = "",
  credit_range = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(u.email, '') LIKE ?
      OR COALESCE(sp.plan_name, '') LIKE ?
      OR COALESCE(us.plan_key, '') LIKE ?
    )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike);
  }

  const normalizedFrom = String(usage_from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(COALESCE(w.last_debit_at, w.last_grant_at, w.updated_at, w.created_at)) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(usage_to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(COALESCE(w.last_debit_at, w.last_grant_at, w.updated_at, w.created_at)) <= ?");
    params.push(normalizedTo);
  }

  const normalizedPlan = String(plan || "").trim();
  if (normalizedPlan && normalizedPlan.toLowerCase() !== "all") {
    whereClauses.push("(COALESCE(us.plan_key, 'free_plan') = ? OR COALESCE(sp.plan_name, '') = ?)");
    params.push(normalizedPlan, normalizedPlan);
  }

  const normalizedCreditRange = String(credit_range || "").trim().toLowerCase();
  if (normalizedCreditRange && normalizedCreditRange !== "all") {
    if (normalizedCreditRange.endsWith("+")) {
      const minVal = Number.parseInt(normalizedCreditRange.replace("+", ""), 10);
      if (!Number.isNaN(minVal)) {
        whereClauses.push("COALESCE(w.balance_credits, 0) >= ?");
        params.push(minVal);
      }
    } else if (normalizedCreditRange.includes("-")) {
      const [minRaw, maxRaw] = normalizedCreditRange.split("-");
      const minVal = Number.parseInt(minRaw, 10);
      const maxVal = Number.parseInt(maxRaw, 10);
      if (!Number.isNaN(minVal) && !Number.isNaN(maxVal)) {
        whereClauses.push("COALESCE(w.balance_credits, 0) BETWEEN ? AND ?");
        params.push(minVal, maxVal);
      }
    } else if (normalizedCreditRange === "low") {
      whereClauses.push("COALESCE(w.balance_credits, 0) < 1000");
    } else if (normalizedCreditRange === "medium") {
      whereClauses.push("COALESCE(w.balance_credits, 0) BETWEEN 1000 AND 5000");
    } else if (normalizedCreditRange === "high") {
      whereClauses.push("COALESCE(w.balance_credits, 0) > 5000");
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        COALESCE(u.name, 'Unknown') AS user,
        COALESCE(sp.plan_name, 'Free Plan') AS plan_name,
        COALESCE(w.lifetime_earned, 0) AS credits_given,
        COALESCE(w.lifetime_used, 0) AS credits_used,
        COALESCE(w.balance_credits, 0) AS remaining
      FROM credit_wallets w
      JOIN (
        SELECT user_id, MAX(id) AS max_wallet_id
        FROM credit_wallets
        GROUP BY user_id
      ) lw ON lw.max_wallet_id = w.id
      LEFT JOIN tbl_users u ON u.id = w.user_id
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        WHERE us2.user_id = w.user_id
        ORDER BY us2.id DESC
        LIMIT 1
      )
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      WHERE ${whereSql}
      ORDER BY w.id DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM credit_wallets w
      JOIN (
        SELECT user_id, MAX(id) AS max_wallet_id
        FROM credit_wallets
        GROUP BY user_id
      ) lw ON lw.max_wallet_id = w.id
      LEFT JOIN tbl_users u ON u.id = w.user_id
      LEFT JOIN user_subscriptions us ON us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        WHERE us2.user_id = w.user_id
        ORDER BY us2.id DESC
        LIMIT 1
      )
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchSubscriptionsBillingByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  billing_from = "",
  billing_to = "",
  plan = "",
  cycle = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(u.email, '') LIKE ?
      OR COALESCE(sp.plan_name, '') LIKE ?
      OR COALESCE(us.plan_key, '') LIKE ?
    )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike);
  }

  const normalizedFrom = String(billing_from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(COALESCE(pay_last.created_at, us.updated_at, us.created_at)) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(billing_to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(COALESCE(pay_last.created_at, us.updated_at, us.created_at)) <= ?");
    params.push(normalizedTo);
  }

  const normalizedPlan = String(plan || "").trim();
  if (normalizedPlan && normalizedPlan.toLowerCase() !== "all") {
    whereClauses.push("(COALESCE(us.plan_key, '') = ? OR COALESCE(sp.plan_name, '') = ?)");
    params.push(normalizedPlan, normalizedPlan);
  }

  const normalizedCycle = String(cycle || "").trim().toLowerCase();
  if (normalizedCycle && normalizedCycle !== "all") {
    if (normalizedCycle === "monthly") {
      whereClauses.push("UPPER(COALESCE(sp.billing_interval, 'MONTH')) = 'MONTH'");
    } else if (normalizedCycle === "yearly") {
      whereClauses.push("UPPER(COALESCE(sp.billing_interval, 'MONTH')) = 'YEAR'");
    } else {
      whereClauses.push("LOWER(COALESCE(sp.billing_interval, '')) = ?");
      params.push(normalizedCycle);
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        us.user_id,
        COALESCE(u.name, 'Unknown') AS user,
        COALESCE(sp.plan_name, 'Free Plan') AS plan,
        CONCAT(
          CASE
            WHEN UPPER(COALESCE(sp.currency, 'INR')) = 'USD' THEN '$'
            ELSE '₹'
          END,
          FORMAT(COALESCE(sp.display_amount, sp.amount, 0), 0)
        ) AS amount,
        COALESCE(sp.currency, 'INR') AS currency,
        CASE
          WHEN UPPER(COALESCE(sp.billing_interval, 'MONTH')) = 'YEAR' THEN 'Yearly'
          ELSE 'Monthly'
        END AS billing_cycle,
        DATE(COALESCE(pay_last.created_at, us.start_date)) AS last_payment,
        DATE(
          COALESCE(
            us.next_charge_date,
            CASE
              WHEN UPPER(COALESCE(sp.billing_interval, 'MONTH')) = 'YEAR'
                THEN DATE_ADD(COALESCE(pay_last.created_at, us.start_date), INTERVAL 1 YEAR)
              ELSE DATE_ADD(COALESCE(pay_last.created_at, us.start_date), INTERVAL 1 MONTH)
            END
          )
        ) AS next_payment,
        us.status AS subscription_status,
        COALESCE(pay_last.status, 'PENDING') AS payment_status
      FROM user_subscriptions us
      LEFT JOIN tbl_users u ON u.id = us.user_id
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      LEFT JOIN (
        SELECT sp1.*
        FROM subscription_payments sp1
        INNER JOIN (
          SELECT subscription_id, MAX(id) AS max_id
          FROM subscription_payments
          GROUP BY subscription_id
        ) latest ON latest.max_id = sp1.id
      ) pay_last ON pay_last.subscription_id = us.subscription_id
      WHERE us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        LEFT JOIN subscription_plans sp2 ON sp2.plan_key = us2.plan_key
        WHERE us2.user_id = us.user_id
        ORDER BY
          CASE
            WHEN (UPPER(COALESCE(us2.status, '')) = 'ACTIVE' OR UPPER(COALESCE(us2.status, '')) = 'CUSTOMER_CANCELLED')
              AND us2.next_charge_date IS NOT NULL
              AND us2.next_charge_date >= NOW() THEN 0
            WHEN UPPER(COALESCE(us2.status, '')) = 'ACTIVE' THEN 1
            WHEN UPPER(COALESCE(us2.status, '')) = 'BANK_APPROVAL_PENDING' THEN 2
            WHEN UPPER(COALESCE(us2.status, '')) = 'AUTH_PENDING' THEN 3
            WHEN UPPER(COALESCE(us2.status, '')) = 'SCHEDULED' THEN 4
            WHEN UPPER(COALESCE(us2.status, '')) = 'PENDING' THEN 5
            WHEN UPPER(COALESCE(us2.status, '')) = 'CANCELLED'
              OR UPPER(COALESCE(us2.status, '')) = 'CUSTOMER_CANCELLED' THEN 6
            WHEN UPPER(COALESCE(us2.status, '')) = 'FAILED' THEN 7
            WHEN UPPER(COALESCE(us2.status, '')) = 'INACTIVE' THEN 8
            ELSE 9
          END,
          CASE
            WHEN UPPER(COALESCE(sp2.plan_type, us2.plan_type, '')) = 'FREE' THEN 1
            ELSE 0
          END,
          us2.id DESC
        LIMIT 1
      )
      AND ${whereSql}
      ORDER BY COALESCE(pay_last.created_at, us.updated_at, us.created_at) DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM user_subscriptions us
      LEFT JOIN tbl_users u ON u.id = us.user_id
      LEFT JOIN subscription_plans sp ON sp.plan_key = us.plan_key
      LEFT JOIN (
        SELECT sp1.*
        FROM subscription_payments sp1
        INNER JOIN (
          SELECT subscription_id, MAX(id) AS max_id
          FROM subscription_payments
          GROUP BY subscription_id
        ) latest ON latest.max_id = sp1.id
      ) pay_last ON pay_last.subscription_id = us.subscription_id
      WHERE us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        LEFT JOIN subscription_plans sp2 ON sp2.plan_key = us2.plan_key
        WHERE us2.user_id = us.user_id
        ORDER BY
          CASE
            WHEN UPPER(COALESCE(us2.status, '')) = 'ACTIVE'
              AND us2.next_charge_date IS NOT NULL
              AND us2.next_charge_date >= NOW() THEN 0
            WHEN UPPER(COALESCE(us2.status, '')) = 'ACTIVE' THEN 1
            WHEN UPPER(COALESCE(us2.status, '')) = 'BANK_APPROVAL_PENDING' THEN 2
            WHEN UPPER(COALESCE(us2.status, '')) = 'AUTH_PENDING' THEN 3
            WHEN UPPER(COALESCE(us2.status, '')) = 'SCHEDULED' THEN 4
            WHEN UPPER(COALESCE(us2.status, '')) = 'PENDING' THEN 5
            WHEN UPPER(COALESCE(us2.status, '')) = 'CANCELLED' THEN 6
            WHEN UPPER(COALESCE(us2.status, '')) = 'FAILED' THEN 7
            WHEN UPPER(COALESCE(us2.status, '')) = 'INACTIVE' THEN 8
            ELSE 9
          END,
          CASE
            WHEN UPPER(COALESCE(sp2.plan_type, us2.plan_type, '')) = 'FREE' THEN 1
            ELSE 0
          END,
          us2.id DESC
        LIMIT 1
      )
      AND ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};

export const fetchErrorsFailuresByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  error_from = "",
  error_to = "",
  error_type = "",
  severity = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(p.clientProjectName, '') LIKE ?
      OR COALESCE(ber.error_messages, '') LIKE ?
      OR COALESCE(ber.template_public_id, '') LIKE ?
    )`);
    const like = `%${normalizedSearch}%`;
    params.push(like, like, like, like);
  }

  const normalizedFrom = String(error_from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(ber.created_at) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(error_to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(ber.created_at) <= ?");
    params.push(normalizedTo);
  }

  const normalizedType = String(error_type || "").trim().toLowerCase();
  if (normalizedType && normalizedType !== "all") {
    if (normalizedType.includes("timeout")) {
      whereClauses.push("LOWER(COALESCE(ber.error_messages, '')) LIKE '%timeout%'");
    } else if (normalizedType.includes("api")) {
      whereClauses.push("(LOWER(COALESCE(ber.error_messages, '')) LIKE '%429%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%api%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%rate limit%')");
    } else if (normalizedType.includes("webhook") || normalizedType.includes("payment")) {
      whereClauses.push("(LOWER(COALESCE(ber.error_messages, '')) LIKE '%webhook%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%signature%')");
    } else {
      whereClauses.push("LOWER(COALESCE(ber.error_messages, '')) LIKE ?");
      params.push(`%${normalizedType}%`);
    }
  }

  const normalizedSeverity = String(severity || "").trim().toLowerCase();
  if (normalizedSeverity && normalizedSeverity !== "all") {
    if (normalizedSeverity === "high") {
      whereClauses.push("(LOWER(COALESCE(ber.error_messages, '')) LIKE '%failed%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%error%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%timeout%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%429%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%connection%')");
    } else if (normalizedSeverity === "medium") {
      whereClauses.push("(LOWER(COALESCE(ber.error_messages, '')) LIKE '%warning%' OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%retry%')");
    } else if (normalizedSeverity === "low") {
      whereClauses.push("(LOWER(COALESCE(ber.error_messages, '')) NOT LIKE '%failed%' AND LOWER(COALESCE(ber.error_messages, '')) NOT LIKE '%error%' AND LOWER(COALESCE(ber.error_messages, '')) NOT LIKE '%timeout%' AND LOWER(COALESCE(ber.error_messages, '')) NOT LIKE '%429%' AND LOWER(COALESCE(ber.error_messages, '')) NOT LIKE '%connection%')");
    }
  }

  const whereSql = whereClauses.join(" AND ");

  const rows = await db.query(
    `
      SELECT
        CASE
          WHEN LOWER(COALESCE(ber.error_messages, '')) LIKE '%timeout%' THEN 'Build Timeout'
          WHEN LOWER(COALESCE(ber.error_messages, '')) LIKE '%429%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%rate limit%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%api%' THEN 'API Limit'
          WHEN LOWER(COALESCE(ber.error_messages, '')) LIKE '%webhook%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%signature%' THEN 'Payment Webhook'
          ELSE 'Build Error'
        END AS error_type,
        COALESCE(u.name, 'Unknown') AS user,
        COALESCE(p.clientProjectName, '-') AS project,
        COALESCE(ber.error_messages, '-') AS message,
        ber.created_at AS time,
        CASE
          WHEN LOWER(COALESCE(ber.error_messages, '')) LIKE '%failed%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%error%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%timeout%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%429%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%connection%' THEN 'High'
          WHEN LOWER(COALESCE(ber.error_messages, '')) LIKE '%warning%'
            OR LOWER(COALESCE(ber.error_messages, '')) LIKE '%retry%' THEN 'Medium'
          ELSE 'Low'
        END AS severity
      FROM build_error_report ber
      LEFT JOIN user_templates_no ut ON ut.public_template_id = ber.template_public_id
      LEFT JOIN tbl_clientlnqueries p ON p.id = ut.inquiry_id
      LEFT JOIN tbl_users u ON u.id = ut.user_id
      WHERE ${whereSql}
      ORDER BY ber.created_at DESC
      LIMIT ? OFFSET ?
    `,
    [...params, safeLimit, offset],
  );

  const countRows = await db.query(
    `
      SELECT COUNT(*) AS total
      FROM build_error_report ber
      LEFT JOIN user_templates_no ut ON ut.public_template_id = ber.template_public_id
      LEFT JOIN tbl_clientlnqueries p ON p.id = ut.inquiry_id
      LEFT JOIN tbl_users u ON u.id = ut.user_id
      WHERE ${whereSql}
    `,
    params,
  );

  return {
    rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total: Number(countRows?.[0]?.total || 0),
    },
  };
};
export const getUserProjectsById = async (id) => {
  const projects = await db.query(
    `
      SELECT 
        projects.*, 
        users.name,

        COALESCE(
          JSON_ARRAYAGG(
            JSON_OBJECT(
              'public_template_id', ts.public_template_id,
              'build_status', ts.build_status,
              'react_build_url', ts.react_build_url,
              'variation_no', ts.variation_no,
              'created_at', ts.created_at,
              'build_by', ts.build_by,
              'selected_deployment', ts.selected_deployment,

              'customization_credits_total',
              COALESCE(
                (
                  SELECT ABS(SUM(ct2.credit_delta))
                  FROM credit_transactions ct2
                  WHERE ct2.source_key = 'PROJECT_CUSTOMIZATION'
                    AND ct2.reference_type = 'PROJECT_TEMPLATE'
                    AND ct2.reference_id COLLATE utf8mb4_unicode_ci
                      LIKE CONCAT(ts.public_template_id, '%')
                    AND ct2.credit_delta < 0
                ),
                0
              ),

              'error_reports',
              COALESCE(
                (
                  SELECT JSON_ARRAYAGG(
                    JSON_OBJECT(
                      'id', ber.id,
                      'attempt', ber.attempt,
                      'error_messages', ber.error_messages,
                      'created_at', ber.created_at,
                      'updated_at', ber.updated_at
                    )
                  )
                  FROM build_error_report ber
                  WHERE ber.template_public_id =
                    ts.public_template_id
                ),
                JSON_ARRAY()
              )
            )
          ),
          JSON_ARRAY()
        ) AS templates

      FROM tbl_clientlnqueries AS projects

      LEFT JOIN tbl_users AS users
        ON projects.userId = users.id

      LEFT JOIN user_templates_no ts 
        ON ts.inquiry_id = projects.id

      WHERE projects.id = ?

      GROUP BY projects.id

      ORDER BY projects.id DESC
    `,
    [id],
  );

 

  const project =
    projects?.[0] || null;

  if (!project) {
    return null;
  }

  /**
   * Fetch complete customization
   * conversations for this inquiry.
   */
  const conversations =
    await getCustomizationConversationsByInquiryId(
      project.public_id
    );

  /**
   * Attach conversations to each template.
   */
  const templates =
    Array.isArray(project.templates)
      ? project.templates
      : [];

  project.templates =
    templates.map((template) => ({
      ...template,
      customization_conversations:
        conversations.filter(
          (conversation) =>
            String(
              conversation.public_template_id
            ) ===
            String(
              template.public_template_id
            )
        )
    }));

  return project;
};

export const fetchProjectDeatils = async () => {
  return db.query("SELECT * FROM tbl_projectdeatils");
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
  const query = `SELECT sf.price as subFeaturedPrice, sf.subFeaturesName, f.featuresName, f.id 
                   FROM tbl_features f
                   JOIN tbl_subfeatures sf ON sf.featureId = f.id`;
  return db.query(query);
};

export const addBillingInfomation = async (data) => {
  return db.query("INSERT INTO tbl_users_billinginfo SET ?", [data]);
};

export const fetchProjectsFeaturesSubfeatures = async (id) => {
  return db.query(
    `SELECT 
    f.id   AS featureId,
    f.featuresName AS featureName,
    COALESCE(
        JSON_ARRAYAGG(
            JSON_OBJECT(
                'subFeatureId', sf.id,
                'subFeatureName', sf.subFeaturesName,
                'status', sf.status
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

export const exportUsersProjectsData = async (filters = {}) => {
  const whereClauses = ["1=1"];
  const params = [];

  const search = String(filters.search || "").trim();
  const buildStatus = String(filters.build_status || filters.status || "").trim().toLowerCase();
  const createdFrom = String(filters.created_from || filters.from || "").trim();
  const createdTo = String(filters.created_to || filters.to || "").trim();
  const datePreset = String(filters.date_preset || filters.preset || "").trim().toLowerCase();

  // 1. Search filter
  if (search) {
    whereClauses.push("(u.name LIKE ? OR u.email LIKE ? OR u.phoneNumber LIKE ? OR p.clientProjectName LIKE ?)");
    const searchLike = `%${search}%`;
    params.push(searchLike, searchLike, searchLike, searchLike);
  }

  // 2. Build status filter
  if (buildStatus && buildStatus !== "all") {
    if (buildStatus === "1" || buildStatus === "success" || buildStatus === "live" || buildStatus === "active") {
      whereClauses.push("COALESCE(p.build_status, 0) = 1");
    } else if (buildStatus === "0" || buildStatus === "failed" || buildStatus === "draft") {
      whereClauses.push("COALESCE(p.build_status, 0) = 0");
    }
  }

  // 3. Date Presets — filter by USER registration date (u.createdAt)
  if (datePreset && datePreset !== "all") {
    if (datePreset === "today") {
      whereClauses.push("u.createdAt >= CURRENT_DATE");
    } else if (datePreset === "last_3_days") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 2 DAY");
    } else if (datePreset === "last_7_days") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 6 DAY");
    } else if (datePreset === "last_30_days") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 29 DAY");
    } else if (datePreset === "last_month") {
      whereClauses.push("YEAR(u.createdAt) = YEAR(CURRENT_DATE - INTERVAL 1 MONTH) AND MONTH(u.createdAt) = MONTH(CURRENT_DATE - INTERVAL 1 MONTH)");
    } else if (datePreset === "3_months" || datePreset === "last_3_months") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 3 MONTH");
    } else if (datePreset === "6_months" || datePreset === "last_6_months") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 6 MONTH");
    } else if (datePreset === "last_year") {
      whereClauses.push("u.createdAt >= CURRENT_DATE - INTERVAL 1 YEAR");
    }
  } else {
    // 4. Custom date range fallback (filter by user registration date)
    if (createdFrom) {
      whereClauses.push("DATE(u.createdAt) >= ?");
      params.push(createdFrom);
    }
    if (createdTo) {
      whereClauses.push("DATE(u.createdAt) <= ?");
      params.push(createdTo);
    }
  }

  const whereSql = whereClauses.join(" AND ");

  return db.query(`
    SELECT 
      u.id AS user_id,
      COALESCE(u.name, '') AS user_name,
      COALESCE(u.email, '') AS user_email,
      COALESCE(u.phoneNumber, '') AS user_phone,
      COALESCE(u.country, '') AS user_country,
      u.createdAt AS user_registered_at,
      COALESCE(p.id, '') AS project_id,
      COALESCE(p.clientProjectName, '') AS project_name,
      COALESCE(p.user_prompt, '') AS project_prompt,
      COALESCE(p.createdAt, '') AS project_created_at,
      COALESCE(
        p.deployed_url, 
        (SELECT react_build_url FROM user_templates_no WHERE inquiry_id = p.id AND react_build_url IS NOT NULL AND react_build_url <> '' ORDER BY id DESC LIMIT 1),
        ''
      ) AS live_url,
      CASE 
        WHEN p.id IS NULL THEN 'No Project'
        WHEN p.build_status = 1 THEN 'Success'
        ELSE 'Failed'
      END AS build_status
    FROM tbl_users u
    LEFT JOIN tbl_clientlnqueries p ON p.userId = u.id
    WHERE ${whereSql}
    ORDER BY u.id DESC, p.id DESC
  `, params);
};

export const fetchUserFeedbacksByAdmin = async ({
  page = 1,
  limit = 20,
  search = "",
  feedback_type = "",
  from = "",
  to = "",
} = {}) => {
  const safePage = Math.max(Number.parseInt(page, 10) || 1, 1);
  const safeLimit = Math.min(Math.max(Number.parseInt(limit, 10) || 20, 1), 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["1=1"];
  const params = [];

  const normalizedSearch = String(search || "").trim();
  if (normalizedSearch) {
    whereClauses.push(`(
      COALESCE(u.name, '') LIKE ?
      OR COALESCE(u.email, '') LIKE ?
      OR COALESCE(uf.feedback_text, '') LIKE ?
      OR COALESCE(uf.reason, '') LIKE ?
      OR COALESCE(p.clientProjectName, '') LIKE ?
    )`);
    const searchLike = `%${normalizedSearch}%`;
    params.push(searchLike, searchLike, searchLike, searchLike, searchLike);
  }

  const normalizedFeedbackType = String(feedback_type || "").trim();
  if (normalizedFeedbackType && normalizedFeedbackType !== "all") {
    whereClauses.push("uf.feedback_type = ?");
    params.push(normalizedFeedbackType);
  }

  const normalizedFrom = String(from || "").trim();
  if (normalizedFrom) {
    whereClauses.push("DATE(uf.created_at) >= ?");
    params.push(normalizedFrom);
  }

  const normalizedTo = String(to || "").trim();
  if (normalizedTo) {
    whereClauses.push("DATE(uf.created_at) <= ?");
    params.push(normalizedTo);
  }

  const whereSql = whereClauses.join(" AND ");

  // Total count
  const countQuery = `
    SELECT COUNT(*) AS total
    FROM user_feedback uf
    LEFT JOIN tbl_users u ON u.id = uf.user_id
    LEFT JOIN tbl_clientlnqueries p ON p.public_id COLLATE utf8mb4_unicode_ci = uf.project_template_id COLLATE utf8mb4_unicode_ci
    WHERE ${whereSql}
  `;
  const countResult = await db.query(countQuery, params);
  const total = countResult[0]?.total || 0;

  // Rows
  const dataQuery = `
    SELECT
      uf.id,
      uf.user_id,
      COALESCE(u.name, 'Unknown') AS user_name,
      COALESCE(u.email, '-') AS user_email,
      uf.feedback_type,
      uf.rating,
      uf.reason,
      uf.feedback_text,
      uf.project_template_id,
      p.id AS project_id,
      COALESCE(p.clientProjectName, '-') AS project_name,
      COALESCE(p.deployed_url, ut.react_build_url, '') AS project_url,
      uf.created_at
    FROM user_feedback uf
    LEFT JOIN tbl_users u ON u.id = uf.user_id
    LEFT JOIN tbl_clientlnqueries p ON p.public_id COLLATE utf8mb4_unicode_ci = uf.project_template_id COLLATE utf8mb4_unicode_ci
    LEFT JOIN user_templates_no ut ON ut.id = (
      SELECT id FROM user_templates_no
      WHERE inquiry_id = p.id
      ORDER BY selected_deployment DESC, id DESC
      LIMIT 1
    )
    WHERE ${whereSql}
    ORDER BY uf.id DESC
    LIMIT ? OFFSET ?
  `;
  const rows = await db.query(dataQuery, [...params, safeLimit, offset]);

  return {
    rows,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
    }
  };
};

/**========================model end========================= */
