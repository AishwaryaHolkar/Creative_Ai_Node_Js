// socket/chat-v2/flow.js

import { chat } from "./chat.js";
import { generateRequiredPlanner, generateBrandingPlanner } from "./llm.js";

import * as utility from "./utils.js";

import {
  mergeState,
  getSocketConversationId,
  getContextByConversationId,
} from "./state.js";

import {
  resumeConversation,
  persistConversationMessage,
  persistConversationState,
} from "./persistence.js";

import { showLoader, emitBotReply, getDynamicLoader } from "./events.js";

import { runReadyPipeline } from "./ready.pipeline.js";

export async function processChat(socket, message) {
  try {
    const conversationId = getSocketConversationId(socket);

    let ctx =
      getContextByConversationId(conversationId) ||
      (await resumeConversation(socket));

    // Initialize resumed conversation state
    ctx.state ||= {};
    ctx.messages ||= [];
    ctx.state.branding ||= {};
    ctx.state.assets ||= [];

    // Normalize incoming message
    const msg =
      typeof message === "string"
        ? { type: "chat", text: message, assets: [] }
        : {
            type: "chat",
            text: "",
            ...message,
            assets: Array.isArray(message?.assets) ? message.assets : [],
          };

    // Save uploaded assets
    if (msg.assets.length) {
      mergeAssets(ctx, msg.assets);
      await persistConversationState(socket, ctx.state);
    }

    const phase = ctx.state.phase || "understanding";

    console.log("Phase:", phase, "Message type:", msg.type);
    // console.log("User Reponse Message:", msg);

    // 1. Build already running
    if (phase === "building") {
      return emitBotReply(
        socket,
        ctx,
        "Your project is being built, please wait.",
        { stream: false },
      )
    }

    // 2. BRANDING PHASE
    // Branding answers directly process honge.
    // Yahan normal chatbot LLM call nahi hoga.
    if (phase === "branding") {
      
      if (msg.type !== "branding_answers") {
        await emitBotReply(
          socket,
          ctx,
          "Please complete your brand setup first.",
          { stream: false },
        );

        return emitBotReply(socket, ctx, null, {
          stream: false,
          type: "requirement",
          data: {
            questions: ctx.state.brandingQuestions || [],
            questionnaireType: "branding",
          },
        });
      }

      const questions = ctx.state.brandingQuestions || [];
      
      const answers = Array.isArray(msg.answers) ? msg.answers : [];

      const answerMap = new Map(
        answers.map((answer) => [answer.questionId, answer.answer]),
      );

      // Apply branding answers
      for (const question of questions) {
        const value = answerMap.get(question.id);

        if (value === undefined || value === null || value === "") {
          continue;
        }

        if (question.fieldPath === "branding.colorTheme") {
          const selected = question.options?.find( (option) => option.label === value);
          console.log("Selected color theme:", selected);

          if (selected) {
            ctx.state.branding.colorTheme = {
              name: selected.label,
              colors: selected.colors
            }
          }
        } else if (question.fieldPath === "branding.brandName") {
          ctx.state.branding.brandName = value;
        } else if (question.fieldPath === "branding.tagline") {
          ctx.state.branding.tagline = value;
        } else if (question.fieldPath === "projectMode") {
          const mode_selected = question.options?.find( (option) => option.label === value);
          ctx.state.projectMode = mode_selected.value;
        }
      }

      // Save branding answers in conversation history
      const answerText = questions
        .filter((question) => answerMap.has(question.id))
        .map((question) => {
          const value = answerMap.get(question.id);

          if (question.fieldPath === "branding.colorTheme") {
            const selected = question.options?.find(
              (option) => option.value === value,
            );

            return `Question: ${question.question}\nUser Answer: ${
              selected?.label || value
            }`;
          }

          return `Question: ${question.question}\nUser Answer: ${
            Array.isArray(value) ? value.join(", ") : value
          }`;
        })
        .join("\n\n");

      if (answerText) {
        ctx.messages.push({
          role: "user",
          content: answerText,
          assets: [],
        });

        await persistConversationMessage(socket, "user", answerText, []);
      }

      await persistConversationState(socket, ctx.state);

      // Branding complete -> Functional Requirement Planner
      return runRequirementPlanner(socket, ctx);
    }

    // 3. FUNCTIONAL QUESTIONNAIRE PHASE
    if (phase === "questionnaire") {
      if (msg.type !== "requirement_answers") {
        await emitBotReply(
          socket,
          ctx,
          "Please answer these questions first 👇",
          { stream: false },
        );

        return emitBotReply(socket, ctx, null, {
          stream: false,
          type: "requirement",
          data: {
            ...ctx.state.requirements,
            questionnaireType: "functional",
          },
        });
      }

      const questions = ctx.state.requirements?.questions || [];

      const userText = (msg.answers || [])
        .map((answer) => {
          const question = questions.find((q) => q.id === answer.questionId);

          return `Question: ${
            question?.question || answer.questionId
          }\nUser Answer: ${
            Array.isArray(answer.answer)
              ? answer.answer.join(", ")
              : answer.answer
          }`;
        })
        .join("\n\n");

      // Continue to chatbot LLM with functional answers
      ctx.messages.push({
        role: "user",
        content: userText,
        assets: msg.assets
      })

      await persistConversationMessage(socket, "user", userText, msg.assets);

      showLoader(socket, getDynamicLoader("thinking").message);

      const result = await chat({
        state: ctx.state,
        messages: ctx.messages,
      });

      ctx.state = mergeState(ctx.state, result.state);
      ctx.state.phase = "questionnaire";

      await emitBotReply(socket, ctx, result.reply);

      // Check whether assets are required
      const needsUpload =
        ctx.state.assetUploadRequired && ctx.state.assets.length === 0;

      if (needsUpload) {
        ctx.state.phase = "assets";
        await persistConversationState(socket, ctx.state);
        return;
      }

      return startBuild(socket, ctx, "prepare_build");
    }

    // 4. ASSETS PHASE
    if (phase === "assets") {
      if (
        msg.type === "assets_uploaded" ||
        msg.type === "skip_assets" ||
        msg.assets.length
      ) {
        if (msg.type === "skip_assets") {
          ctx.state.assetUploadRequired = false;
        }

        return startBuild(socket, ctx, "prepare_build");
      }

      // Text message in assets phase goes to chatbot below.
    }

    // 5. NORMAL CHATBOT LLM
    ctx.messages.push({
      role: "user",
      content: msg.text || "",
      assets: msg.assets,
    });

    await persistConversationMessage(
      socket,
      "user",
      msg.text || "",
      msg.assets,
    );

    showLoader(socket, getDynamicLoader("thinking").message);

    const result = await chat({
      state: ctx.state,
      messages: ctx.messages,
    });

    ctx.state = mergeState(ctx.state, result.state);

    // Chat LLM cannot change the phase directly
    ctx.state.phase = phase;

    // 6. UNDERSTANDING PHASE
    if (phase === "understanding") {
      await emitBotReply(socket, ctx, result.reply);

      if (!ctx.state.ready) {
        return persistConversationState(socket, ctx.state);
      }

      // Explicitly skip both planners
      if (ctx.state.skipQuestions) {
        return startBuild(socket, ctx, "prepare_build");
      }

      // Branding Planner runs first
      showLoader(socket, "Preparing your brand setup...");

      const brandingResult = await generateBrandingPlanner({
        state: ctx.state,
        messages: ctx.messages,
      });

      ctx.state.branding = mergeBranding(
        ctx.state.branding,
        brandingResult.branding,
      );

      ctx.state.projectMode =
        brandingResult.projectMode ?? ctx.state.projectMode ?? null;

      ctx.state.brandingQuestions = Array.isArray(brandingResult.questions)
        ? brandingResult.questions
        : [];

      // console.log("Branding Result:", JSON.stringify(brandingResult, null, 2));

      // Show branding questions if available
      if (ctx.state.brandingQuestions.length) {
        ctx.state.phase = "branding";

        await persistConversationState(socket, ctx.state);

        return emitBotReply(socket, ctx, null, {
          stream: false,
          type: "requirement",
          data: {
            questions: ctx.state.brandingQuestions,
            questionnaireType: "branding",
          },
        });
      }

      // No branding questions -> Functional Requirement Planner
      return runRequirementPlanner(socket, ctx);
    }

    // 7. ASSETS PHASE - NORMAL TEXT MESSAGE
    if (phase === "assets") {
      await emitBotReply(socket, ctx, result.reply);

      if (!ctx.state.assetUploadRequired) {
        return startBuild(socket, ctx, "prepare_build");
      }

      return persistConversationState(socket, ctx.state);
    }

    // 8. DONE PHASE
    if (phase === "done") {
      await emitBotReply(socket, ctx, result.reply);
      await persistConversationState(socket, ctx.state);

      if (result.workflow?.action === "update_build") {
        return startBuild(socket, ctx, "update_build");
      }
    }
  } catch (error) {
    console.error("Chat Flow Error:", error);

    await emitBotReply(
      socket,
      null,
      "Sorry, something went wrong. Please try again.",
      { stream: false },
    );
  }
}

function mergeAssets(ctx, newAssets) {
  const map = new Map((ctx.state.assets || []).map((a) => [a.url, a]));
  newAssets.forEach((a) => map.set(a.url, a));
  ctx.state.assets = [...map.values()];
}

function mergeBranding(existing = {}, incoming = {}) {
  return {
    brandName: incoming.brandName ?? existing.brandName ?? null,

    tagline: incoming.tagline ?? existing.tagline ?? null,

    colorTheme: {
      name: incoming.colorTheme?.name ?? existing.colorTheme?.name ?? null,

      colors: {
        primary:
          incoming.colorTheme?.colors?.primary ??
          existing.colorTheme?.colors?.primary ??
          null,

        background:
          incoming.colorTheme?.colors?.background ??
          existing.colorTheme?.colors?.background ??
          null,

        surface:
          incoming.colorTheme?.colors?.surface ??
          existing.colorTheme?.colors?.surface ??
          null,

        accent:
          incoming.colorTheme?.colors?.accent ??
          existing.colorTheme?.colors?.accent ??
          null,

        text:
          incoming.colorTheme?.colors?.text ??
          existing.colorTheme?.colors?.text ??
          null,
      },
    },

    logo: incoming.logo ?? existing.logo ?? null,
  };
}

async function startBuild(socket, ctx, action) {
  if (ctx.state.phase === "building" || !ctx.state.ready) return;

  ctx.state.phase = "building";
  await persistConversationState(socket, ctx.state);

  try {
    await runReadyPipeline(socket, ctx, action);

    ctx.state.phase = "done";
    await persistConversationState(socket, ctx.state);
  } catch (err) {
    console.error("Build failed:", err);

    ctx.state.phase = "questionnaire";
    await persistConversationState(socket, ctx.state);

    await emitBotReply(socket, ctx, "Build failed 😞. Please try again.", {
      stream: false,
    });
  }
}

async function runRequirementPlanner(socket, ctx) {
  showLoader(socket, "Preparing your project requirements...");

  const planner = await generateRequiredPlanner({
    state: ctx.state,
    messages: ctx.messages,
  });

  ctx.state.requirements = {
    questions: Array.isArray(planner?.questions)
      ? planner.questions.slice(0, 5)
      : [],
  };

  // Branding questionnaire complete
  ctx.state.brandingQuestions = [];

  // No functional questions -> Build directly
  if (!ctx.state.requirements.questions.length) {
    return startBuild(socket, ctx, "prepare_build");
  }

  // Show functional requirement questions
  ctx.state.phase = "questionnaire";

  await persistConversationState(socket, ctx.state);

  return emitBotReply(socket, ctx, null, {
    stream: false,
    type: "requirement",
    data: {
      ...ctx.state.requirements,
      questionnaireType: "functional",
    },
  });
}
