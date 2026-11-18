// socket/customize-chatbot/llm.js

import OpenAI from "openai";

import {
  buildCustomizationSystemPrompt
} from "./prompts/system.js";

import {
  buildDecisionPrompt
} from "./prompts/decision.js";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const CUSTOMIZATION_CHAT_MODEL =
  process.env.CUSTOMIZATION_CHAT_MODEL ||
  process.env.CHAT_MODEL ||
  "gpt-5.6-luna";


export async function callCustomizationLLM({
  context,
  request
}) {

  const systemPrompt =
    buildCustomizationSystemPrompt();

  const decisionPrompt =
    buildDecisionPrompt({
      context,
      request
    });



  // console.log(
  //   "CONVERSATION HISTORY:",
  //   JSON.stringify(
  //     context.conversationHistory,
  //     null,
  //     2
  //   )
  // );





  const response =
    await openai.chat.completions.create(
      {
        model:
          CUSTOMIZATION_CHAT_MODEL,

        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: decisionPrompt
          }
        ],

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
      "Customization LLM returned an empty response."
    );
  }


  try {

    return JSON.parse(
      content
    );

  } catch (error) {

    console.error(
      "Customization LLM JSON parse error:",
      error
    );

    throw new Error(
      "Customization LLM returned invalid JSON."
    );
  }
}