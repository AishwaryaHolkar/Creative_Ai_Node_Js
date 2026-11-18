import db from "../config/db.js";
import {
  getWelcomeEmailHtml,
  getFreeCredits1HrHtml,
  getCreditsReminder24HrHtml,
  getProjectStartedHtml,
  getBuildSuccessHtml,
  getBuildFailedHtml,
  getDownloadReminderHtml,
  getDeploymentReminderHtml,
  getCreditsLowHtml,
  getCreditsExhaustedHtml,
  getUserInactive7DaysHtml
} from "./lifecycleEmailTemplates.js";
import nodemailer from "nodemailer";
import dotenv from "dotenv";
import Msg from "../utils/message.js";

dotenv.config();

const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS;
const adminEmail = process.env.ADMIN_EMAIL;

const transporter = nodemailer.createTransport({
  // host: "smtp.zeptomail.in",
  //   port: 587,
  //   auth: {
  //   user: "emailapikey",
  //   pass: "PHtE6r0OFuvrjWF5oxlV7P/qQM/2N4x4/bwxeQMRuIpHAvQHS01U+NEvxmfjrh58UvZAF6OTyIlqsOyftOyDLDm5Y2lKXGqyqK3sx/VYSPOZsbq6x00ftVgTcEDYVITvdd9t0S3ev9/aNA=="
  //   }
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: process.env.SMTP_SECURE, // true only for 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  tls: {
    rejectUnauthorized: false,
  },
});

const sendEmail = async (toEmail, otp) => {
  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: toEmail,
    subject: "Your OTP Code",
    html: `
        <div style="font-family: Arial, sans-serif; background-color:#f4f6f8; padding:20px;">
          <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:10px; box-shadow:0 4px 8px rgba(0,0,0,0.05); padding:20px; text-align:center;">
            <h2 style="color:#333333; margin-bottom:10px;">🔐 Email Verification</h2>
            <p style="font-size:16px; color:#555555;">Hello,</p>
            <p style="font-size:16px; color:#555555; margin:15px 0;">
              Thank you for signing up! Use the following OTP to verify your email:
            </p>
            <div style="background:#f0f8ff; border:1px dashed #007bff; border-radius:8px; display:inline-block; padding:12px 24px; margin:20px 0;">
              <span style="font-size:24px; font-weight:bold; color:#007bff; letter-spacing:3px;">${otp}</span>
            </div>
            <p style="font-size:14px; color:#777777; margin-top:15px;">
              This OTP will expire in <b>10 minutes</b>. If you did not request this, please ignore this email.
            </p>
            <hr style="border:none; border-top:1px solid #eee; margin:20px 0;">
            <p style="font-size:12px; color:#999999;">
              &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
            </p>
          </div>
        </div>
      `,
  };
  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.log(error);
    throw new Error("Email could not be sent");
  }
};

const sendForgotPasswordEmail = async (emailOptions) => {
  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: emailOptions.to,
    subject: emailOptions.subject,
    html: emailOptions.html,
  };
  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Forgot password email failed:", error);
    throw new Error("Forgot password email could not be sent");
  }
};
const sendEmailToAdmin = async (toEmail, user_data) => {
  const mailOptions = {
    from: `"Creative AI" <${EMAIL_USER}>`,
    to: toEmail,
    subject: "Your OTP Code",
    html: `
        <div style="font-family: Arial, sans-serif; background-color:#f4f6f8; padding:20px;">
          <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:10px; box-shadow:0 4px 8px rgba(0,0,0,0.05); padding:20px; text-align:center;">
            <h2 style="color:#333333; margin-bottom:10px;">🔐 Email Verification</h2>
            <p style="font-size:16px; color:#555555;">Hello,</p>
            <p style="font-size:16px; color:#555555; margin:15px 0;">
              Thank you for signing up! Use the following OTP to verify your email:
            </p>
            <div style="background:#f0f8ff; border:1px dashed #007bff; border-radius:8px; display:inline-block; padding:12px 24px; margin:20px 0;">
              <span style="font-size:24px; font-weight:bold; color:#007bff; letter-spacing:3px;">${otp}</span>
            </div>
            <p style="font-size:14px; color:#777777; margin-top:15px;">
              This OTP will expire in <b>10 minutes</b>. If you did not request this, please ignore this email.
            </p>
            <hr style="border:none; border-top:1px solid #eee; margin:20px 0;">
            <p style="font-size:12px; color:#999999;">
              &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
            </p>
          </div>
        </div>
      `,
  };
  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    throw new Error("Email could not be sent");
  }
};
const sendAdminNewUserEmail = async (userData) => {
  const { name, email, phone, signup_type, createdAt } = userData;

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: adminEmail,
    subject: `🆕 New User Registered`,
    html: `
    <div style="font-family: Arial, sans-serif; background-color:#f4f6f8; padding:20px;">
      <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:10px; box-shadow:0 4px 8px rgba(0,0,0,0.05); padding:20px;">
        <h2 style="color:#007bff; text-align:center; margin-bottom:15px;">👤 New User Registered</h2>

        <p style="font-size:16px; color:#333; text-align:center;">
          A new user has just registered on <b>Creative AI</b>.
        </p>

        <table style="width:100%; border-collapse:collapse; margin:20px 0;">
          <tr>
            <td style="padding:8px; border:1px solid #eee; font-weight:bold;">Full Name</td>
            <td style="padding:8px; border:1px solid #eee;">${name || "N/A"}</td>
          </tr>
          <tr>
            <td style="padding:8px; border:1px solid #eee; font-weight:bold;">Email</td>
            <td style="padding:8px; border:1px solid #eee;">${email}</td>
          </tr>
          <tr>
            <td style="padding:8px; border:1px solid #eee; font-weight:bold;">Phone</td>
            <td style="padding:8px; border:1px solid #eee;">${phone || "N/A"}</td>
          </tr>
          <tr>
            <td style="padding:8px; border:1px solid #eee; font-weight:bold;">Registered with</td>
            <td style="padding:8px; border:1px solid #eee;">${signup_type || "N/A"}</td>
          </tr>
          <tr>
            <td style="padding:8px; border:1px solid #eee; font-weight:bold;">Registered On</td>
            <td style="padding:8px; border:1px solid #eee;">${new Date(createdAt).toLocaleString()}</td>
          </tr>
        </table>

        <p style="font-size:14px; color:#555; margin-top:20px;">
          Please log in to the admin dashboard to review this user or take any necessary action.
        </p>

        <div style="text-align:center; margin-top:25px;">
          <a href="https://cti-admin.netlify.app/" style="background:#007bff; color:#fff; text-decoration:none; padding:10px 20px; border-radius:6px; font-weight:bold;">
            Go to Dashboard
          </a>
        </div>

        <hr style="border:none; border-top:1px solid #eee; margin:30px 0;">
        <p style="font-size:12px; color:#999; text-align:center;">
          &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
        </p>
      </div>
    </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Admin notification email failed:", error);
    throw new Error("Admin notification email could not be sent");
  }
};

const sendWelcomeEmail = async (userData) => {
  const { name, email } = userData;

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: email,
    subject: `🎉 Welcome to Creative AI — Let’s Build Something Amazing!`,
    html: `
    <div style="font-family: 'Poppins', Arial, sans-serif; background-color:#f4f6f8; padding:30px;">
      <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 5px 15px rgba(0,0,0,0.08);">
        
        <!-- Banner -->
        <div style="background-color:#007bff;">
          <img src="https://dev-api.creativethoughts.ai/welcome.png" alt="Welcome to Creative AI" style="width:100%; max-height:200px; object-fit:cover; display:block;">
        </div>

        <!-- Content -->
        <div style="padding:30px;">
          <h2 style="color:#007bff; text-align:center; margin-bottom:10px;">Welcome to Creative AI 👋</h2>
          <p style="font-size:16px; color:#333; text-align:center;">
            Hi <b>${name || "there"}</b>, we’re thrilled to have you on board! You’ve just taken the first step towards smarter, faster, and more creative software building.
          </p>

          <p style="font-size:15px; color:#555; line-height:1.7; text-align:center; margin-top:15px;">
            At <b>Creative AI</b>, we help you <b>build applications effortlessly</b> — powered by cutting-edge AI, robust architecture, and expert engineering support.  
          </p>

          <div style="text-align:center; margin:25px 0;">
            <a href="https://creativethoughts.ai/" target="_blank" 
              style="background:#007bff; color:#fff; text-decoration:none; padding:12px 28px; border-radius:8px; font-weight:600; display:inline-block;">
              🚀 Go to Your Dashboard
            </a>
          </div>

          <hr style="border:none; border-top:1px solid #eee; margin:25px 0;">

          <h3 style="color:#222; font-size:18px;">Here’s what you can do next:</h3>
          <ul style="padding-left:20px; color:#555; font-size:15px; line-height:1.7;">
            <li>💡 Explore your <b>AI Builder Dashboard</b></li>
            <li>⚙️ Start your first project or prototype</li>
            <li>📞 Reach out to our support anytime</li>
          </ul>

          <p style="font-size:14px; color:#666; margin-top:20px; text-align:center;">
            We can’t wait to see what you create with <b>Creative AI</b>.<br>
            Let’s make something extraordinary together!
          </p>

          <div style="text-align:center; margin-top:30px;">
            <a href="https://creativethoughts.ai/" target="_blank" href="https://creative-ai.com" style="color:#007bff; text-decoration:none; font-size:14px; font-weight:600;">
              🌐 Visit Our Website
            </a>
          </div>
        </div>

        <!-- Footer -->
        <div style="background:#f0f4f8; text-align:center; padding:15px 10px;">
          <p style="font-size:12px; color:#777; margin:0;">
            © ${new Date().getFullYear()} Creative AI Pvt. Ltd. | All Rights Reserved
          </p>
          <p style="font-size:12px; color:#999; margin-top:5px;">
            You received this email because you signed up on our platform.
          </p>
        </div>

      </div>
    </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Welcome email failed:", error);
    throw new Error("Welcome email could not be sent");
  }
};

const sendBuildcardDraftEmail = async (userData, projectData) => {
  const { name, email } = userData;
  const {
    projectName,
    featureCount,
    platformCount,
    durationMonths,
    durationWeeks,
    totalPrice,
  } = projectData;

  // Conditional HTML blocks
  const featureHTML = featureCount
    ? `<p style="font-size:15px; color:#555; line-height:1.7;">
         Inside, you’ll find all <b>${featureCount}</b> features
       </p>`
    : "";

  const durationHTML = durationWeeks
    ? `<p style="margin:5px 0 0; color:#555;">(${durationWeeks} weeks)</p>`
    : "";

  const priceHTML = totalPrice
    ? `<h3 style="font-size:22px; color:#007bff; margin:0;">₹ ${totalPrice.toLocaleString()}</h3>`
    : "";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: email,
    subject: `🧩 Your Buildcard™ for ${projectName} is Ready!`,
    html: `
    <div style="font-family: 'Poppins', Arial, sans-serif; background-color:#f4f6f8; padding:30px;">
      <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 5px 20px rgba(0,0,0,0.08);">

    
        <div style="background-color:#007bff;">
          <img src="https://dev-api.creativethoughts.ai/draft.png" alt="Creative AI Buildcard" style="width:100%; max-height:200px; object-fit:cover; display:block;">
        </div>


        <!-- Content -->
        <div style="padding:30px;">
          <h2 style="margin-bottom:10px; font-weight:600;">Thanks for starting a Buildcard™ with us!</h2>
          <p style="font-size:16px; color:#333;">Hello <b>${name || "there"}</b>,</p>

          <p style="font-size:15px; color:#555; line-height:1.7;">
            Here’s your <b>Buildcard™</b> for <b>${projectName}</b>.
          </p>

          ${featureHTML}

          ${durationWeeks || totalPrice
        ? `<div style="background:#f8fbff; border:1px solid #e3e8f0; border-radius:8px; padding:20px; margin:25px 0; text-align:center;">
                 ${priceHTML}
                 ${durationHTML}
                 ${totalPrice
          ? `<p style="font-size:13px; color:#888; margin-top:8px;">
                   *This is the max price you’ll pay for the whole product (excluding applicable taxes).  
                   If it takes less time, we’ll give you a refund.
                 </p>`
          : ""
        }
               </div>`
        : ""
      }

          <div style="text-align:center;">
            <a href="https://creativethoughts.ai/tool/dashboard" target="_blank"  
              style="background:#007bff; color:#fff; text-decoration:none; padding:12px 28px; border-radius:8px; font-weight:600; display:inline-block;">
              🚀 Go to Dashboard
            </a>
          </div>

          <h3 style="color:#222; font-size:18px; margin-top:35px;">What’s next?</h3>
          <p style="font-size:15px; color:#555; line-height:1.7;">
            Head to your Studio dashboard to edit your <b>Buildcard™</b> or to create a new one.
            And if you need any help at all, our team is just an email away at
            <a href="mailto:info@creativethoughtsinfo.com" style="color:#007bff; text-decoration:none;">info@creativethoughtsinfo.com</a>.
          </p>

          <p style="font-size:15px; color:#555; margin-top:20px;">
            Can’t wait to get started on <b>${projectName}</b> with you.
          </p>

          <p style="font-size:15px; color:#333; font-weight:600; margin-top:20px;">
            — The Creative AI Team 💙
          </p>
        </div>

        <!-- Footer -->
        <div style="background:#f0f4f8; text-align:center; padding:15px 10px;">
          <p style="font-size:12px; color:#777; margin:0;">
            © ${new Date().getFullYear()} Creative AI Pvt. Ltd. | All Rights Reserved
          </p>
        </div>
      </div>
    </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Buildcard draft email failed:", error);
    throw new Error("Buildcard draft email could not be sent");
  }
};

const sendUserInactiveReminderEmail = async (userData) => {
  const { name, email } = userData;

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: email,
    subject: `👋 Still thinking about your Buildcard™? Let’s get started!`,
    html: `
    <div style="font-family:'Poppins',Arial,sans-serif; background-color:#f4f6f8; padding:30px;">
      <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 5px 20px rgba(0,0,0,0.08);">

        <!-- Header -->
        <div style="background-color:#007bff;">
          <img src="https://dev-api.creativethoughts.ai/reminder_image.png" 
               alt="Creative AI Reminder" 
               style="width:100%; max-height:200px; object-fit:cover; display:block;">
        </div>

        <!-- Body -->
        <div style="padding:30px;">
          <h2 style="margin-bottom:10px; font-weight:600;">Hey ${name || "there"} 👋</h2>
          <p style="font-size:15px; color:#555; line-height:1.7;">
            We noticed you joined <b>Creative AI</b> but haven’t started your first <b>Buildcard™</b> yet.
          </p>

          <p style="font-size:15px; color:#555; line-height:1.7;">
            Your Buildcard™ helps you instantly design and estimate your next web or mobile app — all in one place.
          </p>

          <div style="background:#f8fbff; border:1px solid #e3e8f0; border-radius:8px; padding:20px; margin:25px 0; text-align:center;">
            <h3 style="font-size:18px; color:#007bff; margin:0;">Ready to bring your idea to life?</h3>
            <p style="font-size:14px; color:#555; margin-top:8px;">It only takes a few minutes to get your personalized Buildcard™.</p>
          </div>

          <div style="text-align:center;">
            <a href="https://creativethoughts.ai/tool/dashboard" target="_blank"
              style="background:#007bff; color:#fff; text-decoration:none; padding:12px 28px; border-radius:8px; font-weight:600; display:inline-block;">
              🚀 Create Your First Buildcard™
            </a>
          </div>

          <h3 style="color:#222; font-size:18px; margin-top:35px;">Need help?</h3>
          <p style="font-size:15px; color:#555; line-height:1.7;">
            Our experts are here to guide you — just reply to this email or reach out to 
            <a href="mailto:info@creativethoughtsinfo.com" style="color:#007bff; text-decoration:none;">info@creativethoughtsinfo.com</a>.
          </p>

          <p style="font-size:15px; color:#333; font-weight:600; margin-top:25px;">
            — The Creative AI Team 💙
          </p>
        </div>

        <!-- Footer -->
        <div style="background:#f0f4f8; text-align:center; padding:15px 10px;">
          <p style="font-size:12px; color:#777; margin:0;">
            © ${new Date().getFullYear()} Creative AI Pvt. Ltd. | All Rights Reserved
          </p>
        </div>
      </div>
    </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`📩 Inactivity reminder sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Inactive user reminder email failed:", error);
    throw new Error("Inactive user reminder email could not be sent");
  }
};

const sendFreeCreditsReminderEmail = async (userData = {}) => {
  const { name, email, freeCredits = null } = userData;
  const safeName = name || "there";
  const safeCredits = Number.isFinite(Number(freeCredits))
    ? Number(freeCredits)
    : null;

  const creditsLine =
    safeCredits && safeCredits > 0
      ? `You currently have <b>${safeCredits} free credits</b> waiting for you.`
      : "You still have free credits waiting for you.";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: email,
    subject: "You've got free credits. Time to use them.",
    html: `
    <div style="font-family:'Poppins',Arial,sans-serif;background:#f5f7fb;padding:28px;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(2,8,20,0.08);">

        <div style="padding:28px 28px 10px 28px;text-align:center;">
          <h1 style="margin:0;font-size:44px;line-height:1.15;font-weight:750;color:#111827;letter-spacing:-0.5px;">
            You've got free credits.<br/>Time to use them.
          </h1>
        </div>

        <div style="padding:16px 22px 0 22px;">
          <div style="border-radius:14px;background:radial-gradient(circle at center,#6d3bf4 0%,#2f1b8f 46%,#11153f 100%);height:220px;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;">
            <div style="position:absolute;width:300px;height:300px;border:1px solid rgba(255,255,255,0.18);border-radius:999px;"></div>
            <div style="position:absolute;width:200px;height:200px;border:1px solid rgba(255,255,255,0.20);border-radius:999px;"></div>
            <div style="background:#7c4dff;color:#fff;width:78px;height:78px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:34px;box-shadow:0 12px 24px rgba(124,77,255,0.45);">⚡</div>
          </div>
        </div>

        <div style="padding:26px 32px 14px 32px;text-align:center;">
          <p style="margin:0 0 14px 0;font-size:17px;line-height:1.8;color:#374151;">
            Hi <b>${safeName}</b>, ${creditsLine}
          </p>
          <p style="margin:0 0 14px 0;font-size:17px;line-height:1.8;color:#374151;">
            You signed up for Creative AI, and your credits are ready to build your first project.
          </p>
          <p style="margin:0;font-size:17px;line-height:1.8;color:#374151;">
            Your free credits won't last forever. Make the most of them now.
          </p>
        </div>

        <div style="text-align:center;padding:10px 24px 30px 24px;">
          <a href="https://creativethoughts.ai/tool/main" target="_blank"
             style="display:inline-block;background:#6d3bf4;color:#ffffff;text-decoration:none;padding:13px 28px;border-radius:10px;font-weight:700;font-size:15px;">
            Start Building Now
          </a>
        </div>

        <div style="background:#f8fafc;border-top:1px solid #eef2f7;padding:15px;text-align:center;">
          <p style="margin:0;font-size:12px;color:#6b7280;">
            © ${new Date().getFullYear()} Creative AI. All rights reserved.
          </p>
        </div>
      </div>
    </div>
    `,
  };

  try {
    await transporter.sendMail(mailOptions);
    console.log(`Free credits reminder sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Free credits reminder email failed:", error);
    throw new Error("Free credits reminder email could not be sent");
  }
};

const sendCustomDomainDeploymentEmails = async (payload = {}) => {
  const {
    userName,
    userEmail,
    projectName,
    customDomain,
    publicInquiryId,
    publicTemplateId,
    requestedAt = new Date(),
  } = payload;

  if (!userEmail) {
    throw new Error("User email is required for custom domain notification");
  }

  const safeProjectName = projectName || "Your Project";
  const safeUserName = userName || "there";
  const safeDomain = customDomain || "N/A";
  const requestTime = new Date(requestedAt).toLocaleString();
  const year = new Date().getFullYear();

  const sharedCard = `
    <div style="max-width:640px;margin:0 auto;background:#0f172a;border-radius:16px;overflow:hidden;border:1px solid #1e293b;">
      <div style="background:linear-gradient(135deg,#0ea5e9 0%,#2563eb 45%,#7c3aed 100%);padding:22px 26px;">
        <h1 style="margin:0;font-family:Arial,sans-serif;font-size:24px;line-height:1.3;color:#ffffff;font-weight:700;">
          Custom Domain Deployment Request
        </h1>
        <p style="margin:8px 0 0 0;font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#e2e8f0;">
          Creative AI Deployment Operations
        </p>
      </div>
      <div style="padding:24px 26px;background:#0f172a;">
        <table style="width:100%;border-collapse:separate;border-spacing:0 10px;">
          <tr><td style="font-family:Arial,sans-serif;color:#94a3b8;font-size:13px;width:180px;">Project</td><td style="font-family:Arial,sans-serif;color:#f8fafc;font-size:14px;">${safeProjectName}</td></tr>
          <tr><td style="font-family:Arial,sans-serif;color:#94a3b8;font-size:13px;">Custom Domain</td><td style="font-family:Arial,sans-serif;color:#f8fafc;font-size:14px;">${safeDomain}</td></tr>
          <tr><td style="font-family:Arial,sans-serif;color:#94a3b8;font-size:13px;">Inquiry ID</td><td style="font-family:Arial,sans-serif;color:#f8fafc;font-size:14px;">${publicInquiryId || "N/A"}</td></tr>
          <tr><td style="font-family:Arial,sans-serif;color:#94a3b8;font-size:13px;">Template ID</td><td style="font-family:Arial,sans-serif;color:#f8fafc;font-size:14px;">${publicTemplateId || "N/A"}</td></tr>
          <tr><td style="font-family:Arial,sans-serif;color:#94a3b8;font-size:13px;">Requested At</td><td style="font-family:Arial,sans-serif;color:#f8fafc;font-size:14px;">${requestTime}</td></tr>
        </table>
      </div>
    </div>
  `;

  const userHtml = `
    <div style="margin:0;padding:28px;background:#020617;">
      ${sharedCard}
      <div style="max-width:640px;margin:14px auto 0 auto;background:#0b1223;border-radius:12px;border:1px solid #1e293b;padding:20px 24px;">
        <p style="margin:0 0 10px 0;font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:#e2e8f0;">
          Hi <strong>${safeUserName}</strong>,
        </p>
        <p style="margin:0;font-family:Arial,sans-serif;font-size:15px;line-height:1.8;color:#cbd5e1;">
          We have received your custom domain deployment request. Our deployment team will contact you and complete the setup within
          <strong style="color:#f8fafc;">24 to 48 hours</strong>.
        </p>
      </div>
      <p style="margin:14px auto 0 auto;max-width:640px;font-family:Arial,sans-serif;font-size:12px;color:#64748b;text-align:center;">
        © ${year} Creative AI. All rights reserved.
      </p>
    </div>
  `;

  const adminHtml = `
    <div style="margin:0;padding:28px;background:#020617;">
      ${sharedCard}
      <div style="max-width:640px;margin:14px auto 0 auto;background:#0b1223;border-radius:12px;border:1px solid #1e293b;padding:20px 24px;">
        <p style="margin:0 0 10px 0;font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:#e2e8f0;">
          New custom domain request received.
        </p>
        <p style="margin:0;font-family:Arial,sans-serif;font-size:14px;line-height:1.8;color:#cbd5e1;">
          Customer: <strong style="color:#f8fafc;">${safeUserName}</strong> (${userEmail})<br/>
          Action required: Please contact the user and complete deployment in 24-48 hours.
        </p>
      </div>
      <p style="margin:14px auto 0 auto;max-width:640px;font-family:Arial,sans-serif;font-size:12px;color:#64748b;text-align:center;">
        © ${year} Creative AI Internal Notification
      </p>
    </div>
  `;

  const userMail = {
    from: process.env.EMAIL_NOREPLY,
    to: userEmail,
    subject: "Custom Domain Deployment Request Received | Creative AI",
    html: userHtml,
  };

  const adminMail = {
    from: process.env.EMAIL_NOREPLY,
    to: adminEmail || process.env.EMAIL_USERTO || process.env.EMAIL_NOREPLY,
    subject: "Action Required: Custom Domain Deployment Request",
    html: adminHtml,
  };

  await Promise.all([
    transporter.sendMail(userMail),
    transporter.sendMail(adminMail),
  ]);
  return true;
};

const sendProjectCallbackAdminEmail = async (payload = {}) => {
  const recipient =
    adminEmail || process.env.EMAIL_USERTO || process.env.EMAIL_NOREPLY;

  if (!recipient) {
    throw new Error("Admin email is not configured");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const requestDate = payload.request_date
    ? new Date(payload.request_date).toLocaleString()
    : "N/A";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: recipient,
    subject: "New Request A Call Submission",
    html: `
      <div style="font-family:Arial,sans-serif;background:#f4f6f8;padding:20px;">
        <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:10px;border:1px solid #e5e7eb;overflow:hidden;">
          <div style="background:#111827;color:#ffffff;padding:16px 20px;">
            <h2 style="margin:0;font-size:20px;line-height:1.4;">New Request A Call Submission</h2>
          </div>
          <div style="padding:20px;">
            <table style="width:100%;border-collapse:collapse;">
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;width:220px;">Request ID</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.id)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">User ID</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.user_id)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Public Template ID</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.public_template_id)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Request Date</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(requestDate)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Full Name</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.full_name)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Company Name</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.company_name)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Work Email</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.work_email)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Country Code</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.country_code)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Phone Number</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.phone_number)}</td></tr>
              <tr><td style="padding:8px;border:1px solid #e5e7eb;font-weight:700;">Description</td><td style="padding:8px;border:1px solid #e5e7eb;">${safeValue(payload.description)}</td></tr>
            </table>
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendAdminSubscriptionActivatedEmail = async (payload = {}) => {
  const recipient =
    adminEmail || process.env.EMAIL_USERTO || process.env.EMAIL_NOREPLY;

  if (!recipient) {
    throw new Error("Admin email is not configured");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const asDateTime = (value) => {
    if (!value) return "N/A";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return safeValue(value);
    return parsed.toLocaleString();
  };

  const logoUrl =
    "https://creativethoughts.ai/tool/assets/img/cti_black_logo1.png";
  const userName = safeValue(payload.user_name);

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: recipient,
    subject: `Congratulations! New Subscription Activated | ${safeValue(payload.plan_name)}`,
    html: `
      <div style="font-family:Arial,sans-serif;background:linear-gradient(135deg,#eef2ff 0%,#f8fafc 55%,#f1f5f9 100%);padding:28px;">
        <div style="max-width:700px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(15,23,42,0.08);">
          <div style="padding:24px 26px;background:#111827;text-align:center;border-bottom:1px solid #1f2937;">
            <img src="${logoUrl}" alt="Creative AI" style="width:185px;max-width:100%;height:auto;display:inline-block;" />
          </div>
          <div style="padding:26px;">
            <div style="background:linear-gradient(135deg,#ecfeff 0%,#eef2ff 100%);border:1px solid #c7d2fe;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
              <h2 style="margin:0 0 6px 0;font-size:24px;line-height:1.3;color:#0f172a;">Congratulations!</h2>
              <p style="margin:0;color:#334155;font-size:15px;line-height:1.7;">
                A new subscription has been activated for <b>${userName}</b>.
              </p>
            </div>
            <p style="margin:0 0 20px 0;color:#475569;font-size:14px;line-height:1.7;">
              Here are the activation and payment details for your review:
            </p>

            <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;width:220px;">User ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Name</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_name)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Email</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_email)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Phone</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_phone)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Subscription ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.subscription_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Plan Name</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.plan_name)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Plan Key</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.plan_key)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Plan Type</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.plan_type)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Subscription Status</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.subscription_status)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Amount</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.amount)} ${safeValue(payload.currency)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Payment Method</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.payment_method)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Gateway Payment ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.gateway_payment_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">CF Payment ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.cf_payment_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">CF Transaction ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.cf_txn_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Event</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.event)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Activated At</td><td style="padding:10px;border:1px solid #e5e7eb;">${asDateTime(payload.activated_at)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Next Charge Date</td><td style="padding:10px;border:1px solid #e5e7eb;">${asDateTime(payload.next_charge_date)}</td></tr>
            </table>
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendAdminTopupPurchasedEmail = async (payload = {}) => {
  const recipient =
    adminEmail || process.env.EMAIL_USERTO || process.env.EMAIL_NOREPLY;

  if (!recipient) {
    throw new Error("Admin email is not configured");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const asDateTime = (value) => {
    if (!value) return "N/A";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return safeValue(value);
    return parsed.toLocaleString();
  };

  const logoUrl =
    "https://creativethoughts.ai/tool/assets/img/cti_black_logo1.png";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: recipient,
    subject: `Top-Up Purchased | ${safeValue(payload.topup_mode)}`,
    html: `
      <div style="font-family:Arial,sans-serif;background:linear-gradient(135deg,#eff6ff 0%,#f8fafc 60%,#ecfeff 100%);padding:28px;">
        <div style="max-width:700px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden;box-shadow:0 16px 40px rgba(15,23,42,0.08);">
          <div style="padding:24px 26px;background:#111827;text-align:center;border-bottom:1px solid #1f2937;">
            <img src="${logoUrl}" alt="Creative AI" style="width:185px;max-width:100%;height:auto;display:inline-block;" />
          </div>
          <div style="padding:26px;">
            <div style="background:linear-gradient(135deg,#ecfeff 0%,#eef2ff 100%);border:1px solid #c7d2fe;border-radius:12px;padding:16px 18px;margin-bottom:18px;">
              <h2 style="margin:0 0 6px 0;font-size:24px;line-height:1.3;color:#0f172a;">Top-Up Credits Purchased</h2>
              <p style="margin:0;color:#334155;font-size:15px;line-height:1.7;">
                A user has successfully purchased credits.
              </p>
            </div>
            <p style="margin:0 0 20px 0;color:#475569;font-size:14px;line-height:1.7;">
              Purchase details are listed below:
            </p>

            <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;">
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;width:220px;">User ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Name</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_name)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Email</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_email)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Order ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.order_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Top-Up Type</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.topup_mode)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Pack Key</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.pack_key)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Credits Added</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.credits_added)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Amount</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.amount)} ${safeValue(payload.currency)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">CF Payment ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.cf_payment_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Source</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.source)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Purchased At</td><td style="padding:10px;border:1px solid #e5e7eb;">${asDateTime(payload.purchased_at)}</td></tr>
            </table>
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendUserTopupPurchasedEmail = async (payload = {}) => {
  const userEmail = String(payload.user_email || "").trim();
  if (!userEmail) {
    throw new Error("User email is required");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const userName = safeValue(payload.user_name);
  const logoUrl =
    "https://creativethoughts.ai/tool/assets/img/cti_black_logo1.png";
  const creditsAdded = safeValue(payload.credits_added);
  const amountPaid = `${safeValue(payload.amount)} ${safeValue(payload.currency)}`;
  const orderId = safeValue(payload.order_id);
  const topupType = safeValue(payload.topup_mode);
  const currentBalance = safeValue(payload.balance_credits);

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: userEmail,
    subject: "Top-Up Successful | Credits Added to Your Wallet",
    html: `
      <div style="font-family:Arial,sans-serif;background:#f3f4f6;padding:28px 16px;">
        <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:18px;overflow:hidden;box-shadow:0 16px 38px rgba(15,23,42,0.10);">
          <div style="padding:22px 24px;background:#0f172a;text-align:center;">
            <img src="${logoUrl}" alt="Creative AI" style="width:180px;max-width:100%;height:auto;display:inline-block;" />
          </div>
          <div style="padding:24px;">
            <div style="border-radius:14px;padding:20px;background:linear-gradient(135deg,#5b3df5 0%,#7c3aed 100%);color:#ffffff;">
              <div style="font-size:14px;opacity:0.9;margin-bottom:6px;">Credits Purchase</div>
              <h2 style="margin:0;font-size:30px;line-height:1.2;font-weight:700;">Top-Up Successful</h2>
              <p style="margin:10px 0 0 0;font-size:14px;line-height:1.6;opacity:0.95;">
                Hi ${userName}, your credits have been added successfully.
              </p>
            </div>

            <p style="margin:18px 0 0 0;color:#334155;font-size:15px;line-height:1.7;">
              Your top-up has been completed and your wallet is ready to use.
            </p>

            <div style="margin-top:18px;border:1px solid #e5e7eb;border-radius:12px;padding:14px 16px;background:#f8fafc;">
              <div style="margin-bottom:12px;">
                <div style="font-size:13px;color:#64748b;">Credits Added</div>
                <div style="font-size:18px;font-weight:700;color:#0f172a;">${creditsAdded}</div>
              </div>
              <div style="margin-bottom:12px;">
                <div style="font-size:13px;color:#64748b;">Amount Paid</div>
                <div style="font-size:16px;font-weight:600;color:#0f172a;">${amountPaid}</div>
              </div>
              <div style="margin-bottom:12px;">
                <div style="font-size:13px;color:#64748b;">Order ID</div>
                <div style="font-size:14px;font-weight:600;color:#0f172a;word-break:break-all;">${orderId}</div>
              </div>
              <div style="margin-bottom:12px;">
                <div style="font-size:13px;color:#64748b;">Top-Up Type</div>
                <div style="font-size:14px;font-weight:600;color:#0f172a;">${topupType}</div>
              </div>
              <div>
                <div style="font-size:13px;color:#64748b;">Current Balance</div>
                <div style="font-size:16px;font-weight:700;color:#0f172a;">${currentBalance} credits</div>
              </div>
            </div>

            <p style="margin:18px 0 0 0;color:#475569;font-size:14px;line-height:1.7;">
              You can now continue building and deploying your projects using these credits.
            </p>

            <div style="margin-top:18px;">
              <a href="https://creativethoughts.ai/tool/main" target="_blank" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:10px;font-size:14px;font-weight:700;">Go to Dashboard</a>
            </div>
          </div>
          <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;text-align:center;color:#64748b;font-size:12px;">
            © ${new Date().getFullYear()} Creative AI. All rights reserved.
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendUserSubscriptionFailedEmail = async (payload = {}) => {
  const recipient = payload.user_email;
  if (!recipient) {
    throw new Error("Recipient email is not provided");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const logoUrl = "https://creativethoughts.ai/tool/assets/img/cti_black_logo1.png";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: recipient,
    subject: `🚨 Action Required: Subscription Payment Failed | Creative AI`,
    html: `
      <div style="font-family: 'Inter', Helvetica, Arial, sans-serif; background-color:#f8fafc; padding:40px 20px;">
        <div style="max-width:600px; margin:auto; background:#ffffff; border-radius:16px; box-shadow:0 4px 12px rgba(15, 23, 42, 0.05); border: 1px solid #e2e8f0; overflow:hidden;">
          <div style="background:#ffffff; padding:24px 20px; text-align:center; border-bottom:1px solid #f1f5f9;">
            <img src="${logoUrl}" alt="Creative AI" style="width:180px; max-width:100%; height:auto; display:inline-block;" />
          </div>
          <div style="background:#ef4444; color:#ffffff; padding:24px 30px; text-align:center;">
            <div style="font-size:36px; margin-bottom:10px;">⚠️</div>
            <h2 style="margin:0; font-size:22px; font-weight:700; line-height:1.3; letter-spacing:-0.01em;">Subscription Payment Failed</h2>
          </div>
          <div style="padding:30px 40px;">
            <p style="font-size:16px; color:#1e293b; margin:0 0 16px 0; font-weight: 500;">
              Hello ${safeValue(payload.user_name)},
            </p>
            <p style="font-size:14px; color:#475569; line-height:1.6; margin:0 0 24px 0;">
              We were unable to process the recurring payment for your <b>${safeValue(payload.plan_name)}</b> subscription plan.
            </p>

            <div style="background:#fff1f2; border:1px solid #ffe4e6; border-radius:12px; padding:20px; margin-bottom:24px;">
              <h3 style="margin:0 0 12px 0; font-size:14px; font-weight:700; color:#9f1239; text-transform:uppercase; letter-spacing:0.05em;">Payment Details</h3>
              
              <div style="margin-bottom:10px; display:flex; justify-content:space-between;">
                <span style="font-size:13px; color:#64748b;">Subscription ID:</span>
                <span style="font-size:13px; font-weight:600; color:#0f172a; word-break:break-all;">${safeValue(payload.subscription_id)}</span>
              </div>
              
              <div style="margin-bottom:10px; display:flex; justify-content:space-between;">
                <span style="font-size:13px; color:#64748b;">Amount Due:</span>
                <span style="font-size:13px; font-weight:600; color:#0f172a;">${safeValue(payload.currency)} ${safeValue(payload.amount)}</span>
              </div>
              
              <div style="display:flex; justify-content:space-between;">
                <span style="font-size:13px; color:#64748b;">Reason for Failure:</span>
                <span style="font-size:13px; font-weight:600; color:#ef4444;">${safeValue(payload.failure_reason || "Card declined / Insufficient funds")}</span>
              </div>
            </div>

            <p style="font-size:14px; color:#475569; line-height:1.6; margin:0 0 24px 0;">
              <b>What happens next?</b><br/>
              Don't worry, Cashfree will automatically attempt to retry the charge in <b>24 hours</b>. Please ensure your card has sufficient funds and is active for online transactions.
            </p>

            <div style="text-align:center; margin-bottom:24px;">
              <a href="https://creativethoughts.ai/tool/my-plan" target="_blank" style="display:inline-block; background:#4f46e5; color:#ffffff; text-decoration:none; padding:12px 24px; border-radius:10px; font-size:14px; font-weight:700; box-shadow:0 4px 6px -1px rgba(79, 70, 229, 0.2);">Update Payment Info</a>
            </div>

            <p style="font-size:12px; color:#64748b; line-height:1.6; margin:0;">
              If you have already resolved this or updated your billing method, you can ignore this email. Your subscription will be reactivated automatically once the payment succeeds.
            </p>
          </div>
          <div style="padding:16px 40px; background:#f8fafc; border-top:1px solid #e2e8f0; text-align:center; color:#64748b; font-size:12px;">
            &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendAdminSubscriptionFailedEmail = async (payload = {}) => {
  const recipient =
    adminEmail || process.env.EMAIL_USERTO || process.env.EMAIL_NOREPLY;

  if (!recipient) {
    throw new Error("Admin email is not configured");
  }

  const safeValue = (value) =>
    value === null || value === undefined || String(value).trim() === ""
      ? "N/A"
      : String(value).trim();

  const logoUrl =
    "https://creativethoughts.ai/tool/assets/img/cti_black_logo1.png";

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: recipient,
    subject: `⚠️ Alert: Subscription Payment Failed | ${safeValue(payload.user_name)}`,
    html: `
      <div style="font-family:Arial,sans-serif;background:#f4f6f8;padding:20px;">
        <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:10px;border:1px solid #e5e7eb;overflow:hidden;">
          <div style="background:#ffffff;padding:24px 20px;text-align:center;border-bottom:1px solid #f3f4f6;">
            <img src="${logoUrl}" alt="Creative AI" style="width:185px;max-width:100%;height:auto;display:inline-block;" />
          </div>
          <div style="background:#ef4444;color:#ffffff;padding:16px 20px;text-align:center;">
            <h2 style="margin:0;font-size:20px;line-height:1.4;">Subscription Payment Failed</h2>
          </div>
          <div style="padding:20px;">
            <p style="font-size:15px;color:#1f2937;margin-bottom:15px;font-weight:bold;">
              A subscription payment has failed for user ${safeValue(payload.user_name)}.
            </p>
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;width:200px;">User ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Name</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_name)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">User Email</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.user_email)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Subscription ID</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.subscription_id)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Plan Key</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.plan_key)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Plan Name</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.plan_name)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Amount Due</td><td style="padding:10px;border:1px solid #e5e7eb;">${safeValue(payload.currency)} ${safeValue(payload.amount)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;color:#ef4444;">Failure Reason</td><td style="padding:10px;border:1px solid #e5e7eb;color:#ef4444;font-weight:bold;">${safeValue(payload.failure_reason)}</td></tr>
              <tr><td style="padding:10px;border:1px solid #e5e7eb;font-weight:700;">Event Time</td><td style="padding:10px;border:1px solid #e5e7eb;">${new Date().toLocaleString()}</td></tr>
            </table>
            <p style="font-size:12px;color:#6b7280;margin:0;">
              This is an automated notification sent to the administrator.
            </p>
          </div>
          <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;text-align:center;color:#64748b;font-size:12px;">
            &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
          </div>
        </div>
      </div>
    `,
  };

  await transporter.sendMail(mailOptions);
  return true;
};

const sendDailyExportEmail = async (toEmail, csvContent, filename) => {
  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  const mailOptions = {
    from: process.env.EMAIL_NOREPLY,
    to: toEmail,
    subject: `Daily Users & Projects Report - ${formattedDate}`,
    html: `
      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f8fafc; padding: 40px 20px; color: #1e293b; margin: 0; min-height: 100%;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0;">
          
          <!-- Premium Gradient Header Banner -->
          <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #db2777 100%); padding: 32px 24px; text-align: center;">
            <div style="margin-bottom: 16px;">
              <img src="https://creativethoughts.ai/img/cti_white_new_logo.webp" alt="Creative AI Logo" style="height: 40px; max-height: 40px; width: auto; vertical-align: middle;" />
            </div>
            <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.5px;">📊 Daily Business Intelligence Report</h1>
            <p style="color: #e0e7ff; margin: 8px 0 0 0; font-size: 14px; font-weight: 500; opacity: 0.9;">Creative AI • Operations & Analytics</p>
          </div>
          
          <!-- Content Body -->
          <div style="padding: 32px 24px;">
            <p style="font-size: 16px; line-height: 24px; margin-top: 0; font-weight: 600; color: #0f172a;">Hello Admin & Sales Team,</p>
            <p style="font-size: 15px; line-height: 24px; color: #475569; margin-bottom: 24px;">
              Please find attached the automated CSV export for today's **Users & Projects database**. This file contains up-to-date user details mapped alongside their created projects, prompt history, preview URLs, and system build status.
            </p>

            <!-- Detailed Info Box -->
            <div style="background: #f1f5f9; border-left: 4px solid #7c3aed; border-radius: 8px; padding: 20px; margin-bottom: 28px;">
              <h3 style="margin-top: 0; margin-bottom: 12px; font-size: 15px; color: #0f172a; font-weight: 700;">📂 Export Package Summary</h3>
              <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr>
                  <td style="padding: 6px 0; color: #64748b; font-weight: 500;">Report Type:</td>
                  <td style="padding: 6px 0; color: #334155; font-weight: 600; text-align: right;">Users & Projects (Master CSV)</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b; font-weight: 500;">Generation Date:</td>
                  <td style="padding: 6px 0; color: #334155; font-weight: 600; text-align: right;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b; font-weight: 500;">File Attachment Name:</td>
                  <td style="padding: 6px 0; color: #4f46e5; font-weight: 600; text-align: right; word-break: break-all;"><code>${filename}</code></td>
                </tr>
                <tr>
                  <td style="padding: 6px 0; color: #64748b; font-weight: 500;">Schedule Interval:</td>
                  <td style="padding: 6px 0; color: #10b981; font-weight: 600; text-align: right;">Every 24 Hours (Midnight 12 AM)</td>
                </tr>
              </table>
            </div>

            <p style="font-size: 13px; line-height: 20px; color: #64748b; margin-bottom: 0;">
              💡 <i>Quick Tip: You can import this file directly into Microsoft Excel, Google Sheets, or any CRM platform to filter by country or track successful builds.</i>
            </p>
          </div>

          <!-- Modern Dark Footer -->
          <div style="background-color: #0f172a; padding: 24px; text-align: center;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">
              &copy; ${new Date().getFullYear()} Creative AI. All rights reserved.
            </p>
            <p style="color: #64748b; font-size: 11px; margin: 6px 0 0 0;">
              This is an automated system email. Please do not reply to this address.
            </p>
          </div>
        </div>
      </div>
    `,
    attachments: [
      {
        filename: filename,
        content: csvContent,
        contentType: 'text/csv'
      }
    ]
  };

  try {
    await transporter.sendMail(mailOptions);
    return true;
  } catch (error) {
    console.error("Daily report email send failed:", error.message || error);
    throw error;
  }
};

// ==================== ANTI-SPAM EMAIL TRACKING ====================
async function hasEmailBeenSent(userId, emailType, referenceId = '') {
  try {
    const rows = await db.query(
      "SELECT id FROM user_email_logs WHERE user_id = ? AND email_type = ? AND reference_id = ? LIMIT 1",
      [userId, emailType, String(referenceId || '')]
    );
    return rows && rows.length > 0;
  } catch (err) {
    console.warn("[Email Anti-Spam Check Error]:", err.message);
    return false;
  }
}

async function recordEmailSent(userId, emailType, referenceId = '') {
  try {
    await db.query(
      "INSERT IGNORE INTO user_email_logs (user_id, email_type, reference_id, sent_at) VALUES (?, ?, ?, NOW())",
      [userId, emailType, String(referenceId || '')]
    );
  } catch (err) {
    console.warn("[Email Record Sent Error]:", err.message);
  }
}

// ==================== 11 LIFECYCLE EMAIL FUNNEL FUNCTIONS ====================

// 1. Welcome Email (Immediately after Signup / Verification)
const sendLifecycleWelcomeEmail = async (userData) => {
  const { id: userId, name, email } = userData;
  if (!email) return false;
  try {
    const html = getWelcomeEmailHtml({ userName: name || "Creator" });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "🎉 Welcome to Creative AI — Let’s Build Something Amazing!",
      html
    });
    if (userId) await recordEmailSent(userId, 'WELCOME');
    console.log(`[Email Lifecycle] Welcome email sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Welcome email failed:", error.message || error);
    return false;
  }
};

// 2. Free Credits 1-Hour Nudge (No project after 1 hour)
const sendFreeCredits1HrEmail = async (userData) => {
  const { id: userId, name, email } = userData;
  if (!email || !userId) return false;
  if (await hasEmailBeenSent(userId, 'FREE_CREDITS_1H')) return false;

  try {
    const html = getFreeCredits1HrHtml({ userName: name || "Creator" });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "🎁 Your 50 Free Credits Are Ready — Build Your First Project",
      html
    });
    await recordEmailSent(userId, 'FREE_CREDITS_1H');
    console.log(`[Email Lifecycle] 1-Hour Free Credits nudge sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Free credits 1hr email failed:", error.message || error);
    return false;
  }
};

// 3. Credits Reminder (24-Hour Nudge)
const sendCreditsReminder24HrEmail = async (userData) => {
  const { id: userId, name, email } = userData;
  if (!email || !userId) return false;
  if (await hasEmailBeenSent(userId, 'CREDITS_REMINDER_24H')) return false;

  try {
    const html = getCreditsReminder24HrHtml({ userName: name || "Creator" });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "⏰ 24-Hour Reminder: Your Free Credits Are Waiting",
      html
    });
    await recordEmailSent(userId, 'CREDITS_REMINDER_24H');
    console.log(`[Email Lifecycle] 24-Hour Credits reminder sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Credits 24hr reminder email failed:", error.message || error);
    return false;
  }
};

// 4. Project Started Email (User creates first project draft)
const sendProjectStartedEmail = async (userData, projectData) => {
  const { id: userId, name, email } = userData;
  const projectName = projectData?.projectName || projectData?.clientProjectName || "Your Project";
  const inquiryId = projectData?.inquiryId || projectData?.id || '';
  
  const projectUrl = inquiryId
    ? `https://creativethoughts.ai/tool/code-generator/${inquiryId}`
    : "https://creativethoughts.ai/tool/dashboard";

  if (!email || !userId) return false;
  if (inquiryId && await hasEmailBeenSent(userId, 'PROJECT_STARTED', inquiryId)) return false;

  try {
    const html = getProjectStartedHtml({
      userName: name || "Creator",
      projectName,
      previewUrl: projectUrl,
      downloadUrl: projectUrl
    });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: `🚀 Project Initialized: ${projectName} — Let's Bring It to Life`,
      html
    });
    if (inquiryId) await recordEmailSent(userId, 'PROJECT_STARTED', inquiryId);
    console.log(`[Email Lifecycle] Project Started email sent to ${email} for ${projectName}`);
    return true;
  } catch (error) {
    console.error("Project started email failed:", error.message || error);
    return false;
  }
};

// 5. Build Success Email (Build completes with preview link)
const sendBuildSuccessEmail = async (userData, projectData) => {
  const { id: userId, name, email } = userData;
  const projectName = projectData?.projectName || projectData?.clientProjectName || "Your Project";
  const inquiryId = projectData?.inquiryId || projectData?.inquiryPublicId || projectData?.public_id || projectData?.templateId || '';
  const templateId = projectData?.templateId || inquiryId;
  const dedupeId = inquiryId || templateId;
  
  const projectUrl = inquiryId
    ? `https://creativethoughts.ai/tool/code-generator/${inquiryId}`
    : "https://creativethoughts.ai/tool/dashboard";

  if (!email || !userId) return false;
  if (dedupeId && await hasEmailBeenSent(userId, 'BUILD_SUCCESS', dedupeId)) return false;

  try {
    const html = getBuildSuccessHtml({
      userName: name || "Creator",
      projectName,
      previewUrl: projectUrl,
      downloadUrl: projectUrl
    });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: `✨ Your Project Build is Live & Ready: ${projectName}`,
      html
    });
    if (dedupeId) await recordEmailSent(userId, 'BUILD_SUCCESS', dedupeId);
    console.log(`[Email Lifecycle] Build Success email sent to ${email} for ${projectName}`);
    return true;
  } catch (error) {
    console.error("Build success email failed:", error.message || error);
    return false;
  }
};

// 6. Build Failed Email (Build fails with retry guidance)
const sendBuildFailedEmail = async (userData, projectData, errorMessage = '') => {
  const { id: userId, name, email } = userData;
  const projectName = projectData?.projectName || projectData?.clientProjectName || "Your Project";
  const inquiryId = projectData?.inquiryId || projectData?.inquiryPublicId || projectData?.public_id || projectData?.templateId || projectData?.public_template_id || '';
  const templateId = projectData?.templateId || projectData?.public_template_id || inquiryId;
  
  const projectUrl = inquiryId
    ? `https://creativethoughts.ai/tool/code-generator/${inquiryId}`
    : "https://creativethoughts.ai/tool/dashboard";

  if (!email || !userId) return false;

  try {
    const html = getBuildFailedHtml({
      userName: name || "Creator",
      projectName,
      previewUrl: projectUrl,
      downloadUrl: projectUrl
    });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: `🛠️ Update on Your Project Build: ${projectName}`,
      html
    });
    console.log(`[Email Lifecycle] Build Failed notification sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Build failed email send error:", error.message || error);
    return false;
  }
};

// 7. Download Reminder Email (Built but not downloaded after 6-12 hrs)
const sendDownloadReminderEmail = async (userData, projectData) => {
  const { id: userId, name, email } = userData;
  const projectName = projectData?.projectName || projectData?.clientProjectName || "Your Project";
  const inquiryId = projectData?.inquiryId || projectData?.id || '';
  
  const projectUrl = inquiryId
    ? `https://creativethoughts.ai/tool/code-generator/${inquiryId}`
    : "https://creativethoughts.ai/tool/dashboard";

  if (!email || !userId) return false;
  if (inquiryId && await hasEmailBeenSent(userId, 'DOWNLOAD_REMINDER', inquiryId)) return false;

  try {
    const html = getDownloadReminderHtml({
      userName: name || "Creator",
      projectName,
      previewUrl: projectUrl,
      downloadUrl: projectUrl
    });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: `📥 Don't Forget to Export Your Source Code: ${projectName}`,
      html
    });
    if (inquiryId) await recordEmailSent(userId, 'DOWNLOAD_REMINDER', inquiryId);
    console.log(`[Email Lifecycle] Download Reminder sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Download reminder email failed:", error.message || error);
    return false;
  }
};

// 8. Deployment Reminder Email (Downloaded but not deployed after 24 hrs)
const sendDeploymentReminderEmail = async (userData, projectData) => {
  const { id: userId, name, email } = userData;
  const projectName = projectData?.projectName || projectData?.clientProjectName || "Your Project";
  const inquiryId = projectData?.inquiryId || projectData?.id || '';
  
  const projectUrl = inquiryId
    ? `https://creativethoughts.ai/tool/code-generator/${inquiryId}`
    : "https://creativethoughts.ai/tool/dashboard";

  if (!email || !userId) return false;
  if (inquiryId && await hasEmailBeenSent(userId, 'DEPLOY_REMINDER', inquiryId)) return false;

  try {
    const html = getDeploymentReminderHtml({
      userName: name || "Creator",
      projectName,
      previewUrl: projectUrl,
      downloadUrl: projectUrl
    });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: `🌐 Ready to Launch? Deploy ${projectName} to the Web`,
      html
    });
    if (inquiryId) await recordEmailSent(userId, 'DEPLOY_REMINDER', inquiryId);
    console.log(`[Email Lifecycle] Deployment Reminder sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Deployment reminder email failed:", error.message || error);
    return false;
  }
};

// 9. Credits Running Low Email (<20% credits remaining)
const sendCreditsLowEmail = async (userData, remainingCredits) => {
  const { id: userId, name, email } = userData;
  if (!email || !userId) return false;
  if (await hasEmailBeenSent(userId, 'CREDITS_LOW')) return false;

  try {
    const html = getCreditsLowHtml({ userName: name || "Creator", creditsRemaining: remainingCredits || 5 });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "⚡ Credits Running Low — Keep Building Without Interruption",
      html
    });
    await recordEmailSent(userId, 'CREDITS_LOW');
    console.log(`[Email Lifecycle] Credits Low alert sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Credits low email failed:", error.message || error);
    return false;
  }
};

// 10. Credits Exhausted Email (0 credits remaining)
const sendCreditsExhaustedEmail = async (userData) => {
  const { id: userId, name, email } = userData;
  if (!email || !userId) return false;
  if (await hasEmailBeenSent(userId, 'CREDITS_EXHAUSTED')) return false;

  try {
    const html = getCreditsExhaustedHtml({ userName: name || "Creator" });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "🔒 Credits Exhausted — Upgrade to Continue Building",
      html
    });
    await recordEmailSent(userId, 'CREDITS_EXHAUSTED');
    console.log(`[Email Lifecycle] Credits Exhausted email sent to ${email}`);
    return true;
  } catch (error) {
    console.error("Credits exhausted email failed:", error.message || error);
    return false;
  }
};

// 11. User Inactive 7 Days Email (Re-engagement)
const sendUserInactive7DaysEmail = async (userData) => {
  const { id: userId, name, email } = userData;
  if (!email || !userId) return false;
  if (await hasEmailBeenSent(userId, 'INACTIVE_7D')) return false;

  try {
    const html = getUserInactive7DaysHtml({ userName: name || "Creator" });
    await transporter.sendMail({
      from: process.env.EMAIL_NOREPLY,
      to: email,
      subject: "👋 We Miss You! Come See What’s New on Creative AI",
      html
    });
    await recordEmailSent(userId, 'INACTIVE_7D');
    console.log(`[Email Lifecycle] 7-Day Inactivity email sent to ${email}`);
    return true;
  } catch (error) {
    console.error("7-Day Inactivity email failed:", error.message || error);
    return false;
  }
};

// 12. Helper to automatically fetch user & notify on Build Success
const notifyBuildSuccess = async (userId, templatePublicId, projectName = null) => {
  try {
    if (!userId || !templatePublicId) return false;
    const userRows = await db.query(
      "SELECT id, name, email FROM tbl_users WHERE id = ? LIMIT 1",
      [userId]
    );
    if (!userRows || userRows.length === 0 || !userRows[0].email) return false;

    // 1. Always prioritize clean project title & inquiry public_id from database (tbl_clientlnqueries)
    let finalProjectName = null;
    let finalInquiryPublicId = null;

    try {
      const projRows = await db.query(
        `SELECT q.clientProjectName, q.public_id AS inquiry_public_id 
         FROM tbl_clientlnqueries q 
         JOIN user_templates_no ut ON ut.inquiry_id = q.id 
         WHERE ut.public_template_id = ? OR q.public_id = ? 
         LIMIT 1`,
        [templatePublicId, templatePublicId]
      );
      if (projRows && projRows[0]) {
        if (projRows[0].clientProjectName && projRows[0].clientProjectName.trim()) {
          finalProjectName = projRows[0].clientProjectName.trim();
        }
        if (projRows[0].inquiry_public_id) {
          finalInquiryPublicId = projRows[0].inquiry_public_id;
        }
      }
    } catch (_e) {}

    // Fallback directly from tbl_clientlnqueries if not found via join
    if (!finalInquiryPublicId) {
      try {
        const inqRows = await db.query(
          "SELECT public_id, clientProjectName FROM tbl_clientlnqueries WHERE public_id = ? LIMIT 1",
          [templatePublicId]
        );
        if (inqRows && inqRows[0]) {
          finalInquiryPublicId = inqRows[0].public_id;
          if (!finalProjectName && inqRows[0].clientProjectName) {
            finalProjectName = inqRows[0].clientProjectName.trim();
          }
        }
      } catch (_e) {}
    }

    // 2. If not found in DB or empty, fallback to passed projectName if it's a short title (NOT a long prompt)
    if (!finalProjectName) {
      const raw = String(projectName || "").trim();
      const isPromptLike =
        !raw ||
        raw.length > 50 ||
        /^(create|build|make|design|develop|generate)\s/i.test(raw);

      if (!isPromptLike) {
        finalProjectName = raw;
      } else {
        finalProjectName = "Your Project";
      }
    }

    return await sendBuildSuccessEmail(
      { id: userRows[0].id, name: userRows[0].name, email: userRows[0].email },
      { 
        inquiryId: finalInquiryPublicId || templatePublicId, 
        templateId: templatePublicId, 
        projectName: finalProjectName 
      }
    );
  } catch (error) {
    console.error("[notifyBuildSuccess Error]:", error?.message || error);
    return false;
  }
};

export {
  sendEmail,
  sendForgotPasswordEmail,
  sendAdminNewUserEmail,
  sendWelcomeEmail,
  sendLifecycleWelcomeEmail,
  sendFreeCredits1HrEmail,
  sendCreditsReminder24HrEmail,
  sendProjectStartedEmail,
  sendBuildSuccessEmail,
  sendBuildFailedEmail,
  sendDownloadReminderEmail,
  sendDeploymentReminderEmail,
  sendCreditsLowEmail,
  sendCreditsExhaustedEmail,
  sendUserInactive7DaysEmail,
  notifyBuildSuccess,
  sendBuildcardDraftEmail,
  sendUserInactiveReminderEmail,
  sendFreeCreditsReminderEmail,
  sendCustomDomainDeploymentEmails,
  sendProjectCallbackAdminEmail,
  sendAdminSubscriptionActivatedEmail,
  sendAdminTopupPurchasedEmail,
  sendUserTopupPurchasedEmail,
  sendUserSubscriptionFailedEmail,
  sendAdminSubscriptionFailedEmail,
  sendDailyExportEmail,
};
