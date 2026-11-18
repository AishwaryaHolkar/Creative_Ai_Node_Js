import {
  runCapabilityPlannerModel
} from "./capabilityPlannerModel.js";

import {
  CAPABILITY_PLANNER_SYSTEM_PROMPT
} from "./capabilityPlannerPrompt.js";

export async function capabilityPlannerAgent({
  analysis,
  platformContext,
  model = "gpt-5.6-luna"
}) {
  if (!analysis) {
    throw new Error(
      "Capability Planner requires Analyzer output."
    );
  }

  if (!platformContext) {
    throw new Error(
      "Capability Planner requires platform context."
    );
  }

  console.log("[Capability Agent] Starting...");

  const result = await runCapabilityPlannerModel({
    systemPrompt: CAPABILITY_PLANNER_SYSTEM_PROMPT,

    userPrompt: JSON.stringify({
      task: "Resolve all required application capabilities.",
      analyzer_output: analysis,
      platform_context: platformContext
    }),

    model
  });

  console.log("[Capability Agent] Completed.", {
    resolved: result.resolved_capabilities.length,
    unresolved: result.unresolved_capabilities.length,
    packages: result.package_requirements.length
  });

  return result;
}