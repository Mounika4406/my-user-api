import { Router } from 'express';
import { UserController } from '../controllers/UserController.js';
import { validateBody, validateParams } from '../middleware/validate.js';
import { createUserSchema, updateUserSchema, userIdSchema } from '../utils/validator.js';

const router = Router();
const controller = new UserController();

// POST /api/users - Create user profile
router.post('/users', validateBody(createUserSchema), controller.createUser);

// GET /api/users - List all user profiles
router.get('/users', controller.getAllUsers);

// GET /api/users/:id - Get user profile by ID
router.get('/users/:id', validateParams(userIdSchema), controller.getUserById);

// PUT /api/users/:id - Update user profile by ID
router.put(
  '/users/:id',
  validateParams(userIdSchema),
  validateBody(updateUserSchema),
  controller.updateUser
);

// DELETE /api/users/:id - Delete user profile by ID
router.delete('/users/:id', validateParams(userIdSchema), controller.deleteUser);

// GET /api/users/:id/enriched - Get user profile enriched with remote service data
router.get('/users/:id/enriched', validateParams(userIdSchema), controller.getUserEnriched);

export default router;
