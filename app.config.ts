import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Bundle IDs: replace [CLIENT_BUNDLE_ID] placeholders with the client's
 * Apple / Play identifiers before store submission.
 */
const IOS_BUNDLE_ID = process.env.IOS_BUNDLE_ID ?? 'com.saferadius.app'; // [CLIENT_BUNDLE_ID]
const ANDROID_PACKAGE = process.env.ANDROID_PACKAGE ?? 'com.saferadius.app'; // [CLIENT_BUNDLE_ID]
const APP_CHANNEL = process.env.EXPO_PUBLIC_APP_CHANNEL ?? 'development';
/** Maps SDK key from EAS env / local .env. Empty string is treated as missing. */
const GOOGLE_MAPS_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim() || undefined;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'SafeRadius',
  slug: 'saferadius',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'saferadius',
  userInterfaceStyle: 'automatic',
  ios: {
    supportsTablet: true,
    bundleIdentifier: IOS_BUNDLE_ID,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'SafeRadius uses your location while the app is open to show nearby crime reports, emergency services, your selected search radius, and (if you opt in) to share your live location with your team.',
      NSPhotoLibraryUsageDescription:
        'SafeRadius uses your photo library so you can set a profile avatar for your team.',
      // No NSLocationAlways* / background location keys — foreground only.
      // Standard HTTPS only; skips the export-compliance question on each TestFlight upload.
      ITSAppUsesNonExemptEncryption: false,
    },
    config: {
      googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    },
  },
  android: {
    package: ANDROID_PACKAGE,
    adaptiveIcon: {
      backgroundColor: '#0B1220',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'POST_NOTIFICATIONS',
      'READ_MEDIA_IMAGES',
    ],
    // Foreground-only: never allow a dependency to add Always / background location.
    blockedPermissions: ['android.permission.ACCESS_BACKGROUND_LOCATION'],
    intentFilters: [
      {
        action: 'VIEW',
        category: ['BROWSABLE', 'DEFAULT'],
        data: [{ scheme: 'saferadius' }],
      },
    ],
    config: {
      googleMaps: {
        apiKey: GOOGLE_MAPS_API_KEY,
      },
    },
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        image: './assets/images/splash-icon.png',
        resizeMode: 'contain',
        backgroundColor: '#0B1220',
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'SafeRadius uses your location while the app is open to show nearby crime reports, emergency services, your selected search radius, and (if you opt in) to share your live location with your team.',
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      },
    ],
    [
      'expo-image-picker',
      {
        photosPermission:
          'SafeRadius uses your photo library so you can set a profile avatar for your team.',
      },
    ],
    [
      'expo-notifications',
      {
        color: '#0F766E',
      },
    ],
    'expo-sharing',
    'expo-secure-store',
    // SDK 58 applies the versioned react-native-maps plugin. Pass the Android
    // Maps SDK key here as well as android.config.googleMaps.apiKey so prebuild
    // writes com.google.android.geo.API_KEY into the manifest.
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: GOOGLE_MAPS_API_KEY,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
    },
    appChannel: APP_CHANNEL,
  },
});
