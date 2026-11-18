import { registerCustomizeHandlers } from "./handler.js";

import {
  resumeCustomizationConversation
} from "./persistence.js";

import {
  setSocketConversationId
} from "./state.js";


function getHandshakeCustomizationConversationId(socket) {
  return String(
    socket?.handshake?.auth?.customizationConversationId ||
    socket?.handshake?.query?.customizationConversationId ||
    ""
  ).trim();
}


function getHandshakeInquiryId(socket) {
  return String(
    socket?.handshake?.auth?.inquiryId ||
    socket?.handshake?.query?.inquiryId ||
    ""
  ).trim();
}


export default async function initCustomizeChatbot(socket) {

  console.log("[Customize Chatbot] Initializing socket id===>>:",socket.id);

  try {

    const customizationConversationId =
      getHandshakeCustomizationConversationId(
        socket
      );

    const inquiryId =
      getHandshakeInquiryId(
        socket
      );


    socket.data.customizationConversationId =
      customizationConversationId;

    socket.data.inquiryId =
      inquiryId;


    registerCustomizeHandlers(
      socket
    );


    /*
     * Resume existing customization conversation.
     *
     * IMPORTANT:
     * Do not create a new conversation here.
     * A new customization conversation is created
     * when the actual customization flow starts
     * and templatePublicId is available.
     */
    if (customizationConversationId) {

      await resumeCustomizationConversation(
        socket,
        customizationConversationId
      );

    }


  } catch (error) {

    console.error(
      "[Customize Chatbot] Initialization failed:",
      error
    );

    socket.emit(
      "customizationError",
      {
        message:
          "Failed to initialize customization conversation."
      }
    );
  }
}