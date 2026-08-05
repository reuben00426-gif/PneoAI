const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const statusCode = error.statusCode || error.status || 500;
  const safeStatusCode = statusCode >= 400 && statusCode < 600 ? statusCode : 500;
  const message =
    error.type === "entity.parse.failed"
      ? "Request body must be valid JSON"
      : safeStatusCode >= 500
        ? "Something went wrong. Please try again."
        : error.message || "Invalid request";

  console.error("Request error:", {
    method: req.method,
    path: req.originalUrl,
    statusCode: safeStatusCode,
    message: error.message,
  });

  return res.status(safeStatusCode).json({ error: message });
};

module.exports = errorHandler;
