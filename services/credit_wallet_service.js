import db from "../config/db.js";
import {
  sendCreditsLowEmail,
  sendCreditsExhaustedEmail
} from "../utils/emailService.js";

const FREE_PLAN_KEY = "free_plan";
const DEFAULT_SIGNUP_CREDITS = 50;
const SIGNUP_BONUS_SOURCE_KEY = "SIGNUP_BONUS";
const SUBSCRIPTION_MONTHLY_GRANT_SOURCE_KEY = "SUBSCRIPTION_MONTHLY_GRANT";
const TOPUP_PURCHASE_SOURCE_KEY = "TOPUP_PURCHASE";
const PLAN_CREDIT_BUCKET = "PLAN";
const TOPUP_CREDIT_BUCKET = "TOPUP";

const normalizeCredits = (value, fallback = 0) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
};

const resolveGrantBucket = (sourceKey) => {
  const key = String(sourceKey || "")
    .trim()
    .toUpperCase();
  return key === TOPUP_PURCHASE_SOURCE_KEY
    ? TOPUP_CREDIT_BUCKET
    : PLAN_CREDIT_BUCKET;
};

const parseJsonObject = (value) => {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(String(value));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch (error) {
    return {};
  }
};

const toTitleFromKey = (value) => {
  return String(value || "")
    .trim()
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
};

const resolveCreditActionName = ({ sourceKey, actionNameFromCost }) => {
  if (actionNameFromCost) return actionNameFromCost;

  const key = String(sourceKey || "")
    .trim()
    .toUpperCase();

  if (!key) return "Credit Transaction";
  if (key === SIGNUP_BONUS_SOURCE_KEY) return "Signup Bonus";
  if (key === TOPUP_PURCHASE_SOURCE_KEY) return "Top-Up Purchase";
  if (key === SUBSCRIPTION_MONTHLY_GRANT_SOURCE_KEY)
    return "Subscription Monthly Grant";

  return toTitleFromKey(key);
};

export const getCreditActionCost = async (actionKey, fallbackCredits = 0) => {
  const key = String(actionKey || "")
    .trim()
    .toUpperCase();
  if (!key) return normalizeCredits(fallbackCredits, 0);

  try {
    const rows = await db.query(
      `SELECT credits_required
       FROM credit_action_costs
       WHERE action_key = ? AND is_active = 1
       LIMIT 1`,
      [key],
    );

    if (!rows.length) {
      return normalizeCredits(fallbackCredits, 0);
    }

    return normalizeCredits(rows[0].credits_required, fallbackCredits);
  } catch (error) {
    return normalizeCredits(fallbackCredits, 0);
  }
};

const getSignupCreditsFromFreePlan = async () => {
  try {
    const mappedRows = await db.query(
      `SELECT COALESCE(cp.credit_points, 0) AS credit_points
       FROM credit_plans cp
       JOIN subscription_plans sp ON sp.id = cp.subscription_plan_id
       WHERE cp.plan_source_type = 'SUBSCRIPTION'
         AND sp.plan_key = ?
         AND cp.is_active = 1
       LIMIT 1`,
      [FREE_PLAN_KEY],
    );

    if (!mappedRows.length) {
      return DEFAULT_SIGNUP_CREDITS;
    }

    const freePlanCredits = normalizeCredits(mappedRows[0].credit_points, 0);
    return freePlanCredits > 0 ? freePlanCredits : DEFAULT_SIGNUP_CREDITS;
  } catch (error) {
    return DEFAULT_SIGNUP_CREDITS;
  }
};

export const ensureCreditWalletForUser = async (
  userId,
  { grantSignupBonus = false } = {},
) => {
  if (!Number.isInteger(Number(userId)) || Number(userId) <= 0) {
    throw new Error("Valid userId is required");
  }

  const numericUserId = Number(userId);

  await db.query("START TRANSACTION");
  try {
    await db.query(
      `INSERT INTO credit_wallets (
        user_id,
        balance_credits,
        plan_credits_balance,
        topup_credits_balance,
        lifetime_earned,
        plan_credits_lifetime_earned,
        topup_credits_lifetime_earned,
        lifetime_used,
        status,
        created_at,
        updated_at
      ) VALUES (?, 0, 0, 0, 0, 0, 0, 0, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON DUPLICATE KEY UPDATE updated_at = CURRENT_TIMESTAMP`,
      [numericUserId],
    );

    const walletRows = await db.query(
      "SELECT * FROM credit_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE",
      [numericUserId],
    );

    if (!walletRows.length) {
      throw new Error("Failed to initialize credit wallet");
    }

    const wallet = walletRows[0];
    let currentBalance = normalizeCredits(wallet.balance_credits, 0);
    let currentPlanBalance = normalizeCredits(wallet.plan_credits_balance, 0);
    let currentTopupBalance = normalizeCredits(wallet.topup_credits_balance, 0);
    let currentLifetimeEarned = normalizeCredits(wallet.lifetime_earned, 0);
    let currentPlanLifetimeEarned = normalizeCredits(
      wallet.plan_credits_lifetime_earned,
      0,
    );
    let grantedSignupBonus = false;

    if (grantSignupBonus) {
      const existingSignupGrant = await db.query(
        `SELECT id
         FROM credit_transactions
         WHERE user_id = ? AND source_key = ?
         LIMIT 1`,
        [numericUserId, SIGNUP_BONUS_SOURCE_KEY],
      );

      if (!existingSignupGrant.length) {
        const signupCredits = await getSignupCreditsFromFreePlan();

        if (signupCredits > 0) {
          currentBalance += signupCredits;
          currentPlanBalance += signupCredits;
          currentLifetimeEarned += signupCredits;
          currentPlanLifetimeEarned += signupCredits;

          await db.query(
            `UPDATE credit_wallets
             SET balance_credits = ?,
                 plan_credits_balance = ?,
                 topup_credits_balance = ?,
                 lifetime_earned = ?,
                 plan_credits_lifetime_earned = ?,
                 last_grant_at = CURRENT_TIMESTAMP,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = ?`,
            [
              currentBalance,
              currentPlanBalance,
              currentTopupBalance,
              currentLifetimeEarned,
              currentPlanLifetimeEarned,
              wallet.id,
            ],
          );

          await db.query(
            `INSERT INTO credit_transactions (
              user_id,
              wallet_id,
              transaction_type,
              source_key,
              credits,
              credit_delta,
              balance_after,
              plan_credits_delta,
              topup_credits_delta,
              plan_balance_after,
              topup_balance_after,
              amount_inr,
              currency,
              reference_type,
              reference_id,
              created_at
            ) VALUES (?, ?, 'GRANT', ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'INR', 'USER', ?, CURRENT_TIMESTAMP)`,
            [
              numericUserId,
              wallet.id,
              SIGNUP_BONUS_SOURCE_KEY,
              signupCredits,
              signupCredits,
              currentBalance,
              signupCredits,
              0,
              currentPlanBalance,
              currentTopupBalance,
              String(numericUserId),
            ],
          );

          grantedSignupBonus = true;
        }
      }
    }

    await db.query("COMMIT");

    return {
      walletId: wallet.id,
      balanceCredits: currentBalance,
      planCreditsBalance: currentPlanBalance,
      topupCreditsBalance: currentTopupBalance,
      lifetimeEarned: currentLifetimeEarned,
      planLifetimeEarned: currentPlanLifetimeEarned,
      topupLifetimeEarned: normalizeCredits(
        wallet.topup_credits_lifetime_earned,
        0,
      ),
      lifetimeUsed: normalizeCredits(wallet.lifetime_used, 0),
      grantedSignupBonus,
    };
  } catch (error) {
    await db.query("ROLLBACK");
    throw new Error(
      `Failed to ensure credit wallet for user: ${error.message || error}`,
    );
  }
};

export const getCreditBalanceByUserId = async (userId) => {
  const walletRows = await db.query(
    `SELECT
      id,
      user_id,
      balance_credits,
      plan_credits_balance,
      topup_credits_balance,
      lifetime_earned,
      plan_credits_lifetime_earned,
      topup_credits_lifetime_earned,
      lifetime_used,
      status,
      last_grant_at,
      last_debit_at,
      created_at,
      updated_at
     FROM credit_wallets
     WHERE user_id = ?
     LIMIT 1`,
    [Number(userId)],
  );

  return walletRows[0] || null;
};

export const getCreditHistoryByUserId = async ({
  userId,
  limit = 20,
  offset = 0,
}) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const rows = await db.query(
    `SELECT
      ct.id,
      ct.transaction_type,
      ct.source_key,
      cac.action_name AS action_name,
      ct.credits,
      ct.credit_delta,
      ct.balance_after,
      ct.plan_credits_delta,
      ct.topup_credits_delta,
      ct.plan_balance_after,
      ct.topup_balance_after,
      ct.amount_inr,
      ct.currency,
      ct.reference_type,
      ct.reference_id,
      ct.meta_json,
      ct.created_at
     FROM credit_transactions ct
     LEFT JOIN credit_action_costs cac
       ON cac.action_key = ct.source_key
      AND cac.is_active = 1
     WHERE ct.user_id = ?
     ORDER BY ct.id DESC
     LIMIT ? OFFSET ?`,
    [Number(userId), safeLimit, safeOffset],
  );

  const hydratedRows = rows.map((row) => ({
    ...row,
    action_name: resolveCreditActionName({
      sourceKey: row.source_key,
      actionNameFromCost: row.action_name,
    }),
  }));

  const totalRows = await db.query(
    "SELECT COUNT(*) AS total FROM credit_transactions WHERE user_id = ?",
    [Number(userId)],
  );

  return {
    rows: hydratedRows,
    total: Number(totalRows?.[0]?.total || 0),
    limit: safeLimit,
    offset: safeOffset,
  };
};

const toDateOrNow = (value) => {
  if (!value) return new Date();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

const addMonthsPreservingDay = (dateValue, monthsToAdd) => {
  const source = new Date(dateValue);
  const day = source.getDate();
  const hours = source.getHours();
  const minutes = source.getMinutes();
  const seconds = source.getSeconds();
  const ms = source.getMilliseconds();

  const shifted = new Date(source);
  shifted.setDate(1);
  shifted.setMonth(shifted.getMonth() + monthsToAdd);
  const maxDay = new Date(
    shifted.getFullYear(),
    shifted.getMonth() + 1,
    0,
  ).getDate();
  shifted.setDate(Math.min(day, maxDay));
  shifted.setHours(hours, minutes, seconds, ms);
  return shifted;
};

const resolveMonthlyCycleWindow = ({ anchorDate, cycleDate, cycleNumber = null }) => {
  const anchor = toDateOrNow(anchorDate);
  let cycleStart;

  if (typeof cycleNumber === "number" && cycleNumber >= 0) {
    cycleStart = addMonthsPreservingDay(anchor, cycleNumber);
  } else {
    // Add 48-hour buffer to current timestamp to account for payment gateway auto-debit pre-triggers & time-zone shifts
    const rawCurrent = toDateOrNow(cycleDate);
    const bufferedCurrent = new Date(rawCurrent.getTime() + 48 * 60 * 60 * 1000);

    cycleStart = new Date(anchor);

    if (bufferedCurrent >= anchor) {
      let monthDiff =
        (bufferedCurrent.getFullYear() - anchor.getFullYear()) * 12 +
        (bufferedCurrent.getMonth() - anchor.getMonth());

      cycleStart = addMonthsPreservingDay(anchor, monthDiff);

      if (cycleStart > bufferedCurrent) {
        monthDiff -= 1;
        cycleStart = addMonthsPreservingDay(anchor, monthDiff);
      }
    }
  }

  const cycleEnd = addMonthsPreservingDay(cycleStart, 1);
  const cycleKey = `M_${cycleStart.toISOString().slice(0, 10)}`;

  return { cycleKey, cycleStart, cycleEnd };
};

const getExistingCreditTransaction = async ({
  userId,
  sourceKey,
  referenceType,
  referenceId,
}) => {
  if (!referenceType || !referenceId) {
    return null;
  }

  const rows = await db.query(
    `SELECT *
     FROM credit_transactions
     WHERE user_id = ?
       AND source_key = ?
       AND reference_type = ?
       AND reference_id = ?
     LIMIT 1`,
    [Number(userId), sourceKey, referenceType, referenceId],
  );

  return rows[0] || null;
};

export const applyCreditGrant = async ({
  userId,
  sourceKey,
  credits,
  amountInr = null,
  currency = "INR",
  referenceType = null,
  referenceId = null,
  metaJson = null,
  transactionType = "GRANT",
}) => {
  const safeCredits = normalizeCredits(credits, 0);
  if (safeCredits <= 0) {
    return {
      granted: false,
      reason: "NO_CREDITS",
      transactionId: null,
      balanceCredits: null,
    };
  }

  await ensureCreditWalletForUser(userId, { grantSignupBonus: false });

  await db.query("START TRANSACTION");
  try {
    const walletRows = await db.query(
      "SELECT * FROM credit_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE",
      [Number(userId)],
    );
    const wallet = walletRows[0] || null;
    if (!wallet) {
      throw new Error("Credit wallet not found");
    }

    let existing = null;
    if (referenceType && referenceId) {
      const existingRows = await db.query(
        `SELECT *
         FROM credit_transactions
         WHERE user_id = ?
           AND source_key = ?
           AND reference_type = ?
           AND reference_id = ?
         LIMIT 1
         FOR UPDATE`,
        [Number(userId), sourceKey, referenceType, referenceId],
      );
      existing = existingRows[0] || null;
    }

    if (existing) {
      await db.query("COMMIT");
      return {
        granted: false,
        reason: "ALREADY_GRANTED",
        transactionId: existing.id,
        balanceCredits: Number(existing.balance_after || 0),
        planCreditsBalance: Number(existing.plan_balance_after || 0),
        topupCreditsBalance: Number(existing.topup_balance_after || 0),
      };
    }

    const grantBucket = resolveGrantBucket(sourceKey);
    const planDelta = grantBucket === PLAN_CREDIT_BUCKET ? safeCredits : 0;
    const topupDelta = grantBucket === TOPUP_CREDIT_BUCKET ? safeCredits : 0;

    const currentBalance = normalizeCredits(wallet.balance_credits, 0);
    const currentPlanBalance = normalizeCredits(wallet.plan_credits_balance, 0);
    const currentTopupBalance = normalizeCredits(
      wallet.topup_credits_balance,
      0,
    );

    const balanceAfter = currentBalance + safeCredits;
    const planBalanceAfter = currentPlanBalance + planDelta;
    const topupBalanceAfter = currentTopupBalance + topupDelta;

    await db.query(
      `UPDATE credit_wallets
       SET balance_credits = ?,
           plan_credits_balance = ?,
           topup_credits_balance = ?,
           lifetime_earned = lifetime_earned + ?,
           plan_credits_lifetime_earned = plan_credits_lifetime_earned + ?,
           topup_credits_lifetime_earned = topup_credits_lifetime_earned + ?,
           last_grant_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        balanceAfter,
        planBalanceAfter,
        topupBalanceAfter,
        safeCredits,
        planDelta,
        topupDelta,
        wallet.id,
      ],
    );

    const insertResult = await db.query(
      `INSERT INTO credit_transactions (
        user_id,
        wallet_id,
        transaction_type,
        source_key,
        credits,
        credit_delta,
        balance_after,
        plan_credits_delta,
        topup_credits_delta,
        plan_balance_after,
        topup_balance_after,
        amount_inr,
        currency,
        reference_type,
        reference_id,
        meta_json,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        Number(userId),
        wallet.id,
        transactionType,
        sourceKey,
        safeCredits,
        safeCredits,
        balanceAfter,
        planDelta,
        topupDelta,
        planBalanceAfter,
        topupBalanceAfter,
        amountInr,
        currency,
        referenceType,
        referenceId,
        metaJson ? JSON.stringify(metaJson) : null,
      ],
    );

    await db.query("COMMIT");
    return {
      granted: true,
      reason: "GRANTED",
      transactionId: insertResult?.insertId || null,
      balanceCredits: balanceAfter,
      planCreditsBalance: planBalanceAfter,
      topupCreditsBalance: topupBalanceAfter,
    };
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
};

export const getActiveTopupPacks = async (currency = "INR") => {
  const targetCurrency = String(currency || "INR").trim().toUpperCase();
  return db.query(
    `SELECT
      id,
      credit_plan_key AS pack_key,
      plan_name AS pack_name,
      amount_inr AS price_inr,
      credit_points AS credits,
      is_active,
      sort_order,
      currency
    FROM credit_plans
    WHERE plan_source_type = 'TOPUP' AND topup_allowed = 1
      AND is_active = 1 AND currency = ?
    ORDER BY sort_order ASC, id ASC`,
    [targetCurrency]
  );
};

export const getTopupPackByKey = async (packKey) => {
  const key = String(packKey || "");
  const rows = await db.query(
    `SELECT
      id,
      credit_plan_key AS pack_key,
      plan_name AS pack_name,
      amount_inr AS price_inr,
      credit_points AS credits,
      currency,
      is_active
    FROM credit_plans
    WHERE plan_source_type = 'TOPUP'
      AND credit_plan_key = ?
    LIMIT 1`,
    [key],
  );

  return rows[0] || null;
};

export const grantTopupCredits = async ({
  userId,
  packKey,
  orderId,
  amountInr,
  currency = "INR",
  cfPaymentId = null,
}) => {
  const pack = await getTopupPackByKey(packKey);
  if (!pack || Number(pack.is_active || 0) !== 1) {
    throw new Error("Invalid or inactive top-up pack");
  }

  const credits = normalizeCredits(pack.credits, 0);
  if (credits <= 0) {
    throw new Error("Top-up pack credits are invalid");
  }

  const safeAmount = Number(amountInr);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error("Invalid top-up amount");
  }

  return applyCreditGrant({
    userId,
    sourceKey: TOPUP_PURCHASE_SOURCE_KEY,
    credits,
    amountInr: safeAmount,
    currency,
    referenceType: "CASHFREE_ORDER",
    referenceId: String(orderId),
    metaJson: {
      pack_key: pack.pack_key,
      pack_name: pack.pack_name,
      cf_payment_id: cfPaymentId || null,
    },
    transactionType: "TOPUP",
  });
};

export const grantCustomTopupCredits = async ({
  userId,
  credits,
  orderId,
  amountInr,
  currency = "INR",
  cfPaymentId = null,
  ratePerCredit = null,
}) => {
  const safeCredits = normalizeCredits(credits, 0);
  if (safeCredits <= 0) {
    throw new Error("Invalid custom top-up credits");
  }

  const safeAmount = Number(amountInr);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error("Invalid custom top-up amount");
  }

  const safeRate = Number(ratePerCredit);

  return applyCreditGrant({
    userId,
    sourceKey: TOPUP_PURCHASE_SOURCE_KEY,
    credits: safeCredits,
    amountInr: safeAmount,
    currency,
    referenceType: "CASHFREE_ORDER",
    referenceId: String(orderId),
    metaJson: {
      custom_topup: true,
      credits: safeCredits,
      rate_per_credit: Number.isFinite(safeRate) && safeRate > 0 ? safeRate : null,
      cf_payment_id: cfPaymentId || null,
    },
    transactionType: "TOPUP",
  });
};

export const debitUserCredits = async ({
  userId,
  credits,
  sourceKey = "PROJECT_GENERATION",
  referenceType = null,
  referenceId = null,
  metaJson = null,
}) => {
  const numericUserId = Number(userId);
  const safeCredits = normalizeCredits(credits, 0);
  const safeSourceKey = String(sourceKey || "PROJECT_GENERATION")
    .trim()
    .toUpperCase()
    .slice(0, 80);

  if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
    throw new Error("Valid userId is required");
  }

  if (safeCredits <= 0) {
    return {
      debited: false,
      reason: "INVALID_CREDITS",
      balanceCredits: null,
      planCreditsBalance: null,
      topupCreditsBalance: null,
      transactionId: null,
    };
  }

  await ensureCreditWalletForUser(numericUserId, { grantSignupBonus: false });

  await db.query("START TRANSACTION");
  try {
    const walletRows = await db.query(
      "SELECT * FROM credit_wallets WHERE user_id = ? LIMIT 1 FOR UPDATE",
      [numericUserId],
    );

    const wallet = walletRows[0] || null;
    if (!wallet) {
      throw new Error("Credit wallet not found");
    }

    if (referenceType && referenceId) {
      const existingRows = await db.query(
        `SELECT id, balance_after, plan_balance_after, topup_balance_after
         FROM credit_transactions
         WHERE user_id = ?
           AND transaction_type = 'DEBIT'
           AND source_key = ?
           AND reference_type = ?
           AND reference_id = ?
         LIMIT 1`,
        [
          numericUserId,
          safeSourceKey,
          String(referenceType),
          String(referenceId),
        ],
      );

      if (existingRows.length) {
        await db.query("COMMIT");
        return {
          debited: false,
          reason: "ALREADY_DEBITED",
          balanceCredits: Number(existingRows[0].balance_after || 0),
          planCreditsBalance: Number(existingRows[0].plan_balance_after || 0),
          topupCreditsBalance: Number(existingRows[0].topup_balance_after || 0),
          transactionId: existingRows[0].id,
        };
      }
    }

    const currentBalance = normalizeCredits(wallet.balance_credits, 0);
    const currentPlanBalance = normalizeCredits(wallet.plan_credits_balance, 0);
    const currentTopupBalance = normalizeCredits(
      wallet.topup_credits_balance,
      0,
    );
    if (currentBalance < safeCredits) {
      await db.query("COMMIT");
      return {
        debited: false,
        reason: "INSUFFICIENT_CREDITS",
        balanceCredits: currentBalance,
        planCreditsBalance: currentPlanBalance,
        topupCreditsBalance: currentTopupBalance,
        transactionId: null,
      };
    }

    const fromPlan = Math.min(currentPlanBalance, safeCredits);
    const remainingAfterPlan = safeCredits - fromPlan;
    const fromTopup = Math.min(currentTopupBalance, remainingAfterPlan);

    if (fromPlan + fromTopup < safeCredits) {
      await db.query("COMMIT");
      return {
        debited: false,
        reason: "INSUFFICIENT_CREDITS",
        balanceCredits: currentBalance,
        planCreditsBalance: currentPlanBalance,
        topupCreditsBalance: currentTopupBalance,
        transactionId: null,
      };
    }

    const nextBalance = currentBalance - safeCredits;
    const nextPlanBalance = currentPlanBalance - fromPlan;
    const nextTopupBalance = currentTopupBalance - fromTopup;

    await db.query(
      `UPDATE credit_wallets
       SET balance_credits = ?,
           plan_credits_balance = ?,
           topup_credits_balance = ?,
           lifetime_used = lifetime_used + ?,
           last_debit_at = CURRENT_TIMESTAMP,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextBalance, nextPlanBalance, nextTopupBalance, safeCredits, wallet.id],
    );

    const parsedMeta = parseJsonObject(metaJson);
    const mergedMeta = {
      ...parsedMeta,
      debit_split: {
        from_plan_credits: fromPlan,
        from_topup_credits: fromTopup,
      },
    };

    const insertResult = await db.query(
      `INSERT INTO credit_transactions (
        user_id,
        wallet_id,
        transaction_type,
        source_key,
        credits,
        credit_delta,
        balance_after,
        plan_credits_delta,
        topup_credits_delta,
        plan_balance_after,
        topup_balance_after,
        amount_inr,
        currency,
        reference_type,
        reference_id,
        meta_json,
        created_at
      ) VALUES (?, ?, 'DEBIT', ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'INR', ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        numericUserId,
        wallet.id,
        safeSourceKey,
        safeCredits,
        -safeCredits,
        nextBalance,
        -fromPlan,
        -fromTopup,
        nextPlanBalance,
        nextTopupBalance,
        referenceType ? String(referenceType) : null,
        referenceId ? String(referenceId) : null,
        JSON.stringify(mergedMeta),
      ],
    );

    await db.query("COMMIT");

    // Lifecycle Email Trigger: Check if balance is low or exhausted
    try {
      if (nextBalance === 0) {
        db.query("SELECT name, email FROM tbl_users WHERE id = ? LIMIT 1", [numericUserId])
          .then((userRows) => {
            if (userRows && userRows.length > 0) {
              sendCreditsExhaustedEmail({ id: numericUserId, name: userRows[0].name, email: userRows[0].email }).catch((e) =>
                console.warn("[Lifecycle Email Alert Error]:", e.message)
              );
            }
          })
          .catch((err) => console.warn("[Lifecycle Email User Query Error]:", err.message));
      } else if (nextBalance <= 10) {
        db.query("SELECT name, email FROM tbl_users WHERE id = ? LIMIT 1", [numericUserId])
          .then((userRows) => {
            if (userRows && userRows.length > 0) {
              sendCreditsLowEmail({ id: numericUserId, name: userRows[0].name, email: userRows[0].email }, nextBalance).catch((e) =>
                console.warn("[Lifecycle Email Alert Error]:", e.message)
              );
            }
          })
          .catch((err) => console.warn("[Lifecycle Email User Query Error]:", err.message));
      }
    } catch (emailErr) {
      console.warn("[Lifecycle Email Check Error]:", emailErr.message);
    }

    return {
      debited: true,
      reason: "DEBITED",
      balanceCredits: nextBalance,
      planCreditsBalance: nextPlanBalance,
      topupCreditsBalance: nextTopupBalance,
      transactionId: insertResult?.insertId || null,
    };
  } catch (error) {
    await db.query("ROLLBACK");
    throw new Error(`Failed to debit credits: ${error.message || error}`);
  }
};

export const grantMonthlyCreditsForSubscription = async ({
  userId,
  subscriptionId,
  planKey,
  billingInterval = "MONTH",
  subscriptionStartDate = null,
  cycleDate = null,
  cycleNumber = null,
  referenceId = null,
  referenceMeta = null,
}) => {
  const planRows = await db.query(
    `SELECT
      sp.plan_key,
      sp.plan_type,
      sp.billing_interval,
      COALESCE(cp.credit_points, 0) AS credits_per_cycle,
      COALESCE(
        cp.grant_cycle,
        CASE WHEN sp.plan_type = 'FREE' THEN 'SIGNUP' ELSE 'MONTHLY' END
      ) AS grant_cycle
    FROM subscription_plans sp
    LEFT JOIN credit_plans cp
      ON cp.subscription_plan_id = sp.id
     AND cp.plan_source_type = 'SUBSCRIPTION'
     AND cp.is_active = 1
    WHERE sp.plan_key = ? AND sp.is_active = 1
    LIMIT 1`,
    [String(planKey || "")],
  );

  const plan = planRows[0] || null;
  if (!plan || String(plan.plan_type || "").toUpperCase() === "FREE") {
    return { granted: false, reason: "FREE_PLAN", cycleKey: null };
  }

  const grantCycle = String(plan.grant_cycle || "MONTHLY").toUpperCase();
  if (grantCycle !== "MONTHLY" && grantCycle !== "QUARTERLY" && grantCycle !== "ONE_TIME") {
    return { granted: false, reason: "PLAN_NOT_GRANT_ELIGIBLE", cycleKey: null };
  }

  const creditsPerCycle = normalizeCredits(plan.credits_per_cycle, 0);
  if (creditsPerCycle <= 0) {
    return { granted: false, reason: "NO_PLAN_CREDITS", cycleKey: null };
  }

  const { cycleKey, cycleStart, cycleEnd } = resolveMonthlyCycleWindow({
    anchorDate: subscriptionStartDate || cycleDate || new Date(),
    cycleDate: cycleDate || new Date(),
    cycleNumber: typeof cycleNumber === "number" ? cycleNumber : null,
  });

  await db.query(
    `INSERT INTO user_credit_cycles (
      user_id,
      subscription_id,
      plan_key,
      billing_interval,
      cycle_key,
      cycle_start,
      cycle_end,
      credits_allocated,
      credits_granted,
      grant_status,
      created_at,
      updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    ON DUPLICATE KEY UPDATE
      plan_key = VALUES(plan_key),
      billing_interval = VALUES(billing_interval),
      cycle_start = VALUES(cycle_start),
      cycle_end = VALUES(cycle_end),
      credits_allocated = VALUES(credits_allocated),
      updated_at = CURRENT_TIMESTAMP`,
    [
      Number(userId),
      String(subscriptionId),
      String(plan.plan_key),
      String(billingInterval || plan.billing_interval || "MONTH").toUpperCase(),
      cycleKey,
      cycleStart,
      cycleEnd,
      creditsPerCycle,
    ],
  );

  const cycleRows = await db.query(
    `SELECT *
     FROM user_credit_cycles
     WHERE subscription_id = ? AND cycle_key = ?
     LIMIT 1`,
    [String(subscriptionId), cycleKey],
  );

  const cycleRow = cycleRows[0] || null;
  if (!cycleRow) {
    throw new Error("Failed to resolve user credit cycle");
  }

  if (Number(cycleRow.credits_granted || 0) === 1) {
    return {
      granted: false,
      reason: "ALREADY_GRANTED",
      cycleKey,
      transactionId: cycleRow.grant_txn_id || null,
    };
  }

  const claimResult = await db.query(
    `UPDATE user_credit_cycles
     SET credits_granted = 2,
         grant_status = 'PENDING',
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND credits_granted = 0`,
    [cycleRow.id],
  );

  if (!Number(claimResult?.affectedRows || 0)) {
    const refreshedRows = await db.query(
      "SELECT credits_granted, grant_txn_id FROM user_credit_cycles WHERE id = ? LIMIT 1",
      [cycleRow.id],
    );
    const refreshed = refreshedRows[0] || {};
    if (Number(refreshed.credits_granted || 0) === 1) {
      return {
        granted: false,
        reason: "ALREADY_GRANTED",
        cycleKey,
        transactionId: refreshed.grant_txn_id || null,
      };
    }
    return {
      granted: false,
      reason: "IN_PROGRESS",
      cycleKey,
      transactionId: refreshed.grant_txn_id || null,
    };
  }

  try {
    const grantResult = await applyCreditGrant({
      userId,
      sourceKey: SUBSCRIPTION_MONTHLY_GRANT_SOURCE_KEY,
      credits: creditsPerCycle,
      amountInr: null,
      currency: "INR",
      referenceType: "SUBSCRIPTION_CYCLE",
      referenceId: `${subscriptionId}:${cycleKey}`,
      metaJson: {
        plan_key: plan.plan_key,
        billing_interval: String(
          billingInterval || plan.billing_interval || "MONTH",
        ).toUpperCase(),
        trigger_reference: referenceId || null,
        ...((referenceMeta && typeof referenceMeta === "object"
          ? referenceMeta
          : {}) || {}),
      },
      transactionType: "GRANT",
    });

    await db.query(
      `UPDATE user_credit_cycles
       SET credits_granted = 1,
           grant_status = 'GRANTED',
           grant_txn_id = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [grantResult.transactionId, cycleRow.id],
    );

    return {
      granted: grantResult.granted,
      reason: grantResult.reason,
      cycleKey,
      transactionId: grantResult.transactionId,
      balanceCredits: grantResult.balanceCredits,
    };
  } catch (error) {
    await db.query(
      `UPDATE user_credit_cycles
       SET credits_granted = 0,
           grant_status = 'FAILED',
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [cycleRow.id],
    );
    throw error;
  }
};

export const runMonthlyCreditsGrantScheduler = async ({
  now = new Date(),
} = {}) => {
  const eligibleRows = await db.query(
    `SELECT
      us.user_id,
      us.subscription_id,
      us.plan_key,
      us.status,
      us.start_date,
      us.next_charge_date,
      sp.billing_interval,
      COALESCE(cp.credit_points, 0) AS credits_per_cycle
    FROM user_subscriptions us
    JOIN subscription_plans sp ON sp.plan_key = us.plan_key
    LEFT JOIN credit_plans cp
      ON cp.subscription_plan_id = sp.id
     AND cp.plan_source_type = 'SUBSCRIPTION'
     AND cp.is_active = 1
    WHERE sp.is_active = 1
      AND sp.plan_type <> 'FREE'
      AND COALESCE(cp.credit_points, 0) > 0
      AND COALESCE(cp.grant_cycle, 'MONTHLY') = 'MONTHLY'
      AND us.status IN ('ACTIVE','BANK_APPROVAL_PENDING')
      AND us.id = (
        SELECT us2.id
        FROM user_subscriptions us2
        JOIN subscription_plans sp2 ON sp2.plan_key = us2.plan_key
        WHERE us2.user_id = us.user_id
          AND sp2.plan_type <> 'FREE'
        ORDER BY
          CASE
            WHEN us2.status = 'ACTIVE' THEN 0
            WHEN us2.status = 'BANK_APPROVAL_PENDING' THEN 1
            WHEN us2.status = 'CANCELLED' THEN 2
            WHEN us2.status = 'SCHEDULED' THEN 3
            WHEN us2.status = 'PENDING' THEN 4
            WHEN us2.status = 'AUTH_PENDING' THEN 5
            ELSE 6
          END,
          us2.created_at DESC
        LIMIT 1
      )`,
  );

  let grantedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const row of eligibleRows) {
    try {
      const billingInterval = String(row.billing_interval || "MONTH").toUpperCase();

      // Check if billing interval is monthly and if we have reached the next charge date
      if (billingInterval === "MONTH" && row.next_charge_date) {
        const nextChargeDate = new Date(row.next_charge_date);
        // If current date is still before next charge date, the current cycle is still active/paid.
        // We do NOT grant credits for the next cycle yet.
        if (now < nextChargeDate) {
          skippedCount += 1;
          continue;
        }

        // If we are at or past the renewal date, double check with Cashfree to see if payment was successful
        try {
          const cashfreeBaseUrl = process.env.CASHFREE_ENVIRONMENT === "production"
            ? "https://api.cashfree.com/pg"
            : "https://sandbox.cashfree.com/pg";

          const response = await fetch(`${cashfreeBaseUrl}/subscriptions/${row.subscription_id}`, {
            method: "GET",
            headers: {
              "x-api-version": "2025-01-01",
              "x-client-id": process.env.CASHFREE_APP_ID,
              "x-client-secret": process.env.CASHFREE_SECRET_KEY,
              "Content-Type": "application/json",
            },
          });

          if (!response.ok) {
            const errBody = await response.json().catch(() => ({}));
            console.error(`Failed to fetch subscription ${row.subscription_id} from Cashfree in scheduler:`, errBody.message || response.statusText);
            failedCount += 1;
            continue;
          }

          const cfSubscription = await response.json();
          const cfStatus = String(cfSubscription.status || "").toUpperCase();

          // If subscription is not ACTIVE on Cashfree, it could be on hold, failed, or cancelled.
          // In this case, we update local status and do NOT grant credits.
          if (cfStatus !== "ACTIVE") {
            const localStatusMap = {
              "ON_HOLD": "ON_HOLD",
              "CANCELLED": "CANCELLED",
              "FAILED": "FAILED",
              "SUSPENDED": "SUSPENDED",
              "COMPLETED": "COMPLETED",
            };
            const updatedStatus = localStatusMap[cfStatus] || cfStatus;
            
            await db.query(
              "UPDATE user_subscriptions SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE subscription_id = ?",
              [updatedStatus, row.subscription_id]
            );
            
            console.log(`Subscription ${row.subscription_id} is not ACTIVE on Cashfree (status: ${cfStatus}). Local status updated. Skipping credits.`);
            skippedCount += 1;
            continue;
          }

          // If Cashfree status is ACTIVE, verify that the next charge time has actually advanced 
          // beyond our local next_charge_date.
          if (cfSubscription.next_charge_time) {
            const cfNextChargeTime = new Date(cfSubscription.next_charge_time);
            const dbNextChargeDate = new Date(row.next_charge_date);

            // If Cashfree's next charge time has not advanced, it means Cashfree hasn't processed/succeeded 
            // the charge for the new billing cycle yet. Do not grant credits.
            if (cfNextChargeTime <= dbNextChargeDate) {
              console.log(`Subscription ${row.subscription_id} is ACTIVE but next charge time (${cfSubscription.next_charge_time}) has not advanced beyond DB date (${row.next_charge_date}). Skipping credits.`);
              skippedCount += 1;
              continue;
            }

            // Since it is ACTIVE and next charge time has advanced, update our local database first
            await db.query(
              "UPDATE user_subscriptions SET next_charge_date = ?, status = 'ACTIVE', updated_at = CURRENT_TIMESTAMP WHERE subscription_id = ?",
              [cfNextChargeTime, row.subscription_id]
            );
            // Update row so that the subsequent credit granting functions get the correct updated next charge date
            row.next_charge_date = cfNextChargeTime;
          }
        } catch (apiError) {
          console.error(`Failed to verify subscription ${row.subscription_id} with Cashfree API in scheduler:`, apiError.message || apiError);
          failedCount += 1;
          continue;
        }
      }

      const result = await grantMonthlyCreditsForSubscription({
        userId: Number(row.user_id),
        subscriptionId: String(row.subscription_id),
        planKey: String(row.plan_key),
        billingInterval: billingInterval,
        subscriptionStartDate: row.start_date || now,
        cycleDate: now,
        referenceId: "CRON_MONTHLY",
        referenceMeta: { trigger: "CRON_MONTHLY" },
      });

      if (result.granted) {
        grantedCount += 1;
      } else {
        skippedCount += 1;
      }
    } catch (error) {
      failedCount += 1;
      console.error(
        `Monthly credit grant failed for user ${row.user_id} / subscription ${row.subscription_id}:`,
        error.message || error,
      );
    }
  }

  return {
    totalEligible: eligibleRows.length,
    grantedCount,
    skippedCount,
    failedCount,
  };
};
