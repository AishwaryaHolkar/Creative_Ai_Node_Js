// socket/chat-v2/chat.js

import { buildChatMessages } from "./prompts/user.js";
import { callLLM } from "./llm.js";

export async function chat({
  state,
  messages
}) {
  const prompt = buildChatMessages({
    state,
    messages
  });

  const result = await callLLM({
    messages: prompt
  });

  console.log("ChatLLM Respnse", result);

  if (!result.reply) {
    throw new Error(
      "LLM did not return a reply."
    );
  }

  if (!result.state) {
    throw new Error(
      "LLM did not return state."
    );
  }

  return result;
}