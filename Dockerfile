FROM node:20-bookworm-slim

WORKDIR /app

# Prisma 5.4.0 detects the OpenSSL ABI during client generation. Install
# OpenSSL before generation so the native engine targets Debian Bookworm.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci

COPY . .
RUN npx prisma generate --schema=backend/prisma/schema.prisma \
    && node -e "const fs = require('fs'); const engines = fs.readdirSync('/app/node_modules/.prisma/client'); if (!engines.some(name => name.includes('debian-openssl-3.0.x'))) throw new Error('Prisma Client did not generate the Debian OpenSSL 3.0 engine');"

ENV NODE_ENV=production
CMD ["node", "backend/server.js"]
