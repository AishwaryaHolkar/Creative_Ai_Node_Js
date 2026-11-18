import fetch from "node-fetch";
import { fetchProjectsFeaturesSubfeatures } from "../models/user.model.js";
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

export async function getMatchedFeatures(projectState) {
  try {

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `
You are an expert product designer helping define MVP features for software products.

Rules:
- Generate at least 10 useful mvp product features which cover the main use cases.
- Avoid generic items like "home page" or "navigation".
- Focus on real functionality users need.
- Return ONLY JSON in this format:

{
 "matched_features": [
   "feature1",
   "feature2"
 ]
}
`
        },
        {
          role: "user",
          content: `Project description: ${projectState.description}`
        }
      ]
    });

    const result = JSON.parse(completion.choices[0].message.content);

    return result;

  } catch (err) {
    console.error("❌ Unexpected error in getMatchedFeatures:", err);
    return { matched_features: [] };
  }
}


function safeParseFeatures(rawText = "") {
  try {
    // 1️⃣ Find JSON block first
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    let jsonString = jsonMatch ? jsonMatch[0] : rawText.trim();

    if (!jsonString) return { matched_features: [] };

    // 2️⃣ Clean obvious issues
    jsonString = jsonString
      .replace(/(\r\n|\n|\r|\t)/g, " ")      // remove line breaks/tabs
      .replace(/,\s*]/g, "]")                // remove trailing commas in arrays
      .replace(/,\s*}/g, "}")                // remove trailing commas in objects
      .replace(/“|”/g, '"')                  // fix curly quotes
      .replace(/‘|’/g, "'")                  // fix curly apostrophes
      .replace(/\\+"/g, '"')                 // unescape bad quotes
      .replace(/"\s+"/g, '" "')              // fix string spacing
      .trim();

    // 3️⃣ Try parsing as proper JSON
    try {
      const parsed = JSON.parse(jsonString);
      if (Array.isArray(parsed?.matched_features)) return parsed;
    } catch {}

    // 4️⃣ Fallback: extract only array content
    const arrayMatch = jsonString.match(/\[[\s\S]*?\]/);
    if (arrayMatch) {
      const items = arrayMatch[0]
        .replace(/[\[\]]/g, "")
        .split(/["']\s*,\s*["']/)
        .map(i => i.replace(/["']/g, "").trim())
        .filter(Boolean);
      if (items.length) return { matched_features: items };
    }

    // 5️⃣ Final fallback
    return { matched_features: [] };
  } catch (err) {
    console.error("❌ Final JSON recovery failed:", err);
    return { matched_features: [] };
  }
}


export const getProjectDetailsById = async (projectId) => {
  try {
    const data = await fetchProjectsFeaturesSubfeatures(projectId);

    if (!data.length) {
      return { success: false, message: "Data not found", data: [] };
    }

    const result = data.map((row) => ({
      id: row.featureId,
      featureName: row.featureName

    }));

    return { success: true, message: 'Data found successfully', data: result };
  } catch (error) {
    console.error(error);
    return { success: false, message: 'Internal server error', data: [] };
  }
};


  