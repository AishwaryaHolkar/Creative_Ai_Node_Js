import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});



export async function generateLLMResponse({
  systemPrompt,
  userPrompt,
  model = "gpt-5.6-luna",
  maxOutputTokens = 100
}) {

  const response =
    await client.responses.create({
      model,
      max_output_tokens: maxOutputTokens,

      input: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: userPrompt
        }
      ]
    });

  return response.output_text;
}