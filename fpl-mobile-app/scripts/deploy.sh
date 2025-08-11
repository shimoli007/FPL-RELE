#!/bin/bash

set -e

echo "🚀 Deploying FPL Mobile App to production..."

# Check if environment is set
if [ -z "$ENVIRONMENT" ]; then
    echo "❌ ENVIRONMENT variable not set. Please set it to 'staging' or 'production'"
    exit 1
fi

echo "📝 Environment: $ENVIRONMENT"

# Build and push Docker images
echo "🐳 Building and pushing Docker images..."
docker build -f infrastructure/docker/Dockerfile.backend -t fpl-backend:latest .
docker build -f infrastructure/docker/Dockerfile.python-ml -t fpl-python-ml:latest .

# Tag images
docker tag fpl-backend:latest your-registry/fpl-backend:latest
docker tag fpl-python-ml:latest your-registry/fpl-python-ml:latest

# Push images
docker push your-registry/fpl-backend:latest
docker push your-registry/fpl-python-ml:latest

# Deploy to Kubernetes or Docker Swarm
if [ "$DEPLOYMENT_TYPE" = "kubernetes" ]; then
    echo "☸️  Deploying to Kubernetes..."
    kubectl apply -f infrastructure/kubernetes/
elif [ "$DEPLOYMENT_TYPE" = "docker-compose" ]; then
    echo "🐳 Deploying with Docker Compose..."
    docker-compose -f infrastructure/docker/docker-compose.prod.yml up -d
else
    echo "❌ Unknown deployment type: $DEPLOYMENT_TYPE"
    exit 1
fi

echo "✅ Deployment complete!"