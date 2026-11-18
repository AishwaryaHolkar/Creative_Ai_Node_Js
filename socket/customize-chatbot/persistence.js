import {
  createCustomizationConversation,
  findCustomizationConversationByPublicId,
  saveCustomizationMessage,
  listCustomizationMessages,
  saveCustomizationState,
  findCustomizationStateByConversationId
} from "../../models/customizationConversation.model.js";

import {
  createDefaultContext,
  createDefaultState,
  getContextByConversationId,
  getSocketConversationId,
  setContextByConversationId,
  setSocketConversationId
} from "./state.js";


function parseJson(value, fallback = null) {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  if (typeof value !== "string") {
    return fallback;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}


function normalizeMessage(row = {}) {
  return {
    id:
      row.id || null,

    role:
      String(row.role || "")
        .trim()
        .toLowerCase(),

    content:
      String(row.content || "").trim(),

    requestId:
      row.request_id ||
      row.requestId ||
      null,

    replyType:
      row.reply_type ||
      row.replyType ||
      null,

    questionId:
      row.question_id ||
      row.questionId ||
      null,

    options:
      parseJson(
        row.options_json ||
        row.optionsJson ||
        row.options,
        []
      ),

    attachments:
      parseJson(
        row.attachments_json ||
        row.attachmentsJson ||
        row.attachments,
        []
      ),

    elementContext:
      parseJson(
        row.element_context_json ||
        row.elementContextJson ||
        row.elementContext,
        null
      ),

    createdAt:
      row.created_at ||
      row.createdAt ||
      null
  };
}


function normalizeState(rawState) {

  const defaults =
    createDefaultState();

  if (!rawState) {
    return defaults;
  }

  const parsed =
    typeof rawState === "string"
      ? parseJson(rawState, {})
      : rawState;

  return {
    ...defaults,
    ...parsed,

    messages:
      Array.isArray(parsed?.messages)
        ? parsed.messages
        : [],

    completedRequests:
      Array.isArray(
        parsed?.completedRequests
      )
        ? parsed.completedRequests
        : [],

    attachments:
      Array.isArray(parsed?.attachments)
        ? parsed.attachments
        : []
  };
}


/**
 * Load an existing conversation.
 */
async function loadConversation(
  conversationId,
  userId
) {

  if (!conversationId || !userId) {
    return null;
  }

  const conversation =
    await findCustomizationConversationByPublicId(
      conversationId,
      userId
    );

  if (!conversation) {
    return null;
  }

  const messageRows =
    await listCustomizationMessages(
      conversation.id
    );

  const messages =
    messageRows.map(
      normalizeMessage
    );

  const stateRow =
    await findCustomizationStateByConversationId(
      conversation.id
    );

  const state =
    normalizeState(stateRow);

  state.sessionId =
    conversation.public_id;

  state.messages =
    messages;

  return {
    conversation,
    messages,
    state
  };
}


/**
 * Send conversation state to Angular.
 */
export function emitCustomizationConversationResume(
  socket,
  context,
  source = "fresh"
) {
// console.log("customizationConversationResumed", context);

  socket.emit(
    "customizationConversationResumed",
    {
      conversationId:
        getSocketConversationId(socket),

      source,

      state:
        context?.state ||
        createDefaultState(),

      messages:
        context?.messages || []
    }
  );
}


/**
 * Resume existing conversation
 * OR create a new one.
 *
 * templatePublicId is required ONLY
 * when creating a new conversation.
 */
export async function resumeCustomizationConversation(
  socket,
  inputConversationId,
  templatePublicId = null
) {

  const userId =
    socket?.data?.userId || null;

  const inquiryId =
    String(
      socket?.data?.inquiryId || ""
    ).trim();

  const conversationId =
    String(
      inputConversationId || ""
    ).trim();

  /*
   * --------------------------------
   * 1. Resume existing conversation
   * --------------------------------
   */
  if (conversationId) {

    const cached =
      getContextByConversationId(
        conversationId
      );

    if (cached) {

      setSocketConversationId(
        socket,
        conversationId
      );

      emitCustomizationConversationResume(
        socket,
        cached,
        "memory"
      );

      return cached;
    }


    const persisted =
      await loadConversation(
        conversationId,
        userId
      );


    if (persisted) {

      const context =
        setContextByConversationId(
          conversationId,
          persisted
        );

      setSocketConversationId(
        socket,
        conversationId
      );

      emitCustomizationConversationResume(
        socket,
        context,
        "database"
      );

      return context;
    }


    /*
     * Old/stale conversation ID.
     *
     * Do NOT create a new DB conversation here.
     * templatePublicId is not available at
     * socket connection time.
     */
    console.log(
      "[Customize Chatbot] Conversation not found:",
      conversationId
    );

    return null;
  }


  /*
   * --------------------------------
   * 2. Create new conversation
   * --------------------------------
   */

  if (!userId) {
    throw new Error(
      "userId is required"
    );
  }

  if (!inquiryId) {
    throw new Error(
      "inquiryId is required"
    );
  }

  const normalizedTemplatePublicId =
    String(
      templatePublicId || ""
    ).trim();

  if (!normalizedTemplatePublicId) {
    throw new Error(
      "templatePublicId is required"
    );
  }


  const conversation =
    await createCustomizationConversation({
      userId,
      inquiryId,
      templatePublicId:
        normalizedTemplatePublicId
    });


  const publicId =
    String(
      conversation.public_id || ""
    ).trim();

  if (!publicId) {
    throw new Error(
      "Customization conversation was created without a public ID."
    );
  }


  setSocketConversationId(
    socket,
    publicId
  );


  const state =
    createDefaultState();

  state.sessionId =
    publicId;


  const context =
    setContextByConversationId(
      publicId,
      {
        conversation,
        messages: [],
        state
      }
    );


  await saveCustomizationState({
    conversationId:
      conversation.id,

    state
  });


  emitCustomizationConversationResume(
    socket,
    context,
    "fresh"
  );


  return context;
}


/**
 * Save a customization message.
 */
export async function persistCustomizationMessage(
  socket,
  message
) {

  const conversationId =
    getSocketConversationId(socket);

  if (!conversationId) {
    console.warn(
      "[Customize Chatbot] No conversation ID."
    );

    return null;
  }

  const context =
    getContextByConversationId(
      conversationId
    );

  if (!context?.conversation?.id) {
    console.warn(
      "[Customize Chatbot] Conversation context not found:",
      conversationId
    );

    return null;
  }

  const normalized =
    normalizeMessage(message);


  if (
    !normalized.role ||
    !normalized.content
  ) {
    return null;
  }


  const saved =
    await saveCustomizationMessage({
      conversationId:
        context.conversation.id,

      requestId:
        normalized.requestId,

      role:
        normalized.role,

      content:
        normalized.content,

      replyType:
        normalized.replyType,

      questionId:
        normalized.questionId,

      options:
        normalized.options,

      attachments:
        normalized.attachments,

      elementContext:
        normalized.elementContext
    });


  context.messages.push(
    saved
  );

  context.state.messages =
    context.messages;

  setContextByConversationId(
    conversationId,
    context
  );

  return saved;
}


/**
 * Save customization state.
 */
export async function persistCustomizationState(
  socket,
  state
) {

  const conversationId =
    getSocketConversationId(socket);

  if (!conversationId) {
    return null;
  }

  const context =
    getContextByConversationId(
      conversationId
    );

  if (!context?.conversation?.id) {
    return null;
  }

  const normalizedState =
    normalizeState({
      ...context.state,
      ...(state || {})
    });

  normalizedState.sessionId =
    conversationId;

  normalizedState.messages =
    context.messages;


  await saveCustomizationState({
    conversationId:
      context.conversation.id,

    state:
      normalizedState
  });


  const updated =
    setContextByConversationId(
      conversationId,
      {
        conversation:
          context.conversation,

        messages:
          context.messages,

        state:
          normalizedState
      }
    );

  return updated.state;
}


/**
 * Save user message + state.
 */
export async function saveUserCustomizationMessage(
  socket,
  message,
  state
) {

  const savedMessage =
    await persistCustomizationMessage(
      socket,
      {
        ...message,
        role: "user"
      }
    );

  const savedState =
    await persistCustomizationState(
      socket,
      state
    );

  return {
    message: savedMessage,
    state: savedState
  };
}


/**
 * Save assistant response + state.
 */
export async function saveAssistantCustomizationResponse(
  socket,
  response,
  state
) {

  const savedMessage =
    await persistCustomizationMessage(
      socket,
      {
        id:
          response?.id || null,

        role:
          "assistant",

        content:
          response?.message ||
          response?.content ||
          "",

        requestId:
          response?.requestId ||
          null,

        replyType:
          response?.replyType ||
          "message",

        questionId:
          response?.questionId ||
          null,

        options:
          response?.options ||
          [],

        attachments:
          response?.attachments ||
          [],

        elementContext:
          response?.elementContext ||
          null
      }
    );


  const savedState =
    await persistCustomizationState(
      socket,
      state
    );

  return {
    message: savedMessage,
    state: savedState
  };
}