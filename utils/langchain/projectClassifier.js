// utils/langchain/projectClassifier.js
import { ChatOllama } from "@langchain/ollama";

const llm = new ChatOllama({
  baseUrl: "http://localhost:11434",
  model: "gemma:2b",
  temperature: 0,
});

export async function classifyProjectInfo(chatHistory) {
  const prompt = `
You are a JSON generator. Based on the following chat history, 
decide if the project details are complete.

Chat history:
${JSON.stringify(chatHistory)}

Return JSON only:
{
  "status": "collecting" | "ready",
  "project": {
    "name": "...",
    "description": "...",
    "features": ["..."],
    "platforms": ["..."],
  }
}`;

  const response = await llm.invoke(prompt);

  try {
    return JSON.parse(response.content[0].text);
  } catch {
    return { status: "collecting", project: {} };
  }
}
