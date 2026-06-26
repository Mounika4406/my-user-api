import { BadRequestError } from '../utils/errors.js';

/**
 * Middleware factory to validate req.body against a Joi schema.
 * 
 * @param {Object} schema - Joi schema object.
 */
export function validateBody(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, { abortEarly: false });
    if (error) {
      const details = error.details.map(d => d.message);
      return next(new BadRequestError('Validation failed: invalid input data.', details));
    }
    req.body = value;
    next();
  };
}

/**
 * Middleware factory to validate req.params against a Joi schema.
 * 
 * @param {Object} schema - Joi schema object.
 */
export function validateParams(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.params, { abortEarly: false });
    if (error) {
      const details = error.details.map(d => d.message);
      return next(new BadRequestError('Validation failed: invalid path parameters.', details));
    }
    req.params = value;
    next();
  };
}
