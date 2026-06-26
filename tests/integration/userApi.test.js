import { jest } from '@jest/globals';
import request from 'supertest';
import app from '../../src/app.js';
import { setPool } from '../../src/config/db.js';
import axios from 'axios';

describe('User API End-to-End Integration Tests', () => {
  let mockConnection;
  let mockPool;
  let axiosGetSpy;

  beforeAll(() => {
    // Setup spy on axios.get
    axiosGetSpy = jest.spyOn(axios, 'get');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default connection mocks for transactions
    mockConnection = {
      beginTransaction: jest.fn().mockResolvedValue(),
      commit: jest.fn().mockResolvedValue(),
      rollback: jest.fn().mockResolvedValue(),
      execute: jest.fn(),
      release: jest.fn()
    };

    // Default pool mocks for direct queries
    mockPool = {
      getConnection: jest.fn().mockResolvedValue(mockConnection),
      execute: jest.fn(),
      query: jest.fn(),
      end: jest.fn().mockResolvedValue()
    };

    // Explicitly set the mock pool
    setPool(mockPool);
  });

  afterAll(() => {
    axiosGetSpy.mockRestore();
  });

  describe('POST /api/users', () => {
    it('should create a new user profile inside a transaction', async () => {
      mockConnection.execute
        .mockResolvedValueOnce([[]]) // findByEmail check returns empty
        .mockResolvedValueOnce([{}]); // create insert returns success

      const res = await request(app)
        .post('/api/users')
        .send({ name: 'Bob Builder', email: 'bob@example.com' });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe('Bob Builder');
      expect(res.body.email).toBe('bob@example.com');
      expect(res.body.id).toBeDefined();
      expect(mockConnection.beginTransaction).toHaveBeenCalledTimes(1);
      expect(mockConnection.commit).toHaveBeenCalledTimes(1);
      expect(mockConnection.rollback).not.toHaveBeenCalled();
    });

    it('should return 400 Bad Request on invalid input schema', async () => {
      const res = await request(app)
        .post('/api/users')
        .send({ email: 'bad-email' }); // missing name, invalid email

      expect(res.status).toBe(400);
      expect(res.body.errorCode).toBe('INVALID_INPUT');
      expect(res.body.details).toContain('Name is required.');
      expect(res.body.details).toContain('Email must be a valid email address.');
    });

    it('should return 409 Conflict if email is already taken', async () => {
      mockConnection.execute.mockResolvedValueOnce([[{ 
        id: 'user-1', 
        name: 'Alice', 
        email: 'bob@example.com', 
        registrationDate: new Date() 
      }]]); // findByEmail finds duplicate

      const res = await request(app)
        .post('/api/users')
        .send({ name: 'Bob Builder', email: 'bob@example.com' });

      expect(res.status).toBe(409);
      expect(res.body.errorCode).toBe('EMAIL_DUPLICATE');
      expect(mockConnection.rollback).toHaveBeenCalledTimes(1);
      expect(mockConnection.commit).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/users/:id', () => {
    it('should return a user profile if found', async () => {
      mockPool.execute.mockResolvedValueOnce([[{ 
        id: 'user-1', 
        name: 'Alice', 
        email: 'alice@example.com', 
        registrationDate: new Date() 
      }]]);

      const res = await request(app).get('/api/users/user-1');

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Alice');
      expect(res.body.email).toBe('alice@example.com');
    });

    it('should return 404 Not Found if user does not exist', async () => {
      mockPool.execute.mockResolvedValueOnce([[]]);

      const res = await request(app).get('/api/users/user-999');

      expect(res.status).toBe(404);
      expect(res.body.errorCode).toBe('RESOURCE_NOT_FOUND');
    });
  });

  describe('PUT /api/users/:id', () => {
    it('should update and return the updated user profile', async () => {
      const existingUser = { id: 'user-1', name: 'Alice', email: 'alice@example.com', registrationDate: new Date() };
      
      mockConnection.execute
        .mockResolvedValueOnce([[existingUser]]) // findById check
        .mockResolvedValueOnce([[]]) // findByEmail check
        .mockResolvedValueOnce([{}]) // UPDATE statement
        .mockResolvedValueOnce([[{ ...existingUser, name: 'Alice Updated', email: 'alice.updated@example.com' }]]); // findById return after update

      const res = await request(app)
        .put('/api/users/user-1')
        .send({ name: 'Alice Updated', email: 'alice.updated@example.com' });

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Alice Updated');
      expect(res.body.email).toBe('alice.updated@example.com');
      expect(mockConnection.commit).toHaveBeenCalledTimes(1);
    });
  });

  describe('DELETE /api/users/:id', () => {
    it('should delete the user and return 204 No Content', async () => {
      mockConnection.execute
        .mockResolvedValueOnce([[{ id: 'user-1', name: 'Alice', email: 'alice@example.com', registrationDate: new Date() }]]) // findById check
        .mockResolvedValueOnce([{ affectedRows: 1 }]); // DELETE statement

      const res = await request(app).delete('/api/users/user-1');

      expect(res.status).toBe(204);
      expect(mockConnection.commit).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /api/users/:id/enriched', () => {
    it('should return enriched user profile on successful external service response', async () => {
      const user = { id: 'user-1', name: 'Alice', email: 'alice@example.com', registrationDate: new Date() };
      mockPool.execute.mockResolvedValueOnce([[user]]);
      
      axiosGetSpy.mockResolvedValueOnce({
        data: {
          recentActivity: ['login', 'view_profile'],
          loyaltyScore: 120
        }
      });

      const res = await request(app).get('/api/users/user-1/enriched');

      expect(res.status).toBe(200);
      expect(res.body.recentActivity).toEqual(['login', 'view_profile']);
      expect(res.body.loyaltyScore).toBe(120);
      expect(res.body.enrichedDataStatus).toBeUndefined();
    });

    it('should return gracefully degraded user profile if external enrichment fails', async () => {
      const user = { id: 'user-1', name: 'Alice', email: 'alice@example.com', registrationDate: new Date() };
      mockPool.execute.mockResolvedValueOnce([[user]]);
      
      // Simulate external API timeout or transient crash
      axiosGetSpy.mockRejectedValue(new Error('Gateway Timeout'));

      const res = await request(app).get('/api/users/user-1/enriched');

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('Alice');
      expect(res.body.enrichedDataStatus).toBe('unavailable');
      expect(res.body.message).toBeDefined();
    });
  });
});
