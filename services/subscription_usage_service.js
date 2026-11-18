import db from "../config/db.js";
import { getSecureData, insertData } from "../models/common.js";

const ACTIVE_ACCESS_STATUSES = new Set(["ACTIVE", "BANK_APPROVAL_PENDING"]);
const SAME_CYCLE_TIME_DRIFT_MS = 2 * 24 * 60 * 60 * 1000;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const toDateOrNull = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const normalizeBillingInterval = (value) => {
  const normalized = String(value || "MONTH").toUpperCase();
  return ["DAY", "WEEK", "MONTH", "YEAR"].includes(normalized)
    ? normalized
    : "MONTH";
};

const getUsageCycleInterval = (billingInterval) => {
  const interval = normalizeBillingInterval(billingInterval);

  // Yearly billing should still reset product limits monthly.
  if (interval === "YEAR") {
    return "MONTH";
  }

  return interval;
};

const buildCycleEndDate = ({ billingInterval = "MONTH", cycleStart }) => {
  const interval = normalizeBillingInterval(billingInterval);
  const date = new Date(cycleStart);

  if (interval === "DAY") {
    date.setDate(date.getDate() + 1);
    return date;
  }

  if (interval === "WEEK") {
    date.setDate(date.getDate() + 7);
    return date;
  }

  if (interval === "YEAR") {
    date.setFullYear(date.getFullYear() + 1);
    return date;
  }

  date.setMonth(date.getMonth() + 1);
  return date;
};

const buildCycleRef = ({ cycleEnd, cycleStart, fallbackRef }) => {
  if (cycleEnd) {
    return `END_${new Date(cycleEnd).toISOString().slice(0, 10)}`;
  }

  if (fallbackRef) {
    return String(fallbackRef);
  }

  return `START_${new Date(cycleStart).toISOString()}`;
};

const isSameLogicalCycle = (activeCycleEnd, resolvedCycleEnd) => {
  const activeEnd = toDateOrNull(activeCycleEnd);
  const nextEnd = toDateOrNull(resolvedCycleEnd);

  if (!activeEnd || !nextEnd) {
    return true;
  }

  return Math.abs(nextEnd.getTime() - activeEnd.getTime()) <= SAME_CYCLE_TIME_DRIFT_MS;
};

const getMaxNextChargeGapMs = (usageInterval) => {
  switch (usageInterval) {
    case "DAY":
      return 2 * DAY_IN_MS;
    case "WEEK":
      return 10 * DAY_IN_MS;
    case "YEAR":
      return 400 * DAY_IN_MS;
    case "MONTH":
    default:
      return 45 * DAY_IN_MS;
  }
};

const resolveCycleEndDate = ({ usageInterval, cycleStartDate, nextChargeDate }) => {
  const nextCharge = toDateOrNull(nextChargeDate);

  if (nextCharge) {
    const gapMs = nextCharge.getTime() - cycleStartDate.getTime();
    const maxGapMs = getMaxNextChargeGapMs(usageInterval);

    if (gapMs > 0 && gapMs <= maxGapMs) {
      return nextCharge;
    }
  }

  return buildCycleEndDate({
    billingInterval: usageInterval,
    cycleStart: cycleStartDate,
  });
};

const deactivateOtherCycles = async (userId, keepCycleId = null) => {
  if (keepCycleId) {
    await db.query(
      "UPDATE subscription_usage_cycles SET is_active = 0 WHERE user_id = ? AND is_active = 1 AND id <> ?",
      [userId, keepCycleId],
    );
    return;
  }

  await db.query(
    "UPDATE subscription_usage_cycles SET is_active = 0 WHERE user_id = ? AND is_active = 1",
    [userId],
  );
};

export const hasSubscriptionAccessForUsage = (subscription) => {
  if (!subscription) return false;

  const status = String(subscription.status || "").toUpperCase();
  if (ACTIVE_ACCESS_STATUSES.has(status)) {
    return true;
  }

  if (status !== "CANCELLED") {
    return false;
  }

  const nextChargeDate = toDateOrNull(subscription.next_charge_date);
  return Boolean(nextChargeDate && nextChargeDate.getTime() > Date.now());
};

export const getActiveUsageCycle = async (userId) => {
  const rows = await getSecureData(
    "subscription_usage_cycles",
    "WHERE user_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1",
    [userId],
  );
  return rows[0] || null;
};

export const startOrActivateUsageCycle = async ({
  userId,
  subscriptionId,
  billingInterval,
  nextChargeDate = null,
  cycleStart = new Date(),
  cycleRef = null,
}) => {
  const cycleStartDate = toDateOrNull(cycleStart) || new Date();
  const usageInterval = getUsageCycleInterval(billingInterval);
  const resolvedCycleEnd = resolveCycleEndDate({
    usageInterval,
    cycleStartDate,
    nextChargeDate,
  });
  const resolvedCycleRef = buildCycleRef({
    cycleEnd: resolvedCycleEnd,
    cycleStart: cycleStartDate,
    fallbackRef: cycleRef,
  });

  const existing = await getSecureData(
    "subscription_usage_cycles",
    "WHERE subscription_id = ? AND cycle_ref = ? LIMIT 1",
    [subscriptionId, resolvedCycleRef],
  );

  if (existing.length > 0) {
    const existingRow = existing[0];
    await deactivateOtherCycles(userId, existingRow.id);

    if (Number(existingRow.is_active) !== 1) {
      await db.query(
        "UPDATE subscription_usage_cycles SET is_active = 1 WHERE id = ?",
        [existingRow.id],
      );
    }

    const refreshed = await getSecureData(
      "subscription_usage_cycles",
      "WHERE id = ? LIMIT 1",
      [existingRow.id],
    );
    return refreshed[0] || existingRow;
  }

  const activeForSubscription = await getSecureData(
    "subscription_usage_cycles",
    "WHERE user_id = ? AND subscription_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1",
    [userId, subscriptionId],
  );

  if (
    activeForSubscription.length > 0 &&
    isSameLogicalCycle(activeForSubscription[0]?.cycle_end, resolvedCycleEnd)
  ) {
    const activeRow = activeForSubscription[0];
    await deactivateOtherCycles(userId, activeRow.id);
    await db.query(
      `UPDATE subscription_usage_cycles
       SET billing_interval = ?, cycle_start = ?, cycle_end = ?, cycle_ref = ?, is_active = 1, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        usageInterval,
        cycleStartDate,
        resolvedCycleEnd,
        resolvedCycleRef,
        activeRow.id,
      ],
    );

    const refreshed = await getSecureData(
      "subscription_usage_cycles",
      "WHERE id = ? LIMIT 1",
      [activeRow.id],
    );
    return refreshed[0] || activeRow;
  }

  await deactivateOtherCycles(userId);

  try {
    const insertResult = await insertData("subscription_usage_cycles", {
      user_id: userId,
      subscription_id: subscriptionId,
      billing_interval: usageInterval,
      cycle_ref: resolvedCycleRef,
      cycle_start: cycleStartDate,
      cycle_end: resolvedCycleEnd,
      projects_used: 0,
      templates_used: 0,
      is_active: 1,
    });

    await deactivateOtherCycles(userId, insertResult.insertId);

    const rows = await getSecureData(
      "subscription_usage_cycles",
      "WHERE id = ? LIMIT 1",
      [insertResult.insertId],
    );
    return rows[0] || null;
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      const rows = await getSecureData(
        "subscription_usage_cycles",
        "WHERE subscription_id = ? AND cycle_ref = ? LIMIT 1",
        [subscriptionId, resolvedCycleRef],
      );
      if (rows.length > 0) {
        await deactivateOtherCycles(userId, rows[0].id);
        return rows[0];
      }
    }
    throw error;
  }
};

export const ensureActiveUsageCycle = async ({
  userId,
  subscriptionId,
  billingInterval,
  nextChargeDate = null,
}) => {
  const activeCycle = await getActiveUsageCycle(userId);
  const now = Date.now();

  if (activeCycle) {
    const cycleEnd = toDateOrNull(activeCycle.cycle_end);
    const isNotExpired = !cycleEnd || cycleEnd.getTime() > now;
    const isSameSubscription = activeCycle.subscription_id === subscriptionId;

    if (isSameSubscription && isNotExpired) {
      return activeCycle;
    }

    await db.query(
      "UPDATE subscription_usage_cycles SET is_active = 0 WHERE id = ?",
      [activeCycle.id],
    );
  }

  return startOrActivateUsageCycle({
    userId,
    subscriptionId,
    billingInterval,
    nextChargeDate,
  });
};

export const incrementUsageCounter = async ({ cycleId, counter }) => {
  if (!["projects_used", "templates_used"].includes(counter)) {
    throw new Error("Invalid usage counter");
  }

  await db.query(
    `UPDATE subscription_usage_cycles
     SET ${counter} = ${counter} + 1, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND is_active = 1`,
    [cycleId],
  );
};
