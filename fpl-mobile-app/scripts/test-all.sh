#!/bin/bash

set -e

echo "🧪 Running all tests..."

# Backend tests
echo "📱 Running backend tests..."
cd backend
npm test
cd ..

# Mobile tests
echo "📱 Running mobile tests..."
cd mobile
npm test
cd ..

# Python ML service tests
echo "🐍 Running Python ML service tests..."
cd python-ml-service
python -m pytest tests/ -v --cov=.
cd ..

echo "✅ All tests completed successfully!"