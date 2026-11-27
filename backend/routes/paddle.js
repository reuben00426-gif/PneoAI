const express = require("express");
const authMiddleware = require("../middleware/auth");

const router = express.Router();

router.post("/checkout", authMiddleware, (_req, res) => {
  return res.status(503).json({
    error: "Paddle billing is not configured. Use the available payment provider.",
    code: "PADDLE_UNAVAILABLE",
  });
});

module.exports = router;
