//  export function cosineSimilarity(vecA, vecB) {
//     let dot = 0.0;
//     let normA = 0.0;
//     let normB = 0.0;
  
//     for (let i = 0; i < vecA.length; i++) {
//       dot += vecA[i] * vecB[i];
//       normA += vecA[i] * vecA[i];
//       normB += vecB[i] * vecB[i];
//     }
  
//     return dot / (Math.sqrt(normA) * Math.sqrt(normB));
//   }
  export function cosineSimilarity(vecA, vecB) {
    try {
      // Handle JSON string embeddings (from DB)
      if (typeof vecA === "string") vecA = JSON.parse(vecA);
      if (typeof vecB === "string") vecB = JSON.parse(vecB);
  
      // Ensure both are valid arrays
      if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length)
        return 0;
  
      // Use local accumulators for speed
      let dot = 0;
      let magA = 0;
      let magB = 0;
  
      // Single loop for performance
      for (let i = 0; i < vecA.length; i++) {
        const a = vecA[i];
        const b = vecB[i];
        dot += a * b;
        magA += a * a;
        magB += b * b;
      }
  
      const denominator = Math.sqrt(magA) * Math.sqrt(magB);
      if (denominator === 0) return 0;
  
      // Round to 6 decimal places for consistent scoring
      return +(dot / denominator).toFixed(6);
    } catch (err) {
      console.error("Error in cosineSimilarity:", err);
      return 0;
    }
  }


  export function makeJsonEvalPrompt(chatHistoryPlain) {
    const lines = chatHistoryPlain.split("\n").slice(-10).join("\n");
    return `
  You are a strict JSON generator. From the chat history, extract project details explicitly mentioned by the user.
  
  Chat history:
  ${lines}
  
  Rules:
  - description → include ONLY if the user explicitly described what the app or website should do, OR mentioned building something *like or similar to* a known app (e.g., "Spotify clone", "app like Instagram", "Uber-type app"). Treat such phrases as a valid description.
  - Do NOT treat completely generic phrases like "Build a website", "Build an app", or "I want to make something" as a description.
  - platforms → include ONLY if the user explicitly mentioned "website", "android", "ios", or "cross-platform". Do not guess from description. If none mentioned, set to null.
  - status → "collecting" if either description or platforms is null; "ready" if both are explicitly provided.
  
  Output format (JSON only, strictly):
  {
    "status": "collecting" | "ready",
    "project": {
      "description": string | null,
      "platforms": string[] | null
    }
  }
  Do NOT add any text before or after the JSON. Your output MUST be valid JSON.
  `;
  }
  


  // Convert LangChain messages to plain {role, content}
 export function toPlainHistory(lcMessages = []) {
    return lcMessages.map((m) => {
      const t = m._getType ? m._getType() : (m.role || "");
      const role = t === "human" ? "user" : t === "ai" ? "assistant" : "system";
      return { role, content: m.content };
    });
  }
  
  // Robust JSON parse (grabs first {...} if model adds extra tokens)
  export function cleanJSON(strOrObj) {
    if (!strOrObj) return strOrObj;
  
    // Extract string content if object (e.g. AIMessage)
    let str = typeof strOrObj === "string" ? strOrObj : strOrObj.content || "";
  
    // Normalize common model artifacts
    str = str
      .replace(/```json/gi, "")    // remove markdown JSON fences
      .replace(/```/g, "")
      .replace(/^\s*Here is.*?\n/i, "") // remove "Here is..." preambles
      .replace(/^\s*Output:\s*/i, "")   // remove "Output:" prefixes
      .trim();
  
    // Remove leading/trailing quotes (some models wrap entire JSON in quotes)
    if (str.startsWith('"') && str.endsWith('"')) {
      str = str.slice(1, -1);
    }
  
    return str;
  }
  
  export function tryParseJSON(textOrObj) {
    if (!textOrObj) return null;
  
    // Clean the input first
    const cleaned = cleanJSON(textOrObj);
  
    // Try full parse first
    try {
      return JSON.parse(cleaned);
    } catch (err) {
      // If failed, try to extract inner {...} block
      const match = cleaned.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          return JSON.parse(match[0]);
        } catch {
          return null;
        }
      }
    }
  
    return null;
  }
  

