# FPL Mobile App

A comprehensive Fantasy Premier League management application with promotion/relegation system, AI-powered recommendations, and real-time updates.

## Project Structure

- **mobile/** - React Native mobile application
- **backend/** - Node.js/Express API server
- **python-ml-service/** - AI/ML recommendation service
- **docs/** - Project documentation
- **infrastructure/** - Deployment and DevOps configuration
- **scripts/** - Utility scripts
- **.github/** - CI/CD workflows

## Getting Started

1. Clone the repository
2. Run `./scripts/setup.sh` to initialize all services
3. Copy `.env.example` files and configure environment variables
4. Run `docker-compose up` for local development

## Features

- Multi-division league system with promotion/relegation
- AI-powered player recommendations
- Real-time score updates via WebSocket
- Mobile-first design with offline support
- Comprehensive analytics and statistics

## Tech Stack

- **Frontend**: React Native, Redux Toolkit
- **Backend**: Node.js, Express, PostgreSQL, Redis
- **ML Service**: Python, FastAPI, scikit-learn
- **Infrastructure**: Docker, Kubernetes, AWS