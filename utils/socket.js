import fetch from "node-fetch";
import { ChatOllama } from "@langchain/ollama";
import { getData, getDataPagination, getSelectedColumn, insertData, updateData, deleteData } from '../models/common.js';
import { fetchProjectSubfeaturesCountByIds } from '../models/user.model.js';
import { handleError, handleSuccess } from '../utils/responseHandler.js';
import axios from 'axios';
import { makeJsonEvalPrompt, cleanJSON, toPlainHistory, tryParseJSON, cosineSimilarity } from "./jsonUtils.js";
import { answerFromKnowledgeBase, findSimilarProjects, detectIntent, updateProjectState, isProjectComplete } from "../models/chatbot.js";
import { getMatchedFeatures } from "../utils/feature.js";
import { fetchProjectDetailedById } from "../controllers/user_controller.js";
import { stopJobForSocket, runAIPreview } from "../services/old_multi_pipeline_flow/ai_service.js";


import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// export default function initProjectBotSocket(io) {

//   io.on("connection", (socket) => {

//     console.log("🟢 User connected:", socket.id);

//     // Custom chat history
//     let chatHistory = [
//       {
//         role: "system",
//         content: `
// You are a polite and friendly project assistant.

// Your task is to COLLECT only:
// 1. Project Idea / Description
// 2. Platform (Website, Android app, iOS app, Cross-platform)

// Rules:
// - Ask only one question at a time
// - Ask for project idea first
// - Once idea is given ask platform
// - Keep replies short
// `
//       }
//     ];

//     // In-memory project state
//     let projectState = {
//       status: "collecting",
//       description: null,
//       platforms: null,
//       suggestedFeatures: [],
//       awaitingConfirmation: false,
//       selectedProjectId: null
//     };

//     let conversationContext = { waitingFor: null };
//     let completed = false;

//     socket.on("chatMessage", async (msg) => {

//       try {

//         // limit history
//         if (chatHistory.length > 12) {
//           chatHistory = [chatHistory[0], ...chatHistory.slice(-10)];
//         }

//         chatHistory.push({
//           role: "user",
//           content: msg
//         });
//  console.log("projectState", projectState);
//         if (projectState.awaitingConfirmation) {

//           if (msg.toLowerCase() === "yes") {

//             socket.emit("botReply", "🚀 Great! I'm starting your AI-customized project now.");

//             socket.emit("navigateToBuilder", {
//               projectId: projectState.selectedProjectId
//             });

//             projectState.awaitingConfirmation = false;
//             return;
//           }

//           if (msg.toLowerCase() === "no") {

//             socket.emit("botReply", "👍 No problem! You can continue customizing your project manually.");

//             projectState.awaitingConfirmation = false;
//             return;
//           }

//         }

//         // Detect intent (tumhara function same)
//         const intent = await detectIntent(msg, projectState, conversationContext);

//         console.log("intent", intent);

//         switch (intent.type) {

//           case "greetings": {

//             const reply = "Hi there! 👋 How can I assist you with your project?";

//             socket.emit("botReply", reply);

//             chatHistory.push({
//               role: "assistant",
//               content: reply
//             });

//             break;
//           }

//           case "question":
//           case "general": {


//             socket.emit("loader_message", "Thinking...");

//             const completion = await openai.chat.completions.create({
//               model: "gpt-4o-mini",
//               temperature: 0.3,
//               response_format: { type: "json_object" },
//               messages: [
//                 {
//                   role: "system",
//                   content: `
// You are an AI assistant helping users understand what kind of software projects can be built.

// Guidelines:
// - Answer the user's question clearly.
// - Provide short helpful explanations.
// - If user asks about examples, give examples like apps, websites, marketplaces, SaaS platforms etc.
// - Do NOT ask again for project idea unless user clearly wants to start building a project.
// - Keep answers short and friendly (2-4 sentences).
// `
//                 },
//                 {
//                   role: "user",
//                   content: msg
//                 }
//               ]
//             });

//             const reply = completion.choices[0].message.content;

//             socket.emit("botReply", reply);

//             chatHistory.push({
//               role: "assistant",
//               content: reply
//             });



//             break;
//           }

//           case "project_start": {

//             if (completed) {

//               projectState = {
//                 description: null,
//                 platforms: null,
//                 suggestedFeatures: [],
//                 status: "collecting"
//               };

//               conversationContext.waitingFor = null;
//               completed = false;
//             }

//             if (!projectState.description) {

//               const reply = "Could you describe briefly what your project should do?";

//               socket.emit("botReply", reply);

//               conversationContext.waitingFor = "project_description";

//               chatHistory.push({
//                 role: "assistant",
//                 content: reply
//               });

//               return;
//             }

//             if (!projectState.platforms) {

//               const reply = "Which platform do you prefer — Website, Android, iOS, or Cross-platform?";

//               socket.emit("botReply", reply);

//               chatHistory.push({
//                 role: "assistant",
//                 content: reply
//               });

//               return;
//             }

//             break;
//           }

//           case "idea":
//           case "platform": {

//             if (intent.type === "platform" && intent.data?.platform) {

//               projectState.platforms = [intent.data.platform];

//               if (!projectState.description) {

//                 const reply = "Could you describe briefly what your project should do?";

//                 socket.emit("botReply", reply);

//                 conversationContext.waitingFor = "project_description";

//                 return;
//               }

//             } else {

//               socket.emit("loader_message", "Analyzing project idea...");

//               const completion = await openai.chat.completions.create({

//                 model: "gpt-4o-mini",

//                 messages: [
//                   {
//                     role: "system",
//                     content: "Extract project description and platform from user conversation and return JSON."
//                   },
//                   {
//                     role: "user",
//                     content: msg
//                   }
//                 ],

//                 temperature: 0
//               });

//               const text = completion.choices[0].message.content;

//               console.log("text", text);

//               let parsed = {};

//               try {
//                 parsed = JSON.parse(text);
//               } catch (e) {
//                 console.log("JSON parse failed");
//               }

//               // update project state
//               if (parsed.project_description) {
//                 projectState.description = parsed.project_description;
//               }

//               if (parsed.platform) {
//                 projectState.platforms = [parsed.platform];
//               }

//               // ⭐ IMPORTANT: ask missing info

//               if (!projectState.description) {

//                 const reply = "Could you describe briefly what your project should do?";

//                 socket.emit("botReply", reply);

//                 conversationContext.waitingFor = "project_description";

//                 return;
//               }

//               if (!projectState.platforms) {

//                 const reply = "Which platform do you prefer — Website, Android, iOS, or Cross-platform?";

//                 socket.emit("botReply", reply);

//                 conversationContext.waitingFor = "platform";

//                 return;
//               }

//             }

//             if (projectState.description && projectState.platforms) {
//               projectState.status = "ready";
//             }

//             if (projectState.status === "ready" && !completed) {

//               completed = true;

//               const searchQuery =
//                 `Project Description: ${projectState.description}. Platform: ${projectState.platforms.join(", ")}`;

//               socket.emit("loader_message", "Finding similar projects...");

//               const similarData = await findSimilarProjects(searchQuery);

//               if (similarData.success && similarData.projects.length) {

//                 const projectList =
//                   similarData.projects
//                     .map((p, i) => `🌟 ${i + 1}. ${p.projectName}`)
//                     .join("\n");

//                 const features = await getMatchedFeatures(projectState);

//                 const featureList =
//                   (features.matched_features || [])
//                     .map((f, i) => `🌟 ${i + 1}. ${f}`)
//                     .join("\n");

//                 const reply = `🎯 Similar projects:

// ${projectList}

// 💡 Suggested MVP features:

// ${featureList}

// Would you like to auto-build using our AI templates? (Yes / No)`;

//                 socket.emit("botReply", reply);

//                 socket.emit("suggestedProjects", similarData.projects);

//                 projectState.awaitingConfirmation = true;
//                 projectState.selectedProjectId = similarData.projects[0].id;

//               }

//             }

//             break;
//           }

//           default: {

//             const completion = await openai.chat.completions.create({
//               model: "gpt-4o-mini",
//               messages: chatHistory
//             });

//             const reply = completion.choices[0].message.content;

//             socket.emit("botReply", reply);

//             chatHistory.push({
//               role: "assistant",
//               content: reply
//             });

//           }

//         }

//       } catch (err) {

//         console.error("❌ Chatbot error:", err);

//         socket.emit(
//           "botReply",
//           "⚠️ Something went wrong. Please try again."
//         );

//       }

//     });

//     socket.on("disconnect", () => {

//       console.log("🔴 User disconnected:", socket.id);

//       stopJobForSocket(socket.id);

//     });

//   });

// }



export default function initProjectBotSocket(io) {

  io.on("connection", (socket) => {

    console.log("🟢 User connected:", socket.id);

    let chatHistory = [
      {
        role: "system",
        content: `
You are a polite and friendly project assistant.

Your task is to COLLECT only:
1. Project Idea / Description
2. Platform (Website, Android app, iOS app, Cross-platform)

Rules:
- Ask only one question at a time
- Ask for project idea first
- Once idea is given ask platform
- Keep replies short
`
      }
    ];

    let projectState = {
      status: "collecting",
      description: null,
      platforms: null,
      suggestedFeatures: [],
      awaitingConfirmation: false,
      selectedProjectId: null
    };

    let conversationContext = { waitingFor: null };
    let completed = false;

    socket.on("chatMessage", async (msg) => {

      try {

        if (chatHistory.length > 12) {
          chatHistory = [chatHistory[0], ...chatHistory.slice(-10)];
        }

        chatHistory.push({
          role: "user",
          content: msg
        });

        console.log("projectState", projectState);

        if (projectState.awaitingConfirmation) {
          console.log("msg raw:", JSON.stringify(msg));
          console.log("confirming", msg);
          const confirm = msg.toLowerCase().trim();

          if (["yes", "yeah", "sure", "ok", "go ahead", "y"].includes(confirm)) {

            socket.emit("botReply", "🚀 Great! I'm starting your AI-customized project now.");

            socket.emit("navigateToBuilder", {
              projectId: projectState.selectedProjectId
            });

            projectState.awaitingConfirmation = false;
            return;
          }

          if (["no", "nah", "not now", "n"].includes(confirm)) {

            socket.emit("botReply", "👍 No problem! You can continue customizing your project manually.");

            projectState.awaitingConfirmation = false;
            return;
          }
        }

        // 🔥 SINGLE AI CALL FOR INTENT + EXTRACTION
        socket.emit("loader_message", "Thinking...");

        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `
You classify user intent for a project-building chatbot.

Possible intents:

greetings
project_start
platform
idea
question
general

Also extract project information if available.

Return JSON ONLY:

{
 "intent": "",
 "project_description": null,
 "platform": null
}

Platform must be one of:
"Website"
"Android"
"iOS"
"Cross-platform"

Rules:

1. If the user only says things like:
   - "build an app"
   - "create a website"
   - "build app"
   - "start project"
   Then intent = "project_start"
   AND project_description = null.

2. Only treat a message as "idea" if the user actually describes
   WHAT the app does.
- If the previous assistant question asked about platform and the user replies with short answers like:
  "all", "both", "everything", "mobile and web", "all platforms"
  then platform = "Cross-platform"
- If user mentions website → "Website"
- If user mentions android → "Android"
- If user mentions ios → "iOS"
- If user says both mobile and web → "Cross-platform"
platform → user mentions website, android, ios, mobile
idea → user describing app or website they want to build
question → asking about price, cost, timeline, process
greetings → hello, hi etc
project_start → user wants to start building
general → anything else
`
            },
            {
              role: "system",
              content: `Current project state:
          description: ${projectState.description || "none"}
          platform: ${projectState.platforms || "none"}`
            },
            ...chatHistory
          ]
        });

        const aiResult = JSON.parse(completion.choices[0].message.content);

        const intent = { type: aiResult.intent };

        if (aiResult.project_description) {
          projectState.description = aiResult.project_description;
        }

        if (aiResult.platform) {
          projectState.platforms = [aiResult.platform];
        }

        console.log("intent", intent , msg);
        console.log("aiResult", aiResult);

        switch (intent.type) {

          case "greetings": {

            const reply = "Hi there! 👋 How can I assist you with your project?";

            socket.emit("botReply", reply);

            chatHistory.push({
              role: "assistant",
              content: reply
            });

            break;
          }

          case "question":
          case "general": {

            socket.emit("loader_message", "Thinking...");

            const completion = await openai.chat.completions.create({
              model: "gpt-4o-mini",
              temperature: 0.3,
              messages: [
                {
                  role: "system",
                  content: `
You are an AI assistant helping users understand what kind of software projects can be built.

Guidelines:
- Answer the user's question clearly.
- Provide short helpful explanations.
- If user asks about examples, give examples like apps, websites, marketplaces, SaaS platforms etc.
- Do NOT ask again for project idea unless user clearly wants to start building a project.
- Keep answers short and friendly (2-4 sentences).
`
                },
                ...chatHistory
              ]
            });

            const reply = completion.choices[0].message.content;

            socket.emit("botReply", reply);

            chatHistory.push({
              role: "assistant",
              content: reply
            });

            break;
          }

          case "project_start": {

            if (completed) {

              projectState = {
                status: "collecting",
                description: null,
                platforms: null,
                suggestedFeatures: [],
                awaitingConfirmation: false,
                selectedProjectId: null
              };

              conversationContext.waitingFor = null;
              completed = false;
            }

            if (!projectState.description) {

              const reply = "Could you describe briefly what your project should do?";

              socket.emit("botReply", reply);

              conversationContext.waitingFor = "project_description";

              chatHistory.push({
                role: "assistant",
                content: reply
              });

              return;
            }

            if (!projectState.platforms) {

              const reply = "Which platform do you prefer — Website, Android, iOS, or Cross-platform?";

              socket.emit("botReply", reply);

              chatHistory.push({
                role: "assistant",
                content: reply
              });

              return;
            }

            // ⭐ BOTH VALUES EXIST → CONTINUE FLOW
            projectState.status = "ready";

            // trigger same logic as idea/platform case
            intent.type = "idea";
            completed = true;
            if (projectState.description && projectState.platforms) {
              await handleReadyProject(socket, projectState);
              return;
            }

            break;
          }


          case "idea":
          case "platform": {
            console.log("here coming in idea");
            if (!projectState.description) {

              const reply = "Could you describe briefly what your project should do?";

              socket.emit("botReply", reply);

              conversationContext.waitingFor = "project_description";

              return;
            }

            if (!projectState.platforms) {

              const reply = "Which platform do you prefer — Website, Android, iOS, or Cross-platform?";

              socket.emit("botReply", reply);

              conversationContext.waitingFor = "platform";

              return;
            }

            if (projectState.description && projectState.platforms) {
              projectState.status = "ready";
            }

            if (projectState.status === "ready" && !completed) {

              completed = true;
              await handleReadyProject(socket, projectState);
              return;

            }

            break;
          }

          default: {

            const completion = await openai.chat.completions.create({
              model: "gpt-4o-mini",
              messages: chatHistory
            });

            const reply = completion.choices[0].message.content;

            socket.emit("botReply", reply);

            chatHistory.push({
              role: "assistant",
              content: reply
            });

          }

        }

      } catch (err) {

        console.error("❌ Chatbot error:", err);

        socket.emit(
          "botReply",
          "⚠️ Something went wrong. Please try again."
        );

      }

    });

    socket.on("disconnect", () => {

      console.log("🔴 User disconnected:", socket.id);

      stopJobForSocket(socket.id);

    });

  });

}


async function handleReadyProject(socket, projectState) {

  const searchQuery = `
  Software project idea: ${projectState.description}
  Platform: ${projectState.platforms.join(", ")}
  `;

  socket.emit("loader_message", "Finding similar projects...");

  const similarData = await findSimilarProjects(searchQuery);

  if (similarData.success && similarData.projects.length) {

    const projectList =
      similarData.projects
        .map((p, i) => `🌟 ${i + 1}. ${p.projectName}`)
        .join("\n");

    const features = await getMatchedFeatures(projectState);

    const featureList =
      (features.matched_features || [])
        .map((f, i) => `🌟 ${i + 1}. ${f}`)
        .join("\n");

    const reply = `🎯 Similar projects:

${projectList}

💡 Suggested MVP features:

${featureList}

Would you like to auto-build using our AI templates? (Yes / No)`;

    socket.emit("botReply", reply);
    socket.emit("suggestedProjects", similarData.projects);

    projectState.awaitingConfirmation = true;
    projectState.selectedProjectId = similarData.projects[0].id;
  } else {

    // Send API fallback message to user
    const reply =
      similarData.message ||
      "❌ Sorry, we couldn't find matching projects. You can start with a custom build.";

    socket.emit("botReply", reply);

    // Optional: send empty suggestions
    socket.emit("suggestedProjects", []);
  }
}

