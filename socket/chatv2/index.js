import { registerChatHandlers } from "./handler.js";
import { resumeConversation } from "./persistence.js";

function getHandshakeConversationId(socket) {
    return String(
        socket?.handshake?.auth?.conversationId ||
        socket?.handshake?.query?.conversationId ||
        ""
    ).trim();
}

export default async function initChatV2(socket) {

  try {

    registerChatHandlers(socket);

    const resumeConversationId =
      getHandshakeConversationId(socket);

    console.log(`[Chat V2] resume MainChat ConversationId of socket id ${socket.id}==>>",${resumeConversationId}`);

    if (resumeConversationId) {

      await resumeConversation(
        socket,
        resumeConversationId
      );
    }

  } catch (error) {

    console.error(
      "[Chat V2] Initialization failed:",
      error
    );

    socket.emit(
      "conversationError",
      {
        message:
          "Failed to initialize conversation."
      }
    );
  }
}