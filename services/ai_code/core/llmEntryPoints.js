import { generate as generateOpenAI, stream as streamOpenAI } from "./providers/openai.js";
import { generate as generateAnthropic, stream as streamAnthropic } from "./providers/anthropic.js";

function getProviderName(provider) {
  const normalized = String(
    provider || process.env.AI_CODE_PROVIDER || process.env.LLM_PROVIDER || "openai"
  )
    .trim()
    .toLowerCase();

  if (normalized === "anthropic" || normalized === "claude") {
    return "anthropic";
  }

  return "openai";
}

async function dispatchGenerate(options) {
  console.log("dispatchGenerate options:", options.model);
  const providerName = getProviderName(options?.provider);

  if (providerName === "anthropic") {
    return generateAnthropic(options);
  }

  return generateOpenAI(options);
}

async function dispatchStream(options) {
  console.log("dispatchStream options:", options.model);
  const providerName = getProviderName(options?.provider);

  if (providerName === "anthropic") {
    return streamAnthropic(options);
  }

  return streamOpenAI(options);
}

export async function streamLLM({
  systemPrompt,
  userPrompt,
  onChunk = () => {},
  model = "gpt-5.6-luna",
  maxOutputTokens,
  provider,
}) {
  return dispatchStream({
    systemPrompt,
    userPrompt,
    onChunk,
    model,
    maxOutputTokens,
    provider,
  });
}

export async function generateLLM({
  model,
  systemPrompt,
  userPrompt,
  maxOutputTokens = 12000,
  provider,
}) {
  return dispatchGenerate({
    model,
    systemPrompt,
    userPrompt,
    maxOutputTokens,
    provider,
  });
}
