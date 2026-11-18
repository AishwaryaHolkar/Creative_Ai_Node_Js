
import axios from "axios";
import { getData, getSelectedColumn } from "../models/common.js";
import { fetchProjectSubfeaturesCountByIds, } from '../models/user.model.js';
import { cosineSimilarity } from "../utils/jsonUtils.js";
import fs from "fs";
import path from "path";
import { ChatOllama } from "@langchain/ollama";
import stringSimilarity from "string-similarity";

import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});
export async function findSimilarProjects(userText) {
  try {
    // 🔹 Step 1: Fetch projects
    const rows = await getSelectedColumn(
      "id, projectName, description",
      "builder_projects",
      "WHERE status = 1"
    );

    if (!rows?.length) {
      return {
        success: false,
        message: "No projects found",
        projects: [],
      };
    }

    // 🔹 Step 2: Keep prompt lightweight (IMPORTANT)
    const projectList = rows.map(p => ({
      id: p.id,
      name: p.projectName,
      desc: (p.description || "").slice(0, 200)
    }));

    const prompt = `
User requirement:
"${userText}"

Projects:
${JSON.stringify(projectList)}

Task:
- Match user requirement with projects
- Assign similarity score (0 to 1)
- Return top 7 most relevant projects
- Ignore projects with score < 0.65

Return ONLY JSON:
[
  { "id": number, "score": number }
]
`;

    // 🔹 Step 3: GPT Call
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini", // fast + cheap + good enough
      temperature: 0,
      messages: [
        { role: "system", content: "Return strict JSON only." },
        { role: "user", content: prompt }
      ],
    });

    let scoredProjects = [];

    try {
      scoredProjects = JSON.parse(
        completion.choices[0].message.content
      );
    } catch (err) {
      console.error("❌ JSON parse error:", completion.choices[0].message.content);
      return {
        success: false,
        message: "AI response parsing failed",
        projects: [],
      };
    }

    // 🔹 Step 4: Extra safety filtering (backend control)
    const filtered = scoredProjects
      .filter(p => p.score >= 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 7);

    if (!filtered.length) {
      return {
        success: false,
        message: `❌ No matching projects found.\n\n💡 Try custom build option.`,
        projects: [],
      };
    }

    // 🔹 Step 5: Fetch details
    const projectIds = filtered.map(p => p.id);

    const projectDetails = await fetchProjectSubfeaturesCountByIds(projectIds);

    // 🔹 Step 6: Maintain ranking order
    const orderedProjects = projectIds
      .map(id => projectDetails.find(p => p.id === id))
      .filter(Boolean);

    return {
      success: true,
      message: "Similar projects found",
      projects: orderedProjects,
    };

  } catch (err) {
    console.error("❌ GPT Matching Error:", err);

    return {
      success: false,
      message: "Server error",
      projects: [],
      error: err.message,
    };
  }
}



export async function answerFromKnowledgeBase(msg, projectState = {}) {
  try {
    // Step 1: Fetch all FAQs with precomputed embeddings from DB
    const faqs = await getData("faqs", ""); // [{ question, answer, embedding: [...] }, ...]

    if (!faqs || faqs.length === 0) {
      console.warn("No FAQs found in database.");
      return null;
    }

    // Step 2: Generate embedding for the user's message
    const embRes = await axios.post("http://localhost:11434/api/embeddings", {
      model: "nomic-embed-text",
      prompt: msg
    });
    const queryEmbedding = embRes.data.embedding;

    // Step 3: Compute cosine similarity with each FAQ embedding
    const scoredFaqs = faqs.map((faq) => {
      try {
        const emb = (faq.embeddings || "[]");
        const score = cosineSimilarity(queryEmbedding, emb);
        return { ...faq, score };
      } catch {
        return { ...faq, score: 0 };
      }
    });

    // Step 4: Sort by similarity
    scoredFaqs.sort((a, b) => b.score - a.score);
    const best = scoredFaqs[0];

    // Step 5: Confidence threshold
    if (!best || best.score < 0.85) {
      console.log("Low match confidence:", best?.score);
      return null;
    }

    // Step 6: Replace dynamic placeholders in answer
    const finalAnswer = best.answer
      .replace("{project}", projectState.description || "your project")
      .replace("{platform}", projectState.platforms?.join(", ") || "your chosen platform")
      .replace("{features}", projectState.suggestedFeatures?.join(", ") || "key features");

    return finalAnswer;
  } catch (err) {
    console.error("Error answering from knowledge base:", err.message);
    return null;
  }
}






// const model = new ChatOllama({
//   baseUrl: "http://localhost:11434",
//   model: "mistral",
//   temperature: 0.1,
// });

// export async function detectIntent(msg, projectState = {}, chatHistory = []) {
//   try {
//     const lowerMsg = msg.toLowerCase();
//     const platformKeywords = ["website", "android", "ios", "cross-platform", "both"];
//     if (!projectState.platforms) {
//       let bestMatch = stringSimilarity.findBestMatch(lowerMsg, platformKeywords);
//       // set a threshold for matching (0.7 = 70% similarity)
//       if (bestMatch.bestMatch.rating >= 0.7) {
//         return {
//           type: "platform",
//           data: { platform: bestMatch.bestMatch.target },
//         };
//       }
//     }

//     // 🧩 Quick AI high-level intent detection
//     const intentCheck = await model.invoke([
//       {
//         role: "system",
//         content: `
//             You are an assistant helping classify a user's message in a project planning chat.

//             Classify the user's message into one of these categories:
//             - "idea" → user is describing what kind of app or website to build
//             - "platform" → user mentions website, android, ios, or cross-platform
//             - "general" → anything unrelated to "idea" or "platform"
//             - "project_start" → only if the user explicitly says they want to START or BEGIN building something (e.g. "I want to build an app", "Let's start creating a website", "I want to design something"). 
//             - "greetings" → greeting message (hi, hello, hey, thanks, okay, great, nice to meet you etc.)

//             ✅ Rules:
//             - If the user has already provided the project idea, DO NOT classify it as "idea" again.
//             - If the user has already provided the platform, DO NOT classify it as "platform" again.
//             - If the message is just a greeting, classify as "greetings" even if other keywords appear.
//             - Do NOT classify as project_start if the user is asking questions like cost, duration, MVP, or timeline.

//             Reply with only one word: idea | platform | general | project_start | greetings
//           `,
//       },
//       { role: "user", content: lowerMsg },
//     ]);

//     let intent = intentCheck.content.trim().toLowerCase();

//     return {
//       type: intent,
//     };
//   } catch (err) {
//     console.error("❌ detectIntent error:", err);
//     return { type: "general" };
//   }
// }

export async function detectIntent(msg, projectState = {}, conversationContext) {

  const lowerMsg = msg.toLowerCase().trim();

  // If bot was waiting for description
  if (conversationContext.waitingFor === "project_description") {
    conversationContext.waitingFor = null;
    return { type: "idea" };
  }

  // 1️⃣ Fast pattern detection
  const fastIntent = detectIntentWithPatterns(lowerMsg, projectState);

  if (fastIntent) return fastIntent;

  // 2️⃣ AI fallback (OpenAI)
  try {

    const completion = await openai.chat.completions.create({

      model: "gpt-4o-mini",

      temperature: 0,

      messages: [
        {
          role: "system",
          content: `
You classify user intent for a project-building chatbot.
 
Possible intents:
 
greetings
platform
idea
question
general
 
Rules:
 
platform → user mentions website, android, ios, mobile  
idea → user describing app or website they want to build  
question → asking about price, cost, timeline, process  
general → anything else  
 
Respond with ONLY one word.
`
        },
        {
          role: "user",
          content: lowerMsg
        }
      ]

    });

    const rawOutput =
      completion.choices?.[0]?.message?.content
        ?.trim()
        ?.toLowerCase() || "";

    const match =
      rawOutput.match(/(greetings|project_start|platform|idea|question|general)/);

    const intent = match ? match[1] : "general";

    return { type: intent };

  } catch (err) {

    console.error("OpenAI intent detection failed:", err);

    return { type: "general" };

  }

}




function detectIntentWithPatterns(message, projectState = {}) {
  const msg = message.toLowerCase().trim();

  const KNOWN_APPS = [
    "uber", "ola", "swiggy", "zomato", "netflix", "amazon", "flipkart", "spotify",
    "airbnb", "facebook", "instagram", "astrotalk", "linkedin", "youtube",
    "whatsapp", "telegram", "snapchat", "tinder", "twitter", "x", "notion", "slack",
    "canva", "zoom", "teams", "pinterest", "google meet", "discord"
  ];

  const GREETING_KEYWORDS = [
    "hi", "hello", "hey", "heyy", "heyyy", "hola", "holaa", "howdy", "greetings", "wassup", "yo"
  ];

  const PLATFORM_KEYWORDS = [
    "website", "web", "android", "ios", "mobile", "desktop", "cross-platform", "cross platform", "both", "all"
  ];

  const INTENT_PATTERNS = {
    question:
      /\b(how much|cost|price|pricing|money|fee|budget|duration|timeline|time|how long|when|can you|could you|would you|what is|tell me about|explain|how does)\b/i,
    project_start:
      /\b(i\s*(want|would like|plan|intend|wish|looking to|need to)\s*(build|create|make|develop|start|launch|design)|\b(build|create|make|develop|start|launch|design)\s+(an\s+)?(app|website|platform|system|portal|product))\b/i,
    idea:
      /\b(app|website|platform|portal|system|marketplace|service|tool|application|software|product)\b/i,
  };

  // --- Priority: Questions first ---
  if (INTENT_PATTERNS.question.test(msg)) return { type: "question" };

  // --- Greeting detection ---
  const normalizedMsg = msg.replace(/[^a-z\s]/gi, "").trim();
  const fuzzyGreetingPattern = /^(h+i+|he+y+|he+llo+|ho+la+|yo+|hi+|hey+|hola+|hell+o+|wass+up+|how+dy+|greet+ing+s*)$/i;

  if (fuzzyGreetingPattern.test(normalizedMsg) || /\b(good\s*(morning|afternoon|evening))\b/i.test(msg)) {
    return { type: "greetings" };
  }

  const bestGreeting = stringSimilarity.findBestMatch(normalizedMsg, GREETING_KEYWORDS);
  if (bestGreeting.bestMatch.rating >= 0.6) {
    return { type: "greetings" };
  }

  // --- Fuzzy app detection (handles typos like "spotfy", "netfliix") ---
  const msgWords = msg.split(/\s+/);
  const fuzzyAppMatch = KNOWN_APPS.find(app => {
    const best = stringSimilarity.findBestMatch(app, msgWords);
    return best.bestMatch.rating > 0.75; // tolerance for typos
  });

  const mentionsKnownApp =
    KNOWN_APPS.some(app => msg.includes(app)) || Boolean(fuzzyAppMatch);

  // --- Project Start detection (enhanced clone/like/similar) ---
  if (INTENT_PATTERNS.project_start.test(msg)) {
    const afterPhrase = msg.replace(INTENT_PATTERNS.project_start, "").trim();
    const cloneLikePattern = /\b(clone|like|similar\s*to|based\s*on|inspired\s*by|type\s*of|version\s*of|app\s*(for|like)|like\s*a)\b/i;

    if (cloneLikePattern.test(msg) || mentionsKnownApp || afterPhrase.split(" ").length > 3) {
      return { type: "idea" };
    }
    return { type: "project_start" };
  }

  // --- Platform detection ---
  const normalizedPlatformMsg = msg.replace(/[^a-z\s]/gi, "").trim();
  const bestPlatform = stringSimilarity.findBestMatch(normalizedPlatformMsg, PLATFORM_KEYWORDS);
  if (bestPlatform.bestMatch.rating >= 0.5) {
    return { type: "platform", data: { platform: bestPlatform.bestMatch.target.toLowerCase() } };
  }

  // typo correction
  if (/(andriod|adrnoid|androiid|androd)/i.test(msg)) return { type: "platform", data: { platform: "android" } };
  if (/(webste|websit|wesbite|websit)/i.test(msg)) return { type: "platform", data: { platform: "website" } };
  if (/(ioss|ioos|i0s)/i.test(msg)) return { type: "platform", data: { platform: "ios" } };

  // --- Idea detection ---
  if (INTENT_PATTERNS.idea.test(msg) || mentionsKnownApp) return { type: "idea" };

  return null;
}

export default detectIntentWithPatterns;









export function updateProjectState(projectState, newData = {}) {
  return {
    ...projectState,
    description: newData.description || projectState.description,
    platforms: newData.platforms?.length ? newData.platforms : projectState.platforms,
    suggestedFeatures: projectState.suggestedFeatures || [],
  };
}

/**
 * Check if project info is complete
 */
export function isProjectComplete(projectState) {
  return projectState.description && projectState.platforms?.length > 0;
}

