import path from "path";

function readInt(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readString(value, fallback) {
  const normalized = String(value ?? "").trim();
  return normalized || fallback;
}

export function loadAiCodeConfig() {
  return {
    apiKey: readString(process.env.OPENAI_API_KEY, ""),
    modelId: readString(process.env.AI_CODE_MODEL_ID, "gpt-5.1"),
    maxTokens: readInt(process.env.AI_CODE_MAX_TOKENS, 50000),
    modelId: readString(process.env.AI_CODE_MODEL_ID, "gpt-5.1"),
    maxTokens: readInt(process.env.AI_CODE_MAX_TOKENS, 50000),
    outputBasePath: path.resolve(
      readString(
        "tmp/react-gen"
      )
    ),
    streamChunkDisplay: readInt(
      process.env.AI_CODE_STREAM_CHUNK_DISPLAY,
      50
    ),
    maxRepairRounds: readInt(process.env.AI_CODE_MAX_REPAIR_ROUNDS, 3),
  };
}

export const aiCodeConfig = loadAiCodeConfig();
