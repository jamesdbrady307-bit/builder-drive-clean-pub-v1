const baseConfig = require('./app.json');

module.exports = ({ config }) => {
  const expo = {
    ...(baseConfig.expo || {}),
    ...(config || {}),
  };
  const mapboxPublicToken =
    process.env.EXPO_PUBLIC_MAPBOX_TOKEN ||
    process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
    '';
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
  const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';
  const routePhotoBucket = process.env.EXPO_PUBLIC_ROUTE_PHOTO_BUCKET || 'route-photos';

  return {
    ...expo,
    scheme: Array.from(new Set([...(Array.isArray(expo.scheme) ? expo.scheme : expo.scheme ? [expo.scheme] : []), 'builderdriveclean'])),
    userInterfaceStyle: 'dark',
    splash: {
      ...(expo.splash || {}),
      backgroundColor: '#05070c',
    },
    ios: {
      ...(expo.ios || {}),
      infoPlist: {
        ...(expo.ios?.infoPlist || {}),
        NSSupportsLiveActivities: true,
        NSSupportsLiveActivitiesFrequentUpdates: true,
      },
    },
    android: {
      ...(expo.android || {}),
      adaptiveIcon: {
        ...(expo.android?.adaptiveIcon || {}),
        backgroundColor: '#05070c',
      },
    },
    plugins: [
      [
        '@rnmapbox/maps',
        {
          RNMapboxMapsVersion: '11.18.2',
        },
      ],
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            'Allow Builder Drive to use your location for live route maps and drive telemetry.',
          locationAlwaysAndWhenInUsePermission:
            'Allow Builder Drive to keep tracking an active drive when your phone is locked or the app is in the background.',
          isIosBackgroundLocationEnabled: true,
          isAndroidBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: true,
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'Allow Builder Drive to pick a route photo so it can be shared with the Builder Drive community.',
        },
      ],
    ],
    extra: {
      ...(expo.extra || {}),
      mapboxPublicToken,
      supabaseUrl,
      supabasePublishableKey,
      routePhotoBucket,
      mapboxSearchBaseUrl:
        process.env.EXPO_PUBLIC_MAPBOX_SEARCH_BASE_URL || 'https://api.mapbox.com/search/searchbox/v1',
      mapboxDirectionsBaseUrl:
        process.env.EXPO_PUBLIC_MAPBOX_DIRECTIONS_BASE_URL || 'https://api.mapbox.com/directions/v5/mapbox',
    },
  };
};
