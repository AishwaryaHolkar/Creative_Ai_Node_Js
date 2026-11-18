# Generation Flow Notes

This note explains what changed in the AI project-generation flow, why it was changed, and how to think about future edits.

## Goal

Main problem:
- user asks for one focused experience
- pipeline was turning it into a marketing-style multi-page product
- output became overloaded with hero copy, CTAs, feature cards, and SaaS styling

Target behavior:
- user intent first
- AI should understand the request
- system should only validate and guard against obvious drift
- single immersive prompts should stay single and immersive

## Current Flow

1. `generateUXStructure`
2. `generatePageBlueprints`
3. `dataEngine`
4. `generateDesignSystem`
5. `generateFullPageCode`

Each stage now has a clearer responsibility.

## 1. `generateUXStructure`

What changed:
- added anti-page-bloat rules
- single interactive webpage prompts now prefer one main public page
- supporting pages like `Explore`, `About`, `Learn` are not invented unless the prompt clearly asks for them
- post-processing can collapse the result to a single `/` page for focused immersive prompts

Why:
- earlier the UX layer created too many pages
- then the real interactive experience got pushed into `/explore`
- `/` became a marketing wrapper instead of the main experience

How to think about future changes:
- if the user asks for one tool, one simulator, one explorer, or one focused interactive page, keep UX structure minimal
- only add extra pages when the prompt truly implies separate workflows

## 2. `generatePageBlueprints`

What changed:
- blueprint contract was simplified
- final output now focuses on:
  - `name`
  - `route`
  - `purpose`
  - `primaryAction`
  - `pageMode`
  - `layout`
  - `nav`
  - `components`
- component contract is now compact:
  - `id`
  - `type`
  - `role`
  - `data.source`
  - `data.entity`
  - `data.schema`
- removed output noise like `designIntent`, `layoutHints`, and `pageType`
- added stronger prompt rules:
  - do not force hero + features + CTA template
  - do not turn immersive prompts into marketing pages
  - if the prompt asks for a single interactive surface, keep it as one primary component
- `pageMode` is now hybrid:
  - AI suggests it
  - system validates and only overrides on strong contradictions

Why:
- earlier the blueprint stage still allowed template drift
- even when the component was correct, `pageMode` or extra sections could still go wrong
- removing low-value fields made downstream behavior cleaner

Important idea:
- `pageMode` is more useful than old `pageType`
- `pageMode` tells the renderer how the page should behave

Current useful `pageMode` values:
- `immersive`
- `marketing`
- `dashboard`
- `workflow`
- `data_driven`
- `utility`
- `auth`

Example:
- solar system explorer -> `immersive`
- checkout -> `workflow`
- admin table page -> `data_driven` or `dashboard`

## 3. `dataEngine`

What changed:
- data generation now follows the blueprint contract instead of inventing page meaning
- behavior is based on `component.data.source` and `component.data.schema`

Rules now:
- `generated` -> generate data
- `collection` -> use list-like data flow
- `none` -> skip
- `static_file` -> skip AI data generation
- `interactive_explorer` schema -> skip AI data generation

Why:
- interactive explorer pages should not be converted into fake cards or generic sample datasets
- some experiences need curated local data, not AI-generated list content

Important idea:
- `dataEngine` supports the page
- it should not redesign the page

## 4. `generateDesignSystem`

What changed:
- added minimal anti-drift logic for immersive/explorer/simulation prompts
- these prompts now avoid defaulting to `modern SaaS`
- immersive experiences prefer a calmer, scene-first visual system
- prompt now explicitly says:
  - avoid SaaS landing-page styling
  - avoid CTA-heavy startup visuals
  - keep the design suitable for a full-screen explorer with restrained chrome

Why:
- design system was often setting the whole project up for white SaaS cards, heavy nav, search bars, and marketing UI
- even if blueprint improved, bad style defaults still pushed the final UI in the wrong direction

Important idea:
- design system should match product personality
- a simulation/explorer should not look like a B2B landing page

## 5. `generateFullPageCode`

What changed:
- added special handling for immersive pages and `interactive_explorer` schema
- local/static datasets are now treated as valid for explorer-style pages
- prompt now tells the model to build:
  - one dominant interactive surface
  - local state-driven behavior
  - hover, zoom, pan, selection, overlays as behavior
- prompt also tells the model what not to do:
  - do not add fake marketing sections
  - do not force CTA/features/stats strips
  - do not add unnecessary canvas complexity

Why:
- final page generation was over-fulfilling broad signals and producing content-heavy layouts
- immersive pages need a focused implementation style, not a generalized landing page recipe

Important idea:
- for explorer/simulation pages, interaction is the product
- surrounding content should stay minimal unless the prompt explicitly asks for more

## Data Contract Summary

Use this mental model:

- `data.source = none`
  - no dataset needed
  - component is self-contained

- `data.source = generated`
  - AI/fallback can generate content

- `data.source = collection`
  - component expects list-like dataset items

- `data.source = static_file`
  - curated local file should be used

- `data.schema`
  - renderer hint, not database schema
  - examples:
    - `interactive_explorer`
    - `product_card`
    - `control_panel`
    - `info_panel`
    - `stat_tile`

## Ownership Model

This is the intended balance:

- AI:
  - understands user intent
  - proposes purpose, action, components, page mode, and structure

- System:
  - normalizes output
  - validates enums and contracts
  - overrides only when there is a strong contradiction
  - prevents obvious drift

Short version:
- AI decides semantics
- system guards consistency

## Biggest Lessons

1. Wrong UX structure causes downstream drift.
If the system creates extra pages, the main experience often gets moved away from `/`.

2. Wrong blueprint causes content overload.
If home becomes `marketing` with `hero + features`, page code will naturally become a landing page.

3. Wrong design system amplifies the problem.
If style defaults to `modern SaaS`, the page generator will fill the UI with cards, buttons, and structured promo content.

4. Final code generation usually over-fulfills upstream signals.
So upstream correctness matters more than trying to patch visual overload at the very end.

## Safe Future Editing Rules

When changing this flow later, keep these principles:

- Do not invent extra pages for single-experience prompts.
- Do not force marketing structure onto tools, simulations, or explorers.
- Do not let `dataEngine` decide page meaning.
- Do not use `designSystem` defaults that fight the product type.
- Do not add extra fields to the blueprint unless they materially improve rendering quality.
- Prefer small guardrails over big heuristic systems.

## Files Most Relevant To This Behavior

- [services/project-generation/generateUXStructure.js](/j:/creative%20ai/services/project-generation/generateUXStructure.js)
- [services/project-generation/generatePageBlueprints.js](/j:/creative%20ai/services/project-generation/generatePageBlueprints.js)
- [services/dataEngine.js](/j:/creative%20ai/services/dataEngine.js)
- [services/generateDesignSystem.js](/j:/creative%20ai/services/generateDesignSystem.js)
- [services/project-generation/generateFullPageCode.js](/j:/creative%20ai/services/project-generation/generateFullPageCode.js)

## One-Line Mental Model

The pipeline should build what the user asked for, not the nearest generic startup template.
