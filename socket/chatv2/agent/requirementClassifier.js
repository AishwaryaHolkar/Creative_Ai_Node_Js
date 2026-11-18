const SAFE_ASSUMPTION_PATTERNS = [
  /\bmodern\b/i,
  /\bpremium\b/i,
  /\bclean\b/i,
  /\bminimal\b/i,
  /\bsleek\b/i,
  /\belegant\b/i,
  /\bdark\b/i,
  /\blight\b/i,
  /\banimation(s)?\b/i,
  /\bresponsive\b/i,
  /\bpolish\b/i,
  /\brefine\b/i,
];

const BLOCKING_PATTERNS = [
  /\bdelete\b/i,
  /\bremove\b/i,
  /\bdrop\b/i,
  /\berase\b/i,
  /\bdestroy\b/i,
  /\buninstall\b/i,
  /\bwipe\b/i,
  /\boverwrite\b/i,
];

const CREDENTIAL_PATTERNS = [
  /\bstripe\b/i,
  /\bpaypal\b/i,
  /\brazorpay\b/i,
  /\bcheckout\b/i,
  /\bbilling\b/i,
  /\bsubscription\b/i,
  /\blogin\b/i,
  /\bsign\s*up\b/i,
  /\bsignup\b/i,
  /\bforgot password\b/i,
  /\boauth\b/i,
  /\bgoogle login\b/i,
  /\bapi key\b/i,
  /\bsecret\b/i,
  /\btoken\b/i,
  /\bwebhook\b/i,
];

const ASSET_PATTERNS = [
  /\bimage\b/i,
  /\bimages\b/i,
  /\bphoto\b/i,
  /\blogo\b/i,
  /\bbanner\b/i,
  /\billustration\b/i,
  /\basset\b/i,
  /\bupload\b/i,
  /\breplace (the )?image\b/i,
];

const FEATURE_PATTERNS = [
  /\bdashboard\b/i,
  /\bapi\b/i,
  /\bdatabase\b/i,
  /\bform\b/i,
  /\bnotification\b/i,
  /\bpayment\b/i,
  /\bauth\b/i,
  /\blogin\b/i,
  /\bsign ?up\b/i,
];

const IMPLEMENTATION_VERBS = /\b(add|implement|integrate|setup|set up|connect|enable|wire|configure|build|create|launch|ship)\b/i;

function dedupe(items = []) {
  const result = [];
  const seen = new Set();

  for (const item of items) {
    const value = String(item || "").trim();
    if (!value || seen.has(value)) {
      continue;
    }

    seen.add(value);
    result.push(value);
  }

  return result;
}

function normalizeSignalText(value = "") {
  let text = String(value || "").trim();

  if (!text) {
    return "";
  }

  const regexLiteral = text.match(/^\/(.+)\/[a-z]*$/i);
  if (regexLiteral) {
    text = regexLiteral[1];
  }

  if (text.includes("\\b") || text.includes("\\s") || text.includes("\\d")) {
    text = text
      .replace(/\\b/g, " ")
      .replace(/\\s\+/g, " ")
      .replace(/\\s\*/g, " ")
      .replace(/\\d\+/g, " ")
      .replace(/\\./g, ".");
  }

  text = text
    .replace(/[\\^$()[\]{}|]/g, " ")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function extractExplicitCredentialSubjects(text = "") {
  const value = String(text || "").trim();
  if (!value) {
    return [];
  }

  const genericTerms = new Set([
    "add",
    "implement",
    "integrate",
    "connect",
    "enable",
    "configure",
    "setup",
    "set",
    "up",
    "build",
    "create",
    "launch",
    "ship",
    "payment",
    "payments",
    "checkout",
    "billing",
    "subscription",
    "login",
    "sign",
    "signup",
    "sign-up",
    "sign-in",
    "auth",
    "authentication",
    "oauth",
    "provider",
    "providers",
    "account",
    "for",
    "with",
    "using",
    "the",
    "a",
    "an",
    "this",
    "that",
    "my",
    "our",
  ]);

  const words = value
    .split(/[\s,.;:!?/()]+/)
    .map((word) => word.trim())
    .filter(Boolean);

  const explicit = [];
  for (let i = 0; i < words.length; i += 1) {
    const current = words[i];
    const lower = current.toLowerCase();

    if (genericTerms.has(lower)) {
      continue;
    }

    const prev = words[i - 1]?.toLowerCase() || "";
    const next = words[i + 1]?.toLowerCase() || "";
    const isNearCredentialWord =
      CREDENTIAL_PATTERNS.some((pattern) => pattern.test(prev)) ||
      CREDENTIAL_PATTERNS.some((pattern) => pattern.test(next)) ||
      /login|signup|sign up|sign-in|checkout|billing|subscription|oauth|auth|payment/.test(`${prev} ${lower} ${next}`);

    if (isNearCredentialWord) {
      explicit.push(current.replace(/^[^\w-]+|[^\w-]+$/g, ""));
    }
  }

  return dedupe(explicit.filter(Boolean));
}

function matches(patterns, text) {
  return patterns.filter((pattern) => pattern.test(text));
}

function summarizeSignalList(items = []) {
  return dedupe(items.map((item) => normalizeSignalText(item))).map((item) => ({
    label: item,
    reason: item,
  }));
}

function hasImplementationIntent(text) {
  return IMPLEMENTATION_VERBS.test(text);
}

function hasProjectIndicator(projectSnapshot = {}, predicate) {
  const source = [
    ...(projectSnapshot?.routes || []),
    ...(projectSnapshot?.pages || []),
    ...(projectSnapshot?.components || []),
    ...(projectSnapshot?.services || []),
    ...(projectSnapshot?.hooks || []),
    ...(projectSnapshot?.assets || []),
    ...(projectSnapshot?.integrations?.authentication?.signals || []),
    ...(projectSnapshot?.integrations?.payments?.signals || []),
    ...(projectSnapshot?.integrations?.apis || []),
  ];

  return source.some((value) => predicate(String(value || "").toLowerCase()));
}

export function classifyCustomizationRequirement({
  prompt = "",
  modelDecision = {},
  projectSnapshot = {},
  agentMemory = {},
  conversationHistory = [],
} = {}) {
  const promptText = String(prompt || "").trim();
  const lowerPrompt = promptText.toLowerCase();

  const safeAssumptionMatches = matches(SAFE_ASSUMPTION_PATTERNS, promptText);
  const blockingMatches = matches(BLOCKING_PATTERNS, promptText);
  const credentialMatches = matches(CREDENTIAL_PATTERNS, promptText);
  const assetMatches = matches(ASSET_PATTERNS, promptText);
  const featureMatches = matches(FEATURE_PATTERNS, promptText);
  const implementationIntent = hasImplementationIntent(promptText);
  const explicitCredentialSubjects = extractExplicitCredentialSubjects(promptText);

  const modelBlocking = dedupe(
    [
      ...(modelDecision?.blocking_items || []),
      ...(modelDecision?.blockingItems || []),
    ].map((item) => String(item || "").trim()),
  );
  const modelSafeAssumptions = dedupe(
    [
      ...(modelDecision?.safe_assumptions || []),
      ...(modelDecision?.safeAssumptions || []),
    ].map((item) => String(item || "").trim()),
  );
  const modelNonBlocking = dedupe(
    [
      ...(modelDecision?.non_blocking_items || []),
      ...(modelDecision?.nonBlockingItems || []),
    ].map((item) => String(item || "").trim()),
  );

  const requiresInspection =
    Boolean(modelDecision?.needs_project_inspection) ||
    Boolean(modelDecision?.needsProjectInspection) ||
    featureMatches.length > 0 ||
    /inspect|scan|check what exists|already exists/i.test(promptText);

  const hasExistingAuth = Boolean(projectSnapshot?.integrations?.authentication?.detected);
  const hasExistingPayments = Boolean(projectSnapshot?.integrations?.payments?.detected);

  const credentialRequiredItems = [];
  if (credentialMatches.length > 0 && implementationIntent) {
    credentialRequiredItems.push(
      ...summarizeSignalList(credentialMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item))),
    );
  }

  const assetRequiredItems = [];
  if (assetMatches.length > 0 && (implementationIntent || /replace|update|swap|change/i.test(promptText))) {
    assetRequiredItems.push(
      ...summarizeSignalList(assetMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item))),
    );
  }

  const destructiveItems = [];
  if (blockingMatches.length > 0) {
    destructiveItems.push(
      ...summarizeSignalList(blockingMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item))),
    );
  }

  const projectInspectionItems = [];
  if (requiresInspection) {
    projectInspectionItems.push({
      label: "project_inspection_required",
      reason: "The request benefits from checking the actual project structure before execution.",
    });
  }

  const safeAssumptions = dedupe([
    ...modelSafeAssumptions,
    ...safeAssumptionMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item)),
  ]);

  const blockingItems = dedupe([
    ...modelBlocking,
    ...blockingMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item)),
  ]);

  const nonBlockingItems = dedupe([
    ...modelNonBlocking,
    ...safeAssumptions,
    ...featureMatches.map((item) => normalizeSignalText(item?.source || item?.label || item?.reason || item)),
  ]);

  const credentialSignals = credentialRequiredItems.map((item) => item.label);
  const assetSignals = assetRequiredItems.map((item) => item.label);
  const destructiveSignals = destructiveItems.map((item) => item.label);
  const projectInspectionSignals = projectInspectionItems.map((item) => item.label);

  const hasBlockingAction =
    destructiveSignals.length > 0 ||
    (credentialSignals.length > 0 && !hasExistingAuth && !hasExistingPayments && implementationIntent && explicitCredentialSubjects.length === 0) ||
    (assetSignals.length > 0 && !/upload|attached|attached file|provided/i.test(lowerPrompt));

  const canExecute = !hasBlockingAction && String(modelDecision?.intent || "customization") === "customization";

  const result = {
    intent: String(modelDecision?.intent || "customization"),
    canExecute,
    needsProjectInspection: requiresInspection,
    blockingItems,
    nonBlockingItems,
    safeAssumptions,
    explicitCredentialSubjects,
    credentialRequired: credentialSignals,
    assetRequired: assetSignals,
    destructive: destructiveSignals,
    unsupported: dedupe([
      ...(modelDecision?.unsupported_items || []),
      ...(modelDecision?.unsupportedItems || []),
    ].map((item) => String(item || "").trim())),
    projectInspectionRequired: projectInspectionSignals,
    hasExistingAuth,
    hasExistingPayments,
    conversationTurns: Array.isArray(conversationHistory) ? conversationHistory.length : 0,
    memoryHints: {
      confirmedRequirements: Array.isArray(agentMemory?.confirmedRequirements) ? agentMemory.confirmedRequirements.length : 0,
      pendingQuestions: Array.isArray(agentMemory?.pendingQuestions) ? agentMemory.pendingQuestions.length : 0,
    },
  };

  console.log(`[RequirementClassifier DEBUG]`, {
    intent: result.intent,
    blockingItems: result.blockingItems,
    nonBlockingItems: result.nonBlockingItems,
    safeAssumptions: result.safeAssumptions,
    destructive: result.destructive,
    assetRequired: result.assetRequired,
    projectInspectionRequired: result.projectInspectionRequired,
    explicitCredentialSubjects: result.explicitCredentialSubjects,
    canExecute: result.canExecute
  });

  return result;
}

export function summarizeRequirementDecision(classification = {}, modelDecision = {}) {
  return {
    intent: String(modelDecision?.intent || classification?.intent || "customization"),
    can_execute: Boolean(classification?.canExecute),
    needs_project_inspection: Boolean(classification?.needsProjectInspection),
    blocking_items: dedupe([...(classification?.blockingItems || []), ...(classification?.destructive || [])]),
    non_blocking_items: dedupe(classification?.nonBlockingItems || []),
    safe_assumptions: dedupe(classification?.safeAssumptions || []),
    question_type: modelDecision?.question_type || modelDecision?.questionType || null,
    execution_plan: Array.isArray(modelDecision?.execution_plan)
      ? modelDecision.execution_plan
      : Array.isArray(modelDecision?.executionPlan)
        ? modelDecision.executionPlan
        : [],
    target: modelDecision?.target || null,
    changed_scope: modelDecision?.changed_scope || modelDecision?.changedScope || null,
  };
}
