import dotenv from "dotenv";
import Msg from "../utils/message.js";
import baseurl from "../config/path.js";
import path from "path";
import handlebars from "handlebars";
import fs from "fs/promises";
import localStorage from "localStorage";
import bcrypt from "bcrypt";
import dns from "dns/promises";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

import {
  sendEmail,
  sendForgotPasswordEmail,
  sendAdminNewUserEmail,
  sendWelcomeEmail,
  sendBuildcardDraftEmail,
  sendUserInactiveReminderEmail,
  sendFreeCreditsReminderEmail,
  sendCustomDomainDeploymentEmails,
  sendProjectCallbackAdminEmail,
} from "../utils/emailService.js";
import { handleError, handleSuccess } from "../utils/responseHandler.js";
import nodemailer from "nodemailer";
import hbs from "nodemailer-express-handlebars";
import axios from "axios";
dotenv.config();
import { fileURLToPath } from "url";
import paypal from "@paypal/checkout-server-sdk";
import admin from "../firebase.js";
import jwt from "jsonwebtoken";
import db from "../config/db.js";
import { insertUserFeedback } from "../models/user.model.js";
import { OAuth2Client } from "google-auth-library";
const google_client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
import OpenAI from "openai";
const openaiClient = new OpenAI({ apiKey: process.env.OPENAI_KEY });
import { customAlphabet } from "nanoid";
const nanoid = customAlphabet("abcdefghijklmnopqrstuvwxyz0123456789", 6);

import crypto from "crypto";

import {
  isUsersExistsOrNot,
  userRegistration,
  updateUserToken,
  fetchUsersByToken,
  updateUserPassword,
  fetchUsersById,
  changePassword,
  fetchProjectDeatils,
  insertFreeDemo,
  fetchUsersFreeDemo,
  insertTellaboutUs,
  fetchUsersFreeDemoByid,
  getUserTemplatesByInquiry,
  fetchProjectFeaturesDeatils,
  fetchFeaturesAndSubFeatures,
  countProductSubFeatures,
  addClientsQuries,
  insertClientInquries,
  fetchClientsInquriesById,
  insertClientInstallmentPlan,
  fetchSubfeaturesProjects,
  fetchAllProjectsClientId,
  getUserSubscriptionPlan,
  getLatestPayment,
  getTemplateByPublicId,
  getUserProjectCountDeployedCount,
  getUserDetails,
  fetchProjectSubfeaturesCount,
  insert_user_design,
  getAllfeatureSubfeatures,
  fetchProjectsFeaturesSubfeatures,
  isUsersExistsBoth,
  inserUpdateCurrencyRate,
  fetchCartItems,
  insert_project_layout,
  findLatestCustomizationConversationByInquiryIds,
  getUserSubscription,
} from "../models/user.model.js";

import * as userModel from "../models/user.model.js";

import * as userService from "../services/users/users.service.js";

import {
  getData,
  insertData,
  getSelectedColumn,
  updateData,
  deleteData,
  getSecureData,
  getSecureSelectedColumn,
  updateSecureData,
  deleteSecureData,
} from "../models/common.js";
import {
  randomStringAsBase64Url,
  authenticateUser,
  generateToken,
  authenticateUserBoth,
  hashPassword,
  sendHtmlResponse,
  comparePassword,
  sendOtp,
} from "../utils/user_helper.js";
import {
  ensureCreditWalletForUser,
  getCreditBalanceByUserId,
  getCreditHistoryByUserId,
  getCreditActionCost,
  debitUserCredits,
} from "../services/credit_wallet_service.js";
import { findAnyActiveProjectGenerationJobByUser } from "../models/projectGenerationJob.model.js";

// ---------------------------------using paypal------------------------------------

const environment = new paypal.core.SandboxEnvironment(
  process.env.PAYPAL_CLIENT_ID,
  process.env.PAYPAL_SECRET,
);

const client = new paypal.core.PayPalHttpClient(environment);

// --------------------------using razar pay---------------------------------------

import Razorpay from "razorpay";
import { platform } from "os";
import { get } from "http";
import { error } from "console";
import messages from "../utils/message.js";

dotenv.config();

const JWT_SECRET = process.env.AUTH_SECRETKEY;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const templatePath = path.join(__dirname, "..", "views");
const transporter = nodemailer.createTransport({
  service: process.env.SMTP_HOST,
  port: 465, // SSL port
  secure: true, // true because using port 465
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS, // replace with the actual password
  },
});

function cosineSimilarity(vecA, vecB) {
  let dot = 0.0;
  let normA = 0.0;
  let normB = 0.0;

  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function assetUrl(assetPath) {
  return `${process.env.BASE_URL.replace(/\/+$/, "")}/${assetPath.replace(/^\/+/, "")}`;
}

handlebars.registerHelper("calcTotal", function (a, b) {
  const total = (parseFloat(a) || 0) + (parseFloat(b) || 0);
  return total.toFixed(2);
});

transporter.use(
  "compile",
  hbs({
    viewEngine: {
      extname: ".hbs",
      layoutsDir: templatePath,
      defaultLayout: false,
    },
    viewPath: templatePath,
    extName: ".hbs",
  }),
);

const razorpayInstance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

export default razorpayInstance;

const FREE_PLAN_KEY = "free_plan";
const APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys";
const SOCIAL_PLACEHOLDER_EMAIL_SUFFIXES = ["@facebook.local", "@apple.local"];

let appleKeysCache = {
  keys: [],
  expiresAt: 0,
};

const resolveCreditGrantInterval = ({
  creditPlanGrantCycle,
  fallbackInterval = "MONTH",
}) => {
  const grantCycle = String(creditPlanGrantCycle || "").toUpperCase();
  if (grantCycle === "YEARLY" || grantCycle === "YEAR") return "YEAR";
  if (
    grantCycle === "QUARTERLY" ||
    grantCycle === "QUARTER" ||
    grantCycle === "3_MONTHS"
  ) {
    return "QUARTER";
  }
  if (grantCycle === "MONTHLY" || grantCycle === "MONTH") return "MONTH";
  const fallback = String(fallbackInterval || "MONTH").toUpperCase();
  if (
    fallback === "QUARTER" ||
    fallback === "QUARTERLY" ||
    fallback === "3_MONTHS"
  ) {
    return "QUARTER";
  }
  if (fallback === "YEAR" || fallback === "YEARLY") return "YEAR";
  return fallback || "MONTH";
};

const ensureFreePlanSubscription = async (userId) => {
  try {
    const existingSubscriptions = await getSecureData(
      "user_subscriptions",
      "WHERE user_id = ? LIMIT 1",
      [userId],
    );

    if (existingSubscriptions.length > 0) {
      return;
    }

    const [freePlan] = await getSecureData(
      "subscription_plans",
      "WHERE plan_key = ? AND is_active = 1 LIMIT 1",
      [FREE_PLAN_KEY],
    );

    if (!freePlan) {
      return;
    }

    await insertData("user_subscriptions", {
      user_id: userId,
      subscription_id: `free_${Date.now()}_${userId}`,
      plan_key: FREE_PLAN_KEY,
      plan_type: freePlan.plan_type || "FREE",
      status: "ACTIVE",
      is_intro: 0,
      start_date: new Date(),
      next_charge_date: null,
    });
  } catch (error) {
    throw new Error(
      `Failed to ensure free plan subscription: ${error.message || error}`,
    );
  }
};

const isPlaceholderSocialEmail = (email = "") => {
  return SOCIAL_PLACEHOLDER_EMAIL_SUFFIXES.some((suffix) =>
    email.endsWith(suffix),
  );
};

const getAppleDisplayName = (requestBody = {}, verifiedPayload = {}) => {
  const userName = requestBody?.user?.name || {};
  const firstName = userName.firstName || "";
  const lastName = userName.lastName || "";
  const composedName = `${firstName} ${lastName}`.trim();

  if (requestBody?.name) {
    return requestBody.name;
  }

  if (composedName) {
    return composedName;
  }

  if (verifiedPayload?.email) {
    return verifiedPayload.email.split("@")[0];
  }

  return "Apple User";
};

const fetchAppleJwks = async () => {
  const now = Date.now();
  if (appleKeysCache.keys.length > 0 && appleKeysCache.expiresAt > now) {
    return appleKeysCache.keys;
  }

  const { data } = await axios.get(APPLE_JWKS_URL, { timeout: 10000 });
  const keys = Array.isArray(data?.keys) ? data.keys : [];

  appleKeysCache = {
    keys,
    expiresAt: now + 10 * 60 * 1000,
  };

  return keys;
};

const getApplePublicKeyByKid = async (kid) => {
  let keys = await fetchAppleJwks();
  let jwk = keys.find((key) => key.kid === kid);

  if (!jwk) {
    appleKeysCache = { keys: [], expiresAt: 0 };
    keys = await fetchAppleJwks();
    jwk = keys.find((key) => key.kid === kid);
  }

  if (!jwk) {
    throw new Error("Apple public key not found for token kid");
  }

  return crypto.createPublicKey({
    key: jwk,
    format: "jwk",
  });
};

const upsertSocialUserAndIssueToken = async ({
  provider,
  email,
  name,
  signupType,
}) => {
  const existingUsers = await getSecureData(
    "tbl_users",
    "WHERE email = ? LIMIT 1",
    [email],
  );

  let userId = null;

  if (existingUsers.length > 0) {
    userId = existingUsers[0].id;
    await updateSecureData(
      "tbl_users",
      { auth_provider: provider, is_email_verified: 1, verified: 1 },
      "WHERE id = ?",
      [userId],
    );
  } else {
    const newUser = {
      name,
      email,
      password: null,
      auth_provider: provider,
      is_email_verified: 1,
      verified: 1,
    };
    const insertResult = await insertData("tbl_users", newUser);
    userId = insertResult.insertId;

    const userData = {
      name,
      email,
      signup_type: signupType,
      createdAt: new Date(),
    };

    if (!isPlaceholderSocialEmail(email)) {
      sendAdminNewUserEmail(userData);
      sendWelcomeEmail(userData);
    }
  }

  const updatedUserRows = await getSecureData(
    "tbl_users",
    "WHERE id = ? LIMIT 1",
    [userId],
  );
  const user = updatedUserRows[0];

  await ensureFreePlanSubscription(user.id);
  await ensureCreditWalletForUser(user.id, { grantSignupBonus: true });

  const token = generateToken(user);
  return { token, user };
};

const getDeletePermissionForUser = async (userId) => {
  try {
    const [subscription] = await getUserSubscription(userId);

    if (subscription && Number(subscription.can_delete) === 1) {
      return {
        allowed: true,
        plan: subscription.plan_name || subscription.plan_key,
      };
    }

    if (subscription && Number(subscription.can_delete) !== 1) {
      return {
        allowed: false,
        plan: subscription.plan_name || subscription.plan_key,
      };
    }

    const freePlanRows = await db.query(
      `SELECT
        sp.plan_name,
        COALESCE(cp.can_delete, 0) AS plan_can_delete
      FROM subscription_plans sp
      LEFT JOIN credit_plans cp
        ON cp.subscription_plan_id = sp.id
       AND cp.plan_source_type = 'SUBSCRIPTION'
       AND cp.is_active = 1
      WHERE sp.plan_key = ? AND sp.is_active = 1
      LIMIT 1`,
      [FREE_PLAN_KEY],
    );
    const freePlan = freePlanRows[0] || null;

    return {
      allowed: Number(freePlan?.plan_can_delete || 0) === 1,
      plan: freePlan?.plan_name || "Free Plan",
    };
  } catch (error) {
    throw new Error(
      `Failed to evaluate delete permission: ${error.message || error}`,
    );
  }
};

const parsePositiveIntWithBounds = (value, { min = 1, max = 100 } = {}) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed)) {
    return null;
  }
  return Math.min(Math.max(parsed, min), max);
};

export const userSignUp = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return handleError(res, 400, "Missing required fields");
    }

    const hash = await hashPassword(password);

    // Check if user already exists
    const result = await isUsersExistsOrNot(email);

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    if (result.length > 0) {
      const user = result[0];

      if (user.verified === 1) {
        // Already verified
        return handleError(res, 400, Msg.emailAlreadyExists, []);
      } else {
        // Not verified → update OTP and resend
        await updateData(
          "tbl_users",
          { otp, password: hash },
          `WHERE email ='${email}'`,
        );

        await sendEmail(email, otp);
        return handleSuccess(res, 200, Msg.otpSent, { userId: user.id });
      }
    } else {
      // New user → insert
      const userObj = {
        email,
        password: hash,
        otp,
        verified: 0,
      };

      let userSign = await userRegistration(userObj);

      await sendEmail(email, otp);

      return handleSuccess(res, 200, Msg.otpSent, {
        userId: userSign.insertedId,
      });
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const userSignUpPhoneNumber = async (req, res) => {
  try {
    const { phoneNumber, country_code, password } = req.body;

    if (!phoneNumber || !country_code || !password) {
      return handleError(res, 400, "Missing required fields");
    }

    const hash = await hashPassword(password);

    // Generate OTP once
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Check if user exists
    const result = await getSelectedColumn(
      "phoneNumber, verified",
      "tbl_users",
      `WHERE phoneNumber = '${phoneNumber}'`,
    );

    if (result.length > 0) {
      if (result[0].verified == 1) {
        return handleError(res, 400, Msg.mobileNumberExists, []);
      } else {
        await updateData(
          "tbl_users",
          { otp },
          `WHERE phoneNumber = '${phoneNumber}'`,
        );
      }
    } else {
      await insertData("tbl_users", {
        phoneNumber,
        otp,
        password: hash,
        country_code,
      });
    }

    // Send OTP
    const resultOtp = await sendOtp(phoneNumber, country_code, otp);

    return handleSuccess(res, 200, Msg.otpSent, { success: true });
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const googleLogin = async (req, res) => {
  try {
    const { credential } = req.body; // 👈 from frontend (Google Sign-In response)

    if (!credential) {
      return res
        .status(400)
        .json({ success: false, message: "Missing credential" });
    }

    // ✅ 1. Verify Google token directly
    const ticket = await google_client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    const email = payload.email;
    const name = payload.name || "";
    const picture = payload.picture;
    // 2. Check if user exists in DB
    const getUser = await getData("tbl_users", `WHERE email = '${email}'`);
    let user;

    if (getUser.length > 0) {
      // ✅ User exists already (local or google), just reuse account
      user = getUser[0];
      await updateData(
        "tbl_users",
        { auth_provider: "google", is_email_verified: 1 },
        `WHERE id = ${user.id}`,
      );
    } else {
      // 3. Insert new Google user
      const newUser = {
        name,
        email,
        password: null,
        auth_provider: "google",
        is_email_verified: 1,
        verified: 1,
      };
      const insertResult = await insertData("tbl_users", newUser);
      user = { id: insertResult.insertId, ...newUser };
      const userData = {
        name,
        email,
        signup_type: "Google Signup",
        createdAt: new Date(),
      };
      sendAdminNewUserEmail(userData);
      const newUserMail = sendWelcomeEmail(userData);
    }
    const getUpdatedUser = await getData(
      "tbl_users",
      `WHERE email = '${email}'`,
    );

    await ensureFreePlanSubscription(getUpdatedUser[0].id);
    await ensureCreditWalletForUser(getUpdatedUser[0].id, {
      grantSignupBonus: true,
    });

    // 4. Generate JWT
    const jwt_token = generateToken(user);

    // 5. Send response
    return handleSuccess(res, 200, Msg.loginSuccess, {
      token: jwt_token,
      user: getUpdatedUser[0],
    });
  } catch (err) {
    console.log(err);
    res
      .status(401)
      .json({ message: "Invalid Firebase token", error: err.message });
  }
};

export const facebookLogin = async (req, res) => {
  try {
    const { accessToken } = req.body;

    if (!accessToken) {
      return handleError(res, 400, "Missing Facebook access token");
    }

    if (!process.env.FACEBOOK_APP_ID || !process.env.FACEBOOK_APP_SECRET) {
      return handleError(
        res,
        500,
        "Facebook login is not configured on server",
      );
    }

    const appAccessToken = `${process.env.FACEBOOK_APP_ID}|${process.env.FACEBOOK_APP_SECRET}`;

    const debugResponse = await axios.get(
      "https://graph.facebook.com/debug_token",
      {
        params: {
          input_token: accessToken,
          access_token: appAccessToken,
        },
        timeout: 10000,
      },
    );

    const debugTokenData = debugResponse?.data?.data;
    const isValidToken = Boolean(debugTokenData?.is_valid);
    const isAppMatch =
      String(debugTokenData?.app_id) === String(process.env.FACEBOOK_APP_ID);

    if (!isValidToken || !isAppMatch) {
      return handleError(res, 401, "Invalid Facebook token");
    }

    const profileResponse = await axios.get("https://graph.facebook.com/me", {
      params: {
        fields: "id,name,email,picture",
        access_token: accessToken,
      },
      timeout: 10000,
    });

    const profile = profileResponse?.data || {};

    if (!profile?.id) {
      return handleError(res, 401, "Invalid Facebook profile data");
    }

    const email = profile.email || `facebook_${profile.id}@facebook.local`;
    const name = profile.name || "Facebook User";

    const loginData = await upsertSocialUserAndIssueToken({
      provider: "facebook",
      email,
      name,
      signupType: "Facebook Signup",
    });

    return handleSuccess(res, 200, Msg.loginSuccess, {
      token: loginData.token,
      user: loginData.user,
    });
  } catch (err) {
    console.log("facebookLogin error:", err?.response?.data || err);
    return handleError(res, 401, "Invalid Facebook token");
  }
};

export const appleLogin = async (req, res) => {
  try {
    const identityToken =
      req.body?.identityToken || req.body?.idToken || req.body?.token;

    if (!identityToken) {
      return handleError(res, 400, "Missing Apple identity token");
    }

    if (!process.env.APPLE_CLIENT_ID) {
      return handleError(res, 500, "Apple login is not configured on server");
    }

    const decodedToken = jwt.decode(identityToken, { complete: true });
    const tokenHeader = decodedToken?.header || {};

    if (!tokenHeader?.kid) {
      return handleError(res, 401, "Invalid Apple token header");
    }

    const applePublicKey = await getApplePublicKeyByKid(tokenHeader.kid);
    const verifiedPayload = jwt.verify(identityToken, applePublicKey, {
      algorithms: ["RS256"],
      issuer: "https://appleid.apple.com",
      audience: process.env.APPLE_CLIENT_ID,
    });

    if (!verifiedPayload?.sub) {
      return handleError(res, 401, "Invalid Apple token payload");
    }
    console.log(verifiedPayload, "verifyPayload------------------->>>>>");
    const emailFromPayload = verifiedPayload.email;
    const emailFromBody = req.body?.email || req.body?.user?.email;
    const email =
      emailFromPayload ||
      emailFromBody ||
      `apple_${verifiedPayload.sub}@apple.local`;

    const name = getAppleDisplayName(req.body, verifiedPayload);

    const loginData = await upsertSocialUserAndIssueToken({
      provider: "apple",
      email,
      name,
      signupType: "Apple Signup",
    });

    return handleSuccess(res, 200, Msg.loginSuccess, {
      token: loginData.token,
      user: loginData.user,
    });
  } catch (err) {
    console.log("appleLogin error:", err?.message || err);
    return handleError(res, 401, "Invalid Apple token");
  }
};

// Send OTP
export const sendOtpNumber = async (req, res) => {
  try {
    const { phoneNumber, country_code } = req.body;
    if ((!phoneNumber, !country_code)) {
      return handleError(res, 400, "Phone number is required");
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const verification = await sendOtp(phoneNumber, country_code, otp);

    const result = await getSelectedColumn(
      "otp",
      "tbl_users",
      `WHERE phoneNumber = '${phoneNumber}'`,
    );
    if (result.length > 0) {
      await updateData(
        "tbl_users",
        { otp: otp },
        `WHERE phoneNumber = '${phoneNumber}' AND country_code = '${country_code}'`,
      );
    } else {
      await insertData("tbl_users", {
        phoneNumber: phoneNumber,
        otp: otp,
        country_code: country_code,
      });
      const userData = {
        name: result[0].name,
        email: result[0].email,
        phone: result[0].country_code + result[0].phoneNumber,
        signup_type: "Mobile Number OTP",
        is_email_verified: 1,
        createdAt: new Date(),
      };

      sendAdminNewUserEmail(userData);
    }

    return handleSuccess(res, 200, Msg.otpSent, verification);
  } catch (error) {
    console.log(error);
    res.json({
      success: false,
      message: "Service unavailable, please try another method",
    });
  }
};

export const sendOtpNumberProfile = async (req, res) => {
  try {
    const { phoneNumber, country_code } = req.body;
    const { id } = req.user;

    if (!phoneNumber || !country_code) {
      return handleError(
        res,
        400,
        "Phone number and country code are required",
      );
    }

    const formattedPhoneNumber = phoneNumber.startsWith("+")
      ? phoneNumber
      : `+${country_code}${phoneNumber}`;

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    const existingUser = await getData(
      "tbl_users",
      `WHERE phoneNumber = '${phoneNumber}' AND country_code = '${country_code}' AND id != '${id}' AND is_phone_verified = 1 `,
    );

    if (existingUser.length > 0) {
      return handleError(
        res,
        400,
        "Phone number is already registered with another account",
      );
    }

    const result = await getData("tbl_users", `WHERE id = '${id}'`);
    if (result.length === 0) {
      return handleError(res, 400, Msg.userNotFound);
    }

    const verification = await sendOtp(phoneNumber, country_code, otp);

    await updateData(
      "tbl_users",
      { otp, phoneNumber, country_code },
      `WHERE id = '${id}'`,
    );

    return handleSuccess(res, 200, Msg.otpSent, verification);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, "Service unavailable, please try again later");
  }
};
export const verifyOtpNumberProfile = async (req, res) => {
  try {
    const { otp } = req.body;
    const { id } = req.user;

    if (!otp) {
      return handleError(res, 400, "OTP is required");
    }

    // Fetch user by id
    const result = await getData("tbl_users", `WHERE id = '${id}'`);

    if (result.length === 0) {
      return handleError(res, 404, Msg.userNotFound);
    }

    const user = result[0];

    // Compare OTP
    if (user.otp != otp) {
      return handleError(res, 400, "Invalid OTP");
    }

    // Update user -> set verified and clear OTP
    await updateData(
      "tbl_users",
      { is_phone_verified: 1, otp: null },
      `WHERE id = '${id}'`,
    );

    return handleSuccess(res, 200, "Phone number verified successfully", {
      phoneNumber: user.phoneNumber,
      country_code: user.country_code,
    });
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { phoneNumber, otp } = req.body;
    const result = await getData(
      "tbl_users",
      `WHERE phoneNumber = '${phoneNumber}'`,
    );
    if (result.length > 0) {
      if (result[0].otp == otp) {
        await updateData(
          "tbl_users",
          { otp: null, verified: 1, is_phone_verified: 1 },
          `WHERE phoneNumber = '${phoneNumber}'`,
        );
        await ensureFreePlanSubscription(result[0].id);
        await ensureCreditWalletForUser(result[0].id, {
          grantSignupBonus: true,
        });
        const jwt_token = generateToken(result[0]);

        // return handleSuccess(res, 200, Msg.otpVerified, result);
        return handleSuccess(res, 200, "Mobile Number Verified Successfully", {
          token: jwt_token,
          user: result[0],
        });
      } else {
        return handleError(res, 400, Msg.invalidOtp);
      }
    } else {
      return handleError(res, 400, Msg.userNotFound);
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};
export const verifyEmailOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;
    const result = await getSelectedColumn(
      "id,otp,name,email,country_code,phoneNumber",
      "tbl_users",
      `WHERE email = '${email}'`,
    );

    if (result.length > 0) {
      if (result[0].otp == otp) {
        await updateData(
          "tbl_users",
          { otp: null, verified: 1, is_email_verified: 1 },
          `WHERE email = '${email}'`,
        );
        await ensureFreePlanSubscription(result[0].id);
        await ensureCreditWalletForUser(result[0].id, {
          grantSignupBonus: true,
        });
        const userData = {
          name: result[0].name,
          email: result[0].email,
          phone: result[0].country_code + result[0].phoneNumber,
          createdAt: new Date(),
          signup_type: "email",
        };

        sendAdminNewUserEmail(userData);
        const newUserMail = sendWelcomeEmail(userData);
        return handleSuccess(res, 200, Msg.otpVerified, result);
      } else {
        return handleError(res, 400, Msg.invalidOtp);
      }
    } else {
      return handleError(res, 400, Msg.userNotFound);
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const userSignIn = async (req, res) => {
  try {
    const { emailOrPhone, password } = req.body;

    const userData = await isUsersExistsBoth(emailOrPhone);

    return authenticateUserBoth(res, emailOrPhone, password, userData);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const sendProfileOTPEmail = async (req, res) => {
  try {
    const { email } = req.body;
    const { id } = req.user;

    if (!email) {
      return handleError(res, 400, "Missing required fields");
    }

    const getUser = getSelectedColumn(
      "email",
      "tbl_users",
      `WHERE id = '${id}'`,
    );
    if (getUser.length === 0) {
      return handleError(res, 400, "User not found");
    }
    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Not verified → update OTP and resend
    await updateData("tbl_users", { otp, email }, `WHERE id ='${id}'`);

    await sendEmail(email, otp);
    return handleSuccess(res, 200, Msg.otpSent, { userId: "" });
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const data = await isUsersExistsOrNot(email);
    if (data.length > 0) {
      const genToken = await randomStringAsBase64Url(20);
      await updateUserToken(genToken, email);
      const result = await isUsersExistsOrNot(email);
      let token = result[0].genToken;
      if (!result.error) {
        const resetLink = `${baseurl}/api/user/verifyPassword?token=${encodeURIComponent(token)}`;
        const context = {
          href_url: resetLink,
          msg: Msg.passwordResetLink,
        };
        const projectRoot = path.resolve(__dirname, "../");
        const emailTemplatePath = path.join(
          projectRoot,
          "views",
          "forget_template.handlebars",
        );
        const templateSource = await fs.readFile(emailTemplatePath, "utf-8");
        const template = handlebars.compile(templateSource);
        const emailHtml = template(context);
        const emailOptions = {
          to: email,
          subject: Msg.passwordResetSubject,
          html: emailHtml,
        };
        await sendForgotPasswordEmail(emailOptions);
        return handleSuccess(
          res,
          200,
          `${Msg.passwordResetLinkSentSuccesfully} ${email}.`,
        );
      }
    } else {
      return handleError(res, 400, Msg.emailNotFound, []);
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const verifyPassword = async (req, res) => {
  try {
    const id = req.query.token;
    if (!id) {
      return res.status(400).send(Msg.invalidLink);
    } else {
      const result = await fetchUsersByToken(id);

      const token = result[0]?.genToken;
      if (result.length !== 0) {
        localStorage.setItem("vertoken", JSON.stringify(token));
        res.render(path.join(__dirname, "../views/", "forgotPassword.ejs"), {
          msg: "",
        });
      } else {
        res.render(path.join(__dirname, "../views/", "forgotPassword.ejs"), {
          msg: "",
        });
      }
    }
  } catch (err) {
    console.log(err);
    return sendHtmlResponse(res, 404, Msg.pageNotFound);
  }
};

export const changeForgotPassword = async (req, res) => {
  try {
    const { password, confirm_password } = req.body;
    const token = JSON.parse(localStorage.getItem("vertoken"));
    if (password == confirm_password) {
      const data = await fetchUsersByToken(token);
      if (data.length !== 0) {
        const hash = await bcrypt.hash(password, 12);
        const result2 = await updateUserPassword(hash, token);
        if (result2) {
          res.sendFile(path.join(__dirname, "../views/message.html"), {
            msg: "",
          });
        } else {
          res.render(path.join(__dirname, "../views/", "forgotPassword.ejs"), {
            msg: "Internal Error Occured, Please contact Support.",
          });
        }
      } else {
        res.render(path.join(__dirname, "../views/", "sessionExpire.ejs"), {
          msg: "your session is expired",
        });
      }
    } else {
      res.render(path.join(__dirname, "../views/", "forgotPassword.ejs"), {
        msg: "Password and Confirm Password do not match",
      });
    }
  } catch (error) {
    res.render(path.join(__dirname, "../views/", "forgotPassword.ejs"), {
      msg: "Internal server error",
    });
  }
};

export const changePasswordFn = async (req, res) => {
  try {
    let { old_password, new_password, confirm_password } = req.body;
    let { id } = req.user;
    const data = await fetchUsersById(id);

    if (data.length > 0) {
      const match = await comparePassword(old_password, data[0].password);
      if (match) {
        if (new_password == confirm_password) {
          const hash = await hashPassword(confirm_password);
          let result = await changePassword(hash, id);
          if (result.affectedRows) {
            return handleSuccess(res, 200, Msg.passwordChanged);
          } else {
            return handleError(res, 400, Msg.passwordNotChanged);
          }
        } else {
          return handleError(res, 400, Msg.passwordsDoNotMatch);
        }
      } else {
        return handleError(res, 400, Msg.currentPasswordIncorrect, []);
      }
    } else {
      return handleError(res, 400, Msg.dataNotFound, []);
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const fetchAllProjects = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 12;
    const offset = (page - 1) * limit;
    const searchKey = req.query.search || "";
    let projects = await fetchProjectSubfeaturesCount(limit, offset, searchKey);
    if (projects.length === 0) {
      return handleError(res, 404, Msg.dataNotFound, []);
    }
    return handleSuccess(res, 200, Msg.dataFoundSuccessful, projects);
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const getFreeDemo = async (req, res) => {
  try {
    // const files = req.files;
    let fileNames = "";
    let fileLinks = [];

    // if (files && files.multiple_files && files.multiple_files.length > 0) {
    //     fileLinks = files.multiple_files.map(file => {
    //         const storedFileName = file.filename;
    //         const fileUrl = `https://creativethoughts.ai:4000/contact_us_files/${storedFileName}`;
    //         return {
    //             name: file.originalname,
    //             url: fileUrl
    //         };
    //     });
    // }

    // ======== MAILER SEND WITH INDIVIDUAL ERROR CATCH ========
    try {
      const mailInfo = await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: process.env.EMAIL_USER,
        subject: "New Free Demo Request",
        template: "demo_request",
        context: {
          fullName: req.body.fullName,
          phoneNumber: req.body.phoneNumber,
          businessEmail: req.body.businessEmail,
          companyName: req.body.companyName,
          companySize: req.body.companySize,
          jobTitle: req.body.jobTitle,
          projectName: req.body.project_name,
          projectDescription: req.body.project_description,
          files: fileLinks.length > 0 ? fileLinks : null,
        },
      });

      console.log("✅ Email sent:", mailInfo.messageId);
    } catch (mailError) {
      console.error("❌ Failed to send email:", mailError);
      // You can optionally return here if you want to block DB save:
      // return handleError(res, 500, 'Failed to send email notification.');
    }

    if (fileLinks.length > 0) {
      req.body.files = fileLinks.map((f) => f.url).join(",");
    }

    const result = await insertFreeDemo(req.body);
    return handleSuccess(res, 200, Msg.freeDemoRegistered, result);
  } catch (error) {
    console.error("❌ Internal error:", error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const fetchFreeDemo = async (req, res) => {
  try {
    const result = await fetchUsersFreeDemo();
    if (result.length === 0) {
      return handleSuccess(res, 200, Msg.freeDemoNotFound, []);
    }
    return handleSuccess(res, 200, Msg.freeDemoRegistered, result);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const tellUsAbout = async (req, res) => {
  try {
    const { demoId } = req.query;
    if (!demoId) {
      return handleError(res, 200, Msg.idRequire);
    }
    const isExistsIdOrNot = await fetchUsersFreeDemoByid(demoId);
    if (isExistsIdOrNot.length === 0) {
      return handleSuccess(res, 200, Msg.freeDemoNotFoundOnGivenId, {});
    }

    const result = await insertTellaboutUs(req.body, demoId);
    return handleSuccess(res, 200, Msg.dataAddedSuccessfull, result);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const scheduledDateAndTime = async (req, res) => {
  try {
    let { demoId } = req.query;
    if (!demoId) {
      return handleError(res, 200, Msg.idRequire);
    }
    const isExistsIdOrNot = await fetchUsersFreeDemoByid(demoId);
    if (isExistsIdOrNot.length === 0) {
      return handleSuccess(res, 200, Msg.freeDemoNotFoundOnGivenId, {});
    }
    const result = await insertTellaboutUs(req.body, demoId);
    return handleSuccess(res, 200, Msg.scheduleAdded, result);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const fetchProjectDetailedById = async (req, res) => {
  try {
    const { projectId } = req.query;
    const data = await fetchProjectsFeaturesSubfeatures(projectId);

    if (data.length === 0) {
      return handleSuccess(res, 200, Msg.dataNotFound, {});
    }
    const result = data.map((row) => ({
      id: row.featureId,
      featureName: row.featureName,
      subFeatures: row.subFeatures
        ? typeof row.subFeatures === "string"
          ? JSON.parse(row.subFeatures)
          : row.subFeatures
        : [],
    }));

    return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const addProjectNameAndLogo = async (req, res) => {
  try {
    const {
      projectId,
      projectName,
      logoSize,
      currentRoutes,
      clientEnquryId,
      projectType,
    } = req.body;

    const { id } = req.user;

    let logoImg = req.file ? req.file.fileUrl : "";

    let clientId;
    let result;

    if (clientEnquryId) {
      // 🔥 UPDATE → DO NOT CHANGE public_id
      const updateDataObj = {
        userId: id,
        projectId,
        clientProjectName: projectName,
        clientProjectLogo: logoImg,
        logoSize: JSON.stringify(logoSize),
        currentRoutes,
        project_type: projectType,
      };

      result = await updateSecureData(
        "tbl_clientlnqueries",
        updateDataObj,
        `WHERE public_id = ?`,
        [clientEnquryId],
      );

      clientId = clientEnquryId;
    } else {
      // 🔥 INSERT → Generate public_id only here
      const publicId = crypto.randomUUID();

      const insertDataObj = {
        userId: id,
        projectId,
        clientProjectName: projectName,
        clientProjectLogo: logoImg,
        logoSize: JSON.stringify(logoSize),
        currentRoutes,
        project_type: projectType,
        public_id: publicId,
      };

      result = await insertClientInquries(insertDataObj);
      clientId = publicId;
    }

    return handleSuccess(res, 200, Msg.dataAddedSuccessfull, clientId);
  } catch (err) {
    console.error("Upload failed:", err);
    return handleError(res, 500, Msg.internalServerError);
  }
};
export const fetchClientInquries = async (req, res) => {
  try {
    let { inquiryId } = req.query;
    let result = await fetchClientsInquriesById(inquiryId);
    console.log(result);
    if (result.length === 0) {
      return handleSuccess(res, 200, Msg.dataNotFound, []);
    }
    let obj = {
      clientProjectName: result[0].clientProjectName,
      clientProjectLogo: result[0].clientProjectLogo
        ? "https://api.creativethoughts.ai" + result[0].clientProjectLogo
        : null,
      logoSize: result[0].logoSize ? JSON.parse(result[0].logoSize) : null,
      projectFeatures: result[0].projectFeatures
        ? JSON.parse(result[0].projectFeatures)
        : null,
      durations: result[0].durations,
      expected_duration: result[0].expected_duration,
      total_cost_delivery: result[0].total_cost_delivery,
      features_cost: result[0].features_cost,
      billing_details: result[0].billing_details
        ? JSON.parse(result[0].billing_details)
        : null,
      platforms: result[0].platforms ? JSON.parse(result[0].platforms) : null,
      development_speed: result[0].development_speed,
      phases_deliverables: result[0].phases_deliverables
        ? JSON.parse(result[0].phases_deliverables)
        : null,
      payment_plan: result[0].payment_plan,
      installment_type: result[0].installment_type,
      tax_amount: result[0].tax_amount,
      final_cost_with_tax_discount: result[0].final_cost_with_tax_discount,
      security_deposit: result[0].securityDeposit,
      currentRoutes: result[0].currentRoutes,
      projectStatus: result[0].projectStatus,
      no_of_features: result[0].no_of_features,
      projectType: result[0].project_type,
      projectId: result[0].projectId,
    };
    if (result[0].projectId) {
      const getProjectsHtml = await getSelectedColumn(
        "html_pages, projectName,projectImage",
        "builder_projects",
        `WHERE id = '${result[0].projectId}'`,
      );
      obj.projectName = getProjectsHtml[0].projectName;
      obj.html_pages = getProjectsHtml[0].html_pages;
      obj.clientProjectLogo = result[0].clientProjectLogo
        ? "https://api.creativethoughts.ai" + result[0].clientProjectLogo
        : "https://api.creativethoughts.ai" + getProjectsHtml[0].projectImage;
    }
    return handleSuccess(res, 200, Msg.dataFoundSuccessful, obj);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const addClientPaymentPlan = async (req, res) => {
  try {
    let { inquiryId } = req.query;
    let {
      payment_plan,
      installment_type,
      tax_amount,
      final_cost_with_tax_discount,
      security_deposit,
      installmentPlan,
      currentRoutes,
    } = req.body;
    let data = {
      payment_plan,
      installment_type,
      tax_amount,
      final_cost_with_tax_discount,
      security_deposit,
      currentRoutes,
    };
    let detailsAdded = await addClientsQuries(data, inquiryId);
    if (detailsAdded.affectedRows == 1) {
      if (
        payment_plan.toUpperCase() === "INSTALLMENT" &&
        Array.isArray(installmentPlan)
      ) {
        const values = installmentPlan
          .map(
            ({ dueDate, projectStage, amount }) =>
              `(${inquiryId}, '${dueDate}', '${projectStage}', '${amount}')`,
          )
          .join(", ");
        await deleteData(
          "tbl_installmentplan",
          `WHERE clientInqueryId = ${inquiryId}`,
        );
        await insertClientInstallmentPlan(values);
        return handleSuccess(res, 200, Msg.dataAddedSuccessfull, detailsAdded);
      }
      return handleSuccess(res, 200, Msg.dataAddedSuccessfull, detailsAdded);
    } else {
      return handleError(res, 400, Msg.dataNotAdded);
    }
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const fetchClientAllProjects = async (req, res) => {
  try {
    let { id } = req.user;
    let result = await fetchAllProjectsClientId(id);
    if (result.length === 0) {
      return handleSuccess(res, 200, Msg.projectNotFound, []);
    }

    const filteredResult = result.map((item) => {
      const allFeatureCount = item.no_of_features;
      const build_status = Number(
        item.latest_template_build_status ?? item.build_status ?? 0,
      );
      return {
        inquiryId: item.public_id,
        templateId: item.public_template_id || null,
        projectId: item.projectId,
        deployment_start_at: item.projectId
          ? item.deployment_start_at || null
          : null,
        projectName: item.clientProjectName,
        user_prompt: item.user_prompt,
        durations: item.durations,
        totalCost: item.totalCost,
        featuresPrice: item.featuresPrice,
        currentRoutes: item.currentRoutes,
        projectStatus: item.projectStatus,
        allFeatureCount,
        jobStatus: item.jobStatus,
        jobStage: item.jobStage || null,
        jobProgressMessage: item.jobProgressMessage || null,
        clientProjectLogo: item.clientProjectLogo,
        order_id: item.order_id,
        projectFeatures: JSON.parse(item.projectFeatures),
        project_deployed: item.project_deployed,
        deployed_url: item.deployed_url,
        build_status,
        is_header_available: item.is_header_available,
        countsTowardsPlanLimit: build_status === 1,
        createdAt: item.createdAt,
        customizationConversationId: item.customization_conversation_id || null,
      };
    });
    return handleSuccess(res, 200, Msg.dataFoundSuccessful, filteredResult);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const projectRemovedHeader = async (req, res) => {
  try {
    const userId = req.user.id;
    const inquiryId =
      req.body?.inquiryId ||
      req.body?.public_id ||
      req.body?.publicId ||
      req.query?.inquiryId;

    if (!inquiryId) {
      return handleError(res, 400, "inquiryId is required");
    }

    const existingRows = await getSecureData(
      "tbl_clientlnqueries",
      "WHERE userId = ? AND public_id = ? LIMIT 1",
      [userId, inquiryId],
    );

    if (!existingRows.length) {
      return handleError(res, 404, "Project not found");
    }

    const currentValue = Number(existingRows[0]?.is_header_available || 0);
    const nextValue = currentValue === 1 ? 0 : 1;

    await updateSecureData(
      "tbl_clientlnqueries",
      { is_header_available: nextValue },
      "WHERE userId = ? AND public_id = ?",
      [userId, inquiryId],
    );

    return handleSuccess(res, 200, "Project header visibility updated", {
      inquiryId,
      is_header_available: nextValue,
    });
  } catch (error) {
    console.error("projectRemovedHeader error:", error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const requestProjectCallback = async (req, res) => {
  try {
    const userId = Number(req.user?.id || 0);
    const {
      project_id,
      public_template_id,
      date,
      full_name,
      company_name,
      work_email,
      country_code,
      phone_number,
      description = null,
    } = req.body || {};
    const resolvedPublicTemplateId = String(
      public_template_id || project_id || "",
    ).trim();

    if (!Number.isInteger(userId) || userId <= 0) {
      return handleError(res, 401, "Unauthorized");
    }

    if (!resolvedPublicTemplateId) {
      return handleError(res, 400, "public_template_id is required");
    }

    if (resolvedPublicTemplateId.length > 36) {
      return handleError(
        res,
        400,
        "public_template_id must be 36 characters or fewer",
      );
    }

    if (!date || !String(date).trim()) {
      return handleError(res, 400, "date is required");
    }

    if (!full_name || !String(full_name).trim()) {
      return handleError(res, 400, "full_name is required");
    }

    if (!work_email || !String(work_email).trim()) {
      return handleError(res, 400, "work_email is required");
    }

    if (!country_code || !String(country_code).trim()) {
      return handleError(res, 400, "country_code is required");
    }

    if (!phone_number || !String(phone_number).trim()) {
      return handleError(res, 400, "phone_number is required");
    }

    const normalizedEmail = String(work_email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return handleError(res, 400, "Please provide a valid work_email");
    }

    const rawCountryCode = String(country_code).trim();
    const normalizedCountryCode = rawCountryCode.startsWith("+")
      ? rawCountryCode
      : `+${rawCountryCode}`;
    const countryCodeRegex = /^\+\d{1,6}$/;
    if (!countryCodeRegex.test(normalizedCountryCode)) {
      return handleError(res, 400, "Please provide a valid country_code");
    }

    const normalizedPhone = String(phone_number).trim();
    const phoneRegex = /^[+\d][\d\s-]{6,30}$/;
    if (!phoneRegex.test(normalizedPhone)) {
      return handleError(res, 400, "Please provide a valid phone_number");
    }

    const requestDate = new Date(String(date).trim());
    if (Number.isNaN(requestDate.getTime())) {
      return handleError(res, 400, "Please provide a valid date");
    }

    const payload = {
      user_id: userId,
      public_template_id: resolvedPublicTemplateId,
      request_date: requestDate,
      full_name: String(full_name).trim(),
      company_name:
        company_name === null || company_name === undefined
          ? null
          : String(company_name).trim() || null,
      work_email: normalizedEmail,
      country_code: normalizedCountryCode,
      phone_number: normalizedPhone,
      description:
        description === null || description === undefined
          ? null
          : String(description).trim() || null,
    };

    const insertResult = await insertData("project_callback_requests", payload);
    const callbackRequestId = insertResult?.insertId || null;

    try {
      await sendProjectCallbackAdminEmail({
        id: callbackRequestId,
        ...payload,
      });
    } catch (mailError) {
      console.error("requestProjectCallback admin mail error:", mailError);
    }

    return handleSuccess(res, 200, "Callback request submitted successfully", {
      id: callbackRequestId,
      ...payload,
    });
  } catch (error) {
    console.error("requestProjectCallback error:", error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const sendClientEnquiryEmail = async (req, res) => {
  try {
    const { inquiryId } = req.query;

    if (!inquiryId) {
      return handleError(res, 400, "inquiryId is required");
    }

    // ✅ Fetch enquiry from DB
    const [enquiry] = await getData(
      "tbl_clientlnqueries",
      `WHERE id = ${inquiryId}`,
    );

    if (!enquiry) {
      return handleError(res, 404, "Enquiry not found");
    }

    // Parse feature table data (assuming it's stored in JSON or longtext)
    let features = [];
    if (enquiry.projectFeatures) {
      features = JSON.parse(enquiry.projectFeatures); // Ensure it's stored as JSON string
    }

    let billingInfo = {};

    const projectTotal =
      enquiry.totalCost ||
      formattedFeatures.reduce((acc, f) => acc + f.totalPrice, 0);
    const parsedBilling = JSON.parse(enquiry.billing_details);
    billingInfo = Array.isArray(parsedBilling)
      ? parsedBilling[0]
      : parsedBilling;
    // ✅ Send the email
    try {
      const mailInfo = await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: process.env.EMAIL_USERTO,
        subject: "Client Enquiry Follow-up",
        template: "clientEnquiries",
        context: {
          fullName: billingInfo.full_name,
          businessEmail: billingInfo.email || "N/A",
          phoneNumber: billingInfo.phone || "N/A",
          companyName: billingInfo.company_name || "N/A",
          clientType: billingInfo.customer_type || "N/A",
          companyAddress: billingInfo.address_line_1 || "N/A",
          country: billingInfo.company_location || "N/A",
          projectName: enquiry.clientProjectName || "N/A",
          features: features,
          platform: JSON.parse(enquiry.platforms) || "N/A",
          projectTotal,
          estimated_time: enquiry.expectedDuration || "N/A",
        },
      });

      console.log("✅ Email sent:", mailInfo.messageId);
    } catch (mailError) {
      console.error("❌ Failed to send email:", mailError);
      return handleError(res, 500, "Failed to send email.");
    }

    return handleSuccess(res, 200, "Enquiry email sent successfully.");
  } catch (err) {
    console.error("❌ Internal error:", err);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const getUserProfile = async (req, res) => {
  try {
    let { id } = req.user;
    let result = await getData("tbl_users", `WHERE id = ${id}`);
    if (result.length === 0) {
      return handleSuccess(res, 200, Msg.projectNotFound, []);
    }
    delete result[0].password;
    return handleSuccess(res, 200, Msg.dataFoundSuccessful, result);
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const updateUserProfile = async (req, res) => {
  try {
    const { id } = req.user;
    const {
      name,
      country_code,
      phoneNumber,
      email,
      currency,
      gst_number,
      vat_number,
      tan_number,
      companyName,
    } = req.body;

    // Build update fields dynamically
    const updateFields = {
      name,
      phoneNumber,
      country_code,
      email,
      currency,
      gst_number,
      vat_number,
      tan_number,
      companyName,
    };

    // remove undefined/null fields
    Object.keys(updateFields).forEach(
      (key) => updateFields[key] == null && delete updateFields[key],
    );

    const checkPhoneNumber = await getData(
      "tbl_users",
      `WHERE phoneNumber = '${phoneNumber}' AND id != ${id} and is_phone_verified = 1`,
    );

    if (checkPhoneNumber.length > 0) {
      return handleError(
        res,
        400,
        "Phone number is already registered with another account",
      );
    }

    // Run update query
    const updated = await updateData(
      "tbl_users",
      updateFields,
      `WHERE id = ${id}`,
    );

    if (updated.affectedRows === 0) {
      return handleSuccess(res, 200, Msg.projectNotFound, []);
    }

    return handleSuccess(res, 200, "Profile updated successfully", "");
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const updateProfileImage = async (req, res) => {
  try {
    const { id } = req.user;

    if (!req.file) {
      return handleError(res, 400, "No image file provided");
    }

    const imageUrl = req.file.fileUrl;

    await updateData(
      "tbl_users",
      { profile_image: imageUrl },
      `WHERE id = '${id}'`,
    );

    return handleSuccess(res, 200, "Profile image updated successfully", {
      profile_image: imageUrl,
    });
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const updateProfileVisited = async (req, res) => {
  try {
    const { id } = req.user;

    if (!id) {
      return handleError(res, 400, "User not found");
    }
    const result = await updateData(
      "tbl_users",
      { profile_visited: 1 },
      `WHERE id = ${id}`,
    );
    return handleSuccess(
      res,
      200,
      "Profile image updated successfully",
      result,
    );
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const deleteClientBuidlerTemplate = async (req, res) => {
  try {
    const { id } = req.query; // inquiry id
    const user_id = req.user.id;

    if (!id) {
      return handleError(res, 400, "Project ID is required");
    }

    const deletePermission = await getDeletePermissionForUser(user_id);
    if (!deletePermission.allowed) {
      return handleError(
        res,
        403,
        `Delete action is not allowed on your current plan (${deletePermission.plan}). Upgrade to Pro or Business.`,
      );
    }

    const templates = await db.query(
      `SELECT id FROM user_templates_no WHERE public_template_id = ? AND user_id = ?`,
      [id, user_id],
    );

    for (const row of templates) {
      const templateId = row.id;

      const tmpPath = path.join(
        process.cwd(),
        "tmp/react-gen",
        String(templateId),
      );
      const previewPath = path.join(
        process.cwd(),
        "public/previews",
        String(templateId),
      );

      // 🔥 Delete tmp folder if exists
      await fs.rm(tmpPath, { recursive: true, force: true });

      // 🔥 Delete preview folder if exists
      await fs.rm(previewPath, { recursive: true, force: true });

      console.log(`🗑️ Deleted folders for template ${templateId}`);
    }

    const result = await deleteSecureData(
      "tbl_clientlnqueries",
      `WHERE public_id = ? AND userId = ?`,
      [id, user_id],
    );

    if (result.affectedRows === 0) {
      return handleError(res, 400, "Project not found");
    }

    return handleSuccess(res, 200, "Project deleted successfully", "");
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const getAllBlogs = async (req, res) => {
  try {
    const result = await getData("blog_cms", "ORDER BY id DESC");
    if (result.length == 0) {
      return handleError(res, 400, "Blog not found");
    } else {
      return handleSuccess(res, 200, "Project deleted successfully", result);
    }
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const getBlogById = async (req, res) => {
  try {
    const { id, slug } = req.query;
    let result = [];

    if (id) {
      result = await getSecureData("blog_cms", "WHERE id = ?", [id]);
    } else if (slug) {
      result = await getSecureData("blog_cms", "WHERE slug = ?", [slug.trim()]);
    } else {
      return handleError(res, 400, "Blog id or slug is required");
    }

    if (result.length == 0) {
      return handleError(res, 400, "Blog not found");
    } else {
      return handleSuccess(res, 200, "Project deleted successfully", result);
    }
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const getBillingById = async (req, res) => {
  try {
    const { id } = req.query;

    const result = await getSelectedColumn(
      "billing_details",
      "tbl_clientlnqueries",
      `where id = ${id}`,
    );
    if (result.length == 0) {
      return handleError(res, 400, "Blog not found");
    } else {
      return handleSuccess(res, 200, "Project deleted successfully", result[0]);
    }
  } catch (error) {
    console.log(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const sendBuildcardDraftReminders = async () => {
  try {
    // 🔹 Fetch draft projects with user details
    const projects = await db.query(`
        SELECT 
          bp.id, bp.clientProjectName as projectName, bp.userId, bp.createdAt, bp.projectStatus, 
          bp.reminder_count, bp.last_reminder_sent,bp.no_of_features,bp.durations,bp.expected_duration, bp.total_cost_delivery,bp.features_cost,
          tu.name, tu.email
        FROM tbl_clientlnqueries bp
        JOIN tbl_users tu ON tu.id = bp.userId
        WHERE bp.projectStatus = 0 AND tu.email IS NOT NULL;
      `);

    if (!projects.length) {
      console.log("✅ No draft projects found.");
      return;
    }

    const today = new Date();

    for (const project of projects) {
      const createdAt = new Date(project.createdAt);
      const diffDays = Math.floor((today - createdAt) / (1000 * 60 * 60 * 24));

      // 🔸 Limit reminders per project (e.g., max 3)
      if (project.reminder_count >= 3) continue;

      // 🔸 Skip if sent already today
      if (
        project.last_reminder_sent &&
        new Date(project.last_reminder_sent).toDateString() ===
          today.toDateString()
      ) {
        continue;
      }

      // 🔸 Trigger every 3 days
      if (diffDays > 0 && diffDays % 3 === 0) {
        const userData = {
          name: project.name,
          email: project.email,
        };

        // You can fill these dynamically or set default placeholders
        const projectData = {
          projectName: project.projectName,
          featureCount: project.no_of_features, // optional default if you track features
          durationWeeks: project.expected_duration || project.durations,
          totalPrice: project.total_cost_delivery || project.features_cost,
        };

        try {
          await sendBuildcardDraftEmail(userData, projectData);
          console.log(
            `📧 Sent Buildcard™ reminder to ${project.email} for ${project.projectName}`,
          );

          // Update reminder count and last sent timestamp
          await db.query(
            `UPDATE tbl_clientlnqueries 
               SET reminder_count = reminder_count + 1, 
                   last_reminder_sent = ? 
               WHERE id = ?`,
            [today, project.id],
          );
        } catch (error) {
          console.error(`❌ Email failed for ${project.email}:`, error.message);
        }
      }
    }
  } catch (err) {
    console.error("⚠️ Draft Reminder Cron Error:", err.message);
  }
};

export const sendUserInactivityReminders = async () => {
  try {
    // 🔹 Fetch users with no projects in tbl_clientlnqueries
    const users = await db.query(`
        SELECT 
          u.id, u.name, u.email, u.createdAt, u.reminder_count, u.last_reminder_sent
        FROM tbl_users u
        LEFT JOIN tbl_clientlnqueries q ON q.userId = u.id
        WHERE q.id IS NULL 
        AND u.email IS NOT NULL
        AND u.verified = 1 AND u.id = 97;
      `);

    if (!users.length) {
      console.log("✅ No inactive users found.");
      return;
    }

    const today = new Date();
    const REMINDER_INTERVAL_DAYS = 3; // 🔁 every 3 days
    const MAX_REMINDERS = 2; // 🔸 dynamic limit (make env-configurable)

    for (const user of users) {
      const registeredAt = new Date(user.createdAt);
      const diffDays = Math.floor(
        (today - registeredAt) / (1000 * 60 * 60 * 24),
      );

      // Skip if exceeded reminder limit
      if (user.reminder_count >= MAX_REMINDERS) continue;

      // Skip if already reminded today
      if (
        user.last_reminder_sent &&
        new Date(user.last_reminder_sent).toDateString() ===
          today.toDateString()
      )
        continue;

      // Send reminder only if registration is older than interval days
      if (diffDays > 0 && diffDays % REMINDER_INTERVAL_DAYS === 0) {
        try {
          await sendUserInactiveReminderEmail({
            name: user.name,
            email: user.email,
          });

          console.log(`📧 Reminder sent to ${user.email} (no project yet)`);

          // Update tracking
          await db.query(
            `UPDATE tbl_users 
               SET reminder_count = reminder_count + 1, 
                   last_reminder_sent = ? 
               WHERE id = ?`,
            [today, user.id],
          );
        } catch (error) {
          console.error(
            `❌ Failed to send reminder to ${user.email}:`,
            error.message,
          );
        }
      }
    }
  } catch (err) {
    console.error("⚠️ User inactivity reminder cron error:", err.message);
  }
};

const FREE_CREDITS_REMINDER_INTERVAL_HOURS = 24;
const FREE_CREDITS_REMINDER_MAX_COUNT = 2;

const ensureFreeCreditsReminderTable = async () => {
  await db.query(`
    CREATE TABLE IF NOT EXISTS user_free_credit_reminder_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id INT NOT NULL,
      reminder_count INT NOT NULL DEFAULT 0,
      last_reminder_sent DATETIME NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uniq_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
};

export const sendFreeCreditsUnusedReminders = async (
  req = null,
  res = null,
) => {
  try {
    await ensureFreeCreditsReminderTable();

    const users = await db.query(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.createdAt,
        COALESCE(cw.balance_credits, 0) AS balance_credits,
        COALESCE(r.reminder_count, 0) AS reminder_count,
        r.last_reminder_sent
      FROM tbl_users u
      LEFT JOIN credit_wallets cw ON cw.user_id = u.id
      LEFT JOIN user_free_credit_reminder_logs r ON r.user_id = u.id
      WHERE u.verified = 1
        AND u.email IS NOT NULL
        AND COALESCE(cw.balance_credits, 0) > 0
        AND NOT EXISTS (
          SELECT 1
          FROM tbl_clientlnqueries q
          WHERE q.userId = u.id
        );
      `,
    );

    if (!users.length) {
      console.log("No users found for free credits reminder.");
      if (res) {
        return handleSuccess(
          res,
          200,
          "No users found for free credits reminder.",
          { processed: 0, sent: 0 },
        );
      }
      return;
    }

    const now = Date.now();
    const reminderGapMs = FREE_CREDITS_REMINDER_INTERVAL_HOURS * 60 * 60 * 1000;
    let processed = 0;
    let sent = 0;

    for (const user of users) {
      processed += 1;
      const reminderCount = Number(user.reminder_count || 0);
      if (reminderCount >= FREE_CREDITS_REMINDER_MAX_COUNT) {
        continue;
      }

      const createdAt = new Date(user.createdAt).getTime();
      if (!createdAt || Number.isNaN(createdAt)) {
        continue;
      }

      if (now - createdAt < reminderGapMs) {
        continue;
      }

      const lastReminderSent = user.last_reminder_sent
        ? new Date(user.last_reminder_sent).getTime()
        : null;

      if (lastReminderSent && now - lastReminderSent < reminderGapMs) {
        continue;
      }

      try {
        await sendFreeCreditsReminderEmail({
          name: user.name,
          email: user.email,
          freeCredits: Number(user.balance_credits || 0),
        });

        await db.query(
          `
          INSERT INTO user_free_credit_reminder_logs
            (user_id, reminder_count, last_reminder_sent)
          VALUES
            (?, 1, CURRENT_TIMESTAMP)
          ON DUPLICATE KEY UPDATE
            reminder_count = reminder_count + 1,
            last_reminder_sent = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
          `,
          [Number(user.id)],
        );

        console.log(
          `Free credits reminder sent to ${user.email}. Count updated.`,
        );
        sent += 1;
      } catch (error) {
        console.error(
          `Failed to send free credits reminder to ${user.email}:`,
          error.message,
        );
      }
    }

    if (res) {
      return handleSuccess(res, 200, "Free credits reminder job executed.", {
        processed,
        sent,
      });
    }
  } catch (error) {
    console.error("Free credits reminder job error:", error.message);
    if (res) {
      return handleError(res, 500, "Free credits reminder job failed");
    }
  }
};

export const buildReactPreview = async (req, res) => {
  try {
    const { templateId } = req.body;

    if (!templateId) {
      return handleError(res, 400, "templateId required");
    }

    const getTemplateID = await getTemplateByPublicId(templateId);

    const previewId = getTemplateID[0].preview_id;

    const workDir = path.join(
      process.cwd(),
      "tmp/react-gen",
      String(templateId),
    );

    let preview_url = null;

    try {
      preview_url = await buildAndDeployReact(workDir, previewId);
    } catch (err) {
      console.error("Build failed:", err.message);

      return handleError(res, 400, {
        status: "failed",
        error: err.message,
      });
    }

    if (preview_url == null) {
      await updateData("user_completed_template", { react_build_status: 0 });
    } else {
      await updateData(
        "user_completed_template",
        { react_build_url: preview_url, react_build_status: 1 },
        `where template_id = ${getTemplateID[0].id}`,
      );
    }

    return handleSuccess(res, 200, {
      status: "success",
      preview_url,
    });
  } catch (err) {
    console.error(err);
    return handleError(res, 500, err.message);
  }
};

export const templateSave = async (req, res) => {
  try {
    const { design_no, clientEnquryId } = req.body;
    const user_id = req.user.id;

    // 2. Check if user exists in DB
    const userTemplates = await getData(
      "user_completed_template",
      `WHERE user_id = '${user_id} and clientEnquryId = '${clientEnquryId} and design_no = '${design_no}'`,
    );
    let user;

    if (userTemplates.length > 0) {
      user = userTemplates[0];
      await updateData(
        "user_completed_template",
        { is_selected: 1 },
        `WHERE id = ${userTemplates[0].id}`,
      );
      await updateData(
        "user_completed_template",
        { is_selected: 0 },
        `WHERE id != ${userTemplates[0].id} and user_id = ${user_id} and clientEnquryId = ${clientEnquryId}`,
      );
      return handleSuccess(res, 200, "Template selected successfully", "");
    } else {
      return handleError(res, 200, "Template not found");
    }
  } catch (err) {
    console.log(err);
    return handleError(res, 500, err.message);
  }
};
export const deleteUserTemplate = async (req, res) => {
  try {
    const { template_id, clientEnquryId } = req.body;
    const user_id = req.user.id;

    const deletePermission = await getDeletePermissionForUser(user_id);
    if (!deletePermission.allowed) {
      return handleError(
        res,
        403,
        `Delete action is not allowed on your current plan (${deletePermission.plan}). Upgrade to Pro or Business.`,
      );
    }

    const templateData = await getSecureData(
      "user_templates_no",
      `WHERE user_id = ? and public_template_id = ?`,
      [user_id, template_id],
    );

    if (templateData.length == 0) {
      return handleError(res, 200, "Template not found");
    }
    const templateId = templateData[0].id;

    // 2. Check if user exists in DB
    const userTemplates = await getSecureData(
      "user_completed_template",
      `WHERE user_id = ? and template_id = ?`,
      [user_id, templateId],
    );
    let user;

    if (userTemplates.length > 0) {
      await deleteData(
        "user_completed_template",
        `where template_id = ${templateId}`,
      );
      await deleteData(
        "user_templates_no",
        `where user_id = ${user_id} and id = ${templateId}`,
      );
      return handleSuccess(res, 200, "Template deleted successfully", "");
    } else {
      return handleError(res, 200, "Template not found");
    }
  } catch (err) {
    console.log(err);
    return handleError(res, 500, err.message);
  }
};

export const getMySubscription = async (req, res) => {
  try {
    const userId = req.user.id;
    await ensureFreePlanSubscription(userId);
    await ensureCreditWalletForUser(userId);
    const creditWallet = await getCreditBalanceByUserId(userId);
    const availableCredits = Number(creditWallet?.balance_credits || 0);
    const planCreditsLeft = Number(creditWallet?.plan_credits_balance || 0);
    const topupCreditsLeft = Number(creditWallet?.topup_credits_balance || 0);
    const planCreditsTotal = Number(
      creditWallet?.plan_credits_lifetime_earned || 0,
    );
    const topupCreditsTotal = Number(
      creditWallet?.topup_credits_lifetime_earned || 0,
    );

    const signupCreditRows = await db.query(
      `SELECT COALESCE(SUM(credits), 0) AS signup_credits_total
       FROM credit_transactions
       WHERE user_id = ?
         AND transaction_type = 'GRANT'
         AND source_key = 'SIGNUP_BONUS'`,
      [userId],
    );
    const freeCreditsTotal = Number(
      signupCreditRows?.[0]?.signup_credits_total || 0,
    );
    const nonFreePlanCreditsTotal = Math.max(
      planCreditsTotal - freeCreditsTotal,
      0,
    );
    const computedFreeCreditsLeft = Math.max(
      planCreditsLeft - nonFreePlanCreditsTotal,
      0,
    );
    const freeCreditsLeft = Math.min(computedFreeCreditsLeft, freeCreditsTotal);
    const subscriptionPlanCreditsLeft = Math.max(
      Math.min(planCreditsLeft - freeCreditsLeft, nonFreePlanCreditsTotal),
      0,
    );
    const hasCredits = availableCredits > 0;

    const [freePlan] = await getSecureData(
      "subscription_plans",
      "WHERE plan_key = ? AND is_active = 1 LIMIT 1",
      [FREE_PLAN_KEY],
    );

    let freeCreditPlan = null;
    try {
      let freeCreditRows = await getSecureData(
        "credit_plans cp JOIN subscription_plans sp ON sp.id = cp.subscription_plan_id",
        "WHERE cp.plan_source_type = 'SUBSCRIPTION' AND sp.plan_key = ? AND cp.is_active = 1 LIMIT 1",
        [FREE_PLAN_KEY],
      );
      if (!freeCreditRows.length) {
        freeCreditRows = await getSecureData(
          "credit_plans",
          "WHERE plan_source_type = 'SUBSCRIPTION' AND subscription_plan_key = ? AND is_active = 1 LIMIT 1",
          [FREE_PLAN_KEY],
        );
      }
      freeCreditPlan = freeCreditRows[0] || null;
    } catch (error) {
      if (String(error?.code || "").toUpperCase() !== "ER_NO_SUCH_TABLE") {
        throw error;
      }
    }

    const freeDefaults = {
      planKey: freePlan?.plan_key || FREE_PLAN_KEY,
      planType: freePlan?.plan_type || "FREE",
      planName: freePlan?.plan_name || "Free Plan",
      projectLimit: Number(freeCreditPlan?.max_projects || 1),
      variationLimit: Number(freeCreditPlan?.max_pages || 1),
      templateLimit: Number(freeCreditPlan?.max_pages || 1),
      creditsPerCycle: Number(freeCreditPlan?.credit_points || 0),
      creditGrantInterval: resolveCreditGrantInterval({
        creditPlanGrantCycle: freeCreditPlan?.grant_cycle,
        fallbackInterval: "MONTH",
      }),
      maxProjects: Number(freeCreditPlan?.max_projects || 1),
      maxPages: Number(freeCreditPlan?.max_pages || 1),
      topupAllowed: Number(freeCreditPlan?.topup_allowed || 0),
      canDeploy: Number(freeCreditPlan?.can_deploy || 0),
      supportType: freeCreditPlan?.support_type || "NONE",
      githubIntegration: Number(freeCreditPlan?.github_integration || 0),
      customFeatures: Number(freeCreditPlan?.custom_features || 0),
      canDelete: Number(freeCreditPlan?.can_delete || 0),
      pricingPlan: freePlan?.display_amount || freePlan?.amount || 0,
      discountPercent: Number(freePlan?.discount_percent || 0),
      billingInterval: freePlan?.billing_interval || "MONTH",
    };

    const subscriptionData = await getUserSubscription(userId);
    const projects = await getUserProjectCountDeployedCount(userId);

    const projectCount = Number(projects[0].total_projects);
    const deployedCount = Number(projects[0].deployed_projects);

    const now = Date.now();

    const response = {
      success: true,
      access: false,
      allowProjectCreate: false,
      limitsEnforced: false,
      creditBalance: availableCredits,
      availableCredits,
      planCredits: {
        left: subscriptionPlanCreditsLeft,
        total: nonFreePlanCreditsTotal,
      },
      freeCredits: {
        left: freeCreditsLeft,
        total: freeCreditsTotal,
      },
      topupCredits: {
        left: topupCreditsLeft,
        total: topupCreditsTotal,
      },
      planKey: freeDefaults.planKey,
      planType: freeDefaults.planType,
      planName: freeDefaults.planName,
      creditsPerCycle: freeDefaults.creditsPerCycle,
      creditGrantInterval: freeDefaults.creditGrantInterval,
      topupAllowed: freeDefaults.topupAllowed,
      canDeploy: freeDefaults.canDeploy,
      supportType: freeDefaults.supportType,
      githubIntegration: freeDefaults.githubIntegration,
      customFeatures: freeDefaults.customFeatures,
      canDelete: freeDefaults.canDelete,
      projectCount,
      deployedCount,
      subscriptionStatus: null,
      paymentStatus: null,
      activePaymentMethod: null,
      message: "",
      pricingPlan: freeDefaults.pricingPlan,
      discountPercent: freeDefaults.discountPercent,
      billingInterval: freeDefaults.billingInterval,
      start_date: null,
      next_charge_date: null,
      isIntro: 0,
    };

    // ==============================
    // NO SUBSCRIPTION
    // ==============================
    if (!subscriptionData.length) {
      response.allowProjectCreate = hasCredits;

      response.message = response.allowProjectCreate
        ? `Free plan active. Credits available: ${response.creditBalance}.`
        : "No credits left. Please buy a plan/topup to continue.";

      return res.json(response);
    }

    const subscription = subscriptionData[0];

    response.subscriptionStatus = subscription.status;
    response.start_date = subscription.start_date;
    response.next_charge_date = subscription.next_charge_date;

    // ==============================
    // PAYMENT METHOD
    // ==============================
    const paymentData = await getLatestPayment(subscription.subscription_id);

    if (paymentData.length) {
      const payment = paymentData[0];
      response.paymentStatus = payment.status;

      if (payment.status === "SUCCESS" || payment.status === "AUTH") {
        if (payment.payment_method === "card") {
          response.activePaymentMethod = {
            type: "card",
            network: payment.card_network,
            country: payment.card_country,
            bank: payment.card_bank_name,
            card_number: payment.card_number,
          };
        }

        if (payment.payment_method === "upi") {
          response.activePaymentMethod = {
            type: "upi",
            upi_id: payment.upi_id,
          };
        }
      }
    }

    // ==============================
    // ACCESS CONDITIONS
    // ==============================

    const nextChargeTime = subscription.next_charge_date
      ? new Date(subscription.next_charge_date).getTime()
      : null;

    const isActiveSubscription = subscription.status === "ACTIVE";

    const isBankApprovalPending =
      subscription.status === "BANK_APPROVAL_PENDING";

    const isCancelledStatus =
      subscription.status === "CANCELLED" ||
      subscription.status === "CUSTOMER_CANCELLED";

    const isCancelledButValid =
      isCancelledStatus && nextChargeTime && nextChargeTime > now;

    const hasAccess =
      isActiveSubscription || isCancelledButValid || isBankApprovalPending;

    // ==============================
    // USER HAS ACCESS
    // ==============================
    if (hasAccess) {
      response.access = true;

      response.planKey = subscription.plan_key || null;
      response.planType =
        subscription.plan_type ||
        subscription.user_plan_type ||
        subscription.plan_key;
      response.planName = subscription.plan_name;
      response.creditsPerCycle = Number(subscription.credits_per_cycle || 0);
      response.creditGrantInterval =
        subscription.credit_grant_interval || "MONTH";
      response.topupAllowed = Number(subscription.topup_allowed || 0);
      response.canDeploy = Number(subscription.can_deploy || 0);
      response.supportType = subscription.support_type || "NONE";
      response.githubIntegration = Number(subscription.github_integration || 0);
      response.customFeatures = Number(subscription.custom_features || 0);
      response.canDelete = Number(subscription.can_delete || 0);
      response.pricingPlan = subscription.display_amount;
      response.discountPercent = Number(subscription.discount_percent || 0);
      response.billingInterval = subscription.billing_interval;
      response.isIntro = Number(subscription.is_intro || 0);

      response.allowProjectCreate = hasCredits;

      // PROJECT LIMIT HIT
      if (!response.allowProjectCreate) {
        response.message =
          "No credits left. Please renew/upgrade or topup to continue.";
      }

      // BANK APPROVAL PENDING
      else if (isBankApprovalPending) {
        response.message =
          "Your payment was successful. Bank approval is pending and usually completes within a few minutes.";
      }

      // CANCELLED BUT STILL VALID
      else if (isCancelledStatus) {
        const accessDate = new Date(
          subscription.next_charge_date,
        ).toDateString();

        response.message = `Your subscription has been cancelled but remains active until ${accessDate}.`;
      }

      // ACTIVE PLAN
      else {
        response.message = `Active ${subscription.plan_name} plan. Credits available: ${response.creditBalance}.`;
      }

      return res.json(response);
    }

    // ==============================
    // EXPIRED → FREE PLAN
    // ==============================

    response.subscriptionStatus = null;
    response.paymentStatus = null;
    response.activePaymentMethod = null;
    response.start_date = null;
    response.next_charge_date = null;

    response.planKey = freeDefaults.planKey;
    response.planType = freeDefaults.planType;
    response.planName = freeDefaults.planName;
    response.creditsPerCycle = freeDefaults.creditsPerCycle;
    response.creditGrantInterval = freeDefaults.creditGrantInterval;
    response.topupAllowed = freeDefaults.topupAllowed;
    response.canDeploy = freeDefaults.canDeploy;
    response.supportType = freeDefaults.supportType;
    response.githubIntegration = freeDefaults.githubIntegration;
    response.customFeatures = freeDefaults.customFeatures;
    response.canDelete = freeDefaults.canDelete;
    response.pricingPlan = freeDefaults.pricingPlan;
    response.discountPercent = freeDefaults.discountPercent;
    response.billingInterval = freeDefaults.billingInterval;
    response.isIntro = 0;

    response.allowProjectCreate = hasCredits;

    response.message = response.allowProjectCreate
      ? `Free plan active. Credits available: ${response.creditBalance}.`
      : "No credits left. Please buy a plan/topup to continue.";

    return res.json(response);
  } catch (err) {
    console.error("Subscription check error:", err);

    return res.status(500).json({
      success: false,
      access: false,
      allowProjectCreate: false,
      message: "Something went wrong while fetching subscription status.",
    });
  }
};

export const cancelSubscription = async (req, res) => {
  try {
    const userId = req.user.id;

    // 1️⃣ Get user's subscription
    const subscriptionData = await getUserSubscription(userId);

    if (!subscriptionData.length) {
      return res.status(400).json({
        success: false,
        message: "No active subscription found",
      });
    }

    const subscription = subscriptionData[0];

    const baseUrl =
      process.env.CASHFREE_ENVIRONMENT === "production"
        ? "https://api.cashfree.com/pg"
        : "https://sandbox.cashfree.com/pg";

    const url = `${baseUrl}/subscriptions/${subscription.subscription_id}/manage`;

    // 2️⃣ Call Cashfree Manage API
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "x-api-version": "2025-01-01",
        "x-client-id": process.env.CASHFREE_APP_ID,
        "x-client-secret": process.env.CASHFREE_SECRET_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        subscription_id: subscription.subscription_id,
        action: "CANCEL",
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(400).json({
        success: false,
        message: data.message || "Cancellation failed",
      });
    }

    // ❗ DO NOT update DB manually
    // Wait for webhook -> CUSTOMER_CANCELLED

    return res.json({
      success: true,
      message: "Subscription cancellation initiated",
    });
  } catch (err) {
    console.error("Cancel subscription error:", err);
    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};

export const getUserTemplates = async (req, res) => {
  try {
    const userId = req.user.id;
    const { clientEnquryId } = req.body;
    const originalInquiry = await getSecureData(
      "tbl_clientlnqueries",
      `WHERE public_id = ?`,
      [clientEnquryId],
    );

    if (!originalInquiry.length) {
      return res.status(404).json({
        status: 404,
        success: false,
        message: "Project not found",
        data: [],
        templateExists: false,
      });
    }
    const userInquriesTemplate = await getUserTemplatesByInquiry(
      userId,
      originalInquiry[0].id,
    );

    if (userInquriesTemplate.length > 0) {
      return res.json({
        status: 200,
        success: true,
        message: "Template already exist",
        data: userInquriesTemplate,
        is_project_deployed: originalInquiry[0].project_deployed,
        project_status: originalInquiry[0].projectStatus,
        deployed_url: originalInquiry[0].deployed_url,
        templateExists: true,
        variation_no: originalInquiry[0].variation_no,
      });
    } else {
      return res.json({
        status: 200,
        success: false,
        message: "Template not exist",
        data: [],
        is_project_deployed: originalInquiry[0].project_deployed,
        project_status: originalInquiry[0].projectStatus,
        deployed_url: originalInquiry[0].deployed_url,
        templateExists: false,
      });
    }
  } catch (err) {
    console.error("Get subscription error:", err);
    res.status(500).json({
      success: false,
      message: "Something went wrong while fetching subscription",
    });
  }
};

export const getAllPlans = async (req, res) => {
  try {
    const {
      billing_interval,
      plan_type,
      project_limit,
      template_limit,
      include_free = "1",
      currency,
    } = req.query;

    const normalizedBillingInterval = billing_interval
      ? String(billing_interval).toUpperCase()
      : null;
    const normalizedPlanType = plan_type
      ? String(plan_type).toUpperCase()
      : null;
    const parsedProjectLimit = project_limit
      ? Number.parseInt(project_limit, 10)
      : null;
    const parsedTemplateLimit = template_limit
      ? Number.parseInt(template_limit, 10)
      : null;
    const includeFree = String(include_free) !== "0";
    const authorizationHeader = req.headers?.authorization || "";
    let usedPlanKeys = new Set();
    let currentPlanKey = null;

    if (
      normalizedBillingInterval &&
      !["MONTH", "YEAR", "QUARTER", "3_MONTHS"].includes(
        normalizedBillingInterval,
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "billing_interval must be MONTH, YEAR, or QUARTER",
      });
    }

    if (
      normalizedPlanType &&
      !["FREE", "PRO", "BUSINESS"].includes(normalizedPlanType)
    ) {
      return res.status(400).json({
        success: false,
        message: "plan_type must be FREE, PRO, or BUSINESS",
      });
    }

    if (
      project_limit &&
      (!Number.isInteger(parsedProjectLimit) || parsedProjectLimit < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "project_limit must be a valid non-negative integer",
      });
    }

    if (
      template_limit &&
      (!Number.isInteger(parsedTemplateLimit) || parsedTemplateLimit < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "template_limit must be a valid non-negative integer",
      });
    }

    if (
      typeof authorizationHeader === "string" &&
      authorizationHeader.startsWith("Bearer ")
    ) {
      try {
        const token = authorizationHeader.slice(7).trim();
        const decodedToken = jwt.verify(token, JWT_SECRET);
        const userId = Number.parseInt(
          decodedToken?.data?.id || decodedToken?.id,
          10,
        );

        if (Number.isInteger(userId) && userId > 0) {
          const allUserSubscriptions = await getSecureData(
            "user_subscriptions",
            "WHERE user_id = ?",
            [userId],
          );

          usedPlanKeys = new Set(
            allUserSubscriptions.map((subscription) =>
              String(subscription.plan_key),
            ),
          );

          const currentSubscriptionRows = await db.query(
            `SELECT us.plan_key
             FROM user_subscriptions us
             JOIN subscription_plans sp
               ON sp.plan_key = us.plan_key
              AND sp.is_active = 1
             WHERE us.user_id = ?
               AND us.status = 'ACTIVE'
             ORDER BY
               CASE
                 WHEN us.status = 'ACTIVE' THEN 0
                 ELSE 1
               END,
               us.created_at DESC
             LIMIT 1`,
            [userId],
          );

          if (currentSubscriptionRows.length > 0) {
            currentPlanKey = String(currentSubscriptionRows[0].plan_key || "");
          }
        }
      } catch (error) {
        usedPlanKeys = new Set();
        currentPlanKey = null;
      }
    }

    let targetCurrency = currency
      ? String(currency).trim().toUpperCase()
      : null;

    if (!targetCurrency) {
      // 1. Detect country from Cloudflare / standard headers
      const countryCode = String(
        req.headers["cf-ipcountry"] || req.headers["x-country-code"] || "",
      )
        .trim()
        .toUpperCase();
      // 2. Detect country from Browser Accept-Language header (e.g. "en-IN", "hi-IN", "hi")
      const acceptLanguage = String(
        req.headers["accept-language"] || "",
      ).toUpperCase();

      if (
        countryCode === "IN" ||
        acceptLanguage.includes("IN") ||
        acceptLanguage.includes("HI")
      ) {
        targetCurrency = "INR";
      } else if (countryCode !== "" || acceptLanguage !== "") {
        // If some other country/language is explicitly detected
        targetCurrency = "USD";
      } else {
        // Fallback if completely undetected
        targetCurrency = "INR";
      }
    }

    if (targetCurrency !== "INR" && targetCurrency !== "USD") {
      targetCurrency = "INR"; // Default fallback to INR
    }

    const allPlansRaw = await getSecureData(
      "subscription_plans",
      "WHERE is_active = 1 AND (UPPER(currency) = ? OR plan_type = 'FREE') ORDER BY amount ASC",
      [targetCurrency],
    );

    let creditPlanRows = [];
    try {
      creditPlanRows = await getSecureData(
        "credit_plans",
        "WHERE plan_source_type = 'SUBSCRIPTION' AND is_active = 1",
      );
    } catch (error) {
      if (String(error?.code || "").toUpperCase() !== "ER_NO_SUCH_TABLE") {
        throw error;
      }
      creditPlanRows = [];
    }

    const creditPlanBySubscriptionKey = new Map(
      creditPlanRows
        .filter((row) => row.subscription_plan_key || row.subscription_plan_id)
        .map((row) => [
          row.subscription_plan_id
            ? String(row.subscription_plan_id)
            : String(row.subscription_plan_key),
          row,
        ]),
    );

    const allPlans = includeFree
      ? allPlansRaw
      : allPlansRaw.filter((plan) => plan.plan_type !== "FREE");

    let filteredPlans = [...allPlans];

    if (normalizedBillingInterval) {
      filteredPlans = filteredPlans.filter((plan) => {
        const planType = String(plan.plan_type || "").toUpperCase();
        if (includeFree && planType === "FREE") {
          return true;
        }

        const planInterval = String(plan.billing_interval || "").toUpperCase();
        if (normalizedBillingInterval === "MONTH") {
          return planInterval === "MONTH" || planInterval === "QUARTER";
        }

        return planInterval === normalizedBillingInterval;
      });
    }

    if (normalizedPlanType) {
      filteredPlans = filteredPlans.filter(
        (plan) => String(plan.plan_type).toUpperCase() === normalizedPlanType,
      );
    }

    if (Number.isInteger(parsedProjectLimit)) {
      filteredPlans = filteredPlans.filter((plan) => {
        const mappedCreditPlan =
          creditPlanBySubscriptionKey.get(String(plan.id)) ||
          creditPlanBySubscriptionKey.get(String(plan.plan_key || "")) ||
          null;
        return (
          Number(mappedCreditPlan?.max_projects || 0) === parsedProjectLimit
        );
      });
    }

    if (Number.isInteger(parsedTemplateLimit)) {
      filteredPlans = filteredPlans.filter((plan) => {
        const mappedCreditPlan =
          creditPlanBySubscriptionKey.get(String(plan.id)) ||
          creditPlanBySubscriptionKey.get(String(plan.plan_key || "")) ||
          null;
        return Number(mappedCreditPlan?.max_pages || 0) === parsedTemplateLimit;
      });
    }

    const groupedPlans = {
      free: [],
      pro: [],
      business: [],
    };

    filteredPlans.forEach((plan) => {
      const normalizedPlanKey = String(plan.plan_key || "");
      const mappedCreditPlan =
        creditPlanBySubscriptionKey.get(String(plan.id)) ||
        creditPlanBySubscriptionKey.get(normalizedPlanKey) ||
        null;

      const isFree = String(plan.plan_type || "").toUpperCase() === "FREE";
      const enrichedPlan = {
        ...plan,
        currency: isFree ? targetCurrency : plan.currency,
        display_currency: isFree ? targetCurrency : plan.display_currency,
        credits_per_cycle: Number(mappedCreditPlan?.credit_points || 0),
        credit_grant_interval: resolveCreditGrantInterval({
          creditPlanGrantCycle: mappedCreditPlan?.grant_cycle,
          fallbackInterval: "MONTH",
        }),
        max_projects: Number(mappedCreditPlan?.max_projects || 1),
        max_pages: Number(mappedCreditPlan?.max_pages || 1),
        topup_allowed: Number(mappedCreditPlan?.topup_allowed || 0),
        can_deploy: Number(mappedCreditPlan?.can_deploy || 0),
        support_type: mappedCreditPlan?.support_type || "NONE",
        github_integration: Number(mappedCreditPlan?.github_integration || 0),
        custom_features: Number(mappedCreditPlan?.custom_features || 0),
        can_delete: Number(mappedCreditPlan?.can_delete || 0),
        credit_plan_key: mappedCreditPlan?.credit_plan_key || null,
        is_plan_used: usedPlanKeys.has(normalizedPlanKey),
        is_current_plan: currentPlanKey === normalizedPlanKey,
      };

      const normalizedType = String(plan.plan_type || "").toUpperCase();
      if (normalizedType === "FREE") {
        groupedPlans.free.push(enrichedPlan);
        return;
      }

      if (normalizedType === "PRO") {
        groupedPlans.pro.push(enrichedPlan);
        return;
      }

      if (normalizedType === "BUSINESS") {
        groupedPlans.business.push(enrichedPlan);
      }
    });

    return res.json({
      status: 200,
      success: true,
      message: "Plans fetched successfully",
      data: groupedPlans,
    });
  } catch (err) {
    console.error("Subscription check error:", err);
    return res.status(500).json({
      success: false,
      access: false,
      allowProjectCreate: false,
      message: "Something went wrong while fetching subscription status.",
    });
  }
};

export const getCreditBalance = async (req, res) => {
  try {
    const userId = req.user.id;
    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });

    const wallet = await getCreditBalanceByUserId(userId);
    if (!wallet) {
      return handleSuccess(res, 200, "Credit wallet fetched", {
        balance_credits: 0,
        plan_credits_balance: 0,
        topup_credits_balance: 0,
        lifetime_earned: 0,
        plan_credits_lifetime_earned: 0,
        topup_credits_lifetime_earned: 0,
        lifetime_used: 0,
        status: "ACTIVE",
      });
    }

    return handleSuccess(res, 200, "Credit wallet fetched", {
      balance_credits: Number(wallet.balance_credits || 0),
      plan_credits_balance: Number(wallet.plan_credits_balance || 0),
      topup_credits_balance: Number(wallet.topup_credits_balance || 0),
      lifetime_earned: Number(wallet.lifetime_earned || 0),
      plan_credits_lifetime_earned: Number(
        wallet.plan_credits_lifetime_earned || 0,
      ),
      topup_credits_lifetime_earned: Number(
        wallet.topup_credits_lifetime_earned || 0,
      ),
      lifetime_used: Number(wallet.lifetime_used || 0),
      status: wallet.status || "ACTIVE",
      last_grant_at: wallet.last_grant_at || null,
      last_debit_at: wallet.last_debit_at || null,
      updated_at: wallet.updated_at || null,
    });
  } catch (error) {
    console.error("getCreditBalance error:", error);
    return handleError(res, 500, "Failed to fetch credit wallet");
  }
};

export const getCreditHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const parsedPage = parsePositiveIntWithBounds(req.query.page, {
      min: 1,
      max: 1000000,
    });
    const parsedLimit = parsePositiveIntWithBounds(req.query.limit, {
      min: 1,
      max: 100,
    });

    const page = parsedPage || 1;
    const limit = parsedLimit || 20;
    const offset = (page - 1) * limit;

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });

    const history = await getCreditHistoryByUserId({
      userId,
      limit,
      offset,
    });

    return handleSuccess(res, 200, "Credit history fetched", {
      page,
      limit,
      total: history.total,
      items: history.rows,
    });
  } catch (error) {
    console.error("getCreditHistory error:", error);
    return handleError(res, 500, "Failed to fetch credit history");
  }
};

export const tempalteDeployed = async (req, res) => {
  try {
    const userId = req.user.id;
    const { publicInquiryId, publicTemplateId } = req.body;
    const deploymentDomainType = String(
      req.body?.deploymentDomainType || "creativeai",
    )
      .trim()
      .toLowerCase();
    const customDomain = String(req.body?.customDomain || "")
      .trim()
      .toLowerCase();

    const requiredCredits = await getCreditActionCost("DEPLOYMENT_SETUP", 50);

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);
    const currentPlanCredits = Number(wallet?.plan_credits_balance || 0);
    const currentTopupCredits = Number(wallet?.topup_credits_balance || 0);

    if (currentCredits < requiredCredits) {
      return res.status(403).json({
        success: false,
        message: `Insufficient credits for deployment. Required ${requiredCredits}, available ${currentCredits}.`,
      });
    }

    const subscriptionData = await getUserSubscription(userId);

    if (!subscriptionData.length) {
      return res.status(403).json({
        success: false,
        message: "Subscription required to deploy template",
      });
    }

    const subscription = subscriptionData[0];
    const now = new Date();

    const validSubscription =
      subscription.status === "ACTIVE" ||
      (subscription.status === "CANCELLED" &&
        subscription.next_charge_date &&
        new Date(subscription.next_charge_date) > now);

    if (!validSubscription) {
      return res.status(403).json({
        success: false,
        message: "Subscription inactive",
      });
    }

    const inquiry = await getSecureData(
      "tbl_clientlnqueries",
      `WHERE public_id=? AND userId=?`,
      [publicInquiryId, userId],
    );

    if (!inquiry.length) {
      return res.status(404).json({
        success: false,
        message: "Inquiry not found",
      });
    }

    const inquiryId = inquiry[0].id;

    const templateRelation = await getData(
      "user_templates_no",
      `WHERE public_template_id='${publicTemplateId}' AND inquiry_id=${inquiryId} AND user_id=${userId}`,
    );

    if (!templateRelation.length) {
      return res.status(404).json({
        success: false,
        message: "Template not found for this inquiry",
      });
    }

    const selectedTemplate = templateRelation[0];
    const buildStatus = Number(selectedTemplate.build_status || 0);
    const reactBuildUrl = String(selectedTemplate.react_build_url || "").trim();
    const isCreativeDomainDeploy = deploymentDomainType === "creativeai";
    const isCustomDomainDeploy = deploymentDomainType === "custom";

    if (!isCreativeDomainDeploy && !isCustomDomainDeploy) {
      return res.status(400).json({
        success: false,
        message: "deploymentDomainType must be either 'creativeai' or 'custom'",
      });
    }

    if (
      isCustomDomainDeploy &&
      (!customDomain ||
        !/^(?=.{4,253}$)(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,63}$/i.test(
          customDomain,
        ))
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid customDomain is required for custom deployment",
      });
    }

    if (buildStatus !== 1) {
      return res.status(400).json({
        success: false,
        message: "Template build not completed",
      });
    }

    if (!reactBuildUrl) {
      return res.status(400).json({
        success: false,
        message: "Template deploy URL not available",
      });
    }

    await updateData(
      "tbl_clientlnqueries",
      {
        project_deployed: isCreativeDomainDeploy ? 1 : 0,
        deployed_template_id: selectedTemplate.id,
        deployed_url: isCreativeDomainDeploy ? reactBuildUrl : null,
        projectStatus: isCreativeDomainDeploy ? 1 : 0,
      },
      `WHERE id=${inquiryId}`,
    );

    await updateData(
      "user_templates_no",
      { selected_deployment: 0 },
      `WHERE inquiry_id=${inquiryId} AND user_id=${userId}`,
    );

    await updateData(
      "user_templates_no",
      { selected_deployment: 1 },
      `WHERE id=${selectedTemplate.id} AND user_id=${userId}`,
    );

    if (isCustomDomainDeploy) {
      await db.query(
        `INSERT INTO custom_domain_deployment_requests (
          user_id,
          inquiry_id,
          template_id,
          public_inquiry_id,
          public_template_id,
          custom_domain,
          request_status,
          requested_at,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON DUPLICATE KEY UPDATE
          template_id = VALUES(template_id),
          public_template_id = VALUES(public_template_id),
          custom_domain = VALUES(custom_domain),
          request_status = 'PENDING',
          requested_at = CURRENT_TIMESTAMP,
          processed_at = NULL,
          updated_at = CURRENT_TIMESTAMP`,
        [
          userId,
          inquiryId,
          selectedTemplate.id,
          publicInquiryId,
          publicTemplateId,
          customDomain,
        ],
      );

      const userRows = await getSecureData(
        "tbl_users",
        "WHERE id = ? LIMIT 1",
        [userId],
      );
      const userProfile = userRows[0] || {};

      try {
        await sendCustomDomainDeploymentEmails({
          userName: userProfile.name || "User",
          userEmail: userProfile.email,
          projectName: inquiry[0].clientProjectName || "Custom Domain Project",
          customDomain,
          publicInquiryId,
          publicTemplateId,
          requestedAt: new Date(),
        });
      } catch (mailError) {
        console.error(
          "Custom domain deployment email send error:",
          mailError?.message || mailError,
        );
      }
    }

    const debitResult = await debitUserCredits({
      userId,
      credits: requiredCredits,
      sourceKey: "DEPLOYMENT_SETUP",
      referenceType: "TEMPLATE_DEPLOY",
      referenceId: `${publicInquiryId}:${publicTemplateId}`,
      metaJson: {
        public_inquiry_id: publicInquiryId,
        public_template_id: publicTemplateId,
      },
    });

    if (!debitResult.debited && debitResult.reason === "INSUFFICIENT_CREDITS") {
      return res.status(403).json({
        success: false,
        message: `Invalid Credit Balance. Required ${requiredCredits}, available ${Number(debitResult.balanceCredits || 0)}.`,
      });
    }

    return res.json({
      success: true,
      message: isCustomDomainDeploy
        ? "Your deployment will be completed on your custom domain within 24 to 48 hours."
        : "Template deployed successfully",
      deploymentDomainType,
      customDomain: isCustomDomainDeploy ? customDomain : null,
      deployedUrl: isCreativeDomainDeploy ? reactBuildUrl : null,
      creditsDebited: debitResult.debited ? requiredCredits : 0,
      creditsBalance: Number(debitResult.balanceCredits || currentCredits),
      planCreditsBalance: Number(
        debitResult.planCreditsBalance || currentPlanCredits,
      ),
      topupCreditsBalance: Number(
        debitResult.topupCreditsBalance || currentTopupCredits,
      ),
    });
  } catch (err) {
    console.error("Template deploy error:", err);

    return res.status(500).json({
      success: false,
      message: "Something went wrong",
    });
  }
};
export const getClientProjectDetails = async (req, res) => {
  try {
    const { id } = req.user;
    const { templateId } = req.body;
    const templateData = await getSecureData(
      "user_templates_no",
      `WHERE public_template_id = ? AND user_id = ?`,
      [templateId, id],
    );

    if (templateData.length == 0) {
      return handleError(res, 200, "Project not found");
    }
    const result = await getSecureData(
      "tbl_clientlnqueries",
      `WHERE id = ? AND userId = ?`,
      [templateData[0].inquiry_id, id],
    );
    const users = await getSecureData("tbl_users", `where id = ?`, [id]);
    const projects = await getSecureData("builder_projects", `WHERE id = ?`, [
      result[0].projectId,
    ]);
    result[0].clientName = users[0].name;
    result[0].clientProjectLogo =
      result[0].clientProjectLogo !== ""
        ? result[0].clientProjectLogo
        : (projects[0] && projects[0].projectImage) || "";

    if (!result.length) {
      return handleError(res, 404, Msg.userNotFound);
    }
    return handleSuccess(res, 200, "Project fetched successfully", result);
  } catch (error) {
    console.error(error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

export const serveProject = async (req, res) => {
  const { id } = req.params;

  const indexPath = path.join(
    process.cwd(),
    "public/projects",
    id,
    "index.html",
  );

  console.log("Hitting PRoject API");

  res.sendFile(indexPath);
};

export const serveCustomizationAsset = async (req, res) => {
  try {
    const { projectId, fileName } = req.params;
    const REACT_PROJECTS_ROOT = path.join(process.cwd(), "tmp", "react-gen");
    const filePath = path.join(
      REACT_PROJECTS_ROOT,
      projectId,
      "public",
      "assets",
      "custom",
      fileName,
    );

    return res.sendFile(filePath);
  } catch (error) {
    console.error("[Customization Asset] Serve error:", error);

    return res.status(404).send("Asset not found");
  }
};

export const getPreview = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await getSecureData(
      "user_templates_no",
      "WHERE public_template_id = ?",
      [id],
    );

    if (!result.length) {
      return res.status(404).json({ message: "Template not found" });
    }
    return res.redirect(result[0].react_build_url);
  } catch (error) {
    console.error("Preview Error:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const generateInquiry = async (req, res) => {
  try {
    const { sd: projectId, user_prompt } = req.body;

    const finalPromptData = JSON.parse(user_prompt);

    const prompt = finalPromptData.prompt;
    const projectMode = finalPromptData.projectMode;
    const assets = finalPromptData.assets;
    const userId = req.user?.id;
    
    if (!userId) {
      return handleError(res, 401, "Unauthorized");
    }

    if (!prompt) {
      return handleError(res, 400, "user_prompt is required");
    }

    await ensureCreditWalletForUser(userId, { grantSignupBonus: false });
    const wallet = await getCreditBalanceByUserId(userId);
    const currentCredits = Number(wallet?.balance_credits || 0);

    const projectCountRows = await getUserProjectCountDeployedCount(userId);
    const totalProjects = Number(projectCountRows?.[0]?.total_projects || 0);
    const isFirstProject = totalProjects === 0;

    const standardProjectCost = await getCreditActionCost(
      "NEW_PROJECT_GENERATION",
      100,
    );
    const requiredCredits = isFirstProject ? 30 : standardProjectCost;

    if (currentCredits < requiredCredits) {
      return res.status(403).json({
        success: false,
        status: 403,
        type: "INSUFFICIENT_BALANCE",
        message: `Insufficient credits. Required ${requiredCredits}, available ${currentCredits}.`,
        data: {
          sourceKey: "NEW_PROJECT_GENERATION",
          requiredCredits,
          availableCredits: currentCredits,
        },
      });
    }

    const activeJob = await findAnyActiveProjectGenerationJobByUser(userId);
    if (activeJob) {
      return res.status(202).json({
        success: false,
        status: 202,
        message:
          "Your previous project is still being generated. Please wait for it to complete before starting a new one.",
        data: {
          jobId: activeJob.job_id,
          inquiryPublicId: activeJob.inquiry_public_id || null,
          jobStatus: activeJob.status,
          jobStage: activeJob.stage,
          progressMessage:
            activeJob.progress_message || "Project generation in progress",
        },
      });
    }

    let projectName = "New Project";
    let projectType = null;

    if (projectId) {
      const projects = await getSecureSelectedColumn(
        "id, projectName, type",
        "builder_projects",
        `WHERE id = ?`,
        [projectId],
      );

      if (projects && projects.length > 0) {
        projectName = projects[0].projectName;
        projectType = projects[0].type;
      }
    }

    const publicId = crypto.randomUUID();

    const insertDataObj = {
      userId,
      projectId: projectId || null,
      project_type: projectType,
      public_id: publicId,
      // projectStatus: 4,
      clientProjectName: projectName,
      user_prompt: prompt,
      projectMode: projectMode || null,
    };

    const result = await insertClientInquries(insertDataObj);

    if (!result?.insertId) {
      return handleError(res, 500, "Failed to create inquiry");
    }

    return handleSuccess(res, 200, "Inquiry created", {
      public_id: publicId,
    });
  } catch (error) {
    console.error("generateInquiry Error:", error);
    return handleError(res, 500, "Internal Server Error");
  }
};

export const getAllAIModels = async (req, res) => {
  try {
    const result = await getSecureData(
      "ai_models",
      "WHERE status = 1 ORDER BY id ASC",
    );
    if (!result || result.length === 0) {
      return handleError(res, 400, "AI Models not found");
    }

    const formattedResult = result.map((model) => ({
      ...model,
      is_default: !!model.is_default,
    }));

    return handleSuccess(
      res,
      200,
      "AI Models retrieved successfully",
      formattedResult,
    );
  } catch (error) {
    console.error("Error in getAllAIModels:", error);
    return handleError(res, 500, Msg.internalServerError);
  }
};

/**
 * POST /api/user/feedback
 * Submit user feedback (churn survey OR satisfaction survey).
 *
 * Body (Option 1 - Churn Survey):
 *   { feedback_type: "churn_survey", reason: "...", feedback_text: "..." }
 *
 * Body (Option 2 - Satisfaction Survey):
 *   { feedback_type: "satisfaction_survey", rating: 4, feedback_text: "..." }
 */
export const submitUserFeedback = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return handleError(res, 401, "Unauthorized");
    }

    const {
      feedback_type = "satisfaction_survey",
      rating,
      reason,
      feedback_text,
      project_template_id,
    } = req.body;

    // Validate feedback_type
    const VALID_TYPES = ["churn_survey", "satisfaction_survey"];
    const effectiveFeedbackType = feedback_type || "satisfaction_survey";
    if (!VALID_TYPES.includes(effectiveFeedbackType)) {
      return handleError(
        res,
        400,
        `Invalid feedback_type. Allowed values: ${VALID_TYPES.join(", ")}`,
      );
    }

    // feedback_text is required
    if (!feedback_text || String(feedback_text).trim() === "") {
      return handleError(res, 400, "feedback_text is required");
    }

    // Type-specific validations
    if (effectiveFeedbackType === "churn_survey") {
      if (!reason || String(reason).trim() === "") {
        return handleError(res, 400, "reason is required for churn_survey");
      }
    }

    // rating is optional: if provided, must be 1 to 5
    if (rating !== undefined && rating !== null && rating !== "") {
      const ratingNum = Number(rating);
      if (isNaN(ratingNum) || ratingNum < 1 || ratingNum > 5) {
        return handleError(res, 400, "rating must be a number between 1 and 5");
      }
    }

    await insertUserFeedback(
      userId,
      effectiveFeedbackType,
      rating,
      reason,
      feedback_text,
      project_template_id,
    );

    return handleSuccess(res, 200, "Feedback submitted successfully", {});
  } catch (error) {
    console.error("submitUserFeedback error:", error);
    return handleError(res, 500, "Internal Server Error");
  }
};

export const createCustomDomain = async (req, res) => {
  try {
    const userId = req.user.id;
    const { templatePublicId, domain } = req.body;

    // Validate required fields
    if (!templatePublicId || !domain) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "templatePublicId and domain are required",
        data: [],
      });
    }

    // Normalize domain
    const normalizedDomain = domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "");

    // Basic domain format validation
    const domainRegex =
      /^(?=.{1,253}$)(?!-)(?:[a-zA-Z0-9-]{1,63}\.)+[a-zA-Z]{2,63}$/;

    if (!domainRegex.test(normalizedDomain)) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Please enter a valid domain name",
        data: [],
      });
    }

    // Check template belongs to user
    const template = await getSecureData(
      "user_templates_no",
      `WHERE public_template_id = ? AND user_id = ?`,
      [templatePublicId, userId],
    );

    if (!template.length) {
      return res.status(404).json({
        status: 404,
        success: false,
        message: "Project not found",
        data: [],
      });
    }

    const templateData = template[0];
    const previewId = templateData.preview_id;

    // Check whether domain is already connected
    const existingDomain = await getSecureData(
      "custom_domains",
      `WHERE domain = ? LIMIT 1`,
      [normalizedDomain],
    );

    if (existingDomain.length) {
      return res.status(409).json({
        status: 409,
        success: false,
        message: "This domain is already connected",
        data: [],
      });
    }

    // Generate unique verification token
    const verificationToken = `ca_${crypto.randomUUID().replace(/-/g, "")}`;

    // Create domain
    const domainData = {
      template_public_id: templatePublicId,
      preview_id: previewId,
      user_id: userId,
      domain: normalizedDomain,
      verification_token: verificationToken,
      status: "pending",
      is_primary: 0,
      ssl_status: "pending",
    };

    const domainId = await insertData("custom_domains", domainData);

    // DNS configuration
    const dnsConfig = {
      a: {
        type: "A",
        name: "@",
        value: process.env.CUSTOM_DOMAIN_IP,
      },
      txt: {
        type: "TXT",
        name: "_creativeai",
        value: `creativeai-verification=${verificationToken}`,
      },
    };

    return res.status(201).json({
      status: 201,
      success: true,
      message: "Domain added successfully. Please configure the DNS records.",
      data: {
        id: domainId,
        templatePublicId,
        previewId,
        domain: normalizedDomain,
        status: "pending",
        sslStatus: "pending",
        dns: dnsConfig,
      },
    });
  } catch (err) {
    console.error("Create custom domain error:", err);

    return res.status(500).json({
      status: 500,
      success: false,
      message: "Something went wrong while adding custom domain",
      data: [],
    });
  }
};

export const verifyCustomDomain = async (req, res) => {
  try {
    const userId = req.user.id;
    const { templatePublicId } = req.body;

    // Validate template public ID
    if (!templatePublicId) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Template public ID is required",
        data: [],
      });
    }

    // --------------------------------------------------
    // 1. Get custom domain using templatePublicId
    // --------------------------------------------------

    const domainData = await getSecureData(
      "custom_domains",
      `WHERE template_public_id = ?
       AND user_id = ?
       AND status != 'disabled'
       ORDER BY id DESC
       LIMIT 1`,
      [templatePublicId, userId],
    );

    if (!domainData.length) {
      return res.status(404).json({
        status: 404,
        success: false,
        message: "Custom domain not found",
        data: [],
      });
    }

    // Domain record
    const customDomain = domainData[0];

    // Domain ID internally fetched from DB
    const domainId = customDomain.id;

    const domain = customDomain.domain;
    const verificationToken = customDomain.verification_token;

    // --------------------------------------------------
    // 2. Expected VPS IP
    // --------------------------------------------------

    const expectedIp = process.env.CUSTOM_DOMAIN_IP;

    if (!expectedIp) {
      return res.status(500).json({
        status: 500,
        success: false,
        message: "Custom domain IP is not configured",
        data: [],
      });
    }

    // --------------------------------------------------
    // 3. Check A Record
    // --------------------------------------------------
    let aRecordVerified = false;
    let aRecordNotFound = false;
    let resolvedIps = [];

    try {
      resolvedIps = await dns.resolve4(domain);

      aRecordVerified = resolvedIps.includes(expectedIp);
    } catch (dnsError) {
      console.error("A record DNS error:", dnsError.message);

      if (dnsError.code === "ENOTFOUND" || dnsError.code === "ENODATA") {
        aRecordNotFound = true;
      }
    }

    // --------------------------------------------------
    // 4. Check TXT Record
    // --------------------------------------------------

    let txtRecordVerified = false;
    let txtRecordNotFound = false;
    let txtRecords = [];

    try {
      txtRecords = await dns.resolveTxt(`_creativeai.${domain}`);

      const expectedTxt = `creativeai-verification=${verificationToken}`;

      const flattenedTxtRecords = txtRecords.map((record) =>
        Array.isArray(record) ? record.join("") : record,
      );

      txtRecordVerified = flattenedTxtRecords.includes(expectedTxt);
    } catch (dnsError) {
      console.error("TXT record DNS error:", dnsError.message);

      if (dnsError.code === "ENOTFOUND" || dnsError.code === "ENODATA") {
        txtRecordNotFound = true;
      }
    }

    // --------------------------------------------------
    // 5. DNS verification failed
    // --------------------------------------------------
    // Step 1: DNS verification
    if (!aRecordVerified || !txtRecordVerified) {
      const dnsNotFound = aRecordNotFound || txtRecordNotFound;

      return res.status(400).json({
        status: 400,
        success: false,
        message: dnsNotFound
          ? "DNS records are not available yet. Please wait 2–3 minutes and try again."
          : "DNS verification failed. Please check your DNS records and try again.",
        data: {
          aRecordVerified,
          txtRecordVerified,
        },
      });
    }

    // Step 2: DNS verified
    await updateSecureData(
      "custom_domains",
      {
        status: "verified",
        verified_at: new Date(),
      },
      `WHERE id = ? AND user_id = ?`,
      [domainId, userId],
    );

    // Step 3: SSL
    const sslResult = await userService.setupCustomDomainSSL(domain);
    console.log("sslResult", sslResult);
    if (!sslResult.success) {
      await updateSecureData(
        "custom_domains",
        {
          ssl_status: "failed",
          status: "verified",
        },
        `WHERE id = ? AND user_id = ?`,
        [domainId, userId],
      );

      return res.status(500).json({
        status: 500,
        success: false,
        message: "DNS verified but SSL setup failed",
        data: {
          domain,
          status: "verified",
          sslStatus: "failed",
        },
      });
    }

    // Step 4: Everything successful
    await updateSecureData(
      "custom_domains",
      {
        status: "active",
        ssl_status: "active",
      },
      `WHERE id = ? AND user_id = ?`,
      [domainId, userId],
    );

    // Final response
    return res.status(200).json({
      status: 200,
      success: true,
      message: "Domain connected successfully",
      data: {
        domain,
        status: "active",
        sslStatus: "active",
      },
    });
  } catch (err) {
    console.error("Verify custom domain error:", err);

    return res.status(500).json({
      status: 500,
      success: false,
      message: "Something went wrong while verifying the domain",
      data: [],
    });
  }
};

export const getCustomDomain = async (req, res) => {
  try {
    const userId = req.user.id;
    const { templatePublicId } = req.body;

    if (!templatePublicId) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Template public ID is required",
        data: [],
      });
    }

    const domainData = await getSecureData(
      "custom_domains",
      `WHERE template_public_id = ?
       AND user_id = ?
       AND status != 'disabled'
       ORDER BY id DESC
       LIMIT 1`,
      [templatePublicId, userId],
    );

    // No domain connected
    if (!domainData.length) {
      return res.status(200).json({
        status: 200,
        success: true,
        message: "No custom domain connected",
        data: {
          exists: false,
          domain: null,
          status: null,
          sslStatus: null,
          dns: null,
        },
      });
    }

    const domain = domainData[0];

    const verificationToken = domain.verification_token;

    const dns = {
      a: {
        type: "A",
        name: "@",
        value: process.env.CUSTOM_DOMAIN_IP,
      },
      txt: {
        type: "TXT",
        name: "_creativeai",
        value: `creativeai-verification=${verificationToken}`,
      },
    };

    return res.status(200).json({
      status: 200,
      success: true,
      message: "Custom domain details fetched successfully",
      data: {
        exists: true,

        id: domain.id,

        templatePublicId: domain.template_public_id,

        previewId: domain.preview_id,

        domain: domain.domain,

        status: domain.status,

        sslStatus: domain.ssl_status,

        verifiedAt: domain.verified_at,

        createdAt: domain.created_at,

        updatedAt: domain.updated_at,

        dns,
      },
    });
  } catch (err) {
    console.error("Get custom domain error:", err);

    return res.status(500).json({
      status: 500,
      success: false,
      message: "Something went wrong while fetching custom domain",
      data: [],
    });
  }
};

export const serveCustomDomainProject = async (req, res) => {
  try {
    const host = req.hostname;

    const domainData = await userService.getCustomDomainByHost(host);

    if (!domainData) {
      return res.status(404).send("Domain not connected");
    }

    const previewId = domainData.preview_id;

    const indexPath = path.join(
      process.cwd(),
      "public",
      "projects",
      previewId,
      "index.html",
    );

    try {
      await fs.access(indexPath);
    } catch {
      return res.status(404).send("Project not found");
    }

    let html = await fs.readFile(indexPath, "utf8");

    // Generated project's preview path → custom domain root
    html = html.replace(new RegExp(`/project/${previewId}/`, "g"), "/");

    return res.send(html);
  } catch (error) {
    console.error("Custom domain serving error:", error);
    return res.status(500).send("Something went wrong");
  }
};

export const serveCustomDomainAsset = async (req, res) => {
  try {
    const domainData = await userService.getCustomDomainByHost(req.hostname);

    if (!domainData.length) {
      return res.status(404).send("Domain not connected");
    }

    const previewId = domainData.preview_id;

    const relativePath = req.path.replace(/^\/assets\//, "");

    const filePath = path.join(
      process.cwd(),
      "public",
      "projects",
      previewId,
      "assets",
      relativePath,
    );

    console.log("📦 Custom asset:", filePath);

    try {
      await fs.access(filePath);
    } catch {
      return res.status(404).send("Asset not found");
    }

    if (relativePath.endsWith(".js")) {
      let js = await fs.readFile(filePath, "utf8");

      js = js.replace(
        new RegExp(`basename:"/project/${previewId}"`, "g"),
        `basename:"/"`,
      );

      res.setHeader("Content-Type", "application/javascript; charset=utf-8");

      return res.send(js);
    }

    return res.sendFile(filePath);
  } catch (error) {
    console.error("Custom domain asset error:", error);
    return res.status(404).send("Asset not found");
  }
};

export const serveCustomDomainFallback = async (req, res, next) => {
  try {
    const domainData = await getSecureData(
      "custom_domains",
      `WHERE domain = ?
       AND status = 'active'
       LIMIT 1`,
      [req.hostname.toLowerCase()],
    );

    if (!domainData.length) {
      return next();
    }

    const previewId = domainData[0].preview_id;

    const indexPath = path.join(
      process.cwd(),
      "public",
      "projects",
      previewId,
      "index.html",
    );

    try {
      await fs.access(indexPath);
    } catch {
      return res.status(404).send("Project not found");
    }

    let html = await fs.readFile(indexPath, "utf8");

    html = html.replace(new RegExp(`/project/${previewId}/`, "g"), "/");

    return res.send(html);
  } catch (error) {
    console.error("Custom domain fallback error:", error);
    return res.status(500).send("Something went wrong");
  }
};

export const userProjectSeen = async (req, res) => {
  try {
    const userId = req.user.id;
    const { templatePublicId } = req.body;

    if (!templatePublicId) {
      return res.status(400).json({
        status: 400,
        success: false,
        message: "Template public ID is required",
        data: [],
      });
    }

    const updateStatus = await updateSecureData(
      "user_templates_no",
      { project_seen: 1 },
      `WHERE public_template_id = ? AND user_id = ?`,
      [templatePublicId, userId],
    );

    return res.status(200).json({
      status: 200,
      success: true,
      message: "Project seen successfully",
    });
  } catch (err) {
    console.error("Get custom domain error:", err);

    return res.status(500).json({
      status: 500,
      success: false,
      message: "Something went wrong while fetching custom domain",
      data: [],
    });
  }
};

export const uploadChatbotAssets = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const files = req.files || [];

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: "conversationId is required",
      });
    }

    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one file is required",
      });
    }

    const assets = [];

    for (const file of files) {
      const assetId = crypto.randomUUID();

      let type = "other";

      if (file.mimetype && file.mimetype.startsWith("image/")) {
        type = "image";
      } else if (file.mimetype && file.mimetype.startsWith("video/")) {
        type = "video";
      } else if (file.mimetype && file.mimetype.startsWith("audio/")) {
        type = "audio";
      } else if (file.mimetype === "application/pdf") {
        type = "document";
      }

      const url = assetUrl(`/assets/chat/${conversationId}/${file.filename}`);

      assets.push({
        id: assetId,
        type,
        mimeType: file.mimetype || null,
        originalName: file.originalname,
        fileName: file.filename,
        url,
      });
    }

    return res.status(200).json({
      success: true,
      conversationId,
      assets,
    });
  } catch (error) {
    console.error("uploadChatbotAssets error:", error);

    return res.status(500).json({
      success: false,
      message: "File upload failed",
    });
  }
};

export const userGuideSeen = async (req, res) => {
  try {
    const userId = req.user.id;
    const { main, tool } = req.body;

    if (main == 1) {
      const updateStatus = await updateSecureData(
        "tbl_users",
        { main_screen_guide: 1 },
        `WHERE id  = ?`,
        [userId],
      );
    } else if (tool == 1) {
      const updateStatus = await updateSecureData(
        "tbl_users",
        { tool_screen_guide: 1 },
        `WHERE id  = ?`,
        [userId],
      );
    }

    return res.status(200).json({
      status: 200,
      success: true,
      message: "Guide seen successfully",
    });
  } catch (err) {
    console.error("Get custom domain error:", err);

    return res.status(500).json({
      status: 500,
      success: false,
      message: "Something went wrong while fetching custom domain",
      data: [],
    });
  }
};
