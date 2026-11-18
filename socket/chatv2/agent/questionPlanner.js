import { createHash } from "crypto";

import { summarizeRequirementDecision } from "./requirementClassifier.js";

const SUPPORTED_QUESTION_TYPES = new Set([
  "single_select",
  "multi_select",
  "confirmation",
  "upload",
  "text",
  "url",
  "number",
  "color",
  "page",
  "section",
  "component",
  "stepper",
]);

function normalizeList(items = []) {
  return Array.isArray(items)
    ? items.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

function slugify(value = "") {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64) || "general";
}

function stableHash(value = "") {
  return createHash("sha1").update(String(value || "")).digest("hex").slice(0, 12);
}

function uniqueOptions(items = []) {
  const seen = new Set();
  const result = [];

  for (const item of items) {
    const label = String(item?.label ?? item?.value ?? item ?? "").trim();
    const value = String(item?.value ?? item?.label ?? item ?? "").trim();
    if (!label || !value) {
      continue;
    }

    const signature = `${label}::${value}`;
    if (seen.has(signature)) {
      continue;
    }

    seen.add(signature);
    result.push({ label, value });
  }

  return result;
}

function normalizeQuestionType(type) {
  const value = String(type || "").trim();
  if (!value) {
    return null;
  }

  if (SUPPORTED_QUESTION_TYPES.has(value)) {
    return value;
  }

  if (value === "provider_select") {
    return "single_select";
  }

  return "text";
}

function getProjectChoices(snapshot = {}, kind = "page") {
  const candidates = [];

  if (kind === "page") {
    candidates.push(...normalizeList(snapshot?.pages));
    candidates.push(...normalizeList(snapshot?.routes));
  } else if (kind === "section") {
    candidates.push(...normalizeList(snapshot?.components));
    candidates.push(...normalizeList(snapshot?.pages));
  } else if (kind === "component") {
    candidates.push(...normalizeList(snapshot?.components));
  }

  return uniqueOptions(
    candidates.map((item) => ({
      label: item.split(/[\\/]/).filter(Boolean).pop() || item,
      value: item,
    })),
  );
}

function isKnownQuestionEntry(entry = {}) {
  return Boolean(
    entry &&
      typeof entry === "object" &&
      (entry.question_id || entry.questionId || entry.fingerprint || entry.kind || entry.purpose),
  );
}

function getExistingQuestionMatch(agentMemory = {}, fingerprint = null, purpose = null, target = null) {
  const pending = Array.isArray(agentMemory?.pendingQuestions) ? agentMemory.pendingQuestions : [];
  const candidates = [
    ...(pending || []),
    ...(Array.isArray(agentMemory?.confirmedRequirements) ? agentMemory.confirmedRequirements : []),
    ...(Array.isArray(agentMemory?.userDecisions) ? agentMemory.userDecisions : []),
  ];

  for (const entry of candidates) {
    if (!isKnownQuestionEntry(entry)) {
      continue;
    }

    const entryFingerprint = entry.fingerprint || entry.question_fingerprint || entry.questionFingerprint || null;
    const entryPurpose = entry.purpose || entry.question_type || entry.questionType || null;
    const entryTarget = entry.target || entry.currentTarget || entry.target_value || entry.targetValue || null;

    const fingerprintMatch = fingerprint && entryFingerprint && String(entryFingerprint) === String(fingerprint);
    const purposeMatch = purpose && entryPurpose && String(entryPurpose) === String(purpose);
    const targetMatch = target && entryTarget && JSON.stringify(entryTarget) === JSON.stringify(target);

    if (fingerprintMatch || (purposeMatch && targetMatch)) {
      return entry;
    }
  }

  return null;
}

function buildQuestionFingerprint({
  purpose,
  targetKind = "general",
  targetValue = null,
  blockerKind = "general",
  blockerKey = "general",
  projectMeta = {},
} = {}) {
  return stableHash(
    JSON.stringify({
      purpose: String(purpose || "blocking_requirement"),
      targetKind: String(targetKind || "general"),
      targetValue: targetValue || null,
      blockerKind: String(blockerKind || "general"),
      blockerKey: String(blockerKey || "general"),
      framework: String(projectMeta?.framework || "unknown"),
      packageManager: String(projectMeta?.packageManager || "unknown"),
    }),
  );
}

function buildQuestionId({
  purpose,
  targetKind = "general",
  targetValue = null,
  blockerKind = "general",
  blockerKey = "general",
  projectMeta = {},
  agentMemory = {},
} = {}) {
  const fingerprint = buildQuestionFingerprint({
    purpose,
    targetKind,
    targetValue,
    blockerKind,
    blockerKey,
    projectMeta,
  });

  const existing = getExistingQuestionMatch(agentMemory, fingerprint, purpose, targetValue);
  if (existing?.question_id || existing?.questionId) {
    return {
      fingerprint,
      questionId: String(existing.question_id || existing.questionId),
    };
  }

  return {
    fingerprint,
    questionId: `q_${slugify(purpose)}_${slugify(targetKind)}_${fingerprint}`,
  };
}

function normalizeQuestionUi(questionUi = {}) {
  if (!questionUi || typeof questionUi !== "object") {
    return null;
  }

  const type = normalizeQuestionType(questionUi.type);
  if (!type) {
    return null;
  }

  const normalized = {
    type,
    question: String(questionUi.question || "").trim(),
    question_id: String(questionUi.question_id || questionUi.questionId || "").trim() || null,
    options: uniqueOptions(questionUi.options || []),
    allow_custom:
      questionUi.allow_custom === undefined
        ? type !== "confirmation"
        : Boolean(questionUi.allow_custom),
    required: questionUi.required === undefined ? true : Boolean(questionUi.required),
    current_step: Number.isInteger(questionUi.current_step) ? questionUi.current_step : 1,
    total_steps: Number.isInteger(questionUi.total_steps) ? questionUi.total_steps : 1,
    steps: Array.isArray(questionUi.steps) ? questionUi.steps : [],
  };

  if (type === "confirmation") {
    normalized.options = uniqueOptions(
      normalized.options.length > 0
        ? normalized.options
        : [
            { label: "Confirm", value: "confirm" },
            { label: "Cancel", value: "cancel" },
          ],
    );
    normalized.allow_custom = false;
  }

  return normalized;
}

function buildQuestionUiFromCandidate(candidate, projectSnapshot = {}, agentMemory = {}) {
  const targetKind = String(candidate?.targetKind || "general").trim() || "general";
  const targetValue = candidate?.targetValue || null;
  const blockerKind = String(candidate?.blockerKind || candidate?.kind || "general").trim() || "general";
  const purpose = String(candidate?.purpose || blockerKind || "blocking_requirement").trim() || "blocking_requirement";
  const projectMeta = projectSnapshot?.projectMeta || {};
  const existing = getExistingQuestionMatch(agentMemory, candidate?.fingerprint || null, purpose, targetValue);
  const reusedQuestionId = String(existing?.question_id || existing?.questionId || "").trim() || null;

  if (blockerKind === "destructive_confirmation") {
    return normalizeQuestionUi({
      type: "confirmation",
      question:
        candidate?.question ||
        "This request looks destructive. Do you want me to proceed with the removal?",
      question_id: reusedQuestionId,
      options: [
        { label: "Remove", value: "confirm" },
        { label: "Keep it", value: "cancel" },
      ],
      allow_custom: false,
      required: true,
    });
  }

  if (blockerKind === "asset_request") {
    return normalizeQuestionUi({
      type: "upload",
      question:
        candidate?.question ||
        "I need the replacement asset before I can continue. Can you upload it?",
      question_id: reusedQuestionId,
      required: true,
      allow_custom: false,
    });
  }

  if (["page", "section", "component"].includes(blockerKind)) {
    const options = getProjectChoices(projectSnapshot, blockerKind);
    if (options.length > 0) {
      return normalizeQuestionUi({
        type: blockerKind,
        question:
          candidate?.question ||
          `Which ${blockerKind} should I update?`,
        question_id: reusedQuestionId,
        options,
        allow_custom: false,
        required: true,
      });
    }

    return normalizeQuestionUi({
      type: "text",
      question:
        candidate?.question ||
        "I need one more detail about the target area before I can continue.",
      question_id: reusedQuestionId,
      required: true,
      allow_custom: true,
    });
  }

  if (blockerKind === "credential_configuration") {
    return normalizeQuestionUi({
      type: "text",
      question:
        candidate?.question ||
        "I need the secure configuration details before I can continue. What should I use?",
      question_id: reusedQuestionId,
      required: true,
      allow_custom: true,
    });
  }

  if (blockerKind === "single_select" || blockerKind === "multi_select") {
    const options = uniqueOptions(candidate?.options || []);
    if (options.length > 0) {
      return normalizeQuestionUi({
        type: blockerKind,
        question:
          candidate?.question ||
          "Please choose one of the available options.",
        question_id: reusedQuestionId,
        options,
        allow_custom: Boolean(candidate?.allowCustom),
        required: true,
      });
    }
  }

  return normalizeQuestionUi({
    type: "text",
    question:
      candidate?.question ||
      "I need one more detail before I can continue.",
    question_id: reusedQuestionId,
    required: true,
    allow_custom: true,
  });
}

function buildBlockingCandidates({
  classification = {},
  modelDecision = {},
  projectSnapshot = {},
  agentMemory = {},
}) {
  const candidates = [];
  const promptTarget = modelDecision?.target || {};
  const projectMeta = projectSnapshot?.projectMeta || {};
  const explicitCredentialSubjects = normalizeList(classification?.explicitCredentialSubjects || []);
  const hasExistingAuth = Boolean(classification?.hasExistingAuth);
  const hasExistingPayments = Boolean(classification?.hasExistingPayments);

  if (normalizeList(classification?.destructive || []).length > 0) {
    candidates.push({
      purpose: "destructive_confirmation",
      kind: "destructive_confirmation",
      blockerKind: "destructive_confirmation",
      targetKind: "general",
      targetValue: null,
      blockerKey: normalizeList(classification?.destructive || [])[0] || "destructive_change",
      question:
        "This request looks destructive. Do you want me to proceed with removing the existing functionality, or should I keep it and update it safely?",
    });
  }

  if (
    normalizeList(classification?.credentialRequired || []).length > 0 &&
    explicitCredentialSubjects.length === 0 &&
    !hasExistingAuth &&
    !hasExistingPayments
  ) {
    candidates.push({
      purpose: "credential_configuration",
      kind: "credential_configuration",
      blockerKind: "credential_configuration",
      targetKind: "general",
      targetValue: null,
      blockerKey: normalizeList(classification?.credentialRequired || [])[0] || "credential_configuration",
      question:
        "I need the secure configuration details before I can continue. What should I use?",
    });
  }

  if (normalizeList(classification?.assetRequired || []).length > 0) {
    candidates.push({
      purpose: "asset_request",
      kind: "asset_request",
      blockerKind: "asset_request",
      targetKind: "general",
      targetValue: null,
      blockerKey: normalizeList(classification?.assetRequired || [])[0] || "asset_request",
      question:
        "I need the replacement asset before I can continue. Can you upload it?",
    });
  }

  const snapshotPages = normalizeList(projectSnapshot?.pages);
  const snapshotComponents = normalizeList(projectSnapshot?.components);
  const explicitTarget = normalizeList([
    ...(promptTarget?.pages || []),
    ...(promptTarget?.sections || []),
    ...(promptTarget?.components || []),
  ]);

  if (Boolean(classification?.needsProjectInspection) && explicitTarget.length === 0) {
    if (snapshotPages.length > 1) {
      candidates.push({
        purpose: "page_target_selection",
        kind: "page",
        blockerKind: "page",
        targetKind: "page",
        targetValue: null,
        blockerKey: "page_target",
        question: "Which page should I update?",
      });
    } else if (snapshotComponents.length > 1) {
      candidates.push({
        purpose: "component_target_selection",
        kind: "component",
        blockerKind: "component",
        targetKind: "component",
        targetValue: null,
        blockerKey: "component_target",
        question: "Which component should I update?",
      });
    }
  }

  return candidates;
}

function buildQuestionUiFromCandidates(candidates = [], projectSnapshot = {}, agentMemory = {}) {
  const normalizedCandidates = candidates
    .map((candidate) => {
      const questionIdInfo = buildQuestionId({
        purpose: candidate?.purpose,
        targetKind: candidate?.targetKind,
        targetValue: candidate?.targetValue,
        blockerKind: candidate?.blockerKind,
        blockerKey: candidate?.blockerKey,
        projectMeta: projectSnapshot?.projectMeta || {},
        agentMemory,
      });

      return {
        ...candidate,
        fingerprint: questionIdInfo.fingerprint,
        question_id: questionIdInfo.questionId,
      };
    })
    .filter((candidate) => candidate.question_id);

  if (normalizedCandidates.length === 0) {
    return {
      questionUi: null,
      pendingQuestions: [],
    };
  }

  if (normalizedCandidates.length === 1) {
    const questionUi = buildQuestionUiFromCandidate(
      normalizedCandidates[0],
      projectSnapshot,
      agentMemory,
    );

    if (!questionUi) {
      return {
        questionUi: null,
        pendingQuestions: [],
      };
    }

    questionUi.question_id = normalizedCandidates[0].question_id;

    return {
      questionUi,
      pendingQuestions: [
        {
          question_id: normalizedCandidates[0].question_id,
          fingerprint: normalizedCandidates[0].fingerprint,
          purpose: normalizedCandidates[0].purpose,
          kind: normalizedCandidates[0].kind,
          targetKind: normalizedCandidates[0].targetKind,
          targetValue: normalizedCandidates[0].targetValue || null,
          question: questionUi.question,
          question_ui: questionUi,
          required: true,
          status: "pending",
        },
      ],
    };
  }

  const steps = normalizedCandidates.map((candidate) => {
    const questionUi = buildQuestionUiFromCandidate(candidate, projectSnapshot, agentMemory);
    const normalizedStepUi = questionUi || normalizeQuestionUi({
      type: "text",
      question: candidate.question || "Please provide the required detail.",
      question_id: candidate.question_id,
      required: true,
      allow_custom: true,
    });

    normalizedStepUi.question_id = candidate.question_id;

    return {
      ...normalizedStepUi,
      fingerprint: candidate.fingerprint,
      purpose: candidate.purpose,
      targetKind: candidate.targetKind,
      targetValue: candidate.targetValue || null,
    };
  });

  const combinedQuestionId = `q_stepper_${stableHash(JSON.stringify(steps.map((step) => step.question_id)))}`;

  return {
    questionUi: {
      type: "stepper",
      question: "I need a few independent details before I can continue.",
      question_id: combinedQuestionId,
      current_step: 1,
      total_steps: steps.length,
      steps,
      allow_custom: false,
      required: true,
    },
    pendingQuestions: steps.map((step) => ({
      question_id: step.question_id,
      fingerprint: step.fingerprint,
      purpose: step.purpose,
      kind: step.type,
      targetKind: step.targetKind,
      targetValue: step.targetValue || null,
      question: step.question,
      question_ui: {
        ...step,
        steps: [],
      },
      required: true,
      status: "pending",
    })),
  };
}

export function planCustomizationQuestion({
  prompt = "",
  modelDecision = {},
  classification = {},
  projectSnapshot = {},
  agentMemory = {},
  conversationHistory = [],
} = {}) {
  const normalizedDecision = summarizeRequirementDecision(classification, modelDecision);
  const promptText = String(prompt || "").trim();

  const modelBlocking = normalizeList([
    ...(normalizedDecision.blocking_items || []),
    ...(classification?.blockingItems || []),
  ]);
  const modelNonBlocking = normalizeList(normalizedDecision.non_blocking_items || []);
  const assumptions = normalizeList(normalizedDecision.safe_assumptions || []);

  const blockingCandidates = buildBlockingCandidates({
    classification,
    modelDecision,
    projectSnapshot,
    agentMemory,
  });

  const { questionUi, pendingQuestions } = buildQuestionUiFromCandidates(
    blockingCandidates,
    projectSnapshot,
    agentMemory,
  );

  const shouldAsk = Boolean(questionUi);
  const canExecute = !shouldAsk;
  const questionType =
    shouldAsk && questionUi
      ? normalizeQuestionType(questionUi.type)
      : normalizeQuestionType(modelDecision?.question_type || modelDecision?.questionType || null);

  const question =
    shouldAsk && questionUi
      ? String(questionUi.question || "").trim()
      : String(modelDecision?.reply || "").trim();

  const hasHistory = Array.isArray(conversationHistory) && conversationHistory.length > 0;
  const explicitTarget = normalizedDecision.target || modelDecision?.target || null;
  const projectPages = getProjectChoices(projectSnapshot, "page");
  const projectSections = getProjectChoices(projectSnapshot, "section");
  const projectComponents = getProjectChoices(projectSnapshot, "component");

  const normalizedQuestionUi = shouldAsk && questionUi ? questionUi : null;
  const questionUiType = normalizedQuestionUi?.type || null;

  const result = {
    shouldAsk,
    questionType,
    question,
    blockingItems: normalizeList([
      ...modelBlocking,
      ...blockingCandidates.map((candidate) => candidate.blockerKey || candidate.purpose || candidate.kind || ""),
    ]),
    nonBlockingItems: normalizeList(modelNonBlocking),
    assumptions,
    canExecute,
    questionUi: normalizedQuestionUi,
    projectInspectionRecommended: Boolean(classification?.needsProjectInspection),
    conversationTurns: hasHistory ? conversationHistory.length : 0,
    memoryHints: {
      confirmedRequirements: Array.isArray(agentMemory?.confirmedRequirements) ? agentMemory.confirmedRequirements.length : 0,
      pendingQuestions: Array.isArray(agentMemory?.pendingQuestions) ? agentMemory.pendingQuestions.length : 0,
    },
    projectSnapshotHint: {
      framework: projectSnapshot?.projectMeta?.framework || "unknown",
      packageManager: projectSnapshot?.projectMeta?.packageManager || "unknown",
      pages: projectPages.length,
      sections: projectSections.length,
      components: projectComponents.length,
    },
    pendingQuestions,
    questionUiType,
    target: explicitTarget,
    promptText,
  };

  console.log(`[QuestionPlanner DEBUG] A. Model Decision Summary:`, {
    intent: modelDecision?.intent || "unknown",
    reply: modelDecision?.reply || ""
  });
  console.log(`[QuestionPlanner DEBUG] B. Blocker list:`, result.blockingItems);
  console.log(`[QuestionPlanner DEBUG] C. Existing pending questions:`, (agentMemory?.pendingQuestions || []).map(q => q.question_id || q.questionId));
  console.log(`[QuestionPlanner DEBUG] D. Generated stable question IDs:`, result.pendingQuestions.map(q => q.question_id));
  console.log(`[QuestionPlanner DEBUG] E. Question type:`, result.questionType);
  console.log(`[QuestionPlanner DEBUG] F. Choices:`, {
    pages: projectPages.length,
    routes: projectPages.length,
    components: projectComponents.length,
    sections: projectSections.length,
    target: result.target
  });
  console.log(`[QuestionPlanner DEBUG] G. Stepper decision:`, {
    blockersBeforeDedupe: blockingCandidates.length,
    blockersAfterDedupe: result.pendingQuestions.length,
    stepperCreated: result.questionUiType === "stepper",
    stepQuestionIds: result.questionUiType === "stepper" ? (result.questionUi?.steps || []).map(s => s.question_id) : []
  });
  console.log(`[QuestionPlanner DEBUG] H. Final result:`, {
    canExecute: result.canExecute,
    questionUi: result.questionUi ? { type: result.questionUi.type, question_id: result.questionUi.question_id } : null,
    pendingQuestionsCount: result.pendingQuestions.length
  });

  return result;
}
