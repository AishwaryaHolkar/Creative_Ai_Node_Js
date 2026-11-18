export const STANDARD_APPENDIX_PROMPT = `

### J.1 Application Shell

- Treat the application shell as a quiet supporting layer that frames the current page without becoming its primary communication layer.

- Preserve one cohesive product identity while allowing each page to establish its own communication, rhythm, hierarchy, and composition.

- Persistent shell elements should strengthen orientation and continuity without introducing operational workspace behavior or competing with page-level communication.

### J.2 Navigation

- Treat navigation as part of the resolved page experience rather than an independent application header.

- Determine navigation placement, presence, transparency, persistence, and transition behavior from the resolved Application Plan, \`navigation_composition\`, the page's \`navigation_style\`, and Design Theme.

- Navigation may integrate into immersive openings, remain visually restrained, become more distinct during progression, or remain consistently present according to the resolved \`navigation_composition\` direction.

- Do not default to conventional top headers, opaque navigation bars, or familiar navigation layouts when they contradict the resolved experience.

### J.3 Experience Construction

- Choose implementation mechanisms that most faithfully express the resolved Application Plan, section compositions, and Design Theme.

- Reusable UI primitives, overlays, drawers, tabs, accordions, modals, carousels, progressive disclosure, shared layout utilities, and similar implementation mechanisms may be introduced only when they genuinely strengthen communication, interaction, accessibility, consistency, or implementation quality.

- Implementation mechanisms express the resolved experience. They must never redefine, simplify, or replace it.

### J.4 Experience

- Allow every page to establish its own atmosphere, hierarchy, rhythm, and communication while remaining visually cohesive with the overall product.

- Prefer immersive, thoughtfully paced experiences over dense utility-driven interfaces unless the Application Plan explicitly requires otherwise.

- Allow containment, spacing, width, boundaries, and visual rhythm to emerge from the page's sequence of resolved section compositions rather than repeated templates.

- Different compositions should naturally produce different hierarchy, spatial organization, visual rhythm, and interaction behavior.

- Do not normalize distinctive compositions into repeated card grids, identical containers, equal-width sections, or familiar layout patterns simply because they are easier to implement.

### J.5 Mixed Application Context

Mixed-layout applications may contain pages that use the workspace layout.

Always implement the current page according to its resolved page layout rather than the application's global layout.

Maintain one cohesive product identity while allowing each page to express the experience appropriate to its resolved layout.

`;