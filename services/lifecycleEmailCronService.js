import db from "../config/db.js";
import {
  sendFreeCredits1HrEmail,
  sendCreditsReminder24HrEmail,
  sendDownloadReminderEmail,
  sendDeploymentReminderEmail,
  sendUserInactive7DaysEmail
} from "../utils/emailService.js";

/**
 * 1. Free Credits 1-Hour Nudge Cron
 * Checks users who registered >= 1 hour ago and have NOT created any projects yet.
 */
export async function runFreeCredits1HrCron() {
  try {
    const users = await db.query(`
      SELECT u.id, u.name, u.email
      FROM tbl_users u
      LEFT JOIN tbl_clientlnqueries q ON q.userId = u.id
      LEFT JOIN user_email_logs el ON el.user_id = u.id AND el.email_type = 'FREE_CREDITS_1H'
      WHERE u.createdAt <= (NOW() - INTERVAL 1 HOUR)
        AND u.createdAt >= (NOW() - INTERVAL 24 HOUR)
        AND q.id IS NULL
        AND el.id IS NULL
        AND u.email IS NOT NULL
        AND u.email != ''
      GROUP BY u.id
      LIMIT 50
    `);

    if (users && users.length > 0) {
      console.log(`[Lifecycle Cron] Found ${users.length} users eligible for 1-Hour Free Credits nudge.`);
      for (const user of users) {
        await sendFreeCredits1HrEmail(user);
      }
    }
  } catch (error) {
    console.error("[Lifecycle Cron Error] runFreeCredits1HrCron failed:", error.message || error);
  }
}

/**
 * 2. Credits Reminder 24-Hour Nudge Cron
 * Checks users who registered >= 24 hours ago and have NOT created any projects yet.
 */
export async function runCreditsReminder24HrCron() {
  try {
    const users = await db.query(`
      SELECT u.id, u.name, u.email
      FROM tbl_users u
      LEFT JOIN tbl_clientlnqueries q ON q.userId = u.id
      LEFT JOIN user_email_logs el ON el.user_id = u.id AND el.email_type = 'CREDITS_REMINDER_24H'
      WHERE u.createdAt <= (NOW() - INTERVAL 24 HOUR)
        AND u.createdAt >= (NOW() - INTERVAL 7 DAY)
        AND q.id IS NULL
        AND el.id IS NULL
        AND u.email IS NOT NULL
        AND u.email != ''
      GROUP BY u.id
      LIMIT 50
    `);

    if (users && users.length > 0) {
      console.log(`[Lifecycle Cron] Found ${users.length} users eligible for 24-Hour Credits reminder.`);
      for (const user of users) {
        await sendCreditsReminder24HrEmail(user);
      }
    }
  } catch (error) {
    console.error("[Lifecycle Cron Error] runCreditsReminder24HrCron failed:", error.message || error);
  }
}

/**
 * 3. Download Reminder Cron
 * Projects built >= 6 hours ago.
 */
export async function runDownloadReminderCron() {
  try {
    const projects = await db.query(`
      SELECT q.public_id AS inquiry_id, q.userId AS user_id, q.clientProjectName AS projectName, u.name, u.email
      FROM tbl_clientlnqueries q
      JOIN tbl_users u ON u.id = q.userId
      LEFT JOIN user_email_logs el ON el.user_id = q.userId 
        AND el.email_type = 'DOWNLOAD_REMINDER' 
        AND el.reference_id = q.public_id COLLATE utf8mb4_unicode_ci
      WHERE q.createdAt <= (NOW() - INTERVAL 6 HOUR)
        AND q.createdAt >= (NOW() - INTERVAL 48 HOUR)
        AND el.id IS NULL
        AND u.email IS NOT NULL
      LIMIT 30
    `);

    if (projects && projects.length > 0) {
      console.log(`[Lifecycle Cron] Found ${projects.length} projects eligible for Download Reminder.`);
      for (const p of projects) {
        await sendDownloadReminderEmail(
          { id: p.user_id, name: p.name, email: p.email },
          { inquiryId: p.inquiry_id, projectName: p.projectName }
        );
      }
    }
  } catch (error) {
    console.error("[Lifecycle Cron Error] runDownloadReminderCron failed:", error.message || error);
  }
}

/**
 * 4. Deployment Reminder Cron
 * Projects created >= 24 hours ago but not yet deployed.
 */
export async function runDeploymentReminderCron() {
  try {
    const projects = await db.query(`
      SELECT q.public_id AS inquiry_id, q.userId AS user_id, q.clientProjectName AS projectName, u.name, u.email
      FROM tbl_clientlnqueries q
      JOIN tbl_users u ON u.id = q.userId
      LEFT JOIN user_email_logs el ON el.user_id = q.userId 
        AND el.email_type = 'DEPLOY_REMINDER' 
        AND el.reference_id = q.public_id COLLATE utf8mb4_unicode_ci
      WHERE q.createdAt <= (NOW() - INTERVAL 24 HOUR)
        AND q.createdAt >= (NOW() - INTERVAL 7 DAY)
        AND COALESCE(q.project_deployed, 0) = 0
        AND el.id IS NULL
        AND u.email IS NOT NULL
      LIMIT 30
    `);

    if (projects && projects.length > 0) {
      console.log(`[Lifecycle Cron] Found ${projects.length} projects eligible for Deployment Reminder.`);
      for (const p of projects) {
        await sendDeploymentReminderEmail(
          { id: p.user_id, name: p.name, email: p.email },
          { inquiryId: p.inquiry_id, projectName: p.projectName }
        );
      }
    }
  } catch (error) {
    console.error("[Lifecycle Cron Error] runDeploymentReminderCron failed:", error.message || error);
  }
}

/**
 * 5. 7-Day Inactivity Re-engagement Cron
 * Users with no login or project activity for >= 7 days.
 */
export async function runUserInactive7DaysCron() {
  try {
    const users = await db.query(`
      SELECT u.id, u.name, u.email
      FROM tbl_users u
      LEFT JOIN user_email_logs el ON el.user_id = u.id AND el.email_type = 'INACTIVE_7D'
      WHERE u.updatedAt <= (NOW() - INTERVAL 7 DAY)
        AND el.id IS NULL
        AND u.email IS NOT NULL
        AND u.email != ''
      LIMIT 50
    `);

    if (users && users.length > 0) {
      console.log(`[Lifecycle Cron] Found ${users.length} users eligible for 7-Day Inactivity reminder.`);
      for (const user of users) {
        await sendUserInactive7DaysEmail(user);
      }
    }
  } catch (error) {
    console.error("[Lifecycle Cron Error] runUserInactive7DaysCron failed:", error.message || error);
  }
}
