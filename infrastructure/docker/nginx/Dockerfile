# Multi-stage build for NGINX Reverse Proxy
FROM nginx:1.25.3-alpine as base

# Install security updates
RUN apk update && apk upgrade && \
    apk add --no-cache \
    curl \
    openssl \
    && rm -rf /var/cache/apk/*

# Create non-root user
RUN addgroup -g 101 -S nginx && \
    adduser -S nginx -u 101 -G nginx

# Development stage
FROM base as development

# Copy development NGINX configuration
COPY nginx-dev.conf /etc/nginx/nginx.conf
COPY conf.d/dev/ /etc/nginx/conf.d/

# Set ownership
RUN chown -R nginx:nginx /etc/nginx /var/cache/nginx /var/log/nginx

# Create PID directory
RUN mkdir -p /var/run/nginx && \
    chown nginx:nginx /var/run/nginx

# Switch to non-root user
USER nginx

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/health || exit 1

# Expose ports
EXPOSE 80 443

# Start NGINX
CMD ["nginx", "-g", "daemon off;"]

# Production stage
FROM base as production

# Install additional security tools
RUN apk add --no-cache \
    fail2ban \
    logrotate

# Copy production NGINX configuration
COPY nginx.conf /etc/nginx/nginx.conf
COPY conf.d/prod/ /etc/nginx/conf.d/
COPY ssl/ /etc/nginx/ssl/

# Copy security headers and rate limiting configs
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY rate-limit.conf /etc/nginx/rate-limit.conf

# Set proper file permissions
RUN chmod 644 /etc/nginx/nginx.conf && \
    chmod 644 /etc/nginx/conf.d/*.conf && \
    chmod 600 /etc/nginx/ssl/* && \
    chown -R nginx:nginx /etc/nginx /var/cache/nginx /var/log/nginx

# Create PID directory
RUN mkdir -p /var/run/nginx && \
    chown nginx:nginx /var/run/nginx

# Create log directory with proper permissions
RUN mkdir -p /var/log/nginx && \
    chown -R nginx:nginx /var/log/nginx

# Switch to non-root user
USER nginx

# Health check with SSL support
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -f -k https://localhost/health || curl -f http://localhost/health || exit 1

# Expose ports
EXPOSE 80 443

# Start NGINX with optimized settings
CMD ["nginx", "-g", "daemon off;", "-c", "/etc/nginx/nginx.conf"]

# Labels for metadata
LABEL maintainer="FPL Team <team@fpl-app.com>" \
      version="1.0.0" \
      description="FPL NGINX Reverse Proxy" \
      org.opencontainers.image.source="https://github.com/your-org/fpl-app" \
      org.opencontainers.image.title="FPL NGINX Proxy" \
      org.opencontainers.image.description="NGINX Reverse Proxy for FPL Application" \
      org.opencontainers.image.version="1.0.0"