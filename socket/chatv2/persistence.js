import {
  CHAT_CONVERSATION_COLUMNS,
  ensureConversation,
  findConversationById,
  findConversationStateByConversationId,
  listMessagesByConversationId,
  saveMessage,
  saveState,
} from "../../models/chatConversation.model.js";

import {
  createDefaultContext,
  createDefaultState,
  getContextByConversationId,
  getSocketConversationId,
  setContextByConversationId,
  setSocketConversationId,
} from "./state.js";

import { emitProjectReady } from "./events.js";

// function normalizeMessages(rows = []) {
//   return rows
//     .map((row) => ({
//       role: String(
//         row?.[CHAT_CONVERSATION_COLUMNS.messages.role] ||
//         row.role ||
//         ""
//       )
//         .trim()
//         .toLowerCase(),

//       content: String(
//         row?.[CHAT_CONVERSATION_COLUMNS.messages.content] ||
//         row.content ||
//         ""
//       ).trim()
//     }))
//     .filter(
//       (m) => m.role && m.content
//     );
// }

function normalizeMessages(rows = []) {
  return rows.map((row) => ({
    role: row.role,
    content: row.content || "",
    assets: row.assets
      ? typeof row.assets === "string"
        ? JSON.parse(row.assets)
        : row.assets
      : [],
  }));
}


function parseState(stateRow) {
  if (!stateRow) {
    return createDefaultState();
  }

  const raw =
    stateRow?.[CHAT_CONVERSATION_COLUMNS.conversationState.stateJson] ||
    stateRow?.state_json;

  if (!raw) {
    return createDefaultState();
  }

  try {
    if (typeof raw === "object" && !Array.isArray(raw)) {
      return {
        ...createDefaultState(),
        ...raw,
      };
    }

    return {
      ...createDefaultState(),
      ...JSON.parse(raw),
    };
  } catch (err) {
    console.error("Failed to parse conversation state:", err);

    return createDefaultState();
  }
}

function emitPreparedBuildIfAvailable(socket, ctx) {
  if (
    Array.isArray(ctx?.messages) &&
    ctx.messages.length > 0 &&
    ctx.state?.ready &&
    ctx.state?.build?.prepared &&
    ctx.state?.build?.finalPrompt
  ) {
    emitProjectReady(socket, ctx.state);
  }
}

async function loadConversationFromDatabase(conversationId) {
  const [conversation, messageRows, stateRow] = await Promise.all([
    findConversationById(conversationId),
    listMessagesByConversationId(conversationId),
    findConversationStateByConversationId(conversationId),
  ]);

  if (!conversation && !messageRows.length && !stateRow) {
    return null;
  }

  return {
    messages: normalizeMessages(messageRows),

    state: parseState(stateRow),
  };
}

export function emitConversationResume(socket, ctx, source = "fresh") {
  socket.emit("conversationResumed", {
    conversationId: getSocketConversationId(socket),

    source,

    state: ctx.state,

    messages: ctx.messages,
  });
}

export async function resumeConversation(socket, inputConversationId) {
  const conversationId = setSocketConversationId(socket, inputConversationId);

  const cachedContext = getContextByConversationId(conversationId);

  const hasCachedHistory =
    Array.isArray(cachedContext?.messages) && cachedContext.messages.length > 0;

  if (hasCachedHistory) {
    emitConversationResume(socket, cachedContext, "memory");

    emitPreparedBuildIfAvailable(socket, cachedContext);

    return cachedContext;
  }

  const persistedContext = await loadConversationFromDatabase(conversationId);

  if (persistedContext) {
    const hydrated = setContextByConversationId(
      conversationId,
      persistedContext,
    );

    emitConversationResume(socket, hydrated, "database");

    emitPreparedBuildIfAvailable(socket, hydrated);

    return hydrated;
  }

  const fresh = setContextByConversationId(
    conversationId,
    createDefaultContext(),
  );

  emitConversationResume(socket, fresh, "fresh");

  return fresh;
}

export async function persistConversationMessage(
  socket,
  role,
  content,
  assets = [],
) {
  const normalizedRole = String(role || "")
    .trim()
    .toLowerCase();
  const normalizedContent = String(content || "").trim();
  const normalizedAssets = Array.isArray(assets) ? assets : [];

  // Message tabhi skip karo jab text bhi khaali ho aur assets bhi
  if (!normalizedRole || (!normalizedContent && !normalizedAssets.length)) {
    return null;
  }

  const conversationId = getSocketConversationId(socket);

  await ensureConversation(conversationId, socket?.data?.userId);

  return saveMessage(
    conversationId,
    normalizedRole,
    normalizedContent,
    normalizedAssets,
  );
}

export async function persistConversationState(socket, state) {
  const conversationId = getSocketConversationId(socket);

  await ensureConversation(conversationId, socket?.data?.userId);

  return saveState(conversationId, state || createDefaultState());
}

export async function saveAssistantResponse(socket, state, reply) {
  await Promise.all([
    persistConversationMessage(socket, "assistant", reply),

    persistConversationState(socket, state),
  ]);
}
