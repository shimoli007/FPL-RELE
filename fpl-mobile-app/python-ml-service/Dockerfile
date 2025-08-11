# Multi-stage build for Python ML Service
ARG PYTHON_VERSION=3.11.7
FROM python:${PYTHON_VERSION}-slim as base

# Install system dependencies and security updates
RUN apt-get update && apt-get upgrade -y && \
    apt-get install -y --no-install-recommends \
    build-essential \
    curl \
    git \
    libpq-dev \
    gcc \
    g++ \
    postgresql-client \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -g 1001 python && \
    useradd -r -u 1001 -g python -s /bin/bash -m mlservice

# Set working directory
WORKDIR /app

# Copy requirements first for better caching
COPY requirements.txt .

# Development stage
FROM base as development
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Install development dependencies
RUN pip install --upgrade pip && \
    pip install -r requirements.txt && \
    pip install pytest pytest-cov pytest-mock black flake8

# Copy source code
COPY . .

# Create directories for data and models
RUN mkdir -p data/models data/training data/cache && \
    chown -R mlservice:python /app

# Switch to non-root user
USER mlservice

# Expose port
EXPOSE 8001

# Development command
CMD ["python", "main.py"]

# Build stage
FROM base as build
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Install production dependencies
RUN pip install --upgrade pip && \
    pip install -r requirements.txt

# Copy source code
COPY . .

# Create directories for data and models
RUN mkdir -p data/models data/training data/cache

# Remove unnecessary files
RUN rm -rf \
    tests/ \
    __pycache__/ \
    *.pyc \
    *.pyo \
    *.pyd \
    .git* \
    .pytest_cache/ \
    *.md \
    Dockerfile* \
    .dockerignore

# Compile Python files for faster startup
RUN python -m compileall .

# Production stage
FROM python:${PYTHON_VERSION}-slim as production

# Install only runtime dependencies
RUN apt-get update && apt-get upgrade -y && \
    apt-get install -y --no-install-recommends \
    curl \
    libpq5 \
    postgresql-client \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN groupadd -g 1001 python && \
    useradd -r -u 1001 -g python -s /bin/bash -m mlservice

# Set working directory
WORKDIR /app

# Copy Python dependencies from build stage
COPY --from=build /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=build /usr/local/bin /usr/local/bin

# Copy application code from build stage
COPY --from=build --chown=mlservice:python /app .

# Set environment variables
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONHASHSEED=random

# Set file permissions
RUN chmod -R 750 /app && \
    find /app -name "*.py" -exec chmod 640 {} \;

# Switch to non-root user
USER mlservice

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8001/health || exit 1

# Expose port
EXPOSE 8001

# Start the application
CMD ["python", "main.py"]

# Labels for metadata
LABEL maintainer="FPL Team <team@fpl-app.com>" \
      version="1.0.0" \
      description="FPL ML Service" \
      org.opencontainers.image.source="https://github.com/your-org/fpl-app" \
      org.opencontainers.image.title="FPL ML Service" \
      org.opencontainers.image.description="Fantasy Premier League ML Prediction Service" \
      org.opencontainers.image.version="1.0.0"