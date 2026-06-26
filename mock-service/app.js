import express from 'express';

const app = express();
const PORT = process.env.MOCK_PORT || 8081;

// Default values from environment
const defaultFailureRate = parseFloat(process.env.MOCK_SERVICE_FAILURE_RATE || '0.4');
const defaultDelayMs = parseInt(process.env.MOCK_SERVICE_DELAY_MS || '200', 10);

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// Enrichment handler supporting query params or path params
const handleEnrich = async (req, res) => {
  const userId = req.params.userId || req.query.userId || 'unknown';
  
  // Allow overriding failure rate and delay via query parameters or headers for advanced testing
  const failureRate = req.query.failureRate !== undefined 
    ? parseFloat(req.query.failureRate) 
    : (req.headers['x-mock-failure-rate'] !== undefined ? parseFloat(req.headers['x-mock-failure-rate']) : defaultFailureRate);
    
  const delayMs = req.query.delayMs !== undefined 
    ? parseInt(req.query.delayMs, 10) 
    : (req.headers['x-mock-delay-ms'] !== undefined ? parseInt(req.headers['x-mock-delay-ms'], 10) : defaultDelayMs);

  // Apply artificial delay
  if (delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  // Simulate random failure based on failure rate
  const randomValue = Math.random();
  if (randomValue < failureRate) {
    console.log(`[Mock Service] FAILURE simulated for user ${userId} (Rate: ${failureRate}, Roll: ${randomValue.toFixed(4)})`);
    return res.status(503).json({
      errorCode: 'SERVICE_UNAVAILABLE',
      message: 'External enrichment service is currently unavailable.'
    });
  }

  console.log(`[Mock Service] SUCCESS for user ${userId}`);
  return res.status(200).json({
    userId,
    recentActivity: ['login', 'view_profile', 'update_settings'],
    loyaltyScore: 120
  });
};

app.get('/enrich', handleEnrich);
app.get('/enrich/:userId', handleEnrich);

app.listen(PORT, () => {
  console.log(`Mock enrichment service listening on port ${PORT}`);
});
