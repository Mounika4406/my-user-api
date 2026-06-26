import { AppError } from '../utils/errors.js';

/**
 * Global Express error handling middleware.
 * Formats errors consistently as JSON payloads, preventing sensitive leaks.
 */
export function errorHandler(err, req, res, next) {
  // Log critical error traces
  console.error(`[ErrorHandler] Error during request ${req.method} ${req.originalUrl}:`, err);

  // If it's a known application error, format it and return the correct status code
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      errorCode: err.errorCode,
      message: err.message,
      details: err.details || []
    });
  }

  // Handle database and other unexpected exceptions securely, keeping details private
  return res.status(500).json({
    errorCode: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected internal server error occurred.',
    details: []
  });
}

export default errorHandler;
