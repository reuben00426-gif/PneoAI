#!/bin/bash

# Production Deployment Script for Backend
# This script prepares the backend for production deployment

set -e

echo "========================================"
echo "Production Deployment Preparation"
echo "========================================"

# Check if .env.production exists
if [ ! -f ".env.production" ]; then
    echo "ERROR: .env.production not found"
    echo "Copy .env.example to .env.production and fill in all values"
    exit 1
fi

echo "✓ .env.production found"

# Install dependencies
echo ""
echo "Installing dependencies..."
npm install --production

# Generate Prisma client
echo ""
echo "Generating Prisma client..."
npx prisma generate --schema=prisma/schema.prisma

# Build check (if TypeScript used)
echo ""
echo "✓ Backend ready for deployment"

echo ""
echo "DEPLOYMENT CHECKLIST:"
echo "====================="
echo ""
echo "1. Push changes to GitHub"
echo "2. Verify all environment variables in .env.production:"
echo "   - DATABASE_URL (PostgreSQL connection)"
echo "   - REDIS_URL (Redis connection)"
echo "   - JWT_SECRET (generated secret key)"
echo "   - NODE_ENV=production"
echo "   - All API keys (WhatsApp, Paddle, OpenAI)"
echo ""
echo "3. Deploy backend service:"
echo "   - Render: Connect GitHub repo and deploy"
echo "   - Fly.io: flyctl deploy"
echo "   - Railway: Connect GitHub repo and deploy"
echo ""
echo "4. Deploy workers separately:"
echo "   - Automation worker: node workers/automationWorker.js"
echo "   - WhatsApp worker: node workers/whatsappWorker.js"
echo "   - AI worker: node workers/aiWorker.js"
echo ""
echo "5. Run database migrations:"
echo "   - Command: NODE_ENV=production npx prisma migrate deploy"
echo ""
echo "6. Verify:"
echo "   - curl https://api.yourdomain.com/health"
echo "   - Check logs for startup errors"
echo ""
