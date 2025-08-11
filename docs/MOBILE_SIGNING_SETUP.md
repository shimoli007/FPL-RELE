# Mobile App Signing and Distribution Setup

## Overview

This guide provides comprehensive instructions for setting up code signing and distribution for the FPL mobile application across different environments and platforms.

## Prerequisites

### iOS Requirements

- Apple Developer Account (Individual or Organization)
- Xcode installed on macOS
- App Store Connect access
- Valid Apple ID with 2FA enabled

### Android Requirements

- Google Play Console account
- Android Studio installed
- Java Development Kit (JDK) 17+
- Google Cloud Service Account (for Play Console API)

## iOS Code Signing Setup

### 1. Create Certificates

#### Development Certificate
```bash
# Create Certificate Signing Request (CSR)
openssl req -new -newkey rsa:2048 -nodes -keyout ios_development.key -out ios_development.csr

# Upload CSR to Apple Developer Portal
# Download the generated certificate: ios_development.cer
```

#### Distribution Certificate
```bash
# Create CSR for distribution
openssl req -new -newkey rsa:2048 -nodes -keyout ios_distribution.key -out ios_distribution.csr

# Upload CSR to Apple Developer Portal
# Download the generated certificate: ios_distribution.cer
```

### 2. Convert Certificates to P12 Format

```bash
# Convert development certificate
openssl x509 -in ios_development.cer -inform DER -out ios_development.pem -outform PEM
openssl pkcs12 -export -inkey ios_development.key -in ios_development.pem -out ios_development.p12

# Convert distribution certificate
openssl x509 -in ios_distribution.cer -inform DER -out ios_distribution.pem -outform PEM
openssl pkcs12 -export -inkey ios_distribution.key -in ios_distribution.pem -out ios_distribution.p12
```

### 3. Create Provisioning Profiles

#### App Store Provisioning Profile
1. Go to Apple Developer Portal → Certificates, Identifiers & Profiles
2. Create App ID: `com.fplapp.mobile`
3. Enable required capabilities:
   - Push Notifications
   - Background Modes
   - Associated Domains
   - Network Extensions (if needed)
4. Create Distribution Provisioning Profile
5. Download the profile: `FPL_App_Store.mobileprovision`

#### Development Provisioning Profile
1. Create Development Provisioning Profile
2. Add development devices
3. Download: `FPL_Development.mobileprovision`

### 4. Store iOS Secrets in GitHub

Create the following GitHub secrets:

```bash
# Base64 encode certificates and profiles
base64 -i ios_distribution.p12 | tr -d '\n'
base64 -i FPL_App_Store.mobileprovision | tr -d '\n'

# Add to GitHub Secrets:
IOS_DISTRIBUTION_CERTIFICATE=<base64-encoded-p12>
IOS_DIST_CERT_PASSWORD=<p12-password>
IOS_PROVISIONING_PROFILE=<base64-encoded-mobileprovision>
APPLE_ID=<your-apple-id>
ASC_APP_ID=<app-store-connect-app-id>
APPLE_TEAM_ID=<apple-team-id>
```

## Android Code Signing Setup

### 1. Generate Keystore

```bash
# Generate production keystore
keytool -genkey -v -keystore fpl-production.jks -keyalg RSA -keysize 2048 -validity 25000 -alias fpl-key

# Verify keystore
keytool -list -v -keystore fpl-production.jks -alias fpl-key
```

### 2. Extract Key Information

```bash
# Get key fingerprints (needed for Firebase, Google Play, etc.)
keytool -list -v -keystore fpl-production.jks -alias fpl-key

# SHA1 Fingerprint: XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX
# SHA256 Fingerprint: XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX
```

### 3. Create Google Play Service Account

1. Go to Google Cloud Console
2. Create new project or select existing
3. Enable Google Play Android Developer API
4. Create Service Account
5. Generate JSON key file
6. Add Service Account to Google Play Console with appropriate permissions

### 4. Store Android Secrets in GitHub

```bash
# Base64 encode keystore
base64 -i fpl-production.jks | tr -d '\n'

# Base64 encode service account JSON
base64 -i google-play-service-account.json | tr -d '\n'

# Add to GitHub Secrets:
ANDROID_KEYSTORE_BASE64=<base64-encoded-keystore>
ANDROID_KEYSTORE_PASSWORD=<keystore-password>
ANDROID_KEY_ALIAS=fpl-key
ANDROID_KEY_PASSWORD=<key-password>
GOOGLE_SERVICE_ACCOUNT_KEY_BASE64=<base64-encoded-json>
```

## Firebase Setup

### 1. Create Firebase Projects

```bash
# Production project
firebase projects:create fpl-app-prod

# Staging project
firebase projects:create fpl-app-staging

# Development project
firebase projects:create fpl-app-dev
```

### 2. Configure Firebase Apps

#### iOS Configuration
1. Add iOS app to Firebase project
2. Bundle ID: `com.fplapp.mobile` (production), `com.fplapp.mobile.preview` (staging)
3. Download `GoogleService-Info.plist`
4. Enable required services:
   - Authentication
   - Cloud Firestore
   - Cloud Messaging
   - Analytics
   - Crashlytics
   - App Distribution

#### Android Configuration
1. Add Android app to Firebase project
2. Package name: `com.fplapp.mobile` (production), `com.fplapp.mobile.preview` (staging)
3. Add SHA1 fingerprint from keystore
4. Download `google-services.json`
5. Enable same services as iOS

### 3. Store Firebase Configuration

```bash
# Base64 encode configuration files
base64 -i GoogleService-Info-prod.plist | tr -d '\n'
base64 -i GoogleService-Info-staging.plist | tr -d '\n'
base64 -i google-services-prod.json | tr -d '\n'
base64 -i google-services-staging.json | tr -d '\n'

# Create service account for Firebase CLI
firebase projects:list
firebase service-account:create firebase-service-account.json

# Add to GitHub Secrets:
FIREBASE_SERVICE_ACCOUNT=<service-account-json-content>
FIREBASE_ANDROID_APP_ID_PROD=<android-app-id>
FIREBASE_IOS_APP_ID_PROD=<ios-app-id>
FIREBASE_ANDROID_APP_ID_STAGING=<android-app-id>
FIREBASE_IOS_APP_ID_STAGING=<ios-app-id>
```

## Expo/EAS Configuration

### 1. Create Expo Account and Project

```bash
# Install EAS CLI
npm install -g eas-cli@latest

# Login to Expo
eas login

# Initialize project
cd fpl-mobile-app/mobile
eas build:configure
```

### 2. Configure EAS Credentials

```bash
# Configure iOS credentials
eas credentials:configure -p ios

# Configure Android credentials
eas credentials:configure -p android
```

### 3. Store Expo Secrets

```bash
# Get Expo authentication token
eas auth:token

# Add to GitHub Secrets:
EXPO_TOKEN=<expo-auth-token>
EXPO_USERNAME=<expo-username>
EAS_PROJECT_ID=<project-id>
EXPO_OWNER=<expo-owner>
```

## Environment-Specific Configuration

### Development Environment

```json
{
  "apiUrl": "http://localhost:5000",
  "websocketUrl": "ws://localhost:3001",
  "bundleId": "com.fplapp.mobile.dev",
  "packageName": "com.fplapp.mobile.dev",
  "firebaseProject": "fpl-app-dev",
  "buildType": "debug"
}
```

### Staging Environment

```json
{
  "apiUrl": "https://staging-api.fpl-app.com",
  "websocketUrl": "wss://staging-ws.fpl-app.com",
  "bundleId": "com.fplapp.mobile.preview",
  "packageName": "com.fplapp.mobile.preview",
  "firebaseProject": "fpl-app-staging",
  "buildType": "release"
}
```

### Production Environment

```json
{
  "apiUrl": "https://api.fpl-app.com",
  "websocketUrl": "wss://ws.fpl-app.com",
  "bundleId": "com.fplapp.mobile",
  "packageName": "com.fplapp.mobile",
  "firebaseProject": "fpl-app-prod",
  "buildType": "release"
}
```

## Security Best Practices

### 1. Keystore Security

- Store keystores in secure location with backup
- Use strong passwords (minimum 12 characters)
- Limit keystore access to authorized personnel only
- Regular security audits of signing certificates

### 2. Secret Management

```bash
# Rotate secrets regularly (every 90 days)
# Use GitHub Dependabot for dependency updates
# Enable secret scanning

# Example secret rotation script
./scripts/rotate-signing-secrets.sh
```

### 3. Certificate Monitoring

```bash
# Monitor certificate expiration
openssl x509 -in ios_distribution.pem -noout -dates
keytool -list -v -keystore fpl-production.jks -alias fpl-key | grep "Valid from"

# Set up alerts 30 days before expiration
```

## Distribution Setup

### App Store Connect

1. Create app listing
2. Configure app information
3. Set up TestFlight for beta testing
4. Configure App Store review information
5. Set up pricing and availability

### Google Play Console

1. Create app listing
2. Configure store listing
3. Set up internal testing track
4. Configure closed/open testing
5. Set up production release

### Firebase App Distribution

```bash
# Configure distribution groups
firebase appdistribution:group:create internal-testers
firebase appdistribution:group:create external-testers

# Add testers
firebase appdistribution:testers:add --file testers.txt
```

## Troubleshooting

### Common iOS Issues

1. **Provisioning Profile Issues**
   ```bash
   # Clean derived data
   rm -rf ~/Library/Developer/Xcode/DerivedData
   
   # Refresh profiles
   fastlane match development --readonly
   ```

2. **Certificate Expiration**
   ```bash
   # Check certificate validity
   openssl x509 -in certificate.pem -noout -dates
   ```

### Common Android Issues

1. **Keystore Problems**
   ```bash
   # Verify keystore
   keytool -list -keystore keystore.jks
   
   # Check key information
   keytool -list -v -keystore keystore.jks -alias key-alias
   ```

2. **Build Issues**
   ```bash
   # Clean build
   cd android
   ./gradlew clean
   
   # Verify signing configuration
   ./gradlew signingReport
   ```

### EAS Build Issues

```bash
# Check build status
eas build:list

# View build logs
eas build:view BUILD_ID

# Cancel stuck builds
eas build:cancel BUILD_ID
```

## Automation Scripts

### Certificate Renewal Script

```bash
#!/bin/bash
# scripts/renew-certificates.sh

echo "🔄 Starting certificate renewal process..."

# Check iOS certificate expiration
if openssl x509 -checkend 2592000 -noout -in ios_distribution.pem; then
    echo "✅ iOS certificate is valid for at least 30 days"
else
    echo "⚠️ iOS certificate expires within 30 days - manual renewal required"
fi

# Check Android keystore
EXPIRY=$(keytool -list -v -keystore fpl-production.jks -alias fpl-key -storepass "$KEYSTORE_PASS" | grep "Valid until" | cut -d: -f2-)
echo "📅 Android key valid until: $EXPIRY"
```

### Build and Distribution Script

```bash
#!/bin/bash
# scripts/build-and-distribute.sh

ENVIRONMENT=${1:-development}
PLATFORM=${2:-both}

echo "🚀 Building for $ENVIRONMENT environment, platform: $PLATFORM"

# Set environment variables
export EAS_BUILD_PROFILE=$ENVIRONMENT
export NODE_ENV=$ENVIRONMENT

# Build with EAS
if [ "$PLATFORM" = "both" ]; then
    eas build --platform all --profile $ENVIRONMENT --non-interactive
elif [ "$PLATFORM" = "ios" ]; then
    eas build --platform ios --profile $ENVIRONMENT --non-interactive
elif [ "$PLATFORM" = "android" ]; then
    eas build --platform android --profile $ENVIRONMENT --non-interactive
fi

echo "✅ Build completed for $ENVIRONMENT"
```

## Support and Maintenance

### Regular Tasks

1. **Weekly**
   - Monitor build pipeline status
   - Check certificate validity
   - Review distribution metrics

2. **Monthly**
   - Update dependencies
   - Review security settings
   - Rotate development certificates

3. **Quarterly**
   - Full security audit
   - Certificate renewal planning
   - Distribution strategy review

### Contact Information

- **iOS Issues**: ios-team@fpl-app.com
- **Android Issues**: android-team@fpl-app.com
- **Security Concerns**: security@fpl-app.com
- **General Support**: mobile-support@fpl-app.com

---

**Note**: Always test signing and distribution processes in staging environment before applying to production!