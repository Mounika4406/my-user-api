import axios from 'axios';
import { config } from '../config/config.js';
import { CircuitBreaker } from '../utils/CircuitBreaker.js';
import { withRetry } from '../utils/retry.js';

// Create a single persistent CircuitBreaker instance to maintain state across requests
const enrichmentCircuitBreaker = new CircuitBreaker();

export class EnrichmentClient {
  constructor() {
    this.circuitBreaker = enrichmentCircuitBreaker;
  }

  /**
   * Fetches user enrichment data (recentActivity, loyaltyScore) from the external service.
   * 
   * @param {string} userId - User ID to enrich.
   * @param {Object} [testOptions] - Dynamic overrides used in testing (e.g., failureRate, delayMs).
   * @returns {Promise<Object>} Enrichment data or fallback response.
   */
  async fetchEnrichmentData(userId, testOptions = {}) {
    const action = async () => {
      let url = `${config.externalService.url}?userId=${encodeURIComponent(userId)}`;
      
      // Append query parameters if test overrides are provided (e.g. for testing)
      if (testOptions.failureRate !== undefined) {
        url += `&failureRate=${testOptions.failureRate}`;
      }
      if (testOptions.delayMs !== undefined) {
        url += `&delayMs=${testOptions.delayMs}`;
      }

      console.log(`[EnrichmentClient] Calling external enrichment service: ${url}`);
      
      const response = await axios.get(url, {
        timeout: config.externalService.timeoutMs,
        // Optional test headers passed along
        headers: testOptions.headers || {}
      });
      
      return response.data;
    };

    const fallback = (error) => {
      console.warn(`[EnrichmentClient] Fallback triggered. Error: "${error.message}"`);
      return {
        enrichedDataStatus: 'unavailable',
        message: 'External enrichment service is currently unavailable.'
      };
    };

    // The Circuit Breaker executes the retry-wrapped action, falling back on persistent failures or if open.
    return this.circuitBreaker.execute(
      () => withRetry(action),
      fallback
    );
  }
}
export default EnrichmentClient;
