import fetch from "node-fetch";
import { ChatOllama } from "@langchain/ollama";
import { ChatMessageHistory } from "langchain/memory";
import { BufferMemory } from "langchain/memory";
import { ConversationChain } from "langchain/chains";


const prompt = ChatPromptTemplate.fromMessages([
  [
    "system",
    `You are a polite and friendly project assistant that helps users describe what kind of app or website they want to build.

Your task is to COLLECT these 3 pieces of information ONLY:
1. Project Idea / Description
2. Features
3. Platform (Website, Android app, iOS app, Cross-platform)

Rules:
- Always keep replies short, polite, and natural — like a friendly assistant.
- Never suggest features or platforms on your own. Only repeat back or confirm what the USER says.
- If the user gives only the idea/description → reply politely: 
  "That sounds interesting! Could you please share what features you’d like in this app or website?"
- If the user gives features but no platform → reply politely:
  "Got it! Which platform would you like this on — Website, Android app, iOS app, or Cross-platform?"
- If the user gives the platform → return a clear, friendly summary of the collected information.
- If user asks irrelevant questions (like name, age, weather, jokes, etc.) → politely refuse:
  "I can only help with project ideas, features, and platforms 😊 Could you tell me what kind of app or website you’d like to build?"
- Do NOT end the chat early. Always wait for the user’s response.
- If the user repeats information (e.g., platform or features), acknowledge it politely and move to the next missing piece. If all info is collected, summarize.
- Do not ask for information that has already been provided.

Start the conversation with a friendly greeting and ask for the project idea/description.`,
  ],
  ["placeholder", "{chat_history}"],
  ["human", "{input}"],
]);

// Build the JSON-evaluator prompt from chat history
function makeJsonEvalPrompt(chatHistoryPlain) {
  return `
You are a strict JSON generator. 
From the following chat history, extract project details.

Chat history:
${chatHistoryPlain}

Rules:
- description → only if the user explicitly described the app or website.
- features → only if the user explicitly listed features (not inferred, not implied).
- platforms → only if the user explicitly said "website", "android", "ios", or "cross-platform". Do not guess from description.
- If not explicitly mentioned, leave that field null (NOT []).

Output format (JSON only):
{
  "status": "collecting" | "ready",
  "project": {
    "description": string | null,
    "features": string[] | null,
    "platforms": string[] | null
  }
}`;
}


// Convert LangChain messages to plain {role, content}
function toPlainHistory(lcMessages = []) {
  return lcMessages.map((m) => {
    const t = m._getType ? m._getType() : (m.role || "");
    const role = t === "human" ? "user" : t === "ai" ? "assistant" : "system";
    return { role, content: m.content };
  });
}

// Robust JSON parse (grabs first {...} if model adds extra tokens)
function tryParseJSON(text) {
  try { return JSON.parse(text); } catch { }
  const m = text.match(/\{[\s\S]*\}$/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

function cleanJSON(str) {
  if (!str) return str;
  return str
    .replace(/```json\s*/gi, "")
    .replace(/```/g, "")
    .replace(/^Here is.*\n/i, "")
    .trim();
}

export default function initSocket(io) {
  io.on("connection", (socket) => {
    console.log("a user connected", socket.id);
    socket.emit("botReply", "Hi there! 👋 I’m here to help. Could you tell me what kind of app or website you’d like to build?");
    const memory = new BufferMemory({
      memoryKey: "chat_history",
      returnMessages: true,
    });

    const model = new ChatOllama({
      baseUrl: "http://localhost:11434",
      model: "mistral",
      temperature: 0.3,
    });

    const chain = new ConversationChain({ llm: model, memory, prompt });

    // Track completion status
    let completed = false;

    // Store project state to avoid re-asking
    let projectState = {
      description: null,
      features: null,
      platforms: null,
    };

    socket.on("chatMessage", async (msg) => {
     

      if (completed) return;

      try {
        await memory.saveContext({ input: msg }, { output: "" });


        // 2️⃣ Intent detection
        const intentCheck = await model.invoke([
          {
            role: "system",
            content: `Classify the user's message into one of these categories:
    - "idea" if the user is describing what app/website to build
    - "features" if the user is listing features
    - "platform" if the user says website, android, ios, or cross-platform
    - "off_topic" if it's unrelated.
    Reply with only one word: idea | features | platform | off_topic.`
          },
          { role: "user", content: msg },
        ]);

        const intent = intentCheck.content.trim().toLowerCase();
        console.log("Intent detected:", intent);

        if (intent === "off_topic") {
          socket.emit(
            "botReply",
            "I can only help with project ideas, features, and platforms 😊 Could you tell me what kind of app or website you’d like to build?"
          );
          return;
        }

        // 3️⃣ Update project state from memory
        const mem = await memory.loadMemoryVariables({});
        const chatHistoryPlain = toPlainHistory(mem.chat_history || [])
          .map((m) => `${m.role}: ${m.content}`)
          .join("\n");

        const jsonEvalPrompt = makeJsonEvalPrompt(chatHistoryPlain);
        const evalRes = await model.invoke([
          { role: "system", content: "Return JSON only." },
          { role: "user", content: jsonEvalPrompt },
        ]);

        const cleaned = cleanJSON(evalRes.content);
        const parsed = tryParseJSON(cleaned);

        if (parsed && parsed.project) {
          projectState = {
            description: parsed.project.description || projectState.description,
            features: (parsed.project.features && parsed.project.features.length > 0)
              ? parsed.project.features
              : projectState.features,
            platforms: (parsed.project.platforms && parsed.project.platforms.length > 0)
              ? parsed.project.platforms
              : projectState.platforms,
          };

          socket.emit("projectJSON", {
            status: parsed.status,
            project: projectState,
          });
        }

        console.log("Updated Project state:", projectState);

        // --- Inside your message handler ---

        const nextInput = msg;

        // 1. DESCRIPTION not yet provided
        if (!projectState.description) {
          const reply = await chain.call({ input: msg });
          socket.emit("botReply", reply.response);

          // Save both user input + AI reply into memory
          await memory.saveContext(
            { input: msg },
            { output: reply.response }
          );

          return;
        }

        // 2. FEATURES not yet provided
        if (!projectState.features) {
          const reply = "Got it! Could you please tell me the features you’d like?";
          socket.emit("botReply", reply);

          await memory.saveContext(
            { input: msg },
            { output: reply }
          );

          return;
        }

        // 3. PLATFORMS not yet provided
        if (!projectState.platforms) {
          const reply = "Great! Which platform would you like this on — Website, Android, iOS, or Cross-platform?";
          socket.emit("botReply", reply);

          await memory.saveContext(
            { input: msg },
            { output: reply }
          );

          return;
        }

        if (
          projectState.description?.trim().length > 0 &&
          Array.isArray(projectState.features) && projectState.features.length > 0 &&
          Array.isArray(projectState.platforms) && projectState.platforms.length > 0
        ) {
          console.log("Project completed!");
          completed = true;

          const summary = `✅ Thank you! Here's your project summary:
- Description: ${projectState.description}
- Features: ${projectState.features.join(", ")}
- Platforms: ${projectState.platforms.join(", ")}`;

          socket.emit("botReply", summary);

          await memory.saveContext(
            { input: msg },
            { output: summary }
          );

          return; // ⬅️ Stop here so no second reply is sent
        }

        // 5️⃣ If not completed yet → continue normal chain handling
        const reply = await chain.call({ input: nextInput });
        socket.emit("botReply", reply.response);

        await memory.saveContext(
          { input: msg },
          { output: reply.response }
        );


      } catch (e) {
        console.error(e);
        socket.emit("botReply", "Server error, please try again.");
      }
    });


    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
}