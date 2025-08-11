# Multi-stage build for Node.js Backend API
ARG NODE_VERSION=18.19.0
FROM node:${NODE_VERSION}-alpine as base

# Install security updates and required packages
RUN apk update && apk upgrade && \
    apk add --no-cache \
    dumb-init \
    curl \
    postgresql-client && \
    rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S backend -u 1001 -G nodejs

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Development stage
FROM base as development
ENV NODE_ENV=development
RUN npm ci --include=dev
COPY . .
RUN chown -R backend:nodejs /app
USER backend
EXPOSE 5000
CMD ["dumb-init", "npm", "run", "dev"]

# Build stage
FROM base as build
ENV NODE_ENV=production

# Install dependencies
RUN npm ci --only=production && npm cache clean --force

# Copy source code
COPY . .

# Remove unnecessary files for production
RUN rm -rf \
    tests/ \
    coverage/ \
    *.md \
    .git* \
    .eslint* \
    jest.config.js \
    nodemon.json

# Production stage
FROM node:${NODE_VERSION}-alpine as production

# Install security updates and runtime dependencies only
RUN apk update && apk upgrade && \
    apk add --no-cache \
    dumb-init \
    curl \
    postgresql-client && \
    rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S backend -u 1001 -G nodejs

# Set working directory
WORKDIR /app

# Copy built application from build stage
COPY --from=build --chown=backend:nodejs /app .

# Set security headers and permissions
RUN chmod -R 750 /app && \
    find /app -type f -name "*.js" -exec chmod 640 {} \;

# Switch to non-root user
USER backend

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

# Expose port
EXPOSE 5000

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "server.js"]

# Labels for metadata
LABEL maintainer="FPL Team <team@fpl-app.com>" \
      version="1.0.0" \
      description="FPL Backend API Service" \
      org.opencontainers.image.source="https://github.com/your-org/fpl-app" \
      org.opencontainers.image.title="FPL Backend" \
      org.opencontainers.image.description="Fantasy Premier League Backend API" \
      org.opencontainers.image.version="1.0.0"