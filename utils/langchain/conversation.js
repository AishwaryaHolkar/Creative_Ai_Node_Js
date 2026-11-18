// utils/langchain/conversation.js
import { Ollama } from "@langchain/ollama";
import { ConversationChain } from "langchain/chains";
import { ConversationBufferMemory } from "langchain/memory";

const llm = new Ollama({
  baseUrl: "http://localhost:11434", // your Ollama server
  model: "gemma:2b",                // your pulled model
  temperature: 0.7,
});

const memory = new ConversationBufferMemory({
  returnMessages: true,
  memoryKey: "chat_history",
});

export const conversation = new ConversationChain({
  llm,
  memory,
});
