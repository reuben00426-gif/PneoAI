const path = require("node:path");
const dotenv = require("dotenv");

// Backend processes may be launched from either the repository root or backend/.
// Load the same ignored backend/.env in development while preserving host env vars.
const envPath = path.resolve(__dirname, "../.env");
const result = dotenv.config({ path: envPath });
if (result.error && result.error.code !== "ENOENT") {
  throw new Error("Backend environment file could not be loaded.");
}

module.exports = { envPath, loaded: Boolean(result.parsed) };
