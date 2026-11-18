export function buildDecisionPrompt({
  context,
  request
}) {

  return `

PROJECT CONTEXT

${JSON.stringify(
  context.projectContext,
  null,
  2
)}

CONVERSATION CONTEXT

${JSON.stringify(
  {
    conversationHistory:
      context.conversationHistory,

    pendingQuestion:
  context.pendingQuestion,

    completedRequests:
      context.completedRequests
  },
  null,
  2
)}

CURRENT REQUEST

${JSON.stringify(
  request,
  null,
  2
)}

Apply the system instructions to this request and return the JSON decision now.

`;
}