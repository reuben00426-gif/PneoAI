/** @type {import('next').NextConfig} */
const nextConfig = {
  // Set NEXT_DIST_DIR to an isolated path when verifying locally so builds do
  // not replace tracked or user-owned frontend/.next artifacts.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

module.exports = nextConfig;
