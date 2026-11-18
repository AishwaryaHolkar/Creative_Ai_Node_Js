const conversationContexts = new Map();
const socketConversationIds = new Map();


export function createDefaultState() {
  return {
    sessionId: null,

    messages: [],

    activeRequest: null,

    completedRequests: [],

    pendingQuestion: null,

    attachments: [],

    projectContext: null,

    readyForCustomize: false
  };
}


export function createDefaultContext() {
  return {
    conversation: null,

    messages: [],

    state: createDefaultState()
  };
}


export function getSocketConversationId(socket) {
  return (
    socketConversationIds.get(
      socket.id
    ) || null
  );
}


export function setSocketConversationId(
  socket,
  conversationId
) {
  const id =
    String(
      conversationId || ""
    ).trim();

  if (!id) {
    return null;
  }

  socketConversationIds.set(
    socket.id,
    id
  );

  return id;
}


export function getContextByConversationId(
  conversationId
) {
  return (
    conversationContexts.get(
      String(
        conversationId || ""
      ).trim()
    ) || null
  );
}


export function setContextByConversationId(
  conversationId,
  context
) {
  const id =
    String(
      conversationId || ""
    ).trim();

  if (!id) {
    return null;
  }

  const defaultState =
    createDefaultState();

  const normalizedContext = {

    conversation:
      context?.conversation ||
      null,

    messages:
      Array.isArray(
        context?.messages
      )
        ? context.messages
        : [],

    state: {
      ...defaultState,
      ...(context?.state || {})
    }
  };

  /*
   * Keep state.messages synchronized
   * with the conversation messages.
   */
  normalizedContext.state.messages =
    normalizedContext.messages;

  /*
   * Keep sessionId synchronized
   * with the public conversation ID.
   */
  if (
    !normalizedContext.state.sessionId
  ) {
    normalizedContext.state.sessionId =
      id;
  }

  conversationContexts.set(
    id,
    normalizedContext
  );

  return normalizedContext;
}


export function updateContextByConversationId(
  conversationId,
  updates = {}
) {
  const current =
    getContextByConversationId(
      conversationId
    ) ||
    createDefaultContext();

  return setContextByConversationId(
    conversationId,
    {
      conversation: {
        ...(
          current.conversation ||
          {}
        ),

        ...(
          updates.conversation ||
          {}
        )
      },

      messages:
        updates.messages !== undefined
          ? updates.messages
          : current.messages,

      state: {
        ...current.state,
        ...(updates.state || {})
      }
    }
  );
}


export function clearConversationContext(
  conversationId
) {
  conversationContexts.delete(
    String(
      conversationId || ""
    ).trim()
  );
}


export function clearSocketConversation(
  socket
) {
  socketConversationIds.delete(
    socket.id
  );
}