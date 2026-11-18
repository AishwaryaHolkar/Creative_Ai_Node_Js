import OpenAI from "openai";
import dotenv from "dotenv";

dotenv.config();

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const MATCH_THRESHOLD = 0.95;

// Small / cheap model for matching only.
// You can change this from env without touching the code.
const MATCH_MODEL = "gpt-5.6-luna";


export async function findMatchingPrebuiltProject({
  userPrompt,
  candidates = [],
}) {
  if (!userPrompt || !String(userPrompt).trim()) {
    return {
      matched: false,
      similarity: 0,
      project: null,
    };
  }

  if (!Array.isArray(candidates) || candidates.length === 0) {
    return {
      matched: false,
      similarity: 0,
      project: null,
    };
  }

  const cleanedCandidates = candidates
    .filter(
      (candidate) =>
        candidate &&
        candidate.projectId &&
        candidate.prompt
    )
    .slice(0, 10)
    .map((candidate) => ({
      projectId: String(candidate.projectId),
      prompt: String(candidate.prompt).trim(),
    }));

  if (!cleanedCandidates.length) {
    return {
      matched: false,
      similarity: 0,
      project: null,
    };
  }

  const candidateText = cleanedCandidates
    .map(
      (candidate, index) => `
CANDIDATE ${index + 1}
project_id: ${candidate.projectId}
prompt:
${candidate.prompt}
`
    )
    .join("\n-------------------------\n");

 
const systemPrompt = `
You are a strict project prompt matching engine.
 
Determine whether the user's COMPLETE project request is substantially the
SAME project as one of the existing prebuilt projects.
 
MATCHING RULES:
 
- Compare the COMPLETE user prompt directly with each saved candidate prompt.
- The saved candidate prompt is the source of truth.
- Compare core business/domain, project purpose, target use case, product type,
  business model and major workflows.
- Ignore wording differences, paraphrasing, styling, branding and copy changes.
- Common generic features such as search, filters, profiles, favorites,
  checkout, payments, reviews, notifications, tracking, dashboards and
  recommendations may be added or removed without automatically preventing
  a match.
- However, DO NOT treat a domain-specific product, business model, payment
  model, workflow or use case as a generic feature addition.
- If the user introduces a specialized product/domain that is not represented
  in the candidate prompt, return matched=false.
- A generic marketplace must NOT match a specialized marketplace simply because
  both have products, search, checkout and seller features.
- A generic ecommerce project must NOT match a project centered around a
  specific product/business domain unless that domain is already represented
  in the candidate.
- Specific real-world business information such as business name, address,
  opening hours, actual products, menu, prices, services, contact details,
  branding or unique business content makes the request CUSTOM and should
  return matched=false when those details are not present in the candidate.
- Major changes to the fundamental business/domain, product type, business
  model or project purpose must return matched=false.
- Extra generic features within the SAME domain can still match.
- The existing project should be reusable as the foundation without changing
  its fundamental purpose or business context.
- Return exactly ONE best candidate.
 
IMPORTANT:
A similarity of 0.95+ does NOT mean "both projects share many features".
It means the COMPLETE project requirements are essentially the same and the
prebuilt project can be reused with only minor changes.
 
Examples:
 
Generic marketplace:
"Marketplace for independent sellers with products, search, cart, checkout,
reviews and order tracking."
 
=> Generic marketplace with additional filters or wishlist = MATCH
 
=> Marketplace specifically for stickers, collectibles or another specialized
product domain not present in the candidate = NO MATCH
 
=> Marketplace for a specific named business with its own products, prices,
address or branding = NO MATCH
 
Return matched=true ONLY when similarity >= 0.95.
 
Return JSON only.
`;


 
const userMessage = `
USER'S NEW PROJECT PROMPT
========================
${String(userPrompt).trim()}
 
EXISTING PREBUILT PROJECTS
==========================
${candidateText}
 
Determine the best match by comparing the COMPLETE project requirements,
not just the shared generic features.
 
Do NOT give high similarity merely because both projects belong to the same
broad category such as ecommerce, marketplace, booking, dashboard, etc.
 
Return this exact JSON structure:
 
{
  "matched": true,
  "project_id": "project-id",
  "similarity": 0.97,
  "reason": "Short explanation"
}
 
OR:
 
{
  "matched": false,
  "project_id": null,
  "similarity": 0,
  "reason": "No existing project is sufficiently similar"
}
 
Rules:
- similarity must be a number between 0 and 1.
- matched MUST be true only when similarity >= 0.95.
- Do not return markdown.
- Do not return additional fields.
`;

  const MAX_ATTEMPTS = 3;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      console.log(
        `prebuiltProjectMatcher: attempt ${attempt}/${MAX_ATTEMPTS}`,
        {
          candidateCount: cleanedCandidates.length,
          model: MATCH_MODEL,
        }
      );

      const response = await client.responses.create({
        model: MATCH_MODEL,

        input: [
          {
            role: "system",
            content: systemPrompt,
          },
          {
            role: "user",
            content: userMessage,
          },
        ],

        max_output_tokens: 3000
      });

      const rawText = String(
        response?.output_text || ""
      ).trim();

      console.log(
        `prebuiltProjectMatcher: raw response attempt ${attempt}`,
        rawText
      );

      const parsed = parseMatcherResponse(rawText);

      // Invalid / truncated / malformed response -> retry
      if (!parsed) {
        console.warn(
          `prebuiltProjectMatcher: invalid response on attempt ${attempt}`
        );

        if (attempt < MAX_ATTEMPTS) {
          continue;
        }

        return {
          matched: false,
          similarity: 0,
          project: null,
          reason: "Matcher returned invalid response",
        };
      }

      const similarity = normalizeSimilarity(
        parsed.similarity
      );

      const matched =
        parsed.matched === true &&
        similarity >= MATCH_THRESHOLD;

      if (!matched) {
        return {
          matched: false,
          similarity,
          project: null,
          reason:
            parsed.reason ||
            "No sufficiently similar prebuilt project found",
        };
      }

      const matchedProject =
        cleanedCandidates.find(
          (candidate) =>
            candidate.projectId ===
            String(parsed.project_id)
        );

      // LLM selected an ID that doesn't exist -> retry
      if (!matchedProject) {
        console.warn(
          `prebuiltProjectMatcher: unknown project on attempt ${attempt}`,
          parsed.project_id
        );

        if (attempt < MAX_ATTEMPTS) {
          continue;
        }

        return {
          matched: false,
          similarity: 0,
          project: null,
          reason: "Matcher returned an unknown project",
        };
      }

      console.log(
        "prebuiltProjectMatcher: MATCH FOUND",
        {
          projectId: matchedProject.projectId,
          similarity,
          attempt,
        }
      );

      return {
        matched: true,
        similarity,
        project: matchedProject,
        reason: parsed.reason || null,
      };
    } catch (error) {
      console.error(
        `prebuiltProjectMatcher: attempt ${attempt} failed`,
        error
      );

      // Retry API/model failures as well
      if (attempt < MAX_ATTEMPTS) {
        continue;
      }

      return {
        matched: false,
        similarity: 0,
        project: null,
        error: error?.message || "Matcher failed",
      };
    }
  }

  return {
    matched: false,
    similarity: 0,
    project: null,
  };
}

/**
 * Safely parse LLM JSON.
 */
function parseMatcherResponse(text) {
  let clean = String(text || "").trim();

  // Remove markdown fences if model returns them.
  clean = clean
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Extract first JSON object if extra text exists.
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    return null;
  }

  clean = clean.slice(start, end + 1);

  try {
    return JSON.parse(clean);
  } catch (error) {
    console.error(
      "prebuiltProjectMatcher: JSON parse error",
      error
    );

    return null;
  }
}

/**
 * Convert possible percentage values to 0-1.
 *
 * 0.97 -> 0.97
 * 97   -> 0.97
 */
function normalizeSimilarity(value) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return 0;
  }

  if (number > 1) {
    return Math.min(number / 100, 1);
  }

  return Math.max(0, Math.min(number, 1));
}


