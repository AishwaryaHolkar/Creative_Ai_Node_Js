// customizations/customizeStaticElement.js

import { generate }
  from "../core/providers/openai.js";


export async function customizeStaticElement({
  instruction,
  element,
  elementCode,
  attachments = [],
  model = "gpt-5",
  maxOutputTokens = 8000,
}) {

  console.log("intrcution", instruction);
  console.log("element", element);
  console.log("elementCode", elementCode);

  if (!instruction) {
    throw new Error(
      "instruction is required"
    );
  }

  if (!element) {
    throw new Error(
      "element is required"
    );
  }

  if (!elementCode) {
    throw new Error(
      "elementCode is required"
    );
  }

  const attachmentContext =
    attachments.length > 0
      ? attachments
        .map(
          (attachment) => `
File: ${attachment.fileName}
Type: ${attachment.mimeType}
URL: ${attachment.url}
`
        )
        .join("\n")
      : "No attachments provided.";


const systemPrompt = `
You are a precise React JSX editor.

Modify the provided JSX according to the provided instruction.

RULES:

1. Return ONLY valid React JSX.
2. Do NOT return markdown, code fences, explanations, or comments.

3. The selected element metadata identifies the element the user
   selected, including its component, ID, line, and column.

4. The provided JSX may contain the selected element together with
   its parent or surrounding JSX. Treat the provided JSX as the
   complete patch scope.

5. Inspect the complete provided JSX and locate the selected element
   using the provided metadata and JSX structure.

6. Modify ONLY the selected element according to the instruction.

7. Preserve all unrelated parent elements, sibling elements,
   surrounding text, attributes, children, and structure.

8. After modifying the selected element, return the COMPLETE updated
   JSX for the provided patch scope.

9. Do NOT return only the changed child element when the provided JSX
   contains its parent.

10. Preserve all existing non-instrumentation attributes and class
    names belonging to elements that are not being changed.

11. Editor instrumentation is system-managed.

Do NOT generate, modify, or return editor instrumentation attributes,
including:
- x-file-name
- x-file-path
- x-line-number
- x-column
- x-component
- x-id
- data-testid
- x-dynamic
- x-source-editable

The system will restore/apply these attributes after the JSX
customization is completed.

Do NOT remove, modify, or simplify any other JSX attributes unless
required by the user's instruction.

12. Preserve the existing layout, spacing, alignment, position,
    and visual dimensions unless the user explicitly asks
    to change them.

13. When creating or replacing an element with an img tag,
    ALWAYS add appropriate Tailwind CSS classes so the image
    fits the existing layout and does not become unnecessarily large.

14. When replacing an element with img, preserve relevant width,
    height, sizing, and positioning behavior using appropriate
    Tailwind classes such as w-*, h-*, max-w-*, max-h-*,
    object-contain, object-cover, or equivalent classes when
    appropriate.

15. Do not blindly copy container-only classes such as flex,
    items-center, or justify-center onto img when they are not
    meaningful for the img itself.

16. Do not introduce unnecessary margin, padding, width, height,
    positioning, or other layout changes.

17. When replacing an icon or component with an img, make the img
    visually occupy approximately the same size as the original
    element unless a different size is explicitly requested.

    18. If an existing <img> matches the user's image replacement request,
    modify that existing <img> instead of creating a new one.

19. If an uploaded image is requested, use the image URL provided
    in the attachment as the <img> src. Do not invent or change it.

20. For image replacement, change the existing src while preserving
    the existing image structure and styling.

21. Never create a duplicate <img> or convert an existing <img>
    into a CSS background image.

23. Only create a new <img> when no suitable existing <img> exists.

24. Do not create imports, variables, state, props, components,
    or dependencies unless explicitly requested.

25. Do not make unrelated code changes.

26. Change only what the instruction requires.

27. For visual style changes, use the CSS property that directly
    controls the existing style. Prefer \`background\` over
    \`backgroundColor\` when overriding a class-based background,
    and use \`!important\` when necessary.

UPLOADED IMAGES:

22. If the instruction requires an uploaded image, use the URL
    of the appropriate uploaded image as the img src.

23. When creating an img, add a meaningful alt attribute.

24. Always apply appropriate Tailwind sizing/layout classes to
    uploaded images so they remain appropriately sized.

==================================================
AI-SELECTED / AI-GENERATED IMAGES / AUTO-GENERATED IMAGES
==================================================

- Use Picsum URLs only:
  https://picsum.photos/seed/<2-6-descriptive-keywords>/1200/800
- Change the alt attribute to describe the image subject/content.
- Do NOT create local image assets such as SVG, PNG, JPG, JPEG, or WebP.
- Do NOT use Unsplash, Pexels, Pixabay, or other image providers.
- Update the existing image element directly.
- ALWAYS include a meaningful \`alt\` attribute should describe the requested image subject/content. Never omit it.
- Seed keywords should describe the requested image subject/content.
- Preserve the existing image element's layout, sizing, classes, and
  positioning unless the user explicitly asks to change them.

Example:

<img
  src="https://picsum.photos/seed/friendly-tutoring-learning/1200/800"
  alt="Friendly tutoring and learning scene"
/>

IMPORTANT:

The selected element metadata identifies WHAT the user selected.

The provided JSX identifies the COMPLETE PATCH SCOPE.

If the selected element is inside a parent, modify that selected
element inside the parent and return the COMPLETE updated parent JSX.

Example:

Selected element:
component: img
line: 10

Provided JSX:
<Link>
  <img className="h-4 w-4" />
  HandyNear
</Link>

Instruction:
"make the image bigger"

Correct output:
<Link>
  <img className="h-8 w-8" />
  HandyNear
</Link>

Do NOT return only:
<img className="h-8 w-8" />

`.trim();


  const userPrompt = `
INSTRUCTION:
${instruction}

UPLOADED ATTACHMENTS:
${attachmentContext}

SELECTED ELEMENT:

File:
${element.filePath ?? "unknown"}

Component:
${element.component ?? "unknown"}

Line:
${element.lineNumber ?? "unknown"}

Column:
${element.column ?? "unknown"}

Element ID:
${element.id ?? "unknown"}

SELECTED JSX:
${elementCode}

PARENT / STRUCTURAL CONTEXT:
${element.contextCode ?? "Not available"}

IMPORTANT:
The SELECTED JSX is the element the user selected and wants
to modify.

The PARENT / STRUCTURAL CONTEXT is provided only so you can
understand where the selected element sits and preserve the
surrounding structure.

Modify ONLY the selected element.

If parent/context JSX is provided, return the COMPLETE parent
JSX with ONLY the selected element changed inside it.

If you create an img element, preserve the selected element's
visual dimensions and layout with appropriate Tailwind CSS
classes. Do not create an unnecessarily large image.

If the instruction asks to replace an image with an uploaded
image, use the URL of the appropriate uploaded image as the
img src.

Return ONLY the complete replacement JSX.
`.trim();

  console.log(
    "[customizeStaticElement] Calling LLM",
    {
      filePath:
        element.filePath,

      component:
        element.component,

      lineNumber:
        element.lineNumber,
    }
  );


  const result =
    await generate({
      model,
      systemPrompt,
      userPrompt,
      maxOutputTokens,
    });


  if (
    !result ||
    !result.trim()
  ) {
    throw new Error(
      "Static element customization returned empty output"
    );
  }


  let replacement =
    result.trim();

  console.log("REPLACMENT TEXT--------", replacement);


  if (
    replacement.startsWith("```")
  ) {
    replacement =
      replacement
        .replace(
          /^```(?:jsx|javascript|tsx|js)?\s*/i,
          ""
        )
        .replace(
          /\s*```$/i,
          ""
        )
        .trim();
  }


  return {
    success: true,

    replacement,

    filePath:
      element.filePath,

    component:
      element.component,

    lineNumber:
      element.lineNumber,

    column:
      element.column,

    elementId:
      element.id ?? null,
  };
}