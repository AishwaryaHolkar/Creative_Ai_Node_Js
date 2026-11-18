// socket/chat-v2/state.js

import crypto from "crypto";

const conversationContexts = new Map();



const normalizeConversationId = (value) => {
  const id = String(value || "").trim();
  return id || null;
};

export function createDefaultState() {
  const now = new Date().toISOString();

  return {
    understanding: {
      projectType: "",
      category: "",
      domain: ""
    },

    projectBrief: "",

    conversationSummary: "",

    assets: [],

    assetUploadRequired: false,
    
    requirements: null,

    build: {
      prepared: false,
      summary: "",
      features: [],
      finalPrompt: ""
    },
    ready: false,

    metadata: {
      messageCount: 0,
      createdAt: now,
      updatedAt: now
    }
  };
}

export function createDefaultContext() {
  return {
    messages: [],
    state: createDefaultState()
  };
}

export function mergeState(
  previousState = {},
  updatedState = {}
) {
  const previousMetadata =
    previousState.metadata || {};

  const updatedMetadata =
    updatedState.metadata || {};

  return {
    ...previousState,
    ...updatedState,

    understanding: {
      ...(previousState.understanding || {}),
      ...(updatedState.understanding || {})
    },

    build: {
      ...(previousState.build || {}),
      ...(updatedState.build || {})
    },

    requirements:
      updatedState.requirements ??
      previousState.requirements,

    assets:
      updatedState.assets ??
      previousState.assets ??
      [],

    assetUploadRequired:
      updatedState.assetUploadRequired ??
      previousState.assetUploadRequired ??
      false,

    metadata: {
      ...previousMetadata,
      ...updatedMetadata,

      messageCount:
        typeof updatedMetadata.messageCount === "number"
          ? updatedMetadata.messageCount
          : (previousMetadata.messageCount || 0) + 1,

      updatedAt: new Date().toISOString()
    }
  };
}


export function setSocketConversationId(
  socket,
  conversationId
) {
  socket.data = socket.data || {};

  socket.data.conversationId =
    normalizeConversationId(conversationId) ||
    socket.id;

  return socket.data.conversationId;
}

export function getSocketConversationId(
  socket
) {
  return (
    normalizeConversationId(
      socket?.data?.conversationId
    ) ||

    normalizeConversationId(
      socket?.handshake?.auth?.conversationId
    ) ||

    normalizeConversationId(
      socket?.handshake?.query?.conversationId
    ) ||

    socket.id
  );
}

export function getContextByConversationId(
  conversationId
) {
  const id = normalizeConversationId(
    conversationId
  );

  if (!id) {
    return null;
  }

  return conversationContexts.get(id) || null;
}

export function setContextByConversationId(
  conversationId,
  context = {}
) {

  const id =
    normalizeConversationId(
      conversationId
    );

  if (!id) {
    return null;
  }

  const nextContext = {
    ...createDefaultContext(),
    ...context,

    messages:
      Array.isArray(context.messages)
        ? context.messages
        : [],

    state: {
      ...createDefaultState(),
      ...(context.state || {})
    }
  };

  conversationContexts.set(
    id,
    nextContext
  );

  return nextContext;
}

export function clearContext(
  conversationId
) {
  conversationContexts.delete(
    conversationId
  );
}