# FPL Mobile App

A production-ready React Native mobile application for Fantasy Premier League with AI-powered recommendations, real-time updates, and comprehensive league management features.

## 🏗️ Architecture Overview

```
├── src/
│   ├── components/          # Reusable UI components
│   │   ├── base/           # Base components (Button, Card, etc.)
│   │   └── ErrorBoundary.tsx
│   ├── hooks/              # Custom React hooks
│   │   └── useTheme.ts     # Theme management hook
│   ├── navigation/         # Navigation structure
│   │   ├── stacks/         # Stack navigators
│   │   ├── AuthNavigator.tsx
│   │   ├── MainNavigator.tsx
│   │   └── RootNavigator.tsx
│   ├── screens/            # Screen components
│   ├── services/           # API and external services
│   │   ├── api/            # REST API services
│   │   └── websocket/      # WebSocket integration
│   ├── store/              # Redux Toolkit store
│   │   ├── api/            # RTK Query API slices
│   │   └── slices/         # Redux slices
│   ├── theme/              # Design system
│   ├── types/              # TypeScript type definitions
│   └── utils/              # Utility functions
├── assets/                 # Static assets
└── App.tsx                 # Root application component
```

## ✅ Completed Features

### 1. Navigation with React Navigation 6
- **Root Navigator** with authentication flow
- **Tab Navigation** for main app sections
- **Stack Navigators** for each tab with proper screen hierarchies
- **TypeScript support** with typed navigation parameters
- **Theme integration** with navigation colors

### 2. Redux Toolkit State Management
- **Comprehensive store setup** with persistence
- **Authentication slice** with login/logout/token management
- **FPL data slice** for players, teams, gameweeks
- **Recommendation slice** for AI suggestions
- **UI slice** for app state, modals, notifications
- **User preferences slice** with settings
- **RTK Query** for efficient API data fetching

### 3. Theme System with Dark Mode
- **Complete design system** with colors, typography, spacing
- **Automatic theme switching** based on system preference
- **Theme persistence** across app restarts
- **FPL-specific colors** for positions, difficulty ratings
- **Platform-specific shadows** for iOS/Android
- **Typography scale** with consistent font weights and sizes

### 4. Base Components
- **Button** with variants (primary, secondary, outline, ghost)
- **Card** with elevation and press handling
- **LoadingSpinner** with overlay and full-screen options
- **Text** with typography variants and color options
- **Input** with validation, icons, and error states
- **All components** are fully typed and theme-aware

### 5. API Service with Error Handling
- **Comprehensive API client** with retry logic
- **Authentication management** with token refresh
- **FPL-specific service** for all Fantasy Premier League endpoints
- **Auth service** for user management
- **Proper error handling** with custom error types
- **Request/response interceptors** for consistent handling

### 6. WebSocket Integration
- **Real-time connection** with automatic reconnection
- **Event-driven architecture** for live updates
- **FPL-specific events** (price changes, deadlines, etc.)
- **React Context integration** for easy consumption
- **Background/foreground handling** for mobile lifecycle
- **Connection status tracking** with UI indicators

### 7. TypeScript Configuration
- **Strict TypeScript** configuration with path mapping
- **Comprehensive type definitions** for all app entities
- **Navigation types** for type-safe routing
- **API response types** for consistent data handling
- **Theme types** for design system consistency

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- Expo CLI
- iOS Simulator (for iOS development)
- Android Studio (for Android development)

### Installation

1. **Install dependencies:**
```bash
npm install
```

2. **Set up environment variables:**
```bash
# Create .env file with your API endpoints
EXPO_PUBLIC_API_BASE_URL=http://localhost:5000/api
EXPO_PUBLIC_WS_URL=ws://localhost:3001/ws
```

3. **Start the development server:**
```bash
npm start
```

4. **Run on specific platforms:**
```bash
# iOS
npm run ios

# Android
npm run android

# Web
npm run web
```

## 📁 Key Directories

### `/src/components/base/`
Reusable UI components that form the foundation of the app:
- `Button.tsx` - Multi-variant button component
- `Card.tsx` - Container component with elevation
- `LoadingSpinner.tsx` - Loading states with overlay support
- `Text.tsx` - Typography component with theme variants
- `Input.tsx` - Form input with validation and icons

### `/src/navigation/`
Navigation structure using React Navigation 6:
- `RootNavigator.tsx` - Main navigation controller
- `MainNavigator.tsx` - Bottom tab navigation
- `stacks/` - Individual stack navigators for each section

### `/src/services/`
External service integrations:
- `api/ApiClient.ts` - Core HTTP client with auth and retry
- `api/FPLService.ts` - Fantasy Premier League API integration
- `websocket/WebSocketClient.ts` - Real-time communication

### `/src/store/`
State management with Redux Toolkit:
- `slices/` - Redux slices for different data domains
- `api/fplApi.ts` - RTK Query API definitions
- `index.ts` - Store configuration with persistence

### `/src/theme/`
Design system implementation:
- `colors.ts` - Color palette with light/dark variants
- `typography.ts` - Font scales and text styles
- `spacing.ts` - Layout spacing and border radius
- `shadows.ts` - Platform-specific shadow styles

## 🎨 Theme System

The app includes a comprehensive theme system supporting:

- **Light/Dark modes** with automatic system detection
- **FPL-specific colors** for player positions and fixture difficulty
- **Consistent spacing** using an 8px grid system
- **Typography scale** with semantic variants (h1-h6, body, caption)
- **Platform shadows** optimized for iOS and Android

## 🔄 State Management

Redux Toolkit slices manage different aspects of app state:

- **authSlice** - User authentication and tokens
- **fplSlice** - FPL data (players, teams, gameweeks)
- **recommendationSlice** - AI recommendations and predictions
- **uiSlice** - UI state, modals, notifications
- **userSlice** - User preferences and settings

## 🌐 API Integration

The app integrates with both REST APIs and WebSocket connections:

### REST API Features:
- Automatic token refresh
- Request retry with exponential backoff
- Comprehensive error handling
- RTK Query for efficient data fetching

### WebSocket Features:
- Real-time price change notifications
- Gameweek updates and deadline alerts
- League standings updates
- AI recommendation notifications

## 📱 Mobile-First Features

- **Offline support** with data persistence
- **Background app handling** for real-time connections
- **Native navigation** with proper back button handling
- **Accessibility support** with proper labels and roles
- **Error boundaries** for graceful error handling
- **Loading states** for all async operations

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

## 🔧 Development Scripts

```bash
# Development
npm start              # Start Expo development server
npm run android        # Run on Android device/emulator
npm run ios           # Run on iOS device/simulator

# Code Quality
npm run lint          # Run ESLint
npm run lint:fix      # Fix ESLint issues
npm run type-check    # Run TypeScript type checking
npm run format        # Format code with Prettier

# Building
npm run build:android # Build Android APK
npm run build:ios     # Build iOS archive
npm run build:all     # Build for all platforms

# Maintenance
npm run clean         # Clear Expo cache
npm run doctor        # Check Expo setup
```

## 🏗️ Production Deployment

The app is configured for deployment with:

- **Expo Application Services (EAS)** for building and submission
- **Over-the-air updates** for instant app updates
- **Environment-specific configurations**
- **Code signing** for both iOS and Android
- **Store optimization** with proper metadata and assets

## 🔒 Security Features

- **JWT token management** with secure storage
- **API request authentication** with automatic token refresh
- **Input validation** on all forms
- **Error boundary protection** against crashes
- **Secure WebSocket connections** with token validation

## 📊 Performance Optimizations

- **Lazy loading** for screens and components
- **Memoized selectors** for Redux state
- **Optimistic updates** for better UX
- **Image optimization** and caching
- **Bundle splitting** for faster load times

## 🎯 Next Steps

With this foundation complete, you can now:

1. **Implement specific screens** using the base components
2. **Connect to your AI recommendation service**
3. **Add push notifications** for real-time alerts
4. **Implement offline caching** strategies
5. **Add analytics and crash reporting**
6. **Set up CI/CD pipelines** for automated deployment

The app foundation is production-ready with all modern React Native best practices, comprehensive TypeScript support, and a scalable architecture that can grow with your FPL application needs.

---

**Built with ❤️ for the FPL community**