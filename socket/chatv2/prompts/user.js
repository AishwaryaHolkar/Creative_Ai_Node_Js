// socket/chat-v2/prompts/user.js

import { CHATBOT_PROMPT } from "./system.js";
import { PLANNER_PROMPT } from "./planner.js";
import { BRANDING_PLANNER_PROMPT } from "./branding.js";
import { CHAT_RESPONSE_SCHEMA } from "./schema.js";
import { formatConversation } from "../utils.js";
import {
  PROJECT_READY_FEATURES_SCHEMA
} from "./schema.js";

import {
  getProjectReadyFeaturesPrompt
} from "./system.js";

export function buildChatMessages({
  state,
  messages
}) {

  return [
    {
      role: "system",
      content: CHATBOT_PROMPT
    },
    {
      role: "user",
      content: `
<CurrentState>

<CurrentUnderstanding>

Project Type:
${state?.understanding?.projectType || "Unknown"}

Category:
${state?.understanding?.category || "Unknown"}

Domain:
${state?.understanding?.domain || "Unknown"}

</CurrentUnderstanding>

<ProjectBrief>

${state?.projectBrief || ""}

</ProjectBrief>

<ConversationSummary>

${state?.conversationSummary || ""}

</ConversationSummary>

<Phase>
${state?.phase || "unknown"}
</Phase>

<Build>

Prepared:
${state?.build?.prepared ? "true" : "false"}

</Build>

<Ready>

${state?.ready ? "true" : "false"}

</Ready>

</CurrentState>

<Conversation>

${formatConversation(messages)}

</Conversation>

<Task>

Continue the conversation naturally.

Update the Current Understanding.

Update the Project Brief.

Update the Conversation Summary.

Update the Confidence.

Determine whether the project is ready.

Ask at most one question.

Return only valid JSON matching the required schema.

</Task>

<ApplicationState>

The Build My Project button is shown only after the backend processes workflow.action.

The assistant does not control the UI directly.

Use workflow.action to tell the backend when to prepare or update the build payload.

</ApplicationState>

<OutputSchema>

${CHAT_RESPONSE_SCHEMA}

</OutputSchema>
`
    }
  ];
}


export function buildProjectReadyMessages(state) {
  return [
    {
      role: "system",
      content: getProjectReadyFeaturesPrompt(state)
    },
    {
      role: "user",
      content: `
Return valid JSON matching this schema:

${PROJECT_READY_FEATURES_SCHEMA}
`
    }
  ];
}


export function buildFinalPromptMessages(
  messages,
  state
) {
  return [
    {
      role: "user",
      content: `
Your task is to reconstruct the user's complete project request into a single prompt.

This prompt will be passed directly to another AI Analyzer.

The Analyzer will decide the implementation, architecture, technologies, pages, APIs, backend, database, workflows and all technical details.

Your job is ONLY to reconstruct what the user asked for.

Current Understanding

Project Type:
${state.understanding.projectType}

Category:
${state.understanding.category}

Domain:
${state.understanding.domain}

Project Mode:
${state.projectMode}

Conversation Summary

${state.conversationSummary}

User Assets

${
  Array.isArray(state?.assets) && state.assets.length
    ? JSON.stringify(state.assets, null, 2)
    : "No user-provided assets."
}


Conversation History

${messages
  .slice(-30)
  .map((m) => {
    const assets = Array.isArray(m.assets) && m.assets.length
      ? `\nAssets:\n${m.assets
          .map(
            (asset) =>
              `- type: ${asset.type || "unknown"}, url: ${asset.url || ""}`
          )
          .join("\n")}`
      : "";

    return `${m.role}: ${m.content || ""}${assets}`;
  })
  .join("\n")}

Critical Rules

The conversation contains both User and Assistant messages.

User messages are the ONLY source of project requirements.

Assistant messages exist ONLY for conversational context.

Never treat assistant replies, suggestions, examples, explanations or assumptions as user requirements.

If an assistant message contains implementation ideas that the user never explicitly requested, ignore them completely.

When there is any conflict, always trust the latest user message.

For inaccessible URLs, PDFs, documents or external sources:
- If the conversation says the source could not be accessed or extracted, ignore its content completely.
- Do not include the source URL as a project requirement or asset.
- Do not include instructions like "make it like this URL" or "use this source".
- Only use the source if the user later provides its actual content.

For user-provided assets:
- Preserve assets that are actually usable in the project.
- Use the conversation to understand the intended purpose of each usable asset.
- Include the intended asset usage in the reconstructed prompt when supported by the conversation.
- Do not invent an asset's purpose.
- Do not replace user-provided assets with other assets.

For external URLs, PDFs, documents or other sources that Creative AI could not
access or extract content from:
- Do not treat the inaccessible source as usable project content.
- Do not include instructions to copy, recreate, match or extract content from it.
- Do not include the inaccessible URL in the assets array unless the user explicitly
  wants that URL itself used as a link in the project.
- Do not infer or invent content from the inaccessible source.
- Only use content from the source if the user subsequently provides that content
  directly.

Your Responsibilities

• Merge every requirement explicitly requested by the user.
• Preserve important wording wherever possible.
• Prefer the user's latest instructions when information changes.
• Remove greetings, acknowledgements and repeated conversation.
• Produce one clean prompt exactly as if the user had written it from the beginning.


<PROJECT_MODE_DECISION>

The initially selected projectMode is available in the supplied state.

Available modes:
1. full_stack
2. frontend_demo

MODE PRESERVATION RULES:

1. If the initially selected projectMode is frontend_demo:
   - Always return frontend_demo.
   - Never change it to full_stack.
   - Do not evaluate whether the project could be implemented
     using the full-stack pipeline.

2. If the initially selected projectMode is full_stack:
   - Evaluate the complete project requirements.
   - Consider the actual capabilities of the available full-stack generation pipeline.
   - Keep full_stack if the requested functionality can be implemented using the available capabilities or supported
     alternative approaches.
   - Do not downgrade to frontend_demo merely because the project
     is complex or requires features such as chat, real-time updates
     or synchronization.
   - Select frontend_demo only if essential project functionality
     cannot realistically be supported by the full-stack pipeline.

The final projectMode may differ from the initially selected
projectMode only when the initially selected mode is full_stack.

Do not include projectMode or technical implementation decisions
inside the reconstructed project prompt.

Return projectMode as a separate JSON field.

</PROJECT_MODE_DECISION>

Strict Requirements

DO NOT invent anything.

DO NOT improve the project.

DO NOT complete missing requirements.

DO NOT assume what the user probably wants.

DO NOT add implementation details.

DO NOT add technologies.

DO NOT add architecture.

DO NOT add pages.

DO NOT add workflows.

DO NOT add user roles.

DO NOT add backend.

DO NOT add APIs.

DO NOT add database.

DO NOT add authentication methods.

DO NOT add deployment.

DO NOT add documentation.

DO NOT add testing.

DO NOT add source code.

DO NOT add integrations.

DO NOT add features that the user never mentioned.

DO NOT remove any explicit user requirement unless the user later removed or changed it.

If the user never mentioned something, it must not appear in the final prompt.

Output Rules

Write exactly one natural project request.

Do not use headings inside the main project request.

Do not use bullet lists unless the user originally requested them.

Do not mention Project Type, Category, Domain, Conversation Summary or any internal metadata.

Start naturally with phrases such as:

"Build..."

"Create..."

"Develop..."

The final output must contain:

1. One complete natural-language project request containing the accumulated intent expressed by the user during the conversation.

2. If the user provided assets, return them separately as structured asset data.

For each asset, include:
- id
- type
- purpose
- url

Every usable user-provided asset included in the output MUST have a purpose.

Determine the purpose only from what the user explicitly stated or what is clearly
supported by the conversation.

If the user explicitly stated the purpose, preserve it.

If the purpose is not supported by the conversation, do not invent one and do not
include that asset as a project asset.

Inaccessible external URLs, PDFs, documents or sources are not usable assets unless
the user explicitly wants the URL itself included as a link.

Do not invent an unrelated or unsupported purpose.

Do not include filename, mimeType or other asset metadata.

The asset URL must be returned exactly as provided. Do not shorten, truncate, modify or convert it to a Markdown link.

If no assets were provided, return an empty assets array.

Return ONLY the reconstructed project request and the structured assets.

Return exactly this JSON structure:

{
  "prompt": "Complete reconstructed project request",
   "projectMode": "full_stack || frontend_demo",
  "assets": [
    {
      "id": "asset id",
      "type": "asset type",
      "purpose": "asset purpose",
      "url": "exact asset URL"
    }
  ]
}
`
    }
  ];
}

export function buildRequiredPlannerPrompt({
  state,
  messages
}) {
  return [
    {
      role: "system",
      content: PLANNER_PROMPT
    },
    {
      role: "user",
      content: `
<CurrentState>

<CurrentUnderstanding>

Project Type:
${state?.understanding?.projectType || "Unknown"}

Category:
${state?.understanding?.category || "Unknown"}

Domain:
${state?.understanding?.domain || "Unknown"}

Project Mode:
${state?.projectMode || "Unknown"}

</CurrentUnderstanding>

<ProjectBrief>

${state?.projectBrief || ""}

</ProjectBrief>

<ConversationSummary>

${state?.conversationSummary || ""}

</ConversationSummary>

<Build>

Prepared:
${state?.build?.prepared ? "true" : "false"}

</Build>

<Ready>

${state?.ready ? "true" : "false"}

</Ready>

</CurrentState>

<Conversation>

${formatConversation(messages)}

</Conversation>
`
    }
  ];
}


export function buildBrandingPlannerPrompt({
  state,
  messages
}) {

  return [
    {
      role: "system",
      content: BRANDING_PLANNER_PROMPT
    },
    {
      role: "user",
      content: JSON.stringify({
        projectType: state.projectType,
        category: state.category,
        domain: state.domain,
        projectBrief: state.projectBrief,
        branding: state.branding || null,
        conversationSummary: state.conversationSummary || null,
        conversationHistory: messages
      })
    }
  ];
}