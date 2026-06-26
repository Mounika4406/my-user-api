export class IUnitOfWork {
  async startTransaction() {
    throw new Error("Method 'startTransaction()' must be implemented");
  }

  async commit() {
    throw new Error("Method 'commit()' must be implemented");
  }

  async rollback() {
    throw new Error("Method 'rollback()' must be implemented");
  }

  getUserRepository() {
    throw new Error("Method 'getUserRepository()' must be implemented");
  }
}
