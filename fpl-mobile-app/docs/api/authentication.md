# Authentication API

## Overview
Authentication endpoints for user registration, login, and JWT token management.

## Endpoints

### POST /api/auth/register
Register a new user account.

### POST /api/auth/login
Authenticate user and return JWT token.

### POST /api/auth/refresh
Refresh expired JWT token.

### POST /api/auth/logout
Invalidate user session and token.

### GET /api/auth/me
Get current user profile information.