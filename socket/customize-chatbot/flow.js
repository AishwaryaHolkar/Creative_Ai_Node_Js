// socket/customize-chatbot/flow.js

import crypto from "crypto";

import {
  getContextByConversationId,
  setContextByConversationId,
} from "./state.js";

import {
  persistCustomizationMessage,
  persistCustomizationState,
} from "./persistence.js";

import { buildCustomizationContext } from "./context.js";

import { callCustomizationLLM } from "./llm.js";

import { normalizeCustomizationResponse } from "./schemas.js";

import { emitCustomizationResponse } from "./events.js";

import { executeCustomization } from "./customize.js";

import { normalizeAttachments } from "./attachments.js";

import { resolveCustomizationIntent } from "./customizationIntentResolver.js";

import { classifyRequestBoundary } from "./request-boundary.js";

import {
  ensureCreditWalletForUser,
  getCreditBalanceByUserId,
  getCreditActionCost,
  debitUserCredits,
} from "../../services/credit_wallet_service.js";

function createRequestId() {
  return `req_${crypto.randomUUID()}`;
}

function buildActiveRequest(input, state, requestAction) {
  const currentRequest = state?.activeRequest;

  const continuing =
    requestAction === "CONTINUATION" && Boolean(currentRequest);

  return {
    requestId: continuing ? currentRequest.requestId : createRequestId(),

    type: input?.type || "customization-message",

    message: continuing ? currentRequest.message : input?.message || null,

    templatePublicId:
      input?.templatePublicId ||
      (continuing ? currentRequest.templatePublicId : null),

    elements:
      Array.isArray(input?.elements) && input.elements.length > 0
        ? input.elements
        : continuing
          ? currentRequest.elements || []
          : [],

    answers: Array.isArray(input?.answers)
      ? input.answers
      : continuing
        ? currentRequest.answers || []
        : [],

    attachments:
      Array.isArray(input?.attachments) && input.attachments.length > 0
        ? normalizeAttachments(input.attachments)
        : continuing
          ? currentRequest.attachments || []
          : [],

    optionId: input?.optionId || null,

    optionLabel: input?.optionLabel || null,

    questionId: input?.questionId || null,
  };
}

export async function processCustomizationMessage(socket, input = {}) {
  const CUSTOMIZATION_TIER_CREDITS = {
    TIER_0: 8,
    TIER_1: 12,
    TIER_2: 16,
    TIER_3: 20,
    TIER_4: 24,
  };
  /*
   * Conversation must already be created
   * by handler before entering flow.
   */
  const conversationId = String(input?.conversationId || "").trim();

  if (!conversationId) {
    throw new Error("conversationId is required");
  }

  const userId = socket?.data?.userId;

  if (!userId) {
    throw new Error("User authentication is required");
  }

  await ensureCreditWalletForUser(userId, {
    grantSignupBonus: false,
  });

  const wallet = await getCreditBalanceByUserId(userId);

  const currentCredits = Number(wallet?.balance_credits || 0);

  if (currentCredits <= 0) {
    emitCustomizationResponse(socket, {
      replyType: "message",
      message:
        "You have no credits remaining. Please recharge your credits to continue.",
    });

    return;
  }

  /*
   * Runtime context.
   */
  const context = getContextByConversationId(conversationId);

  if (!context) {
    throw new Error("Customization conversation context not found");
  }

  // console.log("Context", context);

  // console.log(
  //     "[REQUEST BOUNDARY INPUT START]",
  //     JSON.stringify(input, null, 2)
  // );

  const boundary = await classifyRequestBoundary({
    activeRequest: context.state.activeRequest,
    pendingQuestion: context.state.pendingQuestion,

    incomingRequest: {
      requestId: input.requestId,
      type: input.type,
      message: input.message,
      elements: input.elements,
      attachments: input.attachments,
      optionId: input.optionId,
      optionLabel: input.optionLabel,
      questionId: input.questionId,
      answers: input.answers,
    },
  });

  console.log("boundary", boundary);

  if (boundary.requestAction === "NEW_REQUEST") {
    context.state.activeRequest = null;
    context.state.pendingQuestion = null;
    context.state.readyForCustomize = false;
  }

  /*
   * Build current request.
   */
  const activeRequest = buildActiveRequest(
    input,
    context.state,
    boundary.requestAction,
  );

  console.log("Active Reqest", activeRequest);

  // console.log("[CUSTOMIZE STATE] AFTER BUILD", {
  //     activeRequest,
  //     previousState: {
  //         pendingQuestion: context.state.pendingQuestion,
  //         readyForCustomize: context.state.readyForCustomize,
  //         activeRequest: context.state.activeRequest
  //     }
  // });

  context.state.activeRequest = activeRequest;

  /*
   * Build LLM context.
   */
  const customizationContext = await buildCustomizationContext({
    context,

    input,

    activeRequest,
  });

  console.log("customizationContext", customizationContext.conversationHistory);
  console.log("activeRequest", activeRequest);
  /*
   * Call Decision LLM.
   */
  const rawResponse = await callCustomizationLLM({
    context: customizationContext,

    request: activeRequest,
  });

  console.log("Raw Response", rawResponse);

  /*
   * Normalize Decision LLM response.
   */
  const response = normalizeCustomizationResponse(rawResponse);

  console.log("[CUSTOMIZE STATE] LLM RESPONSE", {
    replyType: response.replyType,
    questionId: response.questionId,
    pendingQuestion: response.pendingQuestion,
    readyForCustomize: response.readyForCustomize,
    activeRequest: response.activeRequest,
    message: response.message,
    answers: response.activeRequest?.answers,
  });

  /*
   * Update state from Decision LLM.
   */
  context.state.pendingQuestion = response.pendingQuestion || null;

  context.state.readyForCustomize = Boolean(response.readyForCustomize);

  /*
   * Decision LLM may enrich the
   * current active request.
   */

  if (
    response.activeRequest &&
    Object.keys(response.activeRequest).length > 0
  ) {
    context.state.activeRequest = {
      ...activeRequest,
      ...response.activeRequest,

      // requestId belongs to the flow, not the LLM.
      requestId: activeRequest.requestId,
    };
  } else {
    context.state.activeRequest = activeRequest;
  }

  /*
   * Capture the final request
   * before clearing activeRequest.
   */
  const requestForExecution = context.state.activeRequest || activeRequest;

  /*
   * If ready for customization:
   *
   * 1. Resolve the meaning of the
   *    current conversation.
   *
   * 2. Execute the customization.
   *
   * 3. Clear the active request.
   */

  let customizationCompleted = false;

  if (response.readyForCustomize) {
    emitCustomizationPhase(socket, "started", "Customization started...", 10);

    let resolvedCustomization = await resolveCustomizationIntent({
      activeRequest: requestForExecution,
      conversation: context.messages || [],
      pendingQuestion: null,
    });

    console.log(
      "[CUSTOMIZE STATE] RESOLVED CUSTOMIZATION INTENT",
      resolvedCustomization,
    );

    const hasElements =
      Array.isArray(requestForExecution?.elements) &&
      requestForExecution.elements.length > 0;

    if (resolvedCustomization?.customizationTier === "TIER_0" && !hasElements) {
      resolvedCustomization = {
        ...resolvedCustomization,
        customizationTier: "TIER_1",
      };

      console.log("[CUSTOMIZE STATE] TIER_0 -> TIER_1 FALLBACK", {
        reason: "TIER_0 resolved without target elements",
      });
    }

    const customizationTier = resolvedCustomization?.customizationTier;

    const requiredCredits = CUSTOMIZATION_TIER_CREDITS[customizationTier];

    if (requiredCredits == null) {
      throw new Error(`Invalid customization tier: ${customizationTier}`);
    }

    if (currentCredits < requiredCredits) {
      const remainingCredits = currentCredits;
      const shortfallCredits = requiredCredits - currentCredits;

      await persistCustomizationMessage(socket, {
      role: "assistant",
      content:  `Insufficient credits to complete this customization. Required: ${requiredCredits} credits, available: ${Number(
          currentCredits || 0,
        )} credits. Please recharge your credits and try again.`,
      requestId: requestForExecution.requestId,
      replyType: response.replyType,
      questionId: response.questionId,
      options: response.options || [],
      attachments: response.attachments || [],
      elementContext: requestForExecution.elements || [],
    });


      throw new Error(
        `Insufficient credits to complete this customization. Required: ${requiredCredits} credits, available: ${Number(
          currentCredits || 0,
        )} credits. Please recharge your credits and try again.`,
      );



      return;
    }

    emitCustomizationPhase(
      socket,
      "preparing",
      "Preparing your customization...",
      25,
    );

    emitCustomizationPhase(socket, "updating", "Updating your project...", 50);

    console.log(
      "[Customize DEBUG] templatePublicId requestForExecution :",
      requestForExecution.templatePublicId,
    );

    const customizationResult = await executeCustomization({
      socket,
      conversationId,
      projectId: requestForExecution.templatePublicId,
      request: requestForExecution,
      resolvedCustomization,
      context,
    });

    emitCustomizationPhase(socket, "verifying", "Verifying the changes...", 90);

    console.log("[CUSTOMIZE STATE] CUSTOMIZATION RESULT", {
      success: customizationResult?.success,
      changedFiles: customizationResult?.customization?.changedFiles,
      summary: customizationResult?.customization?.summary,
    });

    const customizationSummary =
      customizationResult?.customization?.summary || null;

    if (customizationResult?.success && customizationSummary) {
      /*
       * Customization succeeded.
       * Charge credits only after successful execution.
       */
      const debitReferenceId = `${requestForExecution.templatePublicId}_${requestForExecution.requestId}`;

      const debitResult = await debitUserCredits({
        userId,
        credits: requiredCredits,
        sourceKey: "PROJECT_CUSTOMIZATION",
        referenceType: "PROJECT_TEMPLATE",
        referenceId: String(debitReferenceId),
        metaJson: {
          action: "CUSTOMIZE_PROJECT",
          template_public_id: requestForExecution.templatePublicId,
          charged_credits: requiredCredits,
        },
      });

      /*
       * This should normally not happen because
       * we already performed the initial credit check.
       *
       * Still verify the atomic debit result.
       */
      if (
        !debitResult.debited &&
        debitResult.reason === "INSUFFICIENT_CREDITS"
      ) {
        throw new Error(
          `Customization completed but debit failed due to insufficient credits. Required ${requiredCredits}, available ${Number(
            debitResult.balanceCredits || 0,
          )}.`,
        );
      }

      customizationCompleted = true;

      const completionMessage =
        customizationSummary.summary || "Customization completed successfully.";

      await persistCustomizationMessage(socket, {
        role: "assistant",
        content: completionMessage,
        requestId: requestForExecution.requestId,
        replyType: "customization-completed",
        questionId: null,
        options: [],
        attachments: [],
        elementContext: requestForExecution.elements || [],
        summary: customizationSummary,
      });

      emitCustomizationResponse(socket, {
        replyType: "customization-completed",
        type: "message",
        message: completionMessage,
        summary: customizationSummary,
        requestId: requestForExecution.requestId,
        templatePublicId: requestForExecution.templatePublicId,
      });

      // Store completed request
      if (!Array.isArray(context.state.completedRequests)) {
        context.state.completedRequests = [];
      }

      context.state.completedRequests.push({
        ...requestForExecution,
        completedAt: new Date().toISOString(),
        customizationSummary,
      });
    }

    /*
     * Current request is complete.
     * Do not keep it as the next active request.
     */
    context.state.activeRequest = null;
    context.state.pendingQuestion = null;
    context.state.readyForCustomize = false;
  }

  /*
   * Save runtime context.
   */
  setContextByConversationId(conversationId, context);

  /*
   * Persist state.
   */
  await persistCustomizationState(socket, context.state);

  /*
   * Persist assistant response.
   */
  if (response.message && !customizationCompleted) {
    await persistCustomizationMessage(socket, {
      role: "assistant",
      content: response.message,
      requestId: requestForExecution.requestId,
      replyType: response.replyType,
      questionId: response.questionId,
      options: response.options || [],
      attachments: response.attachments || [],
      elementContext: requestForExecution.elements || [],
    });
  }

  /*
   * Send response to Angular.
   */
  if (!customizationCompleted) {
    emitCustomizationResponse(socket, {
      ...response,
      activeRequest: requestForExecution,
      requestId: requestForExecution.requestId,
    });
  }

  return response;
}

function emitCustomizationPhase(socket, phase, message, progress = 0) {
  emitCustomizationResponse(socket, {
    replyType: "customization-progress",
    type: "message",
    phase,
    message,
    progress,
  });
}
