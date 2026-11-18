import dotenv from "dotenv";
import db from "../config/db.js";
import { insertSuccessPayment } from "../models/payment.model.js";
import { getSecureData, insertData, updateData } from "../models/common.js";
import { getPayPalSubscription, verifyPayPalWebhookSignature, createPayPalSubscription, cancelPayPalSubscription, createPayPalOrder, capturePayPalOrder } from "../services/paypal_service.js";
import crypto from "crypto";
import { startOrActivateUsageCycle } from "../services/subscription_usage_service.js";
import {
  getActiveTopupPacks,
  getTopupPackByKey,
  grantTopupCredits,
  grantCustomTopupCredits,
  grantMonthlyCreditsForSubscription,
  runMonthlyCreditsGrantScheduler,
  applyCreditGrant,
} from "../services/credit_wallet_service.js";
import {
  sendAdminSubscriptionActivatedEmail,
  sendAdminTopupPurchasedEmail,
  sendUserTopupPurchasedEmail,
  sendUserSubscriptionFailedEmail,
  sendAdminSubscriptionFailedEmail,
} from "../utils/emailService.js";

dotenv.config();

const CASHFREE_API_VERSION = "2025-01-01";
const CASHFREE_ALLOWED_ORDER_PAYMENT_METHODS = "cc,dc,upi";
const CASHFREE_ALLOWED_SUBSCRIPTION_PAYMENT_METHODS = ["card", "upi"];
const ACTIVE_PAID_STATUSES = [
  "ACTIVE",
  "SCHEDULED",
];

const USER_NOT_PROCESSED_STATUS = "USER_NOT_PROCESSED";
const FRONTEND_BASE_URL = (
  process.env.FRONTEND_BASE_URL ||
  process.env.APP_BASE_URL ||
  "https://creativethoughts.ai/tool"
).replace(/\/+$/, "");

const normalizeOrigin = (value = "") => {
  try {
    const url = new URL(String(value).trim());
    if (!/^https?:$/i.test(url.protocol)) {
      return null;
    }
    return url.origin.toLowerCase();
  } catch (error) {
    return null;
  }
};

const REDIRECT_ALLOWED_ORIGINS = new Set(
  [
    FRONTEND_BASE_URL,
    process.env.FRONTEND_BASE_URL,
    process.env.APP_BASE_URL,
    ...String(process.env.CORS_ALLOWED_ORIGINS || "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean),
  ]
    .map((entry) => normalizeOrigin(entry))
    .filter(Boolean),
);

const API_BASE_URL = (
  process.env.API_BASE_URL?.trim() || "https://api.creativethoughts.ai"
).replace(/\/+$/, "");

const getCashfreeBaseUrl = () =>
  process.env.CASHFREE_ENVIRONMENT === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";

const getCashfreeHeaders = (extra = {}) => ({
  "x-api-version": CASHFREE_API_VERSION,
  "x-client-id": process.env.CASHFREE_APP_ID,
  "x-client-secret": process.env.CASHFREE_SECRET_KEY,
  "Content-Type": "application/json",
  ...extra,
});

const sanitizeSignature = (value = "") =>
  String(value)
    .replace(/^sha256=/i, "")
    .trim();

const normalizeRedirectPath = (value = "") => {
  const input = String(value || "").trim();

  if (!input) {
    return "/my-plan";
  }

  if (/^https?:\/\//i.test(input)) {
    try {
      const redirectUrl = new URL(input);
      const redirectOrigin = normalizeOrigin(redirectUrl.origin);
      if (
        redirectOrigin &&
        REDIRECT_ALLOWED_ORIGINS.has(redirectOrigin) &&
        /^https?:$/i.test(redirectUrl.protocol)
      ) {
        return redirectUrl.toString();
      }
    } catch (error) {
      return "/my-plan";
    }
    return "/my-plan";
  }

  if (!input.startsWith("/") || input.startsWith("//")) {
    return "/my-plan";
  }

  if (/^\/https?:/i.test(input) || /^\/\//.test(input)) {
    return "/my-plan";
  }

  return input;
};

const buildFrontendRedirectUrl = ({ redirectPath }) => {
  const safePath = normalizeRedirectPath(redirectPath);
  let targetUrl = "";
  if (/^https?:\/\//i.test(safePath)) {
    targetUrl = safePath;
  } else {
    targetUrl = `${FRONTEND_BASE_URL}${safePath}`;
  }

  // Ensure that if the target URL points to creativethoughts.ai, it always has the /tool prefix
  if (
    targetUrl.startsWith("https://creativethoughts.ai") &&
    !targetUrl.startsWith("https://creativethoughts.ai/tool")
  ) {
    targetUrl = targetUrl.replace(
      "https://creativethoughts.ai",
      "https://creativethoughts.ai/tool"
    );
  }

  return targetUrl;
};

const buildCashfreeRelayReturnUrl = ({ redirectPath }) => {
  const safeRedirect = String(redirectPath || "/my-plan");
  return `${API_BASE_URL}/api/payment/return?redirect=${encodeURIComponent(
    safeRedirect,
  )}`;
};

const safeCompare = (valueA, valueB) => {
  const a = Buffer.from(String(valueA));
  const b = Buffer.from(String(valueB));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const isWebhookVerificationEnabled = () =>
  String(process.env.CASHFREE_WEBHOOK_VERIFY || "1") !== "0";

const getWebhookSecretForRequest = (req) => {
  try {
    const path = String(req?.path || req?.originalUrl || "")
      .toLowerCase()
      .trim();

    if (path.includes("/subscription-webhook")) {
      return (
        process.env.CASHFREE_WEBHOOK_SECRET ||
        process.env.CASHFREE_SECRET_KEY ||
        ""
      );
    }

    if (path.includes("/topup-webhook")) {
      return (
        process.env.CASHFREE_TOPUP_WEBHOOK_SECRET ||
        process.env.CASHFREE_SECRET_KEY ||
        ""
      );
    }

    return (
      process.env.CASHFREE_WEBHOOK_SECRET ||
      process.env.CASHFREE_SECRET_KEY ||
      ""
    );
  } catch (error) {
    return (
      process.env.CASHFREE_WEBHOOK_SECRET ||
      process.env.CASHFREE_SECRET_KEY ||
      ""
    );
  }
};

const validateCashfreeWebhookSignature = (req) => {
  try {
    if (!isWebhookVerificationEnabled()) {
      return true;
    }

    const secret = getWebhookSecretForRequest(req);
    if (!secret) {
      return process.env.NODE_ENV !== "production";
    }

    const signatureHeader =
      req.headers["x-webhook-signature"] ||
      req.headers["x-cf-signature"] ||
      req.headers["x-signature"];
    const timestampHeader =
      req.headers["x-webhook-timestamp"] ||
      req.headers["x-cf-timestamp"] ||
      req.headers["x-timestamp"] ||
      "";

    if (!signatureHeader) {
      return false;
    }

    const rawBody =
      typeof req.rawBody === "string" && req.rawBody.length > 0
        ? req.rawBody
        : JSON.stringify(req.body || {});

    const receivedSignature = sanitizeSignature(signatureHeader);
    const payloadCandidates = [rawBody];
    if (timestampHeader) {
      payloadCandidates.push(`${timestampHeader}${rawBody}`);
      payloadCandidates.push(`${rawBody}${timestampHeader}`);
    }

    return payloadCandidates.some((payload) => {
      const expectedBase64 = crypto
        .createHmac("sha256", secret)
        .update(payload)
        .digest("base64");

      const expectedHex = crypto
        .createHmac("sha256", secret)
        .update(payload)
        .digest("hex");

      return (
        safeCompare(receivedSignature, expectedBase64) ||
        safeCompare(receivedSignature, expectedHex)
      );
    });
  } catch (error) {
    console.error(
      "Webhook signature validation error:",
      error.message || error,
    );
    return false;
  }
};

const cancelCashfreeSubscriptionAtProvider = async (subscriptionId) => {
  try {
    if (!subscriptionId) {
      return;
    }

    await fetch(
      `${getCashfreeBaseUrl()}/subscriptions/${subscriptionId}/manage`,
      {
        method: "POST",
        headers: getCashfreeHeaders(),
        body: JSON.stringify({
          subscription_id: subscriptionId,
          action: "CANCEL",
        }),
      },
    );
  } catch (error) {
    console.error(
      `Failed to cancel old subscription at provider (${subscriptionId}):`,
      error.message || error,
    );
  }
};

const parsePositiveInt = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const parsePositiveNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const normalizeMoney = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100) / 100;
};

const CUSTOM_TOPUP_RATE_INR = (() => {
  const parsed = Number(process.env.CUSTOM_TOPUP_RATE_INR || 5);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
})();

const CUSTOM_TOPUP_MIN_CREDITS = (() => {
  const parsed = Number.parseInt(
    process.env.CUSTOM_TOPUP_MIN_CREDITS || "50",
    10,
  );
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 50;
})();

const CUSTOM_TOPUP_MAX_CREDITS = (() => {
  const parsed = Number.parseInt(
    process.env.CUSTOM_TOPUP_MAX_CREDITS || "100000",
    10,
  );
  return Number.isInteger(parsed) && parsed >= CUSTOM_TOPUP_MIN_CREDITS
    ? parsed
    : 100000;
})();

const isTrueLike = (value) =>
  value === true || value === "true" || value === "1" || value === 1;

const generateUniqueId = (prefix) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const parsePlanAmount = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const isPaidOrderStatus = (value) => {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  return ["PAID", "SUCCESS"].includes(normalized);
};

const normalizeAmount2 = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return null;
  return Math.round(parsed * 100) / 100;
};

const isAmountMatch = (amountA, amountB) => {
  const a = normalizeAmount2(amountA);
  const b = normalizeAmount2(amountB);
  if (a === null || b === null) return false;
  return Math.abs(a - b) < 0.01;
};

const getPlanIntroAmount = (plan) => parsePlanAmount(plan?.intro_amount);

const isPlanIntroEnabled = (plan) =>
  Number(plan?.has_intro_offer || 0) === 1 && getPlanIntroAmount(plan) > 0;

const getPlanIntroConfig = (plan, userRow) => {
  const introAmount = getPlanIntroAmount(plan);
  const eligible =
    isPlanIntroEnabled(plan) && Number(userRow?.intro_offer_used || 0) === 0;

  return {
    eligible,
    amount: eligible ? introAmount : 0,
  };
};

const getFirstChargeDate = ({
  useIntroWindow = false,
  billingInterval = "MONTH",
}) => {
  const firstChargeAt = new Date();

  if (useIntroWindow) {
    firstChargeAt.setDate(firstChargeAt.getDate() + 30);
    return firstChargeAt;
  }

  const normalizedInterval = String(billingInterval || "MONTH").toUpperCase();
  if (normalizedInterval === "YEAR") {
    firstChargeAt.setFullYear(firstChargeAt.getFullYear() + 1);
  } else if (
    normalizedInterval === "QUARTER" ||
    normalizedInterval === "3_MONTHS" ||
    normalizedInterval === "QUARTERLY"
  ) {
    firstChargeAt.setMonth(firstChargeAt.getMonth() + 3);
  } else {
    firstChargeAt.setMonth(firstChargeAt.getMonth() + 1);
  }
  firstChargeAt.setHours(0, 10, 0, 0);
  return firstChargeAt;
};

const getUserById = async (userId) => {
  try {
    const users = await getSecureData("tbl_users", "WHERE id = ? LIMIT 1", [
      userId,
    ]);
    return users[0] || null;
  } catch (error) {
    throw new Error(`Failed to fetch user: ${error.message || error}`);
  }
};

const getActivePlanByKey = async (planKey) => {
  try {
    const plans = await getSecureData(
      "subscription_plans",
      "WHERE plan_key = ? AND is_active = 1 LIMIT 1",
      [planKey],
    );
    return plans[0] || null;
  } catch (error) {
    throw new Error(`Failed to fetch active plan: ${error.message || error}`);
  }
};

const getCustomerDetails = (payloadUser, dbUser, userId) => ({
  customer_id: String(userId),
  customer_name: payloadUser?.name || dbUser?.name || "Customer",
  customer_email: payloadUser?.email || dbUser?.email || "",
  customer_phone:
    payloadUser?.phoneNumber || dbUser?.phoneNumber || "9999999999",
});

const hasActivePaidSubscription = async (userId) => {
  try {
    const placeholders = ACTIVE_PAID_STATUSES.map(() => "?").join(", ");
    const rows = await db.query(
      `SELECT
        us.*,
        sp.plan_type,
        COALESCE(cp.topup_allowed, 0) AS topup_allowed
      FROM user_subscriptions us
      JOIN subscription_plans sp
        ON us.plan_key = sp.plan_key
      LEFT JOIN credit_plans cp
        ON cp.subscription_plan_id = sp.id
       AND cp.plan_source_type = 'SUBSCRIPTION'
       AND cp.is_active = 1
      WHERE us.user_id = ?
        AND sp.plan_type <> 'FREE'
        AND us.status IN (${placeholders})
      ORDER BY
        CASE
          WHEN us.status = 'ACTIVE' THEN 0
          WHEN us.status = 'BANK_APPROVAL_PENDING' THEN 1
          WHEN us.status = 'AUTH_PENDING' THEN 2
          WHEN us.status = 'SCHEDULED' THEN 3
          WHEN us.status = 'PENDING' THEN 4
          WHEN us.status = 'FAILED' THEN 5
          WHEN us.status = 'USER_NOT_PROCESSED' THEN 6
          ELSE 7
        END,
        us.created_at DESC
      LIMIT 1`,
      [userId, ...ACTIVE_PAID_STATUSES],
    );

    return rows[0] || null;
  } catch (error) {
    throw new Error(
      `Failed to validate active paid subscription: ${error.message || error}`,
    );
  }
};

const TOPUP_ALLOWED_STATUSES = new Set(["ACTIVE", "BANK_APPROVAL_PENDING"]);

const parseOrderTags = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (error) {
      return {};
    }
  }
  return {};
};

const getTopupEligibilityForUser = async (userId) => {
  // 1. Check if user has an actively recurring subscription
  let subscription = await hasActivePaidSubscription(userId);

  // 2. If not actively recurring, check if user has a paid plan whose billing cycle is still active (Date-based entitlement)
  if (!subscription) {
    const latestPaid = await getLatestPaidSubscriptionForUser(userId);
    if (latestPaid) {
      const normalizedStatus = String(latestPaid.status || "").trim().toUpperCase();
      const nonPaidStatuses = new Set([
        "FAILED",
        "USER_NOT_PROCESSED",
        "USER_DROPPED",
        "AUTH_PENDING",
        "PENDING",
        "INITIALIZED",
        "BANK_APPROVAL_PENDING",
      ]);

      // If money was paid and the expiry date is in the future, user is 100% entitled to plan benefits
      // This handles CANCELLED, CUSTOMER_CANCELLED, USER_CANCELLED, or any cancellation string without brittle matching
      if (!nonPaidStatuses.has(normalizedStatus) && latestPaid.next_charge_date) {
        const nextChargeTime = new Date(latestPaid.next_charge_date).getTime();
        if (!isNaN(nextChargeTime) && nextChargeTime > Date.now()) {
          subscription = latestPaid;
        }
      }
    }
  }

  if (!subscription) {
    return {
      allowed: false,
      reason:
        "You don’t have an active paid plan right now. Please subscribe to a plan first, then you can buy top-up credits.",
      subscription: null,
    };
  }

  // 3. Plan must allow topups
  if (Number(subscription.topup_allowed || 0) !== 1) {
    return {
      allowed: false,
      reason:
        "Top-up is not available on your current plan. Please upgrade to a plan that supports top-up credits.",
      subscription,
    };
  }

  return { allowed: true, reason: "", subscription };
};

const fetchCashfreeOrder = async (orderId) => {
  const response = await fetch(`${getCashfreeBaseUrl()}/orders/${orderId}`, {
    method: "GET",
    headers: getCashfreeHeaders(),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch Cashfree order");
  }

  return data;
};

const fetchSuccessfulOrderPayment = async (orderId) => {
  const response = await fetch(
    `${getCashfreeBaseUrl()}/orders/${orderId}/payments`,
    {
      method: "GET",
      headers: getCashfreeHeaders(),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.message || "Failed to fetch order payments");
  }

  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }

  return data.find((item) => item.payment_status === "SUCCESS") || null;
};

const parseResponseSafely = async (response) => {
  try {
    return await response.json();
  } catch (error) {
    try {
      const text = await response.text();
      return { message: text || "Unknown response" };
    } catch (readError) {
      return { message: "Unknown response" };
    }
  }
};

const getLatestPaidSubscriptionForUser = async (userId) => {
  const rows = await db.query(
    `SELECT
      us.*,
      sp.plan_name,
      sp.plan_type,
      COALESCE(cp.topup_allowed, 0) AS topup_allowed
    FROM user_subscriptions us
    JOIN subscription_plans sp ON sp.plan_key = us.plan_key
    LEFT JOIN credit_plans cp
      ON cp.subscription_plan_id = sp.id
     AND cp.plan_source_type = 'SUBSCRIPTION'
     AND cp.is_active = 1
    WHERE us.user_id = ?
      AND sp.plan_type <> 'FREE'
      ORDER BY
        CASE
          WHEN us.status = 'ACTIVE' THEN 0
          WHEN us.status = 'BANK_APPROVAL_PENDING' THEN 1
          WHEN us.status = 'AUTH_PENDING' THEN 2
          WHEN us.status = 'SCHEDULED' THEN 3
          WHEN us.status = 'PENDING' THEN 4
          WHEN us.status IN ('CANCELLED', 'CUSTOMER_CANCELLED', 'USER_CANCELLED', 'MERCHANT_CANCELLED') OR us.status LIKE '%CANCEL%' THEN 5
          WHEN us.status = 'FAILED' THEN 6
          WHEN us.status = 'USER_NOT_PROCESSED' THEN 7
          ELSE 8
        END,
        us.created_at DESC
      LIMIT 1`,
    [userId],
  );

  return rows[0] || null;
};

const isSuccessfulPaymentStatus = (value) => {
  const normalized = String(value || "")
    .trim()
    .toUpperCase();
  return ["SUCCESS", "PAID", "COMPLETED"].includes(normalized);
};

const extractTopupWebhookContext = (body = {}) => {
  const eventType = String(
    body?.type || body?.event || body?.event_type || "",
  ).toUpperCase();

  const orderId =
    body?.data?.order?.order_id ||
    body?.data?.order_id ||
    body?.order?.order_id ||
    body?.order_id ||
    null;

  const paymentStatus =
    body?.data?.payment?.payment_status ||
    body?.data?.payment_status ||
    body?.payment?.payment_status ||
    body?.payment_status ||
    null;

  const paymentAmount =
    body?.data?.payment?.payment_amount ||
    body?.data?.payment_amount ||
    body?.payment?.payment_amount ||
    body?.payment_amount ||
    null;

  const paymentCurrency =
    body?.data?.payment?.payment_currency ||
    body?.data?.payment_currency ||
    body?.payment?.payment_currency ||
    body?.payment_currency ||
    null;

  const cfPaymentId =
    body?.data?.payment?.cf_payment_id ||
    body?.data?.cf_payment_id ||
    body?.payment?.cf_payment_id ||
    body?.cf_payment_id ||
    null;

  return {
    eventType,
    orderId,
    paymentStatus,
    paymentAmount,
    paymentCurrency,
    cfPaymentId,
  };
};

const isTopupSuccessEventType = (eventType = "") => {
  const normalized = String(eventType || "")
    .trim()
    .toUpperCase();

  if (!normalized) return true;

  return (
    normalized.includes("PAYMENT_SUCCESS") ||
    normalized === "SUCCESS_PAYMENT" ||
    normalized === "PAYMENT_SUCCESS"
  );
};

const deactivateFreePlanSubscription = async (userId) => {
  try {
    await updateData(
      "user_subscriptions",
      { status: "INACTIVE" },
      `WHERE user_id = ${userId} AND plan_key = 'free_plan' AND status = 'ACTIVE'`,
    );
  } catch (error) {
    throw new Error(
      `Failed to deactivate free subscription: ${error.message || error}`,
    );
  }
};

const upsertRecurringSubscriptionRow = async ({
  userId,
  subscriptionId,
  planKey,
  planType,
  status,
  isIntro,
  startDate,
  nextChargeDate,
}) => {
  try {
    const existing = await getSecureData(
      "user_subscriptions",
      "WHERE subscription_id = ? LIMIT 1",
      [subscriptionId],
    );

    const payload = {
      user_id: userId,
      subscription_id: subscriptionId,
      plan_key: planKey,
      plan_type: planType,
      status,
      is_intro: isIntro,
      start_date: startDate,
      next_charge_date: nextChargeDate,
    };

    if (existing.length > 0) {
      await updateData(
        "user_subscriptions",
        {
          status,
          plan_key: planKey,
          plan_type: planType,
          is_intro: isIntro,
          start_date: startDate,
          next_charge_date: nextChargeDate,
        },
        `WHERE subscription_id = '${subscriptionId}'`,
      );
      return;
    }

    await insertData("user_subscriptions", payload);
  } catch (error) {
    throw new Error(
      `Failed to upsert recurring subscription row: ${error.message || error}`,
    );
  }
};

const createCashfreeSubscriptionSession = async ({
  subscriptionId,
  plan,
  planKey,
  userId,
  customerDetails,
  firstChargeAt,
  publicTemplateId,
  inquiryId,
  introOffer,
  upgradeFromSubscriptionId = null,
  upgradeFromPlanKey = null,
  redirectPath = "/my-plan",
}) => {
  try {
    const returnUrl = buildCashfreeRelayReturnUrl({ redirectPath });
    const isIntroOffer = Boolean(introOffer?.enabled);
    const payload = {
      subscription_id: subscriptionId,
      plan_details: {
        plan_id: plan.cashfree_plan_id,
      },
      payment_methods: CASHFREE_ALLOWED_SUBSCRIPTION_PAYMENT_METHODS,
      subscription_tags: {
        plan_key: planKey,
        publicTemplateId: publicTemplateId || null,
        inquiry_id: inquiryId || null,
        intro_offer: isIntroOffer ? "1" : "0",
      },
      customer_details: {
        customer_id: String(userId),
        customer_name: customerDetails.customer_name,
        customer_email: customerDetails.customer_email,
        customer_phone: customerDetails.customer_phone,
      },
      subscription_first_charge_time: firstChargeAt.toISOString(),
      subscription_meta: {
        return_url: returnUrl,
        notify_url: `${API_BASE_URL}/api/payment/subscription-webhook`,
      },
    };

    const planAmount = parsePlanAmount(plan.display_amount || plan.amount);
    const authAmount = isIntroOffer
      ? parsePlanAmount(introOffer?.amount)
      : planAmount;

    if (authAmount > 0) {
      payload.authorization_details = {
        authorization_amount: authAmount,
        authorization_amount_refund: false,
      };
      if (isIntroOffer) {
        payload.subscription_tags.intro_amount = String(authAmount);
      }
    }

    if (upgradeFromSubscriptionId) {
      payload.subscription_tags.upgrade_from_subscription_id =
        upgradeFromSubscriptionId;
      payload.subscription_tags.upgrade_from_plan_key =
        upgradeFromPlanKey || "";
    }

    const response = await fetch(`${getCashfreeBaseUrl()}/subscriptions`, {
      method: "POST",
      headers: getCashfreeHeaders({ "x-idempotency-key": subscriptionId }),
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Subscription creation failed");
    }

    return {
      ...data,
      subscription_id: subscriptionId,
      redirect_url_used: returnUrl,
    };
  } catch (error) {
    throw new Error(
      `Failed to create Cashfree subscription session: ${error.message || error}`,
    );
  }
};

export const createCashFreeOrder = async (req, res) => {
  try {
    const {
      planKey,
      amount,
      currency = "INR",
      user,
      clientEnquryId,
      currentRoutes,
    } = req.body;
    const userId = req.user.id;

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (planKey) {
      const plan = await getActivePlanByKey(planKey);
      if (!plan) {
        return res
          .status(400)
          .json({ success: false, message: "Invalid or inactive plan" });
      }

      const introConfig = getPlanIntroConfig(plan, userRow);

      const enquiryId = parsePositiveInt(clientEnquryId);
      if (enquiryId && currentRoutes) {
        await updateData(
          "tbl_clientlnqueries",
          { currentRoutes },
          `WHERE id = ${enquiryId}`,
        );
      }

      return res.status(200).json({
        success: true,
        flow: introConfig.eligible
          ? "SUBSCRIPTION_WITH_INTRO_AUTH"
          : "DIRECT_SUBSCRIPTION",
        introEligible: introConfig.eligible,
        introAmount: introConfig.amount,
        message: introConfig.eligible
          ? "Use /payment/create-subscription for single checkout. It will collect intro amount and start recurring billing."
          : "Use /payment/create-subscription to start recurring billing.",
        planKey,
        amount: Number(plan.amount),
        currency: plan.currency || "INR",
      });
    }

    const orderAmount = Number(amount);
    if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid amount" });
    }

    const customer = getCustomerDetails(user, userRow, userId);
    const orderId = generateUniqueId("order");

    const payload = {
      order_amount: orderAmount,
      order_currency: currency,
      order_id: orderId,
      customer_details: customer,
      order_meta: {
        return_url: `${FRONTEND_BASE_URL}/payment-success?order_id=${orderId}&enquiryId=${clientEnquryId}`,
        payment_cancel_url: `${FRONTEND_BASE_URL}/payment-plan?order_id=${orderId}&status=failed`,
        notify_url: `${API_BASE_URL}/api/payment/webhook`,
        payment_methods: CASHFREE_ALLOWED_ORDER_PAYMENT_METHODS,
      },
    };

    const response = await fetch(`${getCashfreeBaseUrl()}/orders`, {
      method: "POST",
      headers: getCashfreeHeaders(),
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: data.message || "Cashfree order creation failed",
        details: data,
      });
    }

    const enquiryId = parsePositiveInt(clientEnquryId);
    if (enquiryId && currentRoutes) {
      await updateData(
        "tbl_clientlnqueries",
        { currentRoutes },
        `WHERE id = ${enquiryId}`,
      );
    }

    return res.status(200).json({
      success: true,
      flow: "ONE_TIME",
      data,
    });
  } catch (error) {
    console.error("Error creating Cashfree order:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create order" });
  }
};

export const getTopupPacks = async (req, res) => {
  try {
    const userId = req.user.id;
    const { currency } = req.query;

    let targetCurrency = currency ? String(currency).trim().toUpperCase() : null;
    if (!targetCurrency) {
      const countryCode = String(req.headers["cf-ipcountry"] || req.headers["x-country-code"] || "").trim().toUpperCase();
      const acceptLanguage = String(req.headers["accept-language"] || "").toUpperCase();
      if (countryCode === "IN" || acceptLanguage.includes("IN") || acceptLanguage.includes("HI")) {
        targetCurrency = "INR";
      } else if (countryCode !== "" || acceptLanguage !== "") {
        targetCurrency = "USD";
      } else {
        targetCurrency = "INR"; // Default fallback
      }
    }

    const eligibility = await getTopupEligibilityForUser(userId);
    const packs = await getActiveTopupPacks(targetCurrency);

    return res.status(200).json({
      success: true,
      topupAllowed: eligibility.allowed,
      reason: eligibility.allowed ? "" : eligibility.reason,
      data: packs,
    });
  } catch (error) {
    console.error("Top-up packs fetch error:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch top-up packs" });
  }
};

export const createTopupOrder = async (req, res) => {
  try {
    const {
      packKey,
      customAmountInr,
      customAmount,
      customCredits,
      user,
      redirectPath,
    } = req.body;
    const userId = req.user.id;
    const normalizedPackKey = String(packKey || "").trim();
    const normalizedCustomAmount =
      parsePositiveNumber(customAmountInr) ||
      parsePositiveNumber(customAmount) ||
      null;
    const normalizedCustomCredits = parsePositiveInt(customCredits);
    const usingPackKey = normalizedPackKey.length > 0;
    const usingCustomAmount = Number.isFinite(normalizedCustomAmount);
    const usingCustomCredits = Number.isInteger(normalizedCustomCredits);
    const usingCustomMode = usingCustomAmount || usingCustomCredits;

    if (
      (!usingPackKey && !usingCustomMode) ||
      (usingPackKey && usingCustomMode)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Provide either packKey or customAmountInr (legacy customCredits supported)",
      });
    }

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const eligibility = await getTopupEligibilityForUser(userId);
    if (!eligibility.allowed) {
      return res.status(403).json({
        success: false,
        message: eligibility.reason,
      });
    }

    let selectedTopup = null;
    let purpose = "TOPUP";

    if (usingPackKey) {
      const pack = await getTopupPackByKey(normalizedPackKey);
      if (!pack || Number(pack.is_active || 0) !== 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid or inactive top-up pack",
        });
      }
      selectedTopup = {
        ...pack,
        mode: "PACK",
        rate_per_credit: normalizeMoney(
          Number(pack.price_inr) / Math.max(Number(pack.credits || 0), 1),
        ),
      };
    } else {
      const customAmountValue = usingCustomAmount
        ? normalizeMoney(normalizedCustomAmount)
        : normalizeMoney(normalizedCustomCredits * CUSTOM_TOPUP_RATE_INR);

      if (!customAmountValue || customAmountValue <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid custom top-up amount",
        });
      }

      const calculatedCredits = customAmountValue / CUSTOM_TOPUP_RATE_INR;
      const derivedCredits = Math.floor(calculatedCredits + 0.000001);

      if (derivedCredits <= 0) {
        return res.status(400).json({
          success: false,
          message: `Amount is too low. Minimum 1 credit required at ₹${CUSTOM_TOPUP_RATE_INR}/credit`,
        });
      }

      if (
        derivedCredits < CUSTOM_TOPUP_MIN_CREDITS ||
        derivedCredits > CUSTOM_TOPUP_MAX_CREDITS
      ) {
        return res.status(400).json({
          success: false,
          message: `Derived credits must be between ${CUSTOM_TOPUP_MIN_CREDITS} and ${CUSTOM_TOPUP_MAX_CREDITS}`,
        });
      }

      purpose = "CUSTOM_TOPUP";
      selectedTopup = {
        id: null,
        pack_key: null,
        pack_name: `Custom Top-Up (${derivedCredits} Credits)`,
        price_inr: customAmountValue,
        credits: derivedCredits,
        is_active: 1,
        mode: "CUSTOM",
        rate_per_credit: normalizeMoney(CUSTOM_TOPUP_RATE_INR),
      };
    }

    const orderId = generateUniqueId("topup_order");
    const customer = getCustomerDetails(user, userRow, userId);
    const successRedirectUrl = buildCashfreeRelayReturnUrl({ redirectPath });
    const failedRedirectUrl = buildCashfreeRelayReturnUrl({ redirectPath });

    const payload = {
      order_id: orderId,
      order_amount: Number(selectedTopup.price_inr),
      order_currency: "INR",
      customer_details: customer,
      order_meta: {
        return_url: successRedirectUrl,
        payment_cancel_url: failedRedirectUrl,
        notify_url: `${API_BASE_URL}/api/payment/topup-webhook`,
        payment_methods: CASHFREE_ALLOWED_ORDER_PAYMENT_METHODS,
      },
      order_tags: {
        purpose,
        pack_key: selectedTopup?.pack_key ? String(selectedTopup.pack_key) : "",
        credits: String(selectedTopup.credits),
        custom_topup: selectedTopup.mode === "CUSTOM" ? "1" : "0",
        rate_per_credit: String(selectedTopup.rate_per_credit || ""),
        expected_amount_inr: String(selectedTopup.price_inr),
        input_amount_inr:
          selectedTopup.mode === "CUSTOM"
            ? String(selectedTopup.price_inr)
            : "",
        user_id: String(userId),
        subscription_id: String(eligibility.subscription.subscription_id || ""),
      },
    };

    const response = await fetch(`${getCashfreeBaseUrl()}/orders`, {
      method: "POST",
      headers: getCashfreeHeaders({
        "x-idempotency-key": orderId,
      }),
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: data.message || "Cashfree top-up order creation failed",
        details: data,
      });
    }

    return res.status(200).json({
      success: true,
      flow: "TOPUP",
      order_id: orderId,
      redirect_url_used: successRedirectUrl,
      pack: selectedTopup,
      data,
    });
  } catch (error) {
    console.error("Top-up order create error:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create top-up order" });
  }
};

export const cashfreeTopupWebhook = async (req, res) => {
  try {
    if (!validateCashfreeWebhookSignature(req)) {
      return res.status(401).send("INVALID_SIGNATURE");
    }

    const body = req.body || {};
    // console.log("Cashfree topup webhook:", JSON.stringify(body, null, 2));

    const context = extractTopupWebhookContext(body);
    if (!context.orderId) {
      return res.status(200).send("NO_ORDER_ID");
    }

    if (!isTopupSuccessEventType(context.eventType)) {
      return res.status(200).send("IGNORED_NON_SUCCESS_EVENT");
    }

    const orderData = await fetchCashfreeOrder(context.orderId);
    if (!isPaidOrderStatus(orderData?.order_status)) {
      return res.status(200).send("ORDER_NOT_PAID");
    }
    const orderTags = parseOrderTags(orderData?.order_tags);

    const topupPurpose = String(orderTags?.purpose || "").toUpperCase();
    if (!["TOPUP", "CUSTOM_TOPUP"].includes(topupPurpose)) {
      return res.status(200).send("IGNORED_NON_TOPUP");
    }

    const userId = parsePositiveInt(orderTags?.user_id);
    const packKey = String(orderTags?.pack_key || "");
    const customCredits = parsePositiveInt(orderTags?.credits);
    const taggedRatePerCredit = parsePositiveNumber(orderTags?.rate_per_credit);
    const taggedExpectedAmount = parsePositiveNumber(
      orderTags?.expected_amount_inr,
    );

    if (!userId) {
      return res.status(200).send("INVALID_TOPUP_TAGS");
    }

    let selectedTopup = null;
    if (topupPurpose === "TOPUP") {
      if (!packKey) {
        return res.status(200).send("INVALID_TOPUP_TAGS");
      }
      const pack = await getTopupPackByKey(packKey);
      if (!pack || Number(pack.is_active || 0) !== 1) {
        return res.status(200).send("INVALID_TOPUP_PACK");
      }
      selectedTopup = {
        mode: "PACK",
        packKey,
        credits: Number(pack.credits || 0),
        expectedAmount: Number(pack.price_inr || 0),
        ratePerCredit: normalizeMoney(
          Number(pack.price_inr) / Math.max(Number(pack.credits || 0), 1),
        ),
      };
    } else {
      if (
        !customCredits ||
        customCredits < CUSTOM_TOPUP_MIN_CREDITS ||
        customCredits > CUSTOM_TOPUP_MAX_CREDITS
      ) {
        return res.status(200).send("INVALID_CUSTOM_TOPUP_CREDITS");
      }
      const rate = taggedRatePerCredit || CUSTOM_TOPUP_RATE_INR;
      const computedExpectedAmount = normalizeMoney(customCredits * rate);
      selectedTopup = {
        mode: "CUSTOM",
        packKey: null,
        credits: customCredits,
        expectedAmount: taggedExpectedAmount || computedExpectedAmount,
        ratePerCredit: rate,
      };
    }

    let successfulPayment = null;
    if (isSuccessfulPaymentStatus(context.paymentStatus)) {
      successfulPayment = {
        payment_amount:
          context.paymentAmount || orderData?.order_amount || null,
        payment_currency:
          context.paymentCurrency || orderData?.order_currency || "INR",
        cf_payment_id: context.cfPaymentId || null,
      };
    } else {
      successfulPayment = await fetchSuccessfulOrderPayment(context.orderId);
    }

    if (!successfulPayment) {
      return res.status(200).send("PAYMENT_NOT_SUCCESS");
    }

    const paidAmount = Number(
      successfulPayment.payment_amount || orderData?.order_amount || 0,
    );
    if (!isAmountMatch(paidAmount, Number(selectedTopup.expectedAmount || 0))) {
      return res.status(200).send("AMOUNT_MISMATCH");
    }

    const grantInput = {
      userId,
      orderId: context.orderId,
      amountInr: Number(
        successfulPayment.payment_amount || orderData?.order_amount,
      ),
      currency: String(
        successfulPayment.payment_currency ||
        orderData?.order_currency ||
        "INR",
      ),
      cfPaymentId: successfulPayment.cf_payment_id || null,
    };
    const grantResult =
      selectedTopup.mode === "CUSTOM"
        ? await grantCustomTopupCredits({
          ...grantInput,
          credits: selectedTopup.credits,
          ratePerCredit: selectedTopup.ratePerCredit,
        })
        : await grantTopupCredits({
          ...grantInput,
          packKey: selectedTopup.packKey,
        });

    if (grantResult.granted) {
      try {
        const user = await getUserById(userId);
        await sendAdminTopupPurchasedEmail({
          user_id: userId,
          user_name: user?.name || user?.full_name || null,
          user_email: user?.email || null,
          order_id: context.orderId,
          topup_mode: selectedTopup.mode,
          pack_key: selectedTopup.packKey || null,
          credits_added:
            grantResult?.creditsGranted ||
            grantResult?.credits ||
            selectedTopup.credits ||
            null,
          amount: Number(
            successfulPayment.payment_amount || orderData?.order_amount || 0,
          ).toFixed(2),
          currency: String(
            successfulPayment.payment_currency ||
            orderData?.order_currency ||
            "INR",
          ),
          cf_payment_id: successfulPayment.cf_payment_id || null,
          source: "TOPUP_WEBHOOK",
          purchased_at: body?.event_time || new Date(),
        });
        await sendUserTopupPurchasedEmail({
          user_name: user?.name || user?.full_name || null,
          user_email: user?.email || null,
          order_id: context.orderId,
          topup_mode: selectedTopup.mode,
          credits_added:
            grantResult?.creditsGranted ||
            grantResult?.credits ||
            selectedTopup.credits ||
            null,
          amount: Number(
            successfulPayment.payment_amount || orderData?.order_amount || 0,
          ).toFixed(2),
          currency: String(
            successfulPayment.payment_currency ||
            orderData?.order_currency ||
            "INR",
          ),
          balance_credits: grantResult?.balanceCredits ?? null,
        });
      } catch (emailError) {
        console.error(
          "Topup purchase email failed:",
          emailError.message || emailError,
        );
      }
    }

    return res
      .status(200)
      .send(grantResult.granted ? "TOPUP_GRANTED" : "TOPUP_ALREADY_PROCESSED");
  } catch (error) {
    console.error("Topup webhook error:", error.message || error);
    return res.status(200).send("ERROR_HANDLED");
  }
};

export const verifyTopupOrder = async (req, res) => {
  try {
    const { orderId } = req.body;
    const userId = req.user.id;

    if (!orderId) {
      return res
        .status(400)
        .json({ success: false, message: "orderId is required" });
    }

    const eligibility = await getTopupEligibilityForUser(userId);
    if (!eligibility.allowed) {
      return res.status(403).json({
        success: false,
        message: eligibility.reason,
      });
    }

    const orderData = await fetchCashfreeOrder(orderId);
    if (!isPaidOrderStatus(orderData?.order_status)) {
      return res.status(400).json({
        success: false,
        message: `Top-up order is not paid yet (status: ${orderData?.order_status || "UNKNOWN"})`,
      });
    }
    const orderTags = parseOrderTags(orderData?.order_tags);

    if (String(orderTags?.purpose || "").toUpperCase() !== "TOPUP") {
      return res.status(400).json({
        success: false,
        message: "This order is not a top-up order",
      });
    }

    const taggedUserId = parsePositiveInt(orderTags?.user_id);
    if (!taggedUserId || taggedUserId !== Number(userId)) {
      return res.status(403).json({
        success: false,
        message: "Top-up order does not belong to this user",
      });
    }

    const paymentData = await fetchSuccessfulOrderPayment(orderId);
    if (!paymentData) {
      return res.status(400).json({
        success: false,
        message: "Top-up payment not successful yet",
      });
    }

    const topupPurpose = String(orderTags?.purpose || "").toUpperCase();
    const packKey = String(orderTags?.pack_key || "");
    const customCredits = parsePositiveInt(orderTags?.credits);
    const taggedRatePerCredit = parsePositiveNumber(orderTags?.rate_per_credit);
    const taggedExpectedAmount = parsePositiveNumber(
      orderTags?.expected_amount_inr,
    );

    let selectedTopup = null;
    if (topupPurpose === "CUSTOM_TOPUP") {
      if (
        !customCredits ||
        customCredits < CUSTOM_TOPUP_MIN_CREDITS ||
        customCredits > CUSTOM_TOPUP_MAX_CREDITS
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid custom top-up credits in order",
        });
      }
      const rate = taggedRatePerCredit || CUSTOM_TOPUP_RATE_INR;
      selectedTopup = {
        mode: "CUSTOM",
        credits: customCredits,
        ratePerCredit: rate,
        expectedAmount:
          taggedExpectedAmount || normalizeMoney(customCredits * rate),
      };
    } else {
      if (!packKey) {
        return res.status(400).json({
          success: false,
          message: "Top-up order missing pack details",
        });
      }
      const pack = await getTopupPackByKey(packKey);
      if (!pack || Number(pack.is_active || 0) !== 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid or inactive top-up pack",
        });
      }
      selectedTopup = {
        mode: "PACK",
        packKey,
        credits: Number(pack.credits || 0),
        expectedAmount: Number(pack.price_inr || 0),
      };
    }

    const paidAmount = Number(
      paymentData.payment_amount || orderData.order_amount || 0,
    );
    if (!isAmountMatch(paidAmount, Number(selectedTopup.expectedAmount || 0))) {
      return res.status(400).json({
        success: false,
        message: "Top-up amount mismatch",
      });
    }

    const grantInput = {
      userId,
      orderId,
      amountInr: Number(paymentData.payment_amount || orderData.order_amount),
      currency: String(
        paymentData.payment_currency || orderData.order_currency || "INR",
      ),
      cfPaymentId: paymentData.cf_payment_id || null,
    };
    const grantResult =
      selectedTopup.mode === "CUSTOM"
        ? await grantCustomTopupCredits({
          ...grantInput,
          credits: selectedTopup.credits,
          ratePerCredit: selectedTopup.ratePerCredit,
        })
        : await grantTopupCredits({
          ...grantInput,
          packKey: selectedTopup.packKey,
        });

    if (grantResult.granted) {
      try {
        const user = await getUserById(userId);
        await sendAdminTopupPurchasedEmail({
          user_id: userId,
          user_name: user?.name || user?.full_name || null,
          user_email: user?.email || null,
          order_id: orderId,
          topup_mode: selectedTopup.mode,
          pack_key: selectedTopup.packKey || null,
          credits_added:
            grantResult?.creditsGranted ||
            grantResult?.credits ||
            selectedTopup.credits ||
            null,
          amount: Number(
            paymentData.payment_amount || orderData.order_amount || 0,
          ).toFixed(2),
          currency: String(
            paymentData.payment_currency || orderData.order_currency || "INR",
          ),
          cf_payment_id: paymentData.cf_payment_id || null,
          source: "TOPUP_VERIFY_API",
          purchased_at: new Date(),
        });
        await sendUserTopupPurchasedEmail({
          user_name: user?.name || user?.full_name || null,
          user_email: user?.email || null,
          order_id: orderId,
          topup_mode: selectedTopup.mode,
          credits_added:
            grantResult?.creditsGranted ||
            grantResult?.credits ||
            selectedTopup.credits ||
            null,
          amount: Number(
            paymentData.payment_amount || orderData.order_amount || 0,
          ).toFixed(2),
          currency: String(
            paymentData.payment_currency || orderData.order_currency || "INR",
          ),
          balance_credits: grantResult?.balanceCredits ?? null,
        });
      } catch (emailError) {
        console.error(
          "Topup purchase email failed:",
          emailError.message || emailError,
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: grantResult.granted
        ? "Top-up credits added successfully"
        : "Top-up already processed",
      data: grantResult,
    });
  } catch (error) {
    console.error("Top-up verify error:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to verify top-up order" });
  }
};

export const getOrderStatusCash = async (req, res) => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      return res
        .status(400)
        .json({ success: false, message: "orderId is required" });
    }

    const response = await fetch(`${getCashfreeBaseUrl()}/orders/${orderId}`, {
      method: "GET",
      headers: getCashfreeHeaders(),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: data.message || "Failed to fetch order status",
        details: data,
      });
    }

    return res.json({
      success: true,
      orderStatus: data.order_status,
      orderData: data,
    });
  } catch (error) {
    console.error("Order status error:", error.message || error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch order status",
    });
  }
};

export const verifyCashFreePayment = async (req, res) => {
  const {
    orderId,
    clientEnquiryId,
    planKey,
    user,
    publicTemplateId,
    inquiryId,
  } = req.body;
  const userId = req.user.id;

  if (!orderId) {
    return res.status(400).json({
      success: false,
      message: "orderId is required",
    });
  }

  try {
    const response = await fetch(
      `${getCashfreeBaseUrl()}/orders/${orderId}/payments`,
      {
        method: "GET",
        headers: getCashfreeHeaders(),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: "Cashfree verification failed",
        details: data,
      });
    }

    const paymentData = Array.isArray(data)
      ? data.find((item) => item.payment_status === "SUCCESS") || data[0]
      : null;

    if (!paymentData || paymentData.payment_status !== "SUCCESS") {
      return res.status(400).json({
        success: false,
        message: "Payment not successful",
        data: paymentData,
      });
    }

    const existingPayment = await getSecureData(
      "client_payment_details",
      "WHERE order_id = ?",
      [orderId],
    );

    if (existingPayment.length === 0) {
      const enquiryId = parsePositiveInt(clientEnquiryId || inquiryId);

      await insertData("client_payment_details", {
        order_id: orderId,
        amount: paymentData.payment_amount,
        userId,
        payment_status: 1,
        payment_method: paymentData.payment_group,
        cashfree_payment_id: paymentData.cf_payment_id,
        currency_unit: paymentData.payment_currency,
        client_enquiry_id: enquiryId,
        fetch_mvp_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });

      if (enquiryId) {
        await updateData(
          "tbl_clientlnqueries",
          { payment_status: 1, projectStatus: 1, order_id: orderId },
          `WHERE id = ${enquiryId}`,
        );
      }
    }

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (!planKey) {
      return res.json({
        success: true,
        message:
          existingPayment.length > 0
            ? "Payment already verified and saved previously"
            : "Payment verified and saved successfully",
      });
    }

    const plan = await getActivePlanByKey(planKey);
    if (!plan) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid or inactive plan" });
    }

    const isIntroPlan = isPlanIntroEnabled(plan);
    const introAmount = getPlanIntroAmount(plan);

    if (!isIntroPlan) {
      return res.json({
        success: true,
        message:
          existingPayment.length > 0
            ? "Payment already verified and saved previously"
            : "Payment verified and saved successfully",
      });
    }

    if (Number(userRow.intro_offer_used || 0) === 1) {
      if (existingPayment.length > 0) {
        return res.status(200).json({
          success: true,
          message: "Intro payment already processed for this user.",
        });
      }

      return res.status(400).json({
        success: false,
        message: "Intro offer already used. Start direct subscription instead.",
      });
    }

    if (Number(paymentData.payment_amount) !== introAmount) {
      return res.status(400).json({
        success: false,
        message: `Invalid intro payment amount. Expected ${introAmount}.`,
      });
    }

    const blockingSubscription = await hasActivePaidSubscription(userId);
    if (blockingSubscription) {
      return res.status(400).json({
        success: false,
        message: "User already has an active paid subscription",
      });
    }

    const now = new Date();
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await deactivateFreePlanSubscription(userId);

    const introSubscriptionId = `intro_${Date.now()}_${userId}`;
    await insertData("user_subscriptions", {
      user_id: userId,
      subscription_id: introSubscriptionId,
      plan_key: planKey,
      plan_type: plan.plan_type || "PRO",
      status: "ACTIVE",
      is_intro: 1,
      start_date: now,
      next_charge_date: thirtyDaysLater,
    });

    await updateData(
      "tbl_users",
      { intro_offer_used: 1 },
      `WHERE id = ${userId}`,
    );

    await startOrActivateUsageCycle({
      userId,
      subscriptionId: introSubscriptionId,
      billingInterval: plan.billing_interval,
      nextChargeDate: thirtyDaysLater,
      cycleRef: `END_${thirtyDaysLater.toISOString()}`,
    });

    const customer = getCustomerDetails(user, userRow, userId);
    const recurringSubscriptionId = generateUniqueId("sub");

    const recurringData = await createCashfreeSubscriptionSession({
      subscriptionId: recurringSubscriptionId,
      plan,
      planKey,
      userId,
      customerDetails: customer,
      firstChargeAt: thirtyDaysLater,
      publicTemplateId,
      inquiryId,
      introOffer: { enabled: false },
    });

    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId: recurringSubscriptionId,
      planKey,
      planType: plan.plan_type || "PRO",
      status: "SCHEDULED",
      isIntro: 0,
      startDate: now,
      nextChargeDate: thirtyDaysLater,
    });

    return res.json({
      success: true,
      message: "Intro payment verified. Recurring billing setup created.",
      intro_subscription_id: introSubscriptionId,
      recurring_subscription_id: recurringSubscriptionId,
      subscription_session_id: recurringData.subscription_session_id,
      next_charge_date: thirtyDaysLater,
    });
  } catch (error) {
    console.error("Error verifying payment:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Verification failed" });
  }
};

export const getPaymentDetails = async (req, res) => {
  try {
    const { orderId } = req.query;

    if (!orderId) {
      return res
        .status(400)
        .json({ success: false, message: "orderId is required" });
    }

    const result = await getSecureData(
      "client_payment_details",
      "WHERE order_id = ?",
      [orderId],
    );

    return res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("Payment details error:", error.message || error);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch payment details",
    });
  }
};

export const createCashfreePlan = async (req, res) => {
  try {
    const { planId, amount, interval = "MONTH", currency = "INR" } = req.body;

    const planAmount = Number(amount);
    if (!planId || !Number.isFinite(planAmount) || planAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "planId and valid amount are required",
      });
    }

    const normalizedInterval = String(interval).toUpperCase();
    const allowedIntervals = ["DAY", "WEEK", "MONTH", "YEAR"];
    if (!allowedIntervals.includes(normalizedInterval)) {
      return res.status(400).json({
        success: false,
        message: "interval must be one of DAY, WEEK, MONTH, YEAR",
      });
    }

    const response = await fetch(`${getCashfreeBaseUrl()}/plans`, {
      method: "POST",
      headers: getCashfreeHeaders(),
      body: JSON.stringify({
        plan_id: planId,
        plan_name: planId,
        plan_type: "PERIODIC",
        plan_currency: currency,
        plan_amount: planAmount,
        plan_interval: normalizedInterval,
        plan_max_cycles: 0,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: data.message || "Plan creation failed",
        data,
      });
    }

    return res.json({ success: true, data });
  } catch (error) {
    console.error("Plan creation error:", error.message || error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create plan" });
  }
};

export const createCashfreeSubscription = async (req, res) => {
  try {
    const { planKey, user, publicTemplateId, inquiryId, redirectPath } =
      req.body;
    const userId = req.user.id;

    if (!planKey) {
      return res
        .status(400)
        .json({ success: false, message: "planKey is required" });
    }

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const plan = await getActivePlanByKey(planKey);
    if (!plan?.cashfree_plan_id) {
      return res.status(400).json({
        success: false,
        message: "Invalid or inactive subscription plan",
      });
    }

    const introConfig = getPlanIntroConfig(plan, userRow);
    const isIntroOfferFlow = introConfig.eligible;
    const introAmount = introConfig.amount;

    const blockingSubscription = await hasActivePaidSubscription(userId);
    if (blockingSubscription) {
      const blockingStatus = String(
        blockingSubscription.status || "",
      ).toUpperCase();
      const restartablePendingStatuses = new Set([
        "PENDING",
        "AUTH_PENDING",
        "SCHEDULED",
      ]);

      const isLegacyIntroRow =
        Number(userRow.intro_offer_used || 0) === 1 &&
        Number(blockingSubscription.is_intro || 0) === 1 &&
        String(blockingSubscription.subscription_id || "").startsWith("intro_");

      if (isLegacyIntroRow) {
        await updateData(
          "user_subscriptions",
          { status: "INACTIVE" },
          `WHERE subscription_id = '${blockingSubscription.subscription_id}'`,
        );
      } else if (blockingStatus === "ACTIVE") {
        return res.status(400).json({
          success: false,
          message: "User already has active paid subscription",
          type: "ACTIVE_SUBSCRIPTION_EXISTS",
          data: {
            subscription_id: blockingSubscription.subscription_id,
            plan_key: blockingSubscription.plan_key,
            status: blockingStatus,
          },
        });
      } else if (blockingStatus === "BANK_APPROVAL_PENDING") {
        return res.status(409).json({
          success: false,
          message:
            "A payment is currently awaiting bank approval. Please wait for confirmation before retrying.",
          type: "SUBSCRIPTION_IN_PROGRESS",
          data: {
            subscription_id: blockingSubscription.subscription_id,
            plan_key: blockingSubscription.plan_key,
            status: blockingStatus,
          },
        });
      } else if (restartablePendingStatuses.has(blockingStatus)) {
        await cancelCashfreeSubscriptionAtProvider(
          blockingSubscription.subscription_id,
        );
        await updateData(
          "user_subscriptions",
          { status: USER_NOT_PROCESSED_STATUS },
          `WHERE subscription_id = '${blockingSubscription.subscription_id}'`,
        );
      } else {
        // Non-active terminal statuses (e.g. FAILED/INACTIVE/CANCELLED/USER_NOT_PROCESSED) are not blocking.
      }
    }

    const customer = getCustomerDetails(user, userRow, userId);
    const firstChargeAt = getFirstChargeDate({
      useIntroWindow: isIntroOfferFlow,
      billingInterval: plan.billing_interval,
    });

    const subscriptionId = generateUniqueId("sub");

    const data = await createCashfreeSubscriptionSession({
      subscriptionId,
      plan,
      planKey,
      userId,
      customerDetails: customer,
      firstChargeAt,
      publicTemplateId,
      inquiryId,
      introOffer: isIntroOfferFlow
        ? { enabled: true, amount: introAmount }
        : { enabled: false },
      redirectPath,
    });

    await deactivateFreePlanSubscription(userId);

    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId,
      planKey,
      planType: plan.plan_type || "FREE",
      status: isIntroOfferFlow ? "AUTH_PENDING" : "PENDING",
      isIntro: isIntroOfferFlow ? 1 : 0,
      startDate: new Date(),
      nextChargeDate: firstChargeAt,
    });

    return res.json({
      success: true,
      flow: isIntroOfferFlow ? "INTRO_WITH_MANDATE" : "DIRECT_SUBSCRIPTION",
      introEligible: isIntroOfferFlow,
      introAmount: introAmount,
      subscription_id: subscriptionId,
      subscription_session_id: data.subscription_session_id,
      redirect_url_used: data.redirect_url_used || null,
      next_charge_date: firstChargeAt,
    });
  } catch (err) {
    console.error("Subscription error:", err.message || err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create subscription" });
  }
};

export const upgradeCashfreeSubscription = async (req, res) => {
  try {
    const { planKey, user, publicTemplateId, inquiryId, redirectPath } =
      req.body;
    const userId = req.user.id;

    if (!planKey) {
      return res
        .status(400)
        .json({ success: false, message: "planKey is required" });
    }

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    const targetPlan = await getActivePlanByKey(planKey);
    if (!targetPlan?.cashfree_plan_id) {
      return res.status(400).json({
        success: false,
        message: "Invalid or inactive target plan",
      });
    }

    const currentSubscription = await hasActivePaidSubscription(userId);
    if (!currentSubscription) {
      return res.status(400).json({
        success: false,
        message: "No active paid subscription found. Use create-subscription.",
      });
    }

    if (String(currentSubscription.plan_key) === String(planKey)) {
      return res.status(400).json({
        success: false,
        message: "Target plan is already active",
      });
    }

    const pendingRows = await getSecureData(
      "user_subscriptions us JOIN subscription_plans sp ON us.plan_key = sp.plan_key",
      "WHERE us.user_id = ? AND sp.plan_type <> 'FREE' AND us.status IN ('PENDING','AUTH_PENDING') LIMIT 1",
      [userId],
    );

    if (pendingRows.length > 0) {
      const pendingSubscriptionId = String(
        pendingRows[0].subscription_id || "",
      );
      const activeSubscriptionId = String(
        currentSubscription.subscription_id || "",
      );

      if (pendingSubscriptionId !== activeSubscriptionId) {
        await cancelCashfreeSubscriptionAtProvider(pendingSubscriptionId);
        await updateData(
          "user_subscriptions",
          { status: USER_NOT_PROCESSED_STATUS },
          `WHERE subscription_id = '${pendingSubscriptionId}'`,
        );
      }
    }

    const customer = getCustomerDetails(user, userRow, userId);
    const firstChargeAt = getFirstChargeDate({
      useIntroWindow: false,
      billingInterval: targetPlan.billing_interval,
    });
    const newSubscriptionId = generateUniqueId("sub");

    const data = await createCashfreeSubscriptionSession({
      subscriptionId: newSubscriptionId,
      plan: targetPlan,
      planKey,
      userId,
      customerDetails: customer,
      firstChargeAt,
      publicTemplateId,
      inquiryId,
      introOffer: { enabled: false },
      upgradeFromSubscriptionId: currentSubscription.subscription_id,
      upgradeFromPlanKey: currentSubscription.plan_key,
      redirectPath,
    });

    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId: newSubscriptionId,
      planKey,
      planType: targetPlan.plan_type || "FREE",
      status: "PENDING",
      isIntro: 0,
      startDate: new Date(),
      nextChargeDate: firstChargeAt,
    });

    return res.json({
      success: true,
      flow: "UPGRADE",
      message:
        "Complete checkout. On successful payment, old subscription will be replaced automatically.",
      previous_subscription_id: currentSubscription.subscription_id,
      new_subscription_id: newSubscriptionId,
      subscription_session_id: data.subscription_session_id,
      redirect_url_used: data.redirect_url_used || null,
      next_charge_date: firstChargeAt,
    });
  } catch (err) {
    console.error("Upgrade subscription error:", err.message || err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to upgrade subscription" });
  }
};

export const cancelCashfreeSubscription = async (req, res) => {
  try {
    const userId = req.user.id;

    const activePaidSubscription = await hasActivePaidSubscription(userId);
    if (!activePaidSubscription) {
      const latestPaidSubscription =
        await getLatestPaidSubscriptionForUser(userId);

      if (
        latestPaidSubscription &&
        String(latestPaidSubscription.status || "").toUpperCase() ===
        "CANCELLED"
      ) {
        return res.status(200).json({
          success: true,
          message: "Subscription is already cancelled",
          subscription_id: latestPaidSubscription.subscription_id,
          status: latestPaidSubscription.status,
          next_charge_date: latestPaidSubscription.next_charge_date || null,
        });
      }

      return res.status(400).json({
        success: false,
        message: "No active paid subscription found",
      });
    }

    const subscriptionId = activePaidSubscription.subscription_id;
    const isPayPal = String(subscriptionId).startsWith("I-");
    let providerData = null;

    if (isPayPal) {
      // Cancel PayPal subscription
      try {
        await cancelPayPalSubscription(subscriptionId, "Cancelled by user request");
      } catch (err) {
        console.error(`Failed to cancel PayPal subscription ${subscriptionId}:`, err.message);
        return res.status(400).json({
          success: false,
          message: err.message || "PayPal subscription cancellation failed",
        });
      }
    } else {
      // Cancel Cashfree subscription
      const providerResponse = await fetch(
        `${getCashfreeBaseUrl()}/subscriptions/${subscriptionId}/manage`,
        {
          method: "POST",
          headers: getCashfreeHeaders(),
          body: JSON.stringify({
            subscription_id: subscriptionId,
            action: "CANCEL",
          }),
        },
      );

      providerData = await parseResponseSafely(providerResponse);
      if (!providerResponse.ok) {
        const isAlreadyInactive =
          providerData?.code === "subscription_status_invalid_for_action" ||
          String(providerData?.message || "").toLowerCase().includes("invalid for action");

        if (!isAlreadyInactive) {
          return res.status(400).json({
            success: false,
            message: providerData?.message || "Cashfree subscription cancellation failed",
            details: providerData,
          });
        }

        console.log(
          `[CancelSubscription] Subscription ${subscriptionId} status is invalid for action on Cashfree (already cancelled/inactive). Proceeding to mark CANCELLED in DB.`,
        );
      }
    }

    await updateData(
      "user_subscriptions",
      { status: "CANCELLED" },
      `WHERE subscription_id='${subscriptionId}'`,
    );

    const nextChargeDate = activePaidSubscription.next_charge_date || null;
    const accessMessage = nextChargeDate
      ? `Subscription cancelled. Access remains available until ${new Date(nextChargeDate).toISOString()}.`
      : "Subscription cancelled successfully.";

    return res.status(200).json({
      success: true,
      message: accessMessage,
      subscription_id: subscriptionId,
      previous_status: activePaidSubscription.status,
      status: "CANCELLED",
      next_charge_date: nextChargeDate,
      provider_response: providerData,
    });
  } catch (error) {
    console.error("Cancel subscription error:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel subscription",
    });
  }
};

export const getSuccessPage = async (req, res) => {
  const redirectPath =
    req.query.redirectPath || req.query.redirect || "/my-plan";
  const separator = redirectPath.includes("?") ? "&" : "?";
  const targetUrl = buildFrontendRedirectUrl({
    redirectPath: `${redirectPath}${separator}payment=success`,
  });
  return res.redirect(targetUrl);
};

export const cashfreeOrderWebhook = async (req, res) => {
  try {
    if (!validateCashfreeWebhookSignature(req)) {
      return res.status(401).send("INVALID_SIGNATURE");
    }

    // console.log("Cashfree order webhook:", JSON.stringify(req.body, null, 2));
    return res.status(200).send("OK");
  } catch (error) {
    console.error("Order webhook error:", error.message || error);
    return res.status(200).send("ERROR_HANDLED");
  }
};

export const cashfreeSubscriptionWebhook = async (req, res) => {
  try {
    if (!validateCashfreeWebhookSignature(req)) {
      return res.status(401).send("INVALID_SIGNATURE");
    }

    const body = req.body;
    // console.log(
    //   "Cashfree subscription webhook:",
    //   JSON.stringify(body, null, 2),
    // );

    const event = body?.type;
    const data = body?.data;

    if (!event || !data) {
      return res.status(200).send("NO_DATA");
    }

    const subscriptionId =
      data?.subscription_details?.subscription_id ||
      data?.subscription_id ||
      data?.payment_gateway_details?.gateway_subscription_id;

    if (!subscriptionId) {
      return res.status(200).send("NO_SUBSCRIPTION");
    }

    const planKeyFromTag =
      data?.subscription_details?.subscription_tags?.plan_key ||
      data?.subscription_tags?.plan_key ||
      null;

    const customerIdRaw =
      data?.subscription_details?.customer_details?.customer_id ||
      data?.customer_details?.customer_id ||
      null;

    const userId = parsePositiveInt(customerIdRaw);

    const existingRows = await getSecureData(
      "user_subscriptions",
      "WHERE subscription_id = ? LIMIT 1",
      [subscriptionId],
    );
    let subscriptionRow = existingRows[0] || null;

    if (existingRows.length === 0 && userId && planKeyFromTag) {
      const plan = await getActivePlanByKey(planKeyFromTag);
      if (plan) {
        await insertData("user_subscriptions", {
          user_id: userId,
          subscription_id: subscriptionId,
          plan_key: planKeyFromTag,
          plan_type: plan.plan_type || "FREE",
          status: "PENDING",
          is_intro: 0,
          start_date: new Date(),
          next_charge_date: null,
        });

        const insertedRows = await getSecureData(
          "user_subscriptions",
          "WHERE subscription_id = ? LIMIT 1",
          [subscriptionId],
        );
        subscriptionRow = insertedRows[0] || null;
      }
    }

    const resolvedUserId = parsePositiveInt(subscriptionRow?.user_id || userId);
    const previousSubscriptionStatus = String(
      subscriptionRow?.status || "",
    ).toUpperCase();
    const introOfferTag =
      data?.subscription_details?.subscription_tags?.intro_offer ||
      data?.subscription_tags?.intro_offer ||
      null;
    const isIntroOfferTagEnabled = isTrueLike(introOfferTag);
    const introAmountTag = parsePlanAmount(
      data?.subscription_details?.subscription_tags?.intro_amount ||
      data?.subscription_tags?.intro_amount,
    );

    const gatewayPaymentId =
      data?.payment_gateway_details?.gateway_payment_id || null;
    const amount =
      data?.payment_amount ||
      data?.refund_amount ||
      data?.authorization_details?.authorization_amount ||
      0;
    const currency = data?.payment_currency || "INR";
    const card = data?.authorization_details?.payment_method?.card || null;
    const upiId =
      data?.authorization_details?.payment_method?.upi?.upi_id || null;
    const paymentMethod = data?.authorization_details?.payment_group || null;
    const cfPaymentId = data?.cf_payment_id || null;
    const cfTxnId = data?.cf_txn_id || null;
    const cfSubscriptionId = data?.cf_subscription_id || null;
    const failureReason = data?.failure_details?.failure_reason || null;
    const nextScheduleDate =
      data?.subscription_details?.next_schedule_date ||
      data?.next_schedule_date ||
      data?.subscription?.next_schedule_date ||
      data?.authorization_details?.next_schedule_date ||
      null;
    const upgradeFromSubscriptionId =
      data?.subscription_details?.subscription_tags
        ?.upgrade_from_subscription_id ||
      data?.subscription_tags?.upgrade_from_subscription_id ||
      null;
    const resolvedPlanKey = planKeyFromTag || subscriptionRow?.plan_key || null;
    const resolvedPlan = resolvedPlanKey
      ? await getActivePlanByKey(resolvedPlanKey)
      : null;

    const activateCurrentCycleIfNeeded = async (reference = null) => {
      if (
        !resolvedUserId ||
        !resolvedPlan ||
        resolvedPlan.plan_type === "FREE"
      ) {
        return;
      }

      await startOrActivateUsageCycle({
        userId: resolvedUserId,
        subscriptionId,
        billingInterval: resolvedPlan.billing_interval,
        nextChargeDate: nextScheduleDate,
        cycleRef:
          (nextScheduleDate &&
            `END_${new Date(nextScheduleDate).toISOString()}`) ||
          reference ||
          `SYNC_${Date.now()}`,
      });
    };

    const finalizeUpgradeIfNeeded = async () => {
      if (
        !upgradeFromSubscriptionId ||
        String(upgradeFromSubscriptionId) === String(subscriptionId)
      ) {
        return;
      }

      await updateData(
        "user_subscriptions",
        { status: "REPLACED", is_intro: 0 },
        `WHERE subscription_id='${upgradeFromSubscriptionId}'`,
      );

      await cancelCashfreeSubscriptionAtProvider(upgradeFromSubscriptionId);
    };

    const cleanupOtherPaidActiveSubscriptions = async () => {
      if (!resolvedUserId) {
        return;
      }

      const otherActiveRows = await db.query(
        `SELECT us.subscription_id
         FROM user_subscriptions us
         JOIN subscription_plans sp ON sp.plan_key = us.plan_key
         WHERE us.user_id = ?
           AND us.subscription_id <> ?
           AND us.status = 'ACTIVE'
           AND sp.plan_type <> 'FREE'`,
        [resolvedUserId, subscriptionId],
      );

      if (!otherActiveRows.length) {
        return;
      }

      for (const row of otherActiveRows) {
        await cancelCashfreeSubscriptionAtProvider(row.subscription_id);
      }

      await db.query(
        `UPDATE user_subscriptions us
         JOIN subscription_plans sp ON sp.plan_key = us.plan_key
         SET us.status = 'REPLACED',
             us.is_intro = 0,
             us.updated_at = CURRENT_TIMESTAMP
         WHERE us.user_id = ?
           AND us.subscription_id <> ?
           AND us.status = 'ACTIVE'
           AND sp.plan_type <> 'FREE'`,
        [resolvedUserId, subscriptionId],
      );
    };

    const grantCycleCreditsIfEligible = async ({
      referenceId = null,
      cycleDate = null,
      reason = "WEBHOOK",
    } = {}) => {
      if (!resolvedUserId || !resolvedPlan || !resolvedPlanKey) {
        return;
      }

      const normalizedPlanType = String(
        resolvedPlan.plan_type || "",
      ).toUpperCase();
      if (normalizedPlanType === "FREE") {
        return;
      }

      const cycleNumberFromData =
        typeof data?.current_cycle === "number"
          ? data.current_cycle
          : typeof data?.cycle_number === "number"
          ? data.cycle_number
          : null;


      await grantMonthlyCreditsForSubscription({
        userId: resolvedUserId,
        subscriptionId,
        planKey: resolvedPlanKey,
        billingInterval: resolvedPlan.billing_interval,
        subscriptionStartDate: subscriptionRow?.start_date || new Date(),
        cycleDate:
          cycleDate ||
          data?.payment_initiated_date ||
          data?.authorization_details?.authorization_time ||
          body?.event_time ||
          new Date(),
        cycleNumber: cycleNumberFromData,
        referenceId: referenceId || cfPaymentId || cfTxnId || gatewayPaymentId,
        referenceMeta: {
          event,
          reason,
          payment_type: data?.payment_type || null,
        },
      });
    };

    const notifyAdminSubscriptionActivation = async ({
      currentStatus = "ACTIVE",
      eventName = event,
    } = {}) => {
      if (previousSubscriptionStatus === "ACTIVE") {
        return;
      }

      try {
        let userRow = null;
        if (resolvedUserId) {
          const userRows = await getSecureData(
            "tbl_users",
            "WHERE id = ? LIMIT 1",
            [resolvedUserId],
          );
          userRow = userRows[0] || null;
        }

        await sendAdminSubscriptionActivatedEmail({
          user_id: resolvedUserId || null,
          user_name: userRow?.name || userRow?.full_name || null,
          user_email: userRow?.email || null,
          user_phone: userRow?.phone || null,
          subscription_id: subscriptionId,
          plan_name: resolvedPlan?.plan_name || null,
          plan_key: resolvedPlanKey || null,
          plan_type: resolvedPlan?.plan_type || null,
          subscription_status: currentStatus || "ACTIVE",
          amount: Number(amount || 0).toFixed(2),
          currency,
          payment_method: paymentMethod,
          gateway_payment_id: gatewayPaymentId,
          cf_payment_id: cfPaymentId,
          cf_txn_id: cfTxnId,
          event: eventName,
          activated_at: body?.event_time || new Date(),
          next_charge_date: nextScheduleDate || null,
        });
      } catch (emailError) {
        console.error(
          "Admin subscription activation email failed:",
          emailError.message || emailError,
        );
      }
    };

    switch (event) {
      case "SUBSCRIPTION_STATUS_CHANGED": {
        const status = data?.subscription_details?.subscription_status || null;
        const normalizedStatus = String(status || "").toUpperCase();
        const isCancelledStatus =
          normalizedStatus === "CANCELLED" ||
          normalizedStatus === "CUSTOMER_CANCELLED" ||
          normalizedStatus === "MERCHANT_CANCELLED";

        const restartablePendingStatuses = new Set([
          "PENDING",
          "AUTH_PENDING",
          "SCHEDULED",
        ]);
        const resolvedStatusForUpdate =
          isCancelledStatus &&
            (restartablePendingStatuses.has(previousSubscriptionStatus) ||
              previousSubscriptionStatus === USER_NOT_PROCESSED_STATUS)
            ? USER_NOT_PROCESSED_STATUS
            : isCancelledStatus
              ? "CANCELLED"
              : status;

        if (status === "ACTIVE") {
          const publicTemplateId =
            data?.subscription_details?.subscription_tags?.publicTemplateId;

          if (publicTemplateId) {
            const templateRows = await getSecureData(
              "user_templates_no",
              "WHERE public_template_id = ?",
              [publicTemplateId],
            );

            if (templateRows.length > 0) {
              const templateId = parsePositiveInt(templateRows[0].id);
              const originalInquiryId = parsePositiveInt(
                templateRows[0].inquiry_id,
              );

              if (templateId && originalInquiryId) {
                await updateData(
                  "user_completed_template",
                  { is_selected: 1 },
                  `WHERE inquiry_id = ${originalInquiryId} AND template_id = ${templateId}`,
                );

                const build = await getSecureData(
                  "user_completed_template",
                  "WHERE template_id = ?",
                  [templateId],
                );

                if (build.length > 0) {
                  await updateData(
                    "tbl_clientlnqueries",
                    {
                      projectStatus: 1,
                      project_deployed: 1,
                      deployed_url: build[0].react_build_url,
                      deployed_template_id: templateId,
                    },
                    `WHERE id = ${originalInquiryId}`,
                  );
                }
              }
            }
          }
        }

        const updatePayload = { status: resolvedStatusForUpdate };
        if (nextScheduleDate) {
          updatePayload.next_charge_date = new Date(nextScheduleDate);
        }

        await updateData(
          "user_subscriptions",
          updatePayload,
          `WHERE subscription_id='${subscriptionId}'`,
        );

        if (status === "ACTIVE") {
          await cleanupOtherPaidActiveSubscriptions();
          await activateCurrentCycleIfNeeded(
            cfPaymentId || cfTxnId || gatewayPaymentId,
          );
          await grantCycleCreditsIfEligible({
            referenceId: cfPaymentId || cfTxnId || gatewayPaymentId,
            cycleDate:
              data?.payment_initiated_date ||
              data?.authorization_details?.authorization_time ||
              body?.event_time,
            reason: "STATUS_ACTIVE",
          });
          await notifyAdminSubscriptionActivation({
            currentStatus: status,
            eventName: "SUBSCRIPTION_STATUS_CHANGED",
          });
        }

        break;
      }

      case "SUBSCRIPTION_AUTH_STATUS": {
        const paymentStatus = data?.payment_status;

        let exists = [];
        if (gatewayPaymentId) {
          exists = await getSecureData(
            "subscription_payments",
            "WHERE gateway_payment_id = ?",
            [gatewayPaymentId],
          );
        } else if (cfPaymentId) {
          exists = await getSecureData(
            "subscription_payments",
            "WHERE cf_payment_id = ?",
            [cfPaymentId],
          );
        }

        if (!exists.length) {
          await insertData("subscription_payments", {
            subscription_id: subscriptionId,
            cycle_number: 0,
            amount,
            currency,
            status: paymentStatus === "SUCCESS" ? "AUTH" : "FAILED",
            gateway_payment_id: gatewayPaymentId,
            cf_payment_id: cfPaymentId,
            cf_txn_id: cfTxnId,
            cf_subscription_id: cfSubscriptionId,
            payment_method: paymentMethod,
            upi_id: upiId,
            card_network: card?.card_network,
            card_type: card?.card_type,
            card_country: card?.card_country,
            card_bank_name: card?.card_bank_name,
            failure_reason: failureReason,
            card_number: card?.card_number,
          });
        } else {
          const updatePayload = {
            status: paymentStatus === "SUCCESS" ? "AUTH" : "FAILED",
            failure_reason: failureReason || null
          };
          if (cfTxnId) updatePayload.cf_txn_id = cfTxnId;
          if (cfSubscriptionId) updatePayload.cf_subscription_id = cfSubscriptionId;
          if (upiId) updatePayload.upi_id = upiId;
          if (paymentMethod) updatePayload.payment_method = paymentMethod;

          if (gatewayPaymentId) {
            await updateData(
              "subscription_payments",
              updatePayload,
              `WHERE gateway_payment_id = '${gatewayPaymentId}'`,
            );
          } else if (cfPaymentId) {
            await updateData(
              "subscription_payments",
              updatePayload,
              `WHERE cf_payment_id = '${cfPaymentId}'`,
            );
          }
        }

        const updatePayload = {
          status: paymentStatus === "SUCCESS" ? "ACTIVE" : "FAILED",
        };

        if (nextScheduleDate) {
          updatePayload.next_charge_date = new Date(nextScheduleDate);
        }

        await updateData(
          "user_subscriptions",
          updatePayload,
          `WHERE subscription_id='${subscriptionId}'`,
        );

        const shouldMarkIntroUsed =
          paymentStatus === "SUCCESS" &&
          (isIntroOfferTagEnabled ||
            Number(subscriptionRow?.is_intro || 0) === 1 ||
            (introAmountTag > 0 && Number(amount) === introAmountTag));

        if (shouldMarkIntroUsed && resolvedUserId) {
          await updateData(
            "tbl_users",
            { intro_offer_used: 1 },
            `WHERE id = ${resolvedUserId}`,
          );
        }

        if (paymentStatus === "SUCCESS") {
          await cleanupOtherPaidActiveSubscriptions();
          await activateCurrentCycleIfNeeded(
            cfPaymentId || cfTxnId || gatewayPaymentId,
          );
          await grantCycleCreditsIfEligible({
            referenceId: cfPaymentId || cfTxnId || gatewayPaymentId,
            cycleDate:
              data?.payment_initiated_date ||
              data?.authorization_details?.authorization_time ||
              body?.event_time,
            reason: "AUTH_STATUS_SUCCESS",
          });
          await finalizeUpgradeIfNeeded();
          await notifyAdminSubscriptionActivation({
            currentStatus: "ACTIVE",
            eventName: "SUBSCRIPTION_AUTH_STATUS",
          });
        }

        break;
      }

      case "SUBSCRIPTION_PAYMENT_SUCCESS": {
        if (data?.payment_type === "AUTH") {
          let exists = [];
          if (gatewayPaymentId) {
            exists = await getSecureData(
              "subscription_payments",
              "WHERE gateway_payment_id = ?",
              [gatewayPaymentId],
            );
          } else if (cfPaymentId) {
            exists = await getSecureData(
              "subscription_payments",
              "WHERE cf_payment_id = ?",
              [cfPaymentId],
            );
          }

          if (!exists.length) {
            await insertData("subscription_payments", {
              subscription_id: subscriptionId,
              cycle_number: 0,
              amount,
              currency,
              status: "AUTH",
              gateway_payment_id: gatewayPaymentId,
              cf_payment_id: cfPaymentId,
              cf_txn_id: cfTxnId,
              cf_subscription_id: cfSubscriptionId,
              payment_method: paymentMethod,
              upi_id: upiId,
              card_network: card?.card_network,
              card_type: card?.card_type,
              card_country: card?.card_country,
              card_bank_name: card?.card_bank_name,
              failure_reason: failureReason,
              card_number: card?.card_number,
            });
          } else {
            const updatePayload = {
              status: "AUTH",
              failure_reason: null
            };
            if (cfTxnId) updatePayload.cf_txn_id = cfTxnId;
            if (cfSubscriptionId) updatePayload.cf_subscription_id = cfSubscriptionId;
            if (upiId) updatePayload.upi_id = upiId;
            if (paymentMethod) updatePayload.payment_method = paymentMethod;

            if (gatewayPaymentId) {
              await updateData(
                "subscription_payments",
                updatePayload,
                `WHERE gateway_payment_id = '${gatewayPaymentId}'`,
              );
            } else if (cfPaymentId) {
              await updateData(
                "subscription_payments",
                updatePayload,
                `WHERE cf_payment_id = '${cfPaymentId}'`,
              );
            }
          }

          const updatePayload = { status: "ACTIVE" };
          if (nextScheduleDate) {
            updatePayload.next_charge_date = new Date(nextScheduleDate);
          }

          await updateData(
            "user_subscriptions",
            updatePayload,
            `WHERE subscription_id='${subscriptionId}'`,
          );

          await cleanupOtherPaidActiveSubscriptions();
          const shouldMarkIntroUsed =
            isIntroOfferTagEnabled ||
            Number(subscriptionRow?.is_intro || 0) === 1 ||
            (introAmountTag > 0 && Number(amount) === introAmountTag);

          if (shouldMarkIntroUsed && resolvedUserId) {
            await updateData(
              "tbl_users",
              { intro_offer_used: 1 },
              `WHERE id = ${resolvedUserId}`,
            );
          }

          await activateCurrentCycleIfNeeded(
            cfPaymentId || cfTxnId || gatewayPaymentId,
          );
          await grantCycleCreditsIfEligible({
            referenceId: cfPaymentId || cfTxnId || gatewayPaymentId,
            cycleDate:
              data?.payment_initiated_date ||
              data?.authorization_details?.authorization_time ||
              body?.event_time,
            reason: "AUTH_PAYMENT_SUCCESS",
          });
          await finalizeUpgradeIfNeeded();
          await notifyAdminSubscriptionActivation({
            currentStatus: "ACTIVE",
            eventName: "SUBSCRIPTION_PAYMENT_SUCCESS_AUTH",
          });
          break;
        }

        await insertSuccessPayment({
          subscriptionId,
          currentCycle: data?.current_cycle,
          amount: data?.payment_amount || 0,
          currency,
          gatewayPaymentId,
          cfPaymentId,
          cfTxnId,
          cfSubscriptionId,
          paymentMethod,
          card,
        });

        const updatePayload = { status: "ACTIVE", is_intro: 0 };
        if (nextScheduleDate) {
          updatePayload.next_charge_date = new Date(nextScheduleDate);
        }

        await updateData(
          "user_subscriptions",
          updatePayload,
          `WHERE subscription_id='${subscriptionId}'`,
        );

        await cleanupOtherPaidActiveSubscriptions();
        await activateCurrentCycleIfNeeded(
          cfPaymentId || cfTxnId || gatewayPaymentId,
        );
        await grantCycleCreditsIfEligible({
          referenceId: cfPaymentId || cfTxnId || gatewayPaymentId,
          cycleDate: data?.payment_initiated_date || body?.event_time,
          reason: "RECURRING_PAYMENT_SUCCESS",
        });
        await finalizeUpgradeIfNeeded();
        await notifyAdminSubscriptionActivation({
          currentStatus: "ACTIVE",
          eventName: "SUBSCRIPTION_PAYMENT_SUCCESS",
        });

        break;
      }

      case "SUBSCRIPTION_PAYMENT_FAILED":
      case "SUBSCRIPTION_PAYMENT_CANCELLED": {
        let exists = [];
        if (gatewayPaymentId) {
          exists = await getSecureData(
            "subscription_payments",
            "WHERE gateway_payment_id = ?",
            [gatewayPaymentId],
          );
        } else if (cfPaymentId) {
          exists = await getSecureData(
            "subscription_payments",
            "WHERE cf_payment_id = ?",
            [cfPaymentId],
          );
        }

        const resolvedFailureReason =
          event === "SUBSCRIPTION_PAYMENT_CANCELLED"
            ? "PAYMENT_CANCELLED"
            : failureReason;

        if (!exists.length) {
          await insertData("subscription_payments", {
            subscription_id: subscriptionId,
            cycle_number: data?.current_cycle || 1,
            amount,
            currency,
            status: "FAILED",
            gateway_payment_id: gatewayPaymentId,
            cf_payment_id: cfPaymentId,
            cf_txn_id: cfTxnId,
            cf_subscription_id: cfSubscriptionId,
            payment_method: paymentMethod,
            upi_id: upiId,
            card_network: card?.card_network,
            card_type: card?.card_type,
            card_country: card?.card_country,
            card_bank_name: card?.card_bank_name,
            failure_reason: resolvedFailureReason,
            card_number: card?.card_number,
          });
        } else {
          const updatePayload = {
            status: "FAILED",
            failure_reason: resolvedFailureReason || null
          };
          if (cfTxnId) updatePayload.cf_txn_id = cfTxnId;
          if (cfSubscriptionId) updatePayload.cf_subscription_id = cfSubscriptionId;
          if (upiId) updatePayload.upi_id = upiId;
          if (paymentMethod) updatePayload.payment_method = paymentMethod;

          if (gatewayPaymentId) {
            await updateData(
              "subscription_payments",
              updatePayload,
              `WHERE gateway_payment_id = '${gatewayPaymentId}'`,
            );
          } else if (cfPaymentId) {
            await updateData(
              "subscription_payments",
              updatePayload,
              `WHERE cf_payment_id = '${cfPaymentId}'`,
            );
          }
        }

        const previousStatus = String(subscriptionRow?.status || "").toUpperCase();
        const restartablePendingStatuses = new Set([
          "PENDING",
          "AUTH_PENDING",
          "SCHEDULED",
        ]);

        const resolvedFailureStatus =
          event === "SUBSCRIPTION_PAYMENT_CANCELLED"
            ? restartablePendingStatuses.has(previousStatus) ||
              previousStatus === USER_NOT_PROCESSED_STATUS
              ? USER_NOT_PROCESSED_STATUS
              : "CANCELLED"
            : "FAILED";

        await updateData(
          "user_subscriptions",
          { status: resolvedFailureStatus },
          `WHERE subscription_id='${subscriptionId}'`,
        );

        if (resolvedUserId) {
          try {
            const userRows = await getSecureData(
              "tbl_users",
              "WHERE id = ? LIMIT 1",
              [resolvedUserId],
            );
            const userRow = userRows[0] || null;
            if (userRow && userRow.email) {
              const emailPayload = {
                user_id: resolvedUserId,
                user_email: userRow.email,
                user_name: userRow.name || userRow.full_name || "Customer",
                plan_key: resolvedPlanKey || "N/A",
                plan_name: resolvedPlan?.plan_name || resolvedPlanKey || "Subscription",
                subscription_id: subscriptionId,
                amount: Number(amount || 0).toFixed(2),
                currency: currency || "INR",
                failure_reason:
                  event === "SUBSCRIPTION_PAYMENT_CANCELLED"
                    ? "Payment Cancelled"
                    : failureReason || "Card declined / Insufficient funds",
              };

              // Send email to user
              await sendUserSubscriptionFailedEmail(emailPayload);

              // Send email to admin
              await sendAdminSubscriptionFailedEmail(emailPayload);
            }
          } catch (emailErr) {
            console.error(
              "Failed to send subscription failure emails:",
              emailErr.message || emailErr,
            );
          }
        }

        break;
      }

      default:
        console.log("Unhandled subscription webhook event:", event);
    }

    return res.status(200).send("OK");
  } catch (err) {
    console.error("Subscription webhook error:", err.message || err);
    return res.status(200).send("ERROR_HANDLED");
  }
};

export const expiredProjects = async () => {
  try {
    const rows = await db.query(`
      SELECT c.id, c.userId, s.next_charge_date
      FROM tbl_clientlnqueries c
      JOIN user_subscriptions s
        ON s.id = (
          SELECT id
          FROM user_subscriptions
          WHERE user_id = c.userId
          ORDER BY created_at DESC
          LIMIT 1
        )
      WHERE c.projectStatus = 1
      AND NOW() > DATE_ADD(s.next_charge_date, INTERVAL 3 DAY)
    `);

    if (rows.length > 0) {
      // console.log("Expiring Projects:", rows);
    }

    await db.query(`
      UPDATE tbl_clientlnqueries c
      JOIN user_subscriptions s
        ON s.id = (
          SELECT id
          FROM user_subscriptions
          WHERE user_id = c.userId
          ORDER BY created_at DESC
          LIMIT 1
        )
      SET c.projectStatus = 2,
          c.project_deployed = 0
      WHERE c.projectStatus = 1
      AND NOW() > DATE_ADD(s.next_charge_date, INTERVAL 3 DAY)
    `);
  } catch (err) {
    console.error("Expired project cron error:", err.message || err);
  }
};

export const runMonthlyCreditGrantCron = async () => {
  try {
    const summary = await runMonthlyCreditsGrantScheduler({ now: new Date() });

    if (summary.grantedCount > 0 || summary.failedCount > 0) {
      // console.log(
      //   `Monthly credit cron summary => totalEligible: ${summary.totalEligible}, granted: ${summary.grantedCount}, skipped: ${summary.skippedCount}, failed: ${summary.failedCount}`,
      // );
    }
  } catch (error) {
    console.error("Monthly credit cron error:", error.message || error);
  }
};

export const triggerMonthlyCreditGrantScheduler = async (req, res) => {
  try {
    if (String(process.env.ALLOW_CREDIT_CRON_TRIGGER || "0") !== "1") {
      return res.status(403).json({
        success: false,
        message: "Manual credit scheduler trigger is disabled",
      });
    }

    const requestedNow = req.body?.now ? new Date(req.body.now) : new Date();
    const now = Number.isNaN(requestedNow.getTime())
      ? new Date()
      : requestedNow;
    const summary = await runMonthlyCreditsGrantScheduler({ now });

    return res.status(200).json({
      success: true,
      message: "Monthly credit scheduler executed",
      data: summary,
      now,
    });
  } catch (error) {
    console.error(
      "Manual monthly credit scheduler trigger error:",
      error.message || error,
    );
    return res.status(500).json({
      success: false,
      message: "Failed to run monthly credit scheduler",
    });
  }
};

export const createPaypalSubscription = async (req, res) => {
  try {
    const { planKey, redirectPath } = req.body;
    const userId = req.user.id;

    if (!planKey) {
      return res.status(400).json({
        success: false,
        message: "planKey is required",
      });
    }

    // Check if user exists
    const users = await getSecureData("tbl_users", "WHERE id = ? LIMIT 1", [userId]);
    const userRow = users[0] || null;
    if (!userRow) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Get Active Plan details
    const resolvedPlans = await getSecureData("subscription_plans", "WHERE plan_key = ? LIMIT 1", [planKey]);
    const plan = resolvedPlans[0] || null;
    if (!plan) {
      return res.status(404).json({
        success: false,
        message: "Subscription plan not found",
      });
    }

    if (!plan.cashfree_plan_id) {
      return res.status(400).json({
        success: false,
        message: "PayPal plan ID is not configured in database",
      });
    }

    const safeRedirect = String(redirectPath || "/my-plan");
    const returnUrl = `${API_BASE_URL}/api/payment/paypal/return?redirect=${encodeURIComponent(safeRedirect)}`;
    const cancelUrl = `${API_BASE_URL}/api/payment/paypal/cancel?redirect=${encodeURIComponent(safeRedirect)}`;

    console.log(`Creating PayPal subscription draft for Plan: ${planKey}, User: ${userId}`);
    const paypalSub = await createPayPalSubscription({
      planId: plan.cashfree_plan_id,
      userId,
      returnUrl,
      cancelUrl
    });

    const approvalLinkObj = (paypalSub.links || []).find((link) => link.rel === "approve");
    if (!approvalLinkObj) {
      return res.status(500).json({
        success: false,
        message: "Approval link not found in PayPal response",
      });
    }

    // Create a draft entry in database as PENDING (similar to Cashfree)
    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId: paypalSub.id,
      planKey,
      planType: plan.plan_type || "FREE",
      status: "PENDING",
      isIntro: 0,
      startDate: new Date(),
      nextChargeDate: null,
    });

    return res.status(200).json({
      success: true,
      approvalUrl: approvalLinkObj.href,
      subscriptionId: paypalSub.id
    });
  } catch (error) {
    console.error("PayPal create subscription error:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during PayPal subscription creation",
    });
  }
};

export const upgradePaypalSubscription = async (req, res) => {
  try {
    const { planKey, redirectPath } = req.body;
    const userId = req.user.id;

    if (!planKey) {
      return res.status(400).json({
        success: false,
        message: "planKey is required",
      });
    }

    // Check if user exists
    const users = await getSecureData("tbl_users", "WHERE id = ? LIMIT 1", [userId]);
    const userRow = users[0] || null;
    if (!userRow) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const targetPlan = await getSecureData("subscription_plans", "WHERE plan_key = ? LIMIT 1", [planKey]);
    const plan = targetPlan[0] || null;
    if (!plan || !plan.cashfree_plan_id) {
      return res.status(400).json({
        success: false,
        message: "Invalid or inactive target plan",
      });
    }

    const currentSubscription = await getSecureData(
      "user_subscriptions",
      "WHERE user_id = ? AND status = 'ACTIVE' LIMIT 1",
      [userId]
    );

    if (currentSubscription.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No active paid subscription found. Use create-subscription.",
      });
    }

    if (String(currentSubscription[0].plan_key) === String(planKey)) {
      return res.status(400).json({
        success: false,
        message: "Target plan is already active",
      });
    }

    const safeRedirect = String(redirectPath || "/my-plan");
    const returnUrl = `${API_BASE_URL}/api/payment/paypal/return?redirect=${encodeURIComponent(safeRedirect)}`;
    const cancelUrl = `${API_BASE_URL}/api/payment/paypal/cancel?redirect=${encodeURIComponent(safeRedirect)}`;

    console.log(`Upgrading PayPal subscription for User: ${userId} to Plan: ${planKey}`);
    const paypalSub = await createPayPalSubscription({
      planId: plan.cashfree_plan_id,
      userId,
      returnUrl,
      cancelUrl
    });

    const approvalLinkObj = (paypalSub.links || []).find((link) => link.rel === "approve");
    if (!approvalLinkObj) {
      return res.status(500).json({
        success: false,
        message: "Approval link not found in PayPal response",
      });
    }

    // Create a draft entry in database as PENDING (similar to Cashfree)
    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId: paypalSub.id,
      planKey,
      planType: plan.plan_type || "FREE",
      status: "PENDING",
      isIntro: 0,
      startDate: new Date(),
      nextChargeDate: null,
    });

    return res.status(200).json({
      success: true,
      flow: "UPGRADE",
      message: "Complete checkout. On successful payment, old subscription will be replaced automatically.",
      previous_subscription_id: currentSubscription[0].subscription_id,
      new_subscription_id: paypalSub.id,
      approvalUrl: approvalLinkObj.href
    });
  } catch (error) {
    console.error("PayPal upgrade subscription error:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during PayPal subscription upgrade",
    });
  }
};

export const paypalReturn = async (req, res) => {
  try {
    const subscriptionId = req.query.subscription_id;
    const redirectPath = req.query.redirect || "/my-plan";

    if (!subscriptionId) {
      return res.status(400).send("Missing subscription_id in redirect");
    }

    // Call PayPal API to fetch details
    let paypalSub;
    try {
      paypalSub = await getPayPalSubscription(subscriptionId);
    } catch (err) {
      console.error("Failed to fetch PayPal subscription in return redirect:", err.message);
      return res.status(400).send(`Failed to verify PayPal subscription: ${err.message}`);
    }

    const paypalStatus = String(paypalSub.status || "").toUpperCase();
    if (paypalStatus !== "ACTIVE" && paypalStatus !== "APPROVED") {
      return res.status(400).send(`PayPal subscription status is ${paypalStatus}, not ACTIVE or APPROVED`);
    }

    const userId = Number(paypalSub.custom_id);
    if (!userId) {
      return res.status(400).send("Invalid or missing user ID in subscription custom ID metadata");
    }

    // Fetch user details
    const users = await getSecureData("tbl_users", "WHERE id = ? LIMIT 1", [userId]);
    const userRow = users[0] || null;
    if (!userRow) {
      return res.status(404).send("Associated user not found");
    }

    // Find subscription in our DB (which was created as PENDING)
    const existingSubs = await getSecureData("user_subscriptions", "WHERE subscription_id = ? LIMIT 1", [subscriptionId]);
    const existingSub = existingSubs[0] || null;

    let planKey = existingSub?.plan_key;
    let plan = null;

    if (planKey) {
      const resolvedPlans = await getSecureData("subscription_plans", "WHERE plan_key = ? LIMIT 1", [planKey]);
      plan = resolvedPlans[0] || null;
    } else {
      const resolvedPlans = await getSecureData("subscription_plans", "WHERE cashfree_plan_id = ? LIMIT 1", [paypalSub.plan_id]);
      plan = resolvedPlans[0] || null;
      planKey = plan?.plan_key;
    }

    if (!plan) {
      return res.status(404).send("Subscription plan not found in database configuration");
    }

    // Determine billing intervals & charge dates
    const start_time = paypalSub.start_time ? new Date(paypalSub.start_time) : new Date();
    const fallbackNextCharge = new Date(start_time);
    if (plan.billing_interval === "YEAR") {
      fallbackNextCharge.setFullYear(fallbackNextCharge.getFullYear() + 1);
    } else {
      fallbackNextCharge.setMonth(fallbackNextCharge.getMonth() + 1);
    }

    const nextChargeDate = paypalSub.billing_info?.next_billing_time
      ? new Date(paypalSub.billing_info.next_billing_time)
      : fallbackNextCharge;

    // 1. Activate in user_subscriptions
    await upsertRecurringSubscriptionRow({
      userId,
      subscriptionId,
      planKey,
      planType: plan.plan_type || "FREE",
      status: "ACTIVE",
      isIntro: 0,
      startDate: start_time,
      nextChargeDate,
    });

    // 2. Start usage cycle
    await startOrActivateUsageCycle({
      userId,
      subscriptionId,
      billingInterval: plan.billing_interval,
      nextChargeDate,
      cycleRef: `PAYPAL_INIT_${subscriptionId}`,
    });

    // 3. Grant credits
    await grantMonthlyCreditsForSubscription({
      userId,
      subscriptionId,
      planKey,
      billingInterval: plan.billing_interval,
      subscriptionStartDate: start_time,
      cycleDate: new Date(),
      referenceId: subscriptionId,
      referenceMeta: {
        gateway: "PAYPAL",
        paypal_status: paypalStatus,
      },
    });

    // Cancel old active subscription(s) if this is an upgrade/new plan activation
    const otherActiveSubs = await getSecureData(
      "user_subscriptions",
      "WHERE user_id = ? AND status = 'ACTIVE' AND subscription_id != ? LIMIT 5",
      [userId, subscriptionId]
    );

    for (const oldSub of otherActiveSubs) {
      try {
        console.log(`Auto-upgrading: Cancelling previous active PayPal subscription ${oldSub.subscription_id}`);
        await cancelPayPalSubscription(oldSub.subscription_id, "Auto-cancelled due to plan upgrade");
        await updateData(
          "user_subscriptions",
          { status: "CANCELLED" },
          `WHERE subscription_id = '${oldSub.subscription_id}'`
        );
      } catch (cancelErr) {
        console.error(`Failed to auto-cancel old subscription ${oldSub.subscription_id}:`, cancelErr.message || cancelErr);
      }
    }

    // 4. Record payment in subscription_payments
    try {
      await insertData("subscription_payments", {
        subscription_id: subscriptionId,
        amount: plan.amount,
        currency: plan.currency || "USD",
        status: "SUCCESS",
        gateway_payment_id: subscriptionId,
        payment_method: "PAYPAL",
        payment_date: new Date()
      });
      console.log(`Recorded initial PayPal subscription payment in DB: ${subscriptionId}`);
    } catch (dbErr) {
      if (dbErr.code === "ER_DUP_ENTRY") {
        console.log(`PayPal payment already recorded for sub: ${subscriptionId}`);
      } else {
        console.error("Error inserting initial PayPal payment:", dbErr.message || dbErr);
      }
    }

    // 5. Notify Admin via email
    try {
      const displayAmount = Number(plan.display_amount || plan.amount || 0).toFixed(2);
      await sendAdminSubscriptionActivatedEmail({
        user_id: userId,
        user_name: userRow.name || userRow.full_name || null,
        user_email: userRow.email,
        user_phone: userRow.phoneNumber || null,
        subscription_id: subscriptionId,
        plan_name: plan.plan_name,
        plan_key: planKey,
        plan_type: plan.plan_type,
        subscription_status: "ACTIVE",
        amount: displayAmount,
        currency: plan.currency || "USD",
        payment_method: "PAYPAL",
        gateway_payment_id: subscriptionId,
        cf_payment_id: null,
        cf_txn_id: null,
        event: "PAYPAL_BACKEND_REDIRECT_VERIFICATION",
        activated_at: start_time,
        next_charge_date: nextChargeDate,
      });
    } catch (emailErr) {
      console.error("Failed to send PayPal activation email to admin:", emailErr.message || emailErr);
    }

    const separator = redirectPath.includes("?") ? "&" : "?";
    const targetUrl = buildFrontendRedirectUrl({ redirectPath: `${redirectPath}${separator}payment=success` });
    return res.redirect(targetUrl);
  } catch (error) {
    console.error("PayPal return redirect verification error:", error.message || error);
    return res.status(500).send("Internal server error during payment verification redirection");
  }
};

export const paypalCancel = async (req, res) => {
  try {
    const redirectPath = req.query.redirect || "/my-plan";
    const separator = redirectPath.includes("?") ? "&" : "?";
    const targetUrl = buildFrontendRedirectUrl({ redirectPath: `${redirectPath}${separator}payment=cancelled` });
    return res.redirect(targetUrl);
  } catch (error) {
    console.error("PayPal cancel redirect error:", error.message || error);
    return res.status(500).send("Internal server error during cancel redirection");
  }
};

export const cancelPaypalSubscription = async (req, res) => {
  try {
    const userId = req.user.id;

    // Find active subscription of user
    const activeSubs = await getSecureData(
      "user_subscriptions",
      "WHERE user_id = ? AND status = 'ACTIVE' LIMIT 1",
      [userId]
    );

    const activeSub = activeSubs[0] || null;
    if (!activeSub) {
      return res.status(400).json({
        success: false,
        message: "No active paid subscription found to cancel",
      });
    }

    // Call PayPal gateway to cancel
    try {
      await cancelPayPalSubscription(activeSub.subscription_id);
    } catch (err) {
      console.error(`Failed to cancel PayPal subscription ${activeSub.subscription_id}:`, err.message);
      return res.status(400).json({
        success: false,
        message: err.message || "Failed to cancel subscription at PayPal",
      });
    }

    // Update status in DB
    await updateData(
      "user_subscriptions",
      { status: "CANCELLED" },
      `WHERE subscription_id = '${activeSub.subscription_id}'`
    );

    return res.status(200).json({
      success: true,
      message: "PayPal subscription cancelled successfully",
      subscription_id: activeSub.subscription_id,
      status: "CANCELLED"
    });
  } catch (error) {
    console.error("PayPal cancellation controller error:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during PayPal subscription cancellation",
    });
  }
};

export const paypalSubscriptionWebhook = async (req, res) => {
  try {
    const headers = req.headers;
    const rawBody = req.body;

    // Check signature validity
    const isSignatureValid = await verifyPayPalWebhookSignature(headers, rawBody);
    if (!isSignatureValid) {
      console.warn("PayPal Webhook invalid signature detected.");
      return res.status(401).send("INVALID_SIGNATURE");
    }

    const event = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
    const eventType = event.event_type;
    const resource = event.resource;

    console.log(`PayPal webhook received. Event: ${eventType}, ID: ${event.id}`);

    if (!eventType || !resource) {
      return res.status(200).send("NO_DATA");
    }

    // 1. Handle subscription level updates (Activated / Cancelled / Expired)
    if (eventType.startsWith("BILLING.SUBSCRIPTION.")) {
      const subscriptionId = resource.id;
      const paypalStatus = String(resource.status || "").toUpperCase();

      const existingSubs = await getSecureData(
        "user_subscriptions",
        "WHERE subscription_id = ? LIMIT 1",
        [subscriptionId]
      );

      if (existingSubs.length > 0) {
        let mappedStatus = "PENDING";
        if (paypalStatus === "CANCELLED") mappedStatus = "CANCELLED";
        else if (paypalStatus === "EXPIRED") mappedStatus = "EXPIRED";
        else if (paypalStatus === "SUSPENDED") mappedStatus = "SUSPENDED";
        else if (paypalStatus === "ACTIVE") mappedStatus = "ACTIVE";

        await updateData(
          "user_subscriptions",
          { status: mappedStatus },
          `WHERE subscription_id = '${subscriptionId}'`
        );
        console.log(`PayPal subscription ${subscriptionId} status updated to ${mappedStatus}`);
      } else if (paypalStatus === "ACTIVE" || eventType === "BILLING.SUBSCRIPTION.ACTIVATED") {
        // Fallback: User closed tab before verification endpoint was hit.
        const userId = Number(resource.custom_id || "");
        if (userId) {
          const planRows = await getSecureData("subscription_plans", "WHERE cashfree_plan_id = ? LIMIT 1", [resource.plan_id]);
          const plan = planRows[0] || null;
          if (plan) {
            console.log(`PayPal Webhook Fallback: Activating subscription ${subscriptionId} for user ${userId}`);

            const start_time = resource.start_time ? new Date(resource.start_time) : new Date();
            const fallbackNextCharge = new Date(start_time);
            if (plan.billing_interval === "YEAR") {
              fallbackNextCharge.setFullYear(fallbackNextCharge.getFullYear() + 1);
            } else {
              fallbackNextCharge.setMonth(fallbackNextCharge.getMonth() + 1);
            }

            const nextChargeDate = resource.billing_info?.next_billing_time
              ? new Date(resource.billing_info.next_billing_time)
              : fallbackNextCharge;

            // 1. Save in user_subscriptions
            await upsertRecurringSubscriptionRow({
              userId,
              subscriptionId,
              planKey: plan.plan_key,
              planType: plan.plan_type || "FREE",
              status: "ACTIVE",
              isIntro: 0,
              startDate: start_time,
              nextChargeDate,
            });

            // 2. Start usage cycle
            await startOrActivateUsageCycle({
              userId,
              subscriptionId,
              billingInterval: plan.billing_interval,
              nextChargeDate,
              cycleRef: `PAYPAL_WEBHOOK_INIT_${subscriptionId}`,
            });

            // 3. Grant credits
            await grantMonthlyCreditsForSubscription({
              userId,
              subscriptionId,
              planKey: plan.plan_key,
              billingInterval: plan.billing_interval,
              subscriptionStartDate: start_time,
              cycleDate: new Date(),
              referenceId: subscriptionId,
              referenceMeta: {
                gateway: "PAYPAL",
                paypal_status: "ACTIVE",
              },
            });

            // Cancel old active subscription(s) if this is an upgrade/new plan activation (fallback)
            const otherActiveSubs = await getSecureData(
              "user_subscriptions",
              "WHERE user_id = ? AND status = 'ACTIVE' AND subscription_id != ? LIMIT 5",
              [userId, subscriptionId]
            );

            for (const oldSub of otherActiveSubs) {
              try {
                console.log(`Webhook auto-upgrading: Cancelling previous active PayPal subscription ${oldSub.subscription_id}`);
                await cancelPayPalSubscription(oldSub.subscription_id, "Auto-cancelled due to plan upgrade");
                await updateData(
                  "user_subscriptions",
                  { status: "CANCELLED" },
                  `WHERE subscription_id = '${oldSub.subscription_id}'`
                );
              } catch (cancelErr) {
                console.error(`Failed to auto-cancel old subscription ${oldSub.subscription_id}:`, cancelErr.message || cancelErr);
              }
            }

            // 4. Record payment in subscription_payments
            try {
              await insertData("subscription_payments", {
                subscription_id: subscriptionId,
                amount: plan.amount,
                currency: plan.currency || "USD",
                status: "SUCCESS",
                gateway_payment_id: subscriptionId,
                payment_method: "PAYPAL",
                payment_date: new Date()
              });
              console.log(`PayPal Webhook Fallback: Recorded payment in DB for sub ${subscriptionId}`);
            } catch (dbErr) {
              if (dbErr.code !== "ER_DUP_ENTRY") {
                console.error("PayPal Webhook Fallback payment log error:", dbErr.message || dbErr);
              }
            }
          }
        }
      }
    }

    // 2. Handle successful renewal payment charges
    if (eventType === "PAYMENT.SALE.COMPLETED") {
      const subscriptionId = resource.billing_agreement_id; // For recurring payments, billing_agreement_id holds the sub ID
      const saleId = resource.id;

      if (subscriptionId) {
        const existingSubs = await getSecureData(
          "user_subscriptions",
          "WHERE subscription_id = ? LIMIT 1",
          [subscriptionId]
        );

        const subscriptionRow = existingSubs[0] || null;
        if (subscriptionRow && String(subscriptionRow.status).toUpperCase() === "ACTIVE") {
          const resolvedPlans = await getSecureData("subscription_plans", "WHERE plan_key = ? LIMIT 1", [subscriptionRow.plan_key]);
          const resolvedPlan = resolvedPlans[0] || null;
          if (resolvedPlan) {
            const userId = subscriptionRow.user_id;

            // Determine billing period next schedule date
            const cycleDate = resource.create_time ? new Date(resource.create_time) : new Date();
            const nextChargeDate = new Date(cycleDate);
            if (resolvedPlan.billing_interval === "YEAR") {
              nextChargeDate.setFullYear(nextChargeDate.getFullYear() + 1);
            } else {
              nextChargeDate.setMonth(nextChargeDate.getMonth() + 1);
            }

            // Sync subscription next charge date
            await updateData(
              "user_subscriptions",
              { next_charge_date: nextChargeDate, status: "ACTIVE" },
              `WHERE subscription_id = '${subscriptionId}'`
            );

            // Provision cycle
            await startOrActivateUsageCycle({
              userId,
              subscriptionId,
              billingInterval: resolvedPlan.billing_interval,
              nextChargeDate,
              cycleRef: `PAYPAL_SALE_${saleId}`,
            });

            // Grant credits
            await grantMonthlyCreditsForSubscription({
              userId,
              subscriptionId,
              planKey: resolvedPlan.plan_key,
              billingInterval: resolvedPlan.billing_interval,
              subscriptionStartDate: subscriptionRow.start_date,
              cycleDate,
              referenceId: saleId,
              referenceMeta: {
                gateway: "PAYPAL",
                event: eventType,
                amount: resource.amount?.total,
                currency: resource.amount?.currency,
              },
            });

            // Record payment in subscription_payments
            try {
              const amountValue = Number(resource.amount?.total || resolvedPlan.amount || 0);
              const currencyValue = String(resource.amount?.currency || resolvedPlan.currency || "USD").toUpperCase();

              await insertData("subscription_payments", {
                subscription_id: subscriptionId,
                amount: amountValue,
                currency: currencyValue,
                status: "SUCCESS",
                gateway_payment_id: saleId,
                payment_method: "PAYPAL",
                payment_date: resource.create_time ? new Date(resource.create_time) : new Date()
              });
              console.log(`PayPal Sale Completed: Recorded payment for sub ${subscriptionId}, sale ${saleId}`);
            } catch (dbErr) {
              if (dbErr.code === "ER_DUP_ENTRY") {
                console.log(`PayPal payment already recorded for sale: ${saleId}`);
              } else {
                console.error("Error inserting PayPal sale payment:", dbErr.message || dbErr);
              }
            }

            console.log(`PayPal Sale Completed: Granted credits for sub ${subscriptionId}`);
          }
        }
      }
    }

    return res.status(200).send("OK");
  } catch (err) {
    console.error("PayPal webhook error:", err.message || err);
    return res.status(500).send("INTERNAL_SERVER_ERROR");
  }
};

export const createPaypalTopupOrder = async (req, res) => {
  try {
    const {
      packKey,
      customAmountUsd,
      customAmount,
      customCredits,
      redirectPath
    } = req.body;
    const userId = req.user.id;

    const normalizedPackKey = String(packKey || "").trim();
    const normalizedCustomAmount =
      parsePositiveNumber(customAmountUsd) ||
      parsePositiveNumber(customAmount) ||
      null;
    const normalizedCustomCredits = parsePositiveInt(customCredits);
    const usingPackKey = normalizedPackKey.length > 0;
    const usingCustomAmount = Number.isFinite(normalizedCustomAmount);
    const usingCustomCredits = Number.isInteger(normalizedCustomCredits);
    const usingCustomMode = usingCustomAmount || usingCustomCredits;

    if (
      (!usingPackKey && !usingCustomMode) ||
      (usingPackKey && usingCustomMode)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide either packKey or customAmountUsd (customCredits supported)"
      });
    }

    const userRow = await getUserById(userId);
    if (!userRow) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const eligibility = await getTopupEligibilityForUser(userId);
    if (!eligibility.allowed) {
      return res.status(403).json({
        success: false,
        message: eligibility.reason
      });
    }

    let selectedTopup = null;
    const rateUsd = 0.25; // 1 credit = 0.25 USD

    if (usingPackKey) {
      const pack = await getTopupPackByKey(normalizedPackKey);
      if (!pack || Number(pack.is_active || 0) !== 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid or inactive top-up pack"
        });
      }
      if (String(pack.currency).toUpperCase() !== "USD") {
        return res.status(400).json({
          success: false,
          message: "This endpoint only supports USD top-up packs. For INR, use Cashfree."
        });
      }
      selectedTopup = {
        pack_key: pack.pack_key,
        pack_name: pack.pack_name,
        price_usd: Number(pack.price_inr), // price_inr holds the value (e.g. 25.00 for USD pack)
        credits: pack.credits
      };
    } else {
      const customAmountValue = usingCustomAmount
        ? normalizeMoney(normalizedCustomAmount)
        : normalizeMoney(normalizedCustomCredits * rateUsd);

      if (!customAmountValue || customAmountValue <= 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid custom top-up amount"
        });
      }

      const calculatedCredits = customAmountValue / rateUsd;
      const derivedCredits = Math.floor(calculatedCredits + 0.000001);

      if (derivedCredits < 50) {
        return res.status(400).json({
          success: false,
          message: "Minimum 50 credits required for custom USD top-up (at $0.25 per credit, which is $12.50 minimum)."
        });
      }

      selectedTopup = {
        pack_key: "custom_topup_usd",
        pack_name: `Custom Top-Up (${derivedCredits} Credits)`,
        price_usd: customAmountValue,
        credits: derivedCredits
      };
    }

    const safeRedirect = String(redirectPath || "/my-plan");
    const returnUrl = `${API_BASE_URL}/api/payment/paypal/topup-return?redirect=${encodeURIComponent(safeRedirect)}`;
    const cancelUrl = `${API_BASE_URL}/api/payment/paypal/topup-cancel?redirect=${encodeURIComponent(safeRedirect)}`;

    console.log(`Creating PayPal topup order: ${selectedTopup.pack_key} for User: ${userId} Amount: ${selectedTopup.price_usd} USD`);
    const paypalOrder = await createPayPalOrder({
      amount: selectedTopup.price_usd,
      currency: "USD",
      returnUrl,
      cancelUrl,
      userId,
      description: selectedTopup.pack_name
    });

    const approvalLinkObj = (paypalOrder.links || []).find((link) => link.rel === "approve");
    if (!approvalLinkObj) {
      return res.status(500).json({
        success: false,
        message: "Approval link not found in PayPal response"
      });
    }

    // Insert a draft payment log in subscription_payments as PENDING
    await insertData("subscription_payments", {
      subscription_id: `topup_${paypalOrder.id}`,
      amount: selectedTopup.price_usd,
      currency: "USD",
      status: "PENDING",
      gateway_payment_id: paypalOrder.id,
      payment_method: "PAYPAL",
      payment_date: new Date()
    });

    return res.status(200).json({
      success: true,
      approvalUrl: approvalLinkObj.href,
      orderId: paypalOrder.id
    });
  } catch (error) {
    console.error("PayPal create topup order error:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Internal server error during PayPal top-up order creation"
    });
  }
};

export const paypalTopupReturn = async (req, res) => {
  try {
    const orderId = req.query.token;
    const redirectPath = req.query.redirect || "/my-plan";

    if (!orderId) {
      return res.status(400).send("Missing PayPal order token");
    }

    // Capture the payment
    let captureResult;
    try {
      captureResult = await capturePayPalOrder(orderId);
    } catch (err) {
      console.error(`Failed to capture PayPal top-up order ${orderId}:`, err.message);
      return res.status(400).send(`PayPal payment capture failed: ${err.message}`);
    }

    const captureStatus = String(captureResult.status || "").toUpperCase();
    if (captureStatus !== "COMPLETED") {
      return res.status(400).send(`PayPal order capture status is ${captureStatus}, expected COMPLETED`);
    }

    const purchaseUnit = captureResult.purchase_units?.[0];
    const customId = purchaseUnit?.custom_id;
    const userId = Number(customId);
    
    if (!userId) {
      return res.status(400).send("Associated User ID missing in transaction custom ID");
    }

    // Check if the order is already captured in our database to prevent duplicate grants
    const existingPayments = await getSecureData(
      "subscription_payments",
      "WHERE gateway_payment_id = ? LIMIT 1",
      [orderId]
    );

    const paymentRow = existingPayments[0] || null;
    if (paymentRow && paymentRow.status === "SUCCESS") {
      console.log(`PayPal Top-Up order ${orderId} already processed.`);
      const separator = redirectPath.includes("?") ? "&" : "?";
      return res.redirect(`${FRONTEND_BASE_URL}${redirectPath}${separator}payment=success`);
    }

    let packKey = "";
    let creditsToGrant = 0;
    let pricePaid = 0.00;

    if (paymentRow) {
      pricePaid = Number(paymentRow.amount);
      const packRows = await getSecureData(
        "credit_plans",
        "WHERE plan_source_type = 'TOPUP' AND currency = 'USD' AND amount_inr = ? LIMIT 1",
        [pricePaid]
      );
      if (packRows[0]) {
        packKey = packRows[0].credit_plan_key;
        creditsToGrant = packRows[0].credit_points;
      } else {
        const derivedCredits = Math.floor(pricePaid / 0.25 + 0.000001);
        if (derivedCredits >= 50) {
          creditsToGrant = derivedCredits;
          packKey = "custom_topup_usd";
        }
      }
    }

    if (!creditsToGrant) {
      const captureAmount = Number(purchaseUnit?.payments?.captures?.[0]?.amount?.value || 0);
      pricePaid = captureAmount;
      const packRows = await getSecureData(
        "credit_plans",
        "WHERE plan_source_type = 'TOPUP' AND currency = 'USD' AND amount_inr = ? LIMIT 1",
        [captureAmount]
      );
      if (packRows[0]) {
        packKey = packRows[0].credit_plan_key;
        creditsToGrant = packRows[0].credit_points;
      } else {
        const derivedCredits = Math.floor(captureAmount / 0.25 + 0.000001);
        if (derivedCredits >= 50) {
          creditsToGrant = derivedCredits;
          packKey = "custom_topup_usd";
        } else {
          return res.status(400).send("No matching USD top-up plan found for the paid amount");
        }
      }
    }

    // 1. Grant the credits via wallet transaction
    await applyCreditGrant({
      userId,
      credits: creditsToGrant,
      transactionType: "TOPUP",
      sourceKey: packKey || "PAYPAL_TOPUP_FALLBACK",
      currency: "USD",
      amountInr: pricePaid,
      referenceType: "PAYPAL_TOPUP",
      referenceId: orderId,
      metaJson: {
        paypal_order_id: orderId,
        capture_id: purchaseUnit?.payments?.captures?.[0]?.id,
        status: "COMPLETED"
      }
    });

    // 2. Update payment status in database
    if (paymentRow) {
      await updateData(
        "subscription_payments",
        { status: "SUCCESS", payment_date: new Date() },
        `WHERE id = ${paymentRow.id}`
      );
    } else {
      await insertData("subscription_payments", {
        subscription_id: `topup_${orderId}`,
        amount: pricePaid,
        currency: "USD",
        status: "SUCCESS",
        gateway_payment_id: orderId,
        payment_method: "PAYPAL",
        payment_date: new Date()
      });
    }

    console.log(`PayPal Topup Success: Granted ${creditsToGrant} credits to user ${userId} for order ${orderId}`);

    const separator = redirectPath.includes("?") ? "&" : "?";
    const targetUrl = buildFrontendRedirectUrl({ redirectPath: `${redirectPath}${separator}payment=success` });
    return res.redirect(targetUrl);
  } catch (error) {
    console.error("PayPal top-up return redirect error:", error.message || error);
    return res.status(500).send("Internal server error during PayPal top-up verification");
  }
};

export const paypalTopupCancel = async (req, res) => {
  try {
    const redirectPath = req.query.redirect || "/my-plan";
    const separator = redirectPath.includes("?") ? "&" : "?";
    const targetUrl = buildFrontendRedirectUrl({ redirectPath: `${redirectPath}${separator}payment=cancelled` });
    return res.redirect(targetUrl);
  } catch (error) {
    console.error("PayPal top-up cancel redirect error:", error.message || error);
    return res.status(500).send("Internal server error during cancel redirection");
  }
};

export const paypalTopupWebhook = async (req, res) => {
  try {
    const headers = req.headers;
    const rawBody = req.body;

    const isSignatureValid = await verifyPayPalWebhookSignature(headers, rawBody, process.env.PAYPAL_TOPUP_WEBHOOK_ID);
    if (!isSignatureValid) {
      console.warn("PayPal Top-Up Webhook invalid signature detected.");
      return res.status(401).send("INVALID_SIGNATURE");
    }

    const event = typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody;
    const eventType = event.event_type;
    const resource = event.resource;

    console.log(`PayPal Top-Up webhook received. Event: ${eventType}, ID: ${event.id}`);

    if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
      const orderId = resource.supplementary_data?.related_ids?.order_id;
      const customId = resource.custom_id;
      const userId = Number(customId);

      if (orderId && userId) {
        const existingPayments = await getSecureData(
          "subscription_payments",
          "WHERE gateway_payment_id = ? LIMIT 1",
          [orderId]
        );

        const paymentRow = existingPayments[0] || null;
        if (paymentRow && paymentRow.status === "SUCCESS") {
          console.log(`PayPal Top-Up Webhook: order ${orderId} already processed successfully.`);
          return res.status(200).send("OK");
        }

        const captureAmount = Number(resource.amount?.value || 0);
        
        const packRows = await getSecureData(
          "credit_plans",
          "WHERE plan_source_type = 'TOPUP' AND currency = 'USD' AND amount_inr = ? LIMIT 1",
          [captureAmount]
        );
        const pack = packRows[0] || null;
        let creditsToGrant = 0;
        let packKey = "";

        if (pack) {
          creditsToGrant = pack.credit_points;
          packKey = pack.credit_plan_key;
        } else {
          const derivedCredits = Math.floor(captureAmount / 0.25 + 0.000001);
          if (derivedCredits >= 50) {
            creditsToGrant = derivedCredits;
            packKey = "custom_topup_usd";
          }
        }

        if (creditsToGrant) {
          console.log(`PayPal Top-Up Webhook Fallback: Granting ${creditsToGrant} credits to user ${userId} for order ${orderId}`);

          // 1. Grant credits
          await applyCreditGrant({
            userId,
            credits: creditsToGrant,
            transactionType: "TOPUP",
            sourceKey: packKey,
            currency: "USD",
            amountInr: captureAmount,
            referenceType: "PAYPAL_TOPUP",
            referenceId: orderId,
            metaJson: {
              paypal_order_id: orderId,
              capture_id: resource.id,
              status: "COMPLETED",
              event: "PAYPAL_WEBHOOK_FALLBACK"
            }
          });

          // 2. Update payment status in database
          if (paymentRow) {
            await updateData(
              "subscription_payments",
              { status: "SUCCESS", payment_date: new Date() },
              `WHERE id = ${paymentRow.id}`
            );
          } else {
            await insertData("subscription_payments", {
              subscription_id: `topup_${orderId}`,
              amount: captureAmount,
              currency: "USD",
              status: "SUCCESS",
              gateway_payment_id: orderId,
              payment_method: "PAYPAL",
              payment_date: new Date()
            });
          }
        }
      }
    }

    return res.status(200).send("OK");
  } catch (error) {
    console.error("PayPal Top-Up Webhook error:", error.message || error);
    return res.status(500).send("INTERNAL_SERVER_ERROR");
  }
};
