import OpenAI from "openai";
import { CUSTOMIZATION_SUGGESTION_SCHEMA } from "./types.js";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

export async function generateSuggestionsLLM({
  systemPrompt,
  userPrompt
}) {

  const response = await client.responses.create({

    model: "gpt-5-mini",

    input: [
      {
        role: "system",
        content: systemPrompt
      },
      {
        role: "user",
        content: userPrompt
      }
    ],

    text: {
      format: {
        type: "json_schema",
        name: "customization_suggestions",
        schema: CUSTOMIZATION_SUGGESTION_SCHEMA,
        strict: true
      }
    }

  });

  return JSON.parse(response.output_text);

}