
import { designThemeCall } from "../../core/modelGateway.js";

function buildDesignThemeInput(analysis) {
  return {
    project_title: analysis.project_title,
    project_description: analysis.project_description,
    project_archetype: analysis.project_archetype,
    domain: analysis.domain,
    target_audience: analysis.target_audience,

    core_outcome: analysis.mvp_scope?.core_outcome,

    global_requirements: analysis.global_requirements || [],

    supporting_information: {
      business_focus:
        analysis.supporting_information?.business_focus,

      product_scope:
        analysis.supporting_information?.product_scope,
    },
  };
}

export async function designThemeStage({ analysis, config }) {
  if (!analysis || typeof analysis !== "object") {
    throw new Error(
      "Design theme stage requires valid analysis input."
    );
  }

  console.log("[Pipeline] Starting design theme stage...");

  const designInput = buildDesignThemeInput(analysis);

  const designTheme = await designThemeCall(designInput, {
    modelId: config?.modelId || "gpt-6-luna",
    provider: config?.provider || "openai",
  });

  if (!designTheme || typeof designTheme !== "object") {
    throw new Error(
      "Design theme generation returned an invalid result."
    );
  }

  console.log("[Pipeline] Design theme stage completed.");

  return designTheme;
}
