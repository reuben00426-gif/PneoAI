FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN npm ci

COPY . .
RUN npx prisma generate --schema=backend/prisma/schema.prisma

ENV NODE_ENV=production
CMD ["node", "backend/server.js"]
