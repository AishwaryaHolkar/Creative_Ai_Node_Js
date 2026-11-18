import {
  getCustomizationPromptHistoryByInquiryId,
  parseCustomizationPromptAiResponse,
  updateCustomizationPromptStructuredState,
} from "../../../models/user.model.js";

const MEMORY_ARRAY_LIMIT = 12;

export function createDefaultAgentMemory() {
  return {
    confirmedRequirements: [],
    inferredRequirements: [],
    userDecisions: [],
    safeAssumptions: [],
    pendingQuestions: [],
    completedCustomizations: [],
    previousExecutionPlans: [],
    previousChangedFiles: [],
    previousBuildResults: [],
    previousErrors: [],
    currentRequest: null,
    currentTarget: null,
    lastCompletedAt: null,
  };
}

function toArray(value) {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function uniqueObjectsByKey(items, key = "id") {
  const seen = new Set();
  const result = [];

  for (const item of items || []) {
    const signature =
      item && typeof item === "object"
        ? String(item[key] || item.prompt || item.summary || JSON.stringify(item))
        : String(item || "");

    if (!signature || seen.has(signature)) {
      continue;
    }

    seen.add(signature);
    result.push(item);

    if (result.length >= MEMORY_ARRAY_LIMIT) {
      break;
    }
  }

  return result;
}

export function normalizeAgentMemory(memory = {}) {
  const base = createDefaultAgentMemory();

  return {
    ...base,
    ...memory,
    confirmedRequirements: uniqueObjectsByKey(toArray(memory.confirmedRequirements)),
    inferredRequirements: uniqueObjectsByKey(toArray(memory.inferredRequirements)),
    userDecisions: uniqueObjectsByKey(toArray(memory.userDecisions)),
    safeAssumptions: uniqueObjectsByKey(toArray(memory.safeAssumptions)),
    pendingQuestions: uniqueObjectsByKey(toArray(memory.pendingQuestions)),
    completedCustomizations: uniqueObjectsByKey(toArray(memory.completedCustomizations)),
    previousExecutionPlans: uniqueObjectsByKey(toArray(memory.previousExecutionPlans)),
    previousChangedFiles: uniqueObjectsByKey(toArray(memory.previousChangedFiles)),
    previousBuildResults: uniqueObjectsByKey(toArray(memory.previousBuildResults)),
    previousErrors: uniqueObjectsByKey(toArray(memory.previousErrors)),
  };
}

function extractStructuredState(row = {}) {
  const parsed = parseCustomizationPromptAiResponse(row?.ai_response);

  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed;
  }

  return {
    reply: typeof row?.ai_response === "string" ? row.ai_response : "",
  };
}

function appendIfPresent(target, source, fieldName) {
  const values = toArray(source?.[fieldName]);
  for (const value of values) {
    target.push(value);
  }
}

function mergeMemoryFromState(memory, state, row = {}) {
  const next = normalizeAgentMemory(memory);

  appendIfPresent(next.confirmedRequirements, state, "confirmed_requirements");
  appendIfPresent(next.confirmedRequirements, state, "confirmedRequirements");
  appendIfPresent(next.inferredRequirements, state, "inferred_requirements");
  appendIfPresent(next.inferredRequirements, state, "inferredRequirements");
  appendIfPresent(next.userDecisions, state, "user_decisions");
  appendIfPresent(next.userDecisions, state, "userDecisions");
  appendIfPresent(next.safeAssumptions, state, "safe_assumptions");
  appendIfPresent(next.safeAssumptions, state, "safeAssumptions");
  appendIfPresent(next.pendingQuestions, state, "pending_questions");
  appendIfPresent(next.pendingQuestions, state, "pendingQuestions");
  appendIfPresent(next.completedCustomizations, state, "completed_customizations");
  appendIfPresent(next.completedCustomizations, state, "completedCustomizations");
  appendIfPresent(next.previousExecutionPlans, state, "execution_plan");
  appendIfPresent(next.previousExecutionPlans, state, "execution_plan_history");
  appendIfPresent(next.previousExecutionPlans, state, "previousExecutionPlans");
  appendIfPresent(next.previousChangedFiles, state, "changed_files");
  appendIfPresent(next.previousChangedFiles, state, "changedFiles");
  appendIfPresent(next.previousBuildResults, state, "result_summary");
  appendIfPresent(next.previousBuildResults, state, "build_results");
  appendIfPresent(next.previousBuildResults, state, "previousBuildResults");
  appendIfPresent(next.previousErrors, state, "previousErrors");
  appendIfPresent(next.previousErrors, state, "error");

  const decision =
    state?.decision && typeof state.decision === "object"
      ? state.decision
      : state;

  const currentTarget =
    state?.target ||
    state?.current_target ||
    state?.currentTarget ||
    decision?.target ||
    null;

  const currentRequest =
    state?.current_request ||
    state?.currentRequest ||
    row?.prompt ||
    null;

  next.currentRequest = currentRequest || next.currentRequest || null;
  next.currentTarget = currentTarget || next.currentTarget || null;
  next.lastCompletedAt =
    state?.completed_at ||
    state?.completedAt ||
    row?.updated_at ||
    next.lastCompletedAt ||
    null;

  return normalizeAgentMemory(next);
}

export async function loadCustomizationAgentMemory({
  inquiryId,
  userId,
  historyRows = null,
} = {}) {
  let rows = Array.isArray(historyRows) ? historyRows : null;

  if (!rows && inquiryId && userId) {
    rows = await getCustomizationPromptHistoryByInquiryId(inquiryId, userId);
  }

  const orderedRows = Array.isArray(rows) ? [...rows].reverse() : [];
  let memory = createDefaultAgentMemory();

  for (const row of orderedRows) {
    const state = extractStructuredState(row);
    memory = mergeMemoryFromState(memory, state, row);
  }

  const finalMemory = normalizeAgentMemory(memory);

  console.log(`[AgentMemory DEBUG] A. Memory load:`, {
    inquiryId,
    historyRowCount: orderedRows.length,
    memoryStateSummary: {
      confirmedRequirements: finalMemory.confirmedRequirements.length,
      inferredRequirements: finalMemory.inferredRequirements.length,
      userDecisions: finalMemory.userDecisions.length,
      safeAssumptions: finalMemory.safeAssumptions.length,
      pendingQuestions: finalMemory.pendingQuestions.length,
      completedCustomizations: finalMemory.completedCustomizations.length
    }
  });

  return finalMemory;
}

export function mergeCustomizationAgentMemory(existingMemory = {}, structuredState = {}, row = {}) {
  return mergeMemoryFromState(existingMemory, structuredState, row);
}

export async function persistCustomizationAgentMemory({
  historyId,
  state = {},
  agentMemory = null,
} = {}) {
  if (!historyId) {
    return null;
  }

  const nextState = {
    ...state,
    agent_memory: agentMemory ? normalizeAgentMemory(agentMemory) : undefined,
  };

  console.log(`[AgentMemory DEBUG] E. Memory persistence:`, {
    historyId,
    successfullySaved: true
  });

  return updateCustomizationPromptStructuredState(historyId, nextState);
}

export function extractStructuredCustomizationState(row = {}) {
  return extractStructuredState(row);
}
