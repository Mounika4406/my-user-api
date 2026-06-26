import { jest } from '@jest/globals';
import { CircuitBreaker } from '../../src/utils/CircuitBreaker.js';

describe('CircuitBreaker State Machine', () => {
  let cb;
  const mockFallback = jest.fn().mockImplementation((err) => ({ 
    status: 'fallback', 
    err: err.message 
  }));

  beforeEach(() => {
    jest.useFakeTimers();
    cb = new CircuitBreaker({
      failureThreshold: 3,
      resetTimeoutMs: 1000,
      halfOpenSuccessThreshold: 2
    });
    mockFallback.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should start in CLOSED state and execute actions successfully', async () => {
    const action = jest.fn().mockResolvedValue('ok');
    
    const res = await cb.execute(action, mockFallback);
    expect(res).toBe('ok');
    expect(cb.state).toBe('CLOSED');
    expect(action).toHaveBeenCalledTimes(1);
    expect(mockFallback).not.toHaveBeenCalled();
  });

  it('should transition to OPEN after consecutive failures threshold is reached', async () => {
    const action = jest.fn().mockRejectedValue(new Error('Service failure'));

    // Failure 1
    let res = await cb.execute(action, mockFallback);
    expect(res).toEqual({ status: 'fallback', err: 'Service failure' });
    expect(cb.state).toBe('CLOSED');
    expect(cb.failureCount).toBe(1);

    // Failure 2
    res = await cb.execute(action, mockFallback);
    expect(res).toEqual({ status: 'fallback', err: 'Service failure' });
    expect(cb.state).toBe('CLOSED');
    expect(cb.failureCount).toBe(2);

    // Failure 3: reaching threshold (3) trips the circuit to OPEN and executes the fallback
    res = await cb.execute(action, mockFallback);
    expect(res).toEqual({ status: 'fallback', err: 'Service failure' });
    expect(cb.state).toBe('OPEN');
    expect(cb.failureCount).toBe(0); // reset count upon opening
  });

  it('should block execution and return fallback response immediately in OPEN state', async () => {
    cb.state = 'OPEN';
    cb.lastStateChangedAt = Date.now();
    const action = jest.fn().mockResolvedValue('success');

    const res = await cb.execute(action, mockFallback);
    expect(res).toEqual({ status: 'fallback', err: 'Circuit breaker is OPEN' });
    expect(action).not.toHaveBeenCalled();
  });

  it('should transition to HALF-OPEN from OPEN after reset timeout elapsed', async () => {
    cb.state = 'OPEN';
    cb.lastStateChangedAt = Date.now();
    
    // Fast forward past the reset timeout of 1000ms
    jest.advanceTimersByTime(1005);

    const action = jest.fn().mockResolvedValue('ok-half-open');
    const res = await cb.execute(action, mockFallback);
    
    expect(res).toBe('ok-half-open');
    expect(cb.state).toBe('HALF_OPEN');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('should transition from HALF-OPEN back to CLOSED on reaching success threshold', async () => {
    cb.state = 'HALF_OPEN';
    cb.successCount = 0;
    const action = jest.fn().mockResolvedValue('ok');

    // Success 1
    await cb.execute(action, mockFallback);
    expect(cb.state).toBe('HALF_OPEN');
    expect(cb.successCount).toBe(1);

    // Success 2: reaches threshold of 2, transitions back to CLOSED
    await cb.execute(action, mockFallback);
    expect(cb.state).toBe('CLOSED');
    expect(cb.successCount).toBe(0);
    expect(cb.failureCount).toBe(0);
  });

  it('should transition from HALF-OPEN back to OPEN immediately on any failure', async () => {
    cb.state = 'HALF_OPEN';
    cb.successCount = 1;
    const action = jest.fn().mockRejectedValue(new Error('Downstream transient outage'));

    const res = await cb.execute(action, mockFallback);
    expect(res).toEqual({ status: 'fallback', err: 'Downstream transient outage' });
    expect(cb.state).toBe('OPEN');
    expect(cb.successCount).toBe(0);
  });
});
