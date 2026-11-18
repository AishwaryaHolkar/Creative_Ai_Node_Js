export function applyKnownBuildFix({
  projectRoot,
  buildErrors,
}) {
  if (
    buildErrors.includes(
      "@import must precede all other statements"
    )
  ) {
    return {
      fixed: false,
      type: "css_import_order",
    };
  }

  if (
    buildErrors.includes(
      "lucide-react"
    )
  ) {
    return {
      fixed: false,
      type: "lucide_icon",
    };
  }

  if (
    buildErrors.includes(
      "react-router-dom"
    )
  ) {
    return {
      fixed: false,
      type: "router_import",
    };
  }

  return {
    fixed: false,
    type: null,
  };
}