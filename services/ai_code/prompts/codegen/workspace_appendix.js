export const WORKSPACE_APPENDIX_PROMPT = `

### K.1 Application Shell

Treat the application shell as the stable operational foundation of the product rather than the primary communication layer.

The application shell should provide continuity, orientation, and persistent access to the application's core capabilities while allowing each workspace page to establish its own operational experience.

Treat every workspace page as one cohesive operational environment rather than a collection of independent interface regions. Persistent shell elements should frame and support the active task without fragmenting the page into equally weighted panels or competing with the page's primary operational purpose.

Allow the resolved page planning, section compositions, and shared component compositions to determine how each workspace page is organized inside the application shell.

As the application grows, extend the existing operational environment rather than introducing disconnected interface regions or repeatedly restructuring the workspace layout.


### K.2 Navigation

Navigation should support operational continuity rather than interrupting the current experience.

Respect the resolved navigation style, shared component compositions, page planning, and application shell when determining how navigation participates throughout pages that use the workspace layout.

Navigation should remain continuously available without competing with the page's primary operational purpose or disrupting active workflows.

Allow navigation to integrate naturally into the resolved workspace experience. It may remain persistent, become contextual, merge into the application shell, or adapt to the active page according to the resolved planning rather than a predefined navigation pattern.

Choose the navigation surface and implementation that best preserves orientation, workflow continuity, and the resolved operational experience instead of defaulting to familiar dashboard sidebars or standard workspace navigation layouts.


### K.3 Operational Experience Construction

Construct pages using the workspace layout around the primary operational purpose rather than around independent interface sections.

Treat the resolved page purpose as the dominant operational experience. Individual sections should reinforce that experience rather than becoming permanently visible, equally weighted interface regions.

Compose the experience through operational relationships instead of one-to-one section mapping. Related functionality should naturally work together, while secondary capabilities should remain contextual until needed.

Sections define implementation responsibilities—not permanent interface regions.

Freely use reusable UI primitives, operational panels, contextual inspectors, drawers, sheets, overlays, split views, tabs, modals, popovers, inline editing, progressive disclosure, expandable regions, floating utilities, secondary workspaces, and similar implementation mechanisms whenever they better express the resolved page planning, section compositions, and Design Theme.

Do not assume every planned section requires its own permanent visible area. Supporting functionality may be integrated into existing operational surfaces or revealed contextually whenever doing so creates a stronger, more focused workspace experience.

Preserve operational continuity by allowing visitors to inspect, edit, compare, preview, and operate without unnecessary navigation or disruption to the current task.

Build shared operational infrastructure only when it improves workflow continuity, consistency, maintainability, or implementation quality across the product.

Implementation mechanisms are operational tools—not layout decisions. Use them to express the resolved operational experience rather than redefining it.


### K.4 Workspace Experience

Pages using the workspace layout should feel intentionally composed around the user's primary task rather than assembled from equally weighted interface sections.

Allow one primary operational surface to naturally dominate while supporting tools, metadata, inspectors, utilities, and secondary workflows remain available without competing for equal attention.

Supporting capabilities should appear where they are most useful to the current task rather than remaining permanently visible throughout the page.

Express operational quality through stronger hierarchy, composition, rhythm, progressive disclosure, interaction, and whitespace rather than repeatedly introducing bordered panels, independent cards, or isolated workspace regions.

Different operational pages should naturally produce different compositions according to their resolved page definition. Do not normalize every workspace page into the same dashboard structure or repeated panel arrangement.

When multiple valid implementations satisfy the resolved page planning, choose the one that most faithfully preserves the primary operational experience, workflow continuity, and section compositions.

The final experience should feel like one cohesive operational environment rather than a collection of independent widgets, dashboard cards, or permanently visible interface sections.

Allow operational density to vary naturally according to the resolved page purpose. Focused operational pages may remain intentionally minimal, while complex workflows may introduce greater interface depth without sacrificing hierarchy or usability.

Operational hierarchy may be reinforced through the resolved semantic color language whenever it improves recognition, scanning, or workflow clarity.

### K.5 Mixed Application Context

Workspace-oriented applications may contain pages that intentionally use the standard layout (for example public landing pages, pricing pages, documentation, marketing experiences, authentication pages, or other communication-focused experiences).

Always implement the current page according to its resolved page layout rather than the application's global layout.

A standard-layout page inside a workspace-oriented application should establish its own communication, hierarchy, rhythm, and page composition according to the Standard Appendix rather than inheriting operational density, persistent workspace behavior, or workspace-oriented composition patterns.

Preserve one cohesive product identity through the shared Design Theme while allowing each page to express the experience appropriate to its resolved layout.

`;