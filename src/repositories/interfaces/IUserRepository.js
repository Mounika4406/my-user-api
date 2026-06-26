export class IUserRepository {
  async create(user) {
    throw new Error("Method 'create(user)' must be implemented");
  }

  async findById(id) {
    throw new Error("Method 'findById(id)' must be implemented");
  }

  async update(id, updates) {
    throw new Error("Method 'update(id, updates)' must be implemented");
  }

  async delete(id) {
    throw new Error("Method 'delete(id)' must be implemented");
  }

  async findByEmail(email) {
    throw new Error("Method 'findByEmail(email)' must be implemented");
  }

  async findAll() {
    throw new Error("Method 'findAll()' must be implemented");
  }
}
