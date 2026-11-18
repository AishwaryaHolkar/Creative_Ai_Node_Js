import db from "../config/db.js";

const TABLES = {
  conversations: "conversations",
  messages: "messages",
  conversationState: "conversation_state"
};

const CONVERSATION_USER_ID_COLUMN_CANDIDATES = ["user_id", "userId"];
let cachedConversationUserIdColumn;

export const CHAT_CONVERSATION_COLUMNS = {
  conversations: {
    conversationId: "conversation_id"
  },
  messages: {
    id: "id",
    conversationId: "conversation_id",
    role: "role",
    content: "content",
    createdAt: "created_at",
    assets: "assets"
  },
  conversationState: {
    conversationId: "conversation_id",
    stateJson: "state_json",
    updatedAt: "updated_at"
  }
};

const parsePositiveInt = (value) => {
  const parsedValue = Number.parseInt(value, 10);
  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null;
};

async function getConversationUserIdColumn() {
  if (cachedConversationUserIdColumn !== undefined) {
    return cachedConversationUserIdColumn;
  }

  try {
    const columns = await db.query(`SHOW COLUMNS FROM ${TABLES.conversations}`);
    const availableColumns = new Set(columns.map((column) => column.Field));

    cachedConversationUserIdColumn =
      CONVERSATION_USER_ID_COLUMN_CANDIDATES.find((columnName) =>
        availableColumns.has(columnName)
      ) || null;
  } catch (error) {
    console.error("Failed to inspect conversations table columns:", error);
    cachedConversationUserIdColumn = null;
  }

  return cachedConversationUserIdColumn;
}

async function updateConversationUserIdIfNeeded(
  conversationId,
  existingConversation,
  userId
) {
  const normalizedUserId = parsePositiveInt(userId);

  if (!normalizedUserId) {
    return existingConversation;
  }

  const userIdColumn = await getConversationUserIdColumn();

  if (!userIdColumn) {
    return existingConversation;
  }

  const currentUserId = parsePositiveInt(existingConversation?.[userIdColumn]);

  if (currentUserId === normalizedUserId || currentUserId) {
    return existingConversation;
  }

  await db.query(
    `UPDATE ${TABLES.conversations}
     SET ${userIdColumn} = ?
     WHERE ${CHAT_CONVERSATION_COLUMNS.conversations.conversationId} = ?`,
    [normalizedUserId, conversationId]
  );

  return findConversationById(conversationId);
}

export async function findConversationById(conversationId) {
  const rows = await db.query(
    `SELECT * FROM ${TABLES.conversations} WHERE ${CHAT_CONVERSATION_COLUMNS.conversations.conversationId} = ? LIMIT 1`,
    [conversationId]
  );

  return rows[0] || null;
}

export async function listMessagesByConversationId(conversationId) {
  return db.query(
    `SELECT * FROM ${TABLES.messages}
     WHERE ${CHAT_CONVERSATION_COLUMNS.messages.conversationId} = ?
     ORDER BY ${CHAT_CONVERSATION_COLUMNS.messages.createdAt} ASC, ${CHAT_CONVERSATION_COLUMNS.messages.id} ASC`,
    [conversationId]
  );
}

export async function findConversationStateByConversationId(conversationId) {
  const rows = await db.query(
    `SELECT * FROM ${TABLES.conversationState}
     WHERE ${CHAT_CONVERSATION_COLUMNS.conversationState.conversationId} = ?
     ORDER BY ${CHAT_CONVERSATION_COLUMNS.conversationState.updatedAt} DESC
     LIMIT 1`,
    [conversationId]
  );

  return rows[0] || null;
}

export async function ensureConversation(
  conversationId,
  userId = null
) {
  const existingConversation =
    await findConversationById(
      conversationId
    );

  if (existingConversation) {
    return updateConversationUserIdIfNeeded(
      conversationId,
      existingConversation,
      userId
    );
  }

  const normalizedUserId =
    parsePositiveInt(userId);

  const userIdColumn =
    await getConversationUserIdColumn();

  if (
    normalizedUserId &&
    userIdColumn
  ) {

    await db.query(
      `INSERT INTO ${TABLES.conversations}
       (
         ${CHAT_CONVERSATION_COLUMNS.conversations.conversationId},
         ${userIdColumn}
       )
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE
         ${userIdColumn} = VALUES(${userIdColumn})`,
      [
        conversationId,
        normalizedUserId
      ]
    );

  } else {

    await db.query(
      `INSERT INTO ${TABLES.conversations}
       (
         ${CHAT_CONVERSATION_COLUMNS.conversations.conversationId}
       )
       VALUES (?)
       ON DUPLICATE KEY UPDATE
         ${CHAT_CONVERSATION_COLUMNS.conversations.conversationId} =
         VALUES(${CHAT_CONVERSATION_COLUMNS.conversations.conversationId})`,
      [
        conversationId
      ]
    );
  }

  return findConversationById(
    conversationId
  );
}

export async function saveMessage(conversationId, role, content, assets = []) {
  return db.query(
    `INSERT INTO ${TABLES.messages}
     (
       ${CHAT_CONVERSATION_COLUMNS.messages.conversationId},
       ${CHAT_CONVERSATION_COLUMNS.messages.role},
       ${CHAT_CONVERSATION_COLUMNS.messages.content},
       ${CHAT_CONVERSATION_COLUMNS.messages.assets}
     )
     VALUES (?, ?, ?, ?)`,
    [
      conversationId,
      role,
      content,
      assets?.length ? JSON.stringify(assets) : null
    ]
  );
}

export async function saveState(conversationId, state) {
  return db.query(
    `INSERT INTO ${TABLES.conversationState}
     (
       ${CHAT_CONVERSATION_COLUMNS.conversationState.conversationId},
       ${CHAT_CONVERSATION_COLUMNS.conversationState.stateJson}
     )
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE
       ${CHAT_CONVERSATION_COLUMNS.conversationState.stateJson} = VALUES(${CHAT_CONVERSATION_COLUMNS.conversationState.stateJson}),
       ${CHAT_CONVERSATION_COLUMNS.conversationState.updatedAt} = CURRENT_TIMESTAMP`,
    [conversationId, JSON.stringify(state)]
  );
}
