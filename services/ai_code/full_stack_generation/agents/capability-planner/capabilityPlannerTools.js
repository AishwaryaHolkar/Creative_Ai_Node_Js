export const capabilityPlannerTools = [
  {
    type: "function",
    name: "search_capabilities",
    description:
      "Search the Creative AI capability registry for existing supported implementations.",

    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Capability or functionality to search."
        }
      },
      required: ["query"],
      additionalProperties: false
    }
  },

  {
    type: "function",
    name: "get_capability_details",
    description:
      "Get full implementation details of an existing registry capability.",

    parameters: {
      type: "object",
      properties: {
        capability_id: {
          type: "string"
        }
      },
      required: ["capability_id"],
      additionalProperties: false
    }
  },

  {
    type: "function",
    name: "search_documentation",
    description:
      "Search official technical documentation for a capability or integration.",

    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string"
        }
      },
      required: ["query"],
      additionalProperties: false
    }
  },

  {
    type: "function",
    name: "search_packages",
    description:
      "Discover npm packages suitable for implementing a required capability.",

    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string"
        }
      },
      required: ["query"],
      additionalProperties: false
    }
  },

  {
    type: "function",
    name: "inspect_package_compatibility",
    description:
      "Check whether an npm package is compatible with the provided platform stack.",

    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string"
        },
        version: {
          type: "string"
        }
      },
      required: ["name"],
      additionalProperties: false
    }
  },

{
  type: "function",
  name: "resolve_implementation",
  description:
    "Resolve an implementation from the Creative AI capability registry.",

  strict: true,

  parameters: {
    type: "object",

    properties: {
      capability: {
        type: "string"
      },

      provider: {
        type: ["string", "null"]
      },

      package_name: {
        type: ["string", "null"]
      }
    },

    required: [
      "capability",
      "provider",
      "package_name"
    ],

    additionalProperties: false
  }
}
];