import express from 'express';
import cors from 'cors';
import { config } from './config/config.js';
import { getPool } from './config/db.js';
import userRoutes from './routes/userRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(cors());
app.use(express.json());

// Basic logging middleware
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.originalUrl}`);
  next();
});

// Health check endpoint (used by Docker Compose)
app.get('/health', (req, res) => {
  res.status(200).send('OK');
});

// API routes
app.use('/api', userRoutes);

// Global Error Handler
app.use(errorHandler);

/**
 * Connects to the database and seeds initial users if the database is empty.
 * Implements a retry loop to handle startup database latency.
 */
export async function seedDatabaseIfEmpty() {
  const pool = getPool();
  let retries = 5;
  
  while (retries > 0) {
    try {
      // Test database connectivity
      await pool.query('SELECT 1');
      console.log('[Database] Connection established successfully.');
      break;
    } catch (err) {
      retries--;
      console.warn(`[Database] Connection attempt failed. Retries remaining: ${retries}. Error: ${err.message}`);
      if (retries === 0) {
        throw new Error('Database is unreachable after maximum connection retries.');
      }
      // Wait 2 seconds before retrying
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  // Failsafe: Ensure table structure is present
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(36) PRIMARY KEY NOT NULL,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      registration_date DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Count existing records
  const [rows] = await pool.query('SELECT COUNT(*) AS count FROM users');
  const count = rows[0].count;

  if (count === 0) {
    console.log('[Database] Database is empty. Seeding initial users (Alice, Bob, Charlie)...');
    await pool.query(`
      INSERT INTO users (id, name, email) VALUES
      ('user-1', 'Alice Wonderland', 'alice@example.com'),
      ('user-2', 'Bob The Builder', 'bob@example.com'),
      ('user-3', 'Charlie Chaplin', 'charlie@example.com')
    `);
    console.log('[Database] Seeding completed.');
  } else {
    console.log(`[Database] Seeding skipped. Database already contains ${count} users.`);
  }
}

// Start listening if not in test environment
let server;
if (process.env.NODE_ENV !== 'test') {
  server = app.listen(config.port, async () => {
    console.log(`[Server] User API listening on port ${config.port}`);
    try {
      await seedDatabaseIfEmpty();
    } catch (error) {
      console.error('[Server] Startup seeding failed:', error);
      process.exit(1);
    }
  });
}

// Handle signals for graceful shutdown
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received. Shutting down gracefully...');
  if (server) {
    server.close(async () => {
      console.log('[Server] HTTP server closed.');
      try {
        await getPool().end();
        console.log('[Database] Connection pool closed.');
        process.exit(0);
      } catch (err) {
        console.error('[Server] Error during shutdown:', err);
        process.exit(1);
      }
    });
  } else {
    process.exit(0);
  }
});

export default app;
