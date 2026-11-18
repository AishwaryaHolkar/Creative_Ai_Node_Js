// socket/chat-v2/events.js

import { persistConversationMessage } from "./persistence.js";

import {
    getSocketConversationId
} from "./state.js";

export const delay = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

async function streamText(
    socket,
    text,
    blockId,
    speed = 12
) {
    let buffer = "";

    for (const char of text) {
        buffer += char;

        socket.emit("ai:stream", {
            blockId,
            content: buffer
        });

        await delay(speed);
    }

    socket.emit("ai:stream", {
        blockId,
        content: buffer,
        done: true
    });
}

export function showLoader(
    socket,
    message = "Thinking..."
) {
    socket.emit("loader_message", message);
}

export async function emitBotReply(socket, ctx, message, options = {}) {
  const {
    stream = true,
    postReplyDelay = 150,
    type = "message",
    data = null
  } = options;

  const shouldStream = stream && type === "message" && !!message;

  if (shouldStream) {
    const blockId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await streamText(socket, message, blockId);
    // streamText ne text already bhej diya, dobara emit nahi karna
  } else {
    socket.emit("botReply", { type, message, data });
  }

  if (ctx && message) {
    ctx.messages.push({ role: "assistant", content: message });
    await persistConversationMessage(socket, "assistant", message);
  }

  if (postReplyDelay > 0) {
    await delay(postReplyDelay);
  }
}

export function emitConversationResumed(
    socket,
    conversationId,
    ctx
) {
   socket.emit(
    "conversationResumed",
    {
        conversationId:
            getSocketConversationId(socket),

        messages: ctx.messages,

        state: ctx.state
    }
);
}

export function emitProjectReady(socket, state) {

  socket.emit("projectReady", {
    canBuild: true,
    finalPrompt: state.build.finalPrompt,
    summary: state.build.summary,
    features: state.build.features,
    project: null,
    score: null,
    projectId: null,
    matchedProject: null
  });
}

export function emitConversationError(
    socket,
    message = "Something went wrong."
) {
    socket.emit("conversationError", {
        message
    });
}

export function getDynamicLoader(stage = "thinking") {
    const loaders = {
        thinking: {
            message: "Thinking this through...",
            duration: 1800
        },

        understanding: {
            message: "Understanding your project...",
            duration: 1700
        },

        refining: {
            message: "Refining the project brief...",
            duration: 1600
        },

        finalizing: {
            message: "Finalizing everything...",
            duration: 1800
        }
    };

    return (
        loaders[stage] ||
        loaders.thinking
    );
}