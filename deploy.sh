#!/bin/bash

# Quick Start: Production Deployment
# This script provides a step-by-step deployment walkthrough

set -e

echo "==============================================="
echo "   AUTOMATION SAAS - PRODUCTION DEPLOYMENT"
echo "==============================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

step=0
total_steps=8

next_step() {
  step=$((step+1))
  echo ""
  echo -e "${YELLOW}Step $step/$total_steps:${NC} $1"
  echo "-------------------------------------------"
}

success() {
  echo -e "${GREEN}✓ $1${NC}"
}

error() {
  echo -e "${RED}✗ $1${NC}"
}

# Step 1: Check prerequisites
next_step "Verify Prerequisites"

if ! command -v node &> /dev/null; then
  error "Node.js not found. Install from https://nodejs.org/"
  exit 1
fi
success "Node.js installed"

if ! command -v npm &> /dev/null; then
  error "npm not found"
  exit 1
fi
success "npm installed"

# Step 2: Environment setup
next_step "Prepare Environment Variables"

if [ ! -f ".env.production" ]; then
  echo "Creating .env.production template..."
  cp .env.example .env.production 2>/dev/null || echo "Could not copy .env.example"
  error ".env.production not found. Copy .env.example → .env.production and fill in values:"
  echo ""
  echo "Required variables:"
  echo "  DATABASE_URL        (PostgreSQL connection)"
  echo "  REDIS_URL           (Redis connection)"
  echo "  JWT_SECRET          (Generate: openssl rand -base64 32)"
  echo "  WHATSAPP_*          (WhatsApp API credentials)"
  echo "  PADDLE_*            (Paddle payment credentials)"
  echo "  OPENAI_API_KEY      (OpenAI API key)"
  echo "  FRONTEND_URL        (https://yourdomain.com)"
  echo "  API_BASE_URL        (https://api.yourdomain.com)"
  exit 1
fi
success ".env.production found"

# Step 3: Backend setup
next_step "Setup Backend Dependencies"

cd backend || exit 1

if [ ! -d "node_modules" ]; then
  npm install --production
else
  success "node_modules already installed"
fi

npx prisma generate --schema=prisma/schema.prisma
success "Prisma client generated"

cd .. || exit 1

# Step 4: Frontend setup
next_step "Setup Frontend Dependencies"

cd frontend || exit 1

if [ ! -d "node_modules" ]; then
  npm install
else
  success "node_modules already installed"
fi

if [ ! -f ".env.production" ]; then
  cp .env.production.example .env.production 2>/dev/null || echo "Skipped .env.production"
fi

npm run build > /dev/null 2>&1
success "Frontend build successful"

cd .. || exit 1

# Step 5: Database verification
next_step "Verify Database Connection"

read -p "Enter DATABASE_URL to test: " db_url
if [ -z "$db_url" ]; then
  error "No DATABASE_URL provided"
else
  if psql "$db_url" -c "SELECT version();" > /dev/null 2>&1; then
    success "Database connection successful"
  else
    error "Could not connect to database. Check DATABASE_URL."
  fi
fi

# Step 6: Redis verification
next_step "Verify Redis Connection"

read -p "Enter REDIS_URL to test: " redis_url
if [ -z "$redis_url" ]; then
  error "No REDIS_URL provided"
else
  if redis-cli -u "$redis_url" PING 2>/dev/null | grep -q "PONG"; then
    success "Redis connection successful"
  else
    error "Could not connect to Redis. Check REDIS_URL."
  fi
fi

# Step 7: Deployment readiness
next_step "Deployment Readiness Check"

checklist=(
  "DATABASE_URL configured"
  "REDIS_URL configured"
  "JWT_SECRET generated"
  "WhatsApp credentials ready"
  "Paddle credentials ready"
  "OpenAI API key ready"
  "Frontend domain ready"
  "Backend domain ready"
)

for item in "${checklist[@]}"; do
  echo "  [ ] $item"
done

# Step 8: Deployment guide
next_step "Choose Deployment Platform"

echo "Select your deployment platform:"
echo ""
echo "1) Render.com (Recommended)"
echo "2) Fly.io"
echo "3) Railway"
echo "4) Self-hosted / Other"
echo ""

read -p "Enter choice (1-4): " choice

case $choice in
  1)
    echo ""
    success "Render.com selected"
    echo ""
    echo "Next steps:"
    echo "1. Go to https://render.com/dashboard"
    echo "2. Click 'New +' → 'Web Service'"
    echo "3. Connect your GitHub repository"
    echo "4. Configure:"
    echo "   - Name: automation-saas"
    echo "   - Root Directory: backend"
    echo "   - Build Command: npm install && npx prisma migrate deploy"
    echo "   - Start Command: node server.js"
    echo "5. Set environment variables from .env.production"
    echo "6. Click Deploy"
    echo ""
    echo "For workers, create 3 background services:"
    echo "   - node workers/automationWorker.js"
    echo "   - node workers/whatsappWorker.js"
    echo "   - node workers/aiWorker.js"
    ;;
  2)
    echo ""
    success "Fly.io selected"
    echo ""
    echo "Next steps:"
    echo "1. Install flyctl: https://fly.io/docs/getting-started/installing-flyctl/"
    echo "2. Run: flyctl auth login"
    echo "3. Run: cd backend && flyctl launch"
    echo "4. Follow the prompts"
    echo "5. Set secrets: flyctl secrets set DATABASE_URL=... REDIS_URL=... JWT_SECRET=..."
    echo "6. Deploy: flyctl deploy"
    ;;
  3)
    echo ""
    success "Railway selected"
    echo ""
    echo "Next steps:"
    echo "1. Go to https://railway.app/dashboard"
    echo "2. Click 'New Project' → 'Deploy from GitHub'"
    echo "3. Select your repository"
    echo "4. Set environment variables from .env.production"
    echo "5. Railway auto-configures for Node.js"
    echo "6. Deploy automatically"
    ;;
  4)
    echo ""
    echo "For self-hosted deployment:"
    echo "1. Set up Linux server with Node.js 18+"
    echo "2. Install PostgreSQL and Redis"
    echo "3. Copy .env.production to server"
    echo "4. Run: npm install && npm run start"
    echo "5. Use PM2 or systemd for process management"
    ;;
esac

echo ""
echo "==============================================="
echo -e "${GREEN}   DEPLOYMENT PREPARATION COMPLETE${NC}"
echo "==============================================="
echo ""
echo "Next: Review PRODUCTION_DEPLOYMENT_GUIDE.md"
echo "Then: Run PRODUCTION_VERIFICATION_CHECKLIST.md after deployment"
echo ""
