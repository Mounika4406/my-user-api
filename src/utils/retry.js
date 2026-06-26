import { config } from '../config/config.js';

/**
 * Executes an asynchronous action with retries and exponential backoff.
 * 
 * @param {Function} action - The async function to execute.
 * @param {Object} options - Retry options.
 * @param {number} [options.maxAttempts] - Max number of attempts.
 * @param {number} [options.baseDelayMs] - Base delay in milliseconds.
 * @returns {Promise<any>}
 */
export async function withRetry(action, options = {}) {
  const maxAttempts = options.maxAttempts !== undefined 
    ? options.maxAttempts 
    : config.retry.maxAttempts;
    
  const baseDelayMs = options.baseDelayMs !== undefined 
    ? options.baseDelayMs 
    : config.retry.baseDelayMs;

  let attempt = 0;
  while (true) {
    try {
      attempt++;
      return await action();
    } catch (error) {
      if (attempt >= maxAttempts) {
        throw error;
      }
      
      // Exponential backoff: baseDelayMs * 2^(attempt - 1)
      const delay = baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(`[Retry] Attempt ${attempt} failed: "${error.message}". Retrying in ${delay}ms...`);
      
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}
