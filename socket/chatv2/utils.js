// socket/chat-v2/utils.js

import {
  showLoader,
  emitBotReply,
  getDynamicLoader
} from "./events.js";
import { generateRequiredPlanner } from "./llm.js";
import { runReadyPipeline } from "./ready.pipeline.js";

import { chat } from "./chat.js";

import {
  mergeState,
  getSocketConversationId,
  getContextByConversationId
} from "./state.js";

import {
  resumeConversation,
  persistConversationMessage,
  persistConversationState
} from "./persistence.js";



export function parseJsonResponse(content) {
  try {
    return JSON.parse(content);
  } catch (error) {
    console.error("Failed to parse JSON response:");
    console.error(content);

    throw new Error("Invalid JSON response from LLM.");
  }
}

export function isNonEmptyString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

export function normalizeReply(reply) {
  return isNonEmptyString(reply)
    ? reply.trim()
    : "";
}


export function normalizeWorkflow(workflow = {}) {
  const allowedActions = [
    "none",
    "prepare_build",
    "update_build"
  ];

  return {
    action: allowedActions.includes(workflow?.action)
      ? workflow.action
      : "none",

    requiresUserInput:
      workflow?.requiresUserInput === true
  };
}

export function formatConversation(messages = []) {
  return messages
    .slice(-20)
    .map((message) => {
      const role =
        message.role === "assistant"
          ? "Assistant"
          : message.role === "system"
            ? "System"
            : "User";

      const content = String(message.content || "").trim();

      const assets = Array.isArray(message.assets)
        ? message.assets
            .map(
              (asset) =>
                `- type: ${asset.type || "unknown"}\n  url: ${asset.url || ""}`
            )
            .join("\n")
        : "";

      return `<${role}>
${content}${assets ? `\nAssets:\n${assets}` : ""}
</${role}>`;
    })
    .join("\n\n");
}


// socket/chat-v2/utils/chatFlow.js

const ALLOWED_ACTIONS = ["none", "update_build"];

export function normalizeMessage(message) {
  if (typeof message === "string") {
    return {
      type: "chat",
      text: message,
      assets: []
    };
  }

  return {
    type: "chat",
    text: "",
    assets: [],
    ...message
  };
}

export function mergeAssets(ctx, newAssets = []) {
  const map = new Map(
    (ctx.state.assets || []).map(asset => [
      asset.url,
      asset
    ])
  );

  newAssets.forEach(asset => {
    if (asset?.url) {
      map.set(asset.url, asset);
    }
  });

  ctx.state.assets = [...map.values()];
}

export function sanitize(result) {
  const llmState = result?.state || {};

  return {
    reply:
      typeof result?.reply === "string"
        ? result.reply
        : "",

    workflow: {
      action: ALLOWED_ACTIONS.includes(
        result?.workflow?.action
      )
        ? result.workflow.action
        : "none"
    },

    state: {
      ...(llmState.understanding !== undefined && {
        understanding: llmState.understanding
      }),

      ...(llmState.projectBrief !== undefined && {
        projectBrief: llmState.projectBrief
      }),

      ...(llmState.conversationSummary !== undefined && {
        conversationSummary:
          llmState.conversationSummary
      }),

      ...(llmState.ready !== undefined && {
        ready: llmState.ready
      }),

      ...(llmState.assetUploadRequired !== undefined && {
        assetUploadRequired:
          llmState.assetUploadRequired
      }),

      ...(llmState.skipQuestions !== undefined && {
        skipQuestions: llmState.skipQuestions
      })
    }
  };
}

// ---------- Phase handlers ----------

export async function handleUnderstanding(socket, ctx, msg) {
  await saveUserMessage(socket, ctx, msg.text);
  const result = await runChat(socket, ctx);

  await emitBotReply(socket, ctx, result.reply);

  if (!ctx.state.ready) {
    await persistConversationState(socket, ctx.state);
    return;
  }

  // Fast path: user ne seedha build bola
  if (ctx.state.skipQuestions) {
    return startBuild(socket, ctx, "prepare_build");
  }

  // Planner sirf ek baar
  if (!ctx.state.requirements) {
    ctx.state.requirements = await generateRequiredPlanner({
      state: ctx.state,
      messages: ctx.messages
    }); // { questions: [...] }
  }

  await setPhase(socket, ctx, "questionnaire");
  await emitRequirements(socket, ctx);
}

export async function handleQuestionnaire(socket, ctx, msg) {
  // Answers nahi aaye to questions dobara dikhao
  if (msg.type !== "requirement_answers") {
    await emitBotReply(
      socket,
      ctx,
      "Please pehle ye questions answer karein 👇",
      { stream: false }
    );
    return emitRequirements(socket, ctx);
  }

  await saveUserMessage(socket, ctx, buildAnswersText(ctx, msg.answers));

  // Chatbot answers padh ke projectBrief + assetUploadRequired update karega
  const result = await runChat(socket, ctx);
  await emitBotReply(socket, ctx, result.reply);

  const needsUpload =
    ctx.state.assetUploadRequired && ctx.state.assets.length === 0;

  if (needsUpload) {
    await setPhase(socket, ctx, "assets");
    return emitBotReply(socket, ctx, null, {
      stream: false,
      type: "asset_upload"
    });
  }

  return startBuild(socket, ctx, "prepare_build");
}

export async function setPhase(
  socket,
  ctx,
  phase
) {
  ctx.state.phase = phase;

  await persistConversationState(
    socket,
    ctx.state
  );
}

export async function saveUserMessage(
  socket,
  ctx,
  text
) {
  ctx.messages.push({
    role: "user",
    content: text
  });

  await persistConversationMessage(
    socket,
    "user",
    text
  );
}

export async function runChat(
  socket,
  ctx
) {
  showLoader(
    socket,
    getDynamicLoader("thinking").message
  );

  const raw = await chat({
    state: ctx.state,
    messages: ctx.messages
  });

  const result = sanitize(raw);

  ctx.state = mergeState(
    ctx.state,
    result.state
  );

  return result;
}

export function emitRequirements(
  socket,
  ctx
) {
  return emitBotReply(
    socket,
    ctx,
    null,
    {
      stream: false,
      type: "requirement",
      data: ctx.state.requirements
    }
  );
}

export function buildAnswersText(
  ctx,
  answers = []
) {
  const questions =
    ctx.state.requirements?.questions || [];

  return answers
    .map(item => {
      const question = questions.find(
        q => q.id === item.questionId
      );

      return `Question: ${question?.question || item.questionId
        }
User Answer: ${item.answer}`;
    })
    .join("\n\n");
}


// ---------- Single place where the pipeline starts ----------

export async function startBuild(socket, ctx, action) {
  // double trigger guard
  if (ctx.state.phase === "building") return;

  // project samjhe bina build nahi
  if (!ctx.state.ready) {
    console.warn(`Ignoring "${action}" because project is not ready.`);
    return;
  }

  await setPhase(socket, ctx, "building");

  try {
    await runReadyPipeline(socket, ctx, action);
  } catch (err) {
    console.error("Build failed:", err);
    await emitBotReply(
      socket,
      ctx,
      "Build fail ho gaya, please dobara try karein.",
      { stream: false }
    );
  } finally {
    await setPhase(socket, ctx, "done");
  }
}

export async function handleDone(socket, ctx, msg) {
  await saveUserMessage(socket, ctx, msg.text);
  const result = await runChat(socket, ctx);

  await emitBotReply(socket, ctx, result.reply);
  await persistConversationState(socket, ctx.state);

  if (result.workflow.action === "update_build") {
    await startBuild(socket, ctx, "update_build");
  }
}

export async function handleAssets(socket, ctx, msg) {
  // Assets already processNormalize mein merge ho chuke hain
  if (msg.type === "assets_uploaded" || msg.type === "skip_assets") {
    if (msg.type === "skip_assets") {
      ctx.state.assetUploadRequired = false;
    }
    return startBuild(socket, ctx, "prepare_build");
  }

  // Agar chat message ke saath images aayi hain, unhe bhi upload maano
  if (msg.assets.length) {
    return startBuild(socket, ctx, "prepare_build");
  }

  await emitBotReply(
    socket,
    ctx,
    "Please files upload karein (ya skip karein) taaki aage badh sakein.",
    { stream: false }
  );
}



