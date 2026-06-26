import { IUnitOfWork } from '../interfaces/IUnitOfWork.js';
import { MySQLUserRepository } from './MySQLUserRepository.js';
import { getPool } from '../../config/db.js';

export class MySQLUnitOfWork extends IUnitOfWork {
  constructor(pool) {
    super();
    this.pool = pool;
    this.connection = null;
    this.userRepository = null;
  }

  async startTransaction() {
    if (this.connection) {
      throw new Error('Transaction already in progress');
    }
    this.connection = await this.pool.getConnection();
    await this.connection.beginTransaction();
    this.userRepository = new MySQLUserRepository(this.connection);
  }

  async commit() {
    if (!this.connection) {
      throw new Error('No active transaction to commit');
    }
    try {
      await this.connection.commit();
    } catch (error) {
      // Rollback on commit failure automatically to ensure integrity
      await this.connection.rollback();
      throw error;
    } finally {
      this.connection.release();
      this.connection = null;
      this.userRepository = null;
    }
  }

  async rollback() {
    if (!this.connection) {
      return;
    }
    try {
      await this.connection.rollback();
    } catch (error) {
      console.error('[MySQLUnitOfWork] Error during transaction rollback:', error);
    } finally {
      this.connection.release();
      this.connection = null;
      this.userRepository = null;
    }
  }

  getUserRepository() {
    // If not in transaction, return a repository instance using the general pool.
    // If in transaction, return the repository instance bound to the active transaction connection.
    if (!this.connection) {
      return new MySQLUserRepository(this.pool);
    }
    return this.userRepository;
  }
}

export const unitOfWorkFactory = {
  create: () => new MySQLUnitOfWork(getPool())
};
