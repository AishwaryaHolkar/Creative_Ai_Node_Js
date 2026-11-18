export const validate = (schema) => {
    return (req, res, next) => {
      const data = {
        body: req.body,
        params: req.params,
        query: req.query
      };
  
      const { error, value } = schema.validate(data, {
        abortEarly: true,
        stripUnknown: true
      });
  
      if (error) {
        return res.status(400).json({
          success: false,
          message: error.details[0].message
        });
      }
  
      req.body = value.body;
      req.params = value.params;
      req.query = value.query;
  
      next();
    };
  };