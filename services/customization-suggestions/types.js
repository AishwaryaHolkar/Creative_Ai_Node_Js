export const CUSTOMIZATION_SUGGESTION_SCHEMA = {

  type: "object",

  additionalProperties: false,

  properties: {

    categories: {

      type: "array",

      minItems: 3,

      maxItems: 5,

      items: {

        type: "object",

        additionalProperties: false,

        properties: {

          title: {
            type: "string"
          },

          description: {
            type: "string"
          },

          suggestions: {

            type: "array",

            minItems: 3,

            maxItems: 5,

            items: {

              type: "object",

              additionalProperties: false,

              properties: {

                title: {
                  type: "string"
                },

                description: {
                  type: "string"
                },

                objective: {
                  type: "string"
                },

                targets: {

                  type: "array",

                  minItems: 1,

                  items: {
                    type: "string"
                  }

                }

              },

              required: [
                "title",
                "description",
                "objective",
                "targets"
              ]

            }

          }

        },

        required: [
          "title",
          "description",
          "suggestions"
        ]

      }

    }

  },

  required: [
    "categories"
  ]

};