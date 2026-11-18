// socket/chat-v2/handler.js

import messages from "../../utils/message.js";
import { processChat } from "./flow.js";
// import { handleCustomizationChat, handleGetInquiryPrompt } from "./customization.flow.js";


export function registerChatHandlers(socket) {

  socket.on("chatMessage", async (message) => {
    await processChat(socket, message);
  });

  // OLD Customization Chat Flow of Yogesh Not Using
  // socket.on(
  //   "customizationChatMessage",
  //   async (payload) => {
  //     await handleCustomizationChat(
  //       socket,
  //       payload
  //     );
  //   }
  // );

  // Return final inquiry prompt
  socket.on(
    "getInquiryPrompt",
    async (payload) => {
      await handleGetInquiryPrompt(
        socket,
        payload
      );
    }
  );


}