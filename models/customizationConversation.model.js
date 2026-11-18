import db from "../config/db.js";


/**
 * Create a new customization conversation.
 */
export const createCustomizationConversation = async ({
  userId,
  inquiryId,
  templatePublicId
}) => {

  if (!userId) {
    throw new Error(
      "userId is required"
    );
  }

  if (!templatePublicId) {
    throw new Error(
      "templatePublicId is required"
    );
  }

  const publicId =
    `customize_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 10)}`;

  const result =
    await db.query(
      `
        INSERT INTO customization_conversations
        (
          public_id,
          user_id,
          inquiry_id,
          template_public_id,
          status
        )
        VALUES (?, ?, ?, ?, 'active')
      `,
      [
        publicId,
        userId,
        inquiryId || null,
        templatePublicId
      ]
    );

  return {
    id: result.insertId,
    public_id: publicId,
    user_id: userId,
    inquiry_id: inquiryId || null,
    template_public_id: templatePublicId,
    status: "active"
  };
};


/**
 * Find customization conversation
 * and verify ownership.
 */
export const findCustomizationConversationByPublicId =
  async (
    publicId,
    userId
  ) => {

    if (
      !publicId ||
      !userId
    ) {
      return null;
    }

    const rows =
      await db.query(
        `
          SELECT
            id,
            public_id,
            user_id,
            inquiry_id,
            template_public_id,
            status,
            created_at,
            updated_at
          FROM customization_conversations
          WHERE public_id = ?
            AND user_id = ?
          LIMIT 1
        `,
        [
          publicId,
          userId
        ]
      );

    return rows?.[0] || null;
  };


/**
 * Find active customization conversation
 * for a particular project.
 *
 * This is useful when Angular does not
 * yet have a customizationConversationId.
 */
export const findActiveCustomizationConversation =
  async (
    userId,
    templatePublicId
  ) => {

    if (
      !userId ||
      !templatePublicId
    ) {
      return null;
    }

    const rows =
      await db.query(
        `
          SELECT
            id,
            public_id,
            user_id,
            inquiry_id,
            template_public_id,
            status,
            created_at,
            updated_at
          FROM customization_conversations
          WHERE user_id = ?
            AND template_public_id = ?
            AND status = 'active'
          ORDER BY id DESC
          LIMIT 1
        `,
        [
          userId,
          templatePublicId
        ]
      );

    return rows?.[0] || null;
  };


/**
 * Update conversation status.
 */
export const updateCustomizationConversationStatus =
  async (
    publicId,
    userId,
    status
  ) => {

    return db.query(
      `
        UPDATE customization_conversations
        SET status = ?
        WHERE public_id = ?
          AND user_id = ?
      `,
      [
        status,
        publicId,
        userId
      ]
    );
  };


  /**
 * Save a customization chatbot message.
 */
export const saveCustomizationMessage = async ({
  conversationId,
  requestId = null,
  role,
  content,
  replyType = null,
  questionId = null,
  options = [],
  attachments = [],
  elementContext = null
}) => {

  if (!conversationId) {
    throw new Error(
      "conversationId is required"
    );
  }

  if (!role) {
    throw new Error(
      "role is required"
    );
  }

  if (!content) {
    throw new Error(
      "content is required"
    );
  }

  const result =
    await db.query(
      `
        INSERT INTO customization_messages
        (
          conversation_id,
          request_id,
          role,
          content,
          reply_type,
          question_id,
          options_json,
          attachments_json,
          element_context_json
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        conversationId,
        requestId,
        role,
        content,
        replyType,
        questionId,
        JSON.stringify(
          Array.isArray(options)
            ? options
            : []
        ),
        JSON.stringify(
          Array.isArray(attachments)
            ? attachments
            : []
        ),
        elementContext
          ? JSON.stringify(
              elementContext
            )
          : null
      ]
    );

  return {
    id: result.insertId,
    conversationId,
    requestId,
    role,
    content,
    replyType,
    questionId,
    options,
    attachments,
    elementContext
  };
};


/**
 * Get complete customization
 * conversation history.
 */
export const listCustomizationMessages =
  async (
    conversationId
  ) => {

    if (!conversationId) {
      return [];
    }

    const rows =
      await db.query(
        `
          SELECT
            id,
            conversation_id,
            request_id,
            role,
            content,
            reply_type,
            question_id,
            options_json,
            attachments_json,
            element_context_json,
            created_at
          FROM customization_messages
          WHERE conversation_id = ?
          ORDER BY id ASC
        `,
        [
          conversationId
        ]
      );

    return rows || [];
  };


  export const getCustomizationConversationByPublicId =
  async (
    publicId,
    userId
  ) => {

    if (
      !publicId ||
      !userId
    ) {
      return null;
    }

    const rows =
      await db.query(
        `
          SELECT
            id,
            public_id,
            user_id,
            inquiry_id,
            template_public_id,
            status,
            created_at,
            updated_at
          FROM customization_conversations
          WHERE public_id = ?
            AND user_id = ?
          LIMIT 1
        `,
        [
          publicId,
          userId
        ]
      );

    return rows?.[0] || null;
  };



  /**
 * Save / update customization chatbot state.
 */
export const saveCustomizationState = async ({
  conversationId,
  state
}) => {

  if (!conversationId) {
    throw new Error(
      "conversationId is required"
    );
  }

  const result =
    await db.query(
      `
        INSERT INTO customization_state
        (
          conversation_id,
          active_request_json,
          completed_requests_json,
          pending_question_json,
          attachments_json,
          ready_for_customize
        )
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE

          active_request_json =
            VALUES(active_request_json),

          completed_requests_json =
            VALUES(completed_requests_json),

          pending_question_json =
            VALUES(pending_question_json),

          attachments_json =
            VALUES(attachments_json),

          ready_for_customize =
            VALUES(ready_for_customize)
      `,
      [
        conversationId,

        state?.activeRequest
          ? JSON.stringify(
              state.activeRequest
            )
          : null,

        JSON.stringify(
          Array.isArray(
            state?.completedRequests
          )
            ? state.completedRequests
            : []
        ),

        state?.pendingQuestion
          ? JSON.stringify(
              state.pendingQuestion
            )
          : null,

        JSON.stringify(
          Array.isArray(
            state?.attachments
          )
            ? state.attachments
            : []
        ),

        state?.readyForCustomize
          ? 1
          : 0
      ]
    );

  return result;
};


/**
 * Load customization chatbot state.
 */
export const findCustomizationStateByConversationId =
  async (
    conversationId
  ) => {

    if (!conversationId) {
      return null;
    }

    const rows =
      await db.query(
        `
          SELECT
            id,
            conversation_id,
            active_request_json,
            completed_requests_json,
            pending_question_json,
            attachments_json,
            ready_for_customize,
            created_at,
            updated_at
          FROM customization_state
          WHERE conversation_id = ?
          LIMIT 1
        `,
        [
          conversationId
        ]
      );

    return rows?.[0] || null;
  };


export async function fetchProjectContext(
  templatePublicId
) {
  if (!templatePublicId) {
    return null;
  }

  const rows = await db.query(
    `
      SELECT planner_json
      FROM ai_generation_logs
      WHERE template_public_id = ?
      ORDER BY id DESC
      LIMIT 1
    `,
    [templatePublicId]
  );

  if (!rows.length) {
    return null;
  }

  const rawPlannerJson =
    rows[0]?.planner_json;

  if (!rawPlannerJson) {
    return null;
  }

  try {
    return typeof rawPlannerJson === "string"
      ? JSON.parse(rawPlannerJson)
      : rawPlannerJson;
  } catch (error) {
    console.error(
      "[Customize] Failed to parse planner_json:",
      error
    );

    return null;
  }
}


/**
 * Get all customization conversations
 * with complete message history for an inquiry.
 */
export const getCustomizationConversationsByInquiryId = async (
  inquiryId
) => {
  if (!inquiryId) {
    return [];
  }

  // Get all conversations for this inquiry
  const conversations = await db.query(
    `
      SELECT
        id,
        public_id,
        user_id,
        inquiry_id,
        template_public_id,
        status,
        created_at,
        updated_at
      FROM customization_conversations
      WHERE inquiry_id = ?
      ORDER BY id ASC
    `,
    [inquiryId]
  );
   console.log("conversations",conversations );

  if (!conversations?.length) {
    return [];
  }


  // Get all messages for all conversations
  const messages = await db.query(
    `
      SELECT
        id,
        conversation_id,
        request_id,
        role,
        content,
        reply_type,
        question_id,
        options_json,
        attachments_json,
        element_context_json,
        created_at
      FROM customization_messages
      WHERE conversation_id IN (?)
      ORDER BY conversation_id ASC, id ASC
    `,
    [conversations.map((conversation) => conversation.id)]
  );


  const parseJson = (value, fallback) => {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return fallback;
    }

    if (typeof value === "object") {
      return value;
    }

    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  };

  const messagesByConversation = new Map();

  for (const message of messages || []) {
    const conversationId =
      Number(message.conversation_id);

    if (!messagesByConversation.has(conversationId)) {
      messagesByConversation.set(
        conversationId,
        []
      );
    }

    messagesByConversation
      .get(conversationId)
      .push({
        id: message.id,

        conversationId:
          message.conversation_id,

        requestId:
          message.request_id,

        role:
          message.role,

        content:
          message.content,

        replyType:
          message.reply_type,

        questionId:
          message.question_id,

        options:
          parseJson(
            message.options_json,
            []
          ),

        attachments:
          parseJson(
            message.attachments_json,
            []
          ),

        elementContext:
          parseJson(
            message.element_context_json,
            null
          ),

        createdAt:
          message.created_at
      });
  }

  return conversations.map(
    (conversation) => ({
      id: conversation.id,

      public_id:
        conversation.public_id,

      user_id:
        conversation.user_id,

      inquiry_id:
        conversation.inquiry_id,

      public_template_id:
        conversation.template_public_id,

      status:
        conversation.status,

      created_at:
        conversation.created_at,

      updated_at:
        conversation.updated_at,

      messages:
        messagesByConversation.get(
          Number(conversation.id)
        ) || []
    })
  );
};