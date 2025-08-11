#!/bin/bash

echo "🚀 Setting up FPL Mobile App..."

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    exit 1
fi

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed. Please install Docker Compose first."
    exit 1
fi

# Create environment files if they don't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from example..."
    cp .env.example .env
    echo "⚠️  Please update .env file with your configuration"
fi

if [ ! -f backend/.env ]; then
    echo "📝 Creating backend/.env file..."
    cp backend/.env.example backend/.env
fi

# Install dependencies
echo "📦 Installing dependencies..."

# Backend dependencies
cd backend
npm install
cd ..

# Mobile dependencies
cd mobile
npm install
cd ..

# Python ML service dependencies
cd python-ml-service
pip install -r requirements.txt
cd ..

# Create data directories
echo "📂 Creating data directories..."
mkdir -p python-ml-service/data/{models,training,cache}
mkdir -p backend/uploads

# Build Docker images
echo "🐳 Building Docker images..."
docker-compose build

echo "✅ Setup complete!"
echo ""
echo "Next steps:"
echo "1. Update .env files with your configuration"
echo "2. Run 'docker-compose up' to start all services"
echo "3. Run './scripts/migrate.sh' to set up the database"
echo "4. Run './scripts/seed-database.sh' to add sample data"