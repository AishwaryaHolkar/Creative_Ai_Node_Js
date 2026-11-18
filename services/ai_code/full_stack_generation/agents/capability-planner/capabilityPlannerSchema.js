import Joi from "joi";

const implementationSchema = Joi.object({
  capability: Joi.string().required(),

  purpose: Joi.string().required(),

  implementation: Joi.object({
    type: Joi.string()
      .valid(
        "native",
        "platform_adapter",
        "external_service",
        "npm_package",
        "custom",
        "unsupported"
      )
      .required(),

    provider: Joi.string().allow(null).default(null),

    package_name: Joi.string().allow(null).default(null)
  }).required(),

  preview: Joi.object({
    mode: Joi.string().required(),

    enabled: Joi.boolean().required(),

    limitations: Joi.array()
      .items(Joi.string())
      .default([])
  }).required(),

  production: Joi.object({
    mode: Joi.string().required(),

    enabled: Joi.boolean().required(),

    credentials_required: Joi.boolean().required()
  }).required(),

  credential_requirements: Joi.array()
    .items(
      Joi.object({
        key: Joi.string().required(),

        purpose: Joi.string().required(),

        required: Joi.boolean().required(),

        sensitive: Joi.boolean().required()
      })
    )
    .default([]),

  context_resources: Joi.array()
    .items(Joi.string())
    .default([]),

  dependencies: Joi.array()
    .items(Joi.string())
    .default([]),

  documentation_references: Joi.array()
    .items(Joi.string())
    .default([]),

  implementation_notes: Joi.array()
    .items(Joi.string())
    .default([])
}).required();

export const capabilityResolutionSchema = Joi.object({
  resolved_capabilities: Joi.array()
    .items(implementationSchema)
    .required(),

  package_requirements: Joi.array()
    .items(
      Joi.object({
        name: Joi.string().required(),

        version: Joi.string().allow(null).default(null),

        purpose: Joi.string().required(),

        source: Joi.string().allow(null).default(null)
      })
    )
    .default([]),

  implementation_plan: Joi.array()
    .items(
      Joi.object({
        step: Joi.number().required(),

        capability: Joi.string().required(),

        description: Joi.string().required(),

        target: Joi.string()
          .valid(
            "backend",
            "frontend",
            "database",
            "infrastructure"
          )
          .required()
      })
    )
    .default([]),

  unresolved_capabilities: Joi.array()
    .items(
      Joi.object({
        capability: Joi.string().required(),

        reason: Joi.string().required(),

        alternatives: Joi.array()
          .items(Joi.string())
          .default([])
      })
    )
    .default([]),

  warnings: Joi.array()
    .items(Joi.string())
    .default([])
}).required();