/**
 * Production Logging Middleware
 * Provides structured logging without cluttering production logs with debug info
 */

const isProduction = process.env.NODE_ENV === "production";

const productionLogger = (req, res, next) => {
  if (isProduction) {
    // Only log key events in production, skip routine logs
    const skipPaths = ["/health", "/ping"];
    if (!skipPaths.includes(req.path)) {
      // Minimal log for API calls
      const originalJson = res.json;
      res.json = function (data) {
        const statusCode = res.statusCode;
        if (statusCode >= 400) {
          console.log(
            JSON.stringify({
              timestamp: new Date().toISOString(),
              level: "warn",
              method: req.method,
              path: req.path,
              status: statusCode,
              userId: req.user?.id || "unknown",
              ip: req.ip,
            }),
          );
        }
        return originalJson.call(this, data);
      };
    }
  } else {
    // Development: verbose logging
    console.log(`${req.method} ${req.originalUrl || req.url}`);
  }
  next();
};

const errorLogger = (err, req, res, next) => {
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      method: req.method,
      path: req.path,
      error: err.message,
      stack: isProduction ? undefined : err.stack,
      userId: req.user?.id || "unknown",
      ip: req.ip,
    }),
  );
  next(err);
};

module.exports = {
  productionLogger,
  errorLogger,
};
