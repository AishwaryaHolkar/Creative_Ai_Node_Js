import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import http from "http";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import route from "./routes/index.js";
import msg from "./utils/message.js";
import initSocketHandlers from "./socket/index.js";
import { fileURLToPath } from "url";
import cron from "node-cron";
import db from "./config/db.js";
import { serveTanstackProject } from "./tanstackProxy.js";
import {
  sendBuildcardDraftReminders,
  sendFreeCreditsUnusedReminders,
  serveProject,serveCustomizationAsset,serveCustomDomainProject,serveCustomDomainAsset,serveCustomDomainFallback
} from "./controllers/user_controller.js";

import {
  expiredProjects,
  runMonthlyCreditGrantCron,
} from "./controllers/payment_controller.js";
// import { runHostingBillingCron } from "./services/claude-ai_project-generation/hostingBillingService.js";
import { runDailyExportCron } from "./controllers/admin_controller.js";
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
import { Server } from "socket.io";
import { cleanupOldUnsubscribedGeneratedProjects } from "./services/project_cleanup_service.js";
import {
  runFreeCredits1HrCron,
  runCreditsReminder24HrCron,
  runDownloadReminderCron,
  runDeploymentReminderCron,
  runUserInactive7DaysCron
} from "./services/lifecycleEmailCronService.js";
dotenv.config();

const app = express();
const server = http.createServer(app);
const frontendBaseUrl = (
  process.env.FRONTEND_BASE_URL ||
  process.env.APP_BASE_URL ||
  "https://creativethoughts.ai/tool"
).replace(/\/+$/, "");

app.set("views", path.join(__dirname, "views"));
app.use(
  "/project",
  express.static(path.join(process.cwd(), "public/projects")),
);
app.get(
  "/project/:projectId/assets/custom/:fileName",
  serveCustomizationAsset
);
app.get("/project/:id", serveProject);
app.get("/project/:id/*", serveProject);

// Custom domain root
app.get("/", serveCustomDomainProject);
app.get(
  "/assets/chat/:conversationId/:fileName",
  (req, res) => {
    const { conversationId, fileName } = req.params;

    const filePath = path.join(
      process.cwd(),
      "public",
      "assets",
      "chat",
      conversationId,
      fileName
    );

    if (!fs.existsSync(filePath)) {
      return res.status(404).send("Asset not found");
    }

    return res.sendFile(filePath);
  }
);

app.get("/assets/*", serveCustomDomainAsset);
app.get("*", (req, res, next) => {
  if (
    req.path.startsWith("/project/") ||
    req.path.startsWith("/api/") ||
    req.path.startsWith("/assets/")
  ) {
    return next();
  }

  return serveCustomDomainFallback(req, res, next);
});

app.set("view engine", "ejs");

const allowedOrigins = [
  "https://creativethoughts.ai",
  "https://api.creativethoughts.ai",
  "https://dev-api.creativethoughts.ai",
  "https://creative-ai-1.netlify.app",
  "https://creative-ai-admin.netlify.app",
  "http://localhost:4200",
  "http://localhost:4500",
  "http://127.0.0.1:4200",
  "http://127.0.0.1:4500",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
  "https://landed-nettie-inclinatory.ngrok-free.dev/",
  "http://72.60.203.98",
  "https://dev-creativeai-admin.netlify.app",
];

const extraAllowedOrigins = String(process.env.CORS_ALLOWED_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

const allAllowedOrigins = new Set([...allowedOrigins, ...extraAllowedOrigins]);

const isCashfreeOrigin = (origin = "") => {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === "cashfree.com" || host.endsWith(".cashfree.com");
  } catch (error) {
    return false;
  }
};

const isNgrokOrigin = (origin = "") => {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host.endsWith(".ngrok-free.app") || host.endsWith(".ngrok-free.dev");
  } catch (error) {
    return false;
  }
};

const corsOptions = {
  origin: function (origin, callback) {
    // allow requests with no origin (like mobile apps or curl or local file)
    if (!origin || origin === "null") return callback(null, true);
    if (
      !allAllowedOrigins.has(origin) &&
      !isCashfreeOrigin(origin) &&
      !isNgrokOrigin(origin)
    ) {
      console.warn(`[CORS Blocked] Request blocked from origin: "${origin}"`);
      const msg =
        "The CORS policy for this site does not allow access from the specified Origin.";
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use("/projects/:id", serveTanstackProject);

// app.use(cors({ origin: 'https://creativethoughts.ai', credentials: true }));
// app.options('*', cors({ origin: 'https://creativethoughts.ai', credentials: true }));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(
  bodyParser.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  }),
);

app.use("/", express.static(path.join(__dirname, "/public")));

app.get("/payment-success", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "payment-success.html"));
});

// Use routes
app.use("/api", route);
const port = 4500;
const io = new Server(server, {
  cors: { origin: "*" },
});

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    service: "Node API",
    time: new Date(),
  });
});

app.get("/api/payment/return", (req, res) => {
  // no CORS validation here
  const redirectPath =
    req.query.redirectPath || req.query.redirect || "/my-plan";
  const separator = redirectPath.includes("?") ? "&" : "?";
  res.redirect(`${frontendBaseUrl}${redirectPath}${separator}payment=success`);
});

// call socket utility

initSocketHandlers(io);

let isModelWarmed = false;

// 🔥 Function to warm Ollama model
async function warmUpOllama() {
  try {
    console.log("⚙️ Warming up Ollama...");
    const res = await fetch("http://localhost:11434/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "mistral",
        prompt: "hi",
        stream: false,
      }),
    });
    if (res.ok) {
      console.log("🔥 Ollama model warmed up successfully");
      isModelWarmed = true;
    } else {
      console.warn("⚠️ Warm-up request failed:", res.statusText);
      isModelWarmed = false;
    }
  } catch (err) {
    console.error("❌ Ollama warm-up failed:", err.message);
    isModelWarmed = false;
  }
}

// Run once at server start
// await warmUpOllama();

// ♻️ Re-run every 10 minutes (to keep model hot)
// setInterval(() => {
//   warmUpOllama();
// }, 5 * 60 * 1000);

// cron.schedule("0 10 */3 * *", async () => {
//   console.log("ðŸš€ Running 3-day draft reminder job...");
//   await sendBuildcardDraftReminders();
// });

cron.schedule("0 * * * *", async () => {
  await expiredProjects();
});

cron.schedule("0 0 * * *", async () => {
  await cleanupOldUnsubscribedGeneratedProjects();
});

// Fallback monthly credit grants (safe for yearly subscriptions and missed webhooks)
cron.schedule("15 */6 * * *", async () => {
  await runMonthlyCreditGrantCron();
});

// ==================== LIFECYCLE EMAIL FUNNEL CRONS ====================
// Hourly lifecycle checks (1-hr Free Credits, 24-hr Credits Reminder, 6-hr Download Reminder, 24-hr Deploy Reminder)
cron.schedule("10 * * * *", async () => {
  await runFreeCredits1HrCron();
  await runCreditsReminder24HrCron();
  await runDownloadReminderCron();
  await runDeploymentReminderCron();
});

// Daily midnight checks (7-day Inactivity re-engagement)
cron.schedule("30 0 * * *", async () => {
  await runUserInactive7DaysCron();
});

// Daily users & projects CSV export to admin/sales emails (Midnight 12 AM)
cron.schedule("0 0 * * *", async () => {
  console.log("[Daily CSV Cron] Running automatic users/projects export...");
  await runDailyExportCron();
});


await db.connect();
// ?? 10 min timeout
server.timeout = 10 * 60 * 1000; // 600000 ms
server.headersTimeout = 10 * 60 * 1000 + 5000; // thoda buffer
server.keepAliveTimeout = 60 * 1000; // recommended
server.listen(port, () => {
  console.log(`${msg.serverRunning} ${port}`);
});

export function getIO() {
  if (!io) throw new Error("Socket not initialized");
  return io;
}
