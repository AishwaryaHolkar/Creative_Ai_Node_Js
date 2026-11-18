import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generate({
  model,
  systemPrompt,
  userPrompt,
  maxOutputTokens = 12000,
}) {
  console.log("OpenAI request started...", model);
  const response = await client.responses.create({
    model,
    reasoning: {
      effort: "high",
    },
    input: [
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: userPrompt,
      },
    ],
    max_output_tokens: maxOutputTokens,
    
  });

  return response.output_text;
}

export async function stream({
  systemPrompt,
  userPrompt,
  onChunk = () => { },
  model = "gpt-5.3-codex",
  maxOutputTokens,
}) {
  let fullText = "";

  console.log("streamLLM: opening stream", {
    model,
    maxOutputTokens,
  });

  const stream = await client.responses.stream({
    model,
    reasoning: {
      effort: "medium",
    },
    max_output_tokens: maxOutputTokens,
    input: [
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: userPrompt,
      },
    ]
  });

  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      fullText += event.delta;

      const shouldContinue = onChunk(event.delta);

      if (shouldContinue === false) {
        console.log("Generation stopped by writer");
        return fullText;
      }
    }
  }

  const finalResponse = await stream.finalResponse();

  console.log("streamLLM: stream completed", {
    chars: fullText.length,
    status: finalResponse?.status,
    incomplete: finalResponse?.incomplete_details?.reason || null,
  });

  return fullText;
}