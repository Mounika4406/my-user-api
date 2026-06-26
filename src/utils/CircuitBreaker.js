import { config } from '../config/config.js';

export class CircuitBreaker {
  /**
   * @param {Object} options 
   * @param {number} [options.failureThreshold] - Failures before opening circuit
   * @param {number} [options.resetTimeoutMs] - Time circuit stays open before half-open
   * @param {number} [options.halfOpenSuccessThreshold] - Successes required to close circuit
   */
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold !== undefined 
      ? options.failureThreshold 
      : config.circuitBreaker.failureThreshold;
      
    this.resetTimeoutMs = options.resetTimeoutMs !== undefined 
      ? options.resetTimeoutMs 
      : config.circuitBreaker.resetTimeoutMs;
      
    this.halfOpenSuccessThreshold = options.halfOpenSuccessThreshold !== undefined 
      ? options.halfOpenSuccessThreshold 
      : config.circuitBreaker.halfOpenSuccessThreshold;

    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.failureCount = 0;
    this.successCount = 0;
    this.lastStateChangedAt = Date.now();
  }

  /**
   * Executes an asynchronous action protected by the circuit breaker.
   * 
   * @param {Function} action - The async function to execute.
   * @param {Function} fallback - The fallback function if circuit is open or execution fails.
   * @returns {Promise<any>}
   */
  async execute(action, fallback) {
    this.checkResetTimeout();

    if (this.state === 'OPEN') {
      console.log('[CircuitBreaker] State is OPEN. Request blocked. Executing fallback.');
      return fallback(new Error('Circuit breaker is OPEN'));
    }

    try {
      const result = await action();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error);
      return fallback(error);
    }
  }

  checkResetTimeout() {
    if (this.state === 'OPEN' && Date.now() - this.lastStateChangedAt >= this.resetTimeoutMs) {
      console.log('[CircuitBreaker] Reset timeout elapsed. Transitioning to HALF_OPEN.');
      this.transitionTo('HALF_OPEN');
    }
  }

  onSuccess() {
    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      console.log(`[CircuitBreaker] HALF_OPEN Success: ${this.successCount}/${this.halfOpenSuccessThreshold}`);
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        this.transitionTo('CLOSED');
      }
    } else if (this.state === 'CLOSED') {
      this.failureCount = 0;
    }
  }

  onFailure(error) {
    if (this.state === 'HALF_OPEN') {
      console.warn(`[CircuitBreaker] Failure in HALF_OPEN: ${error.message}. Reopening circuit.`);
      this.transitionTo('OPEN');
    } else if (this.state === 'CLOSED') {
      this.failureCount++;
      console.warn(`[CircuitBreaker] Failure in CLOSED: ${this.failureCount}/${this.failureThreshold}. Error: ${error.message}`);
      if (this.failureCount >= this.failureThreshold) {
        this.transitionTo('OPEN');
      }
    }
  }

  transitionTo(newState) {
    const oldState = this.state;
    this.state = newState;
    this.lastStateChangedAt = Date.now();
    
    if (newState === 'HALF_OPEN') {
      this.successCount = 0;
    } else if (newState === 'OPEN') {
      this.failureCount = 0;
      this.successCount = 0;
    } else if (newState === 'CLOSED') {
      this.failureCount = 0;
      this.successCount = 0;
    }
    
    console.log(`[CircuitBreaker] STATE TRANSITION: ${oldState} -> ${newState}`);
  }
}
