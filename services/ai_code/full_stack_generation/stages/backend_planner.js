
import {
  backendPlannerRequirements,
} from "../../core/modelGateway.js";

export async function backendPlannerStage({ analysis, config }) {
  if (!analysis || typeof analysis !== "object") {
    throw new Error(
      "Backend Planner stage requires valid analysis input."
    );
  }

  console.log("[Pipeline] Starting Backend Planner stage...");

  const backendPlanner = await backendPlannerRequirements({
    fullStackAnalysis: analysis,
    config: {
      modelId: config?.modelId || "gpt-6-luna",
      provider: config?.provider || "openai",
    }
  });

  if (!backendPlanner || typeof backendPlanner !== "object") {
    throw new Error(
      "Backend Planner returned an invalid result."
    );
  }

  console.log("[Pipeline] Backend Planner stage completed.");

  return backendPlanner;
}
