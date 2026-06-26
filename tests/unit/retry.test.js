import { jest } from '@jest/globals';
import { withRetry } from '../../src/utils/retry.js';

describe('Retry Pattern with Exponential Backoff', () => {
  it('should succeed immediately if the action succeeds on the first try', async () => {
    const action = jest.fn().mockResolvedValue('success-data');
    
    const result = await withRetry(action, { maxAttempts: 3, baseDelayMs: 1 });
    expect(result).toBe('success-data');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('should retry and eventually succeed if the action fails transiently', async () => {
    let attempts = 0;
    const action = jest.fn().mockImplementation(async () => {
      attempts++;
      if (attempts < 3) {
        throw new Error('Transient network glitch');
      }
      return 'success-after-retries';
    });

    const result = await withRetry(action, { maxAttempts: 4, baseDelayMs: 1 });
    expect(result).toBe('success-after-retries');
    expect(action).toHaveBeenCalledTimes(3);
  });

  it('should propagate the last error when all attempts are exhausted', async () => {
    const action = jest.fn().mockRejectedValue(new Error('Persistent downstream failure'));

    await expect(withRetry(action, { maxAttempts: 3, baseDelayMs: 1 }))
      .rejects
      .toThrow('Persistent downstream failure');
      
    expect(action).toHaveBeenCalledTimes(3);
  });

  it('should apply exponential backoff delays between retries', async () => {
    let attempts = 0;
    const start = Date.now();
    const action = jest.fn().mockImplementation(async () => {
      attempts++;
      if (attempts < 3) {
        throw new Error('Glitch');
      }
      return 'done';
    });

    // baseDelayMs = 15ms
    // Attempt 1: fails, delay = 15ms * 2^0 = 15ms
    // Attempt 2: fails, delay = 15ms * 2^1 = 30ms
    // Attempt 3: succeeds, total delay elapsed should be >= 45ms
    await withRetry(action, { maxAttempts: 3, baseDelayMs: 15 });
    
    const duration = Date.now() - start;
    expect(action).toHaveBeenCalledTimes(3);
    expect(duration).toBeGreaterThanOrEqual(40); // allow slightly lower boundary for execution timers
  });
});
