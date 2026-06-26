import Joi from 'joi';

// Schema for user creation
export const createUserSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).required().messages({
    'any.required': 'Name is required.',
    'string.empty': 'Name cannot be empty.',
    'string.min': 'Name must be at least 1 character long.',
    'string.max': 'Name cannot exceed 255 characters.'
  }),
  email: Joi.string().trim().email().required().messages({
    'any.required': 'Email is required.',
    'string.empty': 'Email cannot be empty.',
    'string.email': 'Email must be a valid email address.'
  })
});

// Schema for user updates (requires at least one field to be present)
export const updateUserSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).optional().messages({
    'string.empty': 'Name cannot be empty.',
    'string.min': 'Name must be at least 1 character long.',
    'string.max': 'Name cannot exceed 255 characters.'
  }),
  email: Joi.string().trim().email().optional().messages({
    'string.empty': 'Email cannot be empty.',
    'string.email': 'Email must be a valid email address.'
  })
}).min(1).messages({
  'object.min': 'At least one field (name or email) must be provided for update.'
});

// Schema for path parameters containing ID
export const userIdSchema = Joi.object({
  id: Joi.string().trim().min(1).required().messages({
    'any.required': 'User ID is required.',
    'string.empty': 'User ID cannot be empty.'
  })
});
