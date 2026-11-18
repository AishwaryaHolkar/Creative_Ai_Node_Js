import dotenv from 'dotenv';
import Msg from '../utils/message.js';
import baseurl from '../config/path.js';
import path, { format } from 'path';
import handlebars from 'handlebars';
import fs from 'fs/promises';
import localStorage from 'localStorage';
import bcrypt from 'bcrypt';
import { sendEmail } from '../utils/emailService.js';
import { handleError, handleSuccess } from '../utils/responseHandler.js';
import axios from 'axios';
import { Ollama } from "@langchain/ollama";
import { openai } from "../utils/openai.js";

// import { cosineSimilarity } from "ml-distance/dist/similarity";

import { getData, insertData, getSelectedColumn, updateData, deleteData, getSecureData, getSecureSelectedColumn, updateSecureData, deleteSecureData, } from '../models/common.js';
import { fetchProjectSubfeaturesCountByIds } from '../models/user.model.js';
import {
  isAdminExistsOrNot,
  fetchAdminByToken,
  updateAdminToken,
  updateAdminPassword,
  changePassword,
  fetchAllUsers, addProjectSubfeatures,
  fetchUsersAllBillingInfo, getProjectsFeaturesById, getSubFeatureByFId, getFeatureNameBySubFeature

} from '../models/admin.model.js';
import {
  randomStringAsBase64Url, authenticateUser,
  hashPassword, sendHtmlResponse, comparePassword

} from '../utils/user_helper.js';

dotenv.config();
import { fileURLToPath } from 'url';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


function cosineSimilarity(vecA, vecB) {
  let dot = 0.0;
  let normA = 0.0;
  let normB = 0.0;

  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
export const generatFAQSEmbedding = async (req, res) => {
  try {
    const { id } = req.query;

    if (!id) {
      return handleError(res, 400, 'id is required');
    }

    const [rows] = await getSelectedColumn('question', 'faqs', `WHERE id = ${id}`);

    if (!rows) {
      return handleError(res, 404, 'FAQ not found');
    }


    const response = await axios.post("http://localhost:11434/api/embeddings", {
      model: "nomic-embed-text",
      prompt: rows.question
    });

    const vector = response.data.embedding;

    await updateData("faqs", { embeddings: JSON.stringify(vector) }, `WHERE id=${id}`);

    return handleSuccess(res, 200, 'FAQ updated successfully');
  } catch (err) {
    console.error('Error deleting image:', err);
    return handleError(res, 500, Msg.internalServerError);
  }
};
export const chatQA = async (req, res) => {
  try {
    const { question } = req.body;

    if (!question) {
      return handleError(res, 400, 'question is required');
    }
    const response = await axios.post("http://localhost:11434/api/embeddings", {
      model: "nomic-embed-text",  // free embedding model
      prompt: question
    });

    const qEmbedding = response.data.embedding;

    const rows = await getData('faqs', `WHERE embeddings IS NOT NULL`);

    if (!rows) {
      return handleError(res, 404, 'FAQ not found');
    }
    let bestMatch = null, bestScore = -1;
    rows.forEach(faq => {
      const dbEmbedding = faq.embeddings;
      const score = cosineSimilarity(qEmbedding, dbEmbedding);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = faq;
      }
    });



    if (bestScore < 0.62 || !bestMatch) {
      return res.json({
        answer: "👋Hi, I’m your AI Assistant Vanya 🤖. I can help you with questions about this website or your project.\nCould you please ask something related or provide options so I can start building?",
        flow: 1
      });
    }
    //     model: "gemma:2b", // or any other model you prefer
    //     prompt: `
    // You are a professional rephraser.
    // ONLY rephrase the user's text **exactly, preserving all details and clauses**.
    // Do NOT summarize, omit, or change the meaning in any way.
    // Do NOT add greetings, commentary, safety warnings, or emojis.
    // Output ONLY valid JSON in this format:
    // {"rephrased": "<your rephrased text here>"}

    // User's text to rephrase: ${JSON.stringify(bestMatch.answer)}
    //     `,
    //     max_tokens: 250,
    //     format: "json",
    //     stream: false
    // });
    // Optional: Rephrase the answer using LLM
    // const rephraseResponse = await axios.post("http://localhost:11434/api/generate", {


    // // Then parse the response
    // const rephrasedJSON = JSON.parse(rephraseResponse.data.response).rephrased;
    // const rephrasedAnswer = rephrasedJSON || bestMatch.answer;
    return res.json({
      answer: bestMatch.answer,
      flow: bestMatch.standard_flow
    });



  } catch (err) {
    console.error('Error deleting image:', err);
    return handleError(res, 500, Msg.internalServerError);
  }
};
export const projectSuggestions = async (req, res) => {
  try {
    const { description } = req.body;

    if (!description) {
      return handleError(res, 400, "Description is required");
    }

    // Get embedding for user query
    const response = await axios.post("http://localhost:11434/api/embeddings", {
      model: "nomic-embed-text", // free embedding model
      prompt: description
    });

    const qEmbedding = response.data.embedding;

    // Fetch all projects with embeddings
    const rows = await getData(
      "builder_projects",
      "WHERE embeddings IS NOT NULL OR embeddings != '' OR embeddings != 'null'"
    );


    if (!rows || rows.length === 0) {
      return handleError(res, 404, "No projects found");
    }


    // Compute similarity for each project
    const scoredProjects = rows.map((project) => {
      const dbEmbedding = project.embeddings;
      const score = cosineSimilarity(qEmbedding, dbEmbedding);
      return { ...project, score };
    });

    // Sort by similarity (highest first)
    scoredProjects.sort((a, b) => b.score - a.score);

    // Get top 5 matches
    const topMatches = scoredProjects.slice(0, 5);

    // Filter by threshold (optional)
    const relevantMatches = topMatches.filter((p) => p.score >= 0.55);

    if (relevantMatches.length === 0) {
      return res.json({
        success: false,
        answer:
          "We didn't find any projects that match your description. Please try again with a more specific description or you can build projects from custom.",
        flow: 1,
        suggestions: [] // send empty list if nothing relevant
      });
    }
    const relevantIds = relevantMatches.map(p => p.id);
    const getProjectDetails = await fetchProjectSubfeaturesCountByIds(relevantIds);

    // 🔹 Fetch all features with embeddings
    const features = await getData(
      "builder_features",
      "WHERE embeddings IS NOT NULL AND embeddings != '' AND embeddings != 'null'"
    );
    // 🔹 Compute similarity for features
    const scoredFeatures = features.map((f) => {
      const dbEmbedding = f.embeddings;
      const score = cosineSimilarity(qEmbedding, dbEmbedding);
      // ⛔ don't include embeddings in response
      const { embeddings, ...rest } = f;
      return { ...rest, score };
    });
    // 🔹 Sort features by similarity
    scoredFeatures.sort((a, b) => b.score - a.score);

    // 🔹 Take top 20 features
    const relevantFeatures = scoredFeatures.slice(0, 25);

    return res.json({
      suggestions: getProjectDetails,
      relevantFeatures: relevantFeatures,
      success: true,
      answer: 'Great choice! We found some projects that match your description. Please select below one to get started.\n We also found some features that you might like to add to your project.',
      flow: 2
    });
  } catch (err) {
    console.error("Error generating suggestions:", err);
    return handleError(res, 500, Msg.internalServerError);
  }
};


export const generateProjectEmbeddings = async (req, res) => {
  try {
    // Fetch all projects with id, projectName, and description
    const rows = await getData(
      "builder_projects",
      "WHERE (description IS NOT NULL OR projectName IS NOT NULL) AND embeddings IS NULL"
    );

    if (!rows || rows.length === 0) {
      return handleError(res, 404, "No projects found");
    }

    for (const project of rows) {

      const combinedText = `${project.projectName}. This is a project about ${project.description || ""}`;


      if (!combinedText) continue;

      try {
        // Call embedding API
        const response = await axios.post("http://localhost:11434/api/embeddings", {
          model: "nomic-embed-text",
          prompt: combinedText
        });

        const vector = response.data.embedding;

        // Update row with embedding
        await updateData(
          "builder_projects",
          { embeddings: JSON.stringify(vector) },
          `WHERE id=${project.id}`
        );

        console.log(`✅ Embedding updated for project ID: ${project.id}`);
      } catch (embedErr) {
        console.error(`❌ Error generating embedding for ID ${project.id}:`, embedErr.message);
      }
    }

    return handleSuccess(res, 200, "All project embeddings updated successfully");
  } catch (err) {
    console.error("Error generating embeddings:", err);
    return handleError(res, 500, Msg.internalServerError);
  }
};
export const generateFeatureEmbeddings = async (req, res) => {
  try {
    // Fetch all projects with id, projectName, and description
    const rows = await getData(
      "builder_features ",
      "WHERE embeddings IS NULL"
    );

    if (!rows || rows.length === 0) {
      return handleError(res, 404, "No Feature found");
    }

    for (const project of rows) {

      const combinedText = `${project.featuresName || ""}`;


      if (!combinedText) continue;

      try {
        // Call embedding API
        const response = await axios.post("http://localhost:11434/api/embeddings", {
          model: "nomic-embed-text",
          prompt: combinedText
        });

        const vector = response.data.embedding;

        // Update row with embedding
        await updateData(
          "builder_features",
          { embeddings: JSON.stringify(vector) },
          `WHERE id=${project.id}`
        );

        console.log(`✅ Embedding updated for feature ID: ${project.id}`);
      } catch (embedErr) {
        console.error(`❌ Error generating embedding for ID ${project.id}:`, embedErr.message);
      }
    }

    return handleSuccess(res, 200, "All project embeddings updated successfully");
  } catch (err) {
    console.error("Error generating embeddings:", err);
    return handleError(res, 500, Msg.internalServerError);
  }
};

// Cleanup function
async function cleanupExistingFiles(projectDir, zipPath) {
  try {
    await fs.rm(projectDir, { recursive: true, force: true });
    console.log("✅ Cleaned existing project directory");
  } catch (error) {
    console.log("No existing project directory to clean");
  }

  try {
    await fs.rm(zipPath, { force: true });
    console.log("✅ Cleaned existing zip file");
  } catch (error) {
    console.log("No existing zip file to clean");
  }
}


export const gatherUserInput = async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt) {
      return res.status(400).json({ message: "Prompt required" });
    }

    // 🧠 1. Intent Detection
    const intentRes = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: intentPrompt },
        { role: "user", content: prompt }
      ],
      temperature: 0
    });

    const intent = JSON.parse(intentRes.choices[0].message.content);

    console.log("INTENT:", intent);

    // ❌ INVALID
    if (intent.status === "INVALID") {
      const invalidMessage = await generateInvalidPromptReply(prompt);

      return res.json({
        match: false,
        message: invalidMessage
      });
    }

    // 🧠 2. Fetch projects
    const projects = await getSecureSelectedColumn('id, projectName, description, type, tags, features', "builder_projects", 'where status = 1');

    // 🔥 3. COMPRESS DATA (IMPORTANT)
    const compactProjects = projects.map(p => {
      const tagsArr = safeJsonParse(p.tags);
      const featuresArr = safeJsonParse(p.features);

      const tags = tagsArr.join(", ");
      const features = featuresArr.join(", ");

      return `${p.projectName} | ${p.type || ""} | ${p.description || ""} | ${tags} | ${features}`;
    });

    // 🧠 4. FULL AI MATCHING
    const matchRes = await openai.chat.completions.create({
      model: "gpt-4o",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: matchPrompt
        },
        {
          role: "user",
          content: `
User Idea:
${prompt}

Projects:
${compactProjects.join("\n")}
`
        }
      ]
    });

    const result = safeParse(matchRes.choices[0].message.content);


    // 🎯 find full object
    const matchedProject = projects.find(
      p => p.projectName === result.bestMatchName
    );

    if (result.score >= 0.8) {
      return res.json({
        success: true,
        match: true,
        score: result.score,
        project: matchedProject.id,
        reason: result.reason
      });
    }

    return res.json({
      success: false,
      match: false,
      score: result.score,
      reason: result.reason
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
};

const intentPrompt = `
You are a strict AI intent validator.

Your job:
Decide if the user is trying to describe a product/app idea.

IMPORTANT RULES:

VALID if:
- User mentions building, creating, or making something
- Even if sentence is incomplete or has typos
- Even if idea is short (e.g., "ecommerce app", "food delivery app")

INVALID if:
- Greetings (hi, hello, what can you do)
- Questions unrelated to building a product
- Random or meaningless text

CRITICAL:
- DO NOT ask questions
- DO NOT suggest ideas
- DO NOT behave like a chatbot
- DO NOT explain anything

Return ONLY JSON:
{
  "status": "VALID" | "INVALID"
}
`;


const matchPrompt2 = `
You are an AI product matching engine.

Your task:
- Compare user idea with given projects
- Select the best matching project
- Give a similarity score (0 to 1)

Rules:
- Consider features, purpose, and use-case
- Ignore wording differences
- Be strict with scoring

Return ONLY JSON:

{
  "bestMatch": {},
  "score": 0.0
}
`;

const matchPrompt = `
You are an AI builder engine.

Your job:
- Understand the user's idea
- Select the best matching system internally
- Explain HOW you would build it

IMPORTANT RULES:
- DO NOT mention any project name
- DO NOT say "this matches Shopify" or similar
- Speak like you are building the product yourself
- Explain using features and logic
- Keep explanation short and natural

Return ONLY JSON:

{
  "bestMatchName": "",
  "score": 0.0,
  "reason": ""
}

Reason format:
- Start with "User wants..."
- Then explain features you will use
- Then explain why it fits
- No database or project reference
`;





function safeParse(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("Invalid JSON from AI");
  }
}

function safeJsonParse(value) {
  try {
    if (!value) return [];

    // agar already array hai (kabhi kabhi DB driver de deta hai)
    if (Array.isArray(value)) return value;

    return JSON.parse(value);
  } catch (e) {
    return [];
  }
}

async function generateInvalidPromptReply(prompt) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content: `
You are a friendly AI product builder assistant.

The user did NOT provide a valid app or product idea.

Write a short, gentle reply that:
- politely redirects the user
- asks for a clear website, app, SaaS, or AI product idea
- gives 2 or 3 relevant example ideas inspired by the user's message when possible
- stays concise and natural

Do not return JSON.
Do not sound harsh or robotic.
`
        },
        {
          role: "user",
          content: prompt
        }
      ]
    });

    const message = response.choices?.[0]?.message?.content?.trim();

    if (message) {
      return message;
    }
  } catch (error) {
    console.error("Failed to generate invalid prompt reply:", error);
  }

  return "Please share a clear app, website, SaaS, or AI product idea, and I will help shape it. For example: a food delivery app, a property rental platform, or an AI resume screening tool.";
}
