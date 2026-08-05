#!/bin/bash

# 🚀 QUICK START SCRIPT FOR QUEUE SYSTEM
# This script helps you get everything running quickly

set -e

echo "======================================"
echo "🚀 Automation SaaS Queue System Setup"
echo "======================================"
echo ""

# Check if node is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

echo "✅ Node.js is installed: $(node --version)"

# Check if redis-cli is available
if ! command -v redis-cli &> /dev/null; then
    echo ""
    echo "⚠️  Redis CLI not found in PATH"
    echo "   Choose one:"
    echo "   1. Install Redis locally: brew install redis (macOS) or apt-get install redis (Ubuntu)"
    echo "   2. Run Redis in Docker: docker run -d -p 6379:6379 redis:7-alpine"
    echo ""
fi

# Install backend dependencies
echo ""
echo "📦 Installing backend dependencies..."
cd backend
npm install
echo "✅ Backend dependencies installed"

# Check if .env exists
if [ ! -f ".env" ]; then
    echo ""
    echo "⚠️  .env file not found!"
    echo "   Please create backend/.env with Redis configuration"
    exit 1
fi

echo "✅ .env file found"

# Run Prisma migration
echo ""
echo "🗄️  Running Prisma migration..."
npx prisma migrate dev --name add_queue_system --skip-generate 2>/dev/null || true
npx prisma generate

echo "✅ Prisma setup complete"

cd ..

# Install frontend dependencies
echo ""
echo "📦 Installing frontend dependencies..."
cd frontend
npm install
echo "✅ Frontend dependencies installed"

cd ..

echo ""
echo "======================================"
echo "✅ Setup Complete!"
echo "======================================"
echo ""
echo "🎯 Next steps:"
echo ""
echo "1️⃣  Start Redis (choose one):"
echo "   • Docker: docker run -d -p 6379:6379 --name redis redis:7-alpine"
echo "   • Local: redis-server"
echo ""
echo "2️⃣  Start backend (Terminal 1):"
echo "   cd backend && npm run dev"
echo ""
echo "3️⃣  Start worker (Terminal 2):"
echo "   cd backend && npm run worker"
echo ""
echo "4️⃣  Start frontend (Terminal 3):"
echo "   cd frontend && npm run dev"
echo ""
echo "5️⃣  Open browser:"
echo "   http://localhost:3000"
echo ""
echo "📚 Documentation:"
echo "   • QUEUE_SYSTEM_SETUP.md - Complete setup guide"
echo "   • TESTING_GUIDE.md - Testing and examples"
echo "   • PRODUCTION_DEPLOYMENT.md - Production setup"
echo "   • IMPLEMENTATION_SUMMARY.md - Overview"
echo ""
echo "🎉 Happy automating!"
