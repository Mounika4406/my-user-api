import { IUserRepository } from '../interfaces/IUserRepository.js';

export class MySQLUserRepository extends IUserRepository {
  constructor(dbSource) {
    super();
    this.db = dbSource; // Can be a connection (within transaction) or pool (outside transaction)
  }

  async create(user) {
    const { id, name, email, registrationDate } = user;
    const regDate = registrationDate ? new Date(registrationDate) : new Date();
    
    await this.db.execute(
      'INSERT INTO users (id, name, email, registration_date) VALUES (?, ?, ?, ?)',
      [id, name, email, regDate]
    );
    
    return {
      id,
      name,
      email,
      registrationDate: regDate.toISOString()
    };
  }

  async findById(id) {
    const [rows] = await this.db.execute(
      'SELECT id, name, email, registration_date AS registrationDate FROM users WHERE id = ?',
      [id]
    );
    
    if (rows.length === 0) {
      return null;
    }
    
    const user = rows[0];
    return {
      ...user,
      registrationDate: user.registrationDate instanceof Date 
        ? user.registrationDate.toISOString() 
        : new Date(user.registrationDate).toISOString()
    };
  }

  async update(id, updates) {
    const fields = [];
    const values = [];
    
    if (updates.name !== undefined) {
      fields.push('name = ?');
      values.push(updates.name);
    }
    
    if (updates.email !== undefined) {
      fields.push('email = ?');
      values.push(updates.email);
    }

    if (fields.length === 0) {
      return this.findById(id);
    }

    values.push(id);
    
    await this.db.execute(
      `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    
    return this.findById(id);
  }

  async delete(id) {
    const [result] = await this.db.execute(
      'DELETE FROM users WHERE id = ?',
      [id]
    );
    return result.affectedRows > 0;
  }

  async findByEmail(email) {
    const [rows] = await this.db.execute(
      'SELECT id, name, email, registration_date AS registrationDate FROM users WHERE email = ?',
      [email]
    );
    
    if (rows.length === 0) {
      return null;
    }
    
    const user = rows[0];
    return {
      ...user,
      registrationDate: user.registrationDate instanceof Date 
        ? user.registrationDate.toISOString() 
        : new Date(user.registrationDate).toISOString()
    };
  }

  async findAll() {
    const [rows] = await this.db.execute(
      'SELECT id, name, email, registration_date AS registrationDate FROM users ORDER BY registration_date DESC'
    );
    
    return rows.map(user => ({
      ...user,
      registrationDate: user.registrationDate instanceof Date 
        ? user.registrationDate.toISOString() 
        : new Date(user.registrationDate).toISOString()
    }));
  }
}
