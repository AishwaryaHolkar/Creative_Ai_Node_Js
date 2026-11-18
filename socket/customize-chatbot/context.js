// socket/customize-chatbot/context.js

import {
  getContextByConversationId
} from "./state.js";

import {
  fetchProjectContext
} from "../../models/customizationConversation.model.js";

function normalizeMessages(
  messages = []
) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .map((message) => ({
      role:
        String(
          message?.role || ""
        )
          .trim()
          .toLowerCase(),

      content:
        String(
          message?.content || ""
        ).trim()
    }))
    .filter(
      (message) =>
        message.role &&
        message.content
    );
}


function normalizeAttachments(
  attachments = []
) {
  if (!Array.isArray(attachments)) {
    return [];
  }

  return attachments
    .filter(
      (attachment) =>
        attachment &&
        attachment.url
    )
    .map((attachment) => ({
      id:
        attachment.id ||
        null,

      type:
        attachment.type ||
        "other",

      url:
        attachment.url
    }));
}


function buildConversationHistory(
  messages,
  requestId
) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return normalizeMessages(
    messages.filter(
      (message) =>
        message?.requestId === requestId
    )
  );
}




function buildPendingQuestion(
  state
) {
  return (
    state?.pendingQuestion ||
    null
  );
}


function buildCompletedRequests(
  state
) {
  return Array.isArray(
    state?.completedRequests
  )
    ? state.completedRequests
    : [];
}


/**
 * Build complete context required
 * by the customization chatbot.
 */
export async function buildCustomizationContext({
  context,
  input,
  activeRequest
}) {

  const state =
    context?.state || {};


  return {

    /*
     * Complete conversation history.
     */
    conversationHistory:
      buildConversationHistory(
        context?.messages,
        activeRequest?.requestId
      ),


    /*
     * Current request being processed.
     */
    currentRequest: {
      requestId: activeRequest?.requestId || null,

      type:
        activeRequest?.type ||
        null,

      message:
        activeRequest?.message ||
        null,

      elements:
        Array.isArray(activeRequest?.elements)
          ? activeRequest.elements
          : [],

      answers:
        Array.isArray(activeRequest?.answers)
          ? activeRequest.answers.map((answer) => ({
            questionId:
              answer?.questionId ||
              null,

            optionId:
              answer?.optionId ||
              null,

            optionLabel:
              answer?.optionLabel ||
              null
          }))
          : [],

      attachments:
        normalizeAttachments(
          activeRequest?.attachments
        )
    },


    /*
     * Question that the chatbot
     * is currently waiting for.
     */
    pendingQuestion:
      buildPendingQuestion(
        state
      ),

    /*
     * Analyzer/project context.
     *
     * This already exists in the
     * customization state/database.
     */
    projectContext:
      await fetchProjectContext(
        input?.templatePublicId
      )
  };
}


/**
 * Load context directly using
 * conversationId.
 *
 * Useful when another part of
 * the flow only has conversationId.
 */
export async function getCustomizationContext(
  conversationId
) {

  const context =
    getContextByConversationId(
      conversationId
    );

  if (!context) {
    return null;
  }

  return buildCustomizationContext({
    context,

    input: null,

    activeRequest:
      context.state?.activeRequest ||
      null
  });
}