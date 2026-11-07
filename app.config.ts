import type { ConfigContext, ExpoConfig } from 'expo/config';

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
    bundleIdentifier: 'com.saferadius.app',
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'SafeRadius uses your location while the app is open to show nearby crime reports, emergency services, your selected search radius, and (if you opt in) to share your live location with your team.',
      NSPhotoLibraryUsageDescription:
        'SafeRadius uses your photo library so you can set a profile avatar for your team.',
    },
    config: {
      googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
    },
  },
  android: {
    package: 'com.saferadius.app',
    adaptiveIcon: {
      backgroundColor: '#0B1220',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
    config: {
      googleMaps: {
        apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY,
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
        // Remote push requires a development build / EAS (not Expo Go on Android SDK 53+).
        color: '#0F766E',
      },
    ],
    'expo-sharing',
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID,
    },
  },
});
