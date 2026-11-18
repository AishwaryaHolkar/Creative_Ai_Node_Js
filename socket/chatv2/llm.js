// socket/chat-v2/llm.js

import OpenAI from "openai";

import {
  parseJsonResponse,
  normalizeReply,
  normalizeWorkflow
} from "./utils.js";

import {
  buildProjectReadyMessages,
  buildFinalPromptMessages, buildRequiredPlannerPrompt,buildBrandingPlannerPrompt
} from "./prompts/user.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const CHAT_MODEL =
  process.env.CHAT_MODEL || "gpt-6-luna";

const PLANNER_MODEL =
  process.env.PLANNER_MODEL || CHAT_MODEL;

export async function callLLM({
  messages,
  model = CHAT_MODEL
}) {
  const response =
    await openai.chat.completions.create(
      {
        model,
        messages,
        response_format: {
          type: "json_object"
        }
      },
      {
        timeout: 120000
      }
    );

  const content =
    response?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error(
      "LLM returned an empty response."
    );
  }


  const parsed = parseJsonResponse(content);


  return {
    reply: normalizeReply(parsed.reply),
    workflow: normalizeWorkflow(parsed.workflow),
    state: parsed.state || {}
  };
}

export async function generateBuildPreview({
  state
}) {
  const response =
    await openai.chat.completions.create({

      model: PLANNER_MODEL,
      response_format: {
        type: "json_object"
      },

      messages:
        buildProjectReadyMessages(
          state
        )
    });

  return JSON.parse(
    response.choices[0].message.content
  );
}


export async function buildFinalPrompt(messages, state) {
  try {
    const response = await openai.chat.completions.create({
      model: PLANNER_MODEL,
      messages: buildFinalPromptMessages(messages, state),
      response_format: {
        type: "json_object",
      },
    });

    const content =
      response.choices?.[0]?.message?.content?.trim();

    // Fallback if LLM returns empty response
    if (!content) {
      return {
        prompt: state.projectBrief || "",
        projectMode: state.projectMode || "frontend_demo",
        assets: [],
      };
    }

    const parsed = JSON.parse(content);

    // Accept only supported project modes
    const validModes = ["full_stack", "frontend_demo"];

    const projectMode = validModes.includes(parsed.projectMode)
      ? parsed.projectMode
      : state.projectMode || "frontend_demo";

    return {
      prompt:
        typeof parsed.prompt === "string"
          ? parsed.prompt.trim()
          : state.projectBrief || "",

      projectMode,

      assets: Array.isArray(parsed.assets)
        ? parsed.assets
        : [],
    };

  } catch (err) {
    console.error("Build final prompt error:", err);

    return {
      prompt: state.projectBrief || "",
      projectMode: state.projectMode || "frontend_demo",
      assets: [],
    };
  }
}



export async function generateRequiredPlanner({
  state, messages
}) {
  
  const response =
    await openai.chat.completions.create({

      model: PLANNER_MODEL,
      response_format: {
        type: "json_object"
      },

      messages:
        buildRequiredPlannerPrompt({
          state,
          messages
        })
    });

  return JSON.parse(
    response.choices[0].message.content
  );
}


export async function generateBrandingPlanner({
  state,
  messages
}) {

  const response =
    await openai.chat.completions.create({

      model: 'gpt-6-luna',

      response_format: {
        type: "json_object"
      },

      messages:
        buildBrandingPlannerPrompt({
          state,
          messages
        })
    });

  return JSON.parse(
    response.choices[0].message.content
  );
}