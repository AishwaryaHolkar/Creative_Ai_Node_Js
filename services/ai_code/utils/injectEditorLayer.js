import fs from "fs";
import path from "path";

/**
 * Injects the Creative AI visual editor runtime
 * into a generated React/Vite project.
 *
 * Flow:
 *
 * generated React project
 *        ↓
 * src/editor-runtime.js
 *        ↓
 * main.jsx / main.tsx import
 *        ↓
 * Vite build
 *        ↓
 * iframe preview
 *
 * @param {string} projectPath
 * @returns {Promise<object>}
 */
async function injectEditorLayer(projectPath) {
  if (!projectPath) {
    throw new Error("projectPath is required");
  }

  if (!fs.existsSync(projectPath)) {
    throw new Error(
      `Project directory not found: ${projectPath}`
    );
  }

  const srcPath = path.join(projectPath, "src");

  if (!fs.existsSync(srcPath)) {
    throw new Error(
      `src directory not found: ${srcPath}`
    );
  }

  /**
   * 1. Create editor runtime.
   */
  const runtimePath = path.join(
    srcPath,
    "editor-runtime.js"
  );

  const runtimeCode =
    createEditorRuntime();

  fs.writeFileSync(
    runtimePath,
    runtimeCode,
    "utf8"
  );

  /**
   * 2. Find React entry file.
   */
  const entryFile =
    findEntryFile(srcPath);

  if (!entryFile) {
    throw new Error(
      `React entry file not found inside: ${srcPath}`
    );
  }

  /**
   * 3. Inject runtime import.
   */
  const importResult =
    injectRuntimeImport(
      entryFile
    );

  return {
    success: true,
    projectPath,
    srcPath,
    runtimePath,
    entryFile,
    importAdded:
      importResult.added,
  };
}


/**
 * =========================================================
 * BROWSER EDITOR RUNTIME
 * =========================================================
 *
 * This entire string becomes:
 *
 * src/editor-runtime.js
 *
 * It runs INSIDE the generated React iframe.
 */
function createEditorRuntime() {
  return `/* =========================================================
 * Creative AI Editor Runtime
 *
 * Automatically injected into generated React projects.
 *
 * Responsibilities:
 *
 * - editor mode
 * - hover state
 * - selected state
 * - element labels
 * - edit action
 * - change prompt
 * - metadata extraction
 * - parent communication
 *
 * ========================================================= */

(function () {
  "use strict";

  /**
   * =========================================================
   * CONFIGURATION
   * =========================================================
   */

  var EDITABLE_SELECTOR =
    '[x-source-editable="true"]';

  var EDITOR_ATTRIBUTE =
    "data-creative-ai-editor";

  var MESSAGE_TOGGLE =
    "creative-ai-editor-toggle";

  var MESSAGE_HOVER =
    "creative-ai-element-hover";

  var MESSAGE_SELECT =
    "creative-ai-element-select";

  var MESSAGE_EDIT =
    "creative-ai-element-edit";

  var MESSAGE_READY =
    "creative-ai-editor-ready";


  /**
   * =========================================================
   * STATE
   * =========================================================
   */

  /*
   * Editor starts OFF.
   *
   * Angular controls this state.
   */
  var editorEnabled = false;

  /*
   * Temporary hover target.
   */
  var hoveredElement = null;

  /*
   * Persistent selected target.
   */
  var selectedElement = null;

  var selectedText = "";

  /*
   * Hover visual layer.
   */
  var hoverOverlay = null;

  /*
   * Selected visual layer.
   */
  var selectedOverlay = null;

  /*
   * Hover component/tag label.
   */
  var hoverLabel = null;

  /*
   * Selected component/tag label.
   */
  var selectedLabel = null;

  /*
   * Edit button belongs to the
   * currently hovered element.
   */
  var editButton = null;

  /*
   * Change prompt belongs to the
   * currently selected element.
   */
  var changePrompt = null;

  var promptInput = null;

  var promptButton = null;


  /**
   * =========================================================
   * DOM HELPERS
   * =========================================================
   */

  function createElement(tagName) {
    return document.createElement(
      tagName
    );
  }


  function markEditorElement(element) {
    element.setAttribute(
      EDITOR_ATTRIBUTE,
      "true"
    );

    return element;
  }


  function styleElement(
    element,
    styles
  ) {
    Object.keys(styles).forEach(
      function (key) {
        element.style[key] =
          styles[key];
      }
    );
  }


  /**
   * =========================================================
   * CREATE HOVER / SELECTED OVERLAYS
   * =========================================================
   */

  function createOverlays() {
    if (
      hoverOverlay &&
      selectedOverlay
    ) {
      return;
    }

    /**
     * -------------------------------------------------------
     * HOVER OVERLAY
     * -------------------------------------------------------
     */

    if (!hoverOverlay) {
      hoverOverlay =
        markEditorElement(
          createElement("div")
        );

      hoverOverlay.id =
        "__creative_ai_hover_overlay";

      styleElement(
        hoverOverlay,
        {
          position: "fixed",
          boxSizing: "border-box",
          pointerEvents: "none",
          zIndex: "2147483640",
          display: "none",

          border:
            "1px dashed rgba(37, 99, 235, 0.9)",

          background:
            "rgba(37, 99, 235, 0.035)",

          transition:
            "left 80ms ease, top 80ms ease, width 80ms ease, height 80ms ease",
        }
      );

      document.body.appendChild(
        hoverOverlay
      );
    }


    /**
     * -------------------------------------------------------
     * SELECTED OVERLAY
     * -------------------------------------------------------
     */

    if (!selectedOverlay) {
      selectedOverlay =
        markEditorElement(
          createElement("div")
        );

      selectedOverlay.id =
        "__creative_ai_selected_overlay";

      styleElement(
        selectedOverlay,
        {
          position: "fixed",
          boxSizing: "border-box",
          pointerEvents: "none",
          zIndex: "2147483639",
          display: "none",

          border:
            "2px solid rgba(15, 23, 42, 0.9)",

          background:
            "rgba(15, 23, 42, 0.035)",

          transition:
            "left 80ms ease, top 80ms ease, width 80ms ease, height 80ms ease",
        }
      );

      document.body.appendChild(
        selectedOverlay
      );
    }
  }


  /**
   * =========================================================
   * COMPONENT LABEL
   * =========================================================
   *
   * This is intentionally a simple Creative AI style.
   * It does not reproduce another product's UI.
   */

  function createComponentLabel(
    mode
  ) {
    var label =
      markEditorElement(
        createElement("div")
      );

    label.style.position =
      "fixed";

    label.style.zIndex =
      "2147483646";

    label.style.pointerEvents =
      "none";

    label.style.display =
      "none";

    label.style.boxSizing =
      "border-box";

    label.style.padding =
      "5px 8px";

    label.style.borderRadius =
      "5px";

    label.style.fontFamily =
      "Arial, sans-serif";

    label.style.fontSize =
      "11px";

    label.style.fontWeight =
      "600";

    label.style.lineHeight =
      "1";

    label.style.whiteSpace =
      "nowrap";

    label.style.display =
      "none";

    /**
     * Small visual marker.
     */
    var marker =
      createElement("span");

    marker.innerHTML =
      "◇";

    marker.style.marginRight =
      "5px";

    marker.style.fontSize =
      "12px";

    var text =
      createElement("span");

    label.appendChild(marker);

    label.appendChild(text);

    /**
     * Hover and selected states
     * intentionally have different
     * visual treatment.
     */
    if (mode === "selected") {
      label.style.background =
        "#0f172a";

      label.style.color =
        "#ffffff";
    } else {
      label.style.background =
        "#eff6ff";

      label.style.color =
        "#2563eb";

      label.style.border =
        "1px solid rgba(37, 99, 235, 0.25)";
    }

    label._textNode =
      text;

    document.body.appendChild(
      label
    );

    return label;
  }


  function createLabels() {
    if (!hoverLabel) {
      hoverLabel =
        createComponentLabel(
          "hover"
        );
    }

    if (!selectedLabel) {
      selectedLabel =
        createComponentLabel(
          "selected"
        );
    }
  }


  /**
   * =========================================================
   * EDIT BUTTON
   * =========================================================
   */

  function createEditButton() {
    if (editButton) {
      return;
    }

    editButton =
      markEditorElement(
        createElement("button")
      );

    editButton.id =
      "__creative_ai_edit_button";

    editButton.type =
      "button";

    editButton.innerText =
      "Edit";

    styleElement(
      editButton,
      {
        position: "fixed",
        zIndex: "2147483647",
        display: "none",
        pointerEvents: "auto",

        padding:
          "6px 11px",

        border:
          "1px solid rgba(15, 23, 42, 0.15)",

        borderRadius:
          "7px",

        background:
          "#ffffff",

        color:
          "#0f172a",

        fontFamily:
          "Arial, sans-serif",

        fontSize:
          "12px",

        fontWeight:
          "600",

        lineHeight:
          "1",

        cursor:
          "pointer",

        boxShadow:
          "0 4px 14px rgba(15, 23, 42, 0.16)",
      }
    );


    /**
     * Prevent generated app from
     * receiving editor button events.
     */
    editButton.addEventListener(
      "mousedown",
      function (event) {
        event.preventDefault();
        event.stopPropagation();
      },
      true
    );


    /**
     * Edit action.
     *
     * Important:
     *
     * Hover alone does NOT open prompt.
     *
     * Edit button click does.
     */
    editButton.addEventListener(
      "click",
      function (event) {
        event.preventDefault();
        event.stopPropagation();

        if (
          !selectedElement ||
          !isValidElement(
            selectedElement
          )
        ) {
          return;
        }

        updateSelectedVisuals();

        sendElementMessage(
          MESSAGE_SELECT,
          selectedElement
        );

        showChangePrompt(
          selectedElement
        );
      },
      true
    );


    document.body.appendChild(
      editButton
    );
  }


  /**
   * =========================================================
   * CHANGE PROMPT
   * =========================================================
   */

function createChangePrompt() {
  if (changePrompt) {
    return;
  }

  changePrompt =
    markEditorElement(
      createElement("div")
    );

  changePrompt.id =
    "__creative_ai_change_prompt";

  /**
   * Keep the prompt compact.
   *
   * Desktop:
   * 440px wide
   *
   * Mobile:
   * max-width automatically becomes
   * viewport width - 24px
   */
  styleElement(
    changePrompt,
    {
      position: "fixed",

      zIndex:
        "2147483647",

      display:
        "none",

      width:
        "440px",

      maxWidth:
        "calc(100vw - 24px)",

      minHeight:
        "48px",

      padding: "2px",

      boxSizing:
        "border-box",

      border:
        "1px solid rgba(15, 23, 42, 0.15)",

      borderRadius:
        "14px",

      background:
        "#ffffff",

      boxShadow:
        "0 10px 30px rgba(15, 23, 42, 0.18)",

      alignItems:
        "center",

      gap:
        "7px",
    }
  );


  /**
   * Input
   */
  promptInput =
    createElement("input");

  promptInput.type =
    "text";

  promptInput.placeholder =
    "Describe a change...";

  styleElement(
    promptInput,
    {
      flex:
        "1",

      minWidth:
        "0",

      background:
        "transparent",

      border:
        "0",

      outline:
        "none",

      color:
        "#0f172a",

      fontFamily:
        "Arial, sans-serif",

      fontSize:
        "14px",

      padding:
        "8px 5px",

      boxSizing:
        "border-box",
    }
  );


  /**
   * Submit button
   */
  promptButton =
    markEditorElement(
      createElement("button")
    );

  promptButton.type =
    "button";

  promptButton.innerHTML =
    "↑";

  styleElement(
    promptButton,
    {
      width:
        "34px",

      height:
        "34px",

      flexShrink:
        "0",

      border:
        "0",

      borderRadius:
        "10px",

      background:
        "#0f172a",

      color:
        "#ffffff",

      fontSize:
        "20px",

      lineHeight:
        "1",

      cursor:
        "pointer",

      display:
        "flex",

      alignItems:
        "center",

      justifyContent:
        "center",
    }
  );


  /**
   * Button mousedown
   */
  promptButton.addEventListener(
    "mousedown",
    function (event) {
      event.preventDefault();
      event.stopPropagation();
    },
    true
  );


  /**
   * Button click
   */
  promptButton.addEventListener(
    "click",
    function (event) {
      event.preventDefault();
      event.stopPropagation();

      submitChange();
    },
    true
  );


  /**
   * Enter submits.
   */
  promptInput.addEventListener(
    "keydown",
    function (event) {
      if (
        event.key === "Enter"
      ) {
        event.preventDefault();
        event.stopPropagation();

        submitChange();
      }

      if (
        event.key === "Escape"
      ) {
        event.preventDefault();
        event.stopPropagation();

        hideChangePrompt();
      }
    }
  );


  /**
   * Prevent clicks inside
   * prompt from reaching app.
   */
  promptInput.addEventListener(
    "mousedown",
    function (event) {
      event.stopPropagation();
    },
    true
  );


  changePrompt.appendChild(
    promptInput
  );

  changePrompt.appendChild(
    promptButton
  );

  document.body.appendChild(
    changePrompt
  );
}


  function getArrayContext(element) {
    if (!element) {
      return null;
    }

    /*
     * -------------------------------------------------------
     * FIRST: selected element se nearest x-array-property
     * -------------------------------------------------------
     *
     * Example:
     *
     * <Link x-array-var="featured" x-array-property="slug">
     *   <p x-array-property="name">
     *     {product.name}
     *   </p>
     * </Link>
     *
     * <p> select hone par "name" milna chahiye,
     * parent Link ka "slug" nahi.
     * -------------------------------------------------------
     */

    var propertyElement = element;

    while (
      propertyElement &&
      propertyElement instanceof Element
    ) {
      var arrayProperty =
        propertyElement.getAttribute(
          "x-array-property"
        );

      if (arrayProperty) {
        break;
      }

      propertyElement =
        propertyElement.parentElement;
    }

    /*
     * -------------------------------------------------------
     * SECOND: array context ke liye nearest x-array-var
     * -------------------------------------------------------
     */

    var contextElement = element;

    while (
      contextElement &&
      contextElement instanceof Element
    ) {
      var arrayVar =
        contextElement.getAttribute(
          "x-array-var"
        );

      if (arrayVar) {

        /*
         * Property selected element/nearest property
         * element se lo.
         *
         * Agar selected element ke subtree me property
         * nahi hai, fallback array-context element ki
         * property par karo.
         */

        var resolvedArrayProperty =
          propertyElement &&
          propertyElement.getAttribute(
            "x-array-property"
          );

        if (!resolvedArrayProperty) {
          resolvedArrayProperty =
            contextElement.getAttribute(
              "x-array-property"
            );
        }

        return {
          element:
            contextElement,

          arrayVar:
            arrayVar,

          arrayItemParam:
            contextElement.getAttribute(
              "x-array-item-param"
            ),

          arrayItemIndex:
            contextElement.getAttribute(
              "x-array-item-index"
            ),

          arrayItemKey:
            contextElement.getAttribute(
              "x-array-item-key"
            ),

          arrayPathIndices:
             contextElement.getAttribute(
               "x-array-path-indices"
            ),

            nestedProperty:
                contextElement.getAttribute(
              "x-nested-property"
            ),

          arrayProperty:
            resolvedArrayProperty,

          arrayRoot:
            contextElement.getAttribute(
              "x-array-root"
            ),

          sourceType:
            contextElement.getAttribute(
              "x-source-type"
            ),

          sourceFileAbs:
            contextElement.getAttribute(
              "x-source-file-abs"
            ),

          arrayLine:
            contextElement.getAttribute(
              "x-array-line"
            ),
        };
      }

      contextElement =
        contextElement.parentElement;
    }

    return null;
  }


  /**
   * =========================================================
   * METADATA
   * =========================================================
   */

  function getElementMetadata(element) {
    if (!element) {
      return null;
    }

    /*
     * -------------------------------------------------------
     * Element's own source identity
     * -------------------------------------------------------
     */

    var metadata = {
      id:
        element.getAttribute(
          "x-id"
        ),

      fileName:
        element.getAttribute(
          "x-file-name"
        ),

      filePath:
        element.getAttribute(
          "x-file-path"
        ),

      lineNumber:
        element.getAttribute(
          "x-line-number"
        ),

      column:
        element.getAttribute(
          "x-column"
        ),

      component:
        element.getAttribute(
          "x-component"
        ),

      dynamic:
        element.getAttribute(
          "x-dynamic"
        ),

      sourceEditable:
        element.getAttribute(
          "x-source-editable"
        ),

      selectedText: selectedText
    };


    var arrayContext =
      getArrayContext(
        element
      );


    if (arrayContext) {

      metadata.arrayVar =
        arrayContext.arrayVar;

      metadata.arrayItemParam =
        arrayContext.arrayItemParam;

      metadata.arrayRoot =
        arrayContext.arrayRoot;

      metadata.arrayItemIndex =
        arrayContext.arrayItemIndex;

      metadata.arrayItemKey =
        arrayContext.arrayItemKey;

      metadata.arrayProperty =
        arrayContext.arrayProperty;

      metadata.arrayPathIndices =
       arrayContext.arrayPathIndices;

      metadata.nestedProperty =
       arrayContext.nestedProperty;

      metadata.sourceType =
        arrayContext.sourceType;

      metadata.sourceFileAbs =
        arrayContext.sourceFileAbs;

      metadata.arrayLine =
        arrayContext.arrayLine;
    }

    return metadata;
  }


  function getComponentName(
    element
  ) {
    if (!element) {
      return "element";
    }

    return (
      element.getAttribute(
        "x-component"
      ) ||
      element.tagName.toLowerCase()
    );
  }


  /**
   * =========================================================
   * PARENT COMMUNICATION
   * =========================================================
   */

  function sendElementMessage(
    type,
    element
  ) {
    if (!window.parent) {
      return;
    }

    var metadata =
      getElementMetadata(
        element
      );

    if (!metadata) {
      return;
    }

    window.parent.postMessage(
      {
        type: type,
        element: metadata,
      },
      "*"
    );
  }


  function sendEditorMessage(
    type,
    payload
  ) {
    if (!window.parent) {
      return;
    }

    window.parent.postMessage(
      {
        type: type,
        ...payload,
      },
      "*"
    );
  }


  /**
   * =========================================================
   * ELEMENT VALIDATION
   * =========================================================
   */

  function isValidElement(
    element
  ) {
    if (!element) {
      return false;
    }

    if (
      !(element instanceof Element)
    ) {
      return false;
    }

    if (
      !element.isConnected
    ) {
      return false;
    }

    return true;
  }


  /**
   * =========================================================
   * FIND EDITABLE ELEMENT
   * =========================================================
   */

  function findEditableElement(
    target
  ) {
    if (
      !target ||
      !(target instanceof Element)
    ) {
      return null;
    }

    /**
     * Never select editor UI.
     */
    if (
      target.closest(
        "[" +
        EDITOR_ATTRIBUTE +
        "]"
      )
    ) {
      return null;
    }

    return target.closest(
      EDITABLE_SELECTOR
    );
  }


  /**
   * =========================================================
   * POSITION LABEL
   * =========================================================
   */

  function positionLabel(
    label,
    element
  ) {
    if (
      !label ||
      !isValidElement(element)
    ) {
      return;
    }

    var rect =
      element.getBoundingClientRect();

    if (
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      label.style.display =
        "none";

      return;
    }

    label._textNode.textContent =
      getComponentName(
        element
      );

    var labelRect =
      label.getBoundingClientRect();

    var left =
      rect.left;

    var top =
      rect.top -
      labelRect.height -
      5;

    /**
     * Keep label in viewport.
     */
    if (left < 5) {
      left = 5;
    }

    if (
      left +
      labelRect.width >
      window.innerWidth - 5
    ) {
      left =
        window.innerWidth -
        labelRect.width -
        5;
    }

    /**
     * If above viewport,
     * place it inside top edge.
     */
    if (top < 5) {
      top =
        rect.bottom + 5;
    }

    label.style.left =
      left + "px";

    label.style.top =
      top + "px";

    label.style.display =
      "block";
  }


  /**
   * =========================================================
   * UPDATE HOVER VISUALS
   * =========================================================
   */

  function updateHoverVisuals() {
    if (
      !hoveredElement ||
      !isValidElement(hoveredElement)
    ) {
      hideHoverVisuals();
      return;
    }

    createOverlays();
    createLabels();

    var rect =
      hoveredElement.getBoundingClientRect();

    if (
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      hideHoverVisuals();
      return;
    }

    /**
     * Hover outline
     */
    hoverOverlay.style.left =
      rect.left + "px";

    hoverOverlay.style.top =
      rect.top + "px";

    hoverOverlay.style.width =
      rect.width + "px";

    hoverOverlay.style.height =
      rect.height + "px";

    hoverOverlay.style.display =
      "block";

    /**
     * Hover label
     */
    positionLabel(
      hoverLabel,
      hoveredElement
    );

  }

  function positionEditButton(
    element
  ) {
    if (
      !element ||
      !isValidElement(element)
    ) {
      return;
    }

    createEditButton();

    /**
     * First show it so we can get
     * its actual rendered dimensions.
     */
    editButton.style.display =
      "block";

    var rect =
      element.getBoundingClientRect();

    var buttonRect =
      editButton.getBoundingClientRect();

    var buttonWidth =
      buttonRect.width;

    var buttonHeight =
      buttonRect.height;

    var gap = 6;

    /**
     * Preferred:
     *
     * top-right of element
     */
    var left =
      rect.right -
      buttonWidth;

    var top =
      rect.top -
      buttonHeight -
      gap;


    /**
     * If there is no space above,
     * DON'T automatically put it below.
     *
     * For header/NavLink elements this
     * causes the problem shown in your
     * screenshot.
     *
     * Instead put it INSIDE the top-right
     * area of the element.
     */
    if (top < 4) {
      top =
        rect.top + 4;
    }


    /**
     * Keep horizontally inside viewport.
     */
    if (left < 4) {
      left = 4;
    }

    if (
      left +
      buttonWidth >
      window.innerWidth - 4
    ) {
      left =
        window.innerWidth -
        buttonWidth -
        4;
    }


    /**
     * Keep vertically inside viewport.
     */
    if (
      top +
      buttonHeight >
      window.innerHeight - 4
    ) {
      top =
        window.innerHeight -
        buttonHeight -
        4;
    }

    editButton.style.left =
      left + "px";

    editButton.style.top =
      top + "px";

    editButton.style.display =
      "block";
  }


  /**
   * =========================================================
   * UPDATE SELECTED VISUALS
   * =========================================================
   */

  function updateSelectedVisuals() {
    if (
      !selectedElement ||
      !isValidElement(
        selectedElement
      )
    ) {
      hideSelectedVisuals();

      if (editButton) {
        editButton.style.display =
          "none";
      }

      return;
    }

    createOverlays();
    createLabels();

    var rect =
      selectedElement.getBoundingClientRect();

    if (
      rect.width <= 0 ||
      rect.height <= 0
    ) {
      hideSelectedVisuals();

      editButton.style.display =
        "none";

      return;
    }

    selectedOverlay.style.left =
      rect.left + "px";

    selectedOverlay.style.top =
      rect.top + "px";

    selectedOverlay.style.width =
      rect.width + "px";

    selectedOverlay.style.height =
      rect.height + "px";

    selectedOverlay.style.display =
      "block";

    positionLabel(
      selectedLabel,
      selectedElement
    );

  }


  /**
   * =========================================================
   * CHANGE PROMPT POSITION
   * =========================================================
   */

  function repositionChangePrompt() {
    if (
      !changePrompt ||
      changePrompt.style.display ===
      "none" ||
      !selectedElement ||
      !isValidElement(
        selectedElement
      )
    ) {
      return;
    }

    var rect =
      selectedElement.getBoundingClientRect();

    var promptWidth =
      Math.min(
        440,
        window.innerWidth - 24
      );

    var promptHeight =
      changePrompt.getBoundingClientRect()
        .height || 56;

    var gap = 12;

    var spaceBelow =
      window.innerHeight -
      rect.bottom;

    var spaceAbove =
      rect.top;

    var left =
      rect.left +
      rect.width / 2 -
      promptWidth / 2;

    var top;

    /**
     * Prefer below.
     */
    if (
      spaceBelow >=
      promptHeight + gap
    ) {
      top =
        rect.bottom + gap;
    }

    /**
     * Otherwise place above.
     */
    else if (
      spaceAbove >=
      promptHeight + gap
    ) {
      top =
        rect.top -
        promptHeight -
        gap;
    }

    /**
     * If neither side has enough
     * space, keep it inside viewport.
     */
    else {
      top = Math.max(
        12,
        Math.min(
          rect.bottom + gap,
          window.innerHeight -
          promptHeight -
          12
        )
      );
    }

    /**
     * Horizontal bounds.
     */
    if (left < 12) {
      left = 12;
    }

    if (
      left +
      promptWidth >
      window.innerWidth - 12
    ) {
      left =
        window.innerWidth -
        promptWidth -
        12;
    }

    changePrompt.style.left =
      left + "px";

    changePrompt.style.top =
      top + "px";
  }


  /**
   * =========================================================
   * HIDE HOVER
   * =========================================================
   */

  function hideHoverVisuals() {
    if (hoverOverlay) {
      hoverOverlay.style.display =
        "none";
    }

    if (hoverLabel) {
      hoverLabel.style.display =
        "none";
    }

    if (editButton) {
      editButton.style.display =
        "none";
    }
  }


  /**
   * =========================================================
   * HIDE SELECTED
   * =========================================================
   */

  function hideSelectedVisuals() {
    if (selectedOverlay) {
      selectedOverlay.style.display =
        "none";
    }

    if (selectedLabel) {
      selectedLabel.style.display =
        "none";
    }
  }


  /**
   * =========================================================
   * HIDE ALL EDITOR UI
   * =========================================================
   */

  function hideChangePrompt() {
    if (!changePrompt) {
      return;
    }

    changePrompt.style.display =
      "none";

    if (promptInput) {
      promptInput.value = "";
    }
  }


  function hideAllEditorUI() {
    hideHoverVisuals();
    hideSelectedVisuals();
    hideChangePrompt();
  }


  /**
   * =========================================================
   * SHOW CHANGE PROMPT
   * =========================================================
   */

  function showChangePrompt(
    element
  ) {
    if (
      !element ||
      !isValidElement(element)
    ) {
      return;
    }

    createChangePrompt();

    promptInput.value = "";

    changePrompt.style.display =
      "flex";

    repositionChangePrompt();

    /**
     * Focus after rendering.
     */
    setTimeout(
      function () {
        if (promptInput) {
          promptInput.focus();
        }
      },
      0
    );
  }


  /**
   * =========================================================
   * SUBMIT CHANGE
   * =========================================================
   */

function submitChange() {
  console.log(
    "[CreativeAI Editor] submitChange() called"
  );

  if (
    !editorEnabled ||
    !selectedElement ||
    !isValidElement(
      selectedElement
    ) ||
    !promptInput
  ) {
    console.log(
      "[CreativeAI Editor] Submit blocked",
      {
        editorEnabled: editorEnabled,
        hasSelectedElement:
          !!selectedElement,
        validSelectedElement:
          selectedElement
            ? isValidElement(selectedElement)
            : false,
        hasPromptInput:
          !!promptInput,
      }
    );

    return;
  }

  /**
   * User's actual input
   */
  var instruction =
    promptInput.value.trim();

  console.log(
    "[CreativeAI Editor] Instruction:",
    instruction
  );

  if (!instruction) {
    console.log(
      "[CreativeAI Editor] Empty instruction"
    );

    return;
  }

  /**
   * Selected element metadata
   */
  var metadata =
    getElementMetadata(
      selectedElement
    );

  metadata.selectedText =
  selectedElement.innerText?.trim() || "";

  console.log(
    "[CreativeAI Editor] Element metadata:",
    metadata
  );

  if (!metadata) {
    console.log(
      "[CreativeAI Editor] Metadata not found"
    );

    return;
  }

  /**
   * EXACT payload being sent to Angular
   */
  var payload = {
    type:
      MESSAGE_EDIT,

    element:
      metadata,

    instruction:
      instruction,
  };

  console.log(
    "[CreativeAI Editor] Sending MESSAGE_EDIT:",
    payload
  );

  console.log(
    "[CreativeAI Editor] Message type:",
    MESSAGE_EDIT
  );

  console.log(
    "[CreativeAI Editor] Sending to parent:",
    window.parent
  );

  /**
   * Tell Angular/backend that
   * user requested an edit.
   */
  window.parent.postMessage(
    payload,
    "*"
  );

  console.log(
    "[CreativeAI Editor] postMessage sent successfully"
  );

  /**
   * Keep selection visible,
   * but close prompt while request
   * is being processed.
   */
  hideChangePrompt();
}


  /**
   * =========================================================
   * HOVER DETECTION
   * =========================================================
   *
   * Pointer movement is used instead
   * of relying only on mouseover.
   *
   * This makes nested JSX elements
   * much more predictable.
   */

  function handlePointerMove(
    event
  ) {
    if (!editorEnabled) {
      return;
    }

    var target =
      document.elementFromPoint(
        event.clientX,
        event.clientY
      );

    if (
      !target ||
      !(target instanceof Element)
    ) {
      return;
    }

    /**
     * Ignore editor UI.
     */
    if (
      target.closest(
        "[" +
        EDITOR_ATTRIBUTE +
        "]"
      )
    ) {
      return;
    }

    var element =
      findEditableElement(
        target
      );

    if (!element) {
      if (hoveredElement) {
        hoveredElement =
          null;

        hideHoverVisuals();
      }

      return;
    }

    if (
      hoveredElement === element
    ) {
      updateHoverVisuals();
      return;
    }

    hoveredElement =
      element;

    updateHoverVisuals();

    sendElementMessage(
      MESSAGE_HOVER,
      element
    );
  }


  /**
   * =========================================================
   * CLICK / SELECT
   * =========================================================
   */

  function handleClick(
    event
  ) {
    if (!editorEnabled) {
      return;
    }

    var target =
      event.target;

    if (
      !target ||
      !(target instanceof Element)
    ) {
      return;
    }

    /**
     * Never intercept editor UI.
     */
    if (
      target.closest(
        "[" +
        EDITOR_ATTRIBUTE +
        "]"
      )
    ) {
      return;
    }

    var element =
      findEditableElement(
        target
      );

    /**
     * Click outside editable element.
     */
    if (!element) {
      selectedElement =
        null;

      hoveredElement =
        null;

      hideHoverVisuals();
      hideSelectedVisuals();
      hideChangePrompt();

      return;
    }

    /**
     * Editor owns this click.
     */
    event.preventDefault();
    event.stopPropagation();

    /**
     * -------------------------------------------------------
     * SELECT
     * -------------------------------------------------------
     */

    selectedElement =
      element;

    /**
     * IMPORTANT:
     *
     * Once clicked, it is no longer
     * considered a hover target.
     */
    hoveredElement =
      null;

    /**
     * Remove hover visuals immediately.
     */
    hideHoverVisuals();

    /**
     * Show persistent selected state.
     */
    updateSelectedVisuals();

    /**
     * Tell Angular.
     */
    sendElementMessage(
      MESSAGE_SELECT,
      selectedElement
    );

    // Open change prompt immediately
    // after selecting the element.
    showChangePrompt(
      selectedElement
    );
  }


  /**
   * =========================================================
   * MOUSE LEAVE
   * =========================================================
   */

  function handlePointerLeave() {
    if (!editorEnabled) {
      return;
    }

    hoveredElement =
      null;

    hideHoverVisuals();

    /**
     * Selected state remains.
     */
  }


  /**
   * =========================================================
   * SCROLL
   * =========================================================
   */

  function handleScroll() {
    if (!editorEnabled) {
      return;
    }

    if (
      hoveredElement &&
      isValidElement(
        hoveredElement
      )
    ) {
      updateHoverVisuals();
    }

    if (
      selectedElement &&
      isValidElement(
        selectedElement
      )
    ) {
      updateSelectedVisuals();
    }

    repositionChangePrompt();
  }


  /**
   * =========================================================
   * RESIZE
   * =========================================================
   */

  function handleResize() {
    if (!editorEnabled) {
      return;
    }

    if (
      hoveredElement &&
      isValidElement(
        hoveredElement
      )
    ) {
      updateHoverVisuals();
    }

    if (
      selectedElement &&
      isValidElement(
        selectedElement
      )
    ) {
      updateSelectedVisuals();
    }

    repositionChangePrompt();
  }


  /**
   * =========================================================
   * EDITOR MODE
   * =========================================================
   */

  function enableEditor() {
    editorEnabled = true;

    createOverlays();
    createLabels();
    createEditButton();
    createChangePrompt();
  }


  function disableEditor() {
    editorEnabled = false;

    hoveredElement =
      null;

    selectedElement =
      null;

    hideAllEditorUI();
  }


  /**
   * =========================================================
   * PARENT MESSAGE HANDLER
   * =========================================================
   *
   * Angular controls editor mode.
   *
   * Angular:
   *
   * iframe.contentWindow.postMessage(
   *   {
   *     type: "creative-ai-editor-toggle",
   *     enabled: true
   *   },
   *   "*"
   * );
   */

  function handleParentMessage(
    event
  ) {
    if (
      !event.data ||
      typeof event.data !==
      "object"
    ) {
      return;
    }

    if (
      event.data.type !==
      MESSAGE_TOGGLE
    ) {
      return;
    }

    var enabled =
      event.data.enabled === true;

    if (enabled) {
      enableEditor();
    } else {
      disableEditor();
    }
  }


  /**
   * =========================================================
   * INITIALIZATION
   * =========================================================
   */

  function initialize() {
    if (!document.body) {
      return;
    }

    /**
     * Create UI but keep it hidden.
     *
     * Editor starts OFF.
     */
    createOverlays();
    createLabels();
    createEditButton();
    createChangePrompt();

    /**
     * Tell Angular that runtime
     * has loaded successfully.
     */
    sendEditorMessage(
      MESSAGE_READY,
      {
        enabled:
          editorEnabled,
      }
    );
  }


  /**
   * =========================================================
   * EVENT LISTENERS
   * =========================================================
   */

  document.addEventListener(
    "pointermove",
    handlePointerMove,
    true
  );

  document.addEventListener(
  "mouseup",
  function () {
    if (!editorEnabled) {
      return;
    }

    var selection = window.getSelection();

    selectedText =
      selection
        ? selection.toString().trim()
        : "";
  },
  true
);

  document.addEventListener(
    "click",
    handleClick,
    true
  );

  document.addEventListener(
    "mouseleave",
    handlePointerLeave,
    true
  );

  window.addEventListener(
    "scroll",
    handleScroll,
    true
  );

  window.addEventListener(
    "resize",
    handleResize
  );

  window.addEventListener(
    "message",
    handleParentMessage
  );


  /**
   * =========================================================
   * START
   * =========================================================
   */

  if (
    document.readyState ===
    "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      initialize,
      {
        once: true,
      }
    );
  } else {
    initialize();
  }

})();
`;
}


/**
 * =========================================================
 * FIND REACT ENTRY FILE
 * =========================================================
 */

function findEntryFile(
  srcPath
) {
  const candidates = [
    "main.jsx",
    "main.js",
    "main.tsx",
    "main.ts",
  ];

  for (
    const fileName of candidates
  ) {
    const filePath =
      path.join(
        srcPath,
        fileName
      );

    if (
      fs.existsSync(filePath)
    ) {
      return filePath;
    }
  }


  /**
   * Fallback recursive search.
   */
  function search(
    directory
  ) {
    const entries =
      fs.readdirSync(
        directory,
        {
          withFileTypes: true,
        }
      );

    for (
      const entry of entries
    ) {
      const fullPath =
        path.join(
          directory,
          entry.name
        );

      if (
        entry.isDirectory()
      ) {
        if (
          entry.name ===
          "node_modules" ||
          entry.name ===
          "dist" ||
          entry.name ===
          ".git"
        ) {
          continue;
        }

        const result =
          search(fullPath);

        if (result) {
          return result;
        }

        continue;
      }

      if (
        entry.name ===
        "main.jsx" ||
        entry.name ===
        "main.js" ||
        entry.name ===
        "main.tsx" ||
        entry.name ===
        "main.ts"
      ) {
        return fullPath;
      }
    }

    return null;
  }

  return search(srcPath);
}


/**
 * =========================================================
 * INJECT RUNTIME IMPORT
 * =========================================================
 */

function injectRuntimeImport(
  filePath
) {
  const source =
    fs.readFileSync(
      filePath,
      "utf8"
    );

  /**
   * Don't inject twice.
   */
  const alreadyImported =
    /import\s+["']\.\/editor-runtime\.js["']\s*;?/
      .test(source);

  if (alreadyImported) {
    return {
      added: false,
    };
  }

  const runtimeImport =
    'import "./editor-runtime.js";';

  const updatedSource =
    runtimeImport +
    "\n\n" +
    source

  fs.writeFileSync(
    filePath,
    updatedSource,
    "utf8"
  );

  return {
    added: true,
  };
}


export {
  injectEditorLayer,
};