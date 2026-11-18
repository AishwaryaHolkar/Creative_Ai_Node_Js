import Joi from "joi";

export const userValidators = {

  deployTemplate: Joi.object({
    body: Joi.object({
      publicInquiryId: Joi.string()
        .uuid({ version: "uuidv4" })
        .required(),

      publicTemplateId: Joi.string()
        .uuid({ version: "uuidv4" })
        .required(),

      deploymentDomainType: Joi.string()
        .valid("creativeai", "custom")
        .optional()
        .default("creativeai"),

      customDomain: Joi.string()
        .trim()
        .lowercase()
        .when("deploymentDomainType", {
          is: "custom",
          then: Joi.string()
            .pattern(
              /^(?=.{4,253}$)(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,63}$/i,
            )
            .required(),
          otherwise: Joi.optional().allow("", null),
        })
    })
  }),

  deleteTemplate: Joi.object({
    params: Joi.object({
      templateId: Joi.string()
        .uuid({ version: "uuidv4" })
        .required()
    })
  }),

  updateTemplate: Joi.object({
    body: Joi.object({
      name: Joi.string().min(3).max(100).required(),
      description: Joi.string().allow("", null)
    })
  })

};
