import { UserService } from '../services/UserService.js';

export class UserController {
  /**
   * @param {Object} [userService] - Injected user service instance.
   */
  constructor(userService = new UserService()) {
    this.userService = userService;
  }

  /**
   * Creates a user profile. Returns 201 on success.
   */
  createUser = async (req, res, next) => {
    try {
      const user = await this.userService.createUser(req.body);
      return res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves all user profiles. Returns 200.
   */
  getAllUsers = async (req, res, next) => {
    try {
      const users = await this.userService.getAllUsers();
      return res.status(200).json(users);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves a user profile by ID. Returns 200 or 404.
   */
  getUserById = async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = await this.userService.getUserById(id);
      return res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Updates an existing user profile. Returns 200.
   */
  updateUser = async (req, res, next) => {
    try {
      const { id } = req.params;
      const user = await this.userService.updateUser(id, req.body);
      return res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };

  /**
   * Deletes a user profile. Returns 204 on success.
   */
  deleteUser = async (req, res, next) => {
    try {
      const { id } = req.params;
      await this.userService.deleteUser(id);
      return res.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  /**
   * Retrieves a user profile enriched with external data.
   * Gracefully degrades to basic profile if the remote service is unavailable.
   */
  getUserEnriched = async (req, res, next) => {
    try {
      const { id } = req.params;
      
      // Extract optional testing overrides to dynamically control mock service behavior
      const testOptions = { headers: {} };
      
      if (req.headers['x-mock-failure-rate'] !== undefined) {
        testOptions.failureRate = parseFloat(req.headers['x-mock-failure-rate']);
        testOptions.headers['x-mock-failure-rate'] = req.headers['x-mock-failure-rate'];
      }
      if (req.headers['x-mock-delay-ms'] !== undefined) {
        testOptions.delayMs = parseInt(req.headers['x-mock-delay-ms'], 10);
        testOptions.headers['x-mock-delay-ms'] = req.headers['x-mock-delay-ms'];
      }
      
      if (req.query.failureRate !== undefined) {
        testOptions.failureRate = parseFloat(req.query.failureRate);
      }
      if (req.query.delayMs !== undefined) {
        testOptions.delayMs = parseInt(req.query.delayMs, 10);
      }

      const user = await this.userService.getUserEnriched(id, testOptions);
      return res.status(200).json(user);
    } catch (error) {
      next(error);
    }
  };
}

export default UserController;
