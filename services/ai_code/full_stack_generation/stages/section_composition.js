
import {
  sectionCompositionCall
} from "../../core/modelGateway.js";

/**
 * Prepare the context required by Section Composition Planner.
 */
function buildCompositionInput(analysis) {
  return {
    project_title: analysis.project_title,
    project_description: analysis.project_description,
    project_archetype: analysis.project_archetype,
    domain: analysis.domain,
    target_audience: analysis.target_audience,
    layout: analysis.layout,
    global_requirements: analysis.global_requirements || [],
    pages: analysis.pages || [],
    shared_components: analysis.shared_components || [],
  };
}

/**
 * Merge composition into the original analysis.
 * Original page and section structure remains the source of truth.
 */

function buildProjectSpec(analysis, composition) {
  return {
    ...analysis,

    // Take the complete pages array from Section Composition.
    pages: composition.pages,

    // Take navigation composition from Section Composition.
    navigation: composition.navigation,
  };
}


/**
 * Section Composition pipeline stage.
 *
 * Input:
 *   { analysis, designTheme }
 *
 * Output:
 *   { composition, projectSpec }
 */
export async function sectionCompositionStage({
  analysis,
  designTheme,
  config
}) {
  if (!analysis || typeof analysis !== "object") {
    throw new Error(
      "Section Composition stage requires valid analysis input."
    );
  }

  if (!designTheme || typeof designTheme !== "object") {
    throw new Error(
      "Section Composition stage requires a valid design theme."
    );
  }

  console.log(
    "[Pipeline] Starting Section Composition stage..."
  );

  const compositionInput = buildCompositionInput(analysis);

  const composition = await sectionCompositionCall(
    compositionInput,
    designTheme,
    config
  );

  if (!composition || typeof composition !== "object") {
    throw new Error(
      "Section Composition returned an invalid result."
    );
  }

  const projectSpec = buildProjectSpec(
    analysis,
    composition
  );

  console.log(
    "[Pipeline] Section Composition stage completed."
  );

  return {
    composition,
    projectSpec,
  };
}
