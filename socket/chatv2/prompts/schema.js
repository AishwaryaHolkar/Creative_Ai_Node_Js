// socket/chat-v2/prompts/schema.js

export const CHAT_RESPONSE_SCHEMA = `
Return ONLY valid JSON (no markdown, no backticks) in exactly this shape:

{
  "reply": "message shown to the user",

  "workflow": {
    "action": "none" | "update_build",
    "requiresUserInput": false
  },

  "state": {
    "understanding": {
      "projectType": "",
      "category": "",
      "domain": ""
    },
    "projectBrief": "",
    "conversationSummary": "",
    "ready": false,
    "assetUploadRequired": false,
    "skipQuestions": false
  }
}

Rules:
- "update_build" only if the user asks to change an already-built project. Otherwise "none".
- Never return phase, assets, requirements, or build.
`;


export const PROJECT_READY_FEATURES_SCHEMA = `
{
  "summary": "string",
  "features": [
    "string"
  ]
}
`;