/**
 * Production Logging Middleware
 * Provides structured logging without cluttering production logs with debug info
 */

const isProduction = process.env.NODE_ENV === "production";
const { classifyError } = require("./errorClassification");

const productionLogger = (req, res, next) => {
  if (isProduction) {
    // Only log key events in production, skip routine logs
    const skipPaths = ["/health", "/health/live", "/readyz", "/ping"];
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
              userId: isProduction ? undefined : req.user?.id || "unknown",
              ip: isProduction ? undefined : req.ip,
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
  const diagnostic = classifyError(err);
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "error",
      method: req.method,
      path: req.path,
      errorKind: diagnostic.kind,
      prismaCode: diagnostic.code,
      userId: isProduction ? undefined : req.user?.id || "unknown",
      ip: isProduction ? undefined : req.ip,
    }),
  );
  next(err);
};

module.exports = {
  productionLogger,
  errorLogger,
};
