const jwt = require("jsonwebtoken");
const prisma = require("../prismaClient");

const authMiddleware = async (req, res, next) => {
  try {
    if (req.user) {
      return next();
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Authorization token missing" });
    }

    const token = authHeader.split(" ")[1];
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload || !payload.userId) {
      return res.status(401).json({ error: "Invalid token" });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        plan: true,
        subscriptionStatus: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error("Auth middleware rejected a request:", {
      code: error.code || error.name || "auth_error",
    });
    return res.status(401).json({ error: "Unauthorized" });
  }
};

module.exports = authMiddleware;
