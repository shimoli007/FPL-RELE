const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const IS_PREVIEW = process.env.EAS_BUILD_PROFILE === 'preview';

export default {
  expo: {
    name: IS_PRODUCTION ? 'FPL Manager' : IS_PREVIEW ? 'FPL Manager (Preview)' : 'FPL Manager (Dev)',
    slug: 'fpl-manager-app',
    version: process.env.APP_VERSION || '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    splash: {
      image: './assets/splash.png',
      resizeMode: 'contain',
      backgroundColor: '#ffffff'
    },
    assetBundlePatterns: [
      '**/*'
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: IS_PRODUCTION 
        ? 'com.fplapp.mobile' 
        : IS_PREVIEW 
          ? 'com.fplapp.mobile.preview' 
          : 'com.fplapp.mobile.dev',
      buildNumber: process.env.BUILD_NUMBER || '1',
      infoPlist: {
        UIBackgroundModes: ['background-fetch', 'remote-notification'],
        NSCameraUsageDescription: 'This app uses camera to scan player cards and team formations.',
        NSLocationWhenInUseUsageDescription: 'Location is used to find nearby FPL events and meetups.',
        ITSAppUsesNonExemptEncryption: false
      },
      config: {
        usesNonExemptEncryption: false
      },
      associatedDomains: IS_PRODUCTION ? ['applinks:fpl-app.com'] : [],
      googleServicesFile: process.env.GOOGLE_SERVICES_PLIST || './ios/GoogleService-Info.plist'
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#FFFFFF'
      },
      package: IS_PRODUCTION 
        ? 'com.fplapp.mobile' 
        : IS_PREVIEW 
          ? 'com.fplapp.mobile.preview' 
          : 'com.fplapp.mobile.dev',
      versionCode: parseInt(process.env.BUILD_NUMBER) || 1,
      permissions: [
        'INTERNET',
        'ACCESS_NETWORK_STATE',
        'WRITE_EXTERNAL_STORAGE',
        'READ_EXTERNAL_STORAGE',
        'CAMERA',
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
        'VIBRATE',
        'WAKE_LOCK',
        'RECEIVE_BOOT_COMPLETED'
      ],
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON || './android/app/google-services.json',
      intentFilters: IS_PRODUCTION ? [
        {
          action: 'VIEW',
          autoVerify: true,
          data: [
            {
              scheme: 'https',
              host: 'fpl-app.com'
            }
          ],
          category: ['BROWSABLE', 'DEFAULT']
        }
      ] : []
    },
    web: {
      favicon: './assets/favicon.png',
      bundler: 'metro'
    },
    plugins: [
      'expo-router',
      [
        'expo-notifications',
        {
          icon: './assets/notification-icon.png',
          color: '#ffffff',
          defaultChannel: 'default'
        }
      ],
      [
        'expo-location',
        {
          locationAlwaysAndWhenInUsePermission: 'Allow $(PRODUCT_NAME) to use your location for finding nearby FPL events.'
        }
      ],
      [
        'expo-camera',
        {
          cameraPermission: 'Allow $(PRODUCT_NAME) to access your camera for scanning player cards.'
        }
      ],
      'expo-font',
      [
        'expo-build-properties',
        {
          android: {
            compileSdkVersion: 34,
            targetSdkVersion: 34,
            buildToolsVersion: '34.0.0'
          },
          ios: {
            deploymentTarget: '13.0'
          }
        }
      ]
    ],
    extra: {
      eas: {
        projectId: process.env.EAS_PROJECT_ID || 'your-project-id'
      },
      apiUrl: IS_PRODUCTION 
        ? 'https://api.fpl-app.com' 
        : IS_PREVIEW 
          ? 'https://staging-api.fpl-app.com' 
          : 'http://localhost:5000',
      websocketUrl: IS_PRODUCTION 
        ? 'wss://ws.fpl-app.com' 
        : IS_PREVIEW 
          ? 'wss://staging-ws.fpl-app.com' 
          : 'ws://localhost:3001',
      environment: IS_PRODUCTION ? 'production' : IS_PREVIEW ? 'preview' : 'development',
      buildProfile: process.env.EAS_BUILD_PROFILE || 'development',
      buildNumber: process.env.BUILD_NUMBER || '1',
      gitCommitHash: process.env.EXPO_PUBLIC_GIT_COMMIT_HASH || 'unknown'
    },
    updates: {
      url: `https://u.expo.dev/${process.env.EAS_PROJECT_ID || 'your-project-id'}`
    },
    runtimeVersion: {
      policy: 'sdkVersion'
    },
    owner: process.env.EXPO_OWNER || 'your-expo-username'
  }
};