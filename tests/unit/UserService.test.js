import { jest } from '@jest/globals';
import { UserService } from '../../src/services/UserService.js';
import { NotFoundError, ConflictError } from '../../src/utils/errors.js';

describe('UserService Business Logic', () => {
  let mockUserRepo;
  let mockUow;
  let mockUowFactory;
  let mockEnrichmentClient;
  let userService;

  beforeEach(() => {
    mockUserRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findByEmail: jest.fn(),
      findAll: jest.fn()
    };

    mockUow = {
      startTransaction: jest.fn(),
      commit: jest.fn(),
      rollback: jest.fn(),
      getUserRepository: jest.fn().mockReturnValue(mockUserRepo)
    };

    mockUowFactory = {
      create: jest.fn().mockReturnValue(mockUow)
    };

    mockEnrichmentClient = {
      fetchEnrichmentData: jest.fn()
    };

    userService = new UserService(mockUowFactory, mockEnrichmentClient);
  });

  describe('createUser', () => {
    it('should create a user when email is unique, committing the transaction', async () => {
      const userData = { name: 'Jane Doe', email: 'jane@example.com' };
      mockUserRepo.findByEmail.mockResolvedValue(null);
      mockUserRepo.create.mockImplementation((u) => Promise.resolve({ 
        ...u, 
        registrationDate: '2026-06-26T10:00:00.000Z' 
      }));

      const result = await userService.createUser(userData);

      expect(result.name).toBe(userData.name);
      expect(result.email).toBe(userData.email);
      expect(result.id).toBeDefined();
      expect(mockUow.startTransaction).toHaveBeenCalledTimes(1);
      expect(mockUow.commit).toHaveBeenCalledTimes(1);
      expect(mockUow.rollback).not.toHaveBeenCalled();
    });

    it('should throw ConflictError and rollback when email is already taken', async () => {
      const userData = { name: 'Jane Doe', email: 'jane@example.com' };
      mockUserRepo.findByEmail.mockResolvedValue({ id: 'some-other-id', ...userData });

      await expect(userService.createUser(userData)).rejects.toThrow(ConflictError);
      expect(mockUow.startTransaction).toHaveBeenCalledTimes(1);
      expect(mockUow.rollback).toHaveBeenCalledTimes(1);
      expect(mockUow.commit).not.toHaveBeenCalled();
    });
  });

  describe('getUserById', () => {
    it('should return user if found in repository', async () => {
      const user = { id: 'user-1', name: 'Alice', email: 'alice@example.com' };
      mockUserRepo.findById.mockResolvedValue(user);

      const result = await userService.getUserById('user-1');
      expect(result).toEqual(user);
    });

    it('should throw NotFoundError if user does not exist', async () => {
      mockUserRepo.findById.mockResolvedValue(null);
      await expect(userService.getUserById('invalid-id')).rejects.toThrow(NotFoundError);
    });
  });

  describe('updateUser', () => {
    it('should update user if user exists and no email conflicts occur', async () => {
      const existing = { id: 'user-1', name: 'Alice', email: 'alice@example.com' };
      mockUserRepo.findById.mockResolvedValue(existing);
      mockUserRepo.findByEmail.mockResolvedValue(null);
      mockUserRepo.update.mockResolvedValue({ ...existing, name: 'Alice Updated' });

      const result = await userService.updateUser('user-1', { name: 'Alice Updated' });
      expect(result.name).toBe('Alice Updated');
      expect(mockUow.startTransaction).toHaveBeenCalledTimes(1);
      expect(mockUow.commit).toHaveBeenCalledTimes(1);
    });

    it('should throw ConflictError and rollback if the new email is already in use', async () => {
      const existing = { id: 'user-1', name: 'Alice', email: 'alice@example.com' };
      mockUserRepo.findById.mockResolvedValue(existing);
      mockUserRepo.findByEmail.mockResolvedValue({ id: 'user-2', name: 'Bob', email: 'bob@example.com' });

      await expect(userService.updateUser('user-1', { email: 'bob@example.com' })).rejects.toThrow(ConflictError);
      expect(mockUow.rollback).toHaveBeenCalledTimes(1);
      expect(mockUow.commit).not.toHaveBeenCalled();
    });
  });

  describe('deleteUser', () => {
    it('should delete user if exists and commit', async () => {
      mockUserRepo.findById.mockResolvedValue({ id: 'user-1' });
      mockUserRepo.delete.mockResolvedValue(true);

      await userService.deleteUser('user-1');
      expect(mockUserRepo.delete).toHaveBeenCalledWith('user-1');
      expect(mockUow.commit).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundError if user to delete is not found', async () => {
      mockUserRepo.findById.mockResolvedValue(null);
      await expect(userService.deleteUser('user-999')).rejects.toThrow(NotFoundError);
      expect(mockUow.rollback).toHaveBeenCalledTimes(1);
    });
  });

  describe('getUserEnriched', () => {
    it('should return fully enriched user profile on successful external integration', async () => {
      const user = { id: 'user-1', name: 'Alice', email: 'alice@example.com' };
      mockUserRepo.findById.mockResolvedValue(user);
      mockEnrichmentClient.fetchEnrichmentData.mockResolvedValue({
        recentActivity: ['login', 'view_profile'],
        loyaltyScore: 120
      });

      const result = await userService.getUserEnriched('user-1');
      expect(result).toEqual({
        ...user,
        recentActivity: ['login', 'view_profile'],
        loyaltyScore: 120
      });
    });

    it('should return degraded profile with unavailable status if external service fails or is blocked', async () => {
      const user = { id: 'user-1', name: 'Alice', email: 'alice@example.com' };
      mockUserRepo.findById.mockResolvedValue(user);
      mockEnrichmentClient.fetchEnrichmentData.mockResolvedValue({
        enrichedDataStatus: 'unavailable',
        message: 'External enrichment service is currently unavailable.'
      });

      const result = await userService.getUserEnriched('user-1');
      expect(result).toEqual({
        ...user,
        enrichedDataStatus: 'unavailable',
        message: 'External enrichment service is currently unavailable.'
      });
    });
  });
});
