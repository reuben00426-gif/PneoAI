const express = require("express");

const router = express.Router();

// Paddle is intentionally unavailable until its catalog, checkout and signed
// webhook contract are configured and tested together. Never accept unsigned
// request JSON as subscription authority.
router.post("/webhook", (_req, res) => {
  return res.status(503).json({
    error: "Paddle billing is not configured. Use the available payment provider.",
    code: "PADDLE_UNAVAILABLE",
  });
});

module.exports = router;
