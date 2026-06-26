import { v4 as uuidv4 } from 'uuid';
import { unitOfWorkFactory } from '../repositories/impl/MySQLUnitOfWork.js';
import { EnrichmentClient } from '../external/EnrichmentClient.js';
import { NotFoundError, ConflictError } from '../utils/errors.js';

export class UserService {
  /**
   * @param {Object} [uowFactory] - Factory for creating Unit of Work instances
   * @param {Object} [enrichmentClient] - Client for data enrichment calls
   */
  constructor(uowFactory = unitOfWorkFactory, enrichmentClient = new EnrichmentClient()) {
    this.uowFactory = uowFactory;
    this.enrichmentClient = enrichmentClient;
  }

  /**
   * Creates a new user profile inside a transaction scope.
   * Checks for email duplicate conflicts before saving.
   * 
   * @param {Object} userData - User fields (name, email).
   * @returns {Promise<Object>} The created user profile.
   */
  async createUser(userData) {
    const uow = this.uowFactory.create();
    await uow.startTransaction();
    try {
      const userRepo = uow.getUserRepository();
      
      // Check if user already exists with this email
      const existingUser = await userRepo.findByEmail(userData.email);
      if (existingUser) {
        throw new ConflictError('A user with this email already exists.');
      }

      const id = uuidv4();
      const user = await userRepo.create({
        id,
        name: userData.name,
        email: userData.email,
        registrationDate: new Date().toISOString()
      });

      await uow.commit();
      return user;
    } catch (error) {
      await uow.rollback();
      throw error;
    }
  }

  /**
   * Retrieves all users.
   * 
   * @returns {Promise<Array>}
   */
  async getAllUsers() {
    const uow = this.uowFactory.create();
    const userRepo = uow.getUserRepository();
    return userRepo.findAll();
  }

  /**
   * Retrieves a single user profile.
   * 
   * @param {string} id - User ID.
   * @returns {Promise<Object>} The user profile.
   */
  async getUserById(id) {
    const uow = this.uowFactory.create();
    const userRepo = uow.getUserRepository();
    const user = await userRepo.findById(id);
    
    if (!user) {
      throw new NotFoundError(`User with ID ${id} not found.`);
    }
    return user;
  }

  /**
   * Updates an existing user inside a transaction scope.
   * 
   * @param {string} id - User ID.
   * @param {Object} updates - Fields to update.
   * @returns {Promise<Object>} The updated user profile.
   */
  async updateUser(id, updates) {
    const uow = this.uowFactory.create();
    await uow.startTransaction();
    try {
      const userRepo = uow.getUserRepository();
      
      // Check if user exists
      const existingUser = await userRepo.findById(id);
      if (!existingUser) {
        throw new NotFoundError(`User with ID ${id} not found.`);
      }

      // Check email uniqueness if email is being changed
      if (updates.email && updates.email !== existingUser.email) {
        const emailConflict = await userRepo.findByEmail(updates.email);
        if (emailConflict) {
          throw new ConflictError('A user with this email already exists.');
        }
      }

      const updatedUser = await userRepo.update(id, updates);
      await uow.commit();
      return updatedUser;
    } catch (error) {
      await uow.rollback();
      throw error;
    }
  }

  /**
   * Deletes a user profile inside a transaction scope.
   * 
   * @param {string} id - User ID.
   */
  async deleteUser(id) {
    const uow = this.uowFactory.create();
    await uow.startTransaction();
    try {
      const userRepo = uow.getUserRepository();
      
      // Check if user exists
      const existingUser = await userRepo.findById(id);
      if (!existingUser) {
        throw new NotFoundError(`User with ID ${id} not found.`);
      }

      await userRepo.delete(id);
      await uow.commit();
    } catch (error) {
      await uow.rollback();
      throw error;
    }
  }

  /**
   * Retrieves a user profile enriched with external activity/loyalty data.
   * If enrichment fails or circuit trips, degrades gracefully with fallback properties.
   * 
   * @param {string} id - User ID.
   * @param {Object} [testOptions] - Optional configurations for testing.
   * @returns {Promise<Object>} Enriched user profile.
   */
  async getUserEnriched(id, testOptions = {}) {
    const uow = this.uowFactory.create();
    const userRepo = uow.getUserRepository();
    
    // Check if user exists first
    const user = await userRepo.findById(id);
    if (!user) {
      throw new NotFoundError(`User with ID ${id} not found.`);
    }

    // Call external service protected by Retry and Circuit Breaker
    const enrichment = await this.enrichmentClient.fetchEnrichmentData(id, testOptions);
    
    // Handle graceful degradation
    if (enrichment.enrichedDataStatus === 'unavailable') {
      return {
        ...user,
        enrichedDataStatus: 'unavailable',
        message: enrichment.message
      };
    }

    return {
      ...user,
      recentActivity: enrichment.recentActivity,
      loyaltyScore: enrichment.loyaltyScore
    };
  }
}
export default UserService;
