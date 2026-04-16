import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Modal,
  Animated,
  Easing,
  Platform,
  Image,
  ImageBackground,
  PanResponder,
  TextInput,
  ActivityIndicator,
  Dimensions,
  Keyboard,
  AppState,
  Linking,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import Constants from 'expo-constants';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Path, Rect, Stop } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MAP_FILTER_CHIPS,
  ROUTE_AREA_OPTIONS,
  ROUTE_CATEGORY_OPTIONS,
  ROUTE_DIFFICULTY_OPTIONS,
  ROUTE_DRIVE_STYLE_OPTIONS,
  ROUTE_LENGTH_OPTIONS,
  ROUTE_STATE_OPTIONS,
  ROUTES,
} from './routeData';
import {
  ACHIEVEMENT_DEFINITIONS,
  DEFAULT_ACHIEVEMENT_STORE,
  DEFAULT_APP_PREFERENCES,
  DEFAULT_CUSTOM_ROUTES_STORE,
  DEFAULT_PLANNER_PREVIEW,
  DEFAULT_PLACE_SEARCH_STORE,
  DEFAULT_POI_STORE,
  DEFAULT_RECENT_SEARCHES_STORE,
  DEFAULT_ROUTE_LIBRARY_STATE,
  DEFAULT_SAVED_DESTINATIONS_STORE,
  DEFAULT_USER_PROGRESS,
  DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
  MAP_THEME_OPTIONS,
  POI_CATEGORY_MODES,
  POINTS_OF_INTEREST,
  POPULAR_PLACE_CATEGORIES,
  PRESET_DESTINATION_LABELS,
  ROUTE_PRESENTATION,
  SECRET_ACHIEVEMENT_DEFINITIONS,
  STORAGE_KEY,
  TAB_SCREENS,
  VISIBLE_ACHIEVEMENT_DEFINITIONS,
  createDemoUserProgress,
} from './productData';
import {
  CLOUD_BACKUP_VERSION,
  ensureUserProfile,
  hasSupabaseConfig as hasSupabaseBackendConfig,
  loadCloudAppState,
  loadRouteCommunityPhotos,
  supabase,
  syncAchievementProgress,
  syncDriveHistory,
  syncSavedRoutes,
  syncUserPreferences,
  uploadRouteCommunityPhoto,
  updateProfileIdentity,
} from './lib/supabaseBackend';
import './lib/backgroundDriveTask';
import {
  ACTIVE_DRIVE_BACKGROUND_TASK,
  DRIVE_SESSION_STATES,
  clearPersistedDriveSession,
  clearQueuedCompletedDrives,
  loadPersistedDriveSession,
  loadQueuedCompletedDrives,
  mergeForegroundStateIntoPersistedDrive,
  normalizePersistedDriveSession,
  queueCompletedDriveFromPersistedSession,
  restoreNavigationSessionFromPersistedSession,
  restorePassiveTrackingFromPersistedSession,
  savePersistedDriveSession,
  setPersistedDriveAppState,
} from './lib/driveSessionStore';
import {
  DRIVE_LIVE_ACTIVITY_DEEP_LINK_PREFIX,
  endDriveLiveActivity,
  getDriveLiveActivityDeepLink,
  isDriveLiveActivitySupported,
  startDriveLiveActivity,
  updateDriveLiveActivity,
} from './lib/liveActivity';

const NORTH_BAY_REGION = {
  latitude: 38.227,
  longitude: -122.72,
  latitudeDelta: 0.98,
  longitudeDelta: 0.92,
};

const ROUTE_TYPE_FILTER_CHIPS = MAP_FILTER_CHIPS.filter((chip) => chip.id !== 'all');
const ROUTE_TYPE_FILTER_IDS = ROUTE_TYPE_FILTER_CHIPS.map((chip) => chip.id);
const ROUTE_TYPE_FILTER_ID_SET = new Set(ROUTE_TYPE_FILTER_IDS);
const ROUTE_LIBRARY_VIEW_OPTIONS = ['all', 'favorites', 'saved', 'completed', 'new', 'nearby', 'custom'];
const ROUTE_LIBRARY_SORT_OPTIONS = ['recommended', 'distance', 'eta', 'difficulty', 'recent'];
const DRIVE_ROUTE_EDGE_PADDING = { top: 140, right: 54, bottom: 260, left: 54 };
const DRIVE_CAMERA_FOLLOW_PADDING = { paddingTop: 128, paddingRight: 28, paddingBottom: 232, paddingLeft: 28 };
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_COLLAPSED_PEEK = 84;
const EXPLORE_SHEET_COLLAPSED_PEEK = 88;
const MAP_TELEMETRY_SHEET_MAX_HEIGHT = Math.min(SCREEN_HEIGHT * 0.82, 660);
const PLANNER_SHEET_MAX_HEIGHT = Math.min(SCREEN_HEIGHT * 0.84, 700);
const DRIVE_SHEET_MAX_HEIGHT = Math.min(SCREEN_HEIGHT * 0.94, 780);
const DRIVE_SHEET_COLLAPSED_PEEK = 112;
const DRIVE_COMPLETION_MAX_HEIGHT = Math.min(SCREEN_HEIGHT * 0.95, 860);
const MAP_TELEMETRY_SHEET_TRAVEL = MAP_TELEMETRY_SHEET_MAX_HEIGHT - EXPLORE_SHEET_COLLAPSED_PEEK;
const PLANNER_SHEET_TRAVEL = PLANNER_SHEET_MAX_HEIGHT - EXPLORE_SHEET_COLLAPSED_PEEK;
const DRIVE_SHEET_TRAVEL = DRIVE_SHEET_MAX_HEIGHT - DRIVE_SHEET_COLLAPSED_PEEK;
const MAP_TELEMETRY_SHEET_SNAP_POINTS = [0.1, 0.54, 1];
const PLANNER_SHEET_SNAP_POINTS = [0.1, 0.56, 1];
const DRIVE_SHEET_SNAP_POINTS = [0.12, 0.58, 1];
const FLOATING_TAB_BUBBLE_HEIGHT = 52;
const FLOATING_TAB_BOTTOM_OFFSET = 18;
const FLOATING_TAB_CONTENT_BREATHING_ROOM = 24;
const sanitizeMapVisibleFilters = (filters = []) => filters.filter((id) => ROUTE_TYPE_FILTER_ID_SET.has(id));
const SETTINGS_ACCENT_OPTIONS = [
  { id: 'blue', label: 'System Blue', color: '#60a5fa' },
  { id: 'cyan', label: 'Electric Cyan', color: '#22d3ee' },
  { id: 'amber', label: 'Golden Route', color: '#f59e0b' },
  { id: 'green', label: 'Scenic Green', color: '#22c55e' },
  { id: 'purple', label: 'Achievement Violet', color: '#a855f7' },
];
const SETTINGS_LANDSCAPE_OPTIONS = [
  { value: 'vineyard', label: 'Vineyard' },
  { value: 'mountain', label: 'Mountain' },
  { value: 'lake', label: 'Lake' },
];
const SETTINGS_SPEED_HUD_OPTIONS = [
  { value: 'bottom-left', label: 'Left' },
  { value: 'bottom-right', label: 'Right' },
];
const SETTINGS_DENSITY_OPTIONS = [
  { value: 'compact', label: 'Compact' },
  { value: 'standard', label: 'Standard' },
  { value: 'airy', label: 'Airy' },
];
const SETTINGS_THEME_MODE_OPTIONS = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
];
const SETTINGS_SHEET_HEIGHT_OPTIONS = [
  { value: 'preview', label: 'Preview' },
  { value: 'half', label: 'Half' },
  { value: 'immersive', label: 'Immersive' },
];
const SETTINGS_CONFIRMATION_EMAIL_OPTIONS = [
  { value: 'essential', label: 'Essential' },
  { value: 'standard', label: 'Standard' },
  { value: 'verbose', label: 'Detailed' },
];
const SETTINGS_UPDATE_INTERVAL_OPTIONS = [
  { value: 1, label: '1s' },
  { value: 2, label: '2s' },
  { value: 3, label: '3s' },
];
const SETTINGS_ETA_REFRESH_OPTIONS = [
  { value: 15, label: '15s' },
  { value: 30, label: '30s' },
  { value: 45, label: '45s' },
  { value: 60, label: '60s' },
];
const SETTINGS_DRIVING_GOAL_KEYS = [
  'weeklyGoalMiles',
  'monthlyScenicRoutesGoal',
  'longestRouteGoalMiles',
  'averageSpeedGoalMph',
  'driveStreakGoalDays',
  'fuelGoalGallons',
  'drivingTimeGoalHours',
  'achievementTargetCount',
  'destinationDiscoveryGoal',
];
const SETTINGS_NUMERIC_MIN = 0;
const SETTINGS_NUMERIC_MAX = 2000;
const SETTINGS_HOME_PAGE_ID = 'home';
const SETTINGS_PAGE_IDS = ['account', 'appearance', 'drive', 'telemetry', 'routes', 'goals', 'cloud', 'about'];
const DEFAULT_SETTINGS_PAGE = SETTINGS_HOME_PAGE_ID;
const MAP_INTERACTION_MODES = Object.freeze({
  FOLLOW: 'follow',
  MANUAL: 'manual',
  OVERVIEW: 'overview',
});
const PLACE_SEARCH_DEBOUNCE_MS = 320;
const DESTINATION_SHEET_TRAVEL = 224;
const CUSTOM_ROUTE_MIN_DISTANCE_MILES = 0.35;
const CUSTOM_ROUTE_MIN_POINTS = 8;
const DIRECTIONS_PROFILE = 'driving-traffic';
const NAVIGATION_OFF_ROUTE_THRESHOLD_METERS = 55;
const NAVIGATION_ARRIVAL_THRESHOLD_METERS = 45;
const NAVIGATION_MIN_REROUTE_INTERVAL_MS = 12000;
const NAVIGATION_REFRESH_INTERVAL_MS = 45000;
const NAVIGATION_LOCATION_TIME_INTERVAL_MS = 1000;
const PASSIVE_LOCATION_TIME_INTERVAL_MS = 3500;
const NAVIGATION_REROUTE_REQUIRED_STREAK = 2;
const NAVIGATION_PROGRESS_BACKTRACK_TOLERANCE_METERS = 18;
const NAVIGATION_PROGRESS_FORWARD_JUMP_MIN_METERS = 42;
const NAVIGATION_PROGRESS_FORWARD_JUMP_MAX_METERS = 175;
const ACTIVE_DRIVE_BACKGROUND_DISTANCE_INTERVAL = 6;
const ACTIVE_DRIVE_BACKGROUND_TIME_INTERVAL_MS = 3000;
const ACTIVE_DRIVE_BACKGROUND_DEFERRED_DISTANCE_METERS = 60;
const ACTIVE_DRIVE_BACKGROUND_DEFERRED_INTERVAL_MS = 45000;
const STORAGE_CORE_KEY = STORAGE_KEY;
const STORAGE_ROUTE_PHOTO_CACHE_KEY = `${STORAGE_KEY}:route-photo-cache-v1`;
const STORAGE_ROUTE_GEOMETRY_CACHE_KEY = `${STORAGE_KEY}:route-geometry-cache-v1`;
const MAPBOX_PUBLIC_TOKEN =
  process.env.EXPO_PUBLIC_MAPBOX_TOKEN ||
  process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN ||
  Constants.expoConfig?.extra?.mapboxPublicToken ||
  '';
const MAPBOX_STYLE_URLS = {
  'full-dark': 'mapbox://styles/mapbox/dark-v11',
  'dark-scenic': 'mapbox://styles/mapbox/navigation-night-v1',
  'dark-contrast': 'mapbox://styles/mapbox/dark-v11',
  'full-light': 'mapbox://styles/mapbox/light-v11',
  'light-guidance': 'mapbox://styles/mapbox/navigation-day-v1',
};
const MAPBOX_SEARCH_BASE_URL =
  Constants.expoConfig?.extra?.mapboxSearchBaseUrl || 'https://api.mapbox.com/search/searchbox/v1';
const MAPBOX_DIRECTIONS_BASE_URL =
  Constants.expoConfig?.extra?.mapboxDirectionsBaseUrl || 'https://api.mapbox.com/directions/v5/mapbox';
const BRAND_PRODUCT_NAME = 'Builder Drive';
const BRAND_CREATOR_NAME = 'Brady McKeever';
const BRAND_SIGNATURE = `crafted by ${BRAND_CREATOR_NAME}`;
const BRAND_EMAIL_SIGNATURE = `${BRAND_PRODUCT_NAME} by ${BRAND_CREATOR_NAME}`;
const APP_VERSION = Constants.expoConfig?.version || '1.0.0';
const CUSTOM_ROUTE_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=80';
const DEFAULT_ROUTE_PHOTO_STORE = Object.freeze({
  byRouteId: {},
  lastSyncedAt: null,
});
const ROUTE_GEOMETRY_STORE_VERSION = 1;
const DEFAULT_ROUTE_GEOMETRY_STORE = Object.freeze({
  version: ROUTE_GEOMETRY_STORE_VERSION,
  byRouteId: {},
  lastHydratedAt: null,
});
// Splash scenes seeded by launch time for variety across app startups
const SPLASH_SCENES = (() => {
  const launchSeed = Date.now() % 1000003;
  const allDisplayRoutes = [...ROUTES];
  const shuffled = allDisplayRoutes.sort((a, b) => {
    const seedHashA = hashStringWithSeed(`${a.id}-splash`, launchSeed);
    const seedHashB = hashStringWithSeed(`${b.id}-splash`, launchSeed);
    return seedHashA - seedHashB;
  });
  return shuffled.slice(0, Math.min(12, shuffled.length)).map((route) => ({
    id: route.id,
    title: route.name,
    subtitle: `${route.region} • ${route.tag}`,
    color: route.color,
    atmosphereLabel: route.atmosphereLabel,
    highlights: route.highlights,
  }));
})();
const SPLASH_SCENE_ROTATION_MS = 1650;
const SPLASH_TOTAL_DURATION_MS = 3000;
const SPLASH_BOOT_PROGRESS_DURATION_MS = 2280;
const STARTUP_ROUTE_HISTORY_LIMIT = 9;
const STARTUP_ROUTE_SURFACE_COUNT = 4;
const FALLBACK_MAP_COORDINATE = Object.freeze({
  latitude: NORTH_BAY_REGION.latitude,
  longitude: NORTH_BAY_REGION.longitude,
});
const DEFAULT_ACCOUNT_PROFILE = Object.freeze({
  id: null,
  email: '',
  displayName: 'Builder Driver',
  drivingIdentity: 'Builder Drive Member',
});
const DEFAULT_SYNC_METADATA = Object.freeze({
  pendingCloudSync: false,
  lastLocalMutationAt: null,
  lastSuccessfulCloudSyncAt: null,
  lastSyncError: null,
  retryCount: 0,
  dirtyPreferenceKeys: [],
  cloudBackupVersion: 0,
  cloudDataPresent: false,
  lastRestoreSource: 'none',
});
const CLOUD_STATUS_SYNC_DELAY_MS = 650;
const CLOUD_STATUS_SUCCESS_STICKY_MS = 4000;
const CLOUD_STATUS_RECENT_WINDOW_MS = 90 * 1000;
const IS_EXPO_GO_RUNTIME =
  Constants.executionEnvironment === 'storeClient' ||
  Constants.appOwnership === 'expo';

function formatCloudStatusTime(value) {
  if (!value) return '';
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) return '';
  return timestamp.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function sanitizeCloudErrorMessage(error, { phase = 'sync' } = {}) {
  const rawMessage = String(error?.message || error || '').toLowerCase();

  if (
    rawMessage.includes("public.profiles") ||
    rawMessage.includes("relation 'public.profiles'") ||
    rawMessage.includes('schema cache') ||
    (rawMessage.includes('profiles') && rawMessage.includes('relation'))
  ) {
    return 'Cloud temporarily unavailable';
  }

  if (
    rawMessage.includes('network') ||
    rawMessage.includes('fetch') ||
    rawMessage.includes('timeout') ||
    rawMessage.includes('timed out') ||
    rawMessage.includes('offline') ||
    rawMessage.includes('connection')
  ) {
    return 'Cloud temporarily unavailable';
  }

  if (
    rawMessage.includes('jwt') ||
    rawMessage.includes('auth') ||
    rawMessage.includes('session') ||
    rawMessage.includes('token')
  ) {
    return phase === 'restore' ? 'Cloud restore unavailable' : 'Sign in again to resume cloud backup';
  }

  return phase === 'restore' ? 'Cloud restore unavailable' : 'Cloud temporarily unavailable';
}

function buildCloudStatusPresentation({ cloudSyncState, syncMetadata, hasReliableCloudBackup }) {
  const lastSuccessfulSyncAt = syncMetadata?.lastSuccessfulCloudSyncAt || null;
  const lastSyncedTimeLabel = formatCloudStatusTime(lastSuccessfulSyncAt);
  const hasRecentSync =
    lastSuccessfulSyncAt &&
    Date.now() - new Date(lastSuccessfulSyncAt).getTime() <= CLOUD_STATUS_RECENT_WINDOW_MS;
  const persistentFailure = Boolean(syncMetadata?.lastSyncError && (syncMetadata?.retryCount || 0) >= 2);

  if (persistentFailure) {
    return {
      phase: 'persistent-error',
      label: 'Cloud temporarily unavailable',
      meta: 'Saved locally',
      helper: 'Saved locally. Retry automatically in background while Builder Drive keeps this device up to date.',
      showRetry: true,
    };
  }

  if (cloudSyncState === 'syncing') {
    return {
      phase: 'syncing',
      label: 'Syncing changes...',
      meta: 'Saved locally',
      helper: 'Saved locally until cloud backup completes.',
      showRetry: false,
    };
  }

  if (syncMetadata?.pendingCloudSync || syncMetadata?.lastSyncError) {
    return {
      phase: 'local-pending',
      label: 'Saved locally',
      meta: 'Retry automatically in background',
      helper: 'Local fallback stays active and Builder Drive will keep retrying cloud backup in the background.',
      showRetry: false,
    };
  }

  if (lastSuccessfulSyncAt || hasReliableCloudBackup) {
    return {
      phase: 'saved',
      label: 'All changes saved',
      meta: lastSuccessfulSyncAt
        ? hasRecentSync
          ? 'Synced just now'
          : `Last synced ${lastSyncedTimeLabel}`
        : 'Protected across reinstalls',
      helper: hasReliableCloudBackup
        ? 'History, progress, routes, and settings are backed up to your Builder Drive account.'
        : 'Changes are saved and Builder Drive is still finishing the first full cloud backup for this install.',
      showRetry: false,
    };
  }

  return {
    phase: 'ready',
    label: 'Cloud backup ready',
    meta: 'Waiting for first sync',
    helper: 'Cloud backup will begin automatically after your next saved change.',
    showRetry: false,
  };
}

let Mapbox = null;
let MAPBOX_NATIVE_LOAD_ERROR = null;
const AnimatedSvgPath = Animated.createAnimatedComponent(Path);

if (!IS_EXPO_GO_RUNTIME) {
  try {
    const mapboxModule = require('@rnmapbox/maps');
    Mapbox = mapboxModule.default || mapboxModule;
    if (MAPBOX_PUBLIC_TOKEN && typeof Mapbox?.setAccessToken === 'function') {
      Mapbox.setAccessToken(MAPBOX_PUBLIC_TOKEN);
    }
  } catch (error) {
    MAPBOX_NATIVE_LOAD_ERROR = error;
    Mapbox = null;
  }
}

function normalizeScreenKey(screenKey = 'home') {
  if (screenKey === 'map' || screenKey === 'planner') return 'explore';
  return screenKey;
}

function normalizeRoutePhotoEntry(value) {
  if (!value || typeof value !== 'object') return null;
  const routeId = String(value.routeId || value.route_id || '').trim();
  const photoUrl = String(value.photoUrl || value.photo_url || '').trim();
  const id = String(value.id || `${routeId}-${photoUrl}`).trim();

  if (!routeId || !photoUrl || !id) return null;

  return {
    id,
    routeId,
    photoUrl,
    uploadedAt: value.uploadedAt || value.createdAt || value.created_at || null,
    uploadedByName: value.uploadedByName || value.uploaded_by_name || value.metadata?.uploadedByName || 'Builder Driver',
    width: Number(value.width || 0) || null,
    height: Number(value.height || 0) || null,
  };
}

function normalizeRoutePhotoStorePayload(value) {
  const payload = value && typeof value === 'object' ? value : {};
  const byRouteId = Object.entries(payload.byRouteId || {}).reduce((accumulator, [routeId, entries]) => {
    const normalizedEntries = Array.isArray(entries)
      ? entries.map(normalizeRoutePhotoEntry).filter(Boolean).slice(0, 6)
      : [];

    if (normalizedEntries.length > 0) {
      accumulator[routeId] = normalizedEntries;
    }

    return accumulator;
  }, {});

  return {
    byRouteId,
    lastSyncedAt: payload.lastSyncedAt || null,
  };
}

function normalizeRouteGeometryRecord(value) {
  if (!value || typeof value !== 'object') return null;
  const routeId = String(value.routeId || '').trim();
  const status = String(value.status || '').trim() || 'missing';
  const polylineCoordinates = sanitizeCoordinates(value.polylineCoordinates || value.routeCoordinates || []);

  if (!routeId) return null;

  return {
    routeId,
    status,
    polylineCoordinates,
    distanceMiles: Number(value.distanceMiles || 0) || 0,
    estimatedDuration: Number(value.estimatedDuration || 0) || 0,
    verifiedAt: value.verifiedAt || null,
    source: value.source || 'unknown',
    errorCode: value.errorCode || null,
    errorMessage: value.errorMessage || null,
  };
}

function normalizeRouteGeometryStorePayload(value) {
  const payload = value && typeof value === 'object' ? value : {};
  const byRouteId = Object.entries(payload.byRouteId || {}).reduce((accumulator, [routeId, entry]) => {
    const normalized = normalizeRouteGeometryRecord({ routeId, ...(entry || {}) });
    if (normalized) {
      accumulator[routeId] = normalized;
    }
    return accumulator;
  }, {});

  return {
    version: ROUTE_GEOMETRY_STORE_VERSION,
    byRouteId,
    lastHydratedAt: payload.lastHydratedAt || null,
  };
}

function buildCorePersistedStatePayload({
  appPreferences,
  userProgress,
  achievementStore,
  placeSearchStore,
  poiStore,
  savedDestinationsStore,
  customRoutesStore,
  weeklyDriverScoreStore,
  recentSearchesStore,
  plannerPreview,
  routeLibraryState,
  syncMetadata,
}) {
  return {
    appPreferences,
    userProgress,
    achievementStore,
    placeSearchStore,
    poiStore,
    savedDestinationsStore,
    customRoutesStore,
    weeklyDriverScoreStore,
    recentSearchesStore,
    plannerPreview,
    routeLibraryState,
    syncMetadata,
  };
}

function mergeRoutePhotoIntoStore(previousStore, photo) {
  const normalizedPhoto = normalizeRoutePhotoEntry(photo);
  if (!normalizedPhoto) {
    return previousStore || DEFAULT_ROUTE_PHOTO_STORE;
  }

  const currentStore = normalizeRoutePhotoStorePayload(previousStore);
  const existingRoutePhotos = currentStore.byRouteId[normalizedPhoto.routeId] || [];
  const nextRoutePhotos = [normalizedPhoto, ...existingRoutePhotos.filter((entry) => entry.id !== normalizedPhoto.id)].slice(0, 6);

  return {
    ...currentStore,
    byRouteId: {
      ...currentStore.byRouteId,
      [normalizedPhoto.routeId]: nextRoutePhotos,
    },
    lastSyncedAt: new Date().toISOString(),
  };
}

function getRouteCoordinates(route) {
  return sanitizeCoordinates(route?.polylineCoordinates || route?.coordinates || []);
}

function getRouteStartCoordinate(route) {
  if (isValidCoordinate(route?.startCoordinate)) return route.startCoordinate;
  return getRouteCoordinates(route)[0] || null;
}

function getRouteEndCoordinate(route) {
  const coordinates = getRouteCoordinates(route);
  if (isValidCoordinate(route?.endCoordinate)) return route.endCoordinate;
  return coordinates[coordinates.length - 1] || null;
}

function getRouteDistanceMiles(route) {
  return route?.distanceMiles ?? route?.miles ?? 0;
}

function getRouteEstimatedMinutes(route) {
  return route?.estimatedDuration ?? route?.minutes ?? 0;
}

function formatDate(date = new Date()) {
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

function getAccountDisplayName(user, profile) {
  return (
    profile?.display_name ||
    profile?.displayName ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    DEFAULT_ACCOUNT_PROFILE.displayName
  );
}

function buildAccountProfile(user, profile) {
  if (!user && !profile) return DEFAULT_ACCOUNT_PROFILE;

  return {
    id: user?.id || profile?.id || null,
    email: user?.email || profile?.email || '',
    displayName: getAccountDisplayName(user, profile),
    drivingIdentity:
      profile?.driving_identity ||
      profile?.drivingIdentity ||
      DEFAULT_ACCOUNT_PROFILE.drivingIdentity,
  };
}

function getProfileInitials(profile) {
  const source = profile?.displayName || profile?.email || 'Builder Driver';
  const parts = String(source)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);

  if (!parts.length) return 'BD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function getTimeBucket() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 10) return 'Sunrise';
  if (hour >= 18 || hour < 5) return 'Night';
  return 'Day';
}

function ProfileBadge({ onPress, initials = 'BD', imageUri = '', showInitials = true }) {
  return (
    <TouchableOpacity style={styles.profileBadge} onPress={onPress}>
      {imageUri ? (
        <ImageBackground source={{ uri: imageUri }} style={styles.profileBadgeImage} imageStyle={styles.profileBadgeImageSource}>
          {showInitials ? (
            <View style={styles.profileBadgeImageOverlay}>
              <Text style={styles.profileBadgeText}>{initials}</Text>
            </View>
          ) : null}
        </ImageBackground>
      ) : (
        <Text style={styles.profileBadgeText}>{showInitials ? initials : 'BD'}</Text>
      )}
    </TouchableOpacity>
  );
}

function AppHeader({
  title,
  subtitle,
  onProfile,
  profileInitials = 'BD',
  profileImageUri = '',
  showProfileInitials = true,
  showBack = false,
  onBack,
}) {
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerTextWrap}>
        <Text style={styles.eyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
        <View style={styles.headerTitleRow}>
          {showBack ? (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Text style={styles.backButtonText}>‹</Text>
            </TouchableOpacity>
          ) : null}
          <View style={styles.headerTitleTextWrap}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
        </View>
      </View>
      <ProfileBadge onPress={onProfile} initials={profileInitials} imageUri={profileImageUri} showInitials={showProfileInitials} />
    </View>
  );
}

function MapboxFallbackSurface({ title, message, detail, compact = false }) {
  return (
    <View style={[styles.mapFallbackSurface, compact && styles.mapFallbackSurfaceCompact]}>
      <View style={styles.mapFallbackGlow} pointerEvents="none" />
      <View style={[styles.mapFallbackCard, compact && styles.mapFallbackCardCompact]}>
        <Text style={styles.cardLabel}>Map foundation</Text>
        <Text style={styles.mapFallbackTitle}>{title}</Text>
        <Text style={styles.mapFallbackMessage}>{message}</Text>
        {detail ? <Text style={styles.mapFallbackDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function MainTabBar({ current, onNavigate, accentColor = '#60a5fa', speedHudPosition = 'bottom-left', hidden = false }) {
  const tabs = [
    { key: 'home', label: 'Home', accent: '#22d3ee' },
    { key: 'explore', label: 'Explore', accent: '#60a5fa' },
    { key: 'routes', label: 'Routes', accent: '#f59e0b' },
    { key: 'achievements', label: 'Achievements', accent: '#a855f7' },
    { key: 'history', label: 'History', accent: '#22c55e' },
  ];
  const [expanded, setExpanded] = useState(false);
  const expandProgress = useRef(new Animated.Value(0)).current;
  const currentTab = tabs.find((tab) => tab.key === current) || tabs[0];
  const navAccent = currentTab?.accent || accentColor;
  const isExploreScreen = current === 'explore';
  const alignLeft = isExploreScreen && speedHudPosition === 'bottom-right';
  const navBottomOffset = isExploreScreen ? 146 : 18;

  useEffect(() => {
    Animated.spring(expandProgress, {
      toValue: expanded ? 1 : 0,
      damping: 24,
      mass: 0.85,
      stiffness: 240,
      useNativeDriver: true,
    }).start();
  }, [expandProgress, expanded]);

  useEffect(() => {
    setExpanded(false);
  }, [current]);

  useEffect(() => {
    if (hidden) {
      setExpanded(false);
    }
  }, [hidden]);

  if (hidden) return null;

  const panelOpacity = expandProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.18, 1],
  });
  const panelTranslateY = expandProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });
  const panelScale = expandProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });
  const bubbleChevronRotate = expandProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });
  const bubbleScale = expandProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.985],
  });

  return (
    <>
      {expanded ? (
        <TouchableOpacity
          style={styles.cornerNavBackdrop}
          activeOpacity={1}
          onPress={() => setExpanded(false)}
        />
      ) : null}

      <View
        pointerEvents="box-none"
        style={[
          styles.cornerNavRoot,
          alignLeft ? styles.cornerNavRootLeft : styles.cornerNavRootRight,
          { bottom: navBottomOffset },
        ]}
      >
        <Animated.View
          pointerEvents={expanded ? 'auto' : 'none'}
          style={[
            styles.cornerNavPanelWrap,
            {
              opacity: panelOpacity,
              transform: [{ translateY: panelTranslateY }, { scale: panelScale }],
            },
          ]}
        >
          <View style={styles.cornerNavPanel}>
            {tabs.map((tab) => {
              const isActive = current === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[
                    styles.cornerNavItem,
                    isActive && {
                      borderColor: tab.accent + '44',
                      backgroundColor: tab.accent + '10',
                    },
                  ]}
                  activeOpacity={0.9}
                  onPress={() => {
                    setExpanded(false);
                    if (tab.key !== current) onNavigate(tab.key);
                  }}
                >
                  <View style={[styles.cornerNavItemDot, { backgroundColor: tab.accent, shadowColor: tab.accent }]} />
                  <Text
                    style={[
                      styles.cornerNavItemText,
                      isActive && { color: '#f8fbff' },
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>

        <Animated.View style={{ transform: [{ scale: bubbleScale }] }}>
          <TouchableOpacity
            style={[
              styles.cornerNavBubble,
              expanded && styles.cornerNavBubbleExpanded,
              {
                borderColor: navAccent + '3a',
                shadowColor: navAccent,
                backgroundColor: expanded ? 'rgba(10, 14, 20, 0.9)' : 'rgba(8, 12, 18, 0.82)',
              },
            ]}
            activeOpacity={0.92}
            onPress={() => setExpanded((value) => !value)}
          >
            <View style={[styles.cornerNavBubbleDot, { backgroundColor: navAccent, shadowColor: navAccent }]} />
            <Text style={styles.cornerNavBubbleLabel} numberOfLines={1}>
              {currentTab.label}
            </Text>
            <Animated.Text
              style={[
                styles.cornerNavBubbleChevron,
                { color: navAccent, transform: [{ rotate: bubbleChevronRotate }] },
              ]}
            >
              ^
            </Animated.Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </>
  );
}


function MetricCard({ label, value, helper }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricHelper}>{helper}</Text>
    </View>
  );
}

function AuthScreen({
  mode,
  onModeChange,
  email,
  password,
  confirmPassword,
  onEmailChange,
  onPasswordChange,
  onConfirmPasswordChange,
  onSubmit,
  loading,
  error,
  message,
  showCreatorBranding = true,
}) {
  const isSignUp = mode === 'signUp';
  const isForgotPassword = mode === 'forgotPassword';
  const title = isForgotPassword ? 'Reset access' : isSignUp ? 'Create account' : 'Sign in';
  const subtitle = isForgotPassword
    ? `We’ll send a reset link so you can recover access and return to ${BRAND_PRODUCT_NAME} cleanly.`
    : isSignUp
      ? `Create a ${BRAND_PRODUCT_NAME} account to sync saved routes, trip history, achievements, and preferences.`
      : `Sign in to restore your routes, history, preferences, and achievement archive.`;
  const primaryLabel = isForgotPassword ? 'Send reset email' : isSignUp ? 'Create account' : 'Sign in';

  return (
    <View style={styles.authScreen}>
      <View style={styles.authAmbientGlowPrimary} pointerEvents="none" />
      <View style={styles.authAmbientGlowSecondary} pointerEvents="none" />
      <ScrollView
        contentContainerStyle={styles.authScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.authHeroCard}>
          <Text style={styles.eyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
          <Text style={styles.authTitle}>{title}</Text>
          <Text style={styles.authSubtitle}>{subtitle}</Text>
          {showCreatorBranding ? <Text style={styles.authBrandLine}>{BRAND_SIGNATURE}</Text> : null}
        </View>

        <View style={styles.authCard}>
          <View style={styles.authModeRow}>
            {[
              { key: 'signIn', label: 'Sign In' },
              { key: 'signUp', label: 'Create' },
              { key: 'forgotPassword', label: 'Reset' },
            ].map((option, index, array) => {
              const active = option.key === mode;
              return (
                <PremiumTouchable
                  key={option.key}
                  style={[
                    styles.authModeChip,
                    index === array.length - 1 && styles.authModeChipLast,
                    active && styles.authModeChipActive,
                  ]}
                  onPress={() => onModeChange(option.key)}
                >
                  <Text style={[styles.authModeChipText, active && styles.authModeChipTextActive]}>
                    {option.label}
                  </Text>
                </PremiumTouchable>
              );
            })}
          </View>

          <View style={styles.authFieldGroup}>
            <Text style={styles.authFieldLabel}>Email</Text>
            <TextInput
              value={email}
              onChangeText={onEmailChange}
              placeholder="driver@builderdrive.app"
              placeholderTextColor="#6e7b97"
              style={styles.authInput}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />
          </View>

          {!isForgotPassword ? (
            <View style={styles.authFieldGroup}>
              <Text style={styles.authFieldLabel}>Password</Text>
              <TextInput
                value={password}
                onChangeText={onPasswordChange}
                placeholder="Minimum 8 characters"
                placeholderTextColor="#6e7b97"
                style={styles.authInput}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType={isSignUp ? 'newPassword' : 'password'}
              />
            </View>
          ) : null}

          {isSignUp ? (
            <View style={styles.authFieldGroup}>
              <Text style={styles.authFieldLabel}>Confirm password</Text>
              <TextInput
                value={confirmPassword}
                onChangeText={onConfirmPasswordChange}
                placeholder="Repeat password"
                placeholderTextColor="#6e7b97"
                style={styles.authInput}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
              />
            </View>
          ) : null}

          {error ? <Text style={styles.authErrorText}>{error}</Text> : null}
          {message ? <Text style={styles.authMessageText}>{message}</Text> : null}

          <PremiumTouchable style={styles.authPrimaryButton} onPress={onSubmit} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#f8fbff" />
            ) : (
              <Text style={styles.authPrimaryButtonText}>{primaryLabel}</Text>
            )}
          </PremiumTouchable>

          <Text style={styles.authFootnote}>
            {showCreatorBranding
              ? `${BRAND_PRODUCT_NAME} is crafted by ${BRAND_CREATOR_NAME}. Apple and Google sign-in can plug into this same account foundation later.`
              : 'Apple and Google sign-in can plug into this same account foundation later.'}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function AuthConfirmationScreen({
  email,
  onResend,
  onBackToLogin,
  loading,
  error,
  message,
  confirmationPreference = 'essential',
  showCreatorBranding = true,
}) {
  const confirmationHelper =
    confirmationPreference === 'verbose'
      ? `Look for a message from ${BRAND_EMAIL_SIGNATURE}. Open it on this device or another one, confirm your account, then return here to sign in. If you use multiple inbox tabs, check spam, promotions, and updates too.`
      : confirmationPreference === 'standard'
        ? `Look for a message from ${BRAND_EMAIL_SIGNATURE}. Open it, confirm your account, then return here to sign in.`
        : `Look for a message from ${BRAND_EMAIL_SIGNATURE}, confirm your account, then come back to sign in.`;
  const confirmationFootnote =
    confirmationPreference === 'verbose'
      ? 'If the email is delayed, give it a minute, then check spam or promotions before resending.'
      : 'If the email is not in your inbox, check spam or promotions, then resend confirmation if needed.';

  return (
    <View style={styles.authScreen}>
      <View style={styles.authAmbientGlowPrimary} pointerEvents="none" />
      <View style={styles.authAmbientGlowSecondary} pointerEvents="none" />
      <ScrollView
        contentContainerStyle={styles.authScrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.authHeroCard}>
          <Text style={styles.eyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
          <Text style={styles.authTitle}>Check your inbox</Text>
          <Text style={styles.authSubtitle}>
            We sent you a confirmation email. Please check your inbox to verify your account.
          </Text>
          {showCreatorBranding ? <Text style={styles.authBrandLine}>{BRAND_SIGNATURE}</Text> : null}
        </View>

        <View style={styles.authCard}>
          <View style={styles.authConfirmationBadge}>
            <Text style={styles.authConfirmationBadgeText}>Email confirmation sent</Text>
          </View>

          <Text style={styles.authConfirmationTitle}>Verify your {BRAND_PRODUCT_NAME} account</Text>
          <Text style={styles.authConfirmationBody}>
            We sent a verification link to:
          </Text>
          <Text style={styles.authConfirmationEmail}>{email || 'your email address'}</Text>
          <Text style={styles.authConfirmationHelper}>
            {confirmationHelper}
          </Text>

          {error ? <Text style={styles.authErrorText}>{error}</Text> : null}
          {message ? <Text style={styles.authMessageText}>{message}</Text> : null}

          <PremiumTouchable style={styles.authPrimaryButton} onPress={onResend} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#f8fbff" />
            ) : (
              <Text style={styles.authPrimaryButtonText}>Resend confirmation</Text>
            )}
          </PremiumTouchable>

          <PremiumTouchable style={styles.authSecondaryButton} onPress={onBackToLogin} disabled={loading}>
            <Text style={styles.authSecondaryButtonText}>Back to login</Text>
          </PremiumTouchable>

          <Text style={styles.authFootnote}>
            {confirmationFootnote}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function ExploreModeSwitcher({ mode, onChange }) {
  return (
    <View style={styles.exploreModeSwitch}>
      {['map', 'planner'].map((item) => {
        const active = mode === item;
        return (
          <PremiumTouchable
            key={item}
            style={[styles.exploreModeOption, active && styles.exploreModeOptionActive]}
            onPress={() => onChange(item)}
          >
            <Text style={[styles.exploreModeText, active && styles.exploreModeTextActive]}>
              {item === 'map' ? 'Map' : 'Planner'}
            </Text>
          </PremiumTouchable>
        );
      })}
    </View>
  );
}

function getSearchResultTypeLabel(item = {}) {
  if (item.kind === 'route') return 'Scenic Route';
  if (item.kind === 'poi') return 'Nearby Stop';
  if (item.kind === 'preset') return 'Saved';
  if (item.kind === 'recent') return 'Recent';
  return 'Place';
}

function getSearchResultSectionTitle(kind = 'place') {
  if (kind === 'place') return 'Places & Addresses';
  if (kind === 'route') return 'Scenic Routes';
  if (kind === 'poi') return 'Nearby Stops';
  return 'Saved & Recent';
}

function SearchResultRow({ item, onPress }) {
  const typeLabel = getSearchResultTypeLabel(item);
  return (
    <PremiumTouchable style={styles.searchResultRow} onPress={() => onPress(item)}>
      <View style={[styles.searchResultAccent, { backgroundColor: item.accent || '#60a5fa' }]} />
      <View style={styles.searchResultBody}>
        <Text style={styles.searchResultTitle} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.searchResultMeta} numberOfLines={1}>{item.subtitle}</Text>
      </View>
      <Text style={[styles.searchResultCategory, { color: item.accent || '#60a5fa' }]} numberOfLines={1}>
        {typeLabel}
      </Text>
    </PremiumTouchable>
  );
}

function SearchResultsPanel({ results, onPress, emptyMessage, limit = 6 }) {
  const sections = useMemo(() => {
    const buckets = new Map();
    results.slice(0, limit).forEach((item) => {
      const sectionKey = item.kind === 'preset' || item.kind === 'recent' ? 'saved' : item.kind || 'place';
      if (!buckets.has(sectionKey)) {
        buckets.set(sectionKey, []);
      }
      buckets.get(sectionKey).push(item);
    });

    const order = ['place', 'saved', 'route', 'poi'];
    return order
      .map((key) => ({
        key,
        title: getSearchResultSectionTitle(key),
        items: buckets.get(key) || [],
      }))
      .filter((section) => section.items.length > 0);
  }, [limit, results]);

  if (!sections.length) {
    return <Text style={styles.exploreSearchEmpty}>{emptyMessage}</Text>;
  }

  return (
    <View style={styles.searchResultsSectionStack}>
      {sections.map((section) => (
        <View key={section.key} style={styles.searchResultsSection}>
          <Text style={styles.searchResultsSectionTitle}>{section.title}</Text>
          {section.items.map((item) => (
            <SearchResultRow key={item.id} item={item} onPress={onPress} />
          ))}
        </View>
      ))}
    </View>
  );
}

function MapMarker({
  coordinate,
  anchor = { x: 0.5, y: 0.5 },
  allowOverlap = true,
  allowOverlapWithPuck = true,
  onPress,
  children,
}) {
  if (!Mapbox?.MarkerView || !isValidCoordinate(coordinate)) return null;

  const content = onPress ? (
    <PremiumTouchable onPress={onPress}>{children}</PremiumTouchable>
  ) : (
    children
  );

  return (
    <Mapbox.MarkerView
      coordinate={coordinateToPosition(coordinate)}
      anchor={anchor}
      allowOverlap={allowOverlap}
      allowOverlapWithPuck={allowOverlapWithPuck}
    >
      <View collapsable={false} style={styles.mapMarkerWrapper}>
        {content}
      </View>
    </Mapbox.MarkerView>
  );
}

function MapCenterButton({ onPress, active = false, accent = '#60a5fa' }) {
  return (
    <PremiumTouchable
      style={[
        styles.mapCenterButton,
        active && styles.mapCenterButtonActive,
        active && { borderColor: accent + '66', shadowColor: accent },
      ]}
      onPress={onPress}
      pressScale={0.95}
      accessibilityRole="button"
    >
      <Svg width={26} height={26} viewBox="0 0 26 26" fill="none">
        <Defs>
          <SvgLinearGradient id="mapCenterGlow" x1="4" y1="3" x2="22" y2="23" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#9BE7FF" />
            <Stop offset="0.55" stopColor={accent} />
            <Stop offset="1" stopColor="#1D4ED8" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="13" cy="13" r="11" stroke={active ? accent : 'rgba(191, 219, 254, 0.34)'} strokeWidth="1.2" />
        <Circle cx="13" cy="13" r="4.2" fill="rgba(8, 15, 28, 0.9)" stroke="url(#mapCenterGlow)" strokeWidth="1.4" />
        <Path
          d="M6.6 17.9C8.2 14.1 9.7 11.6 12.3 9.4C14.4 7.7 17 6.7 19.4 6.1"
          stroke="url(#mapCenterGlow)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <Path
          d="M10.4 17.5L12.4 14.8C13.6 13.3 15 12 16.8 11"
          stroke="rgba(191, 219, 254, 0.72)"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeDasharray="2.6 2.6"
        />
      </Svg>
    </PremiumTouchable>
  );
}

function VehiclePuck({
  moving = false,
  accent = '#60a5fa',
  style,
  glowStyle,
}) {
  return (
    <Animated.View style={[styles.vehiclePuckWrap, glowStyle, style]}>
      <View style={[styles.vehiclePuckGlow, moving && styles.vehiclePuckGlowMoving, { shadowColor: accent, borderColor: accent + '55' }]} />
      <View style={[styles.vehiclePuckShell, moving && styles.vehiclePuckShellMoving, { borderColor: accent + '66' }]}>
        {moving ? <View style={[styles.vehiclePuckHeading, { backgroundColor: accent }]} /> : null}
        <View style={[styles.vehiclePuckCore, { backgroundColor: accent }]} />
        <View style={styles.vehiclePuckInner} />
      </View>
    </Animated.View>
  );
}

function RouteScenicArtwork({
  route,
  style,
  contentContainerStyle,
  caption,
  metricLabel,
  photoUri,
  children,
}) {
  const routeScene = getRouteScene(route);
  const displayPhotoUri = photoUri || route?.communityPhotoUri || null;

  return (
    <View
      style={[
        styles.routeSceneArtwork,
        {
          backgroundColor: routeScene.base,
          borderColor: (route?.color || '#60a5fa') + '33',
        },
        style,
      ]}
    >
      {displayPhotoUri ? (
        <ImageBackground source={{ uri: displayPhotoUri }} style={styles.routeScenePhoto} imageStyle={styles.routeScenePhotoSource}>
          <View style={styles.routeScenePhotoOverlay} />
        </ImageBackground>
      ) : null}
      <View style={[styles.routeSceneGlow, { backgroundColor: routeScene.glow + '26', shadowColor: routeScene.glow }]} />
      <View
        style={[
          styles.routeSceneGlowSecondary,
          { backgroundColor: routeScene.secondary + '20', shadowColor: routeScene.secondary },
        ]}
      />
      <View style={[styles.routeSceneRoad, { backgroundColor: (route?.color || routeScene.glow) + '72' }]} />
      <View style={[styles.routeSceneRoadSecondary, { backgroundColor: routeScene.secondary + '55' }]} />
      <View style={[styles.routeSceneArtworkContent, contentContainerStyle]}>
        {metricLabel ? (
          <View style={styles.routeSceneMetricPill}>
            <Text style={styles.routeSceneMetricText}>{metricLabel}</Text>
          </View>
        ) : null}
        {children || (
          <Text style={styles.routeSceneCaption} numberOfLines={1}>
            {caption || route?.atmosphereLabel || routeScene.label}
          </Text>
        )}
      </View>
    </View>
  );
}

function RouteLibraryCard({ route, onPress, onToggleSaved, onToggleFavorite, units = 'miles' }) {
  const routeTypeLabel = formatPreferenceLabel(route.type || 'scenic');
  const routeTags = uniqueRouteValues([
    route.primaryCategory,
    route.driveStyle,
    ...(route.sceneryType || []),
  ]).slice(0, 3);
  const routeStatusBadges = [
    route.featured ? { id: 'featured', label: 'Featured', tone: 'featured' } : null,
    route.isFavorite ? { id: 'favorite', label: 'Favorite', tone: 'favorite' } : null,
    route.completionCount > 0
      ? { id: 'completed', label: `${route.completionCount} done`, tone: 'completed' }
      : { id: 'new', label: 'New', tone: 'new' },
  ].filter(Boolean);
  const routeSummaryLine = [
    route.stateLabel,
    route.regionCollection || route.region,
    route.routeForm === 'loop' ? 'Loop' : routeTypeLabel,
    formatElevation(route.elevationFeet || 0, units),
  ]
    .filter(Boolean)
    .join(' • ');
  const routeLocationLine = [route.startArea, route.endArea && route.endArea !== route.startArea ? route.endArea : null].filter(Boolean).join(' to ');
  const routeFooterLine = route.personalBestMinutes
    ? `Best ${formatMinutes(route.personalBestMinutes)}`
    : route.completionCount > 0
      ? `${route.completionCount} completed`
      : 'Ready for a first drive';

  return (
    <PremiumTouchable
      style={[styles.routePillOuter, { borderColor: route.color + '38', shadowColor: route.color }]}
      onPress={() => onPress(route)}
    >
      <View style={styles.routePillInner}>
        <RouteScenicArtwork
          route={route}
          style={styles.routePillMedia}
          contentContainerStyle={styles.routePillMediaContent}
        >
          <View style={styles.routePillMediaTopRow}>
            <Text style={[styles.routePillTag, { color: route.color }]} numberOfLines={1}>
              {route.tag}
            </Text>
          </View>
          <Text style={styles.routePillMediaCaption} numberOfLines={1}>
            {route.atmosphereLabel || getRouteScene(route).label}
          </Text>
          <View style={[styles.routePillMediaAccent, { backgroundColor: route.color }]} />
        </RouteScenicArtwork>

        <View style={styles.routeInfo}>
          <View style={styles.routeHeaderLine}>
            <View style={styles.routeHeaderTextWrap}>
              <Text style={styles.routeName} numberOfLines={1}>{route.name}</Text>
              <Text style={styles.routeLibraryCollectionLine} numberOfLines={1}>
                {route.regionCollection || route.region}
              </Text>
            </View>
            <View style={styles.routeLibraryBadgeRow}>
              {routeStatusBadges.slice(0, 2).map((badge) => (
                <View
                  key={badge.id}
                  style={[
                    styles.routeLibraryBadge,
                    badge.tone === 'featured' && styles.routeStatusFeatured,
                    badge.tone === 'favorite' && styles.routeStatusFavorite,
                    badge.tone === 'completed' && styles.routeStatusCompleted,
                    badge.tone === 'new' && styles.routeStatusNew,
                  ]}
                >
                  <Text style={styles.routeStatusText} numberOfLines={1}>{badge.label}</Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.routeLibraryMetricRow}>
            <View style={styles.routeLibraryMetricPill}>
              <Text style={styles.statPillLabel}>Distance</Text>
              <Text style={styles.routeLibraryMetricValue}>{formatDistance(route.miles, units)}</Text>
            </View>
            <View style={styles.routeLibraryMetricPill}>
              <Text style={styles.statPillLabel}>Drive time</Text>
              <Text style={styles.routeLibraryMetricValue}>{formatMinutes(route.minutes)}</Text>
            </View>
            <View style={styles.routeLibraryMetricPill}>
              <Text style={styles.statPillLabel}>Difficulty</Text>
              <Text style={styles.routeLibraryMetricValue} numberOfLines={1}>{route.difficulty}</Text>
            </View>
          </View>

          <Text style={[styles.routeRegion, { color: route.color }]} numberOfLines={1}>
            {routeSummaryLine}
          </Text>
          <Text style={styles.routeLibraryLocationLine} numberOfLines={1}>
            {routeLocationLine}
          </Text>

          <View style={styles.routeStatusRow}>
            {routeTags.map((tag) => (
              <View key={`${route.id}-${tag}`} style={styles.routeLibraryTagPill}>
                <Text style={styles.routeLibraryTagText} numberOfLines={1}>{tag}</Text>
              </View>
            ))}
          </View>

          <View style={styles.routeLibraryFooterRow}>
            <Text style={styles.routeLibraryFooterMeta} numberOfLines={1}>
              {routeFooterLine}
            </Text>
            <View style={styles.routeLibraryActionRow}>
              <PremiumTouchable style={styles.routeLibraryActionPill} onPress={() => onToggleSaved(route.id)}>
                <Text style={styles.routeLibraryActionText}>{route.isSaved ? 'Saved' : 'Save'}</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.routeLibraryActionPill} onPress={() => onToggleFavorite(route.id)}>
                <Text style={styles.routeLibraryActionText}>{route.isFavorite ? 'Fav' : 'Favorite'}</Text>
              </PremiumTouchable>
            </View>
          </View>
        </View>
      </View>
    </PremiumTouchable>
  );
}

const RouteLibraryCardMemoized = React.memo(RouteLibraryCard);


function RoutePreviewCard({ route, onPress, units = 'miles', wide = false, footerLabel = '' }) {
  const completedCount = route.completionCount ?? route.completed ?? 0;
  const previewFooter =
    footerLabel ||
    `${formatDistance(route.miles || 0, units)} • ${formatMinutes(route.minutes || 0)} • ${
      completedCount > 0 ? `${completedCount} completed` : 'Ready to drive'
    }`;

  return (
    <PremiumTouchable
      style={[
        styles.routePreviewCard,
        wide && styles.routePreviewCardWide,
        { borderColor: route.color + '66', shadowColor: route.color },
      ]}
      onPress={() => onPress(route)}
    >
      <RouteScenicArtwork route={route} style={styles.routePreviewVisual} />
      <View style={[styles.routePreviewAccent, { backgroundColor: route.color, shadowColor: route.color }]} />
      <Text style={[styles.routePreviewTag, { color: route.color }]}>{route.tag}</Text>
      <Text style={styles.routePreviewTitle}>{route.name}</Text>
      <Text style={styles.routePreviewMeta}>{route.regionCollection || route.region}</Text>
      <Text style={styles.routePreviewMeta}>{previewFooter}</Text>
    </PremiumTouchable>
  );
}

function RouteUnlockCard({ item, onPress }) {
  const progressRatio = clampNumber(item.progress / Math.max(item.target, 1), 0, 1);

  return (
    <View style={[styles.routeUnlockCard, { borderColor: item.accent + '55', shadowColor: item.accent }]}>
      <View style={styles.routeUnlockHeader}>
        <Text style={styles.cardLabel}>{item.title}</Text>
        <Text style={[styles.routeUnlockProgressValue, { color: item.accent }]}>
          {Math.min(item.progress, item.target)}/{item.target}
        </Text>
      </View>
      <Text style={styles.routeUnlockHelper}>{item.helper}</Text>
      <View style={styles.routeUnlockTrack}>
        <View style={[styles.routeUnlockFill, { width: `${progressRatio * 100}%`, backgroundColor: item.accent }]} />
      </View>
      <PremiumTouchable style={[styles.routeUnlockAction, { borderColor: item.accent + '44' }]} onPress={onPress}>
        <Text style={[styles.routeUnlockActionText, { color: item.accent }]}>{item.actionLabel}</Text>
      </PremiumTouchable>
    </View>
  );
}

function formatMinutes(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours <= 0) return `${mins}m`;
  return `${hours}h ${mins}m`;
}

function formatDistance(distanceMiles, units = 'miles') {
  if (units === 'kilometers') {
    const kilometers = distanceMiles * 1.60934;
    return `${kilometers >= 10 ? kilometers.toFixed(0) : kilometers.toFixed(1)} km`;
  }
  return `${distanceMiles >= 10 ? distanceMiles.toFixed(0) : distanceMiles.toFixed(1)} mi`;
}

function formatSpeed(speedMph, units = 'miles') {
  if (units === 'kilometers') {
    return `${Math.round(speedMph * 1.60934)} km/h`;
  }
  return `${Math.round(speedMph)} mph`;
}

function formatElevation(elevationFeet, units = 'miles') {
  if (units === 'kilometers') {
    return `${Math.round(elevationFeet * 0.3048)} m`;
  }
  return `${Math.round(elevationFeet)} ft`;
}

function getGradientStops(accent) {
  if (accent === '#f59e0b') return ['#f59e0b', '#fbbf24', '#fde68a'];
  if (accent === '#22c55e') return ['#16a34a', '#22c55e', '#86efac'];
  if (accent === '#60a5fa') return ['#3b82f6', '#60a5fa', '#a78bfa'];
  if (accent === '#38bdf8') return ['#06b6d4', '#38bdf8', '#7dd3fc'];
  return ['#7c3aed', '#a855f7', '#ec4899'];
}

function getRewardGradientColors(input = 'archive') {
  if (Array.isArray(input)) return input;

  const rewardGradients = {
    archive: ['#1d4ed8', '#6366f1', '#8b5cf6'],
    telemetry: ['#1e3a8a', '#22d3ee', '#67e8f9'],
    warm: ['#b45309', '#f59e0b', '#facc15'],
    royal: ['#0f172a', '#4f46e5', '#7c3aed'],
  };

  if (input === '#f59e0b' || input === '#f97316') return rewardGradients.warm;
  if (input === '#22c55e' || input === '#10b981' || input === '#22d3ee' || input === '#38bdf8') return rewardGradients.telemetry;
  if (input === '#60a5fa' || input === '#3b82f6') return rewardGradients.archive;
  if (input === '#a855f7' || input === '#8b5cf6' || input === '#c084fc' || input === '#ec4899') return rewardGradients.royal;

  return rewardGradients[input] || rewardGradients.archive;
}

function RewardGradientFrame({
  colors = 'archive',
  radius = 28,
  strokeOpacity = 0.42,
  fillOpacity = 0.05,
  strokeWidth = 1.2,
  style,
}) {
  const gradientId = useRef(`reward-frame-${Math.random().toString(36).slice(2, 9)}`).current;
  const stops = getRewardGradientColors(colors);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <SvgLinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={stops[0]} />
            <Stop offset="55%" stopColor={stops[1]} />
            <Stop offset="100%" stopColor={stops[2] || stops[1]} />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" rx={radius} ry={radius} fill={`url(#${gradientId})`} opacity={fillOpacity} />
        <Rect
          x="0.6%"
          y="0.6%"
          width="98.8%"
          height="98.8%"
          rx={radius}
          ry={radius}
          fill="transparent"
          stroke={`url(#${gradientId})`}
          strokeWidth={strokeWidth}
          opacity={strokeOpacity}
        />
      </Svg>
    </View>
  );
}

function RewardGradientBand({ colors = 'archive', style, vertical = false, opacity = 1 }) {
  const gradientId = useRef(`reward-band-${Math.random().toString(36).slice(2, 9)}`).current;
  const stops = getRewardGradientColors(colors);

  return (
    <View pointerEvents="none" style={[style, { overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <SvgLinearGradient
            id={gradientId}
            x1="0%"
            y1="0%"
            x2={vertical ? '0%' : '100%'}
            y2={vertical ? '100%' : '0%'}
          >
            <Stop offset="0%" stopColor={stops[0]} stopOpacity={opacity} />
            <Stop offset="55%" stopColor={stops[1]} stopOpacity={opacity} />
            <Stop offset="100%" stopColor={stops[2] || stops[1]} stopOpacity={opacity} />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  );
}

function RewardSectionHeader({ title, meta, gradient = 'archive' }) {
  return (
    <View style={styles.rewardSectionHeader}>
      <View style={styles.rewardSectionTitleWrap}>
        <RewardGradientBand colors={gradient} style={styles.rewardSectionAccent} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {meta ? <Text style={styles.rewardSectionMeta}>{meta}</Text> : null}
    </View>
  );
}

function getRouteScene(routeOrId) {
  const route = routeOrId && typeof routeOrId === 'object' ? routeOrId : null;
  const routeId = route?.id || routeOrId;
  const category = String(route?.primaryCategory || route?.tag || route?.type || '').toLowerCase();
  const region = String(route?.regionCollection || route?.region || '').toLowerCase();
  const scenicTags = (route?.scenicTags || route?.sceneryType || []).map((value) => String(value).toLowerCase());

  if (routeId === 'napa') {
    return {
      label: 'Vineyard ridgelines',
      base: '#170f09',
      glow: '#f59e0b',
      secondary: '#fbbf24',
    };
  }

  if (routeId === 'marin') {
    return {
      label: 'Redwood canopy',
      base: '#09110b',
      glow: '#22c55e',
      secondary: '#14532d',
    };
  }

  if (routeId === 'sonoma') {
    return {
      label: 'Golden valley lanes',
      base: '#160d0a',
      glow: '#f97316',
      secondary: '#f59e0b',
    };
  }

  if (routeId === 'berryessa') {
    return {
      label: 'Reservoir canyon run',
      base: '#081219',
      glow: '#38bdf8',
      secondary: '#0ea5e9',
    };
  }

  if (routeId === 'mttam') {
    return {
      label: 'Mountain horizon line',
      base: '#0e0c16',
      glow: '#a78bfa',
      secondary: '#c084fc',
    };
  }

  if (routeId === 'raceway') {
    return {
      label: 'Telemetry circuit',
      base: '#12090a',
      glow: '#ef4444',
      secondary: '#f97316',
    };
  }

  if (
    category.includes('vineyard') ||
    region.includes('wine') ||
    region.includes('napa') ||
    scenicTags.some((value) => value.includes('vineyard'))
  ) {
    return {
      label: 'Golden vineyard light',
      base: '#171008',
      glow: '#f59e0b',
      secondary: '#facc15',
    };
  }

  if (
    category.includes('forest') ||
    category.includes('redwood') ||
    region.includes('redwood') ||
    scenicTags.some((value) => value.includes('redwood') || value.includes('forest'))
  ) {
    return {
      label: 'Redwood canopy',
      base: '#09110b',
      glow: '#22c55e',
      secondary: '#166534',
    };
  }

  if (
    category.includes('coastal') ||
    scenicTags.some((value) => value.includes('coast') || value.includes('ocean'))
  ) {
    return {
      label: 'Coastal blue hour',
      base: '#081019',
      glow: '#38bdf8',
      secondary: '#60a5fa',
    };
  }

  if (
    category.includes('mountain') ||
    category.includes('alpine') ||
    scenicTags.some((value) => value.includes('mountain') || value.includes('alpine'))
  ) {
    return {
      label: 'Mountain horizon line',
      base: '#0d0c17',
      glow: '#a78bfa',
      secondary: '#c084fc',
    };
  }

  if (
    category.includes('lake') ||
    scenicTags.some((value) => value.includes('lake') || value.includes('reservoir'))
  ) {
    return {
      label: 'Glasswater overlook',
      base: '#09131b',
      glow: '#22d3ee',
      secondary: '#38bdf8',
    };
  }

  if (
    category.includes('desert') ||
    category.includes('canyon') ||
    scenicTags.some((value) => value.includes('desert') || value.includes('canyon'))
  ) {
    return {
      label: 'Desert canyon heat',
      base: '#180c09',
      glow: '#fb923c',
      secondary: '#f97316',
    };
  }

  if (
    category.includes('performance') ||
    category.includes('track') ||
    category.includes('cruise')
  ) {
    return {
      label: 'Telemetry circuit',
      base: '#12090a',
      glow: '#ef4444',
      secondary: '#f97316',
    };
  }

  return {
    label: 'Scenic blue hour',
    base: '#0a0f19',
    glow: '#60a5fa',
    secondary: '#a855f7',
  };
}

function getDriveRoute(drive) {
  if (drive?.routeSnapshot && typeof drive.routeSnapshot === 'object') {
    const snapshot = drive.routeSnapshot;
    return {
      id: snapshot.id || drive.routeId || `drive-${drive.id || 'snapshot'}`,
      name: snapshot.name || drive.routeName || drive.destinationName || 'Saved drive',
      region: snapshot.region || drive.region || 'Destination',
      tag:
        snapshot.tag ||
        (drive.tripType === 'destination' ? 'Destination' : drive.tripType === 'custom' ? 'Custom' : 'Scenic'),
      color:
        snapshot.color ||
        (drive.tripType === 'destination'
          ? '#60a5fa'
          : drive.tripType === 'custom'
            ? '#22d3ee'
            : '#f59e0b'),
      type: snapshot.type || snapshot.routeType || drive.tripType || 'scenic',
      miles: snapshot.miles || snapshot.distanceMiles || drive.miles || 0,
      minutes: snapshot.minutes || snapshot.estimatedDuration || drive.minutes || 0,
      imageUri: snapshot.imageUri || snapshot.previewImage || null,
      scenicTags: snapshot.scenicTags || [],
      highlights: snapshot.highlights || [drive.destinationName || drive.routeName || 'Saved drive'],
      difficulty: snapshot.difficulty || 'Recorded',
      elevationFeet: snapshot.elevationFeet || 0,
      recommendation: snapshot.recommendation || 'Restored from your synced Builder Drive history.',
      featured: Boolean(snapshot.featured),
      isTemporary: Boolean(snapshot.isTemporary),
    };
  }

  if (drive.routeId) {
    const matchedRoute = ROUTES.find((route) => route.id === drive.routeId);
    if (matchedRoute) return matchedRoute;
  }

  if (drive.timeOfDay === 'Night') return ROUTES.find((route) => route.id === 'bodega');
  if (drive.timeOfDay === 'Sunrise') return ROUTES.find((route) => route.id === 'napa');
  return ROUTES.find((route) => route.id === 'marin');
}

function getDriveCompletedDate(drive) {
  return drive.completedAt ? new Date(drive.completedAt) : new Date();
}

function getAchievementAreaKey(route) {
  return String(route?.regionCollection || route?.region || route?.startArea || route?.stateLabel || '').trim();
}

function getAchievementRouteStyleKey(route, drive) {
  return String(route?.primaryCategory || route?.tag || route?.type || drive?.tripType || 'scenic').trim().toLowerCase();
}

function isScenicAchievementRoute(route, drive) {
  if (!route || drive?.tripType === 'destination') return false;
  if (route.type === 'custom' || route.type === 'track') return false;

  const scenicTags = (route.scenicTags || []).map((value) => String(value).toLowerCase());
  const routeDescriptor = `${route.primaryCategory || ''} ${route.tag || ''} ${route.type || ''}`.toLowerCase();

  return (
    route.featured ||
    route.type === 'loop' ||
    scenicTags.length > 0 ||
    /scenic|coastal|mountain|forest|redwood|vineyard|lake|backroad|canyon|cruise/.test(routeDescriptor)
  );
}

function isBackroadsAchievementRoute(route, drive) {
  if (!isScenicAchievementRoute(route, drive)) return false;

  const scenicTags = (route.scenicTags || []).map((value) => String(value).toLowerCase());
  const routeDescriptor = `${route.primaryCategory || ''} ${route.tag || ''} ${route.type || ''}`.toLowerCase();

  return (
    /backroad|forest|redwood|vineyard|mountain|coastal|canyon|scenic|cruise/.test(routeDescriptor) ||
    scenicTags.some((value) => /redwood|forest|vineyard|coastal|mountain|vista|lake|canyon|open/.test(value))
  );
}

function getDriveDayPeriod(drive) {
  if (drive?.timeOfDay === 'Sunrise') return 'morning';
  if (drive?.timeOfDay === 'Golden Hour') return 'afternoon';
  if (drive?.timeOfDay === 'Night') return 'night';

  const hour = getDriveCompletedDate(drive).getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'night';
}

function formatDriveDate(drive) {
  return getDriveCompletedDate(drive).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
}

function getAverageSpeed(miles, minutes) {
  return Math.round(miles / Math.max(minutes / 60, 0.2));
}

function getDriveScenicScore(drive, route) {
  let score = drive.tripType === 'destination' ? 46 : 58;
  const scenicTags = route?.scenicTags || [];
  score += Math.min(18, scenicTags.length * 4);
  score += Math.min(12, Math.round((route?.elevationFeet || 0) / 420));
  if (route?.featured) score += 10;
  if (drive.timeOfDay === 'Sunrise' || drive.timeOfDay === 'Golden Hour') score += 8;
  if (drive.timeOfDay === 'Night') score += 5;
  if ((route?.type || drive.tripType) === 'track') score += 4;
  if ((route?.type || drive.tripType) === 'custom') score += 6;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function getDriveExperienceReward({ drive, unlockedCount = 0, streakDelta = 0, weeklyScoreDelta = 0 }) {
  const distancePoints = Math.round((drive?.miles || 0) * 14);
  const durationPoints = Math.round((drive?.minutes || 0) * 0.8);
  const speedPoints = Math.round(Math.max(0, (drive?.averageSpeedMph || 0) - 24) * 0.8);
  const unlockPoints = unlockedCount * 28;
  const streakPoints = Math.max(0, streakDelta) * 22;
  const weeklyPoints = Math.max(0, weeklyScoreDelta) * 2;
  return Math.max(18, distancePoints + durationPoints + speedPoints + unlockPoints + streakPoints + weeklyPoints);
}

function getExperienceLevel(totalExperience) {
  const safeExperience = Math.max(0, totalExperience);
  const experiencePerLevel = 240;
  const level = Math.floor(safeExperience / experiencePerLevel) + 1;
  const baseExperience = (level - 1) * experiencePerLevel;
  const nextLevelExperience = level * experiencePerLevel;
  const progressRatio = Math.max(0, Math.min(1, (safeExperience - baseExperience) / experiencePerLevel));

  return {
    level,
    experiencePerLevel,
    baseExperience,
    nextLevelExperience,
    progressRatio,
    currentLevelExperience: safeExperience - baseExperience,
  };
}

function getElevationGain(route) {
  if (!route) return '520 ft';
  if (route.id === 'marin') return '1,280 ft';
  if (route.id === 'napa') return '820 ft';
  return '460 ft';
}

function interpolatePoint(points, progress) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const scaledIndex = clampedProgress * (points.length - 1);
  const index = Math.floor(scaledIndex);
  const nextIndex = Math.min(points.length - 1, index + 1);
  const blend = scaledIndex - index;
  const start = points[index];
  const end = points[nextIndex];

  return {
    x: start.x + (end.x - start.x) * blend,
    y: start.y + (end.y - start.y) * blend,
  };
}

function isValidCoordinate(coordinate) {
  return Number.isFinite(coordinate?.latitude) && Number.isFinite(coordinate?.longitude);
}

function sanitizeCoordinates(coordinates = []) {
  if (!Array.isArray(coordinates)) return [];
  return coordinates.filter(isValidCoordinate);
}

function coordinatesToRegion(coordinates, paddingMultiplier = 1.5) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length === 0) return NORTH_BAY_REGION;

  const latitudes = validCoordinates.map((coordinate) => coordinate.latitude);
  const longitudes = validCoordinates.map((coordinate) => coordinate.longitude);
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  const latitudeDelta = Math.max((maxLatitude - minLatitude) * paddingMultiplier, 0.08);
  const longitudeDelta = Math.max((maxLongitude - minLongitude) * paddingMultiplier, 0.08);

  return {
    latitude: (minLatitude + maxLatitude) / 2,
    longitude: (minLongitude + maxLongitude) / 2,
    latitudeDelta,
    longitudeDelta,
  };
}

function coordinatesToBounds(coordinates, padding = 0.02) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length === 0) {
    return {
      ne: [NORTH_BAY_REGION.longitude + NORTH_BAY_REGION.longitudeDelta / 2, NORTH_BAY_REGION.latitude + NORTH_BAY_REGION.latitudeDelta / 2],
      sw: [NORTH_BAY_REGION.longitude - NORTH_BAY_REGION.longitudeDelta / 2, NORTH_BAY_REGION.latitude - NORTH_BAY_REGION.latitudeDelta / 2],
    };
  }

  const latitudes = validCoordinates.map((coordinate) => coordinate.latitude);
  const longitudes = validCoordinates.map((coordinate) => coordinate.longitude);
  const minLatitude = Math.min(...latitudes) - padding;
  const maxLatitude = Math.max(...latitudes) + padding;
  const minLongitude = Math.min(...longitudes) - padding;
  const maxLongitude = Math.max(...longitudes) + padding;

  return {
    ne: [maxLongitude, maxLatitude],
    sw: [minLongitude, minLatitude],
  };
}

function getClosestSnapPoint(progress, snapPoints) {
  return snapPoints.reduce((closest, candidate) =>
    Math.abs(candidate - progress) < Math.abs(closest - progress) ? candidate : closest
  );
}

function shouldCaptureVerticalSheetGesture(gestureState) {
  const verticalDistance = Math.abs(gestureState.dy);
  const horizontalDistance = Math.abs(gestureState.dx);
  const verticalVelocity = Math.abs(gestureState.vy || 0);

  if (verticalDistance < 3 && verticalVelocity < 0.06) return false;
  return verticalDistance > horizontalDistance + 2;
}

function shouldCaptureHorizontalControlGesture(gestureState) {
  const horizontalDistance = Math.abs(gestureState.dx);
  const verticalDistance = Math.abs(gestureState.dy);
  const horizontalVelocity = Math.abs(gestureState.vx || 0);

  if (horizontalDistance < 2 && horizontalVelocity < 0.05) return false;
  return horizontalDistance >= verticalDistance;
}

function shouldCaptureSheetGesture({
  gestureState,
  currentProgress = 0,
  snapPoints = [0, 1],
  scrollOffset = 0,
  allowCaptureWhenExpanded = false,
}) {
  if (!shouldCaptureVerticalSheetGesture(gestureState)) return false;

  const minSnap = snapPoints[0] ?? 0;
  const maxSnap = snapPoints[snapPoints.length - 1] ?? 1;
  const nearExpanded = currentProgress >= maxSnap - 0.018;
  const isDraggingDown = gestureState.dy > 0;
  const contentAtTop = scrollOffset <= 2;

  if (!nearExpanded) return true;
  if (isDraggingDown) return contentAtTop;
  return allowCaptureWhenExpanded;
}

function getSheetReleaseSnapPoint(startProgress, projectedProgress, gestureState, snapPoints) {
  const orderedSnapPoints = [...snapPoints].sort((first, second) => first - second);
  const currentSnapIndex = orderedSnapPoints.findIndex(
    (snapPoint) => snapPoint === getClosestSnapPoint(startProgress, orderedSnapPoints)
  );
  const nearestProjected = getClosestSnapPoint(projectedProgress, orderedSnapPoints);

  if (Math.abs(gestureState.dy) < 12 && Math.abs(gestureState.vy) < 0.08) {
    return orderedSnapPoints[currentSnapIndex] ?? nearestProjected;
  }

  if (gestureState.vy <= -0.38 || gestureState.dy <= -56) {
    return orderedSnapPoints[Math.min(currentSnapIndex + 1, orderedSnapPoints.length - 1)] ?? nearestProjected;
  }

  if (gestureState.vy >= 0.38 || gestureState.dy >= 56) {
    return orderedSnapPoints[Math.max(currentSnapIndex - 1, 0)] ?? nearestProjected;
  }

  return nearestProjected;
}

function getNextSheetSnapPoint(currentProgress, snapPoints) {
  if (currentProgress < 0.18) return snapPoints[1] || 0.5;
  if (currentProgress < 0.78) return snapPoints[snapPoints.length - 1] || 1;
  return snapPoints[1] || 0.5;
}

function regionToBounds(region) {
  if (!region) return coordinatesToBounds([]);

  return {
    ne: [region.longitude + region.longitudeDelta / 2, region.latitude + region.latitudeDelta / 2],
    sw: [region.longitude - region.longitudeDelta / 2, region.latitude - region.latitudeDelta / 2],
  };
}

function coordinateToPosition(coordinate) {
  if (!isValidCoordinate(coordinate)) return [NORTH_BAY_REGION.longitude, NORTH_BAY_REGION.latitude];
  return [coordinate.longitude, coordinate.latitude];
}

function positionToCoordinate(position) {
  if (!Array.isArray(position) || position.length < 2) {
    return {
      latitude: NORTH_BAY_REGION.latitude,
      longitude: NORTH_BAY_REGION.longitude,
    };
  }

  const longitude = Number(position[0]);
  const latitude = Number(position[1]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return {
      latitude: NORTH_BAY_REGION.latitude,
      longitude: NORTH_BAY_REGION.longitude,
    };
  }

  return { longitude, latitude };
}

function buildLineFeature(coordinates, properties = {}) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  return {
    type: 'Feature',
    properties,
    geometry: {
      type: 'LineString',
      coordinates: validCoordinates.map(coordinateToPosition),
    },
  };
}

function buildPointFeature(coordinate, properties = {}) {
  return {
    type: 'Feature',
    properties,
    geometry: {
      type: 'Point',
      coordinates: coordinateToPosition(coordinate),
    },
  };
}

function buildFeatureCollection(features = []) {
  return {
    type: 'FeatureCollection',
    features,
  };
}

function isWarmRouteColor(color = '') {
  const normalized = String(color || '').toLowerCase();
  return (
    normalized.startsWith('#f59e0b') ||
    normalized.startsWith('#f97316') ||
    normalized.startsWith('#fb7185') ||
    normalized.startsWith('#fb923c') ||
    normalized.startsWith('#f43f5e')
  );
}

function getRouteRenderPalette(color = '#60a5fa') {
  if (isWarmRouteColor(color)) {
    return {
      halo: 'rgba(251, 191, 36, 0.42)',
      haloStrong: 'rgba(251, 191, 36, 0.58)',
      mid: 'rgba(253, 224, 71, 0.92)',
      core: '#fbbf24',
      endpoint: '#fde68a',
    };
  }

  return {
    halo: 'rgba(34, 211, 238, 0.34)',
    haloStrong: 'rgba(56, 189, 248, 0.52)',
    mid: 'rgba(125, 211, 252, 0.94)',
    core: '#38bdf8',
    endpoint: '#e0f2fe',
  };
}

function buildRouteLineWidthStops({ compact = 3, medium = 5, wide = 8, far = 12 }) {
  return ['interpolate', ['linear'], ['zoom'], 5, compact, 8, medium, 11, wide, 14, far];
}


function isSameBreakdownSnapshot(first = [], second = []) {
  if (first === second) return true;
  if (!Array.isArray(first) || !Array.isArray(second) || first.length !== second.length) return false;
  return first.every((item, index) => {
    const comparison = second[index];
    return (
      item?.key === comparison?.key &&
      item?.label === comparison?.label &&
      item?.value === comparison?.value
    );
  });
}

function isSameWeeklyDriverScoreStore(first = {}, second = {}) {
  if (first === second) return true;
  if (!first || !second) return false;

  return (
    first.currentWeekKey === second.currentWeekKey &&
    first.score === second.score &&
    first.tier === second.tier &&
    first.milesDriven === second.milesDriven &&
    first.drivesCompleted === second.drivesCompleted &&
    first.streakDays === second.streakDays &&
    first.updatedAt === second.updatedAt &&
    isSameBreakdownSnapshot(first.breakdown, second.breakdown)
  );
}

function interpolateCoordinate(coordinates, progress) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length === 0) {
    return {
      latitude: NORTH_BAY_REGION.latitude,
      longitude: NORTH_BAY_REGION.longitude,
    };
  }
  if (validCoordinates.length === 1) return validCoordinates[0];

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const scaledIndex = clampedProgress * (validCoordinates.length - 1);
  const index = Math.floor(scaledIndex);
  const nextIndex = Math.min(validCoordinates.length - 1, index + 1);
  const blend = scaledIndex - index;
  const start = validCoordinates[index];
  const end = validCoordinates[nextIndex];

  return {
    latitude: start.latitude + (end.latitude - start.latitude) * blend,
    longitude: start.longitude + (end.longitude - start.longitude) * blend,
  };
}

function areCoordinatesNear(first, second, epsilon = 0.00001) {
  return (
    isValidCoordinate(first) &&
    isValidCoordinate(second) &&
    Math.abs(first.latitude - second.latitude) <= epsilon &&
    Math.abs(first.longitude - second.longitude) <= epsilon
  );
}

function appendCoordinateIfDistinct(coordinates, coordinate) {
  if (!isValidCoordinate(coordinate)) return coordinates;
  if (coordinates.length === 0 || !areCoordinatesNear(coordinates[coordinates.length - 1], coordinate)) {
    coordinates.push(coordinate);
  }
  return coordinates;
}

function splitRouteCoordinatesByDistance(coordinates, alongMeters, cumulativeDistancesMeters = [], snappedCoordinate = null) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length === 0) {
    return { completed: [], remaining: [] };
  }

  if (validCoordinates.length === 1) {
    return { completed: validCoordinates, remaining: validCoordinates };
  }

  const metrics =
    Array.isArray(cumulativeDistancesMeters) && cumulativeDistancesMeters.length === validCoordinates.length
      ? cumulativeDistancesMeters
      : buildPolylineMetrics(validCoordinates).cumulativeDistancesMeters;
  const totalDistanceMeters = Number(metrics[metrics.length - 1] || 0);
  const clampedAlongMeters = Math.max(0, Math.min(totalDistanceMeters, Number(alongMeters || 0)));

  let segmentIndex = 0;
  for (let index = 1; index < metrics.length; index += 1) {
    if (clampedAlongMeters <= metrics[index]) {
      segmentIndex = Math.max(0, index - 1);
      break;
    }
    segmentIndex = Math.max(0, metrics.length - 2);
  }

  const segmentStartMeters = Number(metrics[segmentIndex] || 0);
  const segmentEndMeters = Number(metrics[segmentIndex + 1] || segmentStartMeters);
  const segmentRangeMeters = Math.max(segmentEndMeters - segmentStartMeters, 0);
  const segmentBlend = segmentRangeMeters > 0 ? (clampedAlongMeters - segmentStartMeters) / segmentRangeMeters : 0;
  const start = validCoordinates[segmentIndex];
  const end = validCoordinates[Math.min(segmentIndex + 1, validCoordinates.length - 1)];
  const currentCoordinate =
    snappedCoordinate && isValidCoordinate(snappedCoordinate)
      ? snappedCoordinate
      : {
          latitude: start.latitude + (end.latitude - start.latitude) * segmentBlend,
          longitude: start.longitude + (end.longitude - start.longitude) * segmentBlend,
        };
  const completed = appendCoordinateIfDistinct([...validCoordinates.slice(0, segmentIndex + 1)], currentCoordinate);
  const remaining = appendCoordinateIfDistinct([currentCoordinate], validCoordinates[Math.min(segmentIndex + 1, validCoordinates.length - 1)]);
  validCoordinates.slice(segmentIndex + 2).forEach((coordinate) => appendCoordinateIfDistinct(remaining, coordinate));

  return {
    completed,
    remaining,
  };
}

function splitRouteCoordinatesByProgress(coordinates, progress) {
  const metrics = buildPolylineMetrics(coordinates);
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return splitRouteCoordinatesByDistance(
    metrics.coordinates,
    (metrics.totalDistanceMeters || 0) * clampedProgress,
    metrics.cumulativeDistancesMeters
  );
}

function getPolylineDistanceMiles(coordinates = []) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length < 2) return 0;

  return validCoordinates.slice(1).reduce((total, coordinate, index) => {
    return total + getDistanceBetweenCoordinatesMiles(validCoordinates[index], coordinate);
  }, 0);
}

function getDistanceBetweenCoordinatesMiles(start, end) {
  if (!isValidCoordinate(start) || !isValidCoordinate(end)) return 0;

  const toRadians = (value) => (value * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const deltaLatitude = toRadians(end.latitude - start.latitude);
  const deltaLongitude = toRadians(end.longitude - start.longitude);
  const startLatitude = toRadians(start.latitude);
  const endLatitude = toRadians(end.latitude);

  const a =
    Math.sin(deltaLatitude / 2) * Math.sin(deltaLatitude / 2) +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(deltaLongitude / 2) * Math.sin(deltaLongitude / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceMeters = earthRadiusMeters * c;

  return distanceMeters * 0.000621371;
}

function metersToMiles(distanceMeters = 0) {
  return Number(distanceMeters || 0) * 0.000621371;
}

function milesToMeters(distanceMiles = 0) {
  return Number(distanceMiles || 0) / 0.000621371;
}

function formatDistanceMeters(distanceMeters = 0, units = 'miles') {
  return formatDistance(metersToMiles(distanceMeters), units);
}

function formatEtaTimestamp(timestamp) {
  if (!timestamp) return '--';
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatRemainingDuration(seconds = 0) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--';
  return formatMinutes(Math.max(1, Math.round(seconds / 60)));
}

function getManeuverDisplay(maneuver = {}) {
  const type = String(maneuver?.type || '').toLowerCase();
  const modifier = String(maneuver?.modifier || '').toLowerCase();

  if (type === 'arrive') return { icon: '●', label: 'Arrive' };
  if (type === 'depart') return { icon: '↑', label: 'Depart' };
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    return { icon: '⟲', label: 'Roundabout' };
  }
  if (modifier.includes('uturn')) return { icon: '↺', label: 'U-turn' };
  if (modifier.includes('sharp left')) return { icon: '↰', label: 'Sharp left' };
  if (modifier.includes('slight left')) return { icon: '↖', label: 'Slight left' };
  if (modifier.includes('left')) return { icon: '←', label: 'Left' };
  if (modifier.includes('sharp right')) return { icon: '↱', label: 'Sharp right' };
  if (modifier.includes('slight right')) return { icon: '↗', label: 'Slight right' };
  if (modifier.includes('right')) return { icon: '→', label: 'Right' };
  if (modifier.includes('straight')) return { icon: '↑', label: 'Continue' };
  if (type === 'merge' || type === 'fork') return { icon: '⤴', label: 'Merge' };
  if (type === 'end of road') return { icon: '↑', label: 'Continue' };

  return { icon: '↑', label: 'Continue' };
}

function buildPolylineMetrics(coordinates = []) {
  const validCoordinates = sanitizeCoordinates(coordinates);
  if (validCoordinates.length === 0) {
    return {
      coordinates: [],
      cumulativeDistancesMeters: [],
      totalDistanceMeters: 0,
    };
  }

  const cumulativeDistancesMeters = [0];
  let totalDistanceMeters = 0;

  for (let index = 1; index < validCoordinates.length; index += 1) {
    totalDistanceMeters += milesToMeters(
      getDistanceBetweenCoordinatesMiles(validCoordinates[index - 1], validCoordinates[index])
    );
    cumulativeDistancesMeters.push(totalDistanceMeters);
  }

  return {
    coordinates: validCoordinates,
    cumulativeDistancesMeters,
    totalDistanceMeters,
  };
}

function getRouteStepCoordinates(step = {}) {
  if (step?.geometry?.type === 'LineString' && Array.isArray(step.geometry.coordinates)) {
    return sanitizeCoordinates(step.geometry.coordinates.map(positionToCoordinate));
  }

  return [];
}

function projectCoordinateToRoute(coordinate, routeCoordinates = [], cumulativeDistancesMeters = []) {
  const validCoordinates = sanitizeCoordinates(routeCoordinates);
  if (!isValidCoordinate(coordinate) || validCoordinates.length === 0) {
    return {
      snappedCoordinate: null,
      alongMeters: 0,
      distanceFromRouteMeters: Infinity,
      segmentHeading: 0,
    };
  }

  if (validCoordinates.length === 1) {
    return {
      snappedCoordinate: validCoordinates[0],
      alongMeters: 0,
      distanceFromRouteMeters: milesToMeters(getDistanceBetweenCoordinatesMiles(coordinate, validCoordinates[0])),
      segmentHeading: 0,
    };
  }

  let bestProjection = {
    snappedCoordinate: validCoordinates[0],
    alongMeters: 0,
    distanceFromRouteMeters: Infinity,
    segmentHeading: 0,
  };

  for (let index = 0; index < validCoordinates.length - 1; index += 1) {
    const start = validCoordinates[index];
    const end = validCoordinates[index + 1];
    const referenceLatitude = ((start.latitude + end.latitude + coordinate.latitude) / 3) * (Math.PI / 180);
    const lonFactor = 111320 * Math.cos(referenceLatitude);
    const latFactor = 110540;

    const startX = start.longitude * lonFactor;
    const startY = start.latitude * latFactor;
    const endX = end.longitude * lonFactor;
    const endY = end.latitude * latFactor;
    const pointX = coordinate.longitude * lonFactor;
    const pointY = coordinate.latitude * latFactor;

    const deltaX = endX - startX;
    const deltaY = endY - startY;
    const segmentLengthSquared = deltaX * deltaX + deltaY * deltaY;
    const t =
      segmentLengthSquared > 0
        ? Math.max(0, Math.min(1, ((pointX - startX) * deltaX + (pointY - startY) * deltaY) / segmentLengthSquared))
        : 0;

    const snappedX = startX + deltaX * t;
    const snappedY = startY + deltaY * t;
    const distanceFromRouteMeters = Math.hypot(pointX - snappedX, pointY - snappedY);
    const segmentLengthMeters = Math.sqrt(segmentLengthSquared);
    const alongMeters =
      (cumulativeDistancesMeters[index] || 0) + segmentLengthMeters * t;

    if (distanceFromRouteMeters < bestProjection.distanceFromRouteMeters) {
      bestProjection = {
        snappedCoordinate: {
          latitude: start.latitude + (end.latitude - start.latitude) * t,
          longitude: start.longitude + (end.longitude - start.longitude) * t,
        },
        alongMeters,
        distanceFromRouteMeters,
        segmentHeading: getHeadingBetweenCoordinates(start, end),
      };
    }
  }

  return bestProjection;
}

function validateCatalogRouteGeometry(route, directionsResult) {
  const renderedCoordinates = sanitizeCoordinates(
    directionsResult?.polylineCoordinates || directionsResult?.routeCoordinates || []
  );
  if (renderedCoordinates.length < 2) {
    return { valid: false, errorCode: 'missing-geometry' };
  }

  const rawTargets = buildNavigationTargets(route);
  if (rawTargets.length === 0) {
    return { valid: false, errorCode: 'missing-anchors' };
  }

  const renderedMetrics = buildPolylineMetrics(renderedCoordinates);
  const startAnchor = rawTargets[0];
  const endAnchor = rawTargets[rawTargets.length - 1];
  const startOffsetMeters = milesToMeters(getDistanceBetweenCoordinatesMiles(startAnchor, renderedCoordinates[0]));
  const endOffsetMeters = milesToMeters(
    getDistanceBetweenCoordinatesMiles(endAnchor, renderedCoordinates[renderedCoordinates.length - 1])
  );

  if (startOffsetMeters > 3200 || endOffsetMeters > 3200) {
    return { valid: false, errorCode: 'anchor-mismatch' };
  }

  const hasDetachedWaypoint = rawTargets.some((target) => {
    const projection = projectCoordinateToRoute(
      target,
      renderedCoordinates,
      renderedMetrics.cumulativeDistancesMeters
    );
    return Number(projection.distanceFromRouteMeters || Infinity) > 2400;
  });

  if (hasDetachedWaypoint) {
    return { valid: false, errorCode: 'waypoint-detached' };
  }

  return { valid: true };
}

function buildNavigationDirections(routeResponse, metadata = {}) {
  if (!routeResponse?.geometry?.coordinates?.length) return null;

  const routeCoordinates = sanitizeCoordinates(routeResponse.geometry.coordinates.map(positionToCoordinate));
  const metrics = buildPolylineMetrics(routeCoordinates);
  const steps = [];
  const legs = [];
  let stepDistanceCursor = 0;

  (routeResponse.legs || []).forEach((leg, legIndex) => {
    const normalizedSteps = (leg.steps || []).map((step, stepIndex) => {
      const geometryCoordinates = getRouteStepCoordinates(step);
      const stepDistanceMeters = Number(
        step.distance || buildPolylineMetrics(geometryCoordinates).totalDistanceMeters || 0
      );
      const stepDurationSeconds = Number(step.duration || 0);
      const bannerInstructions = Array.isArray(step.bannerInstructions)
        ? step.bannerInstructions
        : Array.isArray(step.banner_instructions)
          ? step.banner_instructions
          : [];
      const voiceInstructions = Array.isArray(step.voiceInstructions)
        ? step.voiceInstructions
        : Array.isArray(step.voice_instructions)
          ? step.voice_instructions
          : [];
      const startDistanceMeters = stepDistanceCursor;
      const endDistanceMeters = startDistanceMeters + stepDistanceMeters;
      stepDistanceCursor = endDistanceMeters;

      const normalizedStep = {
        id: `${metadata.sessionId || metadata.routeId || 'route'}-leg-${legIndex}-step-${stepIndex}`,
        legIndex,
        stepIndex,
        distanceMeters: stepDistanceMeters,
        durationSeconds: stepDurationSeconds,
        geometryCoordinates,
        name: step.name || step.ref || '',
        destinations: step.destinations || '',
        mode: step.mode || 'driving',
        maneuver: step.maneuver || null,
        instruction:
          step.maneuver?.instruction ||
          bannerInstructions[0]?.primary?.text ||
          voiceInstructions[0]?.announcement ||
          null,
        bannerInstructions,
        voiceInstructions,
        startDistanceMeters,
        endDistanceMeters,
      };

      steps.push(normalizedStep);
      return normalizedStep;
    });

    legs.push({
      index: legIndex,
      distanceMeters: Number(leg.distance || normalizedSteps.reduce((total, step) => total + step.distanceMeters, 0)),
      durationSeconds: Number(leg.duration || normalizedSteps.reduce((total, step) => total + step.durationSeconds, 0)),
      summary: leg.summary || '',
      steps: normalizedSteps,
    });
  });

  const totalDistanceMeters = Number(routeResponse.distance || metrics.totalDistanceMeters || stepDistanceCursor || 0);
  const totalDurationSeconds = Number(routeResponse.duration || 0);
  const snappedWaypoints = Array.isArray(routeResponse.waypoints)
    ? routeResponse.waypoints
        .map((waypoint, index) => ({
          index,
          name: waypoint?.name || '',
          coordinate: Array.isArray(waypoint?.location) ? positionToCoordinate(waypoint.location) : null,
        }))
        .filter((waypoint) => isValidCoordinate(waypoint.coordinate))
    : [];

  return {
    uuid: routeResponse.uuid || null,
    routeCoordinates: metrics.coordinates,
    cumulativeDistancesMeters: metrics.cumulativeDistancesMeters,
    totalDistanceMeters,
    totalDurationSeconds,
    legs,
    steps,
    snappedWaypoints,
    voiceLocale: routeResponse.voiceLocale || 'en',
  };
}

function buildDirectionsRouteOption(routeResponse, metadata = {}) {
  if (!routeResponse?.geometry?.coordinates?.length) return null;

  const directions = buildNavigationDirections(routeResponse, metadata);
  if (!directions) return null;

  return {
    rawRoute: routeResponse,
    routeUuid: metadata.routeUuid || routeResponse.uuid || null,
    routeCoordinates: directions.routeCoordinates,
    polylineCoordinates: directions.routeCoordinates,
    distanceMiles: metersToMiles(directions.totalDistanceMeters),
    estimatedDuration: Math.round(directions.totalDurationSeconds / 60),
    bounds: coordinatesToBounds(directions.routeCoordinates, 0.012),
    directions,
  };
}

function buildDirectionsRouteOptionFromDirections(directions, metadata = {}) {
  if (!directions?.routeCoordinates?.length) return null;

  return {
    rawRoute: null,
    routeUuid: metadata.routeUuid || directions.uuid || null,
    routeCoordinates: directions.routeCoordinates,
    polylineCoordinates: directions.routeCoordinates,
    distanceMiles: metersToMiles(directions.totalDistanceMeters || 0),
    estimatedDuration: Math.round((directions.totalDurationSeconds || 0) / 60),
    bounds: coordinatesToBounds(directions.routeCoordinates, 0.012),
    directions,
  };
}

function getUpcomingNavigationVoiceInstruction(step, distanceToNextManeuverMeters) {
  if (!step?.voiceInstructions?.length) return null;
  return (
    step.voiceInstructions.find(
      (instruction) => distanceToNextManeuverMeters <= Number(instruction.distanceAlongGeometry || 0) + 12
    ) || step.voiceInstructions[0]
  );
}

function computeNavigationState(session, location, passiveSpeedMph = 0, heading = 0, previousNavigation = null) {
  if (!session?.directions || !isValidCoordinate(location)) return null;

  const { routeCoordinates, cumulativeDistancesMeters, totalDistanceMeters, totalDurationSeconds, steps, legs } = session.directions;
  const projection = projectCoordinateToRoute(location, routeCoordinates, cumulativeDistancesMeters);
  const distanceTraveledMeters = Math.max(0, Math.min(totalDistanceMeters, projection.alongMeters || 0));
  const remainingDistanceMeters = Math.max(0, totalDistanceMeters - distanceTraveledMeters);
  const progressPct = totalDistanceMeters > 0 ? Math.min(100, Math.round((distanceTraveledMeters / totalDistanceMeters) * 100)) : 0;
  const matchedStepIndex = steps.findIndex((step) => distanceTraveledMeters <= step.endDistanceMeters + 8);
  const resolvedStepIndex = matchedStepIndex === -1 ? Math.max(steps.length - 1, 0) : matchedStepIndex;
  const activeStep = steps[resolvedStepIndex] || null;
  const upcomingStep = steps[resolvedStepIndex + 1] || null;
  const distanceToNextManeuverMeters = upcomingStep
    ? Math.max(0, activeStep.endDistanceMeters - distanceTraveledMeters)
    : remainingDistanceMeters;
  const remainingDurationSeconds =
    totalDistanceMeters > 0 ? Math.max(0, Math.round(totalDurationSeconds * (remainingDistanceMeters / totalDistanceMeters))) : 0;
  const etaTimestamp = Date.now() + remainingDurationSeconds * 1000;
  const offRouteDistanceMeters = projection.distanceFromRouteMeters;
  const offRoute = offRouteDistanceMeters > NAVIGATION_OFF_ROUTE_THRESHOLD_METERS;
  const offRouteStreak = offRoute ? (previousNavigation?.offRouteStreak || 0) + 1 : 0;
  const destinationDistanceMeters = session.destinationCoordinate
    ? milesToMeters(getDistanceBetweenCoordinatesMiles(location, session.destinationCoordinate))
    : remainingDistanceMeters;
  const arrived =
    remainingDistanceMeters <= NAVIGATION_ARRIVAL_THRESHOLD_METERS ||
    destinationDistanceMeters <= NAVIGATION_ARRIVAL_THRESHOLD_METERS;
  const currentRoadName = activeStep?.name || upcomingStep?.name || null;
  const currentInstruction = activeStep?.instruction || null;
  const upcomingInstruction = upcomingStep?.instruction || activeStep?.instruction || null;
  const activeLegIndex = activeStep?.legIndex || 0;
  const waypointCount = Math.max(legs.length - 1, 0);
  const averageSpeedMph =
    distanceTraveledMeters > 0 && session.startedAt
      ? Math.max(
          0,
          Math.round(
            metersToMiles(distanceTraveledMeters) /
              Math.max((Date.now() - session.startedAt) / 3600000, 1 / 120)
          )
        )
      : 0;
  const renderDirections = session.renderDirections || session.directions;
  const renderRouteCoordinates = renderDirections?.routeCoordinates || routeCoordinates;
  const renderCumulativeDistancesMeters = renderDirections?.cumulativeDistancesMeters || cumulativeDistancesMeters;
  const renderTotalDistanceMeters = Number(renderDirections?.totalDistanceMeters || totalDistanceMeters || 0);
  const renderProjection = projectCoordinateToRoute(
    projection.snappedCoordinate || location,
    renderRouteCoordinates,
    renderCumulativeDistancesMeters
  );
  const rawRenderDistanceTraveledMeters = Math.max(
    0,
    Math.min(renderTotalDistanceMeters, Number(renderProjection.alongMeters || 0))
  );
  const previousRenderDistanceTraveledMeters = Math.max(0, Number(previousNavigation?.renderDistanceTraveledMeters || 0));
  let renderDistanceTraveledMeters = rawRenderDistanceTraveledMeters;

  if (previousNavigation && !session.rerouting && renderTotalDistanceMeters > 0) {
    const elapsedSincePreviousMs = Math.max(250, Math.min(Date.now() - Number(previousNavigation.lastUpdatedAt || 0), 8000));
    const speedMetersPerSecond = Math.max(
      3.5,
      Math.max(Number(passiveSpeedMph || 0), Number(previousNavigation.averageSpeedMph || 0)) * 0.44704
    );
    const allowedForwardJumpMeters = Math.max(
      NAVIGATION_PROGRESS_FORWARD_JUMP_MIN_METERS,
      Math.min(NAVIGATION_PROGRESS_FORWARD_JUMP_MAX_METERS, speedMetersPerSecond * (elapsedSincePreviousMs / 1000) + 18)
    );

    if (
      rawRenderDistanceTraveledMeters + NAVIGATION_PROGRESS_BACKTRACK_TOLERANCE_METERS < previousRenderDistanceTraveledMeters &&
      Number(renderProjection.distanceFromRouteMeters || Infinity) <= NAVIGATION_OFF_ROUTE_THRESHOLD_METERS * 1.4
    ) {
      renderDistanceTraveledMeters = previousRenderDistanceTraveledMeters;
    } else if (
      rawRenderDistanceTraveledMeters > previousRenderDistanceTraveledMeters + allowedForwardJumpMeters &&
      Number(renderProjection.distanceFromRouteMeters || Infinity) > 10
    ) {
      renderDistanceTraveledMeters = previousRenderDistanceTraveledMeters + allowedForwardJumpMeters;
    }
  }

  const renderRemainingDistanceMeters = Math.max(0, renderTotalDistanceMeters - renderDistanceTraveledMeters);
  const renderProgressRatio =
    renderTotalDistanceMeters > 0 ? Math.max(0, Math.min(1, renderDistanceTraveledMeters / renderTotalDistanceMeters)) : 0;
  const renderProgressPct = Math.round(renderProgressRatio * 100);

  return {
    snappedCoordinate: projection.snappedCoordinate || location,
    snappedHeading: projection.segmentHeading || heading || 0,
    distanceTraveledMeters,
    remainingDistanceMeters,
    totalDistanceMeters,
    remainingDurationSeconds,
    totalDurationSeconds,
    etaTimestamp,
    progressPct,
    activeLegIndex,
    activeStepIndex: resolvedStepIndex,
    activeStep,
    upcomingStep,
    currentInstruction,
    upcomingInstruction,
    distanceToNextManeuverMeters,
    currentRoadName,
    offRoute,
    offRouteDistanceMeters,
    offRouteStreak,
    arrived,
    waypointProgress: {
      completed: Math.min(activeLegIndex, waypointCount),
      total: waypointCount,
    },
    voiceInstruction: getUpcomingNavigationVoiceInstruction(activeStep, distanceToNextManeuverMeters),
    renderSnappedCoordinate: renderProjection.snappedCoordinate || projection.snappedCoordinate || location,
    renderDistanceTraveledMeters,
    renderRemainingDistanceMeters,
    renderTotalDistanceMeters,
    renderProgressRatio,
    renderProgressPct,
    lastUpdatedAt: Date.now(),
    liveSpeedMph: passiveSpeedMph,
    averageSpeedMph,
  };
}

function buildNavigationTargets(route, destinationCoordinate) {
  if (isValidCoordinate(destinationCoordinate)) {
    return [destinationCoordinate];
  }

  if (!route) return [];

  const startCoordinate = isValidCoordinate(route.anchorStartCoordinate) ? route.anchorStartCoordinate : getRouteStartCoordinate(route);
  const waypointCoordinates = sanitizeCoordinates(route.anchorWaypointCoordinates || route.waypointCoordinates || []);
  const endCoordinate = isValidCoordinate(route.anchorEndCoordinate) ? route.anchorEndCoordinate : getRouteEndCoordinate(route);
  return sanitizeCoordinates([startCoordinate, ...waypointCoordinates, endCoordinate]);
}

function buildScenicRouteRequest(route, originCoordinate) {
  const scenicTargets = buildNavigationTargets(route);
  if (!route || !isValidCoordinate(originCoordinate) || scenicTargets.length === 0) return null;

  const normalizedTargets = scenicTargets.filter((coordinate, index) => {
    if (index === 0) {
      return getDistanceBetweenCoordinatesMiles(originCoordinate, coordinate) > 0.04;
    }
    const previousCoordinate = scenicTargets[index - 1];
    return getDistanceBetweenCoordinatesMiles(previousCoordinate, coordinate) > 0.01;
  });

  if (normalizedTargets.length === 0) return null;

  return {
    origin: originCoordinate,
    destination: normalizedTargets[normalizedTargets.length - 1],
    waypoints: normalizedTargets.slice(0, -1),
  };
}

function getHeadingBetweenCoordinates(start, end) {
  if (!isValidCoordinate(start) || !isValidCoordinate(end)) return 0;

  const toRadians = (value) => (value * Math.PI) / 180;
  const toDegrees = (value) => (value * 180) / Math.PI;
  const startLatitude = toRadians(start.latitude);
  const endLatitude = toRadians(end.latitude);
  const deltaLongitude = toRadians(end.longitude - start.longitude);
  const y = Math.sin(deltaLongitude) * Math.cos(endLatitude);
  const x =
    Math.cos(startLatitude) * Math.sin(endLatitude) -
    Math.sin(startLatitude) * Math.cos(endLatitude) * Math.cos(deltaLongitude);
  const bearing = (toDegrees(Math.atan2(y, x)) + 360) % 360;

  return Math.round(bearing);
}

function normalizeHeading(degrees) {
  // Normalize heading to 0-360 range
  return (((degrees % 360) + 360) % 360);
}

function getHeadingLabel(heading = 0, extended = false) {
  // Normalize heading to 0-360 range
  const normalized = normalizeHeading(heading);
  
  if (extended) {
    // 16-point compass: N, NNE, NE, ENE, E, ESE, SE, SSE, S, SSW, SW, WSW, W, WNW, NW, NNW
    const labels16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    const index = Math.round((normalized / 360) * 16) % 16;
    return labels16[index];
  } else {
    // 8-point compass: N, NE, E, SE, S, SW, W, NW
    // Ranges: N (337.5-22.5), NE (22.5-67.5), E (67.5-112.5), SE (112.5-157.5), 
    //         S (157.5-202.5), SW (202.5-247.5), W (247.5-292.5), NW (292.5-337.5)
    const labels8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round((normalized / 45) % 8);
    return labels8[index];
  }
}

function getShortestHeadingDelta(fromDegrees = 0, toDegrees = 0) {
  let delta = normalizeHeading(toDegrees) - normalizeHeading(fromDegrees);
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

function interpolateNumber(start = 0, end = 0, ratio = 0.5) {
  return start + (end - start) * clampNumber(ratio, 0, 1);
}

function interpolateHeading(fromDegrees = 0, toDegrees = 0, ratio = 0.5) {
  return normalizeHeading(fromDegrees + getShortestHeadingDelta(fromDegrees, toDegrees) * clampNumber(ratio, 0, 1));
}

function inferCameraRoadContext({ roadName = '', route = null } = {}) {
  const contextText = [roadName, route?.roadType, route?.tag, route?.primaryCategory, route?.name]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const isFreeway = /\b(i-\d+|us-\d+|sr-\d+|ca-\d+|hwy|highway|freeway|interstate|expressway|motorway)\b/i.test(contextText);
  const isCity =
    !isFreeway &&
    /\b(st|street|ave|avenue|blvd|boulevard|downtown|main|market|broadway|city)\b/i.test(contextText);

  return {
    isFreeway,
    isCity,
  };
}

function buildSmoothedFollowCamera({
  mode = 'explore',
  previousState = null,
  targetCoordinate = null,
  speedMph = 0,
  isMoving = false,
  heading = 0,
  roadName = '',
  route = null,
  followMode = 'follow',
}) {
  if (!isValidCoordinate(targetCoordinate)) return null;

  const safeSpeed = clampNumber(Number(speedMph) || 0, 0, 90);
  const { isFreeway, isCity } = inferCameraRoadContext({ roadName, route });
  const moving = Boolean(isMoving) && safeSpeed >= 2.5;

  let targetZoom =
    mode === 'drive'
      ? moving
        ? interpolateNumber(15.45, 13.95, clampNumber((safeSpeed - 3) / 72, 0, 1))
        : 14.15
      : moving
        ? interpolateNumber(14.45, 12.85, clampNumber((safeSpeed - 3) / 72, 0, 1))
        : 13.2;

  if (isFreeway) targetZoom -= mode === 'drive' ? 0.28 : 0.22;
  else if (isCity || safeSpeed < 28) targetZoom += mode === 'drive' ? 0.16 : 0.12;

  targetZoom = clampNumber(targetZoom, mode === 'drive' ? 13.75 : 12.45, mode === 'drive' ? 15.6 : 14.6);

  const targetPitch =
    mode === 'drive'
      ? !moving
        ? 44
        : isFreeway
          ? 52
          : isCity || safeSpeed < 28
            ? 58
            : 55
      : 0;
  const animationDuration =
    mode === 'drive'
      ? !moving
        ? 560
        : isFreeway
          ? 500
          : 420
      : !moving
        ? 620
        : 500;
  const centerSmoothing =
    mode === 'drive'
      ? !moving
        ? 0.2
        : isFreeway
          ? 0.38
          : 0.3
      : !moving
        ? 0.18
        : 0.26;
  const zoomSmoothing = mode === 'drive' ? (!moving ? 0.22 : 0.28) : !moving ? 0.18 : 0.24;
  const headingSmoothing = mode === 'drive' ? (isFreeway ? 0.18 : 0.24) : 0.16;

  const nextCenterCoordinate =
    previousState && isValidCoordinate(previousState.centerCoordinate)
      ? {
          latitude: interpolateNumber(previousState.centerCoordinate.latitude, targetCoordinate.latitude, centerSmoothing),
          longitude: interpolateNumber(previousState.centerCoordinate.longitude, targetCoordinate.longitude, centerSmoothing),
        }
      : targetCoordinate;
  const nextZoomLevel = previousState
    ? interpolateNumber(previousState.zoomLevel ?? targetZoom, targetZoom, zoomSmoothing)
    : targetZoom;
  const targetHeading = followMode === 'north-up' ? 0 : heading || 0;
  const nextHeading =
    followMode === 'north-up'
      ? 0
      : previousState
        ? interpolateHeading(previousState.heading ?? targetHeading, targetHeading, headingSmoothing)
        : targetHeading;
  const nextPitch =
    mode === 'drive'
      ? previousState
        ? interpolateNumber(previousState.pitch ?? targetPitch, targetPitch, 0.22)
        : targetPitch
      : 0;

  return {
    centerCoordinate: nextCenterCoordinate,
    zoomLevel: +nextZoomLevel.toFixed(2),
    heading: Math.round(nextHeading),
    pitch: +nextPitch.toFixed(1),
    animationDuration,
    isFreeway,
    isCity,
  };
}

function shouldCommitFollowCameraUpdate(previousState, nextState, minimumIntervalMs = 220) {
  if (!nextState) return false;
  if (!previousState?.appliedAt) return true;

  const elapsedMs = Date.now() - previousState.appliedAt;
  const distanceMeters = isValidCoordinate(previousState.centerCoordinate)
    ? getDistanceBetweenCoordinatesMiles(previousState.centerCoordinate, nextState.centerCoordinate) * 1609.34
    : 999;
  const headingDelta = Math.abs(getShortestHeadingDelta(previousState.heading || 0, nextState.heading || 0));
  const zoomDelta = Math.abs((previousState.zoomLevel || 0) - (nextState.zoomLevel || 0));
  const pitchDelta = Math.abs((previousState.pitch || 0) - (nextState.pitch || 0));

  if (elapsedMs >= minimumIntervalMs) return true;

  return distanceMeters >= 6 || headingDelta >= 5 || zoomDelta >= 0.14 || pitchDelta >= 2.4;
}

function getMovementStatus(speedMph, hasFix) {
  if (!hasFix) return 'Waiting for GPS';
  if (speedMph < 3) return 'Parked';
  if (speedMph < 12) return 'Rolling';
  return 'Tracking live';
}

function getLiveSpeedTone(speedMph) {
  if (speedMph >= 71) return '#a855f7';
  if (speedMph >= 46) return '#ef4444';
  if (speedMph >= 25) return '#22c55e';
  if (speedMph >= 10) return '#f59e0b';
  return '#94a3b8';
}

function getWeekKey(date = new Date()) {
  const workingDate = new Date(date);
  workingDate.setHours(12, 0, 0, 0);
  const day = workingDate.getDay();
  const diff = workingDate.getDate() - day + (day === 0 ? -6 : 1);
  workingDate.setDate(diff);
  return getLocalDayKey(workingDate);
}

function getWeeklyDriverTier(score) {
  if (score >= 90) return 'Elite Driver';
  if (score >= 75) return 'Precision Driver';
  if (score >= 60) return 'Scenic Pro';
  if (score >= 45) return 'Consistent';
  if (score >= 25) return 'Explorer';
  return 'New Driver';
}

const DEFAULT_WEEKLY_DRIVER_SCORE_BREAKDOWN = Object.freeze([
  { key: 'miles', label: 'Weekly miles', value: 0 },
  { key: 'consistency', label: 'Consistency', value: 0 },
  { key: 'drives', label: 'Completed drives', value: 0 },
  { key: 'discovery', label: 'Discovery', value: 0 },
]);

const DEFAULT_WEEKLY_DRIVER_SCORE_BREAKDOWN_TOTALS = Object.freeze({
  miles: 0,
  consistency: 0,
  drives: 0,
  discovery: 0,
});

function buildWeeklyDriverScoreBreakdownTotals(breakdown = []) {
  return breakdown.reduce(
    (accumulator, item) => {
      if (!item?.key) return accumulator;
      accumulator[item.key] = Number(item.value || 0);
      return accumulator;
    },
    { ...DEFAULT_WEEKLY_DRIVER_SCORE_BREAKDOWN_TOTALS }
  );
}

function createDefaultWeeklyDriverScore(overrides = {}) {
  const fallbackBreakdown =
    Array.isArray(overrides.breakdown) && overrides.breakdown.length > 0
      ? overrides.breakdown
      : DEFAULT_WEEKLY_DRIVER_SCORE_BREAKDOWN;
  const fallbackScore = Number(overrides.score ?? overrides.total ?? 0) || 0;

  return {
    weekKey: overrides.weekKey || getWeekKey(),
    total: fallbackScore,
    score: fallbackScore,
    rank: overrides.rank || 'Novice',
    tier: overrides.tier || 'New Driver',
    delta: Number(overrides.delta || 0) || 0,
    breakdown: fallbackBreakdown,
    breakdownTotals: {
      ...buildWeeklyDriverScoreBreakdownTotals(fallbackBreakdown),
      ...(overrides.breakdownTotals || {}),
    },
    summary: overrides.summary || 'Your weekly score will appear here.',
  };
}

function getMeaningfulDashboardText(...values) {
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const normalized = String(value).trim();
    if (!normalized) continue;
    const lowered = normalized.toLowerCase();
    if (lowered === 'undefined' || lowered === 'null' || lowered === 'nan') continue;
    return normalized;
  }
  return '';
}

function joinDashboardFragments(parts = [], fallback = '', separator = ' • ') {
  const cleaned = parts
    .map((part) => getMeaningfulDashboardText(part))
    .filter(Boolean);
  return cleaned.length > 0 ? cleaned.join(separator) : fallback;
}

function normalizeRouteProgressionState(payload = {}) {
  const progression = payload && typeof payload === 'object' ? payload : {};
  const qualifyingRouteIdsByLaneId = progression.qualifyingRouteIdsByLaneId || {};

  return {
    ...DEFAULT_USER_PROGRESS.routeProgression,
    ...progression,
    unlockedLaneIds: uniqueArray(progression.unlockedLaneIds || []),
    localAnchorArea: progression.localAnchorArea || null,
    localAnchorState: progression.localAnchorState || null,
    lastProgressByLaneId: { ...(progression.lastProgressByLaneId || {}) },
    qualifyingRouteIdsByLaneId: Object.keys(qualifyingRouteIdsByLaneId).reduce(
      (accumulator, laneId) => ({
        ...accumulator,
        [laneId]: uniqueArray(qualifyingRouteIdsByLaneId[laneId] || []),
      }),
      {}
    ),
    lastUnlockedAtByLaneId: { ...(progression.lastUnlockedAtByLaneId || {}) },
  };
}

function isSameRouteProgressionState(first = {}, second = {}) {
  return JSON.stringify(normalizeRouteProgressionState(first)) === JSON.stringify(normalizeRouteProgressionState(second));
}

function inferCustomRouteRegion(routeCatalog, coordinate) {
  if (!coordinate || !Array.isArray(routeCatalog) || routeCatalog.length === 0) return 'Custom Drive';
  const nearestRoute = routeCatalog
    .slice()
    .sort(
      (first, second) =>
        getDistanceBetweenCoordinatesMiles(coordinate, getRouteStartCoordinate(first)) -
        getDistanceBetweenCoordinatesMiles(coordinate, getRouteStartCoordinate(second))
    )[0];
  return nearestRoute?.region || 'Custom Drive';
}

function getPoiAccentColor(category = '') {
  const normalizedCategory = category.toLowerCase();
  if (normalizedCategory.includes('gas')) return '#60a5fa';
  if (normalizedCategory.includes('coffee')) return '#a78bfa';
  if (normalizedCategory.includes('food')) return '#f59e0b';
  if (normalizedCategory.includes('restaurant')) return '#f97316';
  if (normalizedCategory.includes('grocery')) return '#22c55e';
  if (normalizedCategory.includes('hotel')) return '#38bdf8';
  if (normalizedCategory.includes('repair') || normalizedCategory.includes('service')) return '#ef4444';
  if (normalizedCategory.includes('shopping')) return '#c084fc';
  if (normalizedCategory.includes('charger')) return '#22d3ee';
  if (normalizedCategory.includes('park')) return '#22c55e';
  if (normalizedCategory.includes('landmark')) return '#f59e0b';
  if (normalizedCategory.includes('rest') || normalizedCategory.includes('parking')) return '#22c55e';
  if (normalizedCategory.includes('finish')) return '#22d3ee';
  if (normalizedCategory.includes('checkpoint')) return '#c084fc';
  return '#f59e0b';
}

function getPoiIconLabel(iconType = '') {
  const normalizedIcon = iconType.toLowerCase();
  if (normalizedIcon === 'overlook') return 'OV';
  if (normalizedIcon === 'viewpoint') return 'VP';
  if (normalizedIcon === 'coffee') return 'CF';
  if (normalizedIcon === 'food') return 'FD';
  if (normalizedIcon === 'gas') return 'GS';
  if (normalizedIcon === 'rest') return 'RS';
  if (normalizedIcon === 'parking') return 'PK';
  if (normalizedIcon === 'checkpoint') return 'CP';
  if (normalizedIcon === 'finish') return 'FN';
  if (normalizedIcon === 'start') return 'ST';
  if (normalizedIcon === 'photo') return 'PH';
  if (normalizedIcon === 'charger') return 'EV';
  if (normalizedIcon === 'hotel') return 'HT';
  if (normalizedIcon === 'service') return 'SV';
  return 'PO';
}

function getRouteProgressionAreaKey(route) {
  return String(route?.area || route?.areaLabel || route?.regionCollection || route?.region || 'northern-california')
    .trim()
    .toLowerCase();
}

function getRouteProgressionStateKey(route) {
  return String(route?.state || route?.stateLabel || 'CA')
    .trim()
    .toUpperCase();
}

function getVisiblePoiCategories(categoryMode = 'scenic') {
  if (categoryMode === 'all') {
    return [
      'scenic overlook',
      'viewpoint',
      'photo spot',
      'checkpoint',
      'coffee stop',
      'food stop',
      'gas station',
      'rest stop',
      'parking area',
      'restaurant',
      'grocery',
      'hotel',
      'repair / service',
      'shopping',
      'charger',
      'landmark',
      'park',
      'start point',
      'finish point',
    ];
  }

  if (categoryMode === 'stops') {
    return ['coffee stop', 'food stop', 'gas station', 'rest stop', 'parking area', 'restaurant', 'grocery', 'hotel', 'repair / service', 'shopping', 'charger'];
  }

  return ['scenic overlook', 'viewpoint', 'photo spot', 'checkpoint', 'start point', 'finish point'];
}

function formatPreferenceLabel(value = '') {
  return String(value)
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundToStep(value, step = 1) {
  if (!step) return value;
  return Math.round(value / step) * step;
}

function convertDistancePreferenceForDisplay(valueMiles = 0, units = 'miles') {
  return units === 'kilometers' ? valueMiles * 1.60934 : valueMiles;
}

function convertDistancePreferenceToStorage(displayValue = 0, units = 'miles') {
  return units === 'kilometers' ? displayValue / 1.60934 : displayValue;
}

function convertSpeedPreferenceForDisplay(valueMph = 0, units = 'miles') {
  return units === 'kilometers' ? valueMph * 1.60934 : valueMph;
}

function convertSpeedPreferenceToStorage(displayValue = 0, units = 'miles') {
  return units === 'kilometers' ? displayValue / 1.60934 : displayValue;
}

function getAccentOptionById(id = 'blue') {
  return SETTINGS_ACCENT_OPTIONS.find((option) => option.id === id) || SETTINGS_ACCENT_OPTIONS[0];
}

function getRoadPreferenceLabel(value = 50) {
  if (value <= 33) return 'Fast roads';
  if (value >= 67) return 'Back roads';
  return 'Balanced mix';
}

function getIntensityLabel(value = 50) {
  if (value <= 33) return 'Low';
  if (value >= 67) return 'High';
  return 'Balanced';
}

function getScenicPriorityLabel(value = 50) {
  if (value <= 33) return 'Direct';
  if (value >= 67) return 'Scenic';
  return 'Balanced';
}

function getNumericSettingDisplayValue(key, settings) {
  switch (key) {
    case 'weeklyGoalMiles':
    case 'longestRouteGoalMiles':
    case 'routeDiscoveryRadiusMiles':
      return `${Math.round(convertDistancePreferenceForDisplay(settings[key] || 0, settings.units))} ${settings.units === 'kilometers' ? 'km' : 'mi'}`;
    case 'averageSpeedGoalMph':
      return formatSpeed(settings[key] || 0, settings.units);
    case 'driveStreakGoalDays':
      return `${settings[key] || 0} days`;
    case 'fuelGoalGallons':
      return `${settings[key] || 0} gal`;
    case 'drivingTimeGoalHours':
      return `${settings[key] || 0} hr`;
    case 'destinationDiscoveryGoal':
      return `${settings[key] || 0} places`;
    case 'achievementTargetCount':
      return `${settings[key] || 0} unlocks`;
    case 'monthlyScenicRoutesGoal':
      return `${settings[key] || 0} routes`;
    default:
      return `${settings[key] ?? 0}`;
  }
}

function getNumericSettingEditorValue(key, settings) {
  switch (key) {
    case 'weeklyGoalMiles':
    case 'longestRouteGoalMiles':
    case 'routeDiscoveryRadiusMiles':
      return Math.round(convertDistancePreferenceForDisplay(settings[key] || 0, settings.units));
    case 'averageSpeedGoalMph':
      return Math.round(convertSpeedPreferenceForDisplay(settings[key] || 0, settings.units));
    default:
      return Number(settings[key] || 0);
  }
}

function convertNumericSettingToStorage(key, value, settings) {
  switch (key) {
    case 'weeklyGoalMiles':
    case 'longestRouteGoalMiles':
    case 'routeDiscoveryRadiusMiles':
      return +convertDistancePreferenceToStorage(value, settings.units).toFixed(1);
    case 'averageSpeedGoalMph':
      return +convertSpeedPreferenceToStorage(value, settings.units).toFixed(1);
    default:
      return value;
  }
}

function getNumericSettingUnitLabel(key, settings) {
  switch (key) {
    case 'weeklyGoalMiles':
    case 'longestRouteGoalMiles':
    case 'routeDiscoveryRadiusMiles':
      return settings.units === 'kilometers' ? 'km' : 'mi';
    case 'averageSpeedGoalMph':
      return settings.units === 'kilometers' ? 'km/h' : 'mph';
    case 'driveStreakGoalDays':
      return 'days';
    case 'fuelGoalGallons':
      return 'gal';
    case 'drivingTimeGoalHours':
      return 'hours';
    case 'destinationDiscoveryGoal':
      return 'places';
    case 'achievementTargetCount':
      return 'unlocks';
    case 'monthlyScenicRoutesGoal':
      return 'routes';
    default:
      return 'value';
  }
}

function parseNumericEditorInput(rawValue) {
  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) return rawValue;
  const sanitized = String(rawValue ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/[^0-9.-]/g, '');
  if (!sanitized || sanitized === '-' || sanitized === '.' || sanitized === '-.') return null;
  const parsed = Number(sanitized);
  return Number.isFinite(parsed) ? parsed : null;
}

function getBottomSheetDefaultSnapValue(preference = 'preview', snapPoints = [0, 0.5, 1]) {
  if (preference === 'immersive') return snapPoints[snapPoints.length - 1] ?? 1;
  if (preference === 'half') return snapPoints[1] ?? 0.5;
  return snapPoints[0] ?? 0;
}

function buildSettingsEditorQuickValues(editor) {
  if (!editor) return [];
  const step = editor.step || 1;
  const midpoint = roundToStep(editor.min + (editor.max - editor.min) / 2, step);
  return uniqueArray([editor.min, midpoint, editor.max]).filter((value) => Number.isFinite(value));
}

function getTimestampMs(value) {
  const timestamp = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function uniqueArray(values = []) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function areShallowEqualValues(previous, next) {
  if (Object.is(previous, next)) return true;

  if (Array.isArray(previous) && Array.isArray(next)) {
    if (previous.length !== next.length) return false;
    return previous.every((value, index) => Object.is(value, next[index]));
  }

  if (
    !previous ||
    !next ||
    typeof previous !== 'object' ||
    typeof next !== 'object' ||
    Array.isArray(previous) ||
    Array.isArray(next)
  ) {
    return false;
  }

  const previousKeys = Object.keys(previous);
  const nextKeys = Object.keys(next);
  if (previousKeys.length !== nextKeys.length) return false;

  return previousKeys.every((key) => Object.is(previous[key], next[key]));
}

function resolveStoreUpdate(previous, updater) {
  const candidate = typeof updater === 'function' ? updater(previous) : { ...previous, ...updater };
  const changed = !areShallowEqualValues(previous, candidate);
  return {
    next: changed ? candidate : previous,
    changed,
  };
}

function mergeRecentDestinationEntries(localEntries = [], remoteEntries = [], limit = 4) {
  const entries = [...remoteEntries, ...localEntries]
    .filter((entry) => entry?.name)
    .sort((first, second) => getTimestampMs(second?.selectedAt || second?.savedAt) - getTimestampMs(first?.selectedAt || first?.savedAt));

  return entries.reduce((accumulator, entry) => {
    const entryId =
      entry.id ||
      `${entry.name}-${entry.coordinate?.latitude || 'x'}-${entry.coordinate?.longitude || 'y'}`;
    if (accumulator.some((item) => item.id === entryId)) return accumulator;
    return [...accumulator, { ...entry, id: entryId }].slice(0, limit);
  }, []);
}

function mergeSavedDestinationLists(localDestinations = [], remoteDestinations = [], preferLocal = false) {
  if (!preferLocal) return remoteDestinations;

  const merged = [...remoteDestinations];
  localDestinations.forEach((destination) => {
    const existingIndex = merged.findIndex(
      (candidate) =>
        candidate.id === destination.id ||
        (candidate.providerPlaceId && candidate.providerPlaceId === destination.providerPlaceId)
    );

    if (existingIndex >= 0) {
      merged[existingIndex] = {
        ...merged[existingIndex],
        ...destination,
      };
      return;
    }

    merged.unshift(destination);
  });

  return merged.slice(0, 20);
}

function mergeCustomRouteLists(localRoutes = [], remoteRoutes = [], preferLocal = false) {
  if (!preferLocal) return remoteRoutes;

  const merged = [...remoteRoutes];
  localRoutes.forEach((route) => {
    const existingIndex = merged.findIndex((candidate) => candidate.id === route.id);
    if (existingIndex >= 0) {
      merged[existingIndex] = {
        ...merged[existingIndex],
        ...route,
      };
      return;
    }
    merged.unshift(route);
  });

  return merged;
}

function mergeDriveHistory(localDrives = [], remoteDrives = [], preferLocal = false) {
  if (!preferLocal) return remoteDrives;

  const merged = [...remoteDrives];
  localDrives.forEach((drive) => {
    const existingIndex = merged.findIndex((candidate) => candidate.id === drive.id);
    if (existingIndex >= 0) {
      merged[existingIndex] = {
        ...merged[existingIndex],
        ...drive,
      };
      return;
    }
    merged.unshift(drive);
  });

  return merged.sort((first, second) => getTimestampMs(second.completedAt || second.date) - getTimestampMs(first.completedAt || first.date));
}

function mergeAchievementStore(localStore, remoteStore, preferLocal = false) {
  if (!preferLocal) return remoteStore;

  const unlockedAtById = { ...(remoteStore?.unlockedAtById || {}) };
  const progressById = { ...(remoteStore?.progressById || {}) };
  const currentValueById = { ...(remoteStore?.currentValueById || {}) };

  Object.entries(localStore?.unlockedAtById || {}).forEach(([achievementId, unlockedAt]) => {
    if (!unlockedAt) return;
    const existing = unlockedAtById[achievementId];
    unlockedAtById[achievementId] =
      !existing || getTimestampMs(unlockedAt) < getTimestampMs(existing) ? unlockedAt : existing;
  });

  Object.entries(localStore?.progressById || {}).forEach(([achievementId, progress]) => {
    progressById[achievementId] = Math.max(Number(progressById[achievementId] || 0), Number(progress || 0));
  });

  Object.entries(localStore?.currentValueById || {}).forEach(([achievementId, currentValue]) => {
    currentValueById[achievementId] = Math.max(Number(currentValueById[achievementId] || 0), Number(currentValue || 0));
  });

  return {
    ...remoteStore,
    unlockedAtById,
    progressById,
    currentValueById,
    revealedSecretIds: uniqueArray([
      ...(remoteStore?.revealedSecretIds || []),
      ...(localStore?.revealedSecretIds || []),
    ]),
    lastSyncedAt: remoteStore?.lastSyncedAt || localStore?.lastSyncedAt || null,
  };
}

function mergeRecentSearchItems(localItems = [], remoteItems = [], preferLocal = false) {
  if (!preferLocal) return remoteItems;
  return localItems.reduce((accumulator, item) => upsertRecentSearch(accumulator, item, 10), remoteItems || []);
}

function hasMeaningfulPreferenceState(localPreferences = {}) {
  const mergedPreferences = {
    ...DEFAULT_APP_PREFERENCES,
    ...(localPreferences || {}),
  };

  return Object.keys(DEFAULT_APP_PREFERENCES).some((key) => !areShallowEqualValues(mergedPreferences[key], DEFAULT_APP_PREFERENCES[key]));
}

function hasMeaningfulLocalState(localState = {}) {
  const localProgress = localState.userProgress || {};
  const localAchievementStore = localState.achievementStore || {};
  const localRouteProgression = localProgress.routeProgression || {};
  const localRouteLibraryState = {
    ...DEFAULT_ROUTE_LIBRARY_STATE,
    ...(localState.routeLibraryState || {}),
  };
  const localPlannerPreview = {
    ...DEFAULT_PLANNER_PREVIEW,
    ...(localState.plannerPreview || {}),
  };

  return Boolean(
    (localProgress.drives || []).length > 0 ||
      (localProgress.savedRouteIds || []).length > 0 ||
      (localProgress.favoriteRouteIds || []).length > 0 ||
      (localProgress.recentDestinationEntries || []).length > 0 ||
      (localState.savedDestinationsStore?.destinations || []).length > 0 ||
      (localState.customRoutesStore?.routes || []).filter((route) => !route.isTemporary).length > 0 ||
      Object.keys(localAchievementStore.unlockedAtById || {}).length > 0 ||
      Object.keys(localRouteProgression.lastProgressByLaneId || {}).length > 0 ||
      Object.keys(localState.weeklyDriverScoreStore?.historyByWeekKey || {}).length > 0 ||
      hasMeaningfulPreferenceState(localState.appPreferences) ||
      !areShallowEqualValues(localRouteLibraryState, DEFAULT_ROUTE_LIBRARY_STATE) ||
      !areShallowEqualValues(localPlannerPreview, DEFAULT_PLANNER_PREVIEW)
  );
}

function mergeCloudStateWithLocalState(cloudState, localState, syncMetadata) {
  const cloudHasRemoteData = Boolean(cloudState?.syncMeta?.hasRemoteData);
  const hasPendingLocalChanges = Boolean(syncMetadata?.pendingCloudSync && syncMetadata?.lastLocalMutationAt);
  const shouldPreserveLocalWithoutCloud = !cloudHasRemoteData && hasMeaningfulLocalState(localState);
  const shouldPreferLocalData = hasPendingLocalChanges || shouldPreserveLocalWithoutCloud;
  const remotePreferencesUpdatedAt = getTimestampMs(cloudState?.syncMeta?.preferencesUpdatedAt);
  const shouldPreferLocalPreferences =
    shouldPreserveLocalWithoutCloud ||
    (hasPendingLocalChanges && getTimestampMs(syncMetadata?.lastLocalMutationAt) >= remotePreferencesUpdatedAt);
  const dirtyPreferenceKeys = syncMetadata?.dirtyPreferenceKeys || [];

  const mergedPreferences = shouldPreserveLocalWithoutCloud
    ? localState.appPreferences
    : shouldPreferLocalPreferences
    ? dirtyPreferenceKeys.reduce(
        (accumulator, key) => ({
          ...accumulator,
          [key]: localState.appPreferences?.[key] ?? accumulator[key],
        }),
        { ...(cloudState.appPreferences || {}) }
      )
    : cloudState.appPreferences;

  const mergedUserProgress = shouldPreferLocalData
    ? {
        ...(cloudState.userProgress || {}),
        ...(localState.userProgress || {}),
        drives: mergeDriveHistory(localState.userProgress?.drives, cloudState.userProgress?.drives, true),
        favoriteRouteIds: uniqueArray([...(cloudState.userProgress?.favoriteRouteIds || []), ...(localState.userProgress?.favoriteRouteIds || [])]),
        savedRouteIds: uniqueArray([...(cloudState.userProgress?.savedRouteIds || []), ...(localState.userProgress?.savedRouteIds || [])]),
        recentlyViewedRouteIds: uniqueArray([...(localState.userProgress?.recentlyViewedRouteIds || []), ...(cloudState.userProgress?.recentlyViewedRouteIds || [])]).slice(0, 8),
        recentStartupRouteIds: uniqueArray([...(localState.userProgress?.recentStartupRouteIds || []), ...(cloudState.userProgress?.recentStartupRouteIds || [])]).slice(0, STARTUP_ROUTE_HISTORY_LIMIT),
        plannedRouteIds: uniqueArray([...(localState.userProgress?.plannedRouteIds || []), ...(cloudState.userProgress?.plannedRouteIds || [])]).slice(0, 8),
        recentDestinationEntries: mergeRecentDestinationEntries(
          localState.userProgress?.recentDestinationEntries,
          cloudState.userProgress?.recentDestinationEntries
        ),
        routeProgression: normalizeRouteProgressionState({
          ...(cloudState.userProgress?.routeProgression || {}),
          ...(localState.userProgress?.routeProgression || {}),
          unlockedLaneIds: uniqueArray([
            ...(cloudState.userProgress?.routeProgression?.unlockedLaneIds || []),
            ...(localState.userProgress?.routeProgression?.unlockedLaneIds || []),
          ]),
          localAnchorArea:
            localState.userProgress?.routeProgression?.localAnchorArea ||
            cloudState.userProgress?.routeProgression?.localAnchorArea ||
            null,
          localAnchorState:
            localState.userProgress?.routeProgression?.localAnchorState ||
            cloudState.userProgress?.routeProgression?.localAnchorState ||
            null,
          lastProgressByLaneId: uniqueArray([
            ...Object.keys(cloudState.userProgress?.routeProgression?.lastProgressByLaneId || {}),
            ...Object.keys(localState.userProgress?.routeProgression?.lastProgressByLaneId || {}),
          ]).reduce(
            (accumulator, laneId) => ({
              ...accumulator,
              [laneId]: Math.max(
                Number((cloudState.userProgress?.routeProgression?.lastProgressByLaneId || {})[laneId] || 0),
                Number((localState.userProgress?.routeProgression?.lastProgressByLaneId || {})[laneId] || 0)
              ),
            }),
            {}
          ),
          qualifyingRouteIdsByLaneId: {
            ...(cloudState.userProgress?.routeProgression?.qualifyingRouteIdsByLaneId || {}),
            ...(localState.userProgress?.routeProgression?.qualifyingRouteIdsByLaneId || {}),
          },
          lastUnlockedAtByLaneId: {
            ...(cloudState.userProgress?.routeProgression?.lastUnlockedAtByLaneId || {}),
            ...(localState.userProgress?.routeProgression?.lastUnlockedAtByLaneId || {}),
          },
        }),
      }
    : cloudState.userProgress;

  return {
    ...cloudState,
    appPreferences: mergedPreferences,
    achievementStore: mergeAchievementStore(localState.achievementStore, cloudState.achievementStore, shouldPreferLocalData),
    userProgress: mergedUserProgress,
    savedDestinationsStore: {
      destinations: mergeSavedDestinationLists(
        localState.savedDestinationsStore?.destinations,
        cloudState.savedDestinationsStore?.destinations,
        shouldPreferLocalData
      ),
    },
    customRoutesStore: {
      routes: mergeCustomRouteLists(
        (localState.customRoutesStore?.routes || []).filter((route) => !route.isTemporary),
        cloudState.customRoutesStore?.routes,
        shouldPreferLocalData
      ),
      activeRecording: null,
    },
    weeklyDriverScoreStore: {
      historyByWeekKey: shouldPreferLocalData
        ? {
            ...(cloudState.weeklyDriverScoreStore?.historyByWeekKey || {}),
            ...(localState.weeklyDriverScoreStore?.historyByWeekKey || {}),
          }
        : cloudState.weeklyDriverScoreStore?.historyByWeekKey || {},
    },
    recentSearchesStore: {
      items: mergeRecentSearchItems(
        localState.recentSearchesStore?.items,
        cloudState.recentSearchesStore?.items,
        shouldPreferLocalData
      ),
    },
    plannerPreview: shouldPreferLocalPreferences
      ? {
          ...(cloudState.plannerPreview || {}),
          ...(localState.plannerPreview || {}),
          selectedRouteId: null,
        }
      : cloudState.plannerPreview,
    routeLibraryState: shouldPreferLocalPreferences
      ? {
          ...(cloudState.routeLibraryState || {}),
          ...(localState.routeLibraryState || {}),
        }
      : cloudState.routeLibraryState,
    placeSearchStore: shouldPreferLocalPreferences
      ? {
          ...(cloudState.placeSearchStore || {}),
          provider: localState.placeSearchStore?.provider || cloudState.placeSearchStore?.provider,
        }
      : cloudState.placeSearchStore,
  };
}

function uniqueRouteValues(values = []) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function routeKey(value = '') {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function inferRoutePrimaryCategory(route = {}) {
  const routeText = [
    route.name,
    route.region,
    route.regionCollection,
    route.tag,
    route.roadType,
    route.roadStyle,
    route.terrainNotes,
    ...(route.scenicTags || []),
    ...(route.highlights || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (/track|raceway|circuit|performance/.test(routeText)) return 'Performance';
  if (/coast|ocean|shore|headland|harbor|beach|pacific/.test(routeText)) return 'Coastal';
  if (/vineyard|wine|estate|carneros|silverado|dry creek|napa|sonoma/.test(routeText)) return 'Vineyard';
  if (/redwood|forest|woods|grove|sequoia/.test(routeText)) return 'Forest';
  if (/desert|badwater|basin|joshua|borrego|mojave|salt/.test(routeText)) return 'Desert';
  if (/lake|reservoir|delta|river|mono|bay/.test(routeText)) return 'Lake';
  if (/mount|summit|pass|alpine|ridge|crest|palomar|angeles|sierr/.test(routeText)) return 'Mountain';
  if (/canyon|gorge|grade/.test(routeText)) return 'Canyon';
  if (/cruise|boulevard|city edge|harbor drive/.test(routeText)) return 'Cruise';
  if (/backroad|backroads|country road|foothill/.test(routeText)) return 'Backroads';
  return 'Scenic';
}

function inferRouteDriveStyle(route = {}, primaryCategory = 'Scenic') {
  const routeText = [
    route.name,
    route.roadType,
    route.roadStyle,
    route.terrainNotes,
    ...(route.scenicTags || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (primaryCategory === 'Performance' || /track|lap|performance/.test(routeText)) return 'Performance';
  if (route.difficulty === 'Expert' || /switchback|technical|tight|ridge|twist/.test(routeText)) return 'Technical';
  if (/tour|highway|byway|connector/.test(routeText) || Number(route.distanceMiles || route.miles || 0) >= 80) return 'Touring';
  if (primaryCategory === 'Cruise' || /cruise|harbor|shoreline|boulevard/.test(routeText)) return 'Cruise';
  if (primaryCategory === 'Scenic' || /scenic|vista|overlook/.test(routeText)) return 'Scenic';
  return 'Balanced';
}

function inferRouteLengthCategory(distanceMiles = 0, estimatedMinutes = 0) {
  if (distanceMiles >= 80 || estimatedMinutes >= 130) return 'Long Drive';
  if (distanceMiles <= 35 || estimatedMinutes <= 50) return 'Quick Drive';
  return 'Weekend';
}

function hashStringWithSeed(value = '', seed = 0) {
  let hash = seed || 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 33 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function getRouteTimeAffinityScore(route, hour = 12) {
  const bestTime = String(route?.bestTime || '').toLowerCase();
  if (!bestTime) return 0;
  if (bestTime.includes('sunrise')) return hour < 10 ? 12 : 2;
  if (bestTime.includes('morning')) return hour < 12 ? 9 : 3;
  if (bestTime.includes('late afternoon')) return hour >= 15 && hour < 19 ? 10 : 3;
  if (bestTime.includes('golden hour')) return hour >= 16 && hour < 20 ? 11 : 4;
  if (bestTime.includes('sunset') || bestTime.includes('blue hour')) return hour >= 17 ? 12 : 2;
  if (bestTime.includes('night')) return hour >= 19 ? 10 : 1;
  return 4;
}

function inferRouteState(route = {}) {
  return route.state || (String(route.area || '').includes('nevada') ? 'NV' : 'CA');
}

function getRouteSearchWeight(route, settings, currentCoordinate) {
  const routeText = [
    route.name,
    route.stateLabel,
    route.areaLabel,
    route.region,
    route.regionCollection,
    route.startArea,
    route.endArea,
    route.tag,
    route.roadType,
    route.roadStyle,
    route.primaryCategory,
    route.subcategory,
    route.driveStyle,
    route.terrainNotes,
    route.bestSeason,
    route.atmosphereLabel,
    ...(route.secondaryCategories || []),
    ...(route.sceneryType || []),
    ...(route.scenicTags || []),
    ...(route.highlights || []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const scenicSignal = Math.min(1, ((route.scenicTags?.length || 0) + (route.featured ? 2 : 0)) / 5);
  const elevationSignal = clampNumber(Number(route.elevationFeet || 0) / 1800, 0, 1);
  const twistySignal = /switchback|twist|technical|ridge|mountain|canyon|sweeper|backroad|bohemian/i.test(routeText)
    ? 1
    : route.difficulty === 'Expert' || route.difficulty === 'Advanced'
      ? 0.78
      : 0.38;
  const highwaySignal = /highway|hwy|freeway|trail/i.test(routeText) ? 1 : 0.25;
  const vineyardSignal = /vineyard|wine|carneros|silverado|dry creek|sonoma|napa/i.test(routeText) ? 1 : 0.18;
  const mountainSignal = /mount|ridge|headlands|redwood|forest|tam|mountain/i.test(routeText) ? 1 : 0.22;
  const lakeSignal = /lake|berryessa|bay|delta|shoreline|coast|ocean|reservoir/i.test(routeText) ? 1 : 0.2;
  const nearbyMiles = isValidCoordinate(currentCoordinate) ? getDistanceBetweenCoordinatesMiles(currentCoordinate, getRouteStartCoordinate(route)) : 12;
  const proximitySignal = clampNumber(1 - nearbyMiles / 42, 0, 1);

  const landscapeSignal =
    settings.landscapePreference === 'mountain'
      ? mountainSignal
      : settings.landscapePreference === 'lake'
        ? lakeSignal
        : vineyardSignal;
  const backroadBias = settings.roadPreference >= 50 ? clampNumber(1 - highwaySignal, 0, 1) : highwaySignal;
  const scenicBias = settings.scenicPriority / 100;
  const elevationBias = settings.elevationPreference / 100;
  const twistyBias = settings.twistyRoadPreference / 100;

  return (
    scenicSignal * (12 + scenicBias * 16) +
    proximitySignal * 14 +
    landscapeSignal * 11 +
    backroadBias * 10 +
    elevationSignal * (6 + elevationBias * 10) +
    twistySignal * (4 + twistyBias * 12) +
    (route.type === 'loop' ? 2.4 : 0) -
    (settings.avoidHighways ? highwaySignal * 9 : 0)
  );
}

function shouldIncludePoiForPreferences(poi, settings) {
  const normalizedCategory = String(poi?.categoryKey || poi?.category || '').toLowerCase();
  if (!settings.suggestGasStops && normalizedCategory.includes('gas')) return false;
  if (!settings.suggestCoffeeStops && (normalizedCategory.includes('coffee') || normalizedCategory.includes('cafe'))) return false;
  return true;
}

function getPoiPreferenceWeight(poi, settings) {
  const normalizedCategory = String(poi?.categoryKey || poi?.category || '').toLowerCase();
  let score = Number(poi?.priority || 0) * 4 + Number(poi?.scenicScore || 0);

  if (normalizedCategory.includes('scenic') || normalizedCategory.includes('viewpoint') || normalizedCategory.includes('photo')) {
    score += settings.scenicPriority / 12;
  }
  if (normalizedCategory.includes('gas') && settings.suggestGasStops) {
    score += 8;
  }
  if ((normalizedCategory.includes('coffee') || normalizedCategory.includes('cafe')) && settings.suggestCoffeeStops) {
    score += 8;
  }

  return score;
}

function getPlaceCategoryLabel(placeClass = '', placeType = '') {
  const combined = `${placeClass} ${placeType}`.toLowerCase();
  if (combined.includes('fuel')) return 'Gas station';
  if (combined.includes('restaurant') || combined.includes('fast_food')) return 'Restaurant';
  if (combined.includes('cafe') || combined.includes('coffee')) return 'Coffee';
  if (combined.includes('parking')) return 'Parking';
  if (combined.includes('hotel') || combined.includes('motel') || combined.includes('tourism')) return 'Hotel';
  if (combined.includes('supermarket') || combined.includes('grocery')) return 'Grocery';
  if (combined.includes('shop')) return 'Shopping';
  if (combined.includes('car_repair') || combined.includes('service')) return 'Service';
  if (combined.includes('charging_station')) return 'Charger';
  if (combined.includes('park') || combined.includes('nature_reserve')) return 'Park';
  if (combined.includes('viewpoint')) return 'Viewpoint';
  if (combined.includes('attraction') || combined.includes('museum') || combined.includes('memorial')) return 'Landmark';
  return 'Destination';
}

function buildLocalSearchResults(query, routeCatalog, poiCatalog, units = 'miles') {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];
  const isAddressLike = /\d/.test(normalizedQuery) || /\b(st|street|rd|road|ave|avenue|blvd|boulevard|dr|drive|ln|lane|ct|court|way|hwy|highway)\b/i.test(normalizedQuery);
  const isCommonPlaceQuery = /\b(coffee|cafe|gas|airport|parking|restaurant|hotel|grocery|repair|charger|station|starbucks|target|safeway|walmart)\b/i.test(
    normalizedQuery
  );
  const routeQueryFields = ['loop', 'scenic', 'ridge', 'coastal', 'sunrise', 'mountain', 'track', 'vineyard', 'redwood'];
  const scenicPoiTerms = ['overlook', 'viewpoint', 'photo', 'vista', 'trailhead', 'summit', 'scenic', 'coastal', 'vineyard', 'redwood'];
  const isRouteFocusedQuery = routeQueryFields.some((term) => normalizedQuery.includes(term));
  const isScenicPoiQuery = scenicPoiTerms.some((term) => normalizedQuery.includes(term));
  const allowRouteMatches = !isAddressLike && (!isCommonPlaceQuery || isRouteFocusedQuery);
  const allowLocalPoiMatches = !isAddressLike && (!isCommonPlaceQuery || isRouteFocusedQuery || isScenicPoiQuery);

  const getRouteSearchScore = (route) => {
    const haystack = [
      route.name,
      route.stateLabel,
      route.areaLabel,
      route.region,
      route.regionCollection,
      route.startArea,
      route.endArea,
      route.primaryCategory,
      route.subcategory,
      route.driveStyle,
      route.tag,
      route.type,
      route.roadType,
      route.terrainNotes,
      route.bestSeason,
      ...(route.secondaryCategories || []),
      ...(route.sceneryType || []),
      ...(route.discoveryTags || []),
      ...(route.scenicTags || []),
      ...(route.highlights || []),
    ]
      .filter(Boolean)
      .map((value) => String(value).toLowerCase());

    if (!haystack.some((value) => value.includes(normalizedQuery))) {
      return -1;
    }

    let score = 0;
    if (route.name?.toLowerCase() === normalizedQuery) score += 64;
    if (route.name?.toLowerCase().startsWith(normalizedQuery)) score += 38;
    if (route.name?.toLowerCase().includes(normalizedQuery)) score += 24;
    if (route.region?.toLowerCase().includes(normalizedQuery)) score += 18;
    if (route.regionCollection?.toLowerCase().includes(normalizedQuery)) score += 16;
    if (route.stateLabel?.toLowerCase().includes(normalizedQuery)) score += 12;
    if (route.startArea?.toLowerCase().includes(normalizedQuery)) score += 14;
    if (route.endArea?.toLowerCase().includes(normalizedQuery)) score += 12;
    if (route.primaryCategory?.toLowerCase().includes(normalizedQuery)) score += 14;
    if (route.subcategory?.toLowerCase().includes(normalizedQuery)) score += 10;
    if (route.driveStyle?.toLowerCase().includes(normalizedQuery)) score += 10;
    if (route.tag?.toLowerCase().includes(normalizedQuery)) score += 14;
    if ((route.roadType || '').toLowerCase().includes(normalizedQuery)) score += 12;
    if ((route.terrainNotes || '').toLowerCase().includes(normalizedQuery)) score += 8;
    if ((route.highlights || []).some((value) => String(value).toLowerCase().includes(normalizedQuery))) score += 12;
    if ((route.discoveryTags || []).some((value) => String(value).toLowerCase().includes(normalizedQuery))) score += 10;
    if ((route.sceneryType || []).some((value) => String(value).toLowerCase().includes(normalizedQuery))) score += 10;
    if ((route.scenicTags || []).some((value) => String(value).toLowerCase().includes(normalizedQuery))) score += 10;
    if (route.featured) score += 3;
    return score;
  };

  const routeResults = allowRouteMatches
    ? routeCatalog
        .map((route) => ({ route, score: getRouteSearchScore(route) }))
        .filter(({ score }) => score >= 0)
        .sort((first, second) => second.score - first.score)
        .slice(0, 5)
        .map(({ route }) => route)
        .map((route) => ({
          id: `route-${route.id}`,
          kind: 'route',
          name: route.name,
          subtitle: `${route.regionCollection || route.region} • ${route.primaryCategory} • ${formatDistance(getRouteDistanceMiles(route), units)}`,
          category: route.primaryCategory || route.tag,
          coordinate: getRouteStartCoordinate(route),
          accent: route.color,
          routeId: route.id,
          route,
          source: 'route-library',
        }))
    : [];

  const poiResults = allowLocalPoiMatches
    ? poiCatalog
        .filter((poi) =>
          [poi.name, poi.category, poi.shortDescription, poi.route?.name, poi.route?.region]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(normalizedQuery))
        )
        .slice(0, 4)
        .map((poi) => ({
          id: `poi-${poi.id}`,
          kind: 'poi',
          name: poi.name,
          subtitle: poi.route ? `${poi.route.name} • ${poi.category}` : poi.category,
          category: poi.category,
          coordinate: poi.coordinate,
          accent: poi.accent,
          poiId: poi.id,
          routeId: poi.routeId || null,
          poi,
        }))
    : [];

  return [...routeResults, ...poiResults];
}

function createSearchSessionToken() {
  return `bd-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function buildMapboxUrl(pathname, params) {
  const url = new URL(`${MAPBOX_SEARCH_BASE_URL}${pathname}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value == null || value === '') return;
    url.searchParams.set(key, String(value));
  });
  url.searchParams.set('access_token', MAPBOX_PUBLIC_TOKEN);
  return url.toString();
}

function buildMapboxPlaceFromSuggestion(suggestion = {}) {
  const subtitle = suggestion.full_address || suggestion.place_formatted || suggestion.address || 'Search result';
  const category =
    suggestion.feature_type === 'poi'
      ? suggestion.poi_category?.[0] || suggestion.feature_type
      : suggestion.feature_type === 'category'
        ? 'Category'
        : suggestion.feature_type || 'Destination';

  return {
    id: `mapbox-suggest-${suggestion.mapbox_id}`,
    kind: 'place',
    name: suggestion.name || suggestion.name_preferred || 'Destination',
    subtitle,
    category: formatPreferenceLabel(category.replace(/_/g, '-')),
    categoryKey: String(category).replace(/_/g, ' ').toLowerCase(),
    coordinate: null,
    accent: '#60a5fa',
    source: 'mapbox',
    providerPlaceId: suggestion.mapbox_id,
    provider: 'mapbox-search-box',
    providerType: suggestion.feature_type || 'poi',
    providerCategories: suggestion.poi_category_ids || suggestion.poi_category || [],
    address: suggestion.full_address || suggestion.address || subtitle,
    iconType: suggestion.maki || 'marker',
    rating: null,
    image: null,
    etaMinutes: suggestion.eta || null,
  };
}

function buildMapboxPlaceFromFeature(feature = {}) {
  const properties = feature.properties || {};
  const coordinates = properties.coordinates || {};
  const latitude = Number(coordinates.latitude ?? feature.geometry?.coordinates?.[1]);
  const longitude = Number(coordinates.longitude ?? feature.geometry?.coordinates?.[0]);
  const subtitle = properties.full_address || properties.place_formatted || properties.address || 'Destination ready';
  const category =
    properties.feature_type === 'poi'
      ? properties.poi_category?.[0] || properties.feature_type
      : properties.feature_type || 'destination';

  return {
    id: `mapbox-feature-${properties.mapbox_id || `${longitude}-${latitude}`}`,
    kind: 'place',
    name: properties.name || properties.name_preferred || 'Destination',
    subtitle,
    category: formatPreferenceLabel(String(category).replace(/_/g, '-')),
    categoryKey: String(category).replace(/_/g, ' ').toLowerCase(),
    coordinate:
      Number.isFinite(latitude) && Number.isFinite(longitude)
        ? {
            latitude,
            longitude,
          }
        : null,
    accent: '#60a5fa',
    source: 'mapbox',
    providerPlaceId: properties.mapbox_id || null,
    provider: 'mapbox-search-box',
    providerType: properties.feature_type || 'poi',
    providerCategories: properties.poi_category_ids || properties.poi_category || [],
    address: properties.full_address || properties.address || subtitle,
    iconType: properties.maki || 'marker',
    rating: null,
    image: properties.metadata?.primary_photo?.[0]?.url || null,
    etaMinutes: properties.eta || null,
  };
}

async function fetchRemotePlaceResults(query, options = {}) {
  const trimmedQuery = query.trim();
  if (trimmedQuery.length < 2 || !MAPBOX_PUBLIC_TOKEN) return [];

  const proximity = isValidCoordinate(options.proximity)
    ? `${options.proximity.longitude},${options.proximity.latitude}`
    : null;
  const sessionToken = options.sessionToken || createSearchSessionToken();

  try {
    const response = await fetch(
      buildMapboxUrl('/suggest', {
        q: trimmedQuery,
        language: 'en',
        limit: options.limit || 8,
        country: 'US',
        session_token: sessionToken,
        proximity,
        types: 'poi,address,place,locality,neighborhood,street,category',
      })
    );

    if (!response.ok) return [];
    const payload = await response.json();
    const suggestions = Array.isArray(payload?.suggestions) ? payload.suggestions : [];

    return suggestions.map(buildMapboxPlaceFromSuggestion);
  } catch (error) {
    return [];
  }
}

async function fetchRemotePlaceDetails(providerPlaceId, options = {}) {
  if (!providerPlaceId || !MAPBOX_PUBLIC_TOKEN) return null;

  try {
    const response = await fetch(
      buildMapboxUrl(`/retrieve/${providerPlaceId}`, {
        language: 'en',
        session_token: options.sessionToken || createSearchSessionToken(),
      })
    );

    if (!response.ok) return null;
    const payload = await response.json();
    const feature = Array.isArray(payload?.features) ? payload.features[0] : null;
    return feature ? buildMapboxPlaceFromFeature(feature) : null;
  } catch (error) {
    return null;
  }
}

async function fetchNearbyCategoryPlaces(category, options = {}) {
  if (!category || !MAPBOX_PUBLIC_TOKEN || !isValidCoordinate(options.coordinate)) return [];

  const proximity = `${options.coordinate.longitude},${options.coordinate.latitude}`;

  try {
    const response = await fetch(
      buildMapboxUrl('/forward', {
        q: category.query || category.label || category,
        language: 'en',
        limit: options.limit || 8,
        country: 'US',
        proximity,
        types: 'poi',
        poi_category: category.canonicalId || undefined,
      })
    );

    if (!response.ok) return [];
    const payload = await response.json();
    const features = Array.isArray(payload?.features) ? payload.features : [];
    return features.map(buildMapboxPlaceFromFeature);
  } catch (error) {
    return [];
  }
}

async function fetchDirectionsRoute({
  origin,
  destination,
  waypoints = [],
  profile = DIRECTIONS_PROFILE,
  language = 'en',
  annotations = 'distance,duration,speed',
} = {}) {
  if (!isValidCoordinate(origin) || !isValidCoordinate(destination) || !MAPBOX_PUBLIC_TOKEN) return null;

  const intermediateWaypoints = sanitizeCoordinates(waypoints);
  const allCoordinates = [origin, ...intermediateWaypoints, destination];
  const coordinateString = allCoordinates.map((coordinate) => `${coordinate.longitude},${coordinate.latitude}`).join(';');
  const waypointIndexes = allCoordinates.map((_, index) => index).join(';');

  try {
    const response = await fetch(
      `${MAPBOX_DIRECTIONS_BASE_URL}/${profile}/${coordinateString}?alternatives=true&continue_straight=true&geometries=geojson&overview=full&steps=true&banner_instructions=true&voice_instructions=true&voice_units=imperial&language=${language}&waypoints=${waypointIndexes}&waypoints_per_route=true&annotations=${annotations}&access_token=${MAPBOX_PUBLIC_TOKEN}`
    );

    if (!response.ok) return null;
    const payload = await response.json();
    const routes = Array.isArray(payload?.routes) ? payload.routes : [];
    const routeOptions = routes
      .map((route, index) =>
        buildDirectionsRouteOption(route, {
          routeUuid: payload?.uuid || route.uuid || null,
          routeId: `${payload?.uuid || 'directions'}-${index}`,
        })
      )
      .filter(Boolean);

    const primaryRoute = routeOptions[0] || null;
    if (!primaryRoute) return null;

    return {
      ...primaryRoute,
      routeOptions,
      alternatives: routeOptions.slice(1),
    };
  } catch (error) {
    return null;
  }
}

function buildNavigationRouteSnapshot({
  baseRoute = null,
  destination = null,
  mode = 'destination',
  directionsResult = null,
}) {
  if (baseRoute) {
    const nextPolylineCoordinates = directionsResult?.polylineCoordinates || getRouteCoordinates(baseRoute);
    return {
      ...baseRoute,
      miles: directionsResult?.distanceMiles ?? getRouteDistanceMiles(baseRoute),
      minutes: directionsResult?.estimatedDuration ?? getRouteEstimatedMinutes(baseRoute),
      distanceMiles: directionsResult?.distanceMiles ?? getRouteDistanceMiles(baseRoute),
      estimatedDuration: directionsResult?.estimatedDuration ?? getRouteEstimatedMinutes(baseRoute),
      polylineCoordinates: nextPolylineCoordinates,
      startCoordinate:
        directionsResult?.polylineCoordinates?.[0] || getRouteStartCoordinate(baseRoute),
      endCoordinate:
        directionsResult?.polylineCoordinates?.[
          Math.max((directionsResult?.polylineCoordinates?.length || 1) - 1, 0)
        ] || getRouteEndCoordinate(baseRoute),
      bounds: {
        region: coordinatesToRegion(nextPolylineCoordinates, 1.35),
      },
      isTemporary: Boolean(baseRoute.isTemporary),
    };
  }

  return {
    id: `destination-${destination?.providerPlaceId || destination?.id || Date.now()}`,
    name: destination?.name || 'Destination',
    region: destination?.subtitle || destination?.address || 'Destination route',
    tag: mode === 'scenic' ? 'Scenic' : 'Destination',
    color: destination?.accent || '#60a5fa',
    roadType: 'Mapbox directions',
    type: mode === 'scenic' ? 'scenic' : 'destination',
    routeType: mode === 'scenic' ? 'scenic' : 'destination',
    bestTime: 'Live',
    weather: 'Live route',
    highlights: [destination?.name || 'Destination'],
    featured: false,
    imageUri: destination?.image || CUSTOM_ROUTE_FALLBACK_IMAGE,
    previewImage: destination?.image || CUSTOM_ROUTE_FALLBACK_IMAGE,
    scenicTags: mode === 'scenic' ? ['Scenic', 'Directions'] : ['Destination', 'Live'],
    recommendation:
      mode === 'scenic'
        ? 'Live scenic route guidance generated from Mapbox directions.'
        : 'Live destination guidance generated from Mapbox directions.',
    miles: directionsResult?.distanceMiles || 0,
    minutes: directionsResult?.estimatedDuration || 0,
    distanceMiles: directionsResult?.distanceMiles || 0,
    estimatedDuration: directionsResult?.estimatedDuration || 0,
    polylineCoordinates: directionsResult?.polylineCoordinates || [],
    startCoordinate: directionsResult?.polylineCoordinates?.[0] || null,
    endCoordinate:
      directionsResult?.polylineCoordinates?.[
        Math.max((directionsResult?.polylineCoordinates?.length || 1) - 1, 0)
      ] ||
      destination?.coordinate ||
      null,
    waypointCoordinates: [],
    bounds: {
      region: coordinatesToRegion(directionsResult?.polylineCoordinates || [], 1.35),
    },
    isTemporary: true,
  };
}

function createNavigationSession({
  mode,
  routeId = null,
  routeSnapshot,
  destination = null,
  destinationCoordinate = null,
  routeTargets = [],
  directionsResult,
  startSessionMiles = 0,
  startSessionMinutes = 0,
  startWeeklyScore = 0,
  startStreak = 0,
  startTerritoryProgress = 0,
}) {
  const startedAt = Date.now();
  const destinationTarget =
    destinationCoordinate ||
    routeTargets[routeTargets.length - 1] ||
    getRouteEndCoordinate(routeSnapshot) ||
    null;

  return {
    id: `nav-${startedAt}`,
    routeId: routeId || routeSnapshot?.id || null,
    mode,
    startedAt,
    startSessionMiles,
    startSessionMinutes,
    startWeeklyScore,
    startStreak,
    startTerritoryProgress,
    routeSnapshot,
    renderRouteSnapshot: routeSnapshot,
    destination,
    destinationCoordinate: destinationTarget,
    routeTargets: sanitizeCoordinates(routeTargets),
    directions: directionsResult?.directions || null,
    renderDirections: directionsResult?.directions || null,
    routeAlternatives: directionsResult?.alternatives || [],
    selectedAlternativeIndex: 0,
    navigation: null,
    guidanceMuted: false,
    rerouting: false,
    lastRerouteAt: null,
    lastRefreshAt: startedAt,
  };
}

function getRemainingNavigationTargets(session) {
  if (!session?.routeTargets?.length) return [];

  const activeLegIndex = Math.max(0, session.navigation?.activeLegIndex || 0);
  const remainingTargets = session.routeTargets.slice(activeLegIndex);
  return sanitizeCoordinates(remainingTargets.length > 0 ? remainingTargets : session.routeTargets.slice(-1));
}

function mergeSearchResults(localResults, remoteResults) {
  const seen = new Set();
  const priorityByKind = {
    place: 0,
    preset: 1,
    recent: 2,
    route: 3,
    poi: 4,
  };

  return [...localResults, ...remoteResults]
    .map((item, index) => ({ ...item, _searchOrder: index }))
    .filter((item) => {
      const key = item.poiId || item.routeId || item.providerPlaceId || `${item.name}-${item.coordinate?.latitude}-${item.coordinate?.longitude}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((first, second) => {
      const firstPriority = priorityByKind[first.kind] ?? 99;
      const secondPriority = priorityByKind[second.kind] ?? 99;
      if (firstPriority !== secondPriority) return firstPriority - secondPriority;
      return (first._searchOrder ?? 0) - (second._searchOrder ?? 0);
    })
    .map(({ _searchOrder, ...item }) => item);
}

function getLocalDayKey(dateLike) {
  const date = new Date(dateLike);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getRelativeDateKey(daysAgo) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - daysAgo);
  return getLocalDayKey(date);
}

function upsertRecentId(list, id, limit = 6) {
  return [id, ...list.filter((item) => item !== id)].slice(0, limit);
}

function upsertRecentDestination(list, destination, limit = 4) {
  if (!isValidCoordinate(destination?.coordinate) || !destination?.name) return list;

  const entry = {
    id: destination.id || `${destination.name}-${destination.coordinate.latitude}-${destination.coordinate.longitude}`,
    name: destination.name,
    subtitle: destination.subtitle || '',
    category: destination.category || 'Destination',
    coordinate: destination.coordinate,
    accent: destination.accent || '#60a5fa',
    routeId: destination.routeId || null,
    selectedAt: new Date().toISOString(),
  };

  return [entry, ...list.filter((item) => item.id !== entry.id)].slice(0, limit);
}

function upsertRecentSearch(list, searchItem, limit = 8) {
  if (!searchItem?.name) return list;

  const entry = {
    id: searchItem.id || `${searchItem.name}-${searchItem.providerPlaceId || searchItem.routeId || Date.now()}`,
    name: searchItem.name,
    subtitle: searchItem.subtitle || searchItem.address || '',
    category: searchItem.category || 'Destination',
    accent: searchItem.accent || '#60a5fa',
    routeId: searchItem.routeId || null,
    providerPlaceId: searchItem.providerPlaceId || null,
    coordinate: searchItem.coordinate || null,
    source: searchItem.source || null,
    savedAt: new Date().toISOString(),
  };

  return [entry, ...list.filter((item) => item.id !== entry.id)].slice(0, limit);
}

function buildProgressTrend(progress) {
  const clamped = Math.max(0, Math.min(100, progress));
  const lead = clamped * 0.28;
  const mid = clamped * 0.56;
  return [
    Math.round(lead * 0.3),
    Math.round(lead * 0.55),
    Math.round(mid * 0.65),
    Math.round(mid * 0.82),
    Math.round(clamped * 0.9),
    Math.round(clamped * 0.96),
    Math.round(clamped),
  ];
}

const INTERACTION_DELAY_MS = 54;
const SHEET_ANIMATION_MS = 220;
const SHEET_RELEASE_VELOCITY_MULTIPLIER = 24;
const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

function PremiumTouchable({
  children,
  style,
  onPress,
  onPressIn,
  onPressOut,
  pressScale = 0.985,
  pressOpacity = 0.9,
  ...props
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const animateTo = (toScale, toOpacity) => {
    Animated.parallel([
      Animated.timing(scale, {
        toValue: toScale,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: toOpacity,
        duration: 130,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  };

  return (
    <AnimatedTouchableOpacity
      {...props}
      activeOpacity={1}
      style={[style, { transform: [{ scale }], opacity }]}
      onPress={onPress}
      onPressIn={(e) => {
        animateTo(pressScale, pressOpacity);
        if (onPressIn) onPressIn(e);
      }}
      onPressOut={(e) => {
        animateTo(1, 1);
        if (onPressOut) onPressOut(e);
      }}
    >
      {children}
    </AnimatedTouchableOpacity>
  );
}

function AnimatedProgressBar({ progress, color, trackStyle, fillStyle, gradientColors = null }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const widthAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (trackWidth <= 0) return;
    Animated.timing(widthAnim, {
      toValue: Math.max(0, Math.min(1, progress)) * trackWidth,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, trackWidth, widthAnim]);

  return (
    <View
      style={[styles.progressTrack, trackStyle]}
      onLayout={(event) => {
        const nextWidth = event.nativeEvent.layout.width;
        if (!trackWidth && nextWidth > 0) {
          setTrackWidth(nextWidth);
          widthAnim.setValue(Math.max(0, Math.min(1, progress)) * nextWidth);
          return;
        }
        if (nextWidth !== trackWidth) setTrackWidth(nextWidth);
      }}
    >
      <Animated.View
        style={[
          styles.progressAnimatedFill,
          fillStyle,
          {
            width: widthAnim,
            backgroundColor: gradientColors ? 'transparent' : color || '#a855f7',
          },
        ]}
      >
        {gradientColors ? (
          <View style={styles.progressGradientRow}>
            {gradientColors.map((gradientColor) => (
              <View key={gradientColor} style={[styles.progressGradientStop, { backgroundColor: gradientColor }]} />
            ))}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function PremiumSwitch({ value, onToggle, accent = '#38bdf8' }) {
  const position = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(position, {
      toValue: value ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [position, value]);

  const knobTranslateX = position.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 22],
  });

  return (
    <TouchableOpacity activeOpacity={0.88} onPress={onToggle}>
      <Animated.View
        style={[
          styles.premiumSwitchTrack,
          value && {
            borderColor: accent,
            backgroundColor: accent + '18',
            shadowColor: accent,
            shadowOpacity: 0.2,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.premiumSwitchKnob,
            {
              backgroundColor: value ? accent : '#9ca3af',
              transform: [{ translateX: knobTranslateX }],
            },
          ]}
        />
      </Animated.View>
    </TouchableOpacity>
  );
}

function SettingsToggleRow({ label, helper, value, onToggle, accent = '#38bdf8' }) {
  return (
    <View style={[styles.settingsToggleRow, value && { borderColor: accent + '55' }]}>
      <View style={styles.settingsToggleTextWrap}>
        <Text style={styles.settingsToggleLabel}>{label}</Text>
        <Text style={styles.settingsToggleHelper}>{helper}</Text>
      </View>
      <PremiumSwitch value={value} onToggle={onToggle} accent={accent} />
    </View>
  );
}

function SettingsCycleRow({ label, helper, value, onPress, accent = '#38bdf8' }) {
  return (
    <PremiumTouchable style={[styles.settingsToggleRow, { borderColor: accent + '35' }]} onPress={onPress}>
      <View style={styles.settingsToggleTextWrap}>
        <Text style={styles.settingsToggleLabel}>{label}</Text>
        <Text style={styles.settingsToggleHelper}>{helper}</Text>
      </View>
      <View style={[styles.settingsValuePill, { borderColor: accent + '55' }]}>
        <Text style={[styles.settingsValuePillText, { color: accent }]}>{value}</Text>
      </View>
    </PremiumTouchable>
  );
}

function SettingsSegmentRow({ label, helper, value, options, onChange, accent = '#38bdf8' }) {
  return (
    <View style={[styles.settingsControlCard, { borderColor: accent + '28' }]}>
      <Text style={styles.settingsToggleLabel}>{label}</Text>
      <Text style={styles.settingsToggleHelper}>{helper}</Text>
      <View style={styles.settingsSegmentRow}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <PremiumTouchable
              key={option.value}
              style={[
                styles.settingsSegmentChip,
                active && {
                  borderColor: accent + '66',
                  backgroundColor: accent + '16',
                  shadowColor: accent,
                  shadowOpacity: 0.12,
                },
              ]}
              onPress={() => onChange(option.value)}
            >
              <Text style={[styles.settingsSegmentChipText, active && { color: accent }]}>{option.label}</Text>
            </PremiumTouchable>
          );
        })}
      </View>
    </View>
  );
}

function SettingsStepperRow({
  label,
  helper,
  value,
  onPress,
  accent = '#38bdf8',
}) {
  return (
    <PremiumTouchable
      style={[styles.settingsControlCard, styles.settingsEditableControlCard, { borderColor: accent + '28' }]}
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <View style={styles.settingsStepperTopRow}>
        <View style={styles.settingsStepperMainPress}>
          <View style={styles.settingsToggleTextWrap}>
            <Text style={styles.settingsToggleLabel}>{label}</Text>
            <Text style={styles.settingsToggleHelper}>{helper}</Text>
          </View>
          <View style={styles.settingsChevronWrap}>
            <PremiumTouchable
              style={[styles.settingsValuePill, styles.settingsValuePillInteractive, { borderColor: accent + '55' }]}
              onPress={onPress}
              pressScale={0.996}
              accessibilityRole="button"
            >
              <Text style={[styles.settingsValuePillText, { color: accent }]} numberOfLines={1}>{value}</Text>
              <Text style={[styles.settingsValuePillHint, { color: accent + 'CC' }]}>Type</Text>
            </PremiumTouchable>
            <Text style={styles.settingsChevron}>›</Text>
          </View>
        </View>
      </View>
    </PremiumTouchable>
  );
}

function SettingsSliderRow({
  label,
  helper,
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  accent = '#38bdf8',
  displayValue,
  formatDisplayValue,
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [liveValue, setLiveValue] = useState(() => clampNumber(value, min, max));
  const liveValueRef = useRef(clampNumber(value, min, max));
  const trackRef = useRef(null);
  const trackPageXRef = useRef(0);
  const hasMeasuredTrackPageXRef = useRef(false);
  const thumbScale = useRef(new Animated.Value(1)).current;

  const clampedLiveValue = clampNumber(liveValue, min, max);
  const ratio = max === min ? 0 : (clampedLiveValue - min) / (max - min);

  useEffect(() => {
    if (isDragging) return;
    const nextExternalValue = clampNumber(value, min, max);
    liveValueRef.current = nextExternalValue;
    setLiveValue((previous) => (previous === nextExternalValue ? previous : nextExternalValue));
  }, [isDragging, max, min, value]);

  useEffect(() => {
    Animated.spring(thumbScale, {
      toValue: isDragging ? 1.08 : 1,
      speed: 22,
      bounciness: 7,
      useNativeDriver: true,
    }).start();
  }, [isDragging, thumbScale]);

  const measureTrackOrigin = useCallback(() => {
    const trackNode = trackRef.current;
    if (!trackNode || typeof trackNode.measureInWindow !== 'function') return;
    trackNode.measureInWindow((x) => {
      trackPageXRef.current = Number.isFinite(x) ? x : 0;
      hasMeasuredTrackPageXRef.current = true;
    });
  }, []);

  const resolveLocationX = useCallback((nativeEvent, gestureState) => {
    const eventLocationX = nativeEvent?.locationX;
    if (
      hasMeasuredTrackPageXRef.current &&
      Number.isFinite(trackPageXRef.current) &&
      (Number.isFinite(nativeEvent?.pageX) || Number.isFinite(gestureState?.moveX))
    ) {
      const pageX = Number.isFinite(nativeEvent?.pageX) ? nativeEvent.pageX : gestureState.moveX;
      return pageX - trackPageXRef.current;
    }
    return Number.isFinite(eventLocationX) ? eventLocationX : 0;
  }, []);

  const updateFromLocation = useCallback(
    (locationX) => {
      if (!trackWidth) return;
      const normalizedX = clampNumber(locationX, 0, trackWidth);
      const nextRaw = min + (normalizedX / trackWidth) * (max - min);
      const nextValue = clampNumber(roundToStep(nextRaw, step), min, max);
      liveValueRef.current = nextValue;
      setLiveValue((previous) => (previous === nextValue ? previous : nextValue));
      return nextValue;
    },
    [max, min, step, trackWidth]
  );

  const commitLiveValue = useCallback(
    (nextValue = liveValueRef.current) => {
      const committedValue = clampNumber(roundToStep(nextValue, step), min, max);
      liveValueRef.current = committedValue;
      setLiveValue((previous) => (previous === committedValue ? previous : committedValue));
      onChange(committedValue);
    },
    [max, min, onChange, step]
  );

  const handleGestureStart = useCallback(
    (event, gestureState) => {
      setIsDragging(true);
      hasMeasuredTrackPageXRef.current = false;
      measureTrackOrigin();
      const locationX = resolveLocationX(event.nativeEvent, gestureState);
      updateFromLocation(locationX);
    },
    [measureTrackOrigin, resolveLocationX, updateFromLocation]
  );

  const handleGestureMove = useCallback(
    (event, gestureState) => {
      const locationX = resolveLocationX(event.nativeEvent, gestureState);
      updateFromLocation(locationX);
    },
    [resolveLocationX, updateFromLocation]
  );

  const handleGestureEnd = useCallback(
    (event, gestureState) => {
      const locationX = resolveLocationX(event.nativeEvent, gestureState);
      const finalValue = updateFromLocation(locationX);
      commitLiveValue(finalValue);
      setIsDragging(false);
    },
    [commitLiveValue, resolveLocationX, updateFromLocation]
  );

  const sliderPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) => shouldCaptureHorizontalControlGesture(gestureState),
        onMoveShouldSetPanResponderCapture: (_, gestureState) => shouldCaptureHorizontalControlGesture(gestureState),
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: handleGestureStart,
        onPanResponderMove: handleGestureMove,
        onPanResponderRelease: handleGestureEnd,
        onPanResponderTerminate: () => {
          commitLiveValue();
          setIsDragging(false);
        },
      }),
    [commitLiveValue, handleGestureEnd, handleGestureMove, handleGestureStart]
  );

  const liveDisplayValue = formatDisplayValue ? formatDisplayValue(clampedLiveValue) : displayValue;
  const resolvedDisplayValue =
    isDragging
      ? liveDisplayValue ?? `${Math.round(clampedLiveValue)}`
      : displayValue ?? liveDisplayValue ?? `${Math.round(clampedLiveValue)}`;

  return (
    <View style={[styles.settingsControlCard, { borderColor: accent + '28' }]}>
      <View style={styles.settingsSliderHeaderRow}>
        <View style={styles.settingsToggleTextWrap}>
          <Text style={styles.settingsToggleLabel}>{label}</Text>
          <Text style={styles.settingsToggleHelper}>{helper}</Text>
        </View>
        <View style={[styles.settingsValuePill, { borderColor: accent + '55' }]}>
          <Text style={[styles.settingsValuePillText, { color: accent }]}>{resolvedDisplayValue}</Text>
        </View>
      </View>
      <View
        ref={trackRef}
        style={[styles.settingsSliderTrackWrap, isDragging && styles.settingsSliderTrackWrapActive]}
        onLayout={(event) => {
          setTrackWidth(event.nativeEvent.layout.width);
          hasMeasuredTrackPageXRef.current = false;
        }}
        {...sliderPanResponder.panHandlers}
      >
        <View style={[styles.settingsSliderTrack, isDragging && styles.settingsSliderTrackActive]} />
        <Animated.View
          style={[
            styles.settingsSliderFill,
            {
              width: `${ratio * 100}%`,
              backgroundColor: accent,
              opacity: isDragging ? 1 : 0.92,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.settingsSliderThumb,
            {
              left: `${ratio * 100}%`,
              borderColor: accent,
              shadowColor: accent,
              transform: [{ scale: thumbScale }],
            },
            isDragging && styles.settingsSliderThumbActive,
          ]}
        />
      </View>
      <View style={styles.settingsSliderLegendRow}>
        <Text style={styles.settingsSliderLegendText}>Low</Text>
        <Text style={styles.settingsSliderLegendText}>Balanced</Text>
        <Text style={styles.settingsSliderLegendText}>High</Text>
      </View>
    </View>
  );
}

function SettingsSwatchRow({ label, helper, value, options, onChange }) {
  return (
    <View style={styles.settingsControlCard}>
      <Text style={styles.settingsToggleLabel}>{label}</Text>
      <Text style={styles.settingsToggleHelper}>{helper}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.settingsSwatchRow}>
        {options.map((option) => {
          const active = option.id === value;
          return (
            <PremiumTouchable
              key={option.id}
              style={[
                styles.settingsSwatchChip,
                active && {
                  borderColor: option.color + '88',
                  backgroundColor: option.color + '18',
                  shadowColor: option.color,
                  shadowOpacity: 0.18,
                },
              ]}
              onPress={() => onChange(option.id)}
            >
              <View style={[styles.settingsSwatchDot, { backgroundColor: option.color }]} />
              <Text style={[styles.settingsSwatchLabel, active && { color: '#f8fbff' }]}>{option.label}</Text>
            </PremiumTouchable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function buildSparklinePoints(values, width, height, padding = 6) {
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);

  return values.map((value, index) => ({
    x: padding + (index * (width - padding * 2)) / Math.max(values.length - 1, 1),
    y: height - padding - ((value - min) / range) * (height - padding * 2),
  }));
}

function buildSparklinePath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const controlX = previous.x + (current.x - previous.x) / 2;
    path += ` Q ${controlX} ${previous.y} ${current.x} ${current.y}`;
  }
  return path;
}

function buildSparklineArea(points, height, padding = 6) {
  if (points.length === 0) return '';
  const linePath = buildSparklinePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath} L ${last.x} ${height - padding} L ${first.x} ${height - padding} Z`;
}

function estimateSparklineLength(points) {
  if (!points || points.length < 2) return 1;
  return points.slice(1).reduce((total, point, index) => {
    const previous = points[index];
    return total + Math.hypot(point.x - previous.x, point.y - previous.y);
  }, 0);
}

function AnimatedCountText({
  value,
  formatter = (nextValue) => `${Math.round(nextValue)}`,
  style,
  duration = 520,
  numberOfLines = 1,
  pulse = true,
}) {
  const numericValue = Number.isFinite(value) ? value : 0;
  const animatedValue = useRef(new Animated.Value(numericValue)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;
  const previousValueRef = useRef(numericValue);
  const [displayValue, setDisplayValue] = useState(numericValue);

  useEffect(() => {
    const listenerId = animatedValue.addListener(({ value: nextValue }) => setDisplayValue(nextValue));
    return () => {
      animatedValue.removeListener(listenerId);
    };
  }, [animatedValue]);

  useEffect(() => {
    const previousValue = previousValueRef.current;
    if (previousValue === numericValue) return;

    previousValueRef.current = numericValue;
    const animations = [
      Animated.timing(animatedValue, {
        toValue: numericValue,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ];

    if (pulse) {
      pulseScale.setValue(1);
      animations.push(
        Animated.sequence([
          Animated.spring(pulseScale, {
            toValue: 1.03,
            speed: 24,
            bounciness: 8,
            useNativeDriver: true,
          }),
          Animated.spring(pulseScale, {
            toValue: 1,
            speed: 20,
            bounciness: 6,
            useNativeDriver: true,
          }),
        ])
      );
    }

    Animated.parallel(animations).start();
  }, [animatedValue, duration, numericValue, pulse, pulseScale]);

  return (
    <Animated.Text
      numberOfLines={numberOfLines}
      style={[
        style,
        pulse
          ? {
              transform: [{ scale: pulseScale }],
            }
          : null,
      ]}
    >
      {formatter(displayValue)}
    </Animated.Text>
  );
}

function AnimatedSwapText({
  value,
  style,
  numberOfLines = 1,
  duration = 280,
  translateDistance = 6,
}) {
  const [displayValue, setDisplayValue] = useState(value);
  const opacity = useRef(new Animated.Value(1)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const previousValueRef = useRef(value);

  useEffect(() => {
    if (previousValueRef.current === value) return;
    previousValueRef.current = value;

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: duration / 2,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: -translateDistance,
        duration: duration / 2,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setDisplayValue(value);
      translateY.setValue(translateDistance);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [duration, opacity, translateDistance, translateY, value]);

  return (
    <Animated.Text
      numberOfLines={numberOfLines}
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {displayValue}
    </Animated.Text>
  );
}

function GlideInView({
  children,
  style,
  delay = 0,
  motionKey = 'default',
  pulseToken = null,
  translateFrom = 12,
  scaleFrom = 0.992,
  duration = 420,
}) {
  const entrance = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const previousPulseRef = useRef(pulseToken);

  useEffect(() => {
    entrance.setValue(0);
    Animated.timing(entrance, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delay, duration, entrance, motionKey]);

  useEffect(() => {
    if (pulseToken == null || previousPulseRef.current === pulseToken) return;
    previousPulseRef.current = pulseToken;
    pulse.setValue(0);
    Animated.sequence([
      Animated.timing(pulse, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(pulse, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [pulse, pulseToken]);

  const baseScale = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [scaleFrom, 1],
  });
  const pulseScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.018],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: entrance,
          transform: [
            {
              translateY: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [translateFrom, 0],
              }),
            },
            { scale: Animated.multiply(baseScale, pulseScale) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function AchievementMilestoneBar({
  progress,
  accent,
  compact = false,
  labels = ['0', '25', '50', '75', '100'],
  gradientColors = null,
  showLabels = true,
}) {
  const normalizedProgress = Math.max(0, Math.min(1, progress));
  const [startColor, midColor] = getRewardGradientColors(accent);

  return (
    <View style={styles.achievementMilestoneWrap}>
      <View style={[styles.achievementMilestoneTrackShell, compact && styles.achievementMilestoneTrackShellCompact]}>
        <AnimatedProgressBar
          progress={normalizedProgress}
          trackStyle={[styles.achievementMilestoneTrack, compact && styles.achievementMilestoneTrackCompact]}
          fillStyle={[
            styles.achievementMilestoneFill,
            compact && styles.achievementMilestoneFillCompact,
            { shadowColor: accent },
          ]}
          gradientColors={gradientColors || [startColor, midColor]}
        />
        <View pointerEvents="none" style={styles.achievementMilestoneMarkerRow}>
          {labels.map((label, index) => {
            const threshold = labels.length > 1 ? index / (labels.length - 1) : 1;
            const active = normalizedProgress >= threshold;
            return (
              <View key={`${label}-${index}`} style={styles.achievementMilestoneMarkerWrap}>
                <View
                  style={[
                    styles.achievementMilestoneMarker,
                    compact && styles.achievementMilestoneMarkerCompact,
                    active && {
                      borderColor: accent,
                      backgroundColor: accent,
                      shadowColor: accent,
                      shadowOpacity: 0.22,
                    },
                  ]}
                />
              </View>
            );
          })}
        </View>
      </View>
      {showLabels ? (
        <View style={styles.achievementMilestoneLabelRow}>
          {labels.map((label, index) => {
            const threshold = labels.length > 1 ? index / (labels.length - 1) : 1;
            return (
              <Text
                key={`${label}-text-${index}`}
                style={[
                  styles.achievementMilestoneLabel,
                  compact && styles.achievementMilestoneLabelCompact,
                  normalizedProgress >= threshold && { color: '#edf4ff' },
                ]}
              >
                {label}
              </Text>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function AchievementTrendChart({ values, accent, id, compact = false, height = null }) {
  const fallbackWidth = compact ? 128 : 320;
  const chartHeight = height || (compact ? 62 : 98);
  const padding = compact ? 8 : 10;
  const [chartWidth, setChartWidth] = useState(fallbackWidth);
  const chartOpacity = useRef(new Animated.Value(0)).current;
  const chartLift = useRef(new Animated.Value(8)).current;
  const drawProgress = useRef(new Animated.Value(0)).current;
  const normalizedValues = useMemo(() => {
    if (!Array.isArray(values) || values.length === 0) return [0, 8, 12, 18];
    if (values.length === 1) return [values[0], values[0], values[0], values[0]];
    return values;
  }, [values]);
  const effectiveWidth = Math.max(chartWidth, fallbackWidth);
  const points = useMemo(
    () => buildSparklinePoints(normalizedValues, effectiveWidth, chartHeight, padding),
    [chartHeight, effectiveWidth, normalizedValues, padding]
  );
  const linePath = useMemo(() => buildSparklinePath(points), [points]);
  const areaPath = useMemo(() => buildSparklineArea(points, chartHeight, padding), [chartHeight, padding, points]);
  const pathLength = useMemo(() => Math.max(estimateSparklineLength(points), 1), [points]);
  const dashOffset = useMemo(
    () =>
      drawProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [pathLength, 0],
      }),
    [drawProgress, pathLength]
  );
  const [startColor, midColor] = getRewardGradientColors(accent);
  const gradientId = `spark-${id}`;
  const fillId = `spark-fill-${id}`;
  const animationToken = useMemo(
    () => `${id}-${compact ? 'compact' : 'full'}-${normalizedValues.join('-')}-${effectiveWidth}`,
    [compact, effectiveWidth, id, normalizedValues]
  );

  useEffect(() => {
    chartOpacity.setValue(0);
    chartLift.setValue(8);
    drawProgress.setValue(0);
    Animated.parallel([
      Animated.timing(chartOpacity, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(chartLift, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(drawProgress, {
        toValue: 1,
        duration: 760,
        delay: 70,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();
  }, [animationToken, chartLift, chartOpacity, drawProgress]);

  return (
    <Animated.View
      style={[
        styles.achievementTrendChartShell,
        compact && styles.achievementTrendChartShellCompact,
        {
          opacity: chartOpacity,
          transform: [{ translateY: chartLift }],
        },
      ]}
      onLayout={(event) => {
        const nextWidth = Math.max(Math.round(event.nativeEvent.layout.width), fallbackWidth);
        if (Math.abs(nextWidth - chartWidth) > 2) setChartWidth(nextWidth);
      }}
    >
      <Svg width="100%" height={chartHeight} viewBox={`0 0 ${effectiveWidth} ${chartHeight}`}>
        <Defs>
          <SvgLinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={startColor} stopOpacity="0.72" />
            <Stop offset="100%" stopColor={midColor} stopOpacity="1" />
          </SvgLinearGradient>
          <SvgLinearGradient id={fillId} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={accent} stopOpacity={compact ? '0.18' : '0.22'} />
            <Stop offset="100%" stopColor={accent} stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        {[0.18, 0.5, 0.82].map((stop) => (
          <Path
            key={`${id}-grid-${stop}`}
            d={`M ${padding} ${chartHeight * stop} L ${effectiveWidth - padding} ${chartHeight * stop}`}
            stroke="rgba(148, 163, 184, 0.08)"
            strokeWidth="1"
          />
        ))}
        <Path d={areaPath} fill={`url(#${fillId})`} />
        <AnimatedSvgPath
          d={linePath}
          stroke={`url(#${gradientId})`}
          strokeWidth={compact ? '2.5' : '3'}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${pathLength} ${pathLength}`}
          strokeDashoffset={dashOffset}
        />
        {points.length > 0 ? (
          <>
            <Circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r={compact ? '5.5' : '6.5'} fill={accent} opacity="0.18" />
            <Circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r={compact ? '2.6' : '3.2'} fill={accent} />
          </>
        ) : null}
      </Svg>
    </Animated.View>
  );
}

function AchievementCategoryBarChart({ groups, id = 'achievement-bars' }) {
  const chartProgress = useRef(new Animated.Value(0)).current;
  const animationToken = useMemo(
    () => `${id}-${groups.map((group) => `${group.category}-${group.avgProgress}`).join('|')}`,
    [groups, id]
  );

  useEffect(() => {
    chartProgress.setValue(0);
    Animated.timing(chartProgress, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [animationToken, chartProgress]);

  return (
    <View style={styles.achievementBarChartRow}>
      {groups.map((group) => {
        const normalized = Math.max(0.08, group.avgProgress / 100);
        const barHeight = chartProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [10, 10 + normalized * 52],
        });
        const compactLabel = group.category
          .split(' ')
          .map((segment) => segment[0])
          .join('')
          .slice(0, 3)
          .toUpperCase();
        const barGradient = getRewardGradientColors(group.accent);

        return (
          <View key={group.category} style={styles.achievementBarColumn}>
            <Text style={styles.achievementBarValue}>{Math.round(group.avgProgress)}%</Text>
            <View style={styles.achievementBarTrack}>
              <Animated.View
                style={[
                  styles.achievementBarFill,
                  {
                    height: barHeight,
                    shadowColor: group.accent,
                  },
                ]}
              >
                <View style={styles.achievementBarFillGradientColumn}>
                  {barGradient.map((color) => (
                    <View key={`${group.category}-${color}`} style={[styles.achievementBarFillGradientStop, { backgroundColor: color }]} />
                  ))}
                </View>
              </Animated.View>
            </View>
            <Text style={styles.achievementBarLabel}>{compactLabel}</Text>
          </View>
        );
      })}
    </View>
  );
}

function AchievementUnlockTimeline({ items }) {
  return (
    <View style={styles.achievementTimelineList}>
      {items.map((item, index) => {
        const unlocked = Boolean(item.unlockedAt);
        const statusLabel = unlocked ? 'Unlocked' : `${Math.round(item.progress || 0)}%`;
        const metaLabel = unlocked
          ? `Unlocked ${formatDate(new Date(item.unlockedAt))}`
          : item.goal;

        return (
          <View key={item.id} style={styles.achievementTimelineItem}>
            <View style={styles.achievementTimelineTrackWrap}>
              <View
                style={[
                  styles.achievementTimelineNode,
                  {
                    borderColor: item.accent,
                    backgroundColor: unlocked ? item.accent : 'rgba(4, 8, 14, 0.94)',
                    shadowColor: item.accent,
                    shadowOpacity: unlocked ? 0.2 : 0.06,
                  },
                ]}
              />
              {index < items.length - 1 ? (
                <RewardGradientBand colors={item.accent} style={styles.achievementTimelineStem} vertical opacity={0.75} />
              ) : null}
            </View>
            <View style={styles.achievementTimelineContentCard}>
              <RewardGradientFrame colors={item.accent} radius={18} strokeOpacity={0.28} fillOpacity={0.03} />
              <View style={styles.achievementTimelineContent}>
              <View style={styles.achievementTimelineTopRow}>
                <Text style={styles.achievementTimelineTitle}>{item.name}</Text>
                <Text style={[styles.achievementTimelineStatus, { color: item.accent }]}>{statusLabel}</Text>
              </View>
              <Text style={styles.achievementTimelineMeta}>{metaLabel}</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function AchievementAnalyticsCard({ achievement, index = 0 }) {
  return (
    <GlideInView
      delay={80 + index * 38}
      motionKey={`${achievement.id}-${achievement.progress}`}
      pulseToken={`${achievement.progress}-${achievement.unlockedAt || 'locked'}`}
      style={[styles.achievementAnalyticsCard, { borderColor: achievement.accent + '88', shadowColor: achievement.accent }]}
    >
      <RewardGradientFrame colors={achievement.accent} radius={30} strokeOpacity={0.34} fillOpacity={0.035} />
      <RewardGradientBand colors={achievement.accent} style={styles.rewardCardAccentBand} />
      <View style={styles.achievementAnalyticsTopRow}>
        <View style={styles.achievementHeader}>
          <View style={[styles.achievementIcon, { backgroundColor: achievement.accent + '22', borderColor: achievement.accent }]} />
          <View style={styles.achievementTextWrap}>
            <Text style={styles.achievementTitle}>{achievement.name}</Text>
            <Text style={styles.achievementGoal}>{achievement.goal}</Text>
          </View>
        </View>
        <AnimatedSwapText value={achievement.delta} style={[styles.achievementTrendDelta, { color: achievement.accent }]} />
      </View>

      <View style={styles.achievementAnalyticsBody}>
        <View style={styles.achievementTelemetryMetricColumn}>
          <Text style={styles.cardLabel}>Progress</Text>
          <AnimatedCountText
            value={achievement.progress}
            formatter={(nextValue) => `${Math.round(nextValue)}%`}
            style={styles.achievementTelemetryValue}
          />
          <Text style={styles.achievementTelemetryCaption}>{achievement.metric}</Text>
        </View>
        <View style={styles.achievementTelemetryChartShell}>
          <View style={styles.achievementTrendHeader}>
            <Text style={styles.achievementTrendTitle}>Progress toward target</Text>
            <AnimatedCountText
              value={achievement.progress}
              formatter={(nextValue) => `${Math.round(nextValue)}%`}
              style={[styles.achievementPercent, { color: achievement.accent }]}
            />
          </View>
          <Text style={styles.achievementTelemetryGoal}>{achievement.goal}</Text>
          <Text style={styles.achievementTelemetryDetail}>
            {achievement.unlockedAt ? 'Unlocked and now counting toward the next milestone.' : 'Complete more drives to keep this milestone moving.'}
          </Text>
        </View>
      </View>

      <AchievementMilestoneBar progress={achievement.progress / 100} accent={achievement.accent} compact />

      <View style={styles.achievementMetricRow}>
        <View style={[styles.achievementMetricPill, { borderColor: achievement.accent + '44' }]}>
          <Text style={styles.achievementMetricLabel}>Category</Text>
          <Text style={styles.achievementMetricValue}>{achievement.lane}</Text>
        </View>
        <View style={[styles.achievementMetricPill, { borderColor: achievement.accent + '44' }]}>
          <Text style={styles.achievementMetricLabel}>Target</Text>
          <Text style={styles.achievementMetricValue}>{achievement.metric}</Text>
        </View>
      </View>
    </GlideInView>
  );
}

function AchievementInsightCard({ achievement, index = 0 }) {
  return (
    <GlideInView
      delay={60 + index * 60}
      motionKey={`${achievement.id}-${achievement.progress}`}
      pulseToken={`${achievement.progress}-${achievement.unlockedAt || 'locked'}`}
      style={[styles.closeUnlockCard, { borderColor: achievement.accent + '88', shadowColor: achievement.accent }]}
    >
      <RewardGradientFrame colors={achievement.accent} radius={26} strokeOpacity={0.32} fillOpacity={0.035} />
      <RewardGradientBand colors={achievement.accent} style={styles.rewardCardAccentBand} />
      <View style={styles.achievementInsightTopRow}>
        <View style={styles.achievementTextWrap}>
          <Text style={styles.cardLabel}>{achievement.name}</Text>
          <Text style={styles.achievementGoal}>{achievement.goal}</Text>
        </View>
        <AnimatedSwapText value={achievement.delta} style={[styles.achievementTrendDelta, { color: achievement.accent }]} />
      </View>

      <View style={styles.achievementInsightBody}>
        <View style={styles.achievementInsightValueGroup}>
          <AnimatedCountText
            value={achievement.progress}
            formatter={(nextValue) => `${Math.round(nextValue)}%`}
            style={styles.closeUnlockValue}
          />
          <Text style={styles.achievementInsightMeta}>{achievement.metric}</Text>
        </View>
        <View style={[styles.achievementMetricPill, styles.achievementInsightTargetCard, { borderColor: achievement.accent + '44' }]}>
          <Text style={styles.achievementMetricLabel}>Next target</Text>
          <Text style={styles.achievementMetricValue}>{achievement.goal}</Text>
        </View>
      </View>

      <AchievementMilestoneBar progress={achievement.progress / 100} accent={achievement.accent} compact />
    </GlideInView>
  );
}

function DrivingTrendChart({ values, accent = '#22c55e', id = 'history-trend', height = 132 }) {
  const chartWidth = 320;
  const points = useMemo(() => buildSparklinePoints(values, chartWidth, height, 10), [height, values]);
  const linePath = useMemo(() => buildSparklinePath(points), [points]);
  const areaPath = useMemo(() => buildSparklineArea(points, height, 10), [height, points]);
  const [startColor, midColor, endColor] = getRewardGradientColors(accent);
  const lineGradientId = `trend-line-${id}`;
  const fillGradientId = `trend-fill-${id}`;
  const haloGradientId = `trend-halo-${id}`;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${chartWidth} ${height}`}>
      <Defs>
        <SvgLinearGradient id={lineGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={startColor} />
          <Stop offset="60%" stopColor={midColor} />
          <Stop offset="100%" stopColor={endColor} />
        </SvgLinearGradient>
        <SvgLinearGradient id={fillGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={midColor} stopOpacity="0.28" />
          <Stop offset="100%" stopColor={endColor} stopOpacity="0" />
        </SvgLinearGradient>
        <SvgLinearGradient id={haloGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={startColor} stopOpacity="0.22" />
          <Stop offset="100%" stopColor={endColor} stopOpacity="0.08" />
        </SvgLinearGradient>
      </Defs>
      {[0.2, 0.5, 0.8].map((stop) => (
        <Path
          key={`${id}-grid-${stop}`}
          d={`M 10 ${height * stop} L ${chartWidth - 10} ${height * stop}`}
          stroke="rgba(148, 163, 184, 0.08)"
          strokeWidth="1"
        />
      ))}
      <Path d={areaPath} fill={`url(#${fillGradientId})`} />
      <Path d={linePath} stroke={`url(#${haloGradientId})`} strokeWidth="8" fill="none" strokeLinecap="round" opacity="0.22" />
      <Path d={linePath} stroke={`url(#${lineGradientId})`} strokeWidth="4" fill="none" strokeLinecap="round" />
      {points.length > 0 ? (
        <>
          <Circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="8" fill={endColor} opacity="0.18" />
          <Circle cx={points[points.length - 1].x} cy={points[points.length - 1].y} r="4.5" fill={endColor} />
        </>
      ) : null}
    </Svg>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const safeAreaInsets = useSafeAreaInsets();
  const [hydrated, setHydrated] = useState(false);
  const [screen, setScreen] = useState(normalizeScreenKey(DEFAULT_APP_PREFERENCES.defaultLandingTab));
  const [showSplash, setShowSplash] = useState(true);
  const [showProfile, setShowProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showResetProgressConfirm, setShowResetProgressConfirm] = useState(false);
  const [resetProgressConfirmationText, setResetProgressConfirmationText] = useState('');
  const [settingsPage, setSettingsPage] = useState(DEFAULT_SETTINGS_PAGE);
  const [settingsReturnContext, setSettingsReturnContext] = useState('screen');
  const [showCustomRouteSave, setShowCustomRouteSave] = useState(false);
  const [settingsEditor, setSettingsEditor] = useState(null);
  const [settingsEditorDraft, setSettingsEditorDraft] = useState('');
  const [toastState, setToastState] = useState(null);
  const [achievementView, setAchievementView] = useState('overview');
  const [achievementArchiveCategory, setAchievementArchiveCategory] = useState('all');
  const [achievementArchiveProgressFilter, setAchievementArchiveProgressFilter] = useState('all');
  const [achievementArchiveSort, setAchievementArchiveSort] = useState('closest');
  const [activeSecretAchievementReveal, setActiveSecretAchievementReveal] = useState(null);
  const [secretAchievementRevealQueue, setSecretAchievementRevealQueue] = useState([]);
  const [pendingDriveCompletion, setPendingDriveCompletion] = useState(null);
  const [driveCompletionSummary, setDriveCompletionSummary] = useState(null);
  const [splashSceneIndex, setSplashSceneIndex] = useState(0);
  const [splashIncomingSceneIndex, setSplashIncomingSceneIndex] = useState(null);
  const [splashAssetsReady, setSplashAssetsReady] = useState(SPLASH_SCENES.length === 0);
  const [splashMinimumElapsed, setSplashMinimumElapsed] = useState(false);
  const [authReady, setAuthReady] = useState(!hasSupabaseBackendConfig);
  const [authSession, setAuthSession] = useState(null);
  const [authMode, setAuthMode] = useState('signIn');
  const [authEmail, setAuthEmail] = useState('');
  const [authPendingConfirmationEmail, setAuthPendingConfirmationEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSyncState, setCloudSyncState] = useState('idle');
  const [syncMetadata, setSyncMetadata] = useState(DEFAULT_SYNC_METADATA);
  const [cloudSyncNonce, setCloudSyncNonce] = useState(0);
  const [cloudStatusDisplay, setCloudStatusDisplay] = useState(() =>
    buildCloudStatusPresentation({
      cloudSyncState: 'idle',
      syncMetadata: DEFAULT_SYNC_METADATA,
      hasReliableCloudBackup: false,
    })
  );
  const [accountProfile, setAccountProfile] = useState(DEFAULT_ACCOUNT_PROFILE);
  const [appPreferences, setAppPreferences] = useState(DEFAULT_APP_PREFERENCES);
  const [userProgress, setUserProgress] = useState(DEFAULT_USER_PROGRESS);
  const [achievementStore, setAchievementStore] = useState(DEFAULT_ACHIEVEMENT_STORE);
  const [placeSearchStore, setPlaceSearchStore] = useState(DEFAULT_PLACE_SEARCH_STORE);
  const [poiStore, setPoiStore] = useState(DEFAULT_POI_STORE);
  const [savedDestinationsStore, setSavedDestinationsStore] = useState(DEFAULT_SAVED_DESTINATIONS_STORE);
  const [customRoutesStore, setCustomRoutesStore] = useState(DEFAULT_CUSTOM_ROUTES_STORE);
  const [weeklyDriverScoreStore, setWeeklyDriverScoreStore] = useState(DEFAULT_WEEKLY_DRIVER_SCORE_STORE);
  const [recentSearchesStore, setRecentSearchesStore] = useState(DEFAULT_RECENT_SEARCHES_STORE);
  const [plannerPreview, setPlannerPreview] = useState(DEFAULT_PLANNER_PREVIEW);
  const [routeLibraryState, setRouteLibraryState] = useState(DEFAULT_ROUTE_LIBRARY_STATE);
  const [routePhotoStore, setRoutePhotoStore] = useState(DEFAULT_ROUTE_PHOTO_STORE);
  const [routeGeometryStore, setRouteGeometryStore] = useState(DEFAULT_ROUTE_GEOMETRY_STORE);
  const [routeDetailOrigin, setRouteDetailOrigin] = useState('routes');
  const [activeRouteSession, setActiveRouteSession] = useState(null);
  const [freeDriveSession, setFreeDriveSession] = useState(null);
  const [driveSessionState, setDriveSessionState] = useState(DRIVE_SESSION_STATES.IDLE);
  const [appLifecycleState, setAppLifecycleState] = useState(AppState.currentState || 'active');
  const [selectedPoiId, setSelectedPoiId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [exploreMapInteractionMode, setExploreMapInteractionMode] = useState(MAP_INTERACTION_MODES.FOLLOW);
  const [driveMapInteractionMode, setDriveMapInteractionMode] = useState(MAP_INTERACTION_MODES.FOLLOW);
  const [routePulsePhase, setRoutePulsePhase] = useState(false);
  const [uploadingRoutePhotoId, setUploadingRoutePhotoId] = useState(null);
  const [customRouteNameDraft, setCustomRouteNameDraft] = useState('');
  const [customRouteNotesDraft, setCustomRouteNotesDraft] = useState('');
  const [locationPermissionStatus, setLocationPermissionStatus] = useState('undetermined');
  // === LAZY LOADING STATE: Defer heavy computations until screens are opened ===
  const [shouldComputeRoutes, setShouldComputeRoutes] = useState(false);
  const [shouldComputeDashboard, setShouldComputeDashboard] = useState(false);
  const [achievementsReady, setAchievementsReady] = useState(false);
  const [routesReady, setRoutesReady] = useState(false);
  const [telemetrySheetGestureActive, setTelemetrySheetGestureActive] = useState(false);
  const [plannerSheetGestureActive, setPlannerSheetGestureActive] = useState(false);
  const [driveSheetGestureActive, setDriveSheetGestureActive] = useState(false);
  
  const [passiveTracking, setPassiveTracking] = useState({
    hasFix: false,
    location: null,
    speedMph: 0,
    heading: 0,
    headingLabel: 'N',
    isMoving: false,
    movementStatus: 'Waiting for GPS',
    sessionMiles: 0,
    sessionMinutes: 0,
    maxSpeedMph: 0,
    accuracy: null,
    updatedAt: null,
  });
  const interactionTimeoutsRef = useRef([]);
  const toastTimeoutRef = useRef(null);
  const authSubscriptionRef = useRef(null);
  const cloudSyncTimeoutRef = useRef(null);
  const cloudRetryTimeoutRef = useRef(null);
  const cloudStatusTimeoutRef = useRef(null);
  const cloudStatusStickyUntilRef = useRef(0);
  const cloudSyncStartedAtRef = useRef(0);
  const cloudStatusDisplayRef = useRef(cloudStatusDisplay);
  const immediatePersistTimeoutRef = useRef(null);
  const locationSubscriptionRef = useRef(null);
  const isApplyingCloudStateRef = useRef(false);
  const loadedCloudUserIdRef = useRef(null);
  const loadingCloudUserIdRef = useRef(null);
  const lastCloudSyncSignatureRef = useRef('');
  const activeRouteSessionRef = useRef(null);
  const freeDriveSessionRef = useRef(null);
  const passiveTrackingRef = useRef(null);
  const currentMapCoordinateRef = useRef(FALLBACK_MAP_COORDINATE);
  const exploreSearchInputRef = useRef(null);
  const passiveSessionStartRef = useRef(null);
  const previousTrackedCoordinateRef = useRef(null);
  const previousTrackedTimestampRef = useRef(null);
  const recentSpeedSamplesRef = useRef([]);
  const movingSampleStreakRef = useRef(0);
  const stationarySampleStreakRef = useRef(0);
  // HEADING SYSTEM: Damping refs for stable compass direction
  const lastStableHeadingRef = useRef(0); // Last confirmed heading value
  const lastHeadingUpdateRef = useRef(0); // Last actual heading from GPS/calculation
  const previousUnlockedIdsRef = useRef(new Set());
  const achievementUnlocksReadyRef = useRef(false);
  const previousUnlockedRouteLaneIdsRef = useRef(new Set());
  const routeUnlocksReadyRef = useRef(false);
  const routeGeometryResolutionInFlightRef = useRef(new Set());
  const routeGeometryResolutionAbortRef = useRef(false);
  const appPreferencesRef = useRef(DEFAULT_APP_PREFERENCES);
  const userProgressRef = useRef(DEFAULT_USER_PROGRESS);
  const achievementStoreRef = useRef(DEFAULT_ACHIEVEMENT_STORE);
  const placeSearchStoreRef = useRef(DEFAULT_PLACE_SEARCH_STORE);
  const poiStoreRef = useRef(DEFAULT_POI_STORE);
  const savedDestinationsStoreRef = useRef(DEFAULT_SAVED_DESTINATIONS_STORE);
  const customRoutesStoreRef = useRef(DEFAULT_CUSTOM_ROUTES_STORE);
  const weeklyDriverScoreStoreRef = useRef(DEFAULT_WEEKLY_DRIVER_SCORE_STORE);
  const recentSearchesStoreRef = useRef(DEFAULT_RECENT_SEARCHES_STORE);
  const plannerPreviewRef = useRef(DEFAULT_PLANNER_PREVIEW);
  const routeLibraryStateRef = useRef(DEFAULT_ROUTE_LIBRARY_STATE);
  const syncMetadataRef = useRef(DEFAULT_SYNC_METADATA);
  const routePhotoStoreRef = useRef(DEFAULT_ROUTE_PHOTO_STORE);
  const routeGeometryStoreRef = useRef(DEFAULT_ROUTE_GEOMETRY_STORE);
  const driveSessionStateRef = useRef(DRIVE_SESSION_STATES.IDLE);
  const appStateSubscriptionRef = useRef(null);
  const persistedDriveSyncTimeoutRef = useRef(null);
  const persistedDriveSnapshotRef = useRef(null);
  const telemetrySheetTapLockUntilRef = useRef(0);
  const plannerSheetTapLockUntilRef = useRef(0);
  const driveSheetTapLockUntilRef = useRef(0);
  const exploreCameraRef = useRef(null);
  const driveCameraRef = useRef(null);
  const driveMapRef = useRef(null);
  const exploreMapRef = useRef(null);
  const driveMapReadyRef = useRef(false);
  const exploreMapReadyRef = useRef(false);
  const [driveMapStyleLoaded, setDriveMapStyleLoaded] = useState(false);
  const [exploreMapStyleLoaded, setExploreMapStyleLoaded] = useState(false);
  const exploreCameraStateRef = useRef(null);
  const driveCameraStateRef = useRef(null);
  const exploreMapInteractionModeRef = useRef(MAP_INTERACTION_MODES.FOLLOW);
  const driveMapInteractionModeRef = useRef(MAP_INTERACTION_MODES.FOLLOW);
  const telemetrySheetProgressRef = useRef(0);
  const telemetrySheetGestureStartRef = useRef(0);
  const telemetrySheetScrollOffsetRef = useRef(0);
  const telemetrySheetGestureActiveRef = useRef(false);
  const plannerSheetProgressRef = useRef(0);
  const plannerSheetGestureStartRef = useRef(0);
  const plannerSheetScrollOffsetRef = useRef(0);
  const plannerSheetGestureActiveRef = useRef(false);
  const driveSheetProgressRef = useRef(0);
  const driveSheetGestureStartRef = useRef(0);
  const driveSheetScrollOffsetRef = useRef(0);
  const driveSheetGestureActiveRef = useRef(false);
  const searchRequestRef = useRef(0);
  const rerouteRequestRef = useRef(false);
  const splashSceneIndexRef = useRef(0);
  const splashIncomingSceneIndexRef = useRef(null);
  const splashRotationTimeoutRef = useRef(null);
  const splashMinimumTimeoutRef = useRef(null);
  const splashSceneAnimationRef = useRef(null);
  const splashPulseLoopRef = useRef(null);
  const splashLifecycleActiveRef = useRef(false);
  const splashIsExitingRef = useRef(false);
  const startupRouteLaunchSeedRef = useRef(Date.now() % 1000003);
  const startupRouteLaunchHourRef = useRef(new Date().getHours());
  const startupRoutePersistenceSignatureRef = useRef('');
  const startupRoutePersistenceUpdatedRef = useRef(false);
  const homeHeroEntrance = useRef(new Animated.Value(0)).current;
  const homeGridEntrance = useRef(new Animated.Value(0)).current;
  const homeRouteEntrance = useRef(new Animated.Value(0)).current;
  const homeBadgeEntrance = useRef(new Animated.Value(0)).current;
  const routeDetailEntrance = useRef(new Animated.Value(0)).current;
  const driveModeEntrance = useRef(new Animated.Value(0)).current;
  const profileModalEntrance = useRef(new Animated.Value(0)).current;
  const settingsModalEntrance = useRef(new Animated.Value(0)).current;
  const settingsContentEntrance = useRef(new Animated.Value(1)).current;
  const mapTelemetrySheetProgress = useRef(new Animated.Value(0)).current;
  const plannerSheetProgress = useRef(new Animated.Value(0)).current;
  const driveSheetProgress = useRef(new Animated.Value(0)).current;
  const splashOpacity = useRef(new Animated.Value(1)).current;
  const splashContentEntrance = useRef(new Animated.Value(0)).current;
  const splashBootProgress = useRef(new Animated.Value(0)).current;
  const splashGlowPulse = useRef(new Animated.Value(0)).current;
  const splashSceneFade = useRef(new Animated.Value(0)).current;
  const livePulse = useRef(new Animated.Value(0)).current;
  const routePulse = useRef(new Animated.Value(0)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastLift = useRef(new Animated.Value(16)).current;
  const driveCompletionOverlay = useRef(new Animated.Value(0)).current;
  const driveCompletionPanel = useRef(new Animated.Value(0)).current;
  const markerHeadingRotation = useRef(new Animated.Value(0)).current;
  const liveActivitySupportRef = useRef(null);
  const liveActivityStartedRef = useRef(false);
  const liveActivityLastSignatureRef = useRef('');
  const liveActivityLastUpdateAtRef = useRef(0);
  const liveActivitySyncTimeoutRef = useRef(null);
  const pendingDriveDeepLinkRef = useRef(false);
  const authUser = authSession?.user || null;
  const isAuthenticated = Boolean(authUser);
  const profileInitials = useMemo(() => getProfileInitials(accountProfile), [accountProfile]);
  const appBootReady = hydrated && authReady && (!isAuthenticated || cloudReady);
  const showMainApp = hasSupabaseBackendConfig && authReady && isAuthenticated && cloudReady;
  const accountDisplayName = accountProfile.displayName || DEFAULT_ACCOUNT_PROFILE.displayName;
  const accountIdentitySummary = authUser?.email
    ? `${accountProfile.drivingIdentity} • ${authUser.email}`
    : accountProfile.drivingIdentity;
  const hasReliableCloudBackup = syncMetadata.cloudBackupVersion >= CLOUD_BACKUP_VERSION;
  const nextCloudStatusPresentation = useMemo(
    () => buildCloudStatusPresentation({ cloudSyncState, syncMetadata, hasReliableCloudBackup }),
    [cloudSyncState, hasReliableCloudBackup, syncMetadata]
  );
  const cloudStatusLabel = cloudStatusDisplay.label;
  const cloudStatusMetaLabel = cloudStatusDisplay.meta || cloudStatusDisplay.label;
  const cloudStatusHelperText = cloudStatusDisplay.helper;
  const cloudStatusShowRetry = cloudStatusDisplay.showRetry;
  const cloudStatusModePillLabel =
    cloudStatusDisplay.phase === 'persistent-error'
      ? 'Local fallback'
      : cloudStatusDisplay.phase === 'syncing' || cloudStatusDisplay.phase === 'local-pending'
        ? 'Local first'
        : hasReliableCloudBackup
          ? 'Protected'
          : 'Instant save';
  const isNavigationTrackingActive =
    Boolean(activeRouteSession) ||
    (Boolean(freeDriveSession) && driveSessionState === DRIVE_SESSION_STATES.ACTIVE);
  const settings = appPreferences;
  const isLightTheme = settings.themeMode === 'light';
  const isGraphiteTheme = settings.darkModeVariant === 'graphite';
  const accentColor = getAccentOptionById(settings.accentGlowColor).color;
  const appBackgroundColor = isLightTheme ? '#e8eef5' : isGraphiteTheme ? '#07090d' : '#020617';
  const modalSurfaceStyle = isLightTheme
    ? {
        backgroundColor: 'rgba(12, 18, 28, 0.94)',
        borderColor: 'rgba(148, 163, 184, 0.16)',
        shadowColor: '#0f172a',
      }
    : null;
  const settingsModalSurfaceStyle = isLightTheme
    ? {
        backgroundColor: 'rgba(12, 18, 28, 0.96)',
        borderColor: 'rgba(148, 163, 184, 0.16)',
        shadowColor: '#0f172a',
      }
    : null;
  const settingsSectionSurfaceStyle = isLightTheme
    ? {
        backgroundColor: 'rgba(15, 23, 36, 0.9)',
        borderColor: 'rgba(148, 163, 184, 0.14)',
        shadowColor: '#020617',
      }
    : null;
  const speedometerAccent = settings.speedometerStyle === 'classic' ? '#f59e0b' : '#22d3ee';
  const speedometerUnitLabel = settings.units === 'kilometers' ? 'KM/H' : 'MPH';
  const speedometerMaxValue = settings.units === 'kilometers' ? 200 : 120;
  const isMinimalTelemetry = settings.telemetryDensity === 'minimal';
  const isAdvancedTelemetry = settings.telemetryDensity === 'advanced';
  const isMinimalMode = settings.minimalMode;
  const showCreatorBranding = settings.showCreatorBranding !== false;
  const profileBadgeLabel = settings.showDisplayInitials ? profileInitials : 'BD';
  const profileImageUri = settings.profileImageUri?.trim() || '';
  const signatureGlowFactor = settings.signatureGlow ? 1 : 0.52;
  const mapSpeedHudPlacementStyle =
    settings.speedHudPosition === 'bottom-right'
      ? { right: 16, left: undefined, alignItems: 'flex-end' }
      : { left: 16, right: undefined, alignItems: 'flex-start' };
  const densityContentStyle =
    settings.dashboardDensity === 'airy'
      ? { paddingTop: 6, paddingBottom: 34 }
      : settings.dashboardDensity === 'compact'
        ? { paddingTop: 0, paddingBottom: 14 }
        : null;
  const homeDensityTopPadding = settings.dashboardDensity === 'airy' ? 6 : 0;
  const homeDensityBottomPadding = settings.dashboardDensity === 'airy' ? 34 : settings.dashboardDensity === 'compact' ? 14 : 22;
  const floatingTabReservedSpace =
    FLOATING_TAB_BUBBLE_HEIGHT + FLOATING_TAB_BOTTOM_OFFSET + (safeAreaInsets?.bottom || 0) + FLOATING_TAB_CONTENT_BREATHING_ROOM;
  const homeDashboardBottomPadding = homeDensityBottomPadding + floatingTabReservedSpace;
  const glassSurfaceAlpha =
    (settings.glassBlurStrength >= 70 ? 0.24 : settings.glassBlurStrength <= 35 ? 0.5 : 0.36) *
    (settings.signatureGlow ? 1 : 0.92);
  const glassBorderAlpha =
    (settings.themeIntensity >= 70 ? 0.09 : settings.themeIntensity <= 35 ? 0.05 : 0.07) *
    signatureGlowFactor;
  const liveGlassCardStyle = {
    backgroundColor: isLightTheme ? 'rgba(13, 19, 29, 0.78)' : `rgba(8, 12, 18, ${glassSurfaceAlpha})`,
    borderColor: isLightTheme ? 'rgba(148, 163, 184, 0.14)' : `rgba(255, 255, 255, ${glassBorderAlpha})`,
  };
  const exploreHudGlassStyle = {
    backgroundColor: isLightTheme
      ? 'rgba(14, 20, 31, 0.8)'
      : settings.glassBlurStrength >= 70
        ? 'rgba(7, 10, 16, 0.16)'
        : settings.glassBlurStrength <= 35
          ? 'rgba(7, 10, 16, 0.26)'
          : 'rgba(7, 10, 16, 0.2)',
    borderColor: isLightTheme
      ? 'rgba(148, 163, 184, 0.14)'
      : settings.themeIntensity >= 70
        ? 'rgba(255, 255, 255, 0.04)'
        : settings.themeIntensity <= 35
          ? 'rgba(255, 255, 255, 0.028)'
          : 'rgba(255, 255, 255, 0.034)',
  };
  const exploreSheetGlassStyle = {
    backgroundColor: isLightTheme
      ? 'rgba(12, 18, 28, 0.92)'
      : settings.glassBlurStrength >= 70
        ? 'rgba(6, 9, 14, 0.18)'
        : settings.glassBlurStrength <= 35
          ? 'rgba(6, 9, 14, 0.28)'
          : 'rgba(6, 9, 14, 0.22)',
    borderColor: isLightTheme
      ? 'rgba(148, 163, 184, 0.14)'
      : settings.themeIntensity >= 70
        ? 'rgba(255, 255, 255, 0.038)'
        : settings.themeIntensity <= 35
          ? 'rgba(255, 255, 255, 0.026)'
          : 'rgba(255, 255, 255, 0.032)',
  };
  const driveSheetSurfaceStyle = {
    backgroundColor: isLightTheme ? 'rgba(12, 18, 28, 0.94)' : 'rgba(6, 9, 14, 0.88)',
    borderColor: isLightTheme ? 'rgba(148, 163, 184, 0.14)' : 'rgba(255, 255, 255, 0.04)',
  };
  const speedHudSurfaceStyle =
    settings.speedometerStyle === 'classic'
      ? {
          borderColor: isLightTheme ? 'rgba(245, 158, 11, 0.24)' : 'rgba(245, 158, 11, 0.2)',
          backgroundColor: isLightTheme ? 'rgba(28, 20, 12, 0.84)' : 'rgba(18, 13, 10, 0.72)',
          shadowColor: '#f59e0b',
          shadowOpacity: settings.signatureGlow ? 0.14 : 0.05,
        }
      : {
          borderColor: isLightTheme ? 'rgba(34, 211, 238, 0.22)' : 'rgba(34, 211, 238, 0.18)',
          backgroundColor: isLightTheme ? 'rgba(11, 22, 30, 0.84)' : 'rgba(7, 12, 18, 0.68)',
          shadowColor: '#22d3ee',
          shadowOpacity: settings.signatureGlow ? 0.14 : 0.05,
        };
  const defaultTelemetrySheetSnap = getBottomSheetDefaultSnapValue(settings.bottomSheetDefaultHeight, MAP_TELEMETRY_SHEET_SNAP_POINTS);
  const defaultPlannerSheetSnap = getBottomSheetDefaultSnapValue(settings.bottomSheetDefaultHeight, PLANNER_SHEET_SNAP_POINTS);
  const defaultDriveSheetSnap = DRIVE_SHEET_SNAP_POINTS[0];
  const telemetryUpdateIntervalMs = Math.max(1000, Number(settings.telemetryUpdateIntervalSeconds || 2) * 1000);
  const navigationTrackingIntervalMs = 1000;
  const passiveUpdateIntervalMs = Math.max(2200, telemetryUpdateIntervalMs + 1400);
  const navigationRefreshIntervalMs = Math.max(15000, Number(settings.etaRefreshSeconds || 45) * 1000);
  const speedSmoothingThreshold = settings.speedSmoothing >= 70 ? 4.2 : settings.speedSmoothing <= 35 ? 2.7 : 3.5;
  const liveSpeedSampleLimit = settings.liveAveragingSensitivity >= 70 ? 5 : settings.liveAveragingSensitivity <= 35 ? 3 : 4;
  const routeDiscoveryRadiusMiles = Math.max(5, Number(settings.routeDiscoveryRadiusMiles || 20));
  const exploreMode = plannerPreview.mode === 'planner' ? 'planner' : 'map';
  const isPlannerMode = exploreMode === 'planner';
  const scenicOverlayOpacity =
    settings.scenicImageryIntensity === 'immersive'
      ? 0.24
      : settings.scenicImageryIntensity === 'subtle'
        ? 0.5
        : 0.38;
  const hasMapboxToken = Boolean(MAPBOX_PUBLIC_TOKEN);
  const isMapboxNativeReady = Boolean(Mapbox?.MapView && Mapbox?.Camera && !MAPBOX_NATIVE_LOAD_ERROR);
  const isMapboxRuntimeReady = isMapboxNativeReady && hasMapboxToken;
  const activeMapStyleURL = MAPBOX_STYLE_URLS[settings.mapTheme] || MAPBOX_STYLE_URLS[isLightTheme ? 'full-light' : 'full-dark'];
  const activePoiCategories = getVisiblePoiCategories(settings.poiCategoryMode);
  const drives = userProgress.drives;
  const mapVisibleFilters = useMemo(() => sanitizeMapVisibleFilters(plannerPreview.visibleFilters), [plannerPreview.visibleFilters]);
  const showMapFilters = plannerPreview.showFilters;
  const mapboxStatusTitle = IS_EXPO_GO_RUNTIME
    ? 'Mapbox needs a development build'
    : MAPBOX_NATIVE_LOAD_ERROR || !isMapboxNativeReady
      ? 'Mapbox native code is not compiled yet'
    : !hasMapboxToken
        ? 'Mapbox access token missing'
        : 'Mapbox ready';
  const mapboxStatusMessage = IS_EXPO_GO_RUNTIME
    ? 'Expo Go cannot load Mapbox native code. Builder Drive now uses a development-build workflow for Explore and Drive Mode.'
    : MAPBOX_NATIVE_LOAD_ERROR || !isMapboxNativeReady
      ? 'The JS package is installed, but this app binary does not include RNMBX native code yet.'
      : !hasMapboxToken
        ? 'Add a public Mapbox token so the shared Explore scene can load styled tiles, search, and routing.'
        : 'Mapbox native code is available.';
  const mapboxStatusDetail = IS_EXPO_GO_RUNTIME
    ? 'Run `npm run prebuild`, then `npx expo run:ios` or `npx expo run:android`, and launch with `npm run dev`.'
    : MAPBOX_NATIVE_LOAD_ERROR || !isMapboxNativeReady
      ? 'Rebuild the app after prebuild so the native module is compiled into the development client.'
      : !hasMapboxToken
        ? 'Set `EXPO_PUBLIC_MAPBOX_TOKEN` in your environment, rebuild, then reopen the app.'
        : '';

  useEffect(() => {
    let isMounted = true;

    const hydrate = async () => {
      try {
        const persistedEntries = await AsyncStorage.multiGet([
          STORAGE_CORE_KEY,
          STORAGE_ROUTE_PHOTO_CACHE_KEY,
          STORAGE_ROUTE_GEOMETRY_CACHE_KEY,
        ]);
        const rawState = persistedEntries.find(([key]) => key === STORAGE_CORE_KEY)?.[1] || null;
        if (!rawState || !isMounted) {
          setScreen(normalizeScreenKey(DEFAULT_APP_PREFERENCES.defaultLandingTab));
          setHydrated(true);
          return;
        }

        const parsed = JSON.parse(rawState);
        const rawRoutePhotoCache = persistedEntries.find(([key]) => key === STORAGE_ROUTE_PHOTO_CACHE_KEY)?.[1] || null;
        const rawRouteGeometryCache = persistedEntries.find(([key]) => key === STORAGE_ROUTE_GEOMETRY_CACHE_KEY)?.[1] || null;
        const parsedRoutePhotoCache = rawRoutePhotoCache ? JSON.parse(rawRoutePhotoCache) : parsed.routePhotoStore;
        const parsedRouteGeometryCache = rawRouteGeometryCache ? JSON.parse(rawRouteGeometryCache) : parsed.routeGeometryStore;
        const nextPreferences = {
          ...DEFAULT_APP_PREFERENCES,
          ...(parsed.appPreferences || {}),
        };
        const nextUserProgress = {
          ...DEFAULT_USER_PROGRESS,
          ...(parsed.userProgress || {}),
          routeProgression: normalizeRouteProgressionState(parsed.userProgress?.routeProgression),
        };
        const nextPlannerPreview = {
          ...DEFAULT_PLANNER_PREVIEW,
          ...(parsed.plannerPreview || {}),
          mode: parsed.plannerPreview?.mode === 'planner' ? 'planner' : DEFAULT_PLANNER_PREVIEW.mode,
        };
        const nextPlaceSearchStore = {
          ...DEFAULT_PLACE_SEARCH_STORE,
          ...(parsed.placeSearchStore || {}),
        };
        const nextPoiStore = {
          ...DEFAULT_POI_STORE,
          ...(parsed.poiStore || {}),
        };
        const nextSavedDestinationsStore = {
          ...DEFAULT_SAVED_DESTINATIONS_STORE,
          ...(parsed.savedDestinationsStore || {}),
        };
        const nextCustomRoutesStore = {
          ...DEFAULT_CUSTOM_ROUTES_STORE,
          ...(parsed.customRoutesStore || {}),
        };
        const nextWeeklyDriverScoreStore = {
          ...DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
          ...(parsed.weeklyDriverScoreStore || {}),
        };
        const nextRecentSearchesStore = {
          ...DEFAULT_RECENT_SEARCHES_STORE,
          ...(parsed.recentSearchesStore || {}),
        };
        const nextRouteLibraryState = {
          ...DEFAULT_ROUTE_LIBRARY_STATE,
          ...(parsed.routeLibraryState || {}),
        };
        const nextRoutePhotoStore = normalizeRoutePhotoStorePayload(parsedRoutePhotoCache);
        const nextRouteGeometryStore = normalizeRouteGeometryStorePayload(parsedRouteGeometryCache);
        const nextAchievementStore = {
          ...DEFAULT_ACHIEVEMENT_STORE,
          ...(parsed.achievementStore || {}),
        };
        const nextSyncMetadata = {
          ...DEFAULT_SYNC_METADATA,
          ...(parsed.syncMetadata || {}),
          dirtyPreferenceKeys: Array.isArray(parsed.syncMetadata?.dirtyPreferenceKeys)
            ? parsed.syncMetadata.dirtyPreferenceKeys
            : [],
        };
        appPreferencesRef.current = nextPreferences;
        userProgressRef.current = nextUserProgress;
        achievementStoreRef.current = nextAchievementStore;
        placeSearchStoreRef.current = nextPlaceSearchStore;
        poiStoreRef.current = nextPoiStore;
        savedDestinationsStoreRef.current = nextSavedDestinationsStore;
        customRoutesStoreRef.current = nextCustomRoutesStore;
        weeklyDriverScoreStoreRef.current = nextWeeklyDriverScoreStore;
        recentSearchesStoreRef.current = nextRecentSearchesStore;
        plannerPreviewRef.current = nextPlannerPreview;
        routeLibraryStateRef.current = nextRouteLibraryState;
        routePhotoStoreRef.current = nextRoutePhotoStore;
        routeGeometryStoreRef.current = nextRouteGeometryStore;
        syncMetadataRef.current = nextSyncMetadata;

        setAppPreferences(nextPreferences);
        setUserProgress(nextUserProgress);
        setAchievementStore(nextAchievementStore);
        setPlaceSearchStore(nextPlaceSearchStore);
        setPoiStore(nextPoiStore);
        setSavedDestinationsStore(nextSavedDestinationsStore);
        setCustomRoutesStore(nextCustomRoutesStore);
        setWeeklyDriverScoreStore((prev) =>
          isSameWeeklyDriverScoreStore(prev, nextWeeklyDriverScoreStore) ? prev : nextWeeklyDriverScoreStore
        );
        setRecentSearchesStore(nextRecentSearchesStore);
        setPlannerPreview(nextPlannerPreview);
        setRouteLibraryState(nextRouteLibraryState);
        setRoutePhotoStore(nextRoutePhotoStore);
        setRouteGeometryStore(nextRouteGeometryStore);
        setSyncMetadata(nextSyncMetadata);
        const nextLandingScreen = normalizeScreenKey(nextPreferences.defaultLandingTab);
        setScreen(TAB_SCREENS.includes(nextLandingScreen) ? nextLandingScreen : 'home');
      } catch (error) {
        setScreen(normalizeScreenKey(DEFAULT_APP_PREFERENCES.defaultLandingTab));
      } finally {
        if (isMounted) setHydrated(true);
      }
    };

    hydrate();

    return () => {
      isMounted = false;
    };
  }, []);

  // === PERFORMANCE: Lazy loading - Enable heavy computations only when needed ===
  useEffect(() => {
    if (screen === 'achievements') {
      const timer = setTimeout(() => setAchievementsReady(true), 0);
      return () => clearTimeout(timer);
    }
  }, [screen]);

  useEffect(() => {
    // Enable route filtering when routes screen opens  
    if (screen === 'routes') {
      setShouldComputeRoutes(true);
      const timer = setTimeout(() => setRoutesReady(true), 0);
      return () => clearTimeout(timer);
    }
  }, [screen]);

  useEffect(() => {
    // Enable dashboard calculations when dashboard screen opens
    if (screen === 'dashboard') {
      setShouldComputeDashboard(true);
    }
  }, [screen]);

  useEffect(() => {
    if (screen !== 'achievements') return;
    setAchievementView('overview');
    setAchievementArchiveCategory('all');
    setAchievementArchiveProgressFilter('all');
    setAchievementArchiveSort('closest');
  }, [screen]);

  useEffect(() => {
    if (!hydrated) return;

    const corePayload = buildCorePersistedStatePayload({
      appPreferences,
      userProgress,
      achievementStore,
      placeSearchStore,
      poiStore,
      savedDestinationsStore,
      customRoutesStore,
      weeklyDriverScoreStore,
      recentSearchesStore,
      plannerPreview,
      routeLibraryState,
      syncMetadata,
    });

    AsyncStorage.setItem(STORAGE_CORE_KEY, JSON.stringify(corePayload)).catch(() => undefined);
    AsyncStorage.setItem(STORAGE_ROUTE_PHOTO_CACHE_KEY, JSON.stringify(routePhotoStore)).catch(() => undefined);
    AsyncStorage.setItem(STORAGE_ROUTE_GEOMETRY_CACHE_KEY, JSON.stringify(routeGeometryStore)).catch(() => undefined);
  }, [
    achievementStore,
    appPreferences,
    customRoutesStore,
    hydrated,
    placeSearchStore,
    plannerPreview,
    poiStore,
    recentSearchesStore,
    routePhotoStore,
    routeLibraryState,
    savedDestinationsStore,
    syncMetadata,
    userProgress,
    weeklyDriverScoreStore,
    routeGeometryStore,
  ]);

  useEffect(() => {
    setPersistedDriveAppState(AppState.currentState || 'active').catch(() => undefined);
    appStateSubscriptionRef.current?.remove?.();
    appStateSubscriptionRef.current = AppState.addEventListener('change', (nextState) => {
      setAppLifecycleState(nextState);
      setPersistedDriveAppState(nextState).catch(() => undefined);
    });

    return () => {
      appStateSubscriptionRef.current?.remove?.();
      appStateSubscriptionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (appLifecycleState !== 'inactive' && appLifecycleState !== 'background') return;
    persistCoreStateNow();
    AsyncStorage.setItem(STORAGE_ROUTE_PHOTO_CACHE_KEY, JSON.stringify(routePhotoStoreRef.current)).catch(() => undefined);
    AsyncStorage.setItem(STORAGE_ROUTE_GEOMETRY_CACHE_KEY, JSON.stringify(routeGeometryStoreRef.current)).catch(() => undefined);
  }, [appLifecycleState, hydrated, persistCoreStateNow]);

  useEffect(() => {
    let isActive = true;
    const splashPhotos = SPLASH_SCENES.filter((scene) => scene.uri);

    if (!splashPhotos.length) {
      setSplashAssetsReady(true);
      return undefined;
    }

    Promise.allSettled(splashPhotos.map((scene) => Image.prefetch(scene.uri))).finally(() => {
      if (isActive) {
        setSplashAssetsReady(true);
      }
    });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (cloudRetryTimeoutRef.current) {
        clearTimeout(cloudRetryTimeoutRef.current);
        cloudRetryTimeoutRef.current = null;
      }
      if (cloudSyncTimeoutRef.current) {
        clearTimeout(cloudSyncTimeoutRef.current);
        cloudSyncTimeoutRef.current = null;
      }
      if (cloudStatusTimeoutRef.current) {
        clearTimeout(cloudStatusTimeoutRef.current);
        cloudStatusTimeoutRef.current = null;
      }
      if (immediatePersistTimeoutRef.current) {
        clearTimeout(immediatePersistTimeoutRef.current);
        immediatePersistTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    cloudStatusDisplayRef.current = cloudStatusDisplay;
  }, [cloudStatusDisplay]);

  useEffect(() => {
    if (cloudSyncState === 'syncing') {
      if (!cloudSyncStartedAtRef.current) {
        cloudSyncStartedAtRef.current = Date.now();
      }
      return;
    }

    cloudSyncStartedAtRef.current = 0;
  }, [cloudSyncState]);

  useEffect(() => {
    if (cloudStatusTimeoutRef.current) {
      clearTimeout(cloudStatusTimeoutRef.current);
      cloudStatusTimeoutRef.current = null;
    }

    const commitCloudStatus = (nextStatus, { sticky = false } = {}) => {
      setCloudStatusDisplay((prev) => {
        if (
          prev?.phase === nextStatus.phase &&
          prev?.label === nextStatus.label &&
          prev?.meta === nextStatus.meta &&
          prev?.helper === nextStatus.helper &&
          prev?.showRetry === nextStatus.showRetry
        ) {
          return prev;
        }
        return nextStatus;
      });

      if (sticky) {
        cloudStatusStickyUntilRef.current = Date.now() + CLOUD_STATUS_SUCCESS_STICKY_MS;
      } else if (nextStatus.phase !== 'saved') {
        cloudStatusStickyUntilRef.current = 0;
      }
    };

    const now = Date.now();
    const stickyDelayMs = Math.max(0, cloudStatusStickyUntilRef.current - now);

    if (nextCloudStatusPresentation.phase === 'saved') {
      commitCloudStatus(nextCloudStatusPresentation, { sticky: true });
      return undefined;
    }

    if (nextCloudStatusPresentation.phase === 'persistent-error') {
      commitCloudStatus(nextCloudStatusPresentation);
      return undefined;
    }

    if (nextCloudStatusPresentation.phase === 'syncing') {
      const syncAgeMs = cloudSyncStartedAtRef.current ? now - cloudSyncStartedAtRef.current : 0;
      const syncDelayMs = Math.max(0, CLOUD_STATUS_SYNC_DELAY_MS - syncAgeMs);
      const waitMs = Math.max(stickyDelayMs, syncDelayMs);

      cloudStatusTimeoutRef.current = setTimeout(() => {
        commitCloudStatus(nextCloudStatusPresentation);
        cloudStatusTimeoutRef.current = null;
      }, waitMs);

      return () => {
        if (cloudStatusTimeoutRef.current) {
          clearTimeout(cloudStatusTimeoutRef.current);
          cloudStatusTimeoutRef.current = null;
        }
      };
    }

    if (stickyDelayMs > 0 && cloudStatusDisplayRef.current?.phase === 'saved') {
      cloudStatusTimeoutRef.current = setTimeout(() => {
        commitCloudStatus(nextCloudStatusPresentation);
        cloudStatusTimeoutRef.current = null;
      }, stickyDelayMs);

      return () => {
        if (cloudStatusTimeoutRef.current) {
          clearTimeout(cloudStatusTimeoutRef.current);
          cloudStatusTimeoutRef.current = null;
        }
      };
    }

    commitCloudStatus(nextCloudStatusPresentation);
    return undefined;
  }, [nextCloudStatusPresentation]);

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager?.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  useEffect(() => {
    if (screen !== 'home' || showSplash) return;
    LayoutAnimation.configureNext(
      LayoutAnimation.create(
        settings.cinematicMotion ? 240 : 160,
        LayoutAnimation.Types.easeInEaseOut,
        LayoutAnimation.Properties.opacity
      )
    );
  }, [screen, selectedDestination?.id, searchQuery.trim().length > 0, showSplash, settings.cinematicMotion]);

  useEffect(() => {
    const runEntrance = (value, delay) => {
      if (!settings.cinematicMotion) {
        value.setValue(1);
        return;
      }
      value.setValue(0);
      Animated.timing(value, {
        toValue: 1,
        duration: 420,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    };

    if (screen === 'home' && !showSplash) {
      runEntrance(homeHeroEntrance, 40);
      runEntrance(homeGridEntrance, 110);
      runEntrance(homeRouteEntrance, 180);
      runEntrance(homeBadgeEntrance, 250);
    }

    if (screen === 'routeDetail') runEntrance(routeDetailEntrance, 80);
    if (screen === 'driveMode') runEntrance(driveModeEntrance, 80);
  }, [
    screen,
    homeHeroEntrance,
    homeGridEntrance,
    homeRouteEntrance,
    homeBadgeEntrance,
    routeDetailEntrance,
    driveModeEntrance,
    showSplash,
    settings.cinematicMotion,
  ]);

  const clearSplashTimers = useCallback(() => {
    if (splashRotationTimeoutRef.current) {
      clearTimeout(splashRotationTimeoutRef.current);
      splashRotationTimeoutRef.current = null;
    }
    if (splashMinimumTimeoutRef.current) {
      clearTimeout(splashMinimumTimeoutRef.current);
      splashMinimumTimeoutRef.current = null;
    }
  }, []);

  const lockCurrentSplashFrame = useCallback(
    (onLocked) => {
      splashSceneAnimationRef.current?.stop?.();
      splashSceneAnimationRef.current = null;

      splashSceneFade.stopAnimation((fadeValue = 0) => {
        const currentIndex = splashSceneIndexRef.current || 0;
        const incomingIndex = splashIncomingSceneIndexRef.current;
        const resolvedIndex = incomingIndex != null && fadeValue >= 0.5 ? incomingIndex : currentIndex;

        splashSceneIndexRef.current = resolvedIndex;
        splashIncomingSceneIndexRef.current = null;
        setSplashSceneIndex(resolvedIndex);
        setSplashIncomingSceneIndex(null);
        splashSceneFade.setValue(0);

        if (typeof onLocked === 'function') {
          onLocked();
        }
      });
    },
    [splashSceneFade]
  );

  const beginSplashExit = useCallback(() => {
    if (!showSplash || splashIsExitingRef.current) return;

    splashIsExitingRef.current = true;
    clearSplashTimers();
    splashPulseLoopRef.current?.stop?.();
    splashPulseLoopRef.current = null;

    lockCurrentSplashFrame(() => {
      Animated.timing(splashOpacity, {
        toValue: 0,
        duration: 440,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        splashLifecycleActiveRef.current = false;
        setShowSplash(false);
      });
    });
  }, [clearSplashTimers, lockCurrentSplashFrame, showSplash, splashOpacity]);

  const queueNextSplashScene = useCallback(() => {
    if (!showSplash || splashIsExitingRef.current || SPLASH_SCENES.length <= 1) return;

    if (splashRotationTimeoutRef.current) {
      clearTimeout(splashRotationTimeoutRef.current);
      splashRotationTimeoutRef.current = null;
    }

    splashRotationTimeoutRef.current = setTimeout(() => {
      if (!splashLifecycleActiveRef.current || splashIsExitingRef.current) return;

      const currentIndex = splashSceneIndexRef.current || 0;
      const nextSceneIndex = (currentIndex + 1) % SPLASH_SCENES.length;
      splashIncomingSceneIndexRef.current = nextSceneIndex;
      setSplashIncomingSceneIndex(nextSceneIndex);
      splashSceneFade.stopAnimation();
      splashSceneFade.setValue(0);

      const nextAnimation = Animated.timing(splashSceneFade, {
        toValue: 1,
        duration: 880,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      });

      splashSceneAnimationRef.current = nextAnimation;
      nextAnimation.start(({ finished }) => {
        if (!finished || !splashLifecycleActiveRef.current || splashIsExitingRef.current) return;

        splashSceneIndexRef.current = nextSceneIndex;
        splashIncomingSceneIndexRef.current = null;
        setSplashSceneIndex(nextSceneIndex);
        setSplashIncomingSceneIndex(null);
        splashSceneFade.setValue(0);
        splashSceneAnimationRef.current = null;
        queueNextSplashScene();
      });
    }, SPLASH_SCENE_ROTATION_MS);
  }, [showSplash, splashSceneFade]);

  useEffect(() => {
    if (!showSplash) return undefined;

    splashLifecycleActiveRef.current = true;
    splashIsExitingRef.current = false;
    setSplashMinimumElapsed(false);
    splashSceneIndexRef.current = 0;
    splashIncomingSceneIndexRef.current = null;
    splashContentEntrance.setValue(0);
    splashBootProgress.setValue(0);
    splashGlowPulse.setValue(0);
    splashOpacity.setValue(1);
    splashSceneFade.setValue(0);
    setSplashSceneIndex(0);
    setSplashIncomingSceneIndex(null);

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(splashGlowPulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(splashGlowPulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    splashPulseLoopRef.current = pulseLoop;
    pulseLoop.start();

    Animated.parallel([
      Animated.timing(splashContentEntrance, {
        toValue: 1,
        duration: 520,
        delay: 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(splashBootProgress, {
        toValue: 1,
        duration: SPLASH_BOOT_PROGRESS_DURATION_MS,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    queueNextSplashScene();
    splashMinimumTimeoutRef.current = setTimeout(() => {
      if (splashLifecycleActiveRef.current) {
        setSplashMinimumElapsed(true);
      }
    }, SPLASH_TOTAL_DURATION_MS);

    return () => {
      splashLifecycleActiveRef.current = false;
      clearSplashTimers();
      splashSceneAnimationRef.current?.stop?.();
      splashSceneAnimationRef.current = null;
      splashPulseLoopRef.current?.stop?.();
      splashPulseLoopRef.current = null;
    };
  }, [
    clearSplashTimers,
    queueNextSplashScene,
    showSplash,
    splashBootProgress,
    splashContentEntrance,
    splashGlowPulse,
    splashOpacity,
    splashSceneFade,
  ]);

  useEffect(() => {
    if (!showSplash || !appBootReady || !splashAssetsReady || !splashMinimumElapsed) return;
    beginSplashExit();
  }, [appBootReady, beginSplashExit, showSplash, splashAssetsReady, splashMinimumElapsed]);

  useEffect(() => {
    if (!showProfile) return;
    profileModalEntrance.setValue(0);
    Animated.timing(profileModalEntrance, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showProfile, profileModalEntrance]);

  useEffect(() => {
    if (!showSettings) return;
    settingsModalEntrance.setValue(0);
    Animated.timing(settingsModalEntrance, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [showSettings, settingsModalEntrance]);

  useEffect(() => {
    if (!showSettings) return;

    settingsContentEntrance.setValue(0);
    Animated.timing(settingsContentEntrance, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [settingsContentEntrance, settingsPage, showSettings]);

  useEffect(() => {
    const listenerId = mapTelemetrySheetProgress.addListener(({ value }) => {
      telemetrySheetProgressRef.current = value;
    });

    return () => {
      mapTelemetrySheetProgress.removeListener(listenerId);
    };
  }, [mapTelemetrySheetProgress]);

  useEffect(() => {
    const listenerId = plannerSheetProgress.addListener(({ value }) => {
      plannerSheetProgressRef.current = value;
    });

    return () => {
      plannerSheetProgress.removeListener(listenerId);
    };
  }, [plannerSheetProgress]);

  useEffect(() => {
    const listenerId = driveSheetProgress.addListener(({ value }) => {
      driveSheetProgressRef.current = value;
    });

    return () => {
      driveSheetProgress.removeListener(listenerId);
    };
  }, [driveSheetProgress]);

  useEffect(() => {
    if (!settings.cinematicMotion) {
      livePulse.setValue(0);
      routePulse.setValue(0);
      return undefined;
    }

    const liveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(livePulse, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(livePulse, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    const routeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(routePulse, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(routePulse, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    liveLoop.start();
    routeLoop.start();

    return () => {
      liveLoop.stop();
      routeLoop.stop();
    };
  }, [livePulse, routePulse, settings.cinematicMotion]);

  useEffect(() => {
    // HEADING SYSTEM: Update marker rotation when heading changes or movement state changes
    // Only rotate marker when actively moving
    if (!passiveTracking.isMoving || passiveTracking.heading === 0) {
      // When stationary, point marker up (0 degrees)
      Animated.timing(markerHeadingRotation, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      return;
    }

    // Calculate shortest rotation path (don't spin 350 degrees when only 10 degrees different)
    const currentRotation = markerHeadingRotation.__getValue?.() || 0;
    const targetHeading = passiveTracking.heading || 0;
    const delta = targetHeading - currentRotation;
    const shortestPath = Math.abs(delta) > 180 ? delta - Math.sign(delta) * 360 : delta;
    const newTarget = currentRotation + shortestPath;

    Animated.timing(markerHeadingRotation, {
      toValue: newTarget,
      duration: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [passiveTracking.heading, passiveTracking.isMoving]);

  const showToast = useCallback(
    ({ title, message, accent = '#60a5fa', duration = 2400 }) => {
      const nextToast = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        accent,
      };

      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = null;
      }

      setToastState(nextToast);
      toastOpacity.setValue(0);
      toastLift.setValue(16);

      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(toastLift, {
          toValue: 0,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();

      toastTimeoutRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(toastOpacity, {
            toValue: 0,
            duration: 220,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(toastLift, {
            toValue: 12,
            duration: 220,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished) {
            setToastState((currentToast) => (currentToast?.id === nextToast.id ? null : currentToast));
          }
        });
        toastTimeoutRef.current = null;
      }, duration);
    },
    [toastLift, toastOpacity]
  );

  const dismissDriveCompletion = useCallback(() => {
    Animated.parallel([
      Animated.timing(driveCompletionOverlay, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(driveCompletionPanel, {
        toValue: 0,
        duration: 240,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setDriveCompletionSummary(null);
      }
    });
  }, [driveCompletionOverlay, driveCompletionPanel]);

  useEffect(() => {
    if (!driveCompletionSummary) {
      driveCompletionOverlay.setValue(0);
      driveCompletionPanel.setValue(0);
      return;
    }

    driveCompletionOverlay.setValue(0);
    driveCompletionPanel.setValue(0);
    Animated.parallel([
      Animated.timing(driveCompletionOverlay, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(driveCompletionPanel, {
        toValue: 1,
        duration: 420,
        delay: 40,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [driveCompletionOverlay, driveCompletionPanel, driveCompletionSummary]);

  useEffect(
    () => () => {
      interactionTimeoutsRef.current.forEach((id) => clearTimeout(id));
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
        toastTimeoutRef.current = null;
      }
      if (cloudSyncTimeoutRef.current) {
        clearTimeout(cloudSyncTimeoutRef.current);
        cloudSyncTimeoutRef.current = null;
      }
      if (cloudStatusTimeoutRef.current) {
        clearTimeout(cloudStatusTimeoutRef.current);
        cloudStatusTimeoutRef.current = null;
      }
      authSubscriptionRef.current?.unsubscribe?.();
      authSubscriptionRef.current = null;
      appStateSubscriptionRef.current?.remove?.();
      appStateSubscriptionRef.current = null;
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
      if (persistedDriveSyncTimeoutRef.current) {
        clearTimeout(persistedDriveSyncTimeoutRef.current);
        persistedDriveSyncTimeoutRef.current = null;
      }
      passiveSessionStartRef.current = null;
      previousTrackedCoordinateRef.current = null;
      previousTrackedTimestampRef.current = null;
      recentSpeedSamplesRef.current = [];
      movingSampleStreakRef.current = 0;
      stationarySampleStreakRef.current = 0;
    },
    []
  );

  useEffect(() => {
    let isActive = true;

    const applyPassiveTrackingUpdate = (position) => {
      const accuracy = typeof position.coords.accuracy === 'number' ? position.coords.accuracy : 999;
      const nextCoordinate = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      const timestamp = position.timestamp || Date.now();
      const previousCoordinate = previousTrackedCoordinateRef.current;
      const previousTimestamp = previousTrackedTimestampRef.current;
      const elapsedSeconds = previousTimestamp && timestamp > previousTimestamp ? (timestamp - previousTimestamp) / 1000 : 0;

      if (!passiveSessionStartRef.current) {
        passiveSessionStartRef.current = timestamp;
      }

      let speedMph = position.coords.speed != null && position.coords.speed >= 0 ? position.coords.speed * 2.236936 : 0;
      let heading = position.coords.heading != null && position.coords.heading >= 0 ? position.coords.heading : 0;
      let legMiles = 0;
      let incrementalMiles = 0;
      let derivedSpeedMph = 0;

      if (previousCoordinate) {
        legMiles = getDistanceBetweenCoordinatesMiles(previousCoordinate, nextCoordinate);
        derivedSpeedMph = elapsedSeconds > 0 ? legMiles / (elapsedSeconds / 3600) : 0;

        if ((!speedMph || Number.isNaN(speedMph)) && derivedSpeedMph > 0) {
          speedMph = derivedSpeedMph;
        }

        if ((!heading || Number.isNaN(heading)) && legMiles > 0.004) {
          heading = getHeadingBetweenCoordinates(previousCoordinate, nextCoordinate);
        }
      }

      const hasReliableAccuracy = accuracy <= 32;
      const hasUsableAccuracy = accuracy <= 55;
      const lowConfidenceAccuracy = accuracy > 80;
      const gpsSpeedCandidate = Number.isFinite(speedMph) && speedMph > 0 && speedMph < 140 ? speedMph : 0;
      const speedCandidate = gpsSpeedCandidate > 0 ? gpsSpeedCandidate : derivedSpeedMph;
      const impossibleJump = (elapsedSeconds > 0 && derivedSpeedMph > 120) || legMiles > 0.35;
      const likelyStationary = (legMiles < 0.0025 && speedCandidate < 3) || (lowConfidenceAccuracy && speedCandidate < 4);
      const reliableMotionSignal =
        hasUsableAccuracy &&
        (gpsSpeedCandidate >= 5 || (elapsedSeconds >= 2 && elapsedSeconds <= 10 && legMiles >= 0.005 && derivedSpeedMph >= 5));
      const softMotionSignal = hasReliableAccuracy && elapsedSeconds >= 2 && legMiles >= 0.003 && derivedSpeedMph >= 4;

      if (impossibleJump) {
        previousTrackedCoordinateRef.current = nextCoordinate;
        previousTrackedTimestampRef.current = timestamp;
        return;
      }

      if (reliableMotionSignal || softMotionSignal) {
        movingSampleStreakRef.current = Math.min(movingSampleStreakRef.current + 1, 5);
        stationarySampleStreakRef.current = 0;
      } else if (likelyStationary) {
        stationarySampleStreakRef.current = Math.min(stationarySampleStreakRef.current + 1, 5);
        movingSampleStreakRef.current = Math.max(0, movingSampleStreakRef.current - 1);
      } else {
        movingSampleStreakRef.current = Math.max(0, movingSampleStreakRef.current - 1);
        stationarySampleStreakRef.current = Math.max(0, stationarySampleStreakRef.current - 1);
      }

      let movementConfirmed = movingSampleStreakRef.current >= 2 && stationarySampleStreakRef.current < 2;
      if (likelyStationary && stationarySampleStreakRef.current >= 2) {
        movementConfirmed = false;
      }

      let normalizedSpeedMph = 0;
      if (movementConfirmed) {
        const nextSamples = [...recentSpeedSamplesRef.current, Math.min(speedCandidate, 110)].slice(-liveSpeedSampleLimit);
        recentSpeedSamplesRef.current = nextSamples;
        const weightedSpeedTotal = nextSamples.reduce((total, value, index) => total + value * (index + 1), 0);
        const totalWeight = nextSamples.reduce((total, _, index) => total + index + 1, 0);
        normalizedSpeedMph = totalWeight > 0 ? weightedSpeedTotal / totalWeight : speedCandidate;
      } else {
        recentSpeedSamplesRef.current = [];
      }

      if (!movementConfirmed || normalizedSpeedMph < speedSmoothingThreshold) {
        normalizedSpeedMph = 0;
      }

      if (movementConfirmed && hasUsableAccuracy && legMiles >= 0.0025 && derivedSpeedMph <= 110) {
        incrementalMiles = legMiles;
      }

      // HEADING SYSTEM FIX: Properly handle heading updates with damping
      // 1. Only update heading if we have movement confirmation
      // 2. Apply hysteresis to prevent jitter from small heading changes
      // 3. Keep heading value consistent with its label
      // 4. Use GPS heading if available/reliable, otherwise calculate from movement
      
      let stableHeading = lastStableHeadingRef.current;
      const MIN_HEADING_CHANGE = 8; // degrees - require at least 8 degree change before updating
      const MIN_SPEED_FOR_HEADING = 1; // mph - show heading at any moving speed above 1 mph
      
      if (movementConfirmed && normalizedSpeedMph >= MIN_SPEED_FOR_HEADING) {
        // We have confirmed movement - update heading if change is significant
        const headingDelta = Math.abs(heading - lastHeadingUpdateRef.current);
        const headingWrapped = Math.abs(360 - headingDelta); // Handle wrap-around (359° → 1° is 2° change)
        const minDelta = Math.min(headingDelta, headingWrapped);
        
        if (minDelta >= MIN_HEADING_CHANGE) {
          stableHeading = Math.round(heading);
          lastHeadingUpdateRef.current = heading;
          lastStableHeadingRef.current = stableHeading;
        }
      } else if (!movementConfirmed) {
        // Not moving - keep last heading but mark as unreliable
        // heading stays at lastStableHeadingRef.current
      }
      
      // CRITICAL FIX: Always calculate label from the stable heading value, not zero
      const headingLabel = getHeadingLabel(stableHeading);
      
      const movementStatus = getMovementStatus(normalizedSpeedMph, true);
      const sessionMinutes = Math.max(0, Math.round((timestamp - passiveSessionStartRef.current) / 60000));

      setPassiveTracking((prev) => ({
        ...prev,
        hasFix: true,
        location: nextCoordinate,
        speedMph: +normalizedSpeedMph.toFixed(1),
        heading: stableHeading,
        headingLabel: (movementConfirmed && normalizedSpeedMph > 0) ? headingLabel : prev.headingLabel || 'N',
        isMoving: movementConfirmed && normalizedSpeedMph >= 3,
        movementStatus,
        sessionMiles: +(prev.sessionMiles + incrementalMiles).toFixed(2),
        sessionMinutes,
        maxSpeedMph: Math.max(prev.maxSpeedMph, Math.round(normalizedSpeedMph)),
        accuracy: Math.round(accuracy),
        updatedAt: timestamp,
      }));

      previousTrackedCoordinateRef.current = nextCoordinate;
      previousTrackedTimestampRef.current = timestamp;
    };

    const syncLocation = async () => {
      try {
        const currentPermission = await Location.getForegroundPermissionsAsync();
        let status = currentPermission.status;

        if (status !== 'granted') {
          const requestedPermission = await Location.requestForegroundPermissionsAsync();
          status = requestedPermission.status;
        }

        if (!isActive) return;
        setLocationPermissionStatus(status);

        if (status !== 'granted') return;

        const currentPosition = await Location.getCurrentPositionAsync({
          accuracy: isNavigationTrackingActive ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
        });

        if (!isActive) return;
        applyPassiveTrackingUpdate(currentPosition);

        if (locationSubscriptionRef.current) {
          locationSubscriptionRef.current.remove();
          locationSubscriptionRef.current = null;
        }

        const subscription = await Location.watchPositionAsync(
          {
            accuracy: isNavigationTrackingActive ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
            distanceInterval: isNavigationTrackingActive ? 1 : 4,
            timeInterval: isNavigationTrackingActive ? navigationTrackingIntervalMs : passiveUpdateIntervalMs,
          },
          (position) => {
            if (!isActive) return;
            applyPassiveTrackingUpdate(position);
          }
        );

        if (!isActive) {
          subscription.remove();
          return;
        }

        locationSubscriptionRef.current = subscription;
      } catch (error) {
        if (!isActive) return;
        setLocationPermissionStatus('unavailable');
        setPassiveTracking((prev) => ({
          ...prev,
          speedMph: 0,
          isMoving: false,
          movementStatus: 'Location unavailable',
          accuracy: null,
        }));
      }
    };

    syncLocation();

    return () => {
      isActive = false;
      if (locationSubscriptionRef.current) {
        locationSubscriptionRef.current.remove();
        locationSubscriptionRef.current = null;
      }
    };
  }, [isNavigationTrackingActive, liveSpeedSampleLimit, navigationTrackingIntervalMs, passiveUpdateIntervalMs, speedSmoothingThreshold]);

  useEffect(() => {
    if (!passiveTracking.hasFix) return undefined;

    const intervalId = setInterval(() => {
      if (!passiveTracking.updatedAt) return;
      if (Date.now() - passiveTracking.updatedAt < 12000) return;

      recentSpeedSamplesRef.current = [];
      movingSampleStreakRef.current = 0;
      stationarySampleStreakRef.current = Math.max(stationarySampleStreakRef.current, 2);

      setPassiveTracking((prev) => ({
        ...prev,
        speedMph: 0,
        isMoving: false,
        movementStatus: getMovementStatus(0, prev.hasFix),
      }));
    }, 4000);

    return () => clearInterval(intervalId);
  }, [passiveTracking.hasFix, passiveTracking.updatedAt]);

  useEffect(() => {
    if (!passiveTracking.hasFix || !passiveSessionStartRef.current) return undefined;

    const intervalId = setInterval(() => {
      setPassiveTracking((prev) => ({
        ...prev,
        sessionMinutes: Math.max(prev.sessionMinutes, Math.round((Date.now() - passiveSessionStartRef.current) / 60000)),
      }));
    }, 15000);

    return () => clearInterval(intervalId);
  }, [passiveTracking.hasFix]);

  useEffect(() => {
    if (!customRoutesStore.activeRecording || !passiveTracking.hasFix || !passiveTracking.location) return;

    updateCustomRoutesStore((prev) => {
      const activeRecording = prev.activeRecording;
      if (!activeRecording) return prev;

      const lastCoordinate = activeRecording.points[activeRecording.points.length - 1];
      const deltaMiles = getDistanceBetweenCoordinatesMiles(lastCoordinate, passiveTracking.location);

      if (deltaMiles < 0.0025 && activeRecording.points.length > 1) {
        return {
          ...prev,
          activeRecording: {
            ...activeRecording,
            maxSpeedMph: Math.max(activeRecording.maxSpeedMph || 0, passiveTracking.maxSpeedMph || passiveTracking.speedMph || 0),
          },
        };
      }

      return {
        ...prev,
        activeRecording: {
          ...activeRecording,
          points: [...activeRecording.points, passiveTracking.location],
          endCoordinate: passiveTracking.location,
          maxSpeedMph: Math.max(activeRecording.maxSpeedMph || 0, passiveTracking.maxSpeedMph || passiveTracking.speedMph || 0),
        },
      };
    });
  }, [
    customRoutesStore.activeRecording,
    passiveTracking.hasFix,
    passiveTracking.location,
    passiveTracking.maxSpeedMph,
    passiveTracking.speedMph,
  ]);

  const runWithInteractionDelay = (fn, delay = INTERACTION_DELAY_MS) => {
    const timeoutId = setTimeout(() => {
      interactionTimeoutsRef.current = interactionTimeoutsRef.current.filter((id) => id !== timeoutId);
      fn();
    }, delay);
    interactionTimeoutsRef.current.push(timeoutId);
  };

  const navigateTo = (nextScreen, delay = INTERACTION_DELAY_MS) => {
    runWithInteractionDelay(() => {
      setScreen(normalizeScreenKey(nextScreen));
    }, delay);
  };

  const persistCoreStateNow = useCallback(
    (overrides = {}) => {
      if (!hydrated) return;

      const corePayload = buildCorePersistedStatePayload({
        appPreferences: overrides.appPreferences || appPreferencesRef.current,
        userProgress: overrides.userProgress || userProgressRef.current,
        achievementStore: overrides.achievementStore || achievementStoreRef.current,
        placeSearchStore: overrides.placeSearchStore || placeSearchStoreRef.current,
        poiStore: overrides.poiStore || poiStoreRef.current,
        savedDestinationsStore: overrides.savedDestinationsStore || savedDestinationsStoreRef.current,
        customRoutesStore: overrides.customRoutesStore || customRoutesStoreRef.current,
        weeklyDriverScoreStore: overrides.weeklyDriverScoreStore || weeklyDriverScoreStoreRef.current,
        recentSearchesStore: overrides.recentSearchesStore || recentSearchesStoreRef.current,
        plannerPreview: overrides.plannerPreview || plannerPreviewRef.current,
        routeLibraryState: overrides.routeLibraryState || routeLibraryStateRef.current,
        syncMetadata: overrides.syncMetadata || syncMetadataRef.current,
      });

      AsyncStorage.setItem(STORAGE_CORE_KEY, JSON.stringify(corePayload)).catch(() => undefined);
    },
    [hydrated]
  );

  const queueImmediateCorePersist = useCallback(
    (overrides = {}) => {
      if (!hydrated) return;
      if (immediatePersistTimeoutRef.current) {
        clearTimeout(immediatePersistTimeoutRef.current);
      }
      immediatePersistTimeoutRef.current = setTimeout(() => {
        immediatePersistTimeoutRef.current = null;
        persistCoreStateNow(overrides);
      }, 90);
    },
    [hydrated, persistCoreStateNow]
  );

  const markLocalMutation = useCallback(({ preferenceKeys = [] } = {}) => {
    if (isApplyingCloudStateRef.current) return;

    const mutationTimestamp = new Date().toISOString();
    const nextSyncMetadata = {
      ...syncMetadataRef.current,
      pendingCloudSync: true,
      lastLocalMutationAt: mutationTimestamp,
      lastSyncError: null,
      retryCount: 0,
      dirtyPreferenceKeys: uniqueArray([...(syncMetadataRef.current?.dirtyPreferenceKeys || []), ...preferenceKeys]),
    };
    syncMetadataRef.current = nextSyncMetadata;
    setSyncMetadata((prev) => ({
      ...prev,
      pendingCloudSync: true,
      lastLocalMutationAt: mutationTimestamp,
      lastSyncError: null,
      retryCount: 0,
      dirtyPreferenceKeys: uniqueArray([...(prev.dirtyPreferenceKeys || []), ...preferenceKeys]),
    }));
    setCloudSyncState('pending');
    queueImmediateCorePersist({ syncMetadata: nextSyncMetadata });
  }, [queueImmediateCorePersist]);

  const retryCloudSyncNow = useCallback(() => {
    if (cloudRetryTimeoutRef.current) {
      clearTimeout(cloudRetryTimeoutRef.current);
      cloudRetryTimeoutRef.current = null;
    }
    const nextSyncMetadata = {
      ...syncMetadataRef.current,
      pendingCloudSync: true,
      lastSyncError: null,
    };
    syncMetadataRef.current = nextSyncMetadata;
    setSyncMetadata((prev) => ({
      ...prev,
      pendingCloudSync: true,
      lastSyncError: null,
    }));
    setCloudSyncState('pending');
    setCloudSyncNonce((value) => value + 1);
    queueImmediateCorePersist({ syncMetadata: nextSyncMetadata });
  }, [queueImmediateCorePersist]);

  const updatePreferences = (updater, { markDirty = true } = {}) => {
    const previous = appPreferencesRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    appPreferencesRef.current = next;
    setAppPreferences(next);
    if (markDirty && !isApplyingCloudStateRef.current) {
      const changedKeys = Object.keys(next).filter((key) => previous[key] !== next[key]);
      if (changedKeys.length > 0) {
        markLocalMutation({ preferenceKeys: changedKeys });
      }
    }
  };

  const updateUserProgress = (updater, { markDirty = true } = {}) => {
    const previous = userProgressRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    userProgressRef.current = next;
    setUserProgress(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updateAchievementStore = (updater, { markDirty = true } = {}) => {
    const previous = achievementStoreRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    achievementStoreRef.current = next;
    setAchievementStore(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updatePlaceSearchStore = (updater) => {
    setPlaceSearchStore((prev) => {
      const { next } = resolveStoreUpdate(prev, updater);
      return next;
    });
  };

  const updatePoiStore = (updater) => {
    setPoiStore((prev) => {
      const { next } = resolveStoreUpdate(prev, updater);
      return next;
    });
  };

  const updateSavedDestinationsStore = (updater, { markDirty = true } = {}) => {
    const previous = savedDestinationsStoreRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    savedDestinationsStoreRef.current = next;
    setSavedDestinationsStore(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updateCustomRoutesStore = (updater, { markDirty = true } = {}) => {
    const previous = customRoutesStoreRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    customRoutesStoreRef.current = next;
    setCustomRoutesStore(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updateWeeklyDriverScoreStore = (updater, { markDirty = true } = {}) => {
    const previous = weeklyDriverScoreStoreRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    weeklyDriverScoreStoreRef.current = next;
    setWeeklyDriverScoreStore(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updateRecentSearchesStore = (updater, { markDirty = true } = {}) => {
    const previous = recentSearchesStoreRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    recentSearchesStoreRef.current = next;
    setRecentSearchesStore(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updatePlannerPreview = (updater, { markDirty = true } = {}) => {
    const previous = plannerPreviewRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    plannerPreviewRef.current = next;
    setPlannerPreview(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const updateRouteLibraryState = (updater, { markDirty = true } = {}) => {
    const previous = routeLibraryStateRef.current;
    const { next, changed } = resolveStoreUpdate(previous, updater);
    if (!changed) return;
    routeLibraryStateRef.current = next;
    setRouteLibraryState(next);
    if (markDirty) {
      markLocalMutation();
    }
  };

  const toggleSetting = (key) => {
    updatePreferences((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const cyclePreference = (key, options) => {
    updatePreferences((prev) => {
      const currentIndex = options.indexOf(prev[key]);
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % options.length : 0;
      return {
        ...prev,
        [key]: options[nextIndex],
      };
    });
  };

  const setSliderPreference = (key, value, min = 0, max = 100, step = 1) => {
    updatePreferences((prev) => ({
      ...prev,
      [key]: clampNumber(roundToStep(value, step), min, max),
    }));
  };

  const setThemeModePreference = useCallback((themeMode) => {
    updatePreferences((prev) => {
      const nextThemeMode = themeMode === 'light' ? 'light' : 'dark';
      let nextMapTheme = prev.mapTheme;

      if (nextThemeMode === 'light' && !String(nextMapTheme || '').startsWith('light')) {
        nextMapTheme = 'full-light';
      }

      if (nextThemeMode === 'dark' && String(nextMapTheme || '').startsWith('light')) {
        nextMapTheme = 'full-dark';
      }

      return {
        ...prev,
        themeMode: nextThemeMode,
        mapTheme: nextMapTheme,
      };
    });
  }, []);

  const openSettingsPage = useCallback((pageId) => {
    setSettingsPage(SETTINGS_PAGE_IDS.includes(pageId) ? pageId : SETTINGS_HOME_PAGE_ID);
  }, []);

  const returnToSettingsHome = useCallback(() => {
    setSettingsPage(SETTINGS_HOME_PAGE_ID);
  }, []);

  const markExploreMapManual = useCallback(() => {
    if (exploreMapInteractionModeRef.current === MAP_INTERACTION_MODES.MANUAL) return;
    setExploreMapInteractionMode(MAP_INTERACTION_MODES.MANUAL);
  }, []);

  const markDriveMapManual = useCallback(() => {
    if (driveMapInteractionModeRef.current === MAP_INTERACTION_MODES.MANUAL) return;
    setDriveMapInteractionMode(MAP_INTERACTION_MODES.MANUAL);
  }, []);

  const enterExploreMapOverview = useCallback(() => {
    if (exploreMapInteractionModeRef.current === MAP_INTERACTION_MODES.OVERVIEW) return;
    setExploreMapInteractionMode(MAP_INTERACTION_MODES.OVERVIEW);
  }, []);

  const resumeExploreMapFollow = useCallback(() => {
    if (exploreMapInteractionModeRef.current === MAP_INTERACTION_MODES.FOLLOW) return;
    setExploreMapInteractionMode(MAP_INTERACTION_MODES.FOLLOW);
  }, []);

  const resumeDriveMapFollow = useCallback(() => {
    if (driveMapInteractionModeRef.current === MAP_INTERACTION_MODES.FOLLOW) return;
    setDriveMapInteractionMode(MAP_INTERACTION_MODES.FOLLOW);
  }, []);

  const resumeAllMapFollow = useCallback(() => {
    resumeExploreMapFollow();
    resumeDriveMapFollow();
  }, [resumeDriveMapFollow, resumeExploreMapFollow]);

  const openSettingsEditor = useCallback(
    ({ key, label, helper, step = 1, kind = 'number', accent = '#60a5fa', keyboardType = 'number-pad' }) => {
      const normalizedMin = SETTINGS_NUMERIC_MIN;
      const normalizedMax = SETTINGS_NUMERIC_MAX;
      const normalizedStep = Math.max(1, Number(step) || 1);

      setSettingsEditor({
        key,
        label,
        helper,
        min: normalizedMin,
        max: normalizedMax,
        step: normalizedStep,
        kind,
        accent,
        keyboardType: keyboardType || 'number-pad',
        unitLabel: getNumericSettingUnitLabel(key, settings),
      });
      setSettingsEditorDraft(`${getNumericSettingEditorValue(key, settings)}`);
    },
    [settings]
  );

  const closeSettingsEditor = useCallback(() => {
    setSettingsEditor(null);
    setSettingsEditorDraft('');
  }, []);

  const commitSettingsEditorValue = useCallback(
    (rawValue, { normalizeDraft = true } = {}) => {
      if (!settingsEditor) return null;
      const parsedValue = parseNumericEditorInput(rawValue);
      if (!Number.isFinite(parsedValue)) return null;

      const roundedValue = roundToStep(parsedValue, settingsEditor.step || 1);
      const clampedValue = clampNumber(roundedValue, settingsEditor.min, settingsEditor.max);
      const nextStorageValue = convertNumericSettingToStorage(settingsEditor.key, clampedValue, settings);

      updatePreferences((prev) => ({
        ...prev,
        [settingsEditor.key]: nextStorageValue,
      }));

      if (normalizeDraft) {
        setSettingsEditorDraft(`${clampedValue}`);
      }

      return clampedValue;
    },
    [settings, settingsEditor]
  );

  const applySettingsEditor = useCallback(() => {
    const committedValue = commitSettingsEditorValue(settingsEditorDraft);
    if (committedValue === null) return;
    closeSettingsEditor();
  }, [closeSettingsEditor, commitSettingsEditorValue, settingsEditorDraft]);

  const handleSettingsEditorDraftChange = useCallback(
    (text) => {
      setSettingsEditorDraft(text);
      if (`${text}`.trim().length === 0) return;
      commitSettingsEditorValue(text, { normalizeDraft: false });
    },
    [commitSettingsEditorValue]
  );

  const nudgeSettingsEditorDraft = useCallback(
    (direction) => {
      if (!settingsEditor) return;
      const parsed = Number(settingsEditorDraft || getNumericSettingEditorValue(settingsEditor.key, settings));
      const baseValue = Number.isFinite(parsed) ? parsed : settingsEditor.min;
      commitSettingsEditorValue(baseValue + direction * (settingsEditor.step || 1));
    },
    [commitSettingsEditorValue, settings, settingsEditor, settingsEditorDraft]
  );

  const settingsEditorQuickValues = useMemo(() => buildSettingsEditorQuickValues(settingsEditor), [settingsEditor]);

  const setExploreMode = (mode) => {
    updatePlannerPreview((prev) => ({
      ...prev,
      mode: mode === 'planner' ? 'planner' : 'map',
    }));
  };

  const clearPlannerRouteFocus = useCallback(
    ({ restoreAllRoutes = false } = {}) => {
      setSelectedPoiId(null);
      enterExploreMapOverview();
      updatePlannerPreview((prev) => ({
        ...prev,
        selectedRouteId: null,
        visibleFilters: restoreAllRoutes ? ROUTE_TYPE_FILTER_IDS : sanitizeMapVisibleFilters(prev.visibleFilters),
      }));
    },
    [enterExploreMapOverview, updatePlannerPreview]
  );

  const dismissSearchKeyboard = useCallback(() => {
    exploreSearchInputRef.current?.blur?.();
    Keyboard.dismiss();
  }, []);

  const animateSheetProgress = useCallback((animatedValue, progressRef, targetValue) => {
    const resolvedValue = typeof targetValue === 'number' ? targetValue : targetValue ? 1 : 0;
    animatedValue.stopAnimation((currentValue = progressRef.current) => {
      progressRef.current = currentValue;

      if (!settings.cinematicMotion) {
        animatedValue.setValue(resolvedValue);
        progressRef.current = resolvedValue;
        return;
      }

      Animated.timing(animatedValue, {
        toValue: resolvedValue,
        duration: SHEET_ANIMATION_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) {
          progressRef.current = resolvedValue;
        }
      });
    });
  }, [settings.cinematicMotion]);

  const animateMapTelemetrySheet = useCallback(
    (targetValue) => animateSheetProgress(mapTelemetrySheetProgress, telemetrySheetProgressRef, targetValue),
    [animateSheetProgress, mapTelemetrySheetProgress]
  );

  const animatePlannerSheet = useCallback(
    (targetValue) => animateSheetProgress(plannerSheetProgress, plannerSheetProgressRef, targetValue),
    [animateSheetProgress, plannerSheetProgress]
  );

  const animateDriveSheet = useCallback(
    (targetValue) => animateSheetProgress(driveSheetProgress, driveSheetProgressRef, targetValue),
    [animateSheetProgress, driveSheetProgress]
  );

  const beginSheetGesture = useCallback(
    ({ tapLockUntilRef, gestureActiveRef, setGestureActive, animatedValue, progressRef, gestureStartRef }) => {
      tapLockUntilRef.current = Date.now() + 180;
      gestureActiveRef.current = true;
      setGestureActive(true);

      const fallbackValue = progressRef.current;
      gestureStartRef.current = fallbackValue;
      animatedValue.stopAnimation((currentValue = fallbackValue) => {
        if (!gestureActiveRef.current) return;
        progressRef.current = currentValue;
        gestureStartRef.current = currentValue;
      });
    },
    []
  );

  const endSheetGesture = useCallback(({ gestureActiveRef, setGestureActive }) => {
    if (!gestureActiveRef.current) return;
    gestureActiveRef.current = false;
    setGestureActive(false);
  }, []);

  const shouldCaptureTelemetrySheetGesture = useCallback(
    (_, gestureState) =>
      shouldCaptureSheetGesture({
        gestureState,
        currentProgress: telemetrySheetProgressRef.current,
        snapPoints: MAP_TELEMETRY_SHEET_SNAP_POINTS,
        scrollOffset: telemetrySheetScrollOffsetRef.current,
      }),
    []
  );

  const shouldCapturePlannerSheetGesture = useCallback(
    (_, gestureState) =>
      shouldCaptureSheetGesture({
        gestureState,
        currentProgress: plannerSheetProgressRef.current,
        snapPoints: PLANNER_SHEET_SNAP_POINTS,
        scrollOffset: plannerSheetScrollOffsetRef.current,
      }),
    []
  );

  const shouldCaptureDriveSheetGesture = useCallback(
    (_, gestureState) =>
      shouldCaptureSheetGesture({
        gestureState,
        currentProgress: driveSheetProgressRef.current,
        snapPoints: DRIVE_SHEET_SNAP_POINTS,
        scrollOffset: driveSheetScrollOffsetRef.current,
      }),
    []
  );

  const telemetrySheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: shouldCaptureTelemetrySheetGesture,
        onMoveShouldSetPanResponderCapture: shouldCaptureTelemetrySheetGesture,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          beginSheetGesture({
            tapLockUntilRef: telemetrySheetTapLockUntilRef,
            gestureActiveRef: telemetrySheetGestureActiveRef,
            setGestureActive: setTelemetrySheetGestureActive,
            animatedValue: mapTelemetrySheetProgress,
            progressRef: telemetrySheetProgressRef,
            gestureStartRef: telemetrySheetGestureStartRef,
          });
        },
        onPanResponderMove: (_, gestureState) => {
          const nextProgress = clampNumber(
            telemetrySheetGestureStartRef.current - gestureState.dy / MAP_TELEMETRY_SHEET_TRAVEL,
            MAP_TELEMETRY_SHEET_SNAP_POINTS[0] ?? 0,
            MAP_TELEMETRY_SHEET_SNAP_POINTS[MAP_TELEMETRY_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          telemetrySheetProgressRef.current = nextProgress;
          mapTelemetrySheetProgress.setValue(nextProgress);
        },
        onPanResponderRelease: (_, gestureState) => {
          const projectedProgress = clampNumber(
            telemetrySheetGestureStartRef.current -
              (gestureState.dy + gestureState.vy * SHEET_RELEASE_VELOCITY_MULTIPLIER) / MAP_TELEMETRY_SHEET_TRAVEL,
            MAP_TELEMETRY_SHEET_SNAP_POINTS[0] ?? 0,
            MAP_TELEMETRY_SHEET_SNAP_POINTS[MAP_TELEMETRY_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          telemetrySheetTapLockUntilRef.current = Date.now() + 180;
          const nextSnapPoint = getSheetReleaseSnapPoint(
            telemetrySheetGestureStartRef.current,
            projectedProgress,
            gestureState,
            MAP_TELEMETRY_SHEET_SNAP_POINTS
          );
          endSheetGesture({
            gestureActiveRef: telemetrySheetGestureActiveRef,
            setGestureActive: setTelemetrySheetGestureActive,
          });
          animateMapTelemetrySheet(nextSnapPoint);
        },
        onPanResponderTerminate: () => {
          const nextSnapPoint = getClosestSnapPoint(telemetrySheetProgressRef.current, MAP_TELEMETRY_SHEET_SNAP_POINTS);
          endSheetGesture({
            gestureActiveRef: telemetrySheetGestureActiveRef,
            setGestureActive: setTelemetrySheetGestureActive,
          });
          animateMapTelemetrySheet(nextSnapPoint);
        },
      }),
    [animateMapTelemetrySheet, beginSheetGesture, endSheetGesture, shouldCaptureTelemetrySheetGesture]
  );

  const plannerSheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: shouldCapturePlannerSheetGesture,
        onMoveShouldSetPanResponderCapture: shouldCapturePlannerSheetGesture,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          beginSheetGesture({
            tapLockUntilRef: plannerSheetTapLockUntilRef,
            gestureActiveRef: plannerSheetGestureActiveRef,
            setGestureActive: setPlannerSheetGestureActive,
            animatedValue: plannerSheetProgress,
            progressRef: plannerSheetProgressRef,
            gestureStartRef: plannerSheetGestureStartRef,
          });
        },
        onPanResponderMove: (_, gestureState) => {
          const nextProgress = clampNumber(
            plannerSheetGestureStartRef.current - gestureState.dy / PLANNER_SHEET_TRAVEL,
            PLANNER_SHEET_SNAP_POINTS[0] ?? 0,
            PLANNER_SHEET_SNAP_POINTS[PLANNER_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          plannerSheetProgressRef.current = nextProgress;
          plannerSheetProgress.setValue(nextProgress);
        },
        onPanResponderRelease: (_, gestureState) => {
          const projectedProgress = clampNumber(
            plannerSheetGestureStartRef.current -
              (gestureState.dy + gestureState.vy * SHEET_RELEASE_VELOCITY_MULTIPLIER) / PLANNER_SHEET_TRAVEL,
            PLANNER_SHEET_SNAP_POINTS[0] ?? 0,
            PLANNER_SHEET_SNAP_POINTS[PLANNER_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          plannerSheetTapLockUntilRef.current = Date.now() + 180;
          const nextSnapPoint = getSheetReleaseSnapPoint(
            plannerSheetGestureStartRef.current,
            projectedProgress,
            gestureState,
            PLANNER_SHEET_SNAP_POINTS
          );
          if (plannerPreviewRef.current.selectedRouteId && nextSnapPoint <= (PLANNER_SHEET_SNAP_POINTS[0] ?? 0)) {
            clearPlannerRouteFocus();
          }
          endSheetGesture({
            gestureActiveRef: plannerSheetGestureActiveRef,
            setGestureActive: setPlannerSheetGestureActive,
          });
          animatePlannerSheet(nextSnapPoint);
        },
        onPanResponderTerminate: () => {
          const nextSnapPoint = getClosestSnapPoint(plannerSheetProgressRef.current, PLANNER_SHEET_SNAP_POINTS);
          if (plannerPreviewRef.current.selectedRouteId && nextSnapPoint <= (PLANNER_SHEET_SNAP_POINTS[0] ?? 0)) {
            clearPlannerRouteFocus();
          }
          endSheetGesture({
            gestureActiveRef: plannerSheetGestureActiveRef,
            setGestureActive: setPlannerSheetGestureActive,
          });
          animatePlannerSheet(nextSnapPoint);
        },
      }),
    [animatePlannerSheet, beginSheetGesture, clearPlannerRouteFocus, endSheetGesture, shouldCapturePlannerSheetGesture]
  );

  const driveSheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponder: shouldCaptureDriveSheetGesture,
        onMoveShouldSetPanResponderCapture: shouldCaptureDriveSheetGesture,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: () => {
          beginSheetGesture({
            tapLockUntilRef: driveSheetTapLockUntilRef,
            gestureActiveRef: driveSheetGestureActiveRef,
            setGestureActive: setDriveSheetGestureActive,
            animatedValue: driveSheetProgress,
            progressRef: driveSheetProgressRef,
            gestureStartRef: driveSheetGestureStartRef,
          });
        },
        onPanResponderMove: (_, gestureState) => {
          const nextProgress = clampNumber(
            driveSheetGestureStartRef.current - gestureState.dy / DRIVE_SHEET_TRAVEL,
            DRIVE_SHEET_SNAP_POINTS[0] ?? 0,
            DRIVE_SHEET_SNAP_POINTS[DRIVE_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          driveSheetProgressRef.current = nextProgress;
          driveSheetProgress.setValue(nextProgress);
        },
        onPanResponderRelease: (_, gestureState) => {
          const projectedProgress = clampNumber(
            driveSheetGestureStartRef.current -
              (gestureState.dy + gestureState.vy * SHEET_RELEASE_VELOCITY_MULTIPLIER) / DRIVE_SHEET_TRAVEL,
            DRIVE_SHEET_SNAP_POINTS[0] ?? 0,
            DRIVE_SHEET_SNAP_POINTS[DRIVE_SHEET_SNAP_POINTS.length - 1] ?? 1
          );
          driveSheetTapLockUntilRef.current = Date.now() + 180;
          const nextSnapPoint = getSheetReleaseSnapPoint(
            driveSheetGestureStartRef.current,
            projectedProgress,
            gestureState,
            DRIVE_SHEET_SNAP_POINTS
          );
          endSheetGesture({
            gestureActiveRef: driveSheetGestureActiveRef,
            setGestureActive: setDriveSheetGestureActive,
          });
          animateDriveSheet(nextSnapPoint);
        },
        onPanResponderTerminate: () => {
          const nextSnapPoint = getClosestSnapPoint(driveSheetProgressRef.current, DRIVE_SHEET_SNAP_POINTS);
          endSheetGesture({
            gestureActiveRef: driveSheetGestureActiveRef,
            setGestureActive: setDriveSheetGestureActive,
          });
          animateDriveSheet(nextSnapPoint);
        },
      }),
    [animateDriveSheet, beginSheetGesture, endSheetGesture, shouldCaptureDriveSheetGesture]
  );

  const createFreeDriveSession = useCallback(
    (tracking = passiveTrackingRef.current || {}) => {
      const startedAt = Number(tracking?.updatedAt || Date.now());
      const startCoordinate = isValidCoordinate(tracking?.location) ? tracking.location : null;
      const sessionId = `free-${startedAt}`;
      const freeRouteSnapshot = {
        id: `free-drive-${startedAt}`,
        name: 'Free Drive',
        region: 'Live tracking',
        color: favoriteRoute?.color || '#22d3ee',
        roadType: 'Live telemetry',
        type: 'free',
        routeType: 'free',
        miles: 0,
        minutes: 0,
        distanceMiles: 0,
        estimatedDuration: 0,
        polylineCoordinates: startCoordinate ? [startCoordinate] : [],
        startCoordinate,
        endCoordinate: startCoordinate,
        waypointCoordinates: [],
        isTemporary: true,
      };

      return {
        id: sessionId,
        routeId: null,
        mode: 'free',
        startedAt,
        startSessionMiles: Number(tracking?.sessionMiles || 0),
        startSessionMinutes: Number(tracking?.sessionMinutes || 0),
        startWeeklyScore: safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0,
        startStreak: streak,
        startTerritoryProgress: achievementStats?.uniqueExplorationAreas || 0,
        routeSnapshot: freeRouteSnapshot,
        renderRouteSnapshot: freeRouteSnapshot,
        destination: null,
        destinationCoordinate: startCoordinate,
        routeTargets: startCoordinate ? [startCoordinate] : [],
        directions: null,
        renderDirections: null,
        routeAlternatives: [],
        selectedAlternativeIndex: 0,
        navigation: null,
        guidanceMuted: false,
        rerouting: false,
        lastRerouteAt: null,
        lastRefreshAt: startedAt,
        hasMovementDetected: false,
        lastMovementAt: null,
      };
    },
    [achievementStats?.uniqueExplorationAreas, favoriteRoute?.color, safeWeeklyDriverScore, streak]
  );

  const resetPassiveTrackingSession = () => {
    const resetTimestamp = Date.now();
    passiveSessionStartRef.current = resetTimestamp;
    previousTrackedCoordinateRef.current = passiveTracking.location;
    previousTrackedTimestampRef.current = passiveTracking.updatedAt || resetTimestamp;
    recentSpeedSamplesRef.current = [];
    movingSampleStreakRef.current = 0;
    stationarySampleStreakRef.current = 0;
    setPassiveTracking((prev) => ({
      ...prev,
      sessionMiles: 0,
      sessionMinutes: 0,
      maxSpeedMph: 0,
    }));
  };

  const restoreCleanUserState = ({ markDirty = false } = {}) => {
    updateUserProgress(DEFAULT_USER_PROGRESS, { markDirty: false });
    achievementStoreRef.current = DEFAULT_ACHIEVEMENT_STORE;
    setAchievementStore(DEFAULT_ACHIEVEMENT_STORE);
    placeSearchStoreRef.current = DEFAULT_PLACE_SEARCH_STORE;
    setPlaceSearchStore(DEFAULT_PLACE_SEARCH_STORE);
    poiStoreRef.current = DEFAULT_POI_STORE;
    setPoiStore(DEFAULT_POI_STORE);
    savedDestinationsStoreRef.current = DEFAULT_SAVED_DESTINATIONS_STORE;
    setSavedDestinationsStore(DEFAULT_SAVED_DESTINATIONS_STORE);
    customRoutesStoreRef.current = DEFAULT_CUSTOM_ROUTES_STORE;
    setCustomRoutesStore(DEFAULT_CUSTOM_ROUTES_STORE);
    weeklyDriverScoreStoreRef.current = DEFAULT_WEEKLY_DRIVER_SCORE_STORE;
    setWeeklyDriverScoreStore(DEFAULT_WEEKLY_DRIVER_SCORE_STORE);
    recentSearchesStoreRef.current = DEFAULT_RECENT_SEARCHES_STORE;
    setRecentSearchesStore(DEFAULT_RECENT_SEARCHES_STORE);
    updatePlannerPreview(DEFAULT_PLANNER_PREVIEW, { markDirty: false });
    updateRouteLibraryState(DEFAULT_ROUTE_LIBRARY_STATE, { markDirty: false });
    setActiveRouteSession(null);
    setFreeDriveSession(null);
    setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
    setSelectedPoiId(null);
    setSelectedDestination(null);
    setSearchQuery('');
    setSearchResults([]);
    setCustomRouteNameDraft('');
    setCustomRouteNotesDraft('');
    setShowCustomRouteSave(false);
    resetPassiveTrackingSession();
    if (markDirty) {
      markLocalMutation({
        preferenceKeys: ['demoMode'],
      });
    } else {
      syncMetadataRef.current = DEFAULT_SYNC_METADATA;
      setSyncMetadata(DEFAULT_SYNC_METADATA);
    }
  };

  const stopActiveDriveBackgroundTracking = useCallback(async () => {
    try {
      const isRunning = await Location.hasStartedLocationUpdatesAsync(ACTIVE_DRIVE_BACKGROUND_TASK);
      if (isRunning) {
        await Location.stopLocationUpdatesAsync(ACTIVE_DRIVE_BACKGROUND_TASK);
      }
    } catch (error) {
      return false;
    }
    return true;
  }, []);

  const startActiveDriveBackgroundTracking = useCallback(async () => {
    try {
      const isRunning = await Location.hasStartedLocationUpdatesAsync(ACTIVE_DRIVE_BACKGROUND_TASK);
      if (isRunning) return true;

      await Location.startLocationUpdatesAsync(ACTIVE_DRIVE_BACKGROUND_TASK, {
        accuracy: Location.Accuracy.BestForNavigation,
        activityType: Location.ActivityType.AutomotiveNavigation,
        distanceInterval: ACTIVE_DRIVE_BACKGROUND_DISTANCE_INTERVAL,
        timeInterval: ACTIVE_DRIVE_BACKGROUND_TIME_INTERVAL_MS,
        deferredUpdatesDistance: ACTIVE_DRIVE_BACKGROUND_DEFERRED_DISTANCE_METERS,
        deferredUpdatesInterval: ACTIVE_DRIVE_BACKGROUND_DEFERRED_INTERVAL_MS,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Builder Drive tracking active',
          notificationBody: 'Builder Drive is keeping your drive session live in the background.',
          notificationColor: '#22d3ee',
        },
      });
      return true;
    } catch (error) {
      return false;
    }
  }, []);

  const ensureDriveTrackingPermissions = useCallback(async () => {
    try {
      let foregroundStatus = (await Location.getForegroundPermissionsAsync()).status;
      if (foregroundStatus !== 'granted') {
        foregroundStatus = (await Location.requestForegroundPermissionsAsync()).status;
      }

      setLocationPermissionStatus(foregroundStatus);
      if (foregroundStatus !== 'granted') {
        return {
          foregroundGranted: false,
          backgroundGranted: false,
        };
      }

      let backgroundStatus = (await Location.getBackgroundPermissionsAsync()).status;
      if (backgroundStatus !== 'granted') {
        backgroundStatus = (await Location.requestBackgroundPermissionsAsync()).status;
      }

      return {
        foregroundGranted: true,
        backgroundGranted: backgroundStatus === 'granted',
      };
    } catch (error) {
      return {
        foregroundGranted: false,
        backgroundGranted: false,
      };
    }
  }, []);

  const persistActiveDriveSessionNow = useCallback(async ({ session, tracking, status, clear = false } = {}) => {
    if (clear || !session) {
      persistedDriveSnapshotRef.current = null;
      await clearPersistedDriveSession();
      return null;
    }

    const nextSnapshot = mergeForegroundStateIntoPersistedDrive(persistedDriveSnapshotRef.current, {
      session,
      tracking,
      status,
    });
    persistedDriveSnapshotRef.current = nextSnapshot;
    await savePersistedDriveSession(nextSnapshot);
    return nextSnapshot;
  }, []);

  const ingestQueuedCompletedDrives = useCallback(async () => {
    const queuedDrives = await loadQueuedCompletedDrives();
    if (!queuedDrives.length) return [];

    updateUserProgress((prev) => ({
      ...prev,
      drives: [...queuedDrives, ...(prev.drives || []).filter((drive) => !queuedDrives.some((queued) => queued.id === drive.id))],
      recentlyViewedRouteIds: queuedDrives.reduce(
        (accumulator, drive) => (drive.routeId ? upsertRecentId(accumulator, drive.routeId, 8) : accumulator),
        prev.recentlyViewedRouteIds || []
      ),
    }));

    await clearQueuedCompletedDrives();
    return queuedDrives;
  }, []);

  const restorePersistedDriveState = useCallback(
    async ({ promoteDriveMode = false } = {}) => {
      await ingestQueuedCompletedDrives();

      const restoredSnapshot = normalizePersistedDriveSession(await loadPersistedDriveSession());
      persistedDriveSnapshotRef.current = restoredSnapshot;

      if (restoredSnapshot?.status === DRIVE_SESSION_STATES.ENDED) {
        await queueCompletedDriveFromPersistedSession(restoredSnapshot);
        await clearPersistedDriveSession();
        persistedDriveSnapshotRef.current = null;
        await ingestQueuedCompletedDrives();
        setActiveRouteSession(null);
        setFreeDriveSession(null);
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        return null;
      }

      if (!restoredSnapshot?.session) {
        if (activeRouteSessionRef.current) {
          setActiveRouteSession(null);
        }
        if (freeDriveSessionRef.current) {
          setFreeDriveSession(null);
        }
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        return null;
      }

      const restoredSession = restoreNavigationSessionFromPersistedSession(restoredSnapshot);
      const restoredTracking = restorePassiveTrackingFromPersistedSession(restoredSnapshot);
      const restoredStatus =
        restoredSnapshot.status || (restoredTracking?.isMoving ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED);
      const isRestoredFreeDriveSession = restoredSession?.mode === 'free';

      setActiveRouteSession(isRestoredFreeDriveSession ? null : restoredSession);
      setFreeDriveSession(isRestoredFreeDriveSession ? restoredSession : null);
      setDriveSessionState(restoredStatus);
      setPassiveTracking((prev) => ({
        ...prev,
        ...restoredTracking,
      }));

      if (!isRestoredFreeDriveSession && (promoteDriveMode || screen === 'driveMode')) {
        setScreen('driveMode');
      }

      return restoredSnapshot;
    },
    [ingestQueuedCompletedDrives, screen]
  );

  useEffect(() => {
    if (!hasSupabaseBackendConfig || !supabase) {
      setAuthReady(true);
      return undefined;
    }

    let isMounted = true;

    const applySession = (session) => {
      if (!isMounted) return;
      setAuthSession(session || null);
      setAccountProfile(buildAccountProfile(session?.user || null, null));
      setAuthReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          setAuthError(error.message || 'Unable to restore your Builder Drive session yet.');
        }
        applySession(data?.session || null);
      })
      .catch((error) => {
        if (!isMounted) return;
        setAuthError(error?.message || 'Unable to restore your Builder Drive session yet.');
        applySession(null);
      });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      applySession(session || null);

      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('forgotPassword');
        setAuthMessage('Password recovery is ready. Follow the reset link from your email to finish updating your password.');
      }

      if (session?.user) {
        setAuthError('');
      }
    });

    authSubscriptionRef.current = data?.subscription || null;

    return () => {
      isMounted = false;
      authSubscriptionRef.current?.unsubscribe?.();
      authSubscriptionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!authReady || authUser) return;
    if (!loadedCloudUserIdRef.current) return;

    loadedCloudUserIdRef.current = null;
    loadingCloudUserIdRef.current = null;
    lastCloudSyncSignatureRef.current = '';
    isApplyingCloudStateRef.current = false;
    if (cloudRetryTimeoutRef.current) {
      clearTimeout(cloudRetryTimeoutRef.current);
      cloudRetryTimeoutRef.current = null;
    }
    setCloudReady(false);
    setCloudLoading(false);
    setCloudSyncState('idle');
    setSyncMetadata(DEFAULT_SYNC_METADATA);
    setAccountProfile(DEFAULT_ACCOUNT_PROFILE);
    setAppPreferences(DEFAULT_APP_PREFERENCES);
    setShowProfile(false);
    setShowSettings(false);
    restoreCleanUserState();
    setScreen(normalizeScreenKey(DEFAULT_APP_PREFERENCES.defaultLandingTab));
  }, [authReady, authUser, cloudRetryTimeoutRef]);

  useEffect(() => {
    if (!hydrated || !authReady || !authUser?.id) return;
    if (loadedCloudUserIdRef.current === authUser.id) return;
    if (loadingCloudUserIdRef.current === authUser.id) return;

    let isActive = true;
    const localStateSnapshot = {
      appPreferences,
      userProgress,
      achievementStore,
      placeSearchStore,
      savedDestinationsStore,
      customRoutesStore,
      weeklyDriverScoreStore,
      recentSearchesStore,
      plannerPreview,
      routeLibraryState,
    };
    loadingCloudUserIdRef.current = authUser.id;
    isApplyingCloudStateRef.current = true;
    setCloudLoading(true);
    setCloudReady(false);
    setCloudSyncState('idle');

    const applyCloudState = (cloudState, user) => {
      const nextPreferences = {
        ...DEFAULT_APP_PREFERENCES,
        ...(cloudState.appPreferences || {}),
      };
      const nextUserProgress = {
        ...DEFAULT_USER_PROGRESS,
        ...(cloudState.userProgress || {}),
        recentStartupRouteIds: uniqueArray([
          ...(localStateSnapshot.userProgress?.recentStartupRouteIds || []),
          ...(cloudState.userProgress?.recentStartupRouteIds || []),
        ]).slice(0, STARTUP_ROUTE_HISTORY_LIMIT),
      };
      const nextAchievementStore = {
        ...DEFAULT_ACHIEVEMENT_STORE,
        ...(cloudState.achievementStore || {}),
      };
      const nextPlaceSearchStore = {
        ...DEFAULT_PLACE_SEARCH_STORE,
        ...(cloudState.placeSearchStore || {}),
        sessionToken: createSearchSessionToken(),
        selectedPlaceId: null,
        selectedPlaceSource: null,
        nearbyCategory: null,
        lastQuery: '',
        lastResolvedAt: null,
      };
      const nextPlannerPreview = {
        ...DEFAULT_PLANNER_PREVIEW,
        ...(cloudState.plannerPreview || {}),
        selectedRouteId: null,
        mode: cloudState.plannerPreview?.mode === 'planner' ? 'planner' : DEFAULT_PLANNER_PREVIEW.mode,
      };
      const nextRouteLibraryState = {
        ...DEFAULT_ROUTE_LIBRARY_STATE,
        ...(cloudState.routeLibraryState || {}),
      };
      const nextSavedDestinationsStore = {
        ...DEFAULT_SAVED_DESTINATIONS_STORE,
        ...(cloudState.savedDestinationsStore || {}),
      };
      const nextCustomRoutesStore = {
        ...DEFAULT_CUSTOM_ROUTES_STORE,
        ...(cloudState.customRoutesStore || {}),
        activeRecording: null,
      };
      const nextWeeklyDriverScoreStore = {
        ...DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
        ...(cloudState.weeklyDriverScoreStore || {}),
      };
      const nextRecentSearchesStore = {
        ...DEFAULT_RECENT_SEARCHES_STORE,
        ...(cloudState.recentSearchesStore || {}),
      };
      const nextLandingScreen = normalizeScreenKey(nextPreferences.defaultLandingTab);
      appPreferencesRef.current = nextPreferences;
      userProgressRef.current = nextUserProgress;
      achievementStoreRef.current = nextAchievementStore;
      placeSearchStoreRef.current = nextPlaceSearchStore;
      poiStoreRef.current = DEFAULT_POI_STORE;
      savedDestinationsStoreRef.current = nextSavedDestinationsStore;
      customRoutesStoreRef.current = nextCustomRoutesStore;
      weeklyDriverScoreStoreRef.current = nextWeeklyDriverScoreStore;
      recentSearchesStoreRef.current = nextRecentSearchesStore;
      plannerPreviewRef.current = nextPlannerPreview;
      routeLibraryStateRef.current = nextRouteLibraryState;

      setAccountProfile(buildAccountProfile(user, cloudState.profile));
      setAppPreferences(nextPreferences);
      setUserProgress(nextUserProgress);
      setAchievementStore(nextAchievementStore);
      setPlaceSearchStore(nextPlaceSearchStore);
      setPoiStore(DEFAULT_POI_STORE);
      setSavedDestinationsStore(nextSavedDestinationsStore);
      setCustomRoutesStore(nextCustomRoutesStore);
      setWeeklyDriverScoreStore(nextWeeklyDriverScoreStore);
      setRecentSearchesStore(nextRecentSearchesStore);
      setPlannerPreview(nextPlannerPreview);
      setRouteLibraryState(nextRouteLibraryState);
      setActiveRouteSession(null);
      setFreeDriveSession(null);
      setSelectedPoiId(null);
      setSelectedDestination(null);
      setSearchQuery('');
      setSearchResults([]);
      setCustomRouteNameDraft('');
      setCustomRouteNotesDraft('');
      setShowCustomRouteSave(false);
      setRouteDetailOrigin('routes');
      setScreen(TAB_SCREENS.includes(nextLandingScreen) ? nextLandingScreen : 'home');
    };

    const loadCloudState = async () => {
      try {
        await ensureUserProfile(authUser);
        const cloudState = await loadCloudAppState(authUser.id);
        if (!isActive) return;
        const usedLocalPreservation = !cloudState.syncMeta?.hasRemoteData && hasMeaningfulLocalState(localStateSnapshot);
        const shouldBackfillCloudBackup =
          !cloudState.syncMeta?.hasCloudBackup ||
          (cloudState.syncMeta?.backupVersion || 0) < CLOUD_BACKUP_VERSION;
        const mergedCloudState = mergeCloudStateWithLocalState(cloudState, localStateSnapshot, syncMetadata);
        applyCloudState(mergedCloudState, authUser);
        setSyncMetadata((prev) => {
          const nextSyncMetadata = prev.pendingCloudSync
            ? {
                ...prev,
                pendingCloudSync: prev.pendingCloudSync || shouldBackfillCloudBackup,
                lastLocalMutationAt:
                  prev.lastLocalMutationAt || (shouldBackfillCloudBackup ? new Date().toISOString() : prev.lastLocalMutationAt),
                cloudBackupVersion: cloudState.syncMeta?.backupVersion || 0,
                cloudDataPresent: Boolean(cloudState.syncMeta?.hasRemoteData),
                lastRestoreSource: usedLocalPreservation
                  ? 'local-preserved'
                  : cloudState.syncMeta?.hasCloudBackup
                    ? 'cloud-backup'
                    : 'cloud',
              }
            : {
                ...prev,
                pendingCloudSync: shouldBackfillCloudBackup,
                lastLocalMutationAt: shouldBackfillCloudBackup ? new Date().toISOString() : prev.lastLocalMutationAt,
                lastSuccessfulCloudSyncAt:
                  cloudState.syncMeta?.backedUpAt ||
                  cloudState.syncMeta?.preferencesUpdatedAt ||
                  new Date().toISOString(),
                lastSyncError: null,
                retryCount: 0,
                dirtyPreferenceKeys: [],
                cloudBackupVersion: cloudState.syncMeta?.backupVersion || 0,
                cloudDataPresent: Boolean(cloudState.syncMeta?.hasRemoteData),
                lastRestoreSource: usedLocalPreservation
                  ? 'local-preserved'
                  : cloudState.syncMeta?.hasCloudBackup
                    ? 'cloud-backup'
                    : 'cloud',
              };
          syncMetadataRef.current = nextSyncMetadata;
          return nextSyncMetadata;
        });
        if (shouldBackfillCloudBackup) {
          setCloudSyncState('pending');
        }
        setAuthMessage('');
      } catch (error) {
        if (!isActive) return;
        setAuthMessage('Signed in. Working from locally saved Builder Drive data while cloud sync reconnects.');
        setCloudSyncState('error');
        setSyncMetadata((prev) => {
          const nextSyncMetadata = {
            ...prev,
            pendingCloudSync: prev.pendingCloudSync || Boolean(prev.lastLocalMutationAt),
            lastSyncError: sanitizeCloudErrorMessage(error, { phase: 'restore' }),
            lastRestoreSource: 'local-fallback',
          };
          syncMetadataRef.current = nextSyncMetadata;
          return nextSyncMetadata;
        });
      } finally {
        if (!isActive) return;
        loadedCloudUserIdRef.current = authUser.id;
        loadingCloudUserIdRef.current = null;
        lastCloudSyncSignatureRef.current = '';
        isApplyingCloudStateRef.current = false;
        setCloudLoading(false);
        setCloudReady(true);
      }
    };

    loadCloudState();

    return () => {
      isActive = false;
      if (loadingCloudUserIdRef.current === authUser?.id) {
        loadingCloudUserIdRef.current = null;
      }
    };
  }, [
    authReady,
    authUser?.id,
    hydrated,
  ]);

  useEffect(() => {
    if (!appBootReady) return;
    restorePersistedDriveState({ promoteDriveMode: true }).catch(() => undefined);
  }, [appBootReady, restorePersistedDriveState]);

  useEffect(() => {
    if (!appBootReady || appLifecycleState !== 'active') return;
    restorePersistedDriveState({ promoteDriveMode: Boolean(activeRouteSessionRef.current) || screen === 'driveMode' }).catch(() => undefined);
  }, [activeRouteSession?.id, appBootReady, appLifecycleState, restorePersistedDriveState, screen]);

  useEffect(() => {
    if (!hydrated || !appBootReady) return undefined;

    if (persistedDriveSyncTimeoutRef.current) {
      clearTimeout(persistedDriveSyncTimeoutRef.current);
      persistedDriveSyncTimeoutRef.current = null;
    }

    const persistedDriveSession = activeRouteSession || freeDriveSession;

    if (!persistedDriveSession) {
      if (driveSessionState === DRIVE_SESSION_STATES.IDLE) {
        persistActiveDriveSessionNow({ clear: true }).catch(() => undefined);
      }
      return undefined;
    }

    persistedDriveSyncTimeoutRef.current = setTimeout(() => {
      persistActiveDriveSessionNow({
        session: persistedDriveSession,
        tracking: passiveTracking,
        status: driveSessionState,
      }).catch(() => undefined);
    }, 180);

    return () => {
      if (persistedDriveSyncTimeoutRef.current) {
        clearTimeout(persistedDriveSyncTimeoutRef.current);
        persistedDriveSyncTimeoutRef.current = null;
      }
    };
  }, [
    activeRouteSession,
    freeDriveSession,
    appBootReady,
    driveSessionState,
    hydrated,
    passiveTracking.accuracy,
    passiveTracking.hasFix,
    passiveTracking.heading,
    passiveTracking.headingLabel,
    passiveTracking.isMoving,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    passiveTracking.maxSpeedMph,
    passiveTracking.movementStatus,
    passiveTracking.sessionMiles,
    passiveTracking.sessionMinutes,
    passiveTracking.speedMph,
    passiveTracking.updatedAt,
    persistActiveDriveSessionNow,
  ]);

  useEffect(() => {
    if (!appBootReady) return undefined;

    const shouldKeepBackgroundTracking =
      (Boolean(activeRouteSession) &&
        [DRIVE_SESSION_STATES.PREPARING, DRIVE_SESSION_STATES.ACTIVE, DRIVE_SESSION_STATES.PAUSED].includes(driveSessionState)) ||
      (Boolean(freeDriveSession) &&
        !activeRouteSession &&
        appLifecycleState !== 'active' &&
        [DRIVE_SESSION_STATES.IDLE, DRIVE_SESSION_STATES.ACTIVE, DRIVE_SESSION_STATES.PAUSED].includes(driveSessionState));

    if (!shouldKeepBackgroundTracking) {
      stopActiveDriveBackgroundTracking().catch(() => undefined);
      return undefined;
    }

    let isActive = true;
    Location.getBackgroundPermissionsAsync()
      .then(({ status }) => {
        if (!isActive) return;
        if (status === 'granted') {
          startActiveDriveBackgroundTracking().catch(() => undefined);
          return;
        }
        stopActiveDriveBackgroundTracking().catch(() => undefined);
      })
      .catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [
    activeRouteSession?.id,
    freeDriveSession?.id,
    appBootReady,
    appLifecycleState,
    driveSessionState,
    startActiveDriveBackgroundTracking,
    stopActiveDriveBackgroundTracking,
  ]);

  const openActiveDriveFromDeepLink = useCallback(async () => {
    pendingDriveDeepLinkRef.current = false;
    const restoredSnapshot = await restorePersistedDriveState({ promoteDriveMode: true });
    if (restoredSnapshot?.session || activeRouteSessionRef.current) {
      setScreen('driveMode');
      return true;
    }
    return false;
  }, [restorePersistedDriveState]);

  const handleIncomingAppUrl = useCallback(
    async (incomingUrl) => {
      if (!incomingUrl) return false;

      try {
        const parsedUrl = new URL(incomingUrl);
        const normalizedPath = `${parsedUrl.host || ''}${parsedUrl.pathname || ''}`.replace(/^\/+/, '');
        const isDriveActivityLink =
          incomingUrl.startsWith(DRIVE_LIVE_ACTIVITY_DEEP_LINK_PREFIX) ||
          normalizedPath.startsWith('drive/active');

        if (!isDriveActivityLink) return false;

        if (!showMainApp || !appBootReady || showSplash) {
          pendingDriveDeepLinkRef.current = true;
          return true;
        }

        return await openActiveDriveFromDeepLink();
      } catch (error) {
        return false;
      }
    },
    [appBootReady, openActiveDriveFromDeepLink, showMainApp, showSplash]
  );

  useEffect(() => {
    Linking.getInitialURL()
      .then((initialUrl) => {
        handleIncomingAppUrl(initialUrl).catch(() => undefined);
      })
      .catch(() => undefined);

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleIncomingAppUrl(url).catch(() => undefined);
    });

    return () => {
      subscription.remove();
    };
  }, [handleIncomingAppUrl]);

  useEffect(() => {
    if (!pendingDriveDeepLinkRef.current || !showMainApp || !appBootReady || showSplash) return;
    openActiveDriveFromDeepLink().catch(() => undefined);
  }, [appBootReady, openActiveDriveFromDeepLink, showMainApp, showSplash]);

  useEffect(() => {
    if (liveActivitySyncTimeoutRef.current) {
      clearTimeout(liveActivitySyncTimeoutRef.current);
      liveActivitySyncTimeoutRef.current = null;
    }

    const shouldShowLiveActivity = Boolean(driveLiveActivityPayload);

    if (!shouldShowLiveActivity) {
      liveActivityStartedRef.current = false;
      liveActivityLastSignatureRef.current = '';
      liveActivityLastUpdateAtRef.current = 0;
      endDriveLiveActivity().catch(() => undefined);
      return undefined;
    }

    const syncLiveActivity = async () => {
      if (liveActivitySupportRef.current === null) {
        liveActivitySupportRef.current = await isDriveLiveActivitySupported();
      }

      if (!liveActivitySupportRef.current) return;

      const signature = JSON.stringify(driveLiveActivityPayload);
      const shouldStart = !liveActivityStartedRef.current;
      const isStateChange = signature !== liveActivityLastSignatureRef.current;

      if (!shouldStart && !isStateChange) return;

      const didSucceed = shouldStart
        ? await startDriveLiveActivity(driveLiveActivityPayload)
        : await updateDriveLiveActivity(driveLiveActivityPayload);

      if (!didSucceed) return;

      liveActivityStartedRef.current = true;
      liveActivityLastSignatureRef.current = signature;
      liveActivityLastUpdateAtRef.current = Date.now();
    };

    const throttleMs =
      driveSessionState === DRIVE_SESSION_STATES.PREPARING ? 1200 : driveSessionState === DRIVE_SESSION_STATES.PAUSED ? 5000 : 12000;
    const msSinceLastUpdate = Date.now() - liveActivityLastUpdateAtRef.current;
    const nextDelay = !liveActivityStartedRef.current ? 0 : Math.max(0, throttleMs - msSinceLastUpdate);

    liveActivitySyncTimeoutRef.current = setTimeout(() => {
      syncLiveActivity().catch(() => undefined);
    }, nextDelay);

    return () => {
      if (liveActivitySyncTimeoutRef.current) {
        clearTimeout(liveActivitySyncTimeoutRef.current);
        liveActivitySyncTimeoutRef.current = null;
      }
    };
  }, [driveLiveActivityPayload, driveSessionState]);

  const openSettings = () => {
    setSettingsReturnContext(showProfile ? 'profile' : 'screen');
    setSettingsPage(SETTINGS_HOME_PAGE_ID);
    setShowProfile(false);
    setShowSettings(true);
  };

  const closeSettings = useCallback(() => {
    if (settingsEditor) {
      closeSettingsEditor();
      return;
    }

    if (settingsPage !== SETTINGS_HOME_PAGE_ID) {
      setSettingsPage(SETTINGS_HOME_PAGE_ID);
      return;
    }

    const shouldReturnToProfile = settingsReturnContext === 'profile';
    setShowSettings(false);
    setSettingsPage(SETTINGS_HOME_PAGE_ID);

    if (shouldReturnToProfile) {
      setShowProfile(true);
    }
  }, [closeSettingsEditor, settingsEditor, settingsPage, settingsReturnContext]);

  const switchAuthMode = (nextMode) => {
    setAuthMode(nextMode);
    setAuthError('');
    setAuthMessage('');
    if (nextMode !== 'confirmEmail') {
      setAuthPendingConfirmationEmail('');
    }
    if (nextMode !== 'signUp') {
      setAuthConfirmPassword('');
    }
    if (nextMode === 'forgotPassword') {
      setAuthPassword('');
      setAuthConfirmPassword('');
    }
  };

  const handleResendConfirmation = async () => {
    if (!supabase) {
      setAuthError('Supabase is not configured yet.');
      return;
    }

    const confirmationEmail = (authPendingConfirmationEmail || authEmail).trim().toLowerCase();
    if (!confirmationEmail) {
      setAuthError('We need your email address before we can resend confirmation.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');
    setAuthMessage('');

    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: confirmationEmail,
      });

      if (error) throw error;

      setAuthMessage(`Confirmation email resent to ${confirmationEmail}.`);
    } catch (error) {
      setAuthError(error?.message || 'Builder Drive could not resend the confirmation email yet.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAuthSubmit = async () => {
    if (!supabase) {
      setAuthError('Supabase is not configured yet.');
      return;
    }

    const normalizedEmail = authEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      setAuthError('Enter the email you want to use for Builder Drive.');
      return;
    }

    if ((authMode === 'signIn' || authMode === 'signUp') && !authPassword) {
      setAuthError('Enter your password to continue.');
      return;
    }

    if (authMode === 'signUp') {
      if (authPassword.length < 8) {
        setAuthError('Use at least 8 characters for your password.');
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setAuthError('Your password confirmation does not match yet.');
        return;
      }
    }

    setAuthLoading(true);
    setAuthError('');
    setAuthMessage('');

    try {
      if (authMode === 'signUp') {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: authPassword,
          options: {
            data: {
              display_name: normalizedEmail.split('@')[0],
            },
          },
        });

        if (error) throw error;

        setAuthPassword('');
        setAuthConfirmPassword('');

        if (data?.session) {
          setAuthMessage('Account created. Restoring your Builder Drive cloud state now.');
        } else {
          setAuthPendingConfirmationEmail(normalizedEmail);
          setAuthMode('confirmEmail');
          setAuthMessage(`We sent a confirmation email to ${normalizedEmail}.`);
        }

        return;
      }

      if (authMode === 'forgotPassword') {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
        if (error) throw error;

        setAuthMode('signIn');
        setAuthMessage('Password reset email sent. Follow the link in your inbox, then sign back in.');
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: authPassword,
      });

      if (error) throw error;

      setAuthPassword('');
      setAuthConfirmPassword('');
    } catch (error) {
      setAuthError(error?.message || 'Builder Drive could not complete that auth request.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;

    setAuthLoading(true);
    setAuthError('');
    setAuthMessage('');
    setShowProfile(false);
    setShowSettings(false);

    try {
      await persistActiveDriveSessionNow({ clear: true });
      await stopActiveDriveBackgroundTracking();
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setAuthMode('signIn');
      setAuthEmail('');
      setAuthPassword('');
      setAuthConfirmPassword('');
    } catch (error) {
      setAuthError(error?.message || 'Unable to sign out right now.');
    } finally {
      setAuthLoading(false);
    }
  };

  const routeCatalog = useMemo(
    () =>
      [...ROUTES, ...(customRoutesStore.routes || [])].map((route) => {
        const anchorPolylineCoordinates = sanitizeCoordinates(route.polylineCoordinates || route.coordinates || []);
        const anchorStartCoordinate = isValidCoordinate(route.startCoordinate) ? route.startCoordinate : anchorPolylineCoordinates[0] || null;
        const anchorEndCoordinate = isValidCoordinate(route.endCoordinate)
          ? route.endCoordinate
          : anchorPolylineCoordinates[anchorPolylineCoordinates.length - 1] || null;
        const anchorWaypointCoordinates = sanitizeCoordinates(route.waypointCoordinates || anchorPolylineCoordinates.slice(1, -1));
        const storedGeometry = routeGeometryStore.byRouteId?.[route.id] || null;
        const verifiedPolylineCoordinates =
          route.type === 'custom'
            ? anchorPolylineCoordinates
            : sanitizeCoordinates(storedGeometry?.status === 'verified' ? storedGeometry.polylineCoordinates : []);
        const hasRenderableGeometry = route.type === 'custom' ? verifiedPolylineCoordinates.length >= 2 : storedGeometry?.status === 'verified' && verifiedPolylineCoordinates.length >= 2;
        const communityPhotos = routePhotoStore.byRouteId[route.id] || [];
        const communityHeroPhoto = communityPhotos[0] || null;
        const metadata = ROUTE_PRESENTATION[route.id] || {};
        const routeDrives = drives.filter((drive) => drive.routeId === route.id);
        const personalBestMinutes = routeDrives.length > 0 ? Math.min(...routeDrives.map((drive) => drive.minutes)) : null;
        const lastDrivenAt = routeDrives[0]?.completedAt || null;
        const routeType = route.routeType || route.type;
        const miles =
          storedGeometry?.status === 'verified' && storedGeometry.distanceMiles > 0
            ? storedGeometry.distanceMiles
            : getRouteDistanceMiles(route);
        const minutes =
          storedGeometry?.status === 'verified' && storedGeometry.estimatedDuration > 0
            ? storedGeometry.estimatedDuration
            : getRouteEstimatedMinutes(route);
        const difficulty = route.difficulty || metadata.difficulty || (routeType === 'custom' ? 'Personal' : 'Moderate');
        const primaryCategory = route.primaryCategory || inferRoutePrimaryCategory(route);
        const driveStyle = route.driveStyle || inferRouteDriveStyle(route, primaryCategory);
        const state = inferRouteState(route);
        const stateLabel = route.stateLabel || (state === 'NV' ? 'Nevada' : 'California');
        const areaLabel =
          route.areaLabel ||
          (String(route.area || '').includes('nevada')
            ? 'Western Nevada'
            : String(route.regionCollection || '').includes('Southern') || String(route.region || '').includes('Southern')
              ? 'Southern California'
              : String(route.regionCollection || '').includes('Central') || String(route.region || '').includes('Central')
                ? 'Central California'
                : 'Northern California');
        const sceneryType = uniqueRouteValues(route.sceneryType || []);
        const lengthCategory = route.lengthCategory || inferRouteLengthCategory(miles, minutes);
        const secondaryCategories = uniqueRouteValues([
          ...(route.secondaryCategories || []),
          lengthCategory,
          difficulty === 'Easy' ? 'Beginner Friendly' : null,
          difficulty === 'Advanced' || difficulty === 'Expert' || difficulty === 'Track' ? 'Advanced / Technical' : null,
          route.routeForm === 'loop' || routeType === 'loop' ? 'Loop' : 'Destination Route',
        ]);
        const categoryKeys = uniqueRouteValues([
          route.primaryCategoryKey || routeKey(primaryCategory),
          ...(route.categoryKeys || []),
          ...secondaryCategories.map(routeKey),
        ]);
        const discoveryTags = uniqueRouteValues([
          ...(route.discoveryTags || []),
          ...(route.scenicTags || []),
          ...sceneryType,
          ...secondaryCategories,
          route.bestSeason,
          route.bestTime,
          driveStyle,
        ]);

        return {
          ...route,
          ...metadata,
          type: routeType,
          miles,
          minutes,
          anchorPolylineCoordinates,
          anchorStartCoordinate,
          anchorEndCoordinate,
          anchorWaypointCoordinates,
          polylineCoordinates: verifiedPolylineCoordinates,
          verifiedPolylineCoordinates,
          geometryStatus: route.type === 'custom' ? 'verified' : storedGeometry?.status || 'missing',
          geometryVerifiedAt: storedGeometry?.verifiedAt || null,
          geometryErrorCode: storedGeometry?.errorCode || null,
          isRouteRenderable: hasRenderableGeometry,
          completed: routeDrives.length,
          completionCount: routeDrives.length,
          personalBestMinutes,
          lastDrivenAt,
          imageUri: communityHeroPhoto?.photoUrl || null,
          communityPhotoUri: communityHeroPhoto?.photoUrl || null,
          communityPhotoCount: communityPhotos.length,
          communityPhotos,
          recommendation:
            route.recommendation ||
            (routeType === 'custom' ? 'Recorded from your own drive path and saved into the Builder Drive library.' : metadata.recommendation),
          difficulty,
          weather: route.weather || metadata.weather || 'Live conditions vary',
          bestTime: route.bestTime || metadata.bestTime || 'Anytime',
          scenicTags:
            route.scenicTags ||
            metadata.scenicTags ||
            (routeType === 'custom' ? ['Recorded', 'Personal', 'Custom'] : ['Scenic', 'Drive']),
          discoveryTags,
          primaryCategory,
          primaryCategoryKey: route.primaryCategoryKey || routeKey(primaryCategory),
          secondaryCategories,
          categoryKeys,
          driveStyle,
          driveStyleKey: route.driveStyleKey || routeKey(driveStyle),
          sceneryType,
          sceneryKeys: uniqueRouteValues((route.sceneryKeys || sceneryType.map(routeKey))),
          state,
          stateLabel,
          areaLabel,
          startCoordinate: anchorStartCoordinate,
          endCoordinate: anchorEndCoordinate,
          waypointCoordinates: anchorWaypointCoordinates,
          bounds: hasRenderableGeometry
            ? {
                region: coordinatesToRegion(verifiedPolylineCoordinates, 1.35),
              }
            : route.bounds || {
                region: coordinatesToRegion(anchorPolylineCoordinates, 1.35),
              },
          startArea: route.startArea || route.region,
          endArea: route.endArea || route.region,
          routeForm: route.routeForm || (routeType === 'loop' ? 'loop' : routeType === 'track' ? 'loop' : 'point-to-point'),
          lengthCategory,
          lengthCategoryKey: route.lengthCategoryKey || routeKey(lengthCategory),
          terrainNotes: route.terrainNotes || '',
          subcategory: route.subcategory || route.tag || primaryCategory,
          regionCollection: route.regionCollection || metadata.regionCollection || route.region || 'Custom Drive',
          atmosphereLabel: route.atmosphereLabel || metadata.atmosphereLabel || 'Recorded route',
          isFavorite: userProgress.favoriteRouteIds.includes(route.id),
          isSaved: userProgress.savedRouteIds.includes(route.id),
          isRecentlyViewed: userProgress.recentlyViewedRouteIds.includes(route.id),
          hasPlan: userProgress.plannedRouteIds.includes(route.id),
        };
      }),
    [
      customRoutesStore.routes,
      drives,
      routeGeometryStore.byRouteId,
      routePhotoStore.byRouteId,
      userProgress.favoriteRouteIds,
      userProgress.plannedRouteIds,
      userProgress.recentlyViewedRouteIds,
      userProgress.savedRouteIds,
    ]
  );

  const routeById = useMemo(
    () => routeCatalog.reduce((accumulator, route) => ({ ...accumulator, [route.id]: route }), {}),
    [routeCatalog]
  );
  const catalogRouteSeedById = useMemo(
    () => ROUTES.reduce((accumulator, route) => ({ ...accumulator, [route.id]: route }), {}),
    []
  );
  const resolveCatalogRouteGeometry = useCallback(
    async (routeSeed) => {
      const routeId = routeSeed?.id;
      if (!routeId || routeGeometryResolutionInFlightRef.current.has(routeId)) return null;

      routeGeometryResolutionInFlightRef.current.add(routeId);

      try {
        const targets = buildNavigationTargets(routeSeed);
        if (targets.length < 2) {
          const missingAnchorsRecord = {
            routeId,
            status: 'unavailable',
            polylineCoordinates: [],
            verifiedAt: new Date().toISOString(),
            source: 'catalog-audit',
            errorCode: 'missing-anchors',
            errorMessage: 'Route does not have enough anchors to generate a drivable path.',
          };
          setRouteGeometryStore((prev) => ({
            ...prev,
            byRouteId: {
              ...prev.byRouteId,
              [routeId]: missingAnchorsRecord,
            },
            lastHydratedAt: new Date().toISOString(),
          }));
          return missingAnchorsRecord;
        }

        const directionsResult = await fetchDirectionsRoute({
          origin: targets[0],
          destination: targets[targets.length - 1],
          waypoints: targets.slice(1, -1),
        });

        const validation = validateCatalogRouteGeometry(routeSeed, directionsResult);
        const nextRecord = validation.valid
          ? {
              routeId,
              status: 'verified',
              polylineCoordinates: sanitizeCoordinates(directionsResult.polylineCoordinates || []),
              distanceMiles: directionsResult.distanceMiles || getRouteDistanceMiles(routeSeed),
              estimatedDuration: directionsResult.estimatedDuration || getRouteEstimatedMinutes(routeSeed),
              verifiedAt: new Date().toISOString(),
              source: 'mapbox-directions',
              errorCode: null,
              errorMessage: null,
            }
          : {
              routeId,
              status: 'unavailable',
              polylineCoordinates: [],
              distanceMiles: 0,
              estimatedDuration: 0,
              verifiedAt: new Date().toISOString(),
              source: 'catalog-audit',
              errorCode: validation.errorCode || 'unresolved',
              errorMessage: 'Verified road geometry is not available for this route yet.',
            };

        setRouteGeometryStore((prev) => ({
          ...prev,
          byRouteId: {
            ...prev.byRouteId,
            [routeId]: nextRecord,
          },
          lastHydratedAt: new Date().toISOString(),
        }));

        return nextRecord;
      } catch (error) {
        const nextRecord = {
          routeId,
          status: 'unavailable',
          polylineCoordinates: [],
          distanceMiles: 0,
          estimatedDuration: 0,
          verifiedAt: new Date().toISOString(),
          source: 'catalog-audit',
          errorCode: 'routing-failed',
          errorMessage: 'Verified road geometry could not be resolved.',
        };
        setRouteGeometryStore((prev) => ({
          ...prev,
          byRouteId: {
            ...prev.byRouteId,
            [routeId]: nextRecord,
          },
          lastHydratedAt: new Date().toISOString(),
        }));
        return nextRecord;
      } finally {
        routeGeometryResolutionInFlightRef.current.delete(routeId);
      }
    },
    []
  );
  useEffect(() => {
    if (!hydrated || !hasMapboxToken) return undefined;

    routeGeometryResolutionAbortRef.current = false;

    const unresolvedRoutes = ROUTES
      .slice()
      .sort((first, second) => Number(Boolean(second.featured)) - Number(Boolean(first.featured)))
      .filter((route) => {
        const record = routeGeometryStore.byRouteId?.[route.id];
        return record?.status !== 'verified' && record?.status !== 'unavailable';
      });

    if (unresolvedRoutes.length === 0) {
      return undefined;
    }

    let cancelled = false;

    const resolveInBackground = async () => {
      for (const routeSeed of unresolvedRoutes) {
        if (cancelled || routeGeometryResolutionAbortRef.current) break;
        await resolveCatalogRouteGeometry(routeSeed);
        if (cancelled || routeGeometryResolutionAbortRef.current) break;
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    };

    resolveInBackground().catch(() => undefined);

    return () => {
      cancelled = true;
      routeGeometryResolutionAbortRef.current = true;
    };
  }, [hydrated, hasMapboxToken, resolveCatalogRouteGeometry, routeGeometryStore.byRouteId]);
  const routePhotoRouteIds = useMemo(
    () =>
      uniqueArray([
        ...ROUTES.map((route) => route.id),
        ...(customRoutesStore.routes || []).filter((route) => !route.isTemporary).map((route) => route.id),
      ]),
    [customRoutesStore.routes]
  );
  const poiCatalog = useMemo(
    () =>
      POINTS_OF_INTEREST.map((poi) => {
        const route = poi.routeId ? routeById[poi.routeId] || null : null;
        return {
          ...poi,
          route,
          accent: route?.color || getPoiAccentColor(poi.category),
          iconLabel: getPoiIconLabel(poi.iconType),
        };
      }),
    [routeById]
  );

  const selectedRoute = plannerPreview.selectedRouteId ? routeById[plannerPreview.selectedRouteId] || null : null;
  const resolveDriveRoute = useCallback(
    (drive) => routeById[drive.routeId] || getDriveRoute(drive) || routeCatalog[0],
    [routeById, routeCatalog]
  );
  const currentMapCoordinate = useMemo(() => {
    if (isValidCoordinate(passiveTracking.location)) {
      return passiveTracking.location;
    }
    return FALLBACK_MAP_COORDINATE;
  }, [passiveTracking.location?.latitude, passiveTracking.location?.longitude]);
  const selectedDestinationCoordinate = isValidCoordinate(selectedDestination?.coordinate) ? selectedDestination.coordinate : null;
  const currentMapLatitude = currentMapCoordinate?.latitude ?? FALLBACK_MAP_COORDINATE.latitude;
  const currentMapLongitude = currentMapCoordinate?.longitude ?? FALLBACK_MAP_COORDINATE.longitude;
  const selectedDestinationLatitude = selectedDestinationCoordinate?.latitude ?? null;
  const selectedDestinationLongitude = selectedDestinationCoordinate?.longitude ?? null;

  useEffect(() => {
    activeRouteSessionRef.current = activeRouteSession;
  }, [activeRouteSession]);

  useEffect(() => {
    freeDriveSessionRef.current = freeDriveSession;
  }, [freeDriveSession]);

  useEffect(() => {
    driveSessionStateRef.current = driveSessionState;
  }, [driveSessionState]);

  useEffect(() => {
    passiveTrackingRef.current = passiveTracking;
  }, [passiveTracking]);

  useEffect(() => {
    currentMapCoordinateRef.current = currentMapCoordinate;
  }, [currentMapLatitude, currentMapLongitude]);

  useEffect(() => {
    appPreferencesRef.current = appPreferences;
  }, [appPreferences]);

  useEffect(() => {
    userProgressRef.current = userProgress;
  }, [userProgress]);

  useEffect(() => {
    achievementStoreRef.current = achievementStore;
  }, [achievementStore]);

  useEffect(() => {
    placeSearchStoreRef.current = placeSearchStore;
  }, [placeSearchStore]);

  useEffect(() => {
    poiStoreRef.current = poiStore;
  }, [poiStore]);

  useEffect(() => {
    savedDestinationsStoreRef.current = savedDestinationsStore;
  }, [savedDestinationsStore]);

  useEffect(() => {
    customRoutesStoreRef.current = customRoutesStore;
  }, [customRoutesStore]);

  useEffect(() => {
    weeklyDriverScoreStoreRef.current = weeklyDriverScoreStore;
  }, [weeklyDriverScoreStore]);

  useEffect(() => {
    recentSearchesStoreRef.current = recentSearchesStore;
  }, [recentSearchesStore]);

  useEffect(() => {
    plannerPreviewRef.current = plannerPreview;
  }, [plannerPreview]);

  useEffect(() => {
    exploreMapInteractionModeRef.current = exploreMapInteractionMode;
  }, [exploreMapInteractionMode]);

  useEffect(() => {
    driveMapInteractionModeRef.current = driveMapInteractionMode;
  }, [driveMapInteractionMode]);

  useEffect(() => {
    routeLibraryStateRef.current = routeLibraryState;
  }, [routeLibraryState]);

  useEffect(() => {
    syncMetadataRef.current = syncMetadata;
  }, [syncMetadata]);

  useEffect(() => {
    routePhotoStoreRef.current = routePhotoStore;
  }, [routePhotoStore]);

  useEffect(() => {
    routeGeometryStoreRef.current = routeGeometryStore;
  }, [routeGeometryStore]);

  useEffect(() => {
    const trimmedQuery = searchQuery.trim();
    const requestId = Date.now();
    searchRequestRef.current = requestId;
    const sessionToken = placeSearchStore.sessionToken || createSearchSessionToken();

    if (placeSearchStore.sessionToken !== sessionToken) {
      updatePlaceSearchStore((prev) => ({
        ...prev,
        sessionToken,
      }));
    }

    const presetResults = savedDestinations
      .filter((destination) =>
        [destination.label, destination.name, destination.address]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(trimmedQuery.toLowerCase()))
      )
      .map((destination) => ({
        id: `preset-${destination.id}`,
        kind: 'preset',
        name: destination.label || destination.name,
        subtitle: destination.address || destination.subtitle || 'Saved destination',
        category: 'Preset',
        coordinate: destination.coordinate,
        accent: '#22d3ee',
        routeId: destination.routeId || null,
        iconType: destination.icon || 'marker',
        providerPlaceId: destination.providerPlaceId || null,
        address: destination.address || '',
        isFavorite: destination.isFavorite,
        source: 'saved-destination',
      }));

    const recentResults = recentSearchItems
      .filter((item) =>
        [item.name, item.subtitle, item.category]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(trimmedQuery.toLowerCase()))
      )
      .map((item) => ({
        ...item,
        id: `recent-${item.id}`,
        kind: 'recent',
        source: item.source || 'recent-search',
      }));

    if (trimmedQuery.length < 2) {
      const localOnlyResults =
        trimmedQuery.length === 0
          ? []
          : mergeSearchResults(
              [...presetResults, ...recentResults],
              buildLocalSearchResults(trimmedQuery, availableRouteCatalog, poiCatalog, settings.units)
            );
      setSearchResults(localOnlyResults);
      setSearchLoading(false);
      if (placeSearchStore.lastQuery !== trimmedQuery) {
        updatePlaceSearchStore((prev) => ({
          ...prev,
          lastQuery: trimmedQuery,
        }));
      }
      return undefined;
    }

    const localResults = mergeSearchResults(
      [...presetResults, ...recentResults],
      buildLocalSearchResults(trimmedQuery, availableRouteCatalog, poiCatalog, settings.units)
    );
    setSearchResults(localResults);
    setSearchLoading(true);
    if (placeSearchStore.lastQuery !== trimmedQuery) {
      updatePlaceSearchStore((prev) => ({
        ...prev,
        lastQuery: trimmedQuery,
      }));
    }

    const timeoutId = setTimeout(() => {
      fetchRemotePlaceResults(trimmedQuery, {
        sessionToken,
        proximity: passiveTracking.hasFix ? currentMapCoordinate : null,
        limit: 8,
      })
        .then((remoteResults) => {
          if (searchRequestRef.current !== requestId) return;
          setSearchResults(mergeSearchResults(localResults, remoteResults).slice(0, 8));
        })
        .finally(() => {
          if (searchRequestRef.current === requestId) {
            setSearchLoading(false);
          }
        });
    }, PLACE_SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timeoutId);
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    placeSearchStore.lastQuery,
    placeSearchStore.sessionToken,
    poiCatalog,
    recentSearchItems,
    availableRouteCatalog,
    savedDestinations,
    searchQuery,
    settings.units,
  ]);

  useEffect(() => {
    const category = POPULAR_PLACE_CATEGORIES.find((item) => item.id === poiStore.selectedCategoryId);
    if (!settings.showPois) {
      if ((poiStore.nearbyResults?.length || 0) === 0 && (poiStore.routeResults?.length || 0) === 0) {
        return;
      }
      updatePoiStore((prev) => ({
        ...prev,
        nearbyResults: [],
        routeResults: [],
      }));
      return;
    }

    if (!category) {
      return;
    }

    const anchorCoordinate =
      (selectedDestinationCoordinate && isPlannerMode && selectedDestinationCoordinate) ||
      (selectedRoute && isPlannerMode && getRouteStartCoordinate(selectedRoute)) ||
      (passiveTracking.hasFix ? currentMapCoordinate : null);

    if (!anchorCoordinate) return;

    let isActive = true;

    fetchNearbyCategoryPlaces(category, {
      coordinate: anchorCoordinate,
      limit: isPlannerMode ? 6 : 5,
    }).then((results) => {
      if (!isActive) return;
      updatePoiStore((prev) => ({
        ...prev,
        nearbyResults: isPlannerMode ? prev.nearbyResults : results,
        routeResults: isPlannerMode ? results : prev.routeResults,
        lastFetchedAt: new Date().toISOString(),
      }));
    });

    return () => {
      isActive = false;
    };
  }, [
    currentMapLatitude,
    currentMapLongitude,
    isPlannerMode,
    passiveTracking.hasFix,
    poiStore.nearbyResults?.length,
    poiStore.routeResults?.length,
    poiStore.selectedCategoryId,
    selectedDestination?.id,
    selectedDestinationLatitude,
    selectedDestinationLongitude,
    selectedRoute?.id,
    settings.showPois,
  ]);
  const hasSelectedRoute = Boolean(selectedRoute);
  const activeRouteSnapshot = activeRouteSession?.routeSnapshot || null;
  const activeNavigation = activeRouteSession?.navigation || null;
  const hasActiveRouteSession = Boolean(activeRouteSession?.directions && activeRouteSnapshot);
  const activeRouteDisplay = activeRouteSnapshot || selectedRoute || null;
  const routeDistanceMiles = hasSelectedRoute ? getRouteDistanceMiles(selectedRoute) : 0;
  const routeEstimatedMinutes = hasSelectedRoute ? getRouteEstimatedMinutes(selectedRoute) : 0;
  const activeRouteDistanceMiles = hasActiveRouteSession ? getRouteDistanceMiles(activeRouteSnapshot) : 0;
  const activeRouteEstimatedMinutes = hasActiveRouteSession ? getRouteEstimatedMinutes(activeRouteSnapshot) : 0;
  const routeSessionMiles = hasActiveRouteSession
    ? +metersToMiles(activeNavigation?.renderDistanceTraveledMeters || activeNavigation?.distanceTraveledMeters || 0).toFixed(1)
    : 0;
  const routeSessionMinutes = hasActiveRouteSession
    ? Math.max(0, passiveTracking.sessionMinutes - activeRouteSession.startSessionMinutes)
    : 0;
  const routeProgressPct = hasActiveRouteSession
    ? activeNavigation?.renderProgressPct || activeNavigation?.progressPct || 0
    : 0;
  const routeRemainingMiles = hasActiveRouteSession
    ? +metersToMiles(activeNavigation?.renderRemainingDistanceMeters || activeNavigation?.remainingDistanceMeters || 0).toFixed(1)
    : 0;
  const routeRemainingMinutes = hasActiveRouteSession
    ? Math.max(0, Math.round((activeNavigation?.remainingDurationSeconds || 0) / 60))
    : 0;
  const driveArrivalTime =
    hasActiveRouteSession
      ? formatEtaTimestamp(activeNavigation?.etaTimestamp)
      : hasSelectedRoute
        ? formatMinutes(routeEstimatedMinutes)
        : '--';
  const destinationSuggestedRoutes = useMemo(() => {
    if (!selectedDestinationCoordinate) return [];
    return routeCatalog
      .slice()
      .sort(
        (first, second) =>
          getDistanceBetweenCoordinatesMiles(selectedDestinationCoordinate, getRouteStartCoordinate(first)) -
          getDistanceBetweenCoordinatesMiles(selectedDestinationCoordinate, getRouteStartCoordinate(second))
      )
      .slice(0, 3);
  }, [routeCatalog, selectedDestinationCoordinate]);
  const destinationSuggestedRoute = destinationSuggestedRoutes[0] || null;
  const destinationFocusRegion = useMemo(() => {
    if (!selectedDestinationCoordinate) return null;
    const points = passiveTracking.location ? [selectedDestinationCoordinate, currentMapCoordinate] : [selectedDestinationCoordinate];
    return coordinatesToRegion(points, 1.8);
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    selectedDestination?.id,
    selectedDestinationLatitude,
    selectedDestinationLongitude,
  ]);
  const destinationNavigationBounds = useMemo(() => {
    if (!selectedDestinationCoordinate) return null;
    const points = passiveTracking.hasFix ? [currentMapCoordinate, selectedDestinationCoordinate] : [selectedDestinationCoordinate];
    return coordinatesToBounds(points, passiveTracking.hasFix ? 0.016 : 0.032);
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    selectedDestinationLatitude,
    selectedDestinationLongitude,
  ]);

  const todayKey = getLocalDayKey(new Date());
  const weekKeys = Array.from({ length: 7 }, (_, index) => getRelativeDateKey(index));
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const drivesToday = drives.filter((drive) => getLocalDayKey(drive.completedAt || Date.now()) === todayKey);
  const weekDrives = drives.filter((drive) => weekKeys.includes(getLocalDayKey(drive.completedAt || Date.now())));
  const monthDrives = drives.filter((drive) => getDriveCompletedDate(drive) >= monthStart);
  const todayCompletedMiles = drivesToday.reduce((total, drive) => total + drive.miles, 0);
  const todayCompletedMinutes = drivesToday.reduce((total, drive) => total + drive.minutes, 0);
  const weekCompletedMiles = weekDrives.reduce((total, drive) => total + drive.miles, 0);
  const liveMilesContribution = hasActiveRouteSession ? routeSessionMiles : drivesToday.length === 0 ? passiveTracking.sessionMiles : 0;
  const liveMinutesContribution = hasActiveRouteSession ? routeSessionMinutes : drivesToday.length === 0 ? passiveTracking.sessionMinutes : 0;
  const milesToday = +(todayCompletedMiles + liveMilesContribution).toFixed(1);
  const weekMiles = +(weekCompletedMiles + liveMilesContribution).toFixed(1);
  const monthMiles = useMemo(() => monthDrives.reduce((total, drive) => total + drive.miles, 0), [monthDrives]);
  const totalMiles = useMemo(() => drives.reduce((total, drive) => total + drive.miles, 0), [drives]);
  const liveSpeedValue = passiveTracking.speedMph || 0;
  const liveSpeedDisplay = settings.units === 'kilometers' ? Math.round(liveSpeedValue * 1.60934) : Math.round(liveSpeedValue);
  const liveSpeedTone = getLiveSpeedTone(Math.round(liveSpeedValue));
  const liveHeadingLabel = passiveTracking.headingLabel;
  const liveDriveSessionMode = activeRouteSession
    ? driveSessionState === DRIVE_SESSION_STATES.PAUSED
      ? 'paused'
      : 'active-routed-drive'
    : freeDriveSession
      ? driveSessionState === DRIVE_SESSION_STATES.ACTIVE
        ? 'active-free-drive'
        : driveSessionState === DRIVE_SESSION_STATES.PAUSED
          ? 'paused'
          : 'app-open-live-tracking'
      : locationPermissionStatus === 'granted'
        ? 'app-open-live-tracking'
        : 'idle';
  const liveTrackingModeLabel =
    liveDriveSessionMode === 'active-routed-drive'
      ? 'Routed guidance'
      : liveDriveSessionMode === 'active-free-drive'
        ? 'Free drive live'
        : liveDriveSessionMode === 'app-open-live-tracking'
          ? 'Live ready'
          : liveDriveSessionMode === 'paused'
            ? 'Paused'
            : 'Idle';
  const passiveStatusLabel = locationPermissionStatus === 'granted' ? passiveTracking.movementStatus : 'Location off';
  const passiveStatusMeta =
    locationPermissionStatus === 'granted'
      ? passiveTracking.hasFix
        ? `${liveHeadingLabel} • ${formatDistance(milesToday, settings.units)} today • ${liveTrackingModeLabel}`
        : 'Waiting for first GPS fix'
      : 'Grant location to enable live tracking';

  const streak = useMemo(() => {
    if (drives.length === 0) return 0;
    const uniqueDays = new Set(drives.map((drive) => getLocalDayKey(drive.completedAt || Date.now())));
    const cursor = new Date();
    cursor.setHours(12, 0, 0, 0);
    if (!uniqueDays.has(getLocalDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }

    let count = 0;
    while (uniqueDays.has(getLocalDayKey(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [drives]);

  const dailyMilesMap = useMemo(
    () =>
      drives.reduce((accumulator, drive) => {
        const key = getLocalDayKey(drive.completedAt || Date.now());
        accumulator[key] = (accumulator[key] || 0) + drive.miles;
        return accumulator;
      }, {}),
    [drives]
  );
  const bestDayMiles = Math.max(0, ...Object.values(dailyMilesMap));
  const driveRouteCounts = useMemo(
    () =>
      drives.reduce((counts, drive) => {
        counts[drive.routeId] = (counts[drive.routeId] || 0) + 1;
        return counts;
      }, {}),
    [drives]
  );
  const favoriteRoute = useMemo(() => {
    const explicitFavorite = routeCatalog.find((route) => route.isFavorite);
    if (explicitFavorite) return explicitFavorite;
    const topRouteEntry = Object.entries(driveRouteCounts).sort((first, second) => second[1] - first[1])[0];
    if (!topRouteEntry) return selectedRoute || routeCatalog.find((route) => route.featured) || routeCatalog[0];
    return routeById[topRouteEntry[0]] || routeCatalog[0];
  }, [driveRouteCounts, routeById, routeCatalog, selectedRoute]);

  const bestDrivingTime = useMemo(() => {
    const counts = drives.reduce((accumulator, drive) => {
      accumulator[drive.timeOfDay] = (accumulator[drive.timeOfDay] || 0) + 1;
      return accumulator;
    }, {});
    return Object.entries(counts).sort((first, second) => second[1] - first[1])[0]?.[0] || 'No pattern yet';
  }, [drives]);

  const topRegion = useMemo(() => {
    const regionCounts = drives.reduce((accumulator, drive) => {
      const route = routeById[drive.routeId];
      if (!route) return accumulator;
      accumulator[route.region] = (accumulator[route.region] || 0) + 1;
      return accumulator;
    }, {});
    return Object.entries(regionCounts).sort((first, second) => second[1] - first[1])[0]?.[0] || 'No region yet';
  }, [drives, routeById]);
  const mostRepeatedRoute = useMemo(() => {
    const topRouteEntry = Object.entries(driveRouteCounts).sort((first, second) => second[1] - first[1])[0];
    if (!topRouteEntry) return null;
    return routeById[topRouteEntry[0]] || null;
  }, [driveRouteCounts, routeById]);
  const bestSession = useMemo(() => {
    if (drives.length === 0) return null;
    return drives
      .slice()
      .sort((first, second) => {
        const firstScore = first.miles * getAverageSpeed(first.miles, first.minutes);
        const secondScore = second.miles * getAverageSpeed(second.miles, second.minutes);
        return secondScore - firstScore;
      })[0];
  }, [drives]);
  const nightDriveCount = useMemo(() => drives.filter((drive) => drive.timeOfDay === 'Night').length, [drives]);
  const routeProgression = useMemo(
    () => normalizeRouteProgressionState(userProgress.routeProgression),
    [userProgress.routeProgression]
  );
  const routeProgressionState = useMemo(() => {
    const laneTargets = {
      'unlock-wine-country': 2,
      'unlock-long-loops': 150,
      'unlock-scenic-streak': 3,
      'unlock-after-hours': 1,
      'unlock-builder': 1,
    };
    const includesToken = (value, token) => String(value || '').toLowerCase().includes(token);
    const wineCountryRoutes = routeCatalog.filter(
      (route) =>
        route.isRouteRenderable &&
        route.type !== 'custom' &&
        (includesToken(route.regionCollection, 'wine country') ||
          includesToken(route.regionCollection, 'napa') ||
          includesToken(route.region, 'napa') ||
          route.id === 'napa')
    );
    const longLoopRoutes = routeCatalog.filter((route) => route.isRouteRenderable && route.type !== 'custom' && route.miles >= 70);
    const scenicStreakRoutes = routeCatalog.filter(
      (route) =>
        route.isRouteRenderable &&
        route.type !== 'custom' &&
        (route.featured ||
          route.primaryCategory === 'Scenic' ||
          /sunrise|golden|clear morning|foggy morning/.test(String(route.bestTime || '').toLowerCase()))
    );
    const afterHoursRoutes = routeCatalog.filter(
      (route) =>
        route.isRouteRenderable &&
        route.type !== 'custom' &&
        /blue hour|sunset|night/.test(`${route.bestTime || ''} ${route.atmosphereLabel || ''}`.toLowerCase())
    );
    const wineCountryRouteIds = new Set(wineCountryRoutes.map((route) => route.id));
    const completedScenicRouteEntries = drives
      .map((drive) => ({ drive, route: resolveDriveRoute(drive) }))
      .filter(
        ({ drive, route }) =>
          route &&
          route.type !== 'custom' &&
          drive.tripType !== 'destination' &&
          Boolean(drive.routeId)
      );
    const areaCounts = completedScenicRouteEntries.reduce((accumulator, entry) => {
      const areaKey = getRouteProgressionAreaKey(entry.route);
      accumulator[areaKey] = (accumulator[areaKey] || 0) + 1;
      return accumulator;
    }, {});
    const stateCounts = completedScenicRouteEntries.reduce((accumulator, entry) => {
      const stateKey = getRouteProgressionStateKey(entry.route);
      accumulator[stateKey] = (accumulator[stateKey] || 0) + 1;
      return accumulator;
    }, {});
    const derivedAnchorArea =
      routeProgression.localAnchorArea ||
      Object.entries(areaCounts).sort((first, second) => second[1] - first[1])[0]?.[0] ||
      getRouteProgressionAreaKey(routeCatalog[0]);
    const derivedAnchorState =
      routeProgression.localAnchorState ||
      Object.entries(stateCounts).sort((first, second) => second[1] - first[1])[0]?.[0] ||
      getRouteProgressionStateKey(routeCatalog[0]);
    const currentLocalQualifierRouteIds = uniqueArray(
      completedScenicRouteEntries
        .filter(({ route }) => {
          if (!route || wineCountryRouteIds.has(route.id)) return false;
          if (getRouteProgressionStateKey(route) !== derivedAnchorState) return false;
          if (getRouteProgressionAreaKey(route) !== derivedAnchorArea) return false;
          return true;
        })
        .map(({ route }) => route.id)
    );
    const qualifyingRouteIdsByLaneId = {
      ...(routeProgression.qualifyingRouteIdsByLaneId || {}),
      'unlock-wine-country': uniqueArray([
        ...((routeProgression.qualifyingRouteIdsByLaneId || {})['unlock-wine-country'] || []),
        ...currentLocalQualifierRouteIds,
      ]),
    };
    const laneRoutesById = {
      'unlock-wine-country': wineCountryRoutes,
      'unlock-long-loops': longLoopRoutes,
      'unlock-scenic-streak': scenicStreakRoutes,
      'unlock-after-hours': afterHoursRoutes,
    };
    const laneProgressById = {
      ...(routeProgression.lastProgressByLaneId || {}),
      'unlock-wine-country': qualifyingRouteIdsByLaneId['unlock-wine-country'].length,
      'unlock-long-loops': Math.round(totalMiles),
      'unlock-scenic-streak': streak,
      'unlock-after-hours': nightDriveCount,
      'unlock-builder': Math.min(customRoutesStore.routes.filter((route) => !route.isTemporary).length, 1),
    };
    const nextUnlockedLaneIds = uniqueArray([
      ...(routeProgression.unlockedLaneIds || []),
      ...Object.entries(laneProgressById)
        .filter(([laneId, progress]) => Number(progress || 0) >= Number(laneTargets[laneId] || Infinity))
        .map(([laneId]) => laneId),
    ]);
    const shouldPersistLocalAnchor =
      Boolean(routeProgression.localAnchorArea && routeProgression.localAnchorState) ||
      qualifyingRouteIdsByLaneId['unlock-wine-country'].length > 0 ||
      nextUnlockedLaneIds.includes('unlock-wine-country');
    const lastUnlockedAtByLaneId = { ...(routeProgression.lastUnlockedAtByLaneId || {}) };
    nextUnlockedLaneIds.forEach((laneId) => {
      if (!lastUnlockedAtByLaneId[laneId]) {
        lastUnlockedAtByLaneId[laneId] = new Date().toISOString();
      }
    });

    return normalizeRouteProgressionState({
      ...routeProgression,
      localAnchorArea: shouldPersistLocalAnchor ? derivedAnchorArea : routeProgression.localAnchorArea || null,
      localAnchorState: shouldPersistLocalAnchor ? derivedAnchorState : routeProgression.localAnchorState || null,
      unlockedLaneIds: nextUnlockedLaneIds,
      lastProgressByLaneId: laneProgressById,
      qualifyingRouteIdsByLaneId,
      lastUnlockedAtByLaneId,
      laneRoutesById,
    });
  }, [
    customRoutesStore.routes,
    drives,
    nightDriveCount,
    resolveDriveRoute,
    routeCatalog,
    routeProgression,
    streak,
    totalMiles,
  ]);
  const localCompletedRouteCount = routeProgressionState.lastProgressByLaneId['unlock-wine-country'] || 0;
  const weeklyActiveDaySeries = useMemo(
    () =>
      Array.from({ length: 4 }, (_, index) => {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        end.setDate(end.getDate() - (3 - index) * 7);
        const start = new Date(end);
        start.setDate(end.getDate() - 6);
        start.setHours(0, 0, 0, 0);

        return new Set(
          drives
            .filter((drive) => {
              const completedDate = getDriveCompletedDate(drive);
              return completedDate >= start && completedDate <= end;
            })
            .map((drive) => getLocalDayKey(drive.completedAt || Date.now()))
        ).size;
      }),
    [drives]
  );

  const selectedRouteCoordinates = useMemo(() => getRouteCoordinates(selectedRoute), [selectedRoute]);
  const selectedRouteStartCoordinate = hasSelectedRoute ? getRouteStartCoordinate(selectedRoute) : null;
  const selectedRouteEndCoordinate = hasSelectedRoute ? getRouteEndCoordinate(selectedRoute) : null;
  const selectedRouteWaypoints = hasSelectedRoute ? sanitizeCoordinates(selectedRoute.waypointCoordinates || []) : [];
  const activeRenderRouteSnapshot = activeRouteSession?.renderRouteSnapshot || activeRouteSnapshot || null;
  const activeRouteCoordinates = useMemo(() => getRouteCoordinates(activeRenderRouteSnapshot), [activeRenderRouteSnapshot]);
  const activeRouteStartCoordinate = hasActiveRouteSession ? getRouteStartCoordinate(activeRenderRouteSnapshot) : null;
  const activeRouteEndCoordinate = hasActiveRouteSession ? getRouteEndCoordinate(activeRenderRouteSnapshot) : null;
  const selectedRouteDistanceFromUser =
    hasSelectedRoute && selectedRouteStartCoordinate
      ? getDistanceBetweenCoordinatesMiles(currentMapCoordinate, selectedRouteStartCoordinate)
      : 0;
  const liveRouteCoordinates = useMemo(
    () => {
      if (hasActiveRouteSession && activeRouteCoordinates.length > 0) return activeRouteCoordinates;
      if (hasSelectedRoute) return selectedRouteCoordinates;
      return [];
    },
    [activeRouteCoordinates, hasActiveRouteSession, hasSelectedRoute, selectedRouteCoordinates]
  );
  const liveRouteMetrics = useMemo(() => buildPolylineMetrics(liveRouteCoordinates), [liveRouteCoordinates]);
  const routeProgressRatio = hasActiveRouteSession
    ? Math.max(
        0,
        Math.min(
          1,
          activeNavigation?.renderProgressRatio ??
            (liveRouteMetrics.totalDistanceMeters > 0
              ? Number(activeNavigation?.renderDistanceTraveledMeters || 0) / liveRouteMetrics.totalDistanceMeters
              : 0)
        )
      )
    : Math.max(0, Math.min(1, routeProgressPct / 100));
  const liveVehicleCoordinate =
    activeNavigation?.renderSnappedCoordinate ||
    activeNavigation?.snappedCoordinate ||
    (hasActiveRouteSession
      ? passiveTracking.location || activeRouteStartCoordinate || activeRouteEndCoordinate || currentMapCoordinate
      : interpolateCoordinate(liveRouteCoordinates, routeProgressRatio));
  const { completed: completedLiveCoordinates, remaining: remainingLiveCoordinates } = splitRouteCoordinatesByDistance(
    liveRouteCoordinates,
    hasActiveRouteSession
      ? Number(activeNavigation?.renderDistanceTraveledMeters || 0)
      : Number(liveRouteMetrics.totalDistanceMeters || 0) * routeProgressRatio,
    liveRouteMetrics.cumulativeDistancesMeters,
    hasActiveRouteSession ? liveVehicleCoordinate : null
  );
  const activeGuidanceStep = activeNavigation?.arrived
    ? null
    : activeNavigation?.upcomingStep || activeNavigation?.activeStep || null;
  const activeGuidanceManeuver = activeGuidanceStep?.maneuver || activeNavigation?.activeStep?.maneuver || null;
  const activeGuidanceDisplay = getManeuverDisplay(activeGuidanceManeuver);
  const nextTurnLabel =
    activeNavigation?.upcomingInstruction ||
    activeNavigation?.currentInstruction ||
    (activeNavigation?.arrived ? 'Arrived at destination' : null);
  const nextTurnDistanceLabel =
    activeNavigation && !activeNavigation.arrived && activeGuidanceStep
      ? formatDistanceMeters(activeNavigation.distanceToNextManeuverMeters || 0, settings.units)
      : null;
  const activeCheckpoint = activeNavigation?.currentRoadName || activeNavigation?.upcomingStep?.destinations || null;
  const driveCurrentRoadName = activeGuidanceStep?.name || activeNavigation?.currentRoadName || null;
  const driveGuidancePrimaryLabel =
    driveCurrentRoadName ||
    activeGuidanceStep?.destinations ||
    nextTurnLabel ||
    activeRouteDisplay?.name ||
    'Route overview';
  const driveGuidanceDistanceLabel =
    nextTurnDistanceLabel ||
    (hasActiveRouteSession && !activeNavigation?.arrived ? formatDistance(routeRemainingMiles, settings.units) : null);
  const driveRemainingDurationLabel =
    hasActiveRouteSession && activeNavigation
      ? formatRemainingDuration(activeNavigation.remainingDurationSeconds || 0)
      : activeRouteDisplay
        ? formatMinutes(activeRouteEstimatedMinutes)
        : '--';
  const driveGuidanceSummaryLabel = activeNavigation?.arrived
    ? 'Arrived'
    : driveGuidanceDistanceLabel
      ? `${driveGuidanceDistanceLabel} to next maneuver`
      : `${formatDistance(routeRemainingMiles, settings.units)} remaining`;
  const liveActivityDriverScoreGain = hasActiveRouteSession
    ? Math.max(0, (safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0) - Number(activeRouteSession?.startWeeklyScore || 0))
    : 0;
  const territoryDiscoveryPercent = Math.min(
    100,
    Math.round((((achievementStats?.uniqueExplorationAreas) || 0) / 15) * 100)
  );
  const liveActivityStreakProgressLabel = `${streak}/${Math.max(settings.driveStreakGoalDays || 7, 1)}d`;
  const liveActivityTerritoryLabel = `${territoryDiscoveryPercent}% discovered`;
  const driveLiveActivityPayload = useMemo(() => {
    const shouldShowLiveActivity =
      Boolean(activeRouteSession) &&
      [DRIVE_SESSION_STATES.PREPARING, DRIVE_SESSION_STATES.ACTIVE, DRIVE_SESSION_STATES.PAUSED].includes(driveSessionState);

    if (!shouldShowLiveActivity) return null;

    const routeName =
      activeRouteSnapshot?.name ||
      activeRouteSession?.destination?.name ||
      activeRouteDisplay?.name ||
      'Active drive';
    const regionName =
      activeRouteSnapshot?.region ||
      activeRouteSession?.destination?.subtitle ||
      activeRouteSession?.destination?.address ||
      activeRouteDisplay?.region ||
      'Builder Drive';
    const milesDriven = hasActiveRouteSession
      ? routeSessionMiles
      : Math.max(0, +(passiveTracking.sessionMiles - Number(activeRouteSession?.startSessionMiles || 0)).toFixed(1));
    const elapsedMinutes = hasActiveRouteSession
      ? routeSessionMinutes
      : Math.max(0, passiveTracking.sessionMinutes - Number(activeRouteSession?.startSessionMinutes || 0));
    const isTracking = driveSessionState === DRIVE_SESSION_STATES.ACTIVE;
    const statusLabel =
      driveSessionState === DRIVE_SESSION_STATES.PAUSED
        ? 'Paused'
        : driveSessionState === DRIVE_SESSION_STATES.PREPARING
          ? 'Preparing'
          : 'Drive active';
    const compactTimeLabel =
      routeRemainingMinutes > 0 && hasActiveRouteSession ? `${routeRemainingMinutes}m left` : `${Math.max(0, elapsedMinutes)}m`;
    const detailTimeLabel =
      routeRemainingMinutes > 0 && hasActiveRouteSession
        ? `${routeRemainingMinutes} min remaining`
        : `${Math.max(0, elapsedMinutes)} min elapsed`;

    return {
      driveId: activeRouteSession?.id || activeRouteSnapshot?.id || 'active-drive',
      routeName,
      regionName,
      milesDriven,
      etaMinutes: routeRemainingMinutes,
      elapsedMinutes,
      compactTimeLabel,
      detailTimeLabel,
      driverScoreGain: liveActivityDriverScoreGain,
      streakProgress: liveActivityStreakProgressLabel,
      territoryDiscoveryPct: territoryDiscoveryPercent,
      territoryLabel: liveActivityTerritoryLabel,
      isTracking,
      statusLabel,
      accentHex: activeRouteSnapshot?.color || activeRouteDisplay?.color || favoriteRoute.color || '#60a5fa',
      deepLinkURL: getDriveLiveActivityDeepLink(activeRouteSession?.id || activeRouteSnapshot?.id || 'active-drive'),
    };
  }, [
    activeRouteDisplay?.color,
    activeRouteDisplay?.name,
    activeRouteDisplay?.region,
    activeRouteSession,
    activeRouteSnapshot?.color,
    activeRouteSnapshot?.id,
    activeRouteSnapshot?.name,
    activeRouteSnapshot?.region,
    driveSessionState,
    favoriteRoute.color,
    hasActiveRouteSession,
    liveActivityDriverScoreGain,
    liveActivityStreakProgressLabel,
    liveActivityTerritoryLabel,
    passiveTracking.sessionMiles,
    passiveTracking.sessionMinutes,
    routeRemainingMinutes,
    routeSessionMiles,
    routeSessionMinutes,
    territoryDiscoveryPercent,
  ]);
  const hasLiveGuidanceInstruction = Boolean(activeGuidanceStep?.instruction || driveCurrentRoadName || nextTurnDistanceLabel);
  const driveManeuverIcon = activeNavigation?.arrived ? '●' : hasLiveGuidanceInstruction ? activeGuidanceDisplay.icon : '●';
  const exploreHeaderMeta =
    !isPlannerMode && hasActiveRouteSession
      ? `${formatDistance(routeRemainingMiles, settings.units)} remaining • ${driveArrivalTime}`
      : null;
  const plannerOverlayScale =
    settings.plannerOverlayIntensity === 'high' ? 1.18 : settings.plannerOverlayIntensity === 'low' ? 0.82 : 1;
  const currentSpeedMph = Number(liveSpeedValue ?? 0);
  const averageSpeedToday =
    todayCompletedMinutes + liveMinutesContribution > 0
      ? getAverageSpeed(milesToday, todayCompletedMinutes + liveMinutesContribution)
      : 0;
  const maxSpeedToday = Math.max(passiveTracking.maxSpeedMph, averageSpeedToday);
  const routeAverageSpeedMph =
    hasActiveRouteSession ? Math.max(activeNavigation?.averageSpeedMph || 0, currentSpeedMph) : currentSpeedMph;
  const nextWaypoint = activeNavigation?.waypointProgress?.total
    ? `${activeNavigation.waypointProgress.completed}/${activeNavigation.waypointProgress.total}`
    : activeRouteSession?.mode === 'destination'
      ? 'Direct'
      : 'Live';
  const elevationGain = activeRouteDisplay ? formatElevation(activeRouteDisplay.elevationFeet || 0, settings.units) : formatElevation(0, settings.units);
  const driveStatusLabel = activeNavigation?.arrived
    ? 'Arrived'
    : activeRouteSession?.rerouting
      ? 'Rerouting'
      : activeNavigation?.offRoute
        ? 'Off route'
        : activeRouteSession?.mode === 'scenic'
          ? 'Scenic guidance live'
          : hasActiveRouteSession
            ? 'Destination guidance live'
            : 'Drive ready';
  const driveRemainingDistanceLabel = activeNavigation?.arrived
    ? 'Completed'
    : formatDistance(routeRemainingMiles, settings.units);
  const driveSheetSummaryLine = activeNavigation?.arrived
    ? `${activeRouteDisplay?.name || 'Drive'} complete • ${formatDistance(activeRouteDistanceMiles, settings.units)} total`
    : `${driveRemainingDistanceLabel} remaining • arrive ${driveArrivalTime}`;
  const driveBottomSheetMetrics = [
    { label: 'Remaining', value: driveRemainingDistanceLabel },
    { label: 'Arrive', value: driveArrivalTime },
    { label: 'Progress', value: `${routeProgressPct}%` },
    driveCurrentRoadName ? { label: 'Road', value: driveCurrentRoadName } : null,
    { label: 'Avg speed', value: formatSpeed(routeAverageSpeedMph, settings.units) },
    { label: 'Max today', value: formatSpeed(maxSpeedToday, settings.units) },
    { label: activeRouteSession?.mode === 'destination' ? 'Mode' : 'Waypoints', value: activeRouteSession?.mode === 'destination' ? 'Destination' : nextWaypoint },
    { label: 'Elevation', value: elevationGain },
  ].filter(Boolean);
  const isSelectedRouteActive = Boolean(
    hasActiveRouteSession && activeRouteSession?.mode === 'scenic' && selectedRoute?.id && activeRouteSnapshot?.id === selectedRoute.id
  );
  const getRoutePhotoEligibility = useCallback(
    (route) => {
      const routeId = route?.id;
      const routeMiles = Math.max(0, getRouteDistanceMiles(route));
      const minimumMiles = routeMiles > 0 ? +(routeMiles * 0.25).toFixed(1) : 0;
      const historicalProgressMiles = drives
        .filter((drive) => drive.routeId === routeId)
        .reduce((best, drive) => Math.max(best, Number(drive.miles || 0)), 0);
      const historicalProgressRatio = routeMiles > 0 ? historicalProgressMiles / routeMiles : historicalProgressMiles > 0 ? 1 : 0;
      const liveProgressRatio =
        hasActiveRouteSession && activeRouteSession?.mode === 'scenic' && activeRouteSnapshot?.id === routeId
          ? Math.max(routeProgressPct / 100, routeMiles > 0 ? routeSessionMiles / routeMiles : 0)
          : 0;
      const bestProgressRatio = Math.max(historicalProgressRatio, liveProgressRatio);
      const hasQualified = bestProgressRatio >= 0.25;
      const progressPctValue = Math.max(0, Math.min(100, Math.round(bestProgressRatio * 100)));

      return {
        hasQualified,
        progressPctValue,
        minimumMiles,
        helper: hasQualified
          ? 'Photo uploads unlocked for this route.'
          : routeMiles > 0
            ? `Drive at least ${formatDistance(minimumMiles, settings.units)} or reach 25% completion to unlock photo uploads.`
            : 'Drive at least 25% of this route to unlock photo uploads.',
      };
    },
    [
      activeRouteSession?.mode,
      activeRouteSnapshot?.id,
      drives,
      hasActiveRouteSession,
      routeProgressPct,
      routeSessionMiles,
      settings.units,
    ]
  );
  const selectedRoutePhotoEligibility = useMemo(
    () => (selectedRoute ? getRoutePhotoEligibility(selectedRoute) : null),
    [getRoutePhotoEligibility, selectedRoute]
  );
  const highlightedRoutePhotoEligibility = useMemo(
    () => (highlightedMapRoute ? getRoutePhotoEligibility(highlightedMapRoute) : null),
    [getRoutePhotoEligibility, highlightedMapRoute]
  );
  const activeCustomRecording = customRoutesStore.activeRecording;
  const activeCustomRouteDistance = activeCustomRecording
    ? Math.max(
        +(passiveTracking.sessionMiles - activeCustomRecording.startSessionMiles).toFixed(2),
        +getPolylineDistanceMiles(activeCustomRecording.points || []).toFixed(2)
      )
    : 0;
  const activeCustomRouteMinutes = activeCustomRecording
    ? Math.max(1, passiveTracking.sessionMinutes - activeCustomRecording.startSessionMinutes)
    : 0;

  const requestNavigationRefresh = useCallback(
    async (reason = 'refresh') => {
      const session = activeRouteSessionRef.current;
      const tracking = passiveTrackingRef.current;
      const originCoordinate = currentMapCoordinateRef.current;

      if (!session?.directions || !tracking?.location || rerouteRequestRef.current) return false;

      const remainingTargets = getRemainingNavigationTargets(session);
      if (!remainingTargets.length) return false;

      rerouteRequestRef.current = true;
      setActiveRouteSession((prev) => (prev?.id === session.id ? { ...prev, rerouting: true } : prev));

      try {
        const directionsResult = await fetchDirectionsRoute({
          origin: originCoordinate,
          destination: remainingTargets[remainingTargets.length - 1],
          waypoints: remainingTargets.slice(0, -1),
        });

        if (!directionsResult?.directions) {
          setActiveRouteSession((prev) => (prev?.id === session.id ? { ...prev, rerouting: false } : prev));
          return false;
        }

        setActiveRouteSession((prev) => {
          if (!prev || prev.id !== session.id) return prev;

          const shouldReplaceRenderGeometry = reason === 'reroute';
          const routeTargets =
            directionsResult.directions?.snappedWaypoints?.slice(1).map((waypoint) => waypoint.coordinate) || remainingTargets;
          const nextRenderRouteSnapshot = shouldReplaceRenderGeometry
            ? buildNavigationRouteSnapshot({
                baseRoute: prev.mode === 'scenic' ? prev.renderRouteSnapshot || prev.routeSnapshot : prev.routeSnapshot,
                destination: prev.destination,
                mode: prev.mode,
                directionsResult,
              })
            : prev.renderRouteSnapshot || prev.routeSnapshot;
          const refreshedSession = {
            ...prev,
            routeSnapshot: shouldReplaceRenderGeometry
              ? nextRenderRouteSnapshot
              : prev.routeSnapshot,
            renderRouteSnapshot: nextRenderRouteSnapshot,
            destinationCoordinate: routeTargets[routeTargets.length - 1] || prev.destinationCoordinate,
            routeTargets,
            directions: directionsResult.directions,
            renderDirections: shouldReplaceRenderGeometry
              ? directionsResult.directions
              : prev.renderDirections || prev.directions,
            routeAlternatives: directionsResult.alternatives || [],
            selectedAlternativeIndex: 0,
            rerouting: false,
            lastRerouteAt: reason === 'reroute' ? Date.now() : prev.lastRerouteAt,
            lastRefreshAt: Date.now(),
          };

          const refreshedNavigation = computeNavigationState(
            refreshedSession,
            tracking.location,
            tracking.speedMph,
            tracking.heading,
            prev.navigation
          );

          return {
            ...refreshedSession,
            navigation: refreshedNavigation,
          };
        });

        return true;
      } catch (error) {
        setActiveRouteSession((prev) => (prev?.id === session.id ? { ...prev, rerouting: false } : prev));
        return false;
      } finally {
        rerouteRequestRef.current = false;
      }
    },
    []
  );

  useEffect(() => {
    if (!activeRouteSession?.directions || !passiveTracking.location) return;

    setActiveRouteSession((prev) => {
      if (!prev || prev.id !== activeRouteSession.id || !prev.directions) return prev;

      const nextNavigation = computeNavigationState(
        prev,
        passiveTracking.location,
        passiveTracking.speedMph,
        passiveTracking.heading,
        prev.navigation
      );

      if (!nextNavigation) return prev;

      return {
        ...prev,
        navigation: nextNavigation,
      };
    });
  }, [
    activeRouteSession?.id,
    activeRouteSession?.lastRefreshAt,
    passiveTracking.heading,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    passiveTracking.speedMph,
  ]);

  useEffect(() => {
    if (activeRouteSession) {
      if (freeDriveSession) {
        setFreeDriveSession(null);
      }

      if (driveSessionState === DRIVE_SESSION_STATES.PREPARING) return;

      const nextDriveState = passiveTracking.isMoving ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED;
      if (driveSessionState !== nextDriveState) {
        setDriveSessionState(nextDriveState);
      }
      return;
    }

    if (driveSessionState === DRIVE_SESSION_STATES.PREPARING || driveSessionState === DRIVE_SESSION_STATES.ENDED) return;

    if (locationPermissionStatus !== 'granted' || !passiveTracking.hasFix) {
      if (driveSessionState !== DRIVE_SESSION_STATES.IDLE) {
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      }
      return;
    }

    if (!freeDriveSession) {
      setFreeDriveSession(createFreeDriveSession(passiveTracking));
    }

    if (passiveTracking.isMoving) {
      if (freeDriveSession && !freeDriveSession.hasMovementDetected) {
        setFreeDriveSession((prev) =>
          prev && !prev.hasMovementDetected
            ? { ...prev, hasMovementDetected: true, lastMovementAt: Number(passiveTracking.updatedAt || Date.now()) }
            : prev
        );
      }
      if (driveSessionState !== DRIVE_SESSION_STATES.ACTIVE) {
        setDriveSessionState(DRIVE_SESSION_STATES.ACTIVE);
      }
      return;
    }

    if (freeDriveSession) {
      const nextFreeDriveState = freeDriveSession.hasMovementDetected ? DRIVE_SESSION_STATES.PAUSED : DRIVE_SESSION_STATES.IDLE;
      if (driveSessionState !== nextFreeDriveState) {
        setDriveSessionState(nextFreeDriveState);
      }
      return;
    }

    if (driveSessionState !== DRIVE_SESSION_STATES.IDLE) {
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
    }
  }, [
    activeRouteSession,
    createFreeDriveSession,
    driveSessionState,
    freeDriveSession,
    locationPermissionStatus,
    passiveTracking.hasFix,
    passiveTracking.isMoving,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    passiveTracking.sessionMiles,
    passiveTracking.sessionMinutes,
    passiveTracking.updatedAt,
  ]);

  useEffect(() => {
    if (!hasActiveRouteSession || !activeNavigation || !passiveTracking.location) return;
    if (activeNavigation.arrived || activeRouteSession?.rerouting) return;
    if (activeNavigation.offRouteStreak < NAVIGATION_REROUTE_REQUIRED_STREAK) return;
    if (
      activeRouteSession?.lastRerouteAt &&
      Date.now() - activeRouteSession.lastRerouteAt < NAVIGATION_MIN_REROUTE_INTERVAL_MS
    ) {
      return;
    }

    requestNavigationRefresh('reroute');
  }, [
    activeNavigation,
    activeRouteSession?.lastRerouteAt,
    activeRouteSession?.rerouting,
    hasActiveRouteSession,
    passiveTracking.location,
    requestNavigationRefresh,
  ]);

  useEffect(() => {
    if (!hasActiveRouteSession || !passiveTracking.location || !passiveTracking.isMoving) return undefined;
    if (activeNavigation?.arrived || activeRouteSession?.rerouting) return undefined;

    const elapsedSinceRefresh = Date.now() - (activeRouteSession?.lastRefreshAt || 0);
    const refreshDelay = Math.max(4000, navigationRefreshIntervalMs - elapsedSinceRefresh);

    const timeoutId = setTimeout(() => {
      requestNavigationRefresh('refresh');
    }, refreshDelay);

    return () => clearTimeout(timeoutId);
  }, [
    activeNavigation?.arrived,
    activeRouteSession?.id,
    activeRouteSession?.lastRefreshAt,
    activeRouteSession?.rerouting,
    hasActiveRouteSession,
    navigationRefreshIntervalMs,
    passiveTracking.isMoving,
    Boolean(passiveTracking.location),
    requestNavigationRefresh,
  ]);

  const recentStartupRouteIds = userProgress.recentStartupRouteIds || [];
  const routePreferenceRankedCatalog = useMemo(
    () =>
      routeCatalog
        .slice()
        .sort(
          (first, second) =>
            getRouteSearchWeight(second, settings, currentMapCoordinate) -
            getRouteSearchWeight(first, settings, currentMapCoordinate)
        ),
    [
      currentMapLatitude,
      currentMapLongitude,
      routeCatalog,
      settings.avoidHighways,
      settings.elevationPreference,
      settings.landscapePreference,
      settings.roadPreference,
      settings.scenicPriority,
      settings.twistyRoadPreference,
    ]
  );
  const routeProgressionPersistedSnapshot = useMemo(
    () =>
      normalizeRouteProgressionState({
        unlockedLaneIds: routeProgressionState.unlockedLaneIds,
        localAnchorArea: routeProgressionState.localAnchorArea,
        localAnchorState: routeProgressionState.localAnchorState,
        lastProgressByLaneId: routeProgressionState.lastProgressByLaneId,
        qualifyingRouteIdsByLaneId: routeProgressionState.qualifyingRouteIdsByLaneId,
        lastUnlockedAtByLaneId: routeProgressionState.lastUnlockedAtByLaneId,
      }),
    [routeProgressionState]
  );
  const smartRouteProgressionLanes = useMemo(() => {
    return [
      {
        id: 'unlock-wine-country',
        title: 'Wine Country Pass',
        progress: routeProgressionState.lastProgressByLaneId['unlock-wine-country'] || 0,
        target: 2,
        accent: '#f59e0b',
        routes: routeProgressionState.laneRoutesById?.['unlock-wine-country'] || [],
        helperLocked: 'Complete two unique local scenic routes in your active region to unlock Napa and the wine-country shelf.',
        helperUnlocked: 'Wine Country routes are live. Napa and the surrounding vineyard shelf just opened up.',
      },
      {
        id: 'unlock-long-loops',
        title: 'Long Loop Access',
        progress: routeProgressionState.lastProgressByLaneId['unlock-long-loops'] || 0,
        target: 150,
        accent: '#38bdf8',
        routes: routeProgressionState.laneRoutesById?.['unlock-long-loops'] || [],
        helperLocked: 'Build 150 total miles to unlock the longer scenic loops and weekend-length drives.',
        helperUnlocked: 'Longer loops are unlocked now, so the library can surface bigger mileage days.',
      },
      {
        id: 'unlock-scenic-streak',
        title: 'Scenic Streak',
        progress: routeProgressionState.lastProgressByLaneId['unlock-scenic-streak'] || 0,
        target: 3,
        accent: '#a855f7',
        routes: routeProgressionState.laneRoutesById?.['unlock-scenic-streak'] || [],
        helperLocked: 'Hold a 3-day streak to unlock the more curated scenic and featured drives.',
        helperUnlocked: 'Your streak unlocked a wider set of curated scenic drives and featured detours.',
      },
      {
        id: 'unlock-after-hours',
        title: 'After Hours',
        progress: routeProgressionState.lastProgressByLaneId['unlock-after-hours'] || 0,
        target: 1,
        accent: '#60a5fa',
        routes: routeProgressionState.laneRoutesById?.['unlock-after-hours'] || [],
        helperLocked: 'Finish one night drive to unlock sunset and blue-hour route recommendations.',
        helperUnlocked: 'Night driving unlocked the after-hours shelf with sunset and blue-hour routes.',
      },
    ].map((lane) => ({
      ...lane,
      unlocked: routeProgressionState.unlockedLaneIds.includes(lane.id),
      previewRoute:
        lane.routes.find((route) => route.completionCount === 0 && !route.isSaved) ||
        lane.routes[0] ||
        null,
    }));
  }, [routeProgressionState]);
  const routeUnlockAssignmentByRouteId = useMemo(() => {
    const assignment = new Map();
    smartRouteProgressionLanes.forEach((lane) => {
      lane.routes.forEach((route) => {
        if (!route?.id || assignment.has(route.id)) return;
        assignment.set(route.id, lane.id);
      });
    });
    return assignment;
  }, [smartRouteProgressionLanes]);
  const alwaysUnlockedRouteIds = useMemo(() => {
    const ids = new Set();
    routeCatalog.forEach((route) => {
      const assignedLaneId = routeUnlockAssignmentByRouteId.get(route.id);
      const isGateProtected = Boolean(assignedLaneId) && !routeProgressionState.unlockedLaneIds.includes(assignedLaneId);
      const distanceMiles = getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route));
      const isNearbyAnchor = passiveTracking.hasFix ? distanceMiles <= Math.max(routeDiscoveryRadiusMiles, 32) : route.featured;
      if (
        route.type === 'custom' ||
        route.completionCount > 0 ||
        (!isGateProtected && (route.isSaved || route.isFavorite || route.hasPlan || route.featured || isNearbyAnchor))
      ) {
        ids.add(route.id);
      }
    });
    return ids;
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    routeProgressionState.unlockedLaneIds,
    routeCatalog,
    routeDiscoveryRadiusMiles,
    routeUnlockAssignmentByRouteId,
  ]);
  const lockedRouteIdSet = useMemo(() => {
    return new Set(
      Array.from(routeUnlockAssignmentByRouteId.entries())
        .filter(([, laneId]) => !smartRouteProgressionLanes.find((lane) => lane.id === laneId)?.unlocked)
        .map(([routeId]) => routeId)
    );
  }, [routeUnlockAssignmentByRouteId, smartRouteProgressionLanes]);
  const availableRouteCatalog = useMemo(
    () =>
      routeCatalog.filter(
        (route) =>
          route.isRouteRenderable &&
          (alwaysUnlockedRouteIds.has(route.id) || !lockedRouteIdSet.has(route.id))
      ),
    [alwaysUnlockedRouteIds, lockedRouteIdSet, routeCatalog]
  );
  const availableRouteIdSet = useMemo(() => new Set(availableRouteCatalog.map((route) => route.id)), [availableRouteCatalog]);
  const canAccessRouteId = useCallback((routeId) => {
    if (!routeId) return false;
    return availableRouteIdSet.has(routeId);
  }, [availableRouteIdSet]);
  const availableRoutePreferenceRankedCatalog = useMemo(
    () => routePreferenceRankedCatalog.filter((route) => availableRouteIdSet.has(route.id)),
    [availableRouteIdSet, routePreferenceRankedCatalog]
  );
  const surfacedRecentViewedRoute = useMemo(
    () =>
      userProgress.recentlyViewedRouteIds
        .map((routeId) => (availableRouteIdSet.has(routeId) ? routeById[routeId] : null))
        .filter(Boolean)[0] || null,
    [availableRouteIdSet, routeById, userProgress.recentlyViewedRouteIds]
  );
  const completedRoutes = availableRouteCatalog.filter((route) => route.completionCount > 0);
  const featuredRoutes = availableRouteCatalog.filter((route) => route.featured);
  const favoriteRoutes = availableRouteCatalog.filter((route) => route.isFavorite);
  const savedRoutes = availableRouteCatalog.filter((route) => route.isSaved);
  const newRoutes = availableRouteCatalog.filter((route) => route.completionCount === 0);
  const recommendedRoutes = availableRoutePreferenceRankedCatalog.filter((route) => !route.isSaved).slice(0, 4);
  const nearbyRoutesBase = useMemo(() => {
    const rankedRoutes = availableRoutePreferenceRankedCatalog
      .slice()
      .sort((first, second) => {
        const firstDistance =
          getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(first)) -
          getRouteSearchWeight(first, settings, currentMapCoordinate) * 0.06;
        const secondDistance =
          getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(second)) -
          getRouteSearchWeight(second, settings, currentMapCoordinate) * 0.06;
        return firstDistance - secondDistance;
      });

    if (!passiveTracking.hasFix) {
      return rankedRoutes.slice(0, 6);
    }

    return rankedRoutes.filter(
      (route) => getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route)) <= routeDiscoveryRadiusMiles
    );
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    routeDiscoveryRadiusMiles,
    availableRoutePreferenceRankedCatalog,
    settings.avoidHighways,
    settings.elevationPreference,
    settings.landscapePreference,
    settings.roadPreference,
    settings.scenicPriority,
    settings.twistyRoadPreference,
  ]);
  const nearbyRoutes = nearbyRoutesBase.filter((route) => route.id !== selectedRoute?.id).slice(0, 3);
  const recentDestinationEntry = userProgress.recentDestinationEntries?.[0] || null;
  const savedDestinations = savedDestinationsStore.destinations || [];
  const favoriteSavedDestinations = savedDestinations.filter((destination) => destination.isFavorite);
  const recentSearchItems = recentSearchesStore.items || [];
  const topSavedDestinations = (favoriteSavedDestinations.length > 0 ? favoriteSavedDestinations : savedDestinations).slice(0, 4);
  const customRoutes = (customRoutesStore.routes || []).filter((route) => !route.isTemporary);
  const matchingSavedDestination =
    selectedDestination &&
    savedDestinations.find(
      (destination) =>
        destination.id === selectedDestination.id ||
          (destination.providerPlaceId && destination.providerPlaceId === selectedDestination.providerPlaceId) ||
        (isValidCoordinate(destination.coordinate) &&
          selectedDestinationCoordinate &&
          getDistanceBetweenCoordinatesMiles(destination.coordinate, selectedDestinationCoordinate) < 0.05)
    );
  const latestDrive = drives[0] || null;
  const latestDriveRoute = latestDrive ? resolveDriveRoute(latestDrive) : null;
  const completedRouteCount = completedRoutes.length;
  const favoriteRouteIds = new Set(userProgress.favoriteRouteIds);
  const difficultyOrder = { Easy: 1, Moderate: 2, Advanced: 3, Expert: 4, Track: 5 };
  const nearbyLibraryRoutes = nearbyRoutesBase.slice(0, 4);
  const regionalAnchorRoute = nearbyRoutesBase[0] || availableRoutePreferenceRankedCatalog[0] || availableRouteCatalog[0] || null;
  const regionalBrowseRoutes = useMemo(() => {
    if (!availableRouteCatalog.length) return [];

    const distanceLimitMiles = passiveTracking.hasFix ? Math.max(routeDiscoveryRadiusMiles * 3, 90) : 90;
    const anchorArea = regionalAnchorRoute?.area || 'northern-california';
    const anchorState = regionalAnchorRoute?.state || 'CA';
    const seen = new Set();

    return availableRoutePreferenceRankedCatalog
      .filter((route) => {
        const routeDistance = getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route));
        return routeDistance <= distanceLimitMiles || route.area === anchorArea || route.state === anchorState;
      })
      .filter((route) => {
        if (seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 24);
  }, [
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    regionalAnchorRoute?.area,
    regionalAnchorRoute?.state,
    availableRouteCatalog.length,
    routeDiscoveryRadiusMiles,
    availableRoutePreferenceRankedCatalog,
  ]);
  const isStatewideRouteShelf = routeLibraryState.scope === 'all';
  const routeLibraryScopedCatalog = useMemo(
    () => (isStatewideRouteShelf ? availableRouteCatalog : regionalBrowseRoutes),
    [availableRouteCatalog, isStatewideRouteShelf, regionalBrowseRoutes]
  );
  const routeLibraryScopedIdSet = useMemo(
    () => new Set(routeLibraryScopedCatalog.map((route) => route.id)),
    [routeLibraryScopedCatalog]
  );
  const routeLibraryScopedRankedCatalog = useMemo(
    () =>
      isStatewideRouteShelf
        ? availableRoutePreferenceRankedCatalog
        : availableRoutePreferenceRankedCatalog.filter((route) => routeLibraryScopedIdSet.has(route.id)),
    [availableRoutePreferenceRankedCatalog, isStatewideRouteShelf, routeLibraryScopedIdSet]
  );
  const routeLibraryScopedFeaturedRoutes = useMemo(
    () => routeLibraryScopedCatalog.filter((route) => route.featured),
    [routeLibraryScopedCatalog]
  );
  const routeLibraryScopedSavedRoutes = useMemo(
    () => routeLibraryScopedCatalog.filter((route) => route.isSaved),
    [routeLibraryScopedCatalog]
  );
  const routeLibraryScopedCompletedRoutes = useMemo(
    () => routeLibraryScopedCatalog.filter((route) => route.completionCount > 0),
    [routeLibraryScopedCatalog]
  );
  const routeLibraryFeaturedSpotlight = useMemo(
    () =>
      routeLibraryScopedFeaturedRoutes[0] ||
      routeLibraryScopedRankedCatalog[0] ||
      routeLibraryScopedCatalog[0] ||
      featuredSpotlight,
    [featuredSpotlight, routeLibraryScopedCatalog, routeLibraryScopedFeaturedRoutes, routeLibraryScopedRankedCatalog]
  );
  const routeLibraryFeaturedSwipeRoutes = useMemo(() => {
    const seen = new Set();
    return [routeLibraryFeaturedSpotlight, ...routeLibraryScopedFeaturedRoutes, ...routeLibraryScopedRankedCatalog]
      .filter((route) => {
        if (!route || seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 6);
  }, [routeLibraryFeaturedSpotlight, routeLibraryScopedFeaturedRoutes, routeLibraryScopedRankedCatalog]);
  const routeLibrarySecondaryBrowseRoutes = useMemo(
    () => routeLibraryScopedRankedCatalog.filter((route) => route.id !== routeLibraryFeaturedSpotlight?.id).slice(0, 8),
    [routeLibraryFeaturedSpotlight?.id, routeLibraryScopedRankedCatalog]
  );
  const routeLibraryMapLinkedBrowseRoutes = useMemo(() => {
    const seen = new Set();
    return [...routeLibraryScopedRankedCatalog, ...routeLibraryScopedCatalog]
      .filter((route) => {
        if (!route || seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 8);
  }, [routeLibraryScopedCatalog, routeLibraryScopedRankedCatalog]);
  const startupRoutePool = useMemo(() => {
    const launchSeed = startupRouteLaunchSeedRef.current;
    const launchHour = startupRouteLaunchHourRef.current;
    const recentStartupSet = new Set(recentStartupRouteIds.slice(0, STARTUP_ROUTE_HISTORY_LIMIT));
    const candidateMap = new Map();
    const candidateBuckets = [
      nearbyRoutesBase.slice(0, 12),
      recommendedRoutes.slice(0, 12),
      featuredRoutes.slice(0, 10),
      newRoutes.slice(0, 10),
      availableRoutePreferenceRankedCatalog.slice(0, 24),
    ];

    candidateBuckets.forEach((bucket, bucketIndex) => {
      bucket.forEach((route, routeIndex) => {
        if (!route) return;
        const existing = candidateMap.get(route.id);
        const baseWeight = getRouteSearchWeight(route, settings, currentMapCoordinate);
        const distanceMiles = getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route));
        const nearbyBonus =
          passiveTracking.hasFix && distanceMiles <= routeDiscoveryRadiusMiles
            ? Math.max(0, 18 - distanceMiles * 0.55)
            : 0;
        const freshnessBonus = recentStartupSet.has(route.id) ? -16 : 14;
        const featureBonus = route.featured ? 10 : 0;
        const newRouteBonus = route.completionCount === 0 ? 7 : 0;
        const recentViewPenalty = userProgress.recentlyViewedRouteIds.includes(route.id) ? -5 : 0;
        const favoritePenalty = favoriteRouteIds.has(route.id) ? -3 : 0;
        const timeBonus = getRouteTimeAffinityScore(route, launchHour);
        const bucketBonus = Math.max(0, 16 - bucketIndex * 3 - routeIndex * 0.6);
        const totalScore =
          baseWeight +
          nearbyBonus +
          freshnessBonus +
          featureBonus +
          newRouteBonus +
          recentViewPenalty +
          favoritePenalty +
          timeBonus +
          bucketBonus;
        const tieBreaker = hashStringWithSeed(`${route.id}-${route.regionCollection || route.region}`, launchSeed);
        const candidate = {
          route,
          score: totalScore,
          tieBreaker,
        };

        if (!existing || candidate.score > existing.score) {
          candidateMap.set(route.id, candidate);
        }
      });
    });

    return Array.from(candidateMap.values()).sort((first, second) => {
      if (second.score !== first.score) return second.score - first.score;
      return first.tieBreaker - second.tieBreaker;
    });
  }, [
    currentMapCoordinate,
    favoriteRouteIds,
    featuredRoutes,
    nearbyRoutesBase,
    newRoutes,
    passiveTracking.hasFix,
    recentStartupRouteIds,
    recommendedRoutes,
    routeDiscoveryRadiusMiles,
    availableRoutePreferenceRankedCatalog,
    settings,
    userProgress.recentlyViewedRouteIds,
  ]);
  const startupSurfacedRoutes = useMemo(() => {
    const recentStartupSet = new Set(recentStartupRouteIds.slice(0, STARTUP_ROUTE_HISTORY_LIMIT));
    const preferredPool =
      startupRoutePool.filter((item) => !recentStartupSet.has(item.route.id)).length >= STARTUP_ROUTE_SURFACE_COUNT
        ? startupRoutePool.filter((item) => !recentStartupSet.has(item.route.id))
        : startupRoutePool;

    const selected = [];
    const selectedRegions = new Set();
    const selectedCategories = new Set();

    preferredPool.forEach((item, index) => {
      if (selected.length >= STARTUP_ROUTE_SURFACE_COUNT) return;
      const route = item.route;
      const regionKey = route.regionCollection || route.region;
      const categoryKey = route.primaryCategory || route.tag;
      const duplicatesRegion = selectedRegions.has(regionKey);
      const duplicatesCategory = selectedCategories.has(categoryKey);
      const remainingCandidates = preferredPool.length - index - 1;
      const remainingSlots = STARTUP_ROUTE_SURFACE_COUNT - selected.length;

      if (selected.length > 0 && duplicatesRegion && duplicatesCategory && remainingCandidates >= remainingSlots) {
        return;
      }

      selected.push(route);
      selectedRegions.add(regionKey);
      selectedCategories.add(categoryKey);
    });

    if (selected.length < STARTUP_ROUTE_SURFACE_COUNT) {
      startupRoutePool.forEach((item) => {
        if (selected.length >= STARTUP_ROUTE_SURFACE_COUNT) return;
        if (selected.some((route) => route.id === item.route.id)) return;
        selected.push(item.route);
      });
    }

    return selected;
  }, [recentStartupRouteIds, startupRoutePool]);
  const featuredSpotlight = startupSurfacedRoutes[0] || featuredRoutes[0] || availableRouteCatalog[0];
  const homeSuggestedRoute =
    startupSurfacedRoutes.find((route) => route.id !== featuredSpotlight?.id) ||
    favoriteRoute ||
    featuredSpotlight;
  const plannerDiscoveryRoutes = useMemo(() => {
    const seen = new Set();
    return [...startupSurfacedRoutes, ...availableRoutePreferenceRankedCatalog, ...featuredRoutes, ...nearbyRoutesBase, ...availableRouteCatalog]
      .filter((route) => {
        if (!route || seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 3);
  }, [featuredRoutes, nearbyRoutesBase, availableRouteCatalog, availableRoutePreferenceRankedCatalog, startupSurfacedRoutes]);
  const featuredSwipeRoutes = useMemo(() => {
    const seen = new Set();
    return [featuredSpotlight, ...startupSurfacedRoutes, ...featuredRoutes, ...recommendedRoutes]
      .filter((route) => {
        if (!route || seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 6);
  }, [featuredRoutes, featuredSpotlight, recommendedRoutes, startupSurfacedRoutes]);
  const nearbySwipeRoutes = useMemo(
    () => regionalBrowseRoutes.filter((route) => route.id !== featuredSpotlight?.id).slice(0, 8),
    [featuredSpotlight?.id, regionalBrowseRoutes]
  );
  const mapLinkedBrowseRoutes = useMemo(() => {
    const seen = new Set();
    return [...plannerDiscoveryRoutes, ...nearbyRoutesBase, ...regionalBrowseRoutes]
      .filter((route) => {
        if (!route || seen.has(route.id)) return false;
        seen.add(route.id);
        return true;
      })
      .slice(0, 8);
  }, [nearbyRoutesBase, plannerDiscoveryRoutes, regionalBrowseRoutes]);
  const routeUnlocks = useMemo(
    () => [
      ...smartRouteProgressionLanes
        .filter((lane) => lane.routes.length > 0)
        .map((lane) => ({
          id: lane.id,
          title: lane.title,
          progress: lane.progress,
          target: lane.target,
          helper: lane.unlocked ? lane.helperUnlocked : lane.helperLocked,
          accent: lane.accent,
          actionLabel: lane.unlocked ? 'Preview Unlock' : 'Drive to Unlock',
          action:
            lane.unlocked
              ? lane.previewRoute || routeLibraryFeaturedSpotlight
              : routeLibrarySecondaryBrowseRoutes[0] || routeLibraryScopedCatalog[0] || routeLibraryFeaturedSpotlight,
          actionType: 'map',
        })),
      {
        id: 'unlock-builder',
        title: 'Custom Builder',
        progress: Math.min(customRoutes.length, 1),
        target: 1,
        helper: customRoutes.length > 0
          ? 'Your custom route slot is unlocked. Browse it from the nearby stack or open Explore to record another.'
          : 'Record and save your first custom route from Explore to unlock personal replay routes.',
        accent: '#22c55e',
        actionLabel: customRoutes.length > 0 ? 'View Custom' : 'Open Explore',
        action: customRoutes[0] || homeSuggestedRoute,
        actionType: 'map',
      },
    ],
    [
      customRoutes,
      homeSuggestedRoute,
      routeLibraryFeaturedSpotlight,
      routeLibraryScopedCatalog,
      routeLibrarySecondaryBrowseRoutes,
      smartRouteProgressionLanes,
    ]
  );
  useEffect(() => {
    const lockedSelectedRouteId = plannerPreview.selectedRouteId;
    if (!lockedSelectedRouteId || canAccessRouteId(lockedSelectedRouteId)) return;

    updatePlannerPreview((prev) =>
      prev.selectedRouteId === lockedSelectedRouteId
        ? {
            ...prev,
            selectedRouteId: null,
          }
        : prev
    );

    if (screen === 'routeDetail') {
      setScreen('routes');
    }
  }, [canAccessRouteId, plannerPreview.selectedRouteId, screen, updatePlannerPreview]);

  useEffect(() => {
    if (!hydrated) return;
    if (isSameRouteProgressionState(userProgress.routeProgression, routeProgressionPersistedSnapshot)) return;

    updateUserProgress((prev) => ({
      ...prev,
      routeProgression: routeProgressionPersistedSnapshot,
    }));
  }, [hydrated, routeProgressionPersistedSnapshot, updateUserProgress, userProgress.routeProgression]);

  useEffect(() => {
    if (!hydrated) return;

    const unlockedLaneIds = new Set(routeProgressionState.unlockedLaneIds || []);
    if (!routeUnlocksReadyRef.current) {
      previousUnlockedRouteLaneIdsRef.current = unlockedLaneIds;
      routeUnlocksReadyRef.current = true;
      return;
    }

    const newlyUnlockedLanes = smartRouteProgressionLanes.filter(
      (lane) => unlockedLaneIds.has(lane.id) && !previousUnlockedRouteLaneIdsRef.current.has(lane.id)
    );
    previousUnlockedRouteLaneIdsRef.current = unlockedLaneIds;

    if (newlyUnlockedLanes.length === 0 || pendingDriveCompletion || driveCompletionSummary) {
      return;
    }

    showToast({
      title: newlyUnlockedLanes.length > 1 ? `${newlyUnlockedLanes.length} route shelves unlocked` : 'Route shelf unlocked',
      message:
        newlyUnlockedLanes.length > 1
          ? `${newlyUnlockedLanes[0].title} and ${newlyUnlockedLanes.length - 1} more are live in Routes.`
          : `${newlyUnlockedLanes[0].title} is now live in Routes.`,
      accent: newlyUnlockedLanes[0].accent,
      duration: 3400,
    });
  }, [
    driveCompletionSummary,
    hydrated,
    pendingDriveCompletion,
    routeProgressionState.unlockedLaneIds,
    showToast,
    smartRouteProgressionLanes,
  ]);

  useEffect(() => {
    if (!hydrated || startupSurfacedRoutes.length === 0) return;
    if (startupRoutePersistenceUpdatedRef.current) return;

    const surfacedIds = startupSurfacedRoutes.map((route) => route.id);
    const signature = surfacedIds.join('|');
    if (startupRoutePersistenceSignatureRef.current === signature) return;
    startupRoutePersistenceSignatureRef.current = signature;
    startupRoutePersistenceUpdatedRef.current = true;

    updateUserProgress((prev) => {
      const previousIds = Array.isArray(prev.recentStartupRouteIds) ? prev.recentStartupRouteIds : [];
      const nextIds = uniqueArray([...surfacedIds, ...previousIds]).slice(0, STARTUP_ROUTE_HISTORY_LIMIT);
      if (JSON.stringify(previousIds) === JSON.stringify(nextIds)) {
        return prev;
      }
      return {
        ...prev,
        recentStartupRouteIds: nextIds,
      };
    }, { markDirty: false });
  }, [hydrated, startupSurfacedRoutes]);
  const plannerVisiblePois = useMemo(() => {
    if (!settings.showPois) return [];
    const visibleCategories = new Set(activePoiCategories);
    const basePois = selectedRoute
      ? poiCatalog.filter((poi) => poi.routeId === selectedRoute.id)
      : poiCatalog.filter((poi) => plannerDiscoveryRoutes.some((route) => route.id === poi.routeId));
    const remoteRoutePois = (poiStore.routeResults || []).map((poi) => ({
      ...poi,
      accent: poi.accent || getPoiAccentColor(poi.category),
      iconLabel: getPoiIconLabel(poi.iconType || 'marker'),
      shortDescription: poi.address || poi.subtitle || 'Nearby stop',
      priority: poi.priority || 2,
      coordinate: poi.coordinate,
    }));

    return [...basePois, ...remoteRoutePois]
      .filter((poi) => isValidCoordinate(poi.coordinate))
      .filter((poi) => shouldIncludePoiForPreferences(poi, settings))
      .filter((poi) => visibleCategories.has((poi.categoryKey || poi.category || '').toLowerCase()))
      .sort((first, second) => getPoiPreferenceWeight(second, settings) - getPoiPreferenceWeight(first, settings))
      .slice(0, selectedRoute ? 5 : 4);
  }, [
    activePoiCategories,
    plannerDiscoveryRoutes,
    poiCatalog,
    poiStore.routeResults,
    selectedRoute,
    settings.scenicPriority,
    settings.showPois,
    settings.suggestCoffeeStops,
    settings.suggestGasStops,
  ]);
  const nearbyMapPois = useMemo(() => {
    if (!settings.showPois || !passiveTracking.hasFix) return [];
    const visibleCategories = new Set(activePoiCategories);
    const remoteNearbyPois = (poiStore.nearbyResults || []).map((poi) => ({
      ...poi,
      accent: poi.accent || getPoiAccentColor(poi.category),
      iconLabel: getPoiIconLabel(poi.iconType || 'marker'),
      shortDescription: poi.address || poi.subtitle || 'Nearby place',
      priority: poi.priority || 2,
      coordinate: poi.coordinate,
    }));

    return [...poiCatalog, ...remoteNearbyPois]
      .filter((poi) => isValidCoordinate(poi.coordinate))
      .filter((poi) => shouldIncludePoiForPreferences(poi, settings))
      .filter((poi) => visibleCategories.has((poi.categoryKey || poi.category || '').toLowerCase()))
      .map((poi) => ({
        ...poi,
        distanceFromUser: getDistanceBetweenCoordinatesMiles(currentMapCoordinate, poi.coordinate),
      }))
      .filter((poi) => poi.distanceFromUser <= 20)
      .sort(
        (first, second) =>
          first.distanceFromUser - second.distanceFromUser ||
          getPoiPreferenceWeight(second, settings) - getPoiPreferenceWeight(first, settings)
      )
      .slice(0, settings.showNearbyRouteHints ? 4 : 3);
  }, [
    activePoiCategories,
    currentMapLatitude,
    currentMapLongitude,
    passiveTracking.hasFix,
    poiCatalog,
    poiStore.nearbyResults,
    settings.suggestCoffeeStops,
    settings.suggestGasStops,
    settings.showNearbyRouteHints,
    settings.showPois,
  ]);
  const selectedPlannerPoi = plannerVisiblePois.find((poi) => poi.id === selectedPoiId) || null;
  const selectedMapPoi = nearbyMapPois.find((poi) => poi.id === selectedPoiId) || null;
  const hasPriorityExploreSelection = isPlannerMode
    ? Boolean(selectedRoute || selectedDestination || selectedPlannerPoi)
    : Boolean(selectedDestination || selectedMapPoi || hasActiveRouteSession);
  const routeFrequencySummary = useMemo(
    () =>
      Object.entries(driveRouteCounts)
        .sort((first, second) => second[1] - first[1])
        .slice(0, 3)
        .map(([routeId, count]) => ({
          route: routeById[routeId],
          count,
        }))
        .filter((item) => item.route),
    [driveRouteCounts, routeById]
  );
  const regionCollections = Object.entries(
    availableRouteCatalog.reduce((accumulator, route) => {
      const key = route.regionCollection || route.region;
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {})
  );
  const stateCollections = Object.entries(
    availableRouteCatalog.reduce((accumulator, route) => {
      const key = route.stateLabel || route.state || 'California';
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {})
  );
  const areaCollections = Object.entries(
    availableRouteCatalog.reduce((accumulator, route) => {
      const key = route.areaLabel || 'Northern California';
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {})
  );
  const categoryCollections = ROUTE_CATEGORY_OPTIONS.filter((option) => option.id !== 'all')
    .map((option) => ({
      ...option,
      count: availableRouteCatalog.filter((route) => route.categoryKeys?.includes(option.id)).length,
    }))
    .filter((option) => option.count > 0);
  const difficultyCollections = Object.entries(
    availableRouteCatalog.reduce((accumulator, route) => {
      const key = route.difficulty || 'Moderate';
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {})
  );
  const lengthCollections = Object.entries(
    availableRouteCatalog.reduce((accumulator, route) => {
      const key = route.lengthCategory || 'Weekend';
      accumulator[key] = (accumulator[key] || 0) + 1;
      return accumulator;
    }, {})
  );
  const filteredLibraryRoutes = useMemo(() => {
    // PERFORMANCE: Lazy-load route filtering - only compute when routes screen is opened
    if (!shouldComputeRoutes) {
      return [];
    }
    let routes = routeLibraryScopedCatalog;
    if (routeLibraryState.filter === 'favorites') routes = routes.filter((route) => route.isFavorite);
    else if (routeLibraryState.filter === 'saved') routes = routes.filter((route) => route.isSaved);
    else if (routeLibraryState.filter === 'completed') routes = routes.filter((route) => route.completionCount > 0);
    else if (routeLibraryState.filter === 'new') routes = routes.filter((route) => route.completionCount === 0);
    else if (routeLibraryState.filter === 'nearby')
      routes = isStatewideRouteShelf ? routeLibrarySecondaryBrowseRoutes : nearbyLibraryRoutes;
    else if (routeLibraryState.filter === 'custom') routes = routes.filter((route) => route.type === 'custom');

    if (routeLibraryState.state && routeLibraryState.state !== 'all') {
      routes = routes.filter((route) => route.state === routeLibraryState.state);
    }
    if (routeLibraryState.area && routeLibraryState.area !== 'all') {
      routes = routes.filter((route) => route.area === routeLibraryState.area);
    }
    if (routeLibraryState.category && routeLibraryState.category !== 'all') {
      routes = routes.filter((route) => route.categoryKeys?.includes(routeLibraryState.category));
    }
    if (routeLibraryState.driveStyle && routeLibraryState.driveStyle !== 'all') {
      routes = routes.filter((route) => route.driveStyleKey === routeLibraryState.driveStyle);
    }
    if (routeLibraryState.difficulty && routeLibraryState.difficulty !== 'all') {
      routes = routes.filter((route) => route.difficultyKey === routeLibraryState.difficulty);
    }
    if (routeLibraryState.length && routeLibraryState.length !== 'all') {
      routes = routes.filter((route) => route.lengthCategoryKey === routeLibraryState.length);
    }
    if (routeLibraryState.regionCollection && routeLibraryState.regionCollection !== 'all') {
      routes = routes.filter((route) => (route.regionCollection || route.region) === routeLibraryState.regionCollection);
    }

    return routes;
  }, [
    nearbyLibraryRoutes,
    isStatewideRouteShelf,
    routeLibraryState.area,
    routeLibraryState.category,
    routeLibraryState.difficulty,
    routeLibraryState.driveStyle,
    routeLibraryState.filter,
    routeLibraryState.length,
    routeLibraryState.regionCollection,
    routeLibraryState.scope,
    routeLibraryState.state,
    routeLibraryScopedCatalog,
    routeLibrarySecondaryBrowseRoutes,
    shouldComputeRoutes,
  ]);
  const sortedLibraryRoutes = useMemo(() => {
    // PERFORMANCE: Deferred by filteredLibraryRoutes guard above, but explicitly listed here for clarity
    if (!shouldComputeRoutes) {
      return [];
    }
    const routes = filteredLibraryRoutes.slice();
    if (routeLibraryState.sort === 'distance') {
      return routes.sort((first, second) => first.miles - second.miles);
    }
    if (routeLibraryState.sort === 'eta') {
      return routes.sort((first, second) => first.minutes - second.minutes);
    }
    if (routeLibraryState.sort === 'difficulty') {
      return routes.sort((first, second) => (difficultyOrder[first.difficulty] || 99) - (difficultyOrder[second.difficulty] || 99));
    }
    if (routeLibraryState.sort === 'recent') {
      return routes.sort((first, second) => (userProgress.recentlyViewedRouteIds.indexOf(first.id) === -1 ? 99 : userProgress.recentlyViewedRouteIds.indexOf(first.id)) - (userProgress.recentlyViewedRouteIds.indexOf(second.id) === -1 ? 99 : userProgress.recentlyViewedRouteIds.indexOf(second.id)));
    }
    return routes.sort((first, second) => Number(second.featured || second.isFavorite) - Number(first.featured || first.isFavorite));
  }, [difficultyOrder, filteredLibraryRoutes, routeLibraryState.sort, userProgress.recentlyViewedRouteIds, shouldComputeRoutes]);
  const routesFeedPreview = useMemo(
    () => sortedLibraryRoutes.slice(0, routeLibraryState.scope === 'all' ? 16 : 12),
    [routeLibraryState.scope, sortedLibraryRoutes]
  );
  const isZeroState = drives.length === 0;
  const weeklyGoalRemaining = Math.max(0, settings.weeklyGoalMiles - weekMiles);
  const isCompactDashboardViewport = SCREEN_HEIGHT < 820 || SCREEN_WIDTH < 390;
  const isVeryCompactDashboardViewport = SCREEN_HEIGHT < 740 || SCREEN_WIDTH < 360;
  const weeklyDriverScoreFallback = useMemo(() => createDefaultWeeklyDriverScore(), []);
  const dashboardActiveDayCount = useMemo(
    () => new Set(drives.map((drive) => getLocalDayKey(drive.completedAt || Date.now()))).size,
    [drives]
  );
  const dashboardIsEstablished = drives.length >= 10 || dashboardActiveDayCount >= 14;
  const dashboardIsSettled = drives.length >= 4 || dashboardActiveDayCount >= 6;
  const dashboardShouldShowExtendedGuidance = !dashboardIsEstablished || isZeroState;
  const dashboardShouldShowSupportCopy = !dashboardIsEstablished || isZeroState || Boolean(selectedDestination);
  const dashboardHasHeroSearchResults = searchQuery.trim().length > 0;

  const homeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    const timeGreeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    if (!settings.notifications) {
      return isZeroState ? `${timeGreeting}. Search when you're ready.` : `${timeGreeting}. Your dashboard is ready.`;
    }

    if (settings.greetingStyle === 'minimal') {
      return isZeroState ? 'Ready for your first scenic run.' : `${timeGreeting}. Precision driving starts here.`;
    }

    if (settings.greetingStyle === 'motivational') {
      if (isZeroState) return 'No drives logged yet. Start your first scenic run.';
      if (weeklyGoalRemaining > 0) return `You’re ${formatDistance(weeklyGoalRemaining, settings.units)} away from your weekly goal.`;
      return 'Momentum looks strong. Keep the week alive.';
    }

    if (isZeroState) return `${timeGreeting}, ready for your first scenic run?`;
    if (selectedRoute) return `${selectedRoute.name} is ready when you are.`;
    if (weeklyGoalRemaining > 0) {
      return `${getMeaningfulDashboardText(homeSuggestedRoute?.name, 'A featured route')} is a strong fit for today’s pace.`;
    }
    return `${timeGreeting}, your dashboard is warmed up and ready.`;
  }, [homeSuggestedRoute, isZeroState, selectedRoute, settings.greetingStyle, settings.notifications, settings.units, weeklyGoalRemaining]);
  const dashboardHeaderSubtitle =
    !isVeryCompactDashboardViewport && (!dashboardIsEstablished || isZeroState) ? homeGreeting : undefined;
  const dashboardAccentRoute = homeSuggestedRoute || featuredSpotlight || favoriteRoute || routeCatalog[0] || ROUTES[0] || null;
  const dashboardFeaturedRoute = featuredSpotlight || dashboardAccentRoute;
  const dashboardQuickActionLimit = isVeryCompactDashboardViewport ? 2 : dashboardIsEstablished ? 3 : 4;
  const weeklyDriverScoreGuide =
    'Measures weekly miles, consistency, drives, discovery, route variety, drive quality, achievement lift, and custom routes. Resets every Monday.';
  const dashboardQuickActions = [
    {
      id: 'dashboard-planner',
      label: 'Planner',
      meta: 'Browse scenic',
      accent: dashboardAccentRoute?.color || '#60a5fa',
      onPress: () => {
        const previewTarget = selectedDestination ? destinationSuggestedRoute || dashboardAccentRoute : dashboardFeaturedRoute;
        if (previewTarget) previewRoute(previewTarget);
      },
    },
    ...topSavedDestinations.slice(0, isCompactDashboardViewport ? 1 : 2).map((destination) => ({
      id: `dashboard-saved-${destination.id}`,
      label: getMeaningfulDashboardText(destination.label, destination.name, 'Saved destination'),
      meta: destination.isFavorite ? 'Pinned preset' : 'Saved preset',
      accent: destination.isFavorite ? '#22d3ee' : '#60a5fa',
      onPress: () => openSavedDestination(destination, 'map'),
    })),
    ...recentSearchItems.slice(0, 1).map((item) => ({
      id: `dashboard-recent-${item.id}`,
      label: getMeaningfulDashboardText(item.name, 'Recent search'),
      meta: 'Recent search',
      accent: item.accent || '#a855f7',
      onPress: () => openRecentSearchSelection(item),
    })),
  ].slice(0, dashboardQuickActionLimit);
  const dashboardHeroTitle = isZeroState ? 'Search your first destination' : 'Where to next?';
  const dashboardHeroHelper = isZeroState
    ? dashboardIsEstablished
      ? 'Search or open Planner to start driving.'
      : 'Search a destination or open a scenic route to start your first drive.'
    : dashboardIsEstablished
      ? selectedDestination
        ? 'Destination ready for a clean map handoff.'
        : 'Search or jump back into Planner.'
      : homeGreeting;
  const dashboardRecentTitle = isZeroState
    ? 'Recent activity will appear here'
    : getMeaningfulDashboardText(
        latestDriveRoute?.name,
        recentDestinationEntry?.name,
        dashboardAccentRoute?.name,
        'Recent activity'
      );
  const dashboardRecentMeta = isZeroState
    ? dashboardIsEstablished
      ? 'Start a drive to build weekly trends and recent history.'
      : 'Search a destination or open Planner to start building your history.'
    : latestDrive
      ? joinDashboardFragments(
          [formatDriveDate(latestDrive), formatDistance(latestDrive.miles, settings.units), `${latestDrive.minutes} min`],
          'Recent drive ready'
        )
      : recentDestinationEntry
        ? `${getMeaningfulDashboardText(recentDestinationEntry.name, 'Saved destination')} is ready in Explore.`
        : dashboardIsEstablished
          ? 'Ready for your next route preview.'
          : 'Search or preview a route to build your recent activity.';
  const dashboardRecentStatusLabel = isZeroState ? 'Fresh start' : `${drives.length} logged`;
  const dashboardRecentPlaceLabel = getMeaningfulDashboardText(
    recentDestinationEntry?.name,
    selectedDestination?.name,
    'Save a destination'
  );
  const dashboardRecentRouteLabel = getMeaningfulDashboardText(
    surfacedRecentViewedRoute?.tag,
    surfacedRecentViewedRoute?.name,
    latestDriveRoute?.name,
    'No route yet'
  );
  const dashboardSuggestedTitle = getMeaningfulDashboardText(
    selectedDestination ? selectedDestination.name : isZeroState ? dashboardFeaturedRoute?.name : dashboardAccentRoute?.name,
    'Planner ready'
  );
  const dashboardSuggestedCopy = selectedDestination
    ? destinationSuggestedRoute
      ? `${getMeaningfulDashboardText(destinationSuggestedRoute.name, 'Scenic preview')} is nearby as an optional scenic preview.`
      : 'Open Explore to center the map and continue from this destination.'
    : isZeroState
      ? joinDashboardFragments(
          [
            getMeaningfulDashboardText(dashboardFeaturedRoute?.region, 'Builder Drive'),
            dashboardIsEstablished ? 'Open Planner for nearby scenic routes' : 'Explore scenic drives in Planner mode',
          ],
          'Open Planner for nearby scenic routes'
        )
      : joinDashboardFragments(
          [
            getMeaningfulDashboardText(dashboardAccentRoute?.region, 'Builder Drive'),
            getMeaningfulDashboardText(
              dashboardAccentRoute?.recommendation,
              dashboardAccentRoute?.roadType,
              dashboardIsEstablished ? 'Ready to preview' : 'Suggested for today'
            ),
          ],
          dashboardIsEstablished ? 'Ready to preview' : 'Suggested for today'
        );
  
  // SAFETY: Create safe dashboard defaults before rendering to prevent undefined crashes
  const safeWeeklyDriverScoreFallback = DEFAULT_WEEKLY_DRIVER_SCORE_STORE ? { ...DEFAULT_WEEKLY_DRIVER_SCORE_STORE } : { score: 0, breakdown: [] };
  const safeDashboardWeeklyScore = weeklyDriverScore && typeof weeklyDriverScore === 'object' && weeklyDriverScore.score !== undefined ? weeklyDriverScore.score : 0;
  const safeDashboardWeeklyDelta = typeof weeklyDriverDelta === 'number' ? weeklyDriverDelta : 0;
  
  // SAFETY: Guard closeUnlockAchievements array and property access
  const safeCloseUnlockAchievement = Array.isArray(closeUnlockAchievements) && closeUnlockAchievements.length > 0 ? closeUnlockAchievements[0] : null;
  const dashboardAchievementTitle = getMeaningfulDashboardText(safeCloseUnlockAchievement?.name, 'First Mile');
  const dashboardAchievementCopy = isZeroState
    ? dashboardIsEstablished
      ? 'Your next drive opens the achievement archive.'
      : 'Your first drive unlocks the archive.'
    : getMeaningfulDashboardText(
        safeCloseUnlockAchievement?.goal,
        dashboardIsEstablished ? 'Progress updates after each drive.' : 'No recent progress yet.'
      );
  const dashboardAchievementAccent =
    safeCloseUnlockAchievement?.accent || (leadingAchievement && leadingAchievement.accent) || favoriteRoute?.color || '#60a5fa';
  const dashboardScoreDeltaLabel = `${safeDashboardWeeklyDelta >= 0 ? '+' : ''}${safeDashboardWeeklyDelta}`;

  // SAFETY: Ensure ACHIEVEMENT_DEFINITIONS exists before filtering
  const hiddenAchievementDefinitions = useMemo(
    () => (Array.isArray(ACHIEVEMENT_DEFINITIONS) ? ACHIEVEMENT_DEFINITIONS.filter((definition) => definition && definition.visibility === 'hidden') : []),
    []
  );
  const hiddenCoreAchievementIdSet = useMemo(
    () =>
      new Set(
        hiddenAchievementDefinitions
          .filter((definition) => definition.metric !== 'hiddenCoreUnlocks')
          .map((definition) => definition.id)
      ),
    [hiddenAchievementDefinitions]
  );

  const achievementStats = useMemo(() => {
    const routeDrives = drives.map((drive) => ({ drive, route: resolveDriveRoute(drive) })).filter((entry) => entry.route);
    const sortedRouteDrives = [...routeDrives].sort(
      (first, second) => getDriveCompletedDate(first.drive).getTime() - getDriveCompletedDate(second.drive).getTime()
    );
    const uniqueCompletedRouteIds = new Set();
    const uniqueCompletedRegions = new Set();
    const uniqueExplorationAreas = new Set();
    const uniqueViewedRegions = new Set();
    const uniqueRouteStyles = new Set();
    const routeCompletionCounts = {};
    const regionCompletionCounts = {};
    const discoveredAreas = new Set();
    let newAreaDriveCount = 0;
    let scenicSessionStreak = 0;
    let scenicConsecutiveSessions = 0;

    routeDrives.forEach(({ drive, route }) => {
      if (route.id) {
        uniqueCompletedRouteIds.add(route.id);
        routeCompletionCounts[route.id] = (routeCompletionCounts[route.id] || 0) + 1;
      }

      const areaKey = getAchievementAreaKey(route);
      if (areaKey) {
        uniqueCompletedRegions.add(areaKey);
        uniqueExplorationAreas.add(areaKey);
        regionCompletionCounts[areaKey] = (regionCompletionCounts[areaKey] || 0) + 1;
      }

      uniqueRouteStyles.add(getAchievementRouteStyleKey(route, drive));
    });

    userProgress.recentlyViewedRouteIds.forEach((routeId) => {
      const areaKey = getAchievementAreaKey(routeById[routeId]);
      if (!areaKey) return;
      uniqueViewedRegions.add(areaKey);
      uniqueExplorationAreas.add(areaKey);
    });

    userProgress.plannedRouteIds.forEach((routeId) => {
      const areaKey = getAchievementAreaKey(routeById[routeId]);
      if (areaKey) {
        uniqueExplorationAreas.add(areaKey);
      }
    });

    sortedRouteDrives.forEach(({ drive, route }) => {
      const areaKey = getAchievementAreaKey(route);
      if (areaKey && !discoveredAreas.has(areaKey)) {
        discoveredAreas.add(areaKey);
        newAreaDriveCount += 1;
      }

      if (isScenicAchievementRoute(route, drive)) {
        scenicSessionStreak += 1;
        scenicConsecutiveSessions = Math.max(scenicConsecutiveSessions, scenicSessionStreak);
      } else {
        scenicSessionStreak = 0;
      }
    });

    const averageSpeeds = routeDrives.map((entry) => getAverageSpeed(entry.drive.miles, entry.drive.minutes));
    const perfectPaceRuns = routeDrives.filter(
      ({ drive, route }) => Math.abs(drive.minutes - getRouteEstimatedMinutes(route)) <= 8
    ).length;
    const precisionRuns = routeDrives.filter(
      ({ drive, route }) => Math.abs(drive.minutes - getRouteEstimatedMinutes(route)) <= 5
    ).length;
    const savedOrPlannedRouteIds = new Set([...(userProgress.savedRouteIds || []), ...(userProgress.plannedRouteIds || [])]);
    const completedSavedOrPlannedRoutes = new Set(
      routeDrives
        .filter(({ route }) => route?.id && savedOrPlannedRouteIds.has(route.id))
        .map(({ route }) => route.id)
    ).size;
    const longestDriveMiles = Math.max(0, ...drives.map((drive) => Number(drive.miles || 0)));
    const driveDayPeriods = new Set(drives.map((drive) => getDriveDayPeriod(drive)));
    const morningDrives = drives.filter((drive) => getDriveDayPeriod(drive) === 'morning').length;
    const backgroundRecoveryDrives = drives.filter((drive) => drive.source === 'background-recovery').length;

    return {
      totalMiles,
      bestDayMiles,
      weekMiles,
      completedDrives: drives.length,
      loopCompletions: routeDrives.filter(({ route }) => route.type === 'loop').length,
      scenicRoutesCompleted: routeDrives.filter(({ route, drive }) => isScenicAchievementRoute(route, drive)).length,
      coastalRoutesCompleted: routeDrives.filter(({ route }) => route.scenicTags?.includes('Coastal')).length,
      vineyardRoutesCompleted: routeDrives.filter(({ route }) => route.scenicTags?.includes('Vineyards')).length,
      redwoodRoutesCompleted: routeDrives.filter(({ route }) => route.scenicTags?.includes('Redwoods')).length,
      mountainRoutesCompleted: routeDrives.filter(({ route }) => route.scenicTags?.includes('Mountain')).length,
      uniqueRoutesCompleted: uniqueCompletedRouteIds.size,
      featuredRoutesCompleted: featuredRoutes.filter((route) => uniqueCompletedRouteIds.has(route.id)).length,
      uniqueRouteStylesCompleted: uniqueRouteStyles.size,
      completedSavedOrPlannedRoutes,
      driveDays: new Set(drives.map((drive) => getLocalDayKey(drive.completedAt || Date.now()))).size,
      streak,
      weekendDriveDays: new Set(
        drives
          .filter((drive) => {
            const day = getDriveCompletedDate(drive).getDay();
            return day === 0 || day === 6;
          })
          .map((drive) => getLocalDayKey(drive.completedAt || Date.now()))
      ).size,
      morningDrives,
      sunriseDrives: drives.filter((drive) => drive.timeOfDay === 'Sunrise').length,
      goldenHourDrives: drives.filter((drive) => drive.timeOfDay === 'Golden Hour').length,
      nightDrives: drives.filter((drive) => drive.timeOfDay === 'Night').length,
      midnightDrives: drives.filter((drive) => {
        const hour = getDriveCompletedDate(drive).getHours();
        return hour < 2 || hour >= 23;
      }).length,
      fullDayCoverage: driveDayPeriods.size,
      uniqueRegionsCompleted: uniqueCompletedRegions.size,
      uniqueExplorationAreas: uniqueExplorationAreas.size,
      plannedRoutes: userProgress.plannedRouteIds.length,
      savedRoutes: userProgress.savedRouteIds.length,
      recentlyViewedRoutes: userProgress.recentlyViewedRouteIds.length,
      uniqueRegionsViewed: uniqueViewedRegions.size,
      newAreaDriveCount,
      repeatRegionMaxCount: Math.max(0, ...Object.values(regionCompletionCounts)),
      repeatFavoriteRouteMaxCount: Math.max(0, ...Object.values(routeCompletionCounts)),
      backgroundRecoveryDrives,
      scenicConsecutiveSessions,
      backroadsScenicDrives: routeDrives.filter(({ route, drive }) => isBackroadsAchievementRoute(route, drive)).length,
      smoothLongDrives: routeDrives.filter(({ drive }) => {
        const speed = getAverageSpeed(drive.miles, drive.minutes);
        return drive.miles >= 25 && drive.minutes >= 40 && speed >= 28 && speed <= 46;
      }).length,
      smoothCruiserRuns: routeDrives.filter(({ drive }) => {
        const speed = getAverageSpeed(drive.miles, drive.minutes);
        return speed >= 28 && speed <= 42;
      }).length,
      efficientRuns: routeDrives.filter(({ drive }) => getAverageSpeed(drive.miles, drive.minutes) >= 34).length,
      fastestLoopMph: Math.max(
        0,
        ...routeDrives
          .filter(({ route }) => route.type === 'loop')
          .map(({ drive }) => getAverageSpeed(drive.miles, drive.minutes))
      ),
      perfectPaceRuns,
      lowStopProxyRuns: routeDrives.filter(({ drive }) => getAverageSpeed(drive.miles, drive.minutes) >= 36).length,
      mountainOrTrackRuns: routeDrives.filter(({ route }) => route.type === 'track' || route.scenicTags?.includes('Mountain')).length,
      favoriteRoutes: userProgress.favoriteRouteIds.length,
      longestDriveMiles,
      demoModeEnabled: settings.demoMode ? 1 : 0,
      precisionRuns,
      averageSpeeds,
    };
  }, [
    drives,
    featuredRoutes,
    resolveDriveRoute,
    routeById,
    settings.demoMode,
    streak,
    totalMiles,
    userProgress.favoriteRouteIds.length,
    userProgress.plannedRouteIds,
    userProgress.recentlyViewedRouteIds,
    userProgress.savedRouteIds,
    weekMiles,
    bestDayMiles,
  ]);

  const achievements = useMemo(() => {
    // SAFETY: Guard against undefined achievementStats and ACHIEVEMENT_DEFINITIONS during hydration
    if (!Array.isArray(ACHIEVEMENT_DEFINITIONS) || !achievementStats || typeof achievementStats !== 'object') {
      return [];
    }

    const buildAchievement = (definition, currentValueOverride = null) => {
      if (!definition || typeof definition !== 'object') return null;
      
      const currentValue =
        currentValueOverride !== null
          ? currentValueOverride
          : definition.metric === 'demoModeEnabled'
            ? achievementStats.demoModeEnabled
            : achievementStats[definition.metric] || 0;
      const progress = definition.target > 0 ? Math.min(100, Math.round((currentValue / definition.target) * 100)) : 0;
      const unlocked = currentValue >= definition.target && definition.target > 0;
      const unlockedAt = achievementStore.unlockedAtById?.[definition.id] || null;
      const remaining = Math.max(0, definition.target - currentValue);

      return {
        ...definition,
        currentValue,
        progress,
        unlocked,
        unlockedAt,
        lane: definition.category,
        metric:
          definition.metric === 'fastestLoopMph'
            ? formatSpeed(currentValue, settings.units)
            : `${Math.min(currentValue, definition.target)} / ${definition.target}`,
        delta: unlocked ? 'Unlocked' : `${remaining} to go`,
        trend: buildProgressTrend(progress),
      };
    };

    const baseAchievements = ACHIEVEMENT_DEFINITIONS
      .filter((definition) => definition && definition.metric !== 'hiddenCoreUnlocks')
      .map((definition) => buildAchievement(definition))
      .filter(Boolean);
    const hiddenCoreUnlocks = baseAchievements.filter(
      (achievement) => achievement && hiddenCoreAchievementIdSet && hiddenCoreAchievementIdSet.has(achievement.id) && achievement.unlocked
    ).length;
    const byId = new Map(baseAchievements.map((achievement) => [achievement?.id, achievement]).filter(([id]) => id));

    ACHIEVEMENT_DEFINITIONS
      .filter((definition) => definition && definition.metric === 'hiddenCoreUnlocks')
      .forEach((definition) => {
        byId.set(definition.id, buildAchievement(definition, hiddenCoreUnlocks));
      });

    return (Array.isArray(ACHIEVEMENT_DEFINITIONS) ? ACHIEVEMENT_DEFINITIONS : [])
      .map((definition) => byId.get(definition?.id))
      .filter(Boolean);
  }, [achievementStats, achievementStore.unlockedAtById, hiddenCoreAchievementIdSet, settings.units]);

  // SAFETY: Guard against undefined achievements array during hydration
  const safeAchievements = Array.isArray(achievements) ? achievements : [];
  const visibleAchievements = useMemo(
    () => safeAchievements.filter((achievement) => achievement && achievement.visibility !== 'hidden'),
    [safeAchievements]
  );
  const secretAchievements = useMemo(
    () => safeAchievements.filter((achievement) => achievement && achievement.visibility === 'hidden'),
    [safeAchievements]
  );
  const revealedSecretAchievementIds = useMemo(
    () => new Set(achievementStore.revealedSecretIds || []),
    [achievementStore.revealedSecretIds]
  );
  // SAFETY: Guard secretAchievements array
  const unlockedSecretAchievements = useMemo(
    () => {
      const safeAchievements = Array.isArray(secretAchievements) ? secretAchievements : [];
      return safeAchievements.filter((achievement) => achievement && achievement.unlocked);
    },
    [secretAchievements]
  );
  // SAFETY: Guard unlockedSecretAchievements array
  const revealedSecretAchievements = useMemo(
    () => {
      const safeAchievements = Array.isArray(unlockedSecretAchievements) ? unlockedSecretAchievements : [];
      return safeAchievements.filter((achievement) => achievement && revealedSecretAchievementIds.has(achievement.id));
    },
    [revealedSecretAchievementIds, unlockedSecretAchievements]
  );
  // SAFETY: Guard unlockedSecretAchievements array
  const pendingSecretRevealAchievements = useMemo(
    () => {
      const safeAchievements = Array.isArray(unlockedSecretAchievements) ? unlockedSecretAchievements : [];
      return safeAchievements
        .filter((achievement) => achievement && !revealedSecretAchievementIds.has(achievement.id))
        .sort((first, second) => getTimestampMs(second?.unlockedAt) - getTimestampMs(first?.unlockedAt));
    },
    [revealedSecretAchievementIds, unlockedSecretAchievements]
  );
  // SAFETY: Guard visibleAchievements array in archive
  const visibleAchievementArchive = useMemo(
    () => {
      const safeAchievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
      return [...safeAchievements];
    },
    [visibleAchievements]
  );
  // SAFETY: Guard arrays before combining
  const achievementArchive = useMemo(
    () => {
      const safeVisible = Array.isArray(visibleAchievementArchive) ? visibleAchievementArchive : [];
      const safeRevealed = Array.isArray(revealedSecretAchievements) ? revealedSecretAchievements : [];
      return [...safeVisible, ...safeRevealed];
    },
    [revealedSecretAchievements, visibleAchievementArchive]
  );
  // SAFETY: Guard array length access
  const archivedAchievementCount = Array.isArray(visibleAchievementArchive) ? visibleAchievementArchive.length : 0;
  // SAFETY: Guard array access for unlocked counts
  const visibleAchievementsUnlocked = (Array.isArray(visibleAchievements) ? visibleAchievements : []).filter((achievement) => achievement && achievement.unlocked).length;
  const achievementsUnlocked = (Array.isArray(safeAchievements) ? safeAchievements : []).filter((achievement) => achievement && achievement.unlocked).length;
  const secretAchievementsUnlocked = Array.isArray(unlockedSecretAchievements) ? unlockedSecretAchievements.length : 0;
  // SAFETY: Guard visibleAchievements array and property access
  const closeUnlockAchievements = useMemo(
    () => {
      const achievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
      return achievements
        .filter((achievement) => achievement && !achievement.unlocked)
        .sort((first, second) => (second?.progress || 0) - (first?.progress || 0))
        .slice(0, 3);
    },
    [visibleAchievements]
  );
  // SAFETY: Guard visibleAchievements array in featured selection
  const featuredVisibleAchievements = useMemo(() => {
    const safeAchievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
    const prioritized = [...safeAchievements].sort((first, second) => {
      const firstUnlocked = first && first.unlocked;
      const secondUnlocked = second && second.unlocked;
      if (firstUnlocked !== secondUnlocked) {
        return firstUnlocked ? 1 : -1;
      }
      if (!firstUnlocked && !secondUnlocked && (first?.progress || 0) !== (second?.progress || 0)) {
        return (second?.progress || 0) - (first?.progress || 0);
      }
      return getTimestampMs(second?.unlockedAt) - getTimestampMs(first?.unlockedAt);
    });
    return prioritized.slice(0, 4);
  }, [visibleAchievements]);
  // SAFETY: Guard array length and reduce operations
  const achievementCompletionAvg = Array.isArray(visibleAchievementArchive) && visibleAchievementArchive.length
    ? Math.round(visibleAchievementArchive.reduce((total, achievement) => total + ((achievement && achievement.progress) || 0), 0) / visibleAchievementArchive.length)
    : 0;
  // SAFETY: Guard array access and sort operations
  const leadingAchievement =
    (Array.isArray(visibleAchievementArchive) && visibleAchievementArchive.length > 0 ?
      [...visibleAchievementArchive].sort((first, second) => (second?.progress || 0) - (first?.progress || 0))[0]
      : null) ||
    (Array.isArray(visibleAchievementArchive) && visibleAchievementArchive[0]) ||
    (Array.isArray(visibleAchievements) && visibleAchievements[0]) ||
    (Array.isArray(achievements) && achievements[0]) ||
    { name: 'First Mile', accent: '#60a5fa', progress: 0 };
  // SAFETY: Guard array length checks and map operations
  const achievementMomentumSeries = (Array.isArray(visibleAchievementArchive) && visibleAchievementArchive.length > 0 ? visibleAchievementArchive : (Array.isArray(visibleAchievements) ? visibleAchievements : []))
    .slice(0, 7)
    .map((achievement) => (achievement && typeof achievement === 'object') ? (achievement.progress || 0) : 0);
  // SAFETY: Guard array before mapping
  // SAFETY: Guard visibleAchievements array and property access
  const achievementCategoryOrder = useMemo(
    () => {
      const safeAchievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
      return Array.from(new Set(safeAchievements.map((achievement) => achievement?.category).filter(Boolean)));
    },
    [visibleAchievements]
  );
  // SAFETY: Guard visibleAchievements array in grouping
  const achievementGroups = useMemo(
    () => {
      const safeAchievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
      const safeCategoryOrder = Array.isArray(achievementCategoryOrder) ? achievementCategoryOrder : [];
      return safeCategoryOrder
        .map((category) => {
          const items = safeAchievements.filter((achievement) => achievement && achievement.category === category);
          const unlockedCount = items.filter((achievement) => achievement && achievement.unlocked).length;
          const avgProgress = items.length
            ? Math.round(items.reduce((total, achievement) => total + ((achievement?.progress) || 0), 0) / items.length)
            : 0;
          const firstWithProgress = items.find((achievement) => (achievement?.progress || 0) > 0);
          const accent = firstWithProgress?.accent || items[0]?.accent || '#a855f7';

          return {
            category,
            items,
            unlockedCount,
            avgProgress,
            accent,
          };
        })
        .filter((group) => group && group.items && group.items.length > 0);
    },
    [achievementCategoryOrder, visibleAchievements]
  );
  // SAFETY: Guard achievementArchive array
  const recentAchievementTimeline = useMemo(() => {
    const safeArchive = Array.isArray(achievementArchive) ? achievementArchive : [];
    const unlockedItems = [...safeArchive]
      .filter((achievement) => achievement && achievement.unlockedAt)
      .sort((first, second) => new Date(second?.unlockedAt || 0).getTime() - new Date(first?.unlockedAt || 0).getTime())
      .slice(0, 4);

    if (unlockedItems.length > 0) return unlockedItems;
    const safeCloseUnlocks = Array.isArray(closeUnlockAchievements) ? closeUnlockAchievements : [];
    return safeCloseUnlocks.slice(0, 4);
  }, [achievementArchive, closeUnlockAchievements]);
  // SAFETY: Guard visibleAchievements array in archive items
  const achievementArchiveItems = useMemo(() => {
    const safeAchievements = Array.isArray(visibleAchievements) ? visibleAchievements : [];
    let items = [...safeAchievements];

    if (achievementArchiveCategory !== 'all') {
      items = items.filter((achievement) => achievement && achievement.category === achievementArchiveCategory);
    }

    if (achievementArchiveProgressFilter === 'in-progress') {
      items = items.filter((achievement) => achievement && !achievement.unlocked && (achievement.progress || 0) > 0);
    } else if (achievementArchiveProgressFilter === 'completed') {
      items = items.filter((achievement) => achievement && achievement.unlocked);
    } else if (achievementArchiveProgressFilter === 'available') {
      items = items.filter((achievement) => achievement && !achievement.unlocked);
    }

    return items.sort((first, second) => {
      if (achievementArchiveSort === 'completed') {
        return getTimestampMs(second?.unlockedAt) - getTimestampMs(first?.unlockedAt);
      }
      if (achievementArchiveSort === 'alphabetical') {
        return (first?.name || '').localeCompare(second?.name || '');
      }
      const firstLocked = !(first?.unlocked);
      const secondLocked = !(second?.unlocked);
      if (firstLocked !== secondLocked) {
        return firstLocked ? -1 : 1;
      }
      if (firstLocked && secondLocked && (first?.progress || 0) !== (second?.progress || 0)) {
        return (second?.progress || 0) - (first?.progress || 0);
      }
      return getTimestampMs(second?.unlockedAt) - getTimestampMs(first?.unlockedAt);
    });
  }, [
    achievementArchiveCategory,
    achievementArchiveProgressFilter,
    achievementArchiveSort,
    visibleAchievements,
  ]);
  const weeklyDriverScore = useMemo(() => {
    // PERFORMANCE: Lazy-load weekly score - only compute when dashboard screen is opened
    if (!shouldComputeDashboard) {
      return createDefaultWeeklyDriverScore();
    }
    const weekStartDate = new Date();
    weekStartDate.setHours(0, 0, 0, 0);
    const weekDay = weekStartDate.getDay();
    const diffToMonday = weekDay === 0 ? -6 : 1 - weekDay;
    weekStartDate.setDate(weekStartDate.getDate() + diffToMonday);

    const previousWeekStart = new Date(weekStartDate);
    previousWeekStart.setDate(previousWeekStart.getDate() - 7);
    const previousWeekEnd = new Date(weekStartDate);
    previousWeekEnd.setMilliseconds(-1);

    const currentWeekDrives = drives.filter((drive) => getDriveCompletedDate(drive) >= weekStartDate);
    const previousWeekDrives = drives.filter((drive) => {
      const completedDate = getDriveCompletedDate(drive);
      return completedDate >= previousWeekStart && completedDate <= previousWeekEnd;
    });
    const uniqueWeekRoutes = new Set(currentWeekDrives.map((drive) => drive.routeId).filter(Boolean));
    const uniqueWeekRegions = new Set(
      currentWeekDrives.map((drive) => resolveDriveRoute(drive)?.region).filter(Boolean)
    );
    const currentWeekCustomRoutes = (customRoutesStore.routes || []).filter((route) => {
      const createdAt = route.createdAt ? new Date(route.createdAt) : null;
      return createdAt && createdAt >= weekStartDate;
    });
    const weeklyAvgSpeed =
      currentWeekDrives.length > 0
        ? currentWeekDrives.reduce((total, drive) => total + getAverageSpeed(drive.miles, drive.minutes), 0) / currentWeekDrives.length
        : 0;
    // SAFETY: Guard closeUnlockAchievements array before reduce
  const weeklyAchievementLift = (Array.isArray(closeUnlockAchievements) ? closeUnlockAchievements : []).slice(0, 3).reduce((total, achievement) => total + ((achievement?.progress) || 0), 0);

    const breakdown = [
      {
        key: 'miles',
        label: 'Weekly miles',
        value: Math.min(25, Math.round((weekMiles / Math.max(settings.weeklyGoalMiles || 1, 1)) * 25)),
      },
      {
        key: 'consistency',
        label: 'Consistency',
        value: Math.min(16, streak * 2),
      },
      {
        key: 'drives',
        label: 'Completed drives',
        value: Math.min(16, currentWeekDrives.length * 4),
      },
      {
        key: 'discovery',
        label: 'Discovery',
        value: Math.min(12, uniqueWeekRegions.size * 4),
      },
      {
        key: 'routes',
        label: 'Route variety',
        value: Math.min(10, uniqueWeekRoutes.size * 3),
      },
      {
        key: 'pace',
        label: 'Drive quality',
        value:
          currentWeekDrives.length === 0
            ? 0
            : weeklyAvgSpeed >= 28 && weeklyAvgSpeed <= 48
              ? 10
              : weeklyAvgSpeed > 0
                ? 6
                : 0,
      },
      {
        key: 'achievements',
        label: 'Achievement lift',
        value: Math.min(6, Math.round(weeklyAchievementLift / 60)),
      },
      {
        key: 'custom',
        label: 'Custom routes',
        value: Math.min(5, currentWeekCustomRoutes.length * 5),
      },
    ];

    const score = Math.min(100, breakdown.reduce((total, item) => total + item.value, 0));
    const previousWeekMiles = previousWeekDrives.reduce((total, drive) => total + drive.miles, 0);
    const previousWeekScore = Math.min(
      100,
      Math.round(
        Math.min(25, (previousWeekMiles / Math.max(settings.weeklyGoalMiles || 1, 1)) * 25) +
          Math.min(16, Math.max(0, streak - 1) * 2) +
          Math.min(16, previousWeekDrives.length * 4)
      )
    );
    const topBreakdown = breakdown.slice().sort((first, second) => second.value - first.value)[0];

    return createDefaultWeeklyDriverScore({
      weekKey: getWeekKey(),
      score,
      tier: getWeeklyDriverTier(score),
      delta: score - previousWeekScore,
      breakdown,
      summary:
        score === 0
          ? 'Start a first drive, search a destination, or save a preset to begin building your weekly score.'
          : `${topBreakdown?.label || 'Momentum'} is the biggest contributor to this week’s score.`,
    });
  }, [
    closeUnlockAchievements,
    customRoutesStore.routes,
    drives,
    resolveDriveRoute,
    settings.weeklyGoalMiles,
    streak,
    weekMiles,
    shouldComputeDashboard,
  ]);
  const safeWeeklyDriverScore = useMemo(
    () => {
      // SAFETY: Guard against undefined weeklyDriverScore - prevent object spread on undefined
      if (!weeklyDriverScore || typeof weeklyDriverScore !== 'object') {
        return createDefaultWeeklyDriverScore({
          rank: 'New Driver',
          tier: 'New Driver',
          breakdown: Array.isArray(weeklyDriverScoreFallback?.breakdown) ? weeklyDriverScoreFallback.breakdown : [],
        });
      }
      
      const fallbackBreakdown = Array.isArray(weeklyDriverScoreFallback?.breakdown) ? weeklyDriverScoreFallback.breakdown : [];
      return createDefaultWeeklyDriverScore({
        rank: 'New Driver',
        tier: 'New Driver',
        ...weeklyDriverScore,
        breakdown:
          Array.isArray(weeklyDriverScore.breakdown) && weeklyDriverScore.breakdown.length > 0
            ? weeklyDriverScore.breakdown
            : fallbackBreakdown,
      });
    },
    [weeklyDriverScore, weeklyDriverScoreFallback?.breakdown]
  );
  const weeklyDriverTopSignals = useMemo(() => {
    // SAFETY: Guard breakdown array before processing
    const signalLimit = isCompactDashboardViewport ? 2 : 3;
    const breakdown = safeWeeklyDriverScore && Array.isArray(safeWeeklyDriverScore.breakdown) ? safeWeeklyDriverScore.breakdown : [];
    const sortedSignals = breakdown
      .slice()
      .sort((first, second) => (second?.value || 0) - (first?.value || 0));
    const earnedSignals = sortedSignals.filter((item) => (item?.value || 0) > 0).slice(0, signalLimit);
    return earnedSignals.length > 0 ? earnedSignals : sortedSignals.slice(0, signalLimit);
  }, [isCompactDashboardViewport, safeWeeklyDriverScore]);
  const weeklyDriverDelta = useMemo(() => {
    if (!shouldComputeDashboard) return 0;
    // SAFETY: Guard all object accesses
    const previousWeek = new Date();
    previousWeek.setDate(previousWeek.getDate() - 7);
    const previousWeekKey = getWeekKey(previousWeek);
    const safeHistory = weeklyDriverScoreStore && typeof weeklyDriverScoreStore === 'object' ? weeklyDriverScoreStore.historyByWeekKey : null;
    const previousStored = (safeHistory && safeHistory[previousWeekKey] && typeof safeHistory[previousWeekKey] === 'object') ? (safeHistory[previousWeekKey].score || 0) : 0;
    const currentScore = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? (safeWeeklyDriverScore.score || 0) : 0;
    return currentScore - previousStored;
  }, [safeWeeklyDriverScore.score, weeklyDriverScoreStore.historyByWeekKey, shouldComputeDashboard]);

  useEffect(() => {
    if (!pendingDriveCompletion) return;

    const unlockedVisibleAchievements = achievements.filter(
      (achievement) =>
        achievement.visibility !== 'hidden' &&
        achievement.unlocked &&
        !pendingDriveCompletion.previousUnlockedIds.includes(achievement.id)
    );
    const unlockedSecretAchievements = achievements.filter(
      (achievement) =>
        achievement.visibility === 'hidden' &&
        achievement.unlocked &&
        !pendingDriveCompletion.previousUnlockedIds.includes(achievement.id)
    );
    const unlockedRouteLanes = smartRouteProgressionLanes.filter(
      (lane) =>
        lane.unlocked && !(pendingDriveCompletion.previousUnlockedRouteLaneIds || []).includes(lane.id)
    );
    const scenicScore = getDriveScenicScore(pendingDriveCompletion.drive, pendingDriveCompletion.route);
    const streakDelta = Math.max(0, streak - pendingDriveCompletion.previousStreak);
    // SAFETY: Ensure safeWeeklyDriverScore exists before accessing .score property
    const safeWeeklyScoreValue = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? (safeWeeklyDriverScore.score || 0) : 0;
    const weeklyScoreDelta = safeWeeklyScoreValue - (pendingDriveCompletion.previousWeeklyScore || 0);
    const xpEarned = getDriveExperienceReward({
      drive: pendingDriveCompletion.drive,
      unlockedCount: unlockedVisibleAchievements.length + unlockedSecretAchievements.length + unlockedRouteLanes.length,
      streakDelta,
      weeklyScoreDelta,
    });
    const totalExperience = Math.round(totalMiles * 14 + drives.length * 28 + achievementsUnlocked * 36 + streak * 22);

    setDriveCompletionSummary({
      ...pendingDriveCompletion,
      unlockedAchievements: unlockedVisibleAchievements,
      unlockedSecretAchievements,
      unlockedRouteLanes,
      scenicScore,
      streakDelta,
      currentStreak: streak,
      weeklyScore: safeWeeklyScoreValue,
      weeklyScoreDelta,
      xpEarned,
      totalExperience,
      currentLevel: getExperienceLevel(totalExperience),
      previousLevel: getExperienceLevel(Math.max(0, totalExperience - xpEarned)),
    });
    setPendingDriveCompletion(null);
  }, [
    achievements,
    achievementsUnlocked,
    drives.length,
    pendingDriveCompletion,
    smartRouteProgressionLanes,
    streak,
    totalMiles,
    safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0,
  ]);

  useEffect(() => {
    if (!hydrated) return;

    const unlockedAchievements = achievements.filter((achievement) => achievement.unlocked);
    const unlockedIds = new Set(unlockedAchievements.map((achievement) => achievement.id));

    if (!achievementUnlocksReadyRef.current) {
      previousUnlockedIdsRef.current = unlockedIds;
      achievementUnlocksReadyRef.current = true;
      return;
    }

    const newlyUnlocked = unlockedAchievements.filter((achievement) => !previousUnlockedIdsRef.current.has(achievement.id));
    previousUnlockedIdsRef.current = unlockedIds;
    const newlyUnlockedVisible = newlyUnlocked.filter((achievement) => achievement.visibility !== 'hidden');

    if (
      newlyUnlockedVisible.length === 0 ||
      !settings.achievementAlerts ||
      pendingDriveCompletion ||
      driveCompletionSummary
    ) {
      return;
    }

    showToast({
      title: newlyUnlockedVisible.length > 1 ? `${newlyUnlockedVisible.length} achievements unlocked` : 'Achievement unlocked',
      message:
        newlyUnlockedVisible.length > 1
          ? `${newlyUnlockedVisible[0].name} and ${newlyUnlockedVisible.length - 1} more joined your archive.`
          : newlyUnlockedVisible[0].name,
      accent: newlyUnlockedVisible[0].accent,
      duration: 3200,
    });
  }, [
    achievements,
    driveCompletionSummary,
    hydrated,
    pendingDriveCompletion,
    settings.achievementAlerts,
    showToast,
  ]);

  useEffect(() => {
    if (
      !hydrated ||
      pendingDriveCompletion ||
      driveCompletionSummary ||
      activeSecretAchievementReveal ||
      secretAchievementRevealQueue.length > 0 ||
      pendingSecretRevealAchievements.length === 0
    ) {
      return;
    }

    const [nextReveal, ...remaining] = pendingSecretRevealAchievements;
    setActiveSecretAchievementReveal(nextReveal);
    setSecretAchievementRevealQueue(remaining);
  }, [
    activeSecretAchievementReveal,
    driveCompletionSummary,
    hydrated,
    pendingDriveCompletion,
    pendingSecretRevealAchievements,
    secretAchievementRevealQueue.length,
  ]);

  const dismissSecretAchievementReveal = useCallback(() => {
    if (!activeSecretAchievementReveal) return;

    updateAchievementStore((prev) => ({
      ...prev,
      revealedSecretIds: uniqueArray([...(prev.revealedSecretIds || []), activeSecretAchievementReveal.id]),
    }));

    if (secretAchievementRevealQueue.length > 0) {
      const [nextReveal, ...remaining] = secretAchievementRevealQueue;
      setActiveSecretAchievementReveal(nextReveal);
      setSecretAchievementRevealQueue(remaining);
      return;
    }

    setActiveSecretAchievementReveal(null);
    setSecretAchievementRevealQueue([]);
  }, [activeSecretAchievementReveal, secretAchievementRevealQueue, updateAchievementStore]);

  useEffect(() => {
    if (!hydrated) return;

    updateWeeklyDriverScoreStore((prev) => {
      // SAFETY: Guard all property accesses to safeWeeklyDriverScore
      const safeWeekKey = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.weekKey : null;
      const safeScore = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? (safeWeeklyDriverScore.score || 0) : 0;
      const safeTier = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? (safeWeeklyDriverScore.tier || 'New Driver') : 'New Driver';
      const safeSummary = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? (safeWeeklyDriverScore.summary || '') : '';
      const safeBreakdown = safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' && Array.isArray(safeWeeklyDriverScore.breakdown) ? safeWeeklyDriverScore.breakdown : [];
      
      if (!safeWeekKey) return prev;
      
      const currentEntry = prev.historyByWeekKey?.[safeWeekKey];
      const isUnchanged =
        currentEntry?.score === safeScore &&
        currentEntry?.tier === safeTier &&
        currentEntry?.summary === safeSummary &&
        isSameBreakdownSnapshot(currentEntry?.breakdown, safeBreakdown);

      if (isUnchanged) {
        return prev;
      }

      return {
        ...prev,
        historyByWeekKey: {
          ...(prev.historyByWeekKey || {}),
          [safeWeekKey]: {
            score: safeScore,
            tier: safeTier,
            breakdown: safeBreakdown,
            summary: safeSummary,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, [hydrated, safeWeeklyDriverScore]);

  const liveMapTelemetryItems = useMemo(() => {
    const items = [
      { label: 'Heading', value: liveHeadingLabel },
      { label: 'Today', value: formatDistance(milesToday, settings.units) },
    ];

    if (!isMinimalTelemetry) {
      items.push({ label: 'Avg', value: formatSpeed(averageSpeedToday, settings.units) });
      items.push({ label: 'Session', value: formatDistance(passiveTracking.sessionMiles, settings.units) });
    }

    if (isAdvancedTelemetry) {
      items.push({ label: 'Max', value: formatSpeed(maxSpeedToday, settings.units) });
    }

    return items;
  }, [
    averageSpeedToday,
    isAdvancedTelemetry,
    isMinimalTelemetry,
    liveHeadingLabel,
    maxSpeedToday,
    milesToday,
    passiveTracking.sessionMiles,
    settings.units,
  ]);
  const driveMetricCards = useMemo(() => {
    const items = [
      { label: 'Elapsed', value: `${routeSessionMinutes} min` },
      { label: 'Completed', value: formatDistance(routeSessionMiles, settings.units) },
    ];

    if (!isMinimalTelemetry) {
      items.push({ label: activeRouteSession?.mode === 'destination' ? 'Mode' : 'Waypoints', value: nextWaypoint });
      if (driveCurrentRoadName) {
        items.push({ label: 'Road', value: driveCurrentRoadName });
      }
      items.push({ label: 'Elevation', value: elevationGain });
    }

    if (isAdvancedTelemetry) {
      items.push({ label: 'Avg speed', value: formatSpeed(routeAverageSpeedMph, settings.units) });
      items.push({ label: 'Max today', value: formatSpeed(maxSpeedToday, settings.units) });
    }

    return items;
  }, [
    activeRouteSession?.mode,
    driveCurrentRoadName,
    elevationGain,
    isAdvancedTelemetry,
    isMinimalTelemetry,
    maxSpeedToday,
    nextWaypoint,
    routeAverageSpeedMph,
    routeSessionMiles,
    routeSessionMinutes,
    settings.units,
  ]);
  const telemetrySummaryLine = useMemo(
    () => liveMapTelemetryItems.slice(0, 3).map((item) => `${item.label} ${item.value}`).join(' • '),
    [liveMapTelemetryItems]
  );
  const telemetrySheetTranslateY = mapTelemetrySheetProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [MAP_TELEMETRY_SHEET_TRAVEL, 0],
  });
  const telemetrySheetExpandedOpacity = mapTelemetrySheetProgress.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.28, 1],
  });
  const telemetrySheetCollapsedOpacity = mapTelemetrySheetProgress.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 0.55, 0],
  });
  const plannerSheetSummaryLine = selectedRoute
    ? `${selectedRoute.name} • ${formatDistance(getRouteDistanceMiles(selectedRoute), settings.units)} • ETA ${formatMinutes(getRouteEstimatedMinutes(selectedRoute))}`
    : selectedDestination
      ? `${selectedDestination.name} • ${selectedDestination.category}`
      : `${plannerDiscoveryRoutes.length} scenic routes ready`;
  const plannerSheetTranslateY = plannerSheetProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [PLANNER_SHEET_TRAVEL, 0],
  });
  const plannerSheetExpandedOpacity = plannerSheetProgress.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.28, 1],
  });
  const plannerSheetCollapsedOpacity = plannerSheetProgress.interpolate({
    inputRange: [0, 0.45, 1],
    outputRange: [1, 0.55, 0],
  });
  const driveSheetTranslateY = driveSheetProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [DRIVE_SHEET_TRAVEL, 0],
  });
  const driveSheetExpandedOpacity = driveSheetProgress.interpolate({
    inputRange: [0, 0.18, 1],
    outputRange: [0, 0.22, 1],
  });
  const driveSheetCollapsedOpacity = driveSheetProgress.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [1, 0.45, 0],
  });

  useEffect(() => {
    if (!hydrated) return;
    const newlyUnlocked = achievements.filter((achievement) => achievement.unlocked && !achievement.unlockedAt);
    if (newlyUnlocked.length === 0) return;

    updateAchievementStore((prev) => ({
      ...prev,
      unlockedAtById: newlyUnlocked.reduce(
        (accumulator, achievement) => ({
          ...accumulator,
          [achievement.id]: accumulator[achievement.id] || new Date().toISOString(),
        }),
        { ...prev.unlockedAtById }
      ),
    }));
  }, [achievements, hydrated, updateAchievementStore]);

  useEffect(() => {
    if (!hydrated || !authReady || !authUser?.id || !cloudReady || cloudLoading || isApplyingCloudStateRef.current) {
      return undefined;
    }

    if (!syncMetadata.pendingCloudSync && cloudSyncNonce === 0) {
      return undefined;
    }

    const syncSignature = JSON.stringify({
      email: authUser.email || '',
      displayName: accountProfile.displayName || '',
      appPreferences,
      userProgress,
      plannerPreview: {
        mode: plannerPreview.mode,
        visibleFilters: plannerPreview.visibleFilters,
        showFilters: plannerPreview.showFilters,
      },
      routeLibraryState,
      savedDestinationsStore,
      customRoutesStore: {
        routes: (customRoutesStore.routes || []).filter((route) => !route.isTemporary),
      },
      weeklyDriverScoreStore,
      recentSearchesStore,
      placeSearchProvider: placeSearchStore.provider,
      achievements: achievements.map((achievement) => ({
        id: achievement.id,
        progress: achievement.progress,
        currentValue: achievement.currentValue,
        unlocked: achievement.unlocked,
        unlockedAt: achievement.unlockedAt,
      })),
    });

    if (lastCloudSyncSignatureRef.current === syncSignature && syncMetadata.pendingCloudSync) {
      setSyncMetadata((prev) => ({
        ...prev,
        pendingCloudSync: false,
        lastSuccessfulCloudSyncAt: prev.lastSuccessfulCloudSyncAt || new Date().toISOString(),
        lastSyncError: null,
        retryCount: 0,
        dirtyPreferenceKeys: [],
        cloudBackupVersion: Math.max(prev.cloudBackupVersion || 0, CLOUD_BACKUP_VERSION),
        cloudDataPresent: true,
      }));
      setCloudSyncNonce(0);
      setCloudSyncState('synced');
      return undefined;
    }

    if (lastCloudSyncSignatureRef.current === syncSignature && !syncMetadata.pendingCloudSync) {
      return undefined;
    }

    if (cloudSyncTimeoutRef.current) {
      clearTimeout(cloudSyncTimeoutRef.current);
    }
    if (cloudRetryTimeoutRef.current) {
      clearTimeout(cloudRetryTimeoutRef.current);
      cloudRetryTimeoutRef.current = null;
    }

    cloudSyncTimeoutRef.current = setTimeout(async () => {
      setCloudSyncState('syncing');
      try {
        await updateProfileIdentity({
          userId: authUser.id,
          email: authUser.email,
          displayName: accountProfile.displayName,
        });
        await syncUserPreferences({
          userId: authUser.id,
          appPreferences,
          userProgress,
          achievementStore,
          plannerPreview,
          routeLibraryState,
          savedDestinationsStore,
          customRoutesStore,
          weeklyDriverScoreStore,
          recentSearchesStore,
          placeSearchStore,
        });
        await syncSavedRoutes({
          userId: authUser.id,
          userProgress,
          savedDestinationsStore,
          customRoutesStore,
          routeCatalog,
        });
        await syncDriveHistory({
          userId: authUser.id,
          drives,
          routeCatalog,
        });
        await syncAchievementProgress({
          userId: authUser.id,
          achievements,
        });

        lastCloudSyncSignatureRef.current = syncSignature;
        setSyncMetadata((prev) => ({
          ...prev,
          pendingCloudSync: false,
          lastSuccessfulCloudSyncAt: new Date().toISOString(),
          lastSyncError: null,
          retryCount: 0,
          dirtyPreferenceKeys: [],
          cloudBackupVersion: CLOUD_BACKUP_VERSION,
          cloudDataPresent: true,
          lastRestoreSource: prev.lastRestoreSource === 'none' ? 'local' : prev.lastRestoreSource,
        }));
        setCloudSyncNonce(0);
        setCloudSyncState('synced');
      } catch (error) {
        const retryDelayMs = Math.min(15000, 2500 * Math.max(1, (syncMetadata.retryCount || 0) + 1));
        setSyncMetadata((prev) => ({
          ...prev,
          pendingCloudSync: true,
          lastSyncError: sanitizeCloudErrorMessage(error, { phase: 'sync' }),
          retryCount: Math.min(prev.retryCount + 1, 6),
        }));
        setCloudSyncState('error');
        cloudRetryTimeoutRef.current = setTimeout(() => {
          setCloudSyncNonce((value) => value + 1);
        }, retryDelayMs);
      } finally {
        cloudSyncTimeoutRef.current = null;
      }
    }, 720);

    return () => {
      if (cloudSyncTimeoutRef.current) {
        clearTimeout(cloudSyncTimeoutRef.current);
        cloudSyncTimeoutRef.current = null;
      }
    };
  }, [
    accountProfile.displayName,
    achievements,
    appPreferences,
    authReady,
    authUser?.email,
    authUser?.id,
    cloudLoading,
    cloudReady,
    customRoutesStore,
    drives,
    hydrated,
    placeSearchStore,
    plannerPreview,
    recentSearchesStore,
    routeCatalog,
    routeLibraryState,
    savedDestinationsStore,
    syncMetadata,
    cloudSyncNonce,
    userProgress,
  ]);

  const weeklyTrendSeries = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => dailyMilesMap[getRelativeDateKey(6 - index)] || 0),
    [dailyMilesMap]
  );
  const monthlyTrendSeries = useMemo(() => {
    return Array.from({ length: 4 }, (_, index) => {
      const bucketDate = new Date();
      bucketDate.setMonth(bucketDate.getMonth() - (3 - index), 1);
      bucketDate.setHours(0, 0, 0, 0);
      const bucketMonth = bucketDate.getMonth();
      const bucketYear = bucketDate.getFullYear();
      return drives
        .filter((drive) => {
          const date = getDriveCompletedDate(drive);
          return date.getMonth() === bucketMonth && date.getFullYear() === bucketYear;
        })
        .reduce((total, drive) => total + drive.miles, 0);
    });
  }, [drives]);
  const speedTrendSeries = useMemo(
    () =>
      (drives.length > 0 ? drives.slice(0, 6) : [{ miles: 0, minutes: 1 }])
        .map((drive) => getAverageSpeed(drive.miles, drive.minutes))
        .reverse(),
    [drives]
  );
  const longestDrive = useMemo(
    () => drives.slice().sort((first, second) => second.miles - first.miles)[0] || null,
    [drives]
  );
  const fastestDrive = useMemo(
    () =>
      drives
        .slice()
        .sort((first, second) => getAverageSpeed(second.miles, second.minutes) - getAverageSpeed(first.miles, first.minutes))[0] || null,
    [drives]
  );
  const timeOfDayTrend = useMemo(
    () =>
      ['Sunrise', 'Golden Hour', 'Night', 'Day'].map((label) => ({
        label,
        value: drives.filter((drive) => drive.timeOfDay === label).length,
      })),
    [drives]
  );
  const regionTrend = useMemo(
    () =>
      Object.entries(
        drives.reduce((accumulator, drive) => {
          const route = resolveDriveRoute(drive);
          const key = route?.region || 'Unknown';
          accumulator[key] = (accumulator[key] || 0) + 1;
          return accumulator;
        }, {})
      )
        .sort((first, second) => second[1] - first[1])
        .slice(0, 3),
    [drives, resolveDriveRoute]
  );
  const milestoneTimeline = useMemo(() => {
    const items = [];
    if (drives[drives.length - 1]) items.push(`First drive logged • ${formatDriveDate(drives[drives.length - 1])}`);
    if (userProgress.favoriteRouteIds[0]) items.push(`First favorite saved • ${routeById[userProgress.favoriteRouteIds[0]]?.name || 'Route'}`);
    if (userProgress.plannedRouteIds[0]) items.push(`First route planned • ${routeById[userProgress.plannedRouteIds[0]]?.name || 'Planner'}`);
    return items;
  }, [drives, routeById, userProgress.favoriteRouteIds, userProgress.plannedRouteIds]);
  const historySnapshotItems = useMemo(() => {
    const topTimeOfDay = timeOfDayTrend
      .slice()
      .sort((first, second) => second.value - first.value)
      .find((item) => item.value > 0);
    const items = [];

    if (topTimeOfDay) {
      items.push({
        id: 'history-snapshot-time',
        label: 'Top window',
        value: topTimeOfDay.label,
        helper: `${topTimeOfDay.value} drives`,
        accent: '#22d3ee',
      });
    }
    if (routeFrequencySummary[0]) {
      items.push({
        id: 'history-snapshot-route',
        label: 'Top route',
        value: routeFrequencySummary[0].route.tag,
        helper: `${routeFrequencySummary[0].count} sessions`,
        accent: routeFrequencySummary[0].route.color,
      });
    }
    if (regionTrend[0]) {
      items.push({
        id: 'history-snapshot-region',
        label: 'Top region',
        value: regionTrend[0][0],
        helper: `${regionTrend[0][1]} sessions`,
        accent: '#60a5fa',
      });
    }
    if (milestoneTimeline[0]) {
      const [value, helper] = milestoneTimeline[0].split(' • ');
      items.push({
        id: 'history-snapshot-milestone',
        label: 'Milestone',
        value,
        helper: helper || 'Progress saved',
        accent: '#f59e0b',
      });
    }

    return items.slice(0, 4);
  }, [milestoneTimeline, regionTrend, routeFrequencySummary, timeOfDayTrend]);
  const recentHistoryDrives = useMemo(() => drives.slice(0, 8), [drives]);

  const openRoute = (route, origin = screen) => {
    if (route?.id && !canAccessRouteId(route.id)) {
      showToast({
        title: 'Route still locked',
        message: 'Complete the unlock requirement first and it will open here automatically.',
        accent: route?.color || '#f59e0b',
      });
      return;
    }

    dismissSearchKeyboard();
    runWithInteractionDelay(() => {
      setRouteDetailOrigin(normalizeScreenKey(origin));
      updatePlannerPreview((prev) => ({
        ...prev,
        selectedRouteId: route.id,
      }));
      updateUserProgress((prev) => ({
        ...prev,
        recentlyViewedRouteIds: upsertRecentId(prev.recentlyViewedRouteIds, route.id, 8),
      }));
      setScreen('routeDetail');
    });
  };

  const previewRoute = (route) => {
    if (!route) return;
    if (route.id && !canAccessRouteId(route.id)) {
      showToast({
        title: 'Route still locked',
        message: 'Finish the required unlock and this route will appear in the live browser right away.',
        accent: route.color || '#f59e0b',
      });
      return;
    }

    dismissSearchKeyboard();
    runWithInteractionDelay(() => {
      setExploreMapInteractionMode(MAP_INTERACTION_MODES.FOLLOW);
      setSelectedDestination(null);
      setSelectedPoiId(null);
      setSearchQuery('');
      setSearchResults([]);
      updatePlannerPreview((prev) => ({
        ...prev,
        mode: 'planner',
        selectedRouteId: route.id,
        showFilters: false,
      }));
      updatePlaceSearchStore((prev) => ({
        ...prev,
        selectedPlaceId: route.id,
        selectedPlaceSource: 'route',
        lastResolvedAt: new Date().toISOString(),
      }));
      updateUserProgress((prev) => ({
        ...prev,
        plannedRouteIds: prev.plannedRouteIds.includes(route.id) ? prev.plannedRouteIds : [route.id, ...prev.plannedRouteIds],
        recentlyViewedRouteIds: upsertRecentId(prev.recentlyViewedRouteIds, route.id, 8),
      }));
      setScreen('explore');
    });
  };

  const openDestinationInExplore = (destination, mode = 'map') => {
    if (!isValidCoordinate(destination?.coordinate)) return;
    dismissSearchKeyboard();
    const shouldBindScenicRoute =
      destination?.source === 'route-library' ||
      destination?.intent === 'scenic' ||
      destination?.kind === 'route';
    const boundRouteId = shouldBindScenicRoute && canAccessRouteId(destination?.routeId) ? destination.routeId || null : null;

    runWithInteractionDelay(() => {
      if (mode === 'planner') {
        setExploreMapInteractionMode(MAP_INTERACTION_MODES.FOLLOW);
      }
      setSelectedDestination(destination);
      setSelectedPoiId(destination.poiId || null);
      updatePlaceSearchStore((prev) => ({
        ...prev,
        selectedPlaceId: destination.providerPlaceId || destination.id,
        selectedPlaceSource: destination.source || destination.provider || (mode === 'planner' ? 'planner' : 'map'),
        lastResolvedAt: new Date().toISOString(),
      }));
      updateUserProgress((prev) => ({
        ...prev,
        recentDestinationEntries: upsertRecentDestination(prev.recentDestinationEntries || [], destination),
      }));
      updateRecentSearchesStore((prev) => ({
        ...prev,
        items: upsertRecentSearch(prev.items || [], destination),
      }));
      updatePlannerPreview((prev) => ({
        ...prev,
        mode: mode === 'planner' ? 'planner' : 'map',
        selectedRouteId: boundRouteId,
      }));
      setScreen('explore');
    });
  };

  const handleSearchResultSelect = async (result) => {
    if (!result) return;
    dismissSearchKeyboard();

    if (result.kind === 'route' && result.route) {
      const routeSearchEntry = {
        id: `route-${result.route.id}`,
        name: result.route.name,
        subtitle: `${result.route.region} • ${result.route.tag}`,
        category: 'Scenic Route',
        coordinate: getRouteStartCoordinate(result.route),
        accent: result.route.color,
        routeId: result.route.id,
        providerPlaceId: null,
        address: `${result.route.region} • ${result.route.tag}`,
        source: 'route-library',
      };
      setSearchQuery('');
      setSearchResults([]);
      updateRecentSearchesStore((prev) => ({
        ...prev,
        items: upsertRecentSearch(prev.items || [], routeSearchEntry),
      }));
      previewRoute(result.route);
      return;
    }

    let resolvedDestination = {
      id: result.id,
      name: result.name,
      subtitle: result.subtitle,
      category: result.category,
      coordinate: result.coordinate,
      accent: result.accent || '#60a5fa',
      routeId: result.routeId || null,
      poiId: result.poiId || null,
      providerPlaceId: result.providerPlaceId || null,
      provider: result.provider || null,
      address: result.address || result.subtitle || '',
      image: result.image || null,
      iconType: result.iconType || 'marker',
    };

    if (!resolvedDestination.coordinate && result.providerPlaceId) {
      setSearchLoading(true);
      const detailedPlace = await fetchRemotePlaceDetails(result.providerPlaceId, {
        sessionToken: placeSearchStore.sessionToken || createSearchSessionToken(),
      });
      setSearchLoading(false);
      if (detailedPlace?.coordinate) {
        resolvedDestination = {
          ...resolvedDestination,
          ...detailedPlace,
          id: detailedPlace.id || resolvedDestination.id,
          routeId: resolvedDestination.routeId || detailedPlace.routeId || null,
        };
      }
    }

    if (!resolvedDestination.coordinate) return;

    setSearchQuery('');
    setSearchResults([]);
    openDestinationInExplore(
      {
        ...resolvedDestination,
        source: resolvedDestination.provider || result.kind || 'place',
      },
      'map'
    );
  };

  const planSelectedDestination = () => {
    dismissSearchKeyboard();
    if (!selectedDestinationCoordinate) {
      navigateTo('explore');
      return;
    }

    openDestinationInExplore(selectedDestination, 'planner');
  };

  const startDestinationNavigation = async () => {
    dismissSearchKeyboard();
    if (!selectedDestinationCoordinate) {
      navigateTo('explore');
      return;
    }

    setDriveSessionState(DRIVE_SESSION_STATES.PREPARING);

    const permissionResult = await ensureDriveTrackingPermissions();
    if (!permissionResult.foregroundGranted) {
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      showToast({
        title: 'Location required',
        message: 'Builder Drive needs location access before it can start an active drive.',
        accent: '#f97316',
      });
      return;
    }

    if (!passiveTracking.hasFix) {
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      openDestinationInExplore(selectedDestination, 'map');
      return;
    }

    setSearchLoading(true);
    const directions = await fetchDirectionsRoute({
      origin: currentMapCoordinate,
      destination: selectedDestinationCoordinate,
    });
    setSearchLoading(false);

    if (!directions?.directions?.routeCoordinates?.length) {
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      openDestinationInExplore(selectedDestination, 'map');
      return;
    }

    const routeSnapshot = buildNavigationRouteSnapshot({
      destination: selectedDestination,
      mode: 'destination',
      directionsResult: directions,
    });
    const routeTargets =
      directions.directions?.snappedWaypoints?.slice(1).map((waypoint) => waypoint.coordinate) ||
      [selectedDestinationCoordinate];
    const navigationSession = createNavigationSession({
      mode: 'destination',
      routeId: routeSnapshot.id,
      routeSnapshot,
      destination: selectedDestination,
      destinationCoordinate: selectedDestinationCoordinate,
      routeTargets,
      directionsResult: directions,
      startSessionMiles: passiveTracking.sessionMiles,
      startSessionMinutes: passiveTracking.sessionMinutes,
      startWeeklyScore: safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0,
      startStreak: streak,
      startTerritoryProgress: achievementStats.uniqueExplorationAreas,
    });
    const initialNavigation = passiveTracking.location
      ? computeNavigationState(
          navigationSession,
          passiveTracking.location,
          passiveTracking.speedMph,
          passiveTracking.heading
        )
      : null;

    updateUserProgress((prev) => ({
      ...prev,
      plannedRouteIds: prev.plannedRouteIds,
    }));
    updatePlannerPreview((prev) => ({
      ...prev,
      mode: 'map',
      selectedRouteId: null,
    }));
    mapTelemetrySheetProgress.setValue(MAP_TELEMETRY_SHEET_SNAP_POINTS[0]);
    plannerSheetProgress.setValue(PLANNER_SHEET_SNAP_POINTS[0]);
    driveSheetProgress.setValue(DRIVE_SHEET_SNAP_POINTS[0]);
    const nextSession = {
      ...navigationSession,
      navigation: initialNavigation,
    };
    setActiveRouteSession(nextSession);
    resumeAllMapFollow();
    setDriveSessionState(DRIVE_SESSION_STATES.ACTIVE);
    await persistActiveDriveSessionNow({
      session: nextSession,
      tracking: passiveTracking,
      status: DRIVE_SESSION_STATES.ACTIVE,
    });
    if (permissionResult.backgroundGranted) {
      startActiveDriveBackgroundTracking().catch(() => undefined);
    } else {
      showToast({
        title: 'Background tracking limited',
        message: 'Drive tracking will stay live while the app is open, but background permission is still needed for locked-phone tracking.',
        accent: '#f59e0b',
        duration: 3200,
      });
    }
    setScreen('driveMode');
  };

  const startRoute = async () => {
    dismissSearchKeyboard();
    if (!selectedRoute) {
      runWithInteractionDelay(() => {
        updatePlannerPreview((prev) => ({ ...prev, mode: 'planner' }));
        setScreen('explore');
      });
      return;
    }

    runWithInteractionDelay(async () => {
      setDriveSessionState(DRIVE_SESSION_STATES.PREPARING);
      const permissionResult = await ensureDriveTrackingPermissions();
      if (!permissionResult.foregroundGranted) {
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        showToast({
          title: 'Location required',
          message: 'Builder Drive needs location access before it can start a live drive.',
          accent: '#f97316',
        });
        return;
      }

      const scenicOrigin = passiveTracking.hasFix ? currentMapCoordinate : selectedRouteStartCoordinate || currentMapCoordinate;
      const scenicRouteRequest = buildScenicRouteRequest(selectedRoute, scenicOrigin);

      if (!scenicRouteRequest) {
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        setScreen('routeDetail');
        return;
      }

      setSearchLoading(true);
      const directions = await fetchDirectionsRoute(scenicRouteRequest);
      setSearchLoading(false);

      if (!directions?.directions?.routeCoordinates?.length) {
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        setScreen('routeDetail');
        return;
      }

      const routeSnapshot = buildNavigationRouteSnapshot({
        baseRoute: selectedRoute,
        mode: 'scenic',
        directionsResult: directions,
      });
      const routeTargets =
        directions.directions?.snappedWaypoints?.slice(1).map((waypoint) => waypoint.coordinate) ||
        buildNavigationTargets(selectedRoute);
      const navigationSession = createNavigationSession({
        mode: 'scenic',
        routeId: selectedRoute.id,
        routeSnapshot,
        destination: null,
        destinationCoordinate: routeTargets[routeTargets.length - 1] || getRouteEndCoordinate(selectedRoute),
        routeTargets,
        directionsResult: directions,
        startSessionMiles: passiveTracking.sessionMiles,
        startSessionMinutes: passiveTracking.sessionMinutes,
        startWeeklyScore: safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0,
        startStreak: streak,
        startTerritoryProgress: achievementStats.uniqueExplorationAreas,
      });
      const initialNavigation = passiveTracking.location
        ? computeNavigationState(
            navigationSession,
            passiveTracking.location,
            passiveTracking.speedMph,
            passiveTracking.heading
          )
        : null;

      updateUserProgress((prev) => ({
        ...prev,
        plannedRouteIds: prev.plannedRouteIds.includes(selectedRoute.id) ? prev.plannedRouteIds : [selectedRoute.id, ...prev.plannedRouteIds],
        recentlyViewedRouteIds: upsertRecentId(prev.recentlyViewedRouteIds, selectedRoute.id, 8),
      }));
      updatePlannerPreview((prev) => ({
        ...prev,
        mode: 'planner',
        selectedRouteId: selectedRoute.id,
      }));
      mapTelemetrySheetProgress.setValue(MAP_TELEMETRY_SHEET_SNAP_POINTS[0]);
      plannerSheetProgress.setValue(PLANNER_SHEET_SNAP_POINTS[0]);
      driveSheetProgress.setValue(DRIVE_SHEET_SNAP_POINTS[0]);
      const nextSession = {
        ...navigationSession,
        navigation: initialNavigation,
      };
      setActiveRouteSession(nextSession);
      resumeAllMapFollow();
      setDriveSessionState(DRIVE_SESSION_STATES.ACTIVE);
      await persistActiveDriveSessionNow({
        session: nextSession,
        tracking: passiveTracking,
        status: DRIVE_SESSION_STATES.ACTIVE,
      });
      if (permissionResult.backgroundGranted) {
        startActiveDriveBackgroundTracking().catch(() => undefined);
      } else {
        showToast({
          title: 'Background tracking limited',
          message: 'Drive tracking is ready, but lock-screen continuity needs background location permission.',
          accent: '#f59e0b',
          duration: 3200,
        });
      }
      setScreen('driveMode');
    });
  };

  const endDrive = () => {
    runWithInteractionDelay(async () => {
      setDriveSessionState(DRIVE_SESSION_STATES.ENDED);
      const completedMiles = Math.max(
        routeSessionMiles,
        hasActiveRouteSession
          ? Math.max(0, +(passiveTracking.sessionMiles - activeRouteSession.startSessionMiles).toFixed(1))
          : 0
      );
      const completedMinutes = hasActiveRouteSession
        ? Math.max(routeSessionMinutes, passiveTracking.sessionMinutes - activeRouteSession.startSessionMinutes)
        : routeSessionMinutes;
      const shouldLogDrive = completedMiles >= 0.1 || completedMinutes >= 3;
      if (!shouldLogDrive) {
        setActiveRouteSession(null);
        resumeAllMapFollow();
        await persistActiveDriveSessionNow({ clear: true });
        await stopActiveDriveBackgroundTracking();
        setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
        setScreen('home');
        return;
      }

      const completedRoute = activeRouteSnapshot || selectedRoute || favoriteRoute || routeCatalog[0] || null;
      const completedTripType =
        activeRouteSession?.mode === 'destination'
          ? 'destination'
          : completedRoute?.type === 'custom'
            ? 'custom'
            : 'scenic';
      const completedAverageSpeed = completedMinutes > 0 ? getAverageSpeed(completedMiles, completedMinutes) : 0;
      const previousUnlockedIds = achievements.filter((achievement) => achievement.unlocked).map((achievement) => achievement.id);
      const previousUnlockedRouteLaneIds = routeProgressionState.unlockedLaneIds || [];

      const completedDrive = {
        id: Date.now().toString(),
        completedAt: new Date().toISOString(),
        date: formatDate(),
        miles: completedMiles,
        minutes: completedMinutes,
        timeOfDay: getTimeBucket(),
        routeId: completedRoute?.id || null,
        routeName: completedRoute?.name || activeRouteSession?.destination?.name || selectedDestination?.name || null,
        destinationName:
          completedTripType === 'destination'
            ? activeRouteSession?.destination?.name || selectedDestination?.name || completedRoute?.name || null
            : null,
        tripType: completedTripType,
        averageSpeedMph: completedAverageSpeed,
        maxSpeedMph: Math.max(passiveTracking.maxSpeedMph || 0, completedAverageSpeed),
        region:
          completedRoute?.region ||
          activeRouteSession?.destination?.subtitle ||
          activeRouteSession?.destination?.address ||
          selectedDestination?.subtitle ||
          selectedDestination?.address ||
          null,
        routeSnapshot: completedRoute
          ? {
              ...completedRoute,
              miles: completedRoute?.miles || activeRouteDistanceMiles || completedMiles,
              minutes: completedRoute?.minutes || activeRouteEstimatedMinutes || completedMinutes,
            }
          : null,
      };

      updateUserProgress((prev) => ({
        ...prev,
        drives: [completedDrive, ...prev.drives],
        recentlyViewedRouteIds: completedDrive.routeId
          ? upsertRecentId(prev.recentlyViewedRouteIds, completedDrive.routeId, 8)
          : prev.recentlyViewedRouteIds,
      }));
      setPendingDriveCompletion({
        drive: completedDrive,
        route: completedRoute || completedDrive.routeSnapshot || null,
        previousUnlockedIds,
        previousUnlockedRouteLaneIds,
        previousStreak: streak,
        previousWeeklyScore: safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0,
        heroImage:
          completedDrive.routeSnapshot?.imageUri ||
          completedRoute?.imageUri ||
          activeRouteSession?.destination?.image ||
          selectedDestination?.image ||
          null,
      });
      setActiveRouteSession(null);
      resumeAllMapFollow();
      await persistActiveDriveSessionNow({ clear: true });
      await stopActiveDriveBackgroundTracking();
      setDriveSessionState(DRIVE_SESSION_STATES.IDLE);
      setScreen('home');
    });
  };

  const toggleGuidanceMute = useCallback(() => {
    const session = activeRouteSessionRef.current;
    if (!session) return;

    const nextMuted = !session.guidanceMuted;
    setActiveRouteSession((prev) => (prev?.id === session.id ? { ...prev, guidanceMuted: nextMuted } : prev));
    showToast({
      title: nextMuted ? 'Guidance muted' : 'Guidance live',
      message: nextMuted ? 'Voice guidance cues are now muted.' : 'Voice guidance cues are active again.',
      accent: session.routeSnapshot?.color || '#60a5fa',
      duration: 1800,
    });
  }, [showToast]);

  const fitActiveRouteOverview = useCallback(() => {
    if (!driveCameraRef.current || liveRouteCoordinates.length < 2) return;
    driveCameraStateRef.current = null;
    const nextBounds = coordinatesToBounds(liveRouteCoordinates, 0.01);
    driveCameraRef.current.fitBounds(
      nextBounds.ne,
      nextBounds.sw,
      [
        DRIVE_ROUTE_EDGE_PADDING.top,
        DRIVE_ROUTE_EDGE_PADDING.right,
        DRIVE_ROUTE_EDGE_PADDING.bottom,
        DRIVE_ROUTE_EDGE_PADDING.left,
      ],
      820
    );
  }, [liveRouteCoordinates]);

  const recenterDriveMap = useCallback(() => {
    resumeDriveMapFollow();

    if (!driveCameraRef.current || !activeRouteDisplay) return;

    if (hasActiveRouteSession && passiveTracking.location) {
      applySmoothedFollowCamera(driveCameraRef, driveCameraStateRef, {
        mode: 'drive',
        coordinate: liveVehicleCoordinate,
        heading: activeNavigation?.snappedHeading || passiveTracking.heading || 0,
        speedMph: passiveTracking.speedMph,
        isMoving: passiveTracking.isMoving,
        roadName: driveCurrentRoadName || activeNavigation?.currentRoadName || activeRouteDisplay?.roadType || '',
        route: activeRouteDisplay,
        padding: DRIVE_CAMERA_FOLLOW_PADDING,
        force: true,
      });
      return;
    }

    fitActiveRouteOverview();
  }, [
    activeNavigation?.currentRoadName,
    activeNavigation?.snappedHeading,
    activeRouteDisplay,
    applySmoothedFollowCamera,
    driveCurrentRoadName,
    fitActiveRouteOverview,
    hasActiveRouteSession,
    liveVehicleCoordinate,
    passiveTracking.heading,
    passiveTracking.isMoving,
    passiveTracking.location,
    passiveTracking.speedMph,
    resumeDriveMapFollow,
  ]);

  const cycleAlternateRoute = useCallback(async () => {
    const session = activeRouteSessionRef.current;
    const tracking = passiveTrackingRef.current;
    if (!session?.directions) return;

    const currentRouteOption = buildDirectionsRouteOptionFromDirections(session.directions, {
      routeUuid: session.routeSnapshot?.id || session.id,
    });
    const routePool = [currentRouteOption, ...(session.routeAlternatives || [])].filter(Boolean);

    if (routePool.length <= 1) {
      showToast({
        title: 'Checking alternates',
        message: 'Refreshing live Mapbox route options around current traffic.',
        accent: session.routeSnapshot?.color || '#60a5fa',
        duration: 2000,
      });
      await requestNavigationRefresh('alternate');
      return;
    }

    const nextIndex = ((session.selectedAlternativeIndex || 0) + 1) % routePool.length;
    const selectedRouteOption = routePool[nextIndex];

    setActiveRouteSession((prev) => {
      if (!prev || prev.id !== session.id) return prev;

      const routeTargets =
        selectedRouteOption?.directions?.snappedWaypoints?.slice(1).map((waypoint) => waypoint.coordinate) ||
        prev.routeTargets;
      const routeSnapshot = buildNavigationRouteSnapshot({
        baseRoute: prev.mode === 'scenic' ? routeById[prev.routeId] || prev.routeSnapshot : null,
        destination: prev.destination,
        mode: prev.mode,
        directionsResult: selectedRouteOption,
      });
      const nextSession = {
        ...prev,
        routeSnapshot,
        renderRouteSnapshot: routeSnapshot,
        directions: selectedRouteOption.directions,
        renderDirections: selectedRouteOption.directions,
        routeAlternatives: routePool.filter((_, index) => index !== nextIndex),
        selectedAlternativeIndex: 0,
        routeTargets,
        destinationCoordinate: routeTargets[routeTargets.length - 1] || prev.destinationCoordinate,
        lastRefreshAt: Date.now(),
      };

      const nextNavigation = tracking?.location
        ? computeNavigationState(nextSession, tracking.location, tracking.speedMph, tracking.heading, prev.navigation)
        : prev.navigation;

      return {
        ...nextSession,
        navigation: nextNavigation,
      };
    });

    showToast({
      title: 'Alternate route loaded',
      message: `${formatDistance(selectedRouteOption.distanceMiles || 0, settings.units)} • ${formatMinutes(
        selectedRouteOption.estimatedDuration || 0
      )}`,
      accent: session.routeSnapshot?.color || '#60a5fa',
      duration: 2200,
    });
  }, [requestNavigationRefresh, routeById, settings.units, showToast]);

  const reportNavigationIssue = useCallback(() => {
    showToast({
      title: 'Report tools coming soon',
      message: 'Road closure and incident reporting placeholders are ready for the next pass.',
      accent: '#f59e0b',
      duration: 2200,
    });
  }, [showToast]);

  const toggleSavedRoute = (routeId) => {
    const wasSaved = userProgress.savedRouteIds.includes(routeId);
    const route = routeById[routeId];
    updateUserProgress((prev) => ({
      ...prev,
      savedRouteIds: prev.savedRouteIds.includes(routeId)
        ? prev.savedRouteIds.filter((id) => id !== routeId)
        : [...prev.savedRouteIds, routeId],
    }));
    showToast({
      title: wasSaved ? 'Removed from saved' : 'Saved to route library',
      message: route?.name || 'Route updated',
      accent: route?.color || '#60a5fa',
    });
  };

  const toggleFavoriteRoute = (routeId) => {
    updateUserProgress((prev) => ({
      ...prev,
      favoriteRouteIds: prev.favoriteRouteIds.includes(routeId)
        ? prev.favoriteRouteIds.filter((id) => id !== routeId)
        : [...prev.favoriteRouteIds, routeId],
    }));
  };

  const saveSelectedDestinationAsPreset = (destinationInput = selectedDestination, labelOverride) => {
    if (!destinationInput?.coordinate) return;

    const nextLabel =
      labelOverride ||
      PRESET_DESTINATION_LABELS.find(
        (preset) => !savedDestinationsStore.destinations.some((destination) => destination.label === preset.label)
      )?.label ||
      destinationInput.name;
    const nextIcon =
      PRESET_DESTINATION_LABELS.find((preset) => preset.label === nextLabel)?.icon || destinationInput.iconType || 'ST';
    const presetId = destinationInput.providerPlaceId || destinationInput.id || `preset-${Date.now()}`;

    updateSavedDestinationsStore((prev) => {
      const nextDestination = {
        id: presetId,
        label: nextLabel,
        name: destinationInput.name,
        address: destinationInput.address || destinationInput.subtitle || '',
        subtitle: destinationInput.subtitle || destinationInput.address || '',
        coordinate: destinationInput.coordinate,
        providerPlaceId: destinationInput.providerPlaceId || null,
        routeId: destinationInput.routeId || null,
        icon: nextIcon,
        createdAt: new Date().toISOString(),
        isFavorite: !prev.destinations.length,
      };

      return {
        ...prev,
        destinations: [nextDestination, ...prev.destinations.filter((destination) => destination.id !== presetId)].slice(0, 10),
      };
    });
    showToast({
      title: 'Preset saved',
      message: `${nextLabel} is ready from Home`,
      accent: destinationInput.accent || '#22d3ee',
    });
  };

  const toggleSavedDestinationFavorite = (destinationId) => {
    updateSavedDestinationsStore((prev) => ({
      ...prev,
      destinations: prev.destinations.map((destination) =>
        destination.id === destinationId
          ? {
              ...destination,
              isFavorite: !destination.isFavorite,
            }
          : destination
      ),
    }));
  };

  const cycleSavedDestinationLabel = (destinationId) => {
    updateSavedDestinationsStore((prev) => ({
      ...prev,
      destinations: prev.destinations.map((destination) => {
        if (destination.id !== destinationId) return destination;
        const labels = [...PRESET_DESTINATION_LABELS.map((item) => item.label), destination.name || 'Custom'];
        const currentIndex = labels.indexOf(destination.label);
        const nextLabel = labels[(currentIndex + 1) % labels.length];
        const nextIcon = PRESET_DESTINATION_LABELS.find((item) => item.label === nextLabel)?.icon || destination.icon || 'ST';
        return {
          ...destination,
          label: nextLabel,
          icon: nextIcon,
        };
      }),
    }));
  };

  const removeSavedDestination = (destinationId) => {
    updateSavedDestinationsStore((prev) => ({
      ...prev,
      destinations: prev.destinations.filter((destination) => destination.id !== destinationId),
    }));
  };

  const openSavedDestination = (destination, mode = 'map') => {
    if (!destination?.coordinate) return;

    openDestinationInExplore(
      {
        id: destination.id,
        name: destination.name || destination.label,
        subtitle: destination.address || destination.subtitle || 'Saved destination',
        category: 'Preset',
        coordinate: destination.coordinate,
        accent: '#22d3ee',
        routeId: destination.routeId || null,
        providerPlaceId: destination.providerPlaceId || null,
        iconType: destination.icon || 'marker',
        address: destination.address || '',
        source: 'saved-destination',
      },
      mode
    );
  };

  const openRecentSearchSelection = (item) => {
    if (!item) return;

    const isExplicitScenicRoute =
      item.kind === 'route' ||
      item.source === 'route-library' ||
      item.category === 'Scenic Route';

    if (isExplicitScenicRoute && item.routeId && routeById[item.routeId] && canAccessRouteId(item.routeId)) {
      previewRoute(routeById[item.routeId]);
      return;
    }

    if (isExplicitScenicRoute && item.routeId && routeById[item.routeId] && !canAccessRouteId(item.routeId)) {
      showToast({
        title: 'Route unavailable',
        message: 'This route will appear again after its verified road geometry is ready.',
        accent: routeById[item.routeId]?.color || '#f59e0b',
      });
      return;
    }

    if (!isValidCoordinate(item.coordinate)) return;

    openDestinationInExplore(
      {
        id: item.id,
        name: item.name,
        subtitle: item.subtitle,
        category: item.category,
        coordinate: item.coordinate,
        accent: item.accent || '#60a5fa',
        routeId: item.routeId || null,
        providerPlaceId: item.providerPlaceId || null,
        source: item.source || 'recent-search',
      },
      'map'
    );
  };

  const searchNearbyCategory = (category) => {
    dismissSearchKeyboard();
    updatePoiStore((prev) => ({
      ...prev,
      selectedCategoryId: category.id,
    }));
    setExploreMode('map');
    navigateTo('explore');
  };

  const selectExplorePoi = useCallback((poiId) => {
    dismissSearchKeyboard();
    setSelectedPoiId(poiId);
  }, [dismissSearchKeyboard]);

  const startCustomRouteRecording = () => {
    if (customRoutesStore.activeRecording) return;

    const seedCoordinate = passiveTracking.location || currentMapCoordinate;
    const startedAt = Date.now();
    updateCustomRoutesStore((prev) => ({
      ...prev,
      activeRecording: {
        id: `recording-${startedAt}`,
        startedAt,
        points: [seedCoordinate],
        startCoordinate: seedCoordinate,
        endCoordinate: seedCoordinate,
        startSessionMiles: passiveTracking.sessionMiles,
        startSessionMinutes: passiveTracking.sessionMinutes,
        maxSpeedMph: passiveTracking.maxSpeedMph,
      },
    }));
    setExploreMode('map');
    navigateTo('explore');
  };

  const discardCustomRouteRecording = () => {
    setShowCustomRouteSave(false);
    setCustomRouteNameDraft('');
    setCustomRouteNotesDraft('');
    updateCustomRoutesStore((prev) => ({
      ...prev,
      activeRecording: null,
    }));
  };

  const stopCustomRouteRecording = () => {
    if (!customRoutesStore.activeRecording) return;
    setCustomRouteNameDraft((prev) => prev || `Custom Drive ${formatDate()}`);
    setShowCustomRouteSave(true);
  };

  const saveCustomRouteRecording = () => {
    const recording = customRoutesStore.activeRecording;
    if (!recording?.points?.length) return;

    const durationMinutes = Math.max(1, passiveTracking.sessionMinutes - recording.startSessionMinutes);
    const distanceMiles = Math.max(
      +(passiveTracking.sessionMiles - recording.startSessionMiles).toFixed(2),
      +getPolylineDistanceMiles(recording.points).toFixed(2)
    );

    if (recording.points.length < CUSTOM_ROUTE_MIN_POINTS || distanceMiles < CUSTOM_ROUTE_MIN_DISTANCE_MILES) {
      discardCustomRouteRecording();
      return;
    }

    const waypointIndexes = [0.25, 0.5, 0.75]
      .map((progress) => Math.min(recording.points.length - 1, Math.max(1, Math.floor((recording.points.length - 1) * progress))));
    const waypointCoordinates = waypointIndexes.map((index) => recording.points[index]).filter(Boolean);
    const inferredRegion = inferCustomRouteRegion(routeCatalog, recording.startCoordinate);
    const newRouteId = `custom-${Date.now()}`;
    const newRoute = {
      id: newRouteId,
      name: customRouteNameDraft.trim() || `Custom Drive ${formatDate()}`,
      createdAt: new Date().toISOString(),
      polylineCoordinates: recording.points,
      startCoordinate: recording.points[0],
      endCoordinate: recording.points[recording.points.length - 1],
      waypointCoordinates,
      distanceMiles,
      estimatedDuration: durationMinutes,
      averageSpeed: getAverageSpeed(distanceMiles, durationMinutes),
      maxSpeed: Math.max(recording.maxSpeedMph || 0, passiveTracking.maxSpeedMph || 0),
      routeType: 'custom',
      type: 'custom',
      region: inferredRegion,
      tag: 'Custom',
      color: '#22d3ee',
      bestTime: getTimeBucket(),
      weather: 'Recorded live',
      roadType: 'Recorded path',
      highlights: ['Recorded launch', 'Captured route line', 'Saved personal finish'],
      featured: false,
      notes: customRouteNotesDraft.trim() || null,
      previewImage: null,
      imageUri: null,
      isFavorite: false,
      scenicTags: ['Recorded', 'Personal', 'Custom'],
      elevationFeet: selectedRoute?.elevationFeet || 0,
      recommendation: 'Captured from a live Builder Drive session and saved for future replay.',
      bounds: {
        region: coordinatesToRegion(recording.points, 1.45),
      },
    };

    updateCustomRoutesStore((prev) => ({
      ...prev,
      routes: [newRoute, ...prev.routes],
      activeRecording: null,
    }));
    updateUserProgress((prev) => ({
      ...prev,
      savedRouteIds: prev.savedRouteIds.includes(newRoute.id) ? prev.savedRouteIds : [newRoute.id, ...prev.savedRouteIds],
      recentlyViewedRouteIds: upsertRecentId(prev.recentlyViewedRouteIds, newRoute.id, 8),
      plannedRouteIds: upsertRecentId(prev.plannedRouteIds, newRoute.id, 8),
    }));
    updateRecentSearchesStore((prev) => ({
      ...prev,
      items: upsertRecentSearch(prev.items || [], {
        id: newRoute.id,
        name: newRoute.name,
        subtitle: `${newRoute.region} • Custom route`,
        category: 'Custom',
        accent: newRoute.color,
        routeId: newRoute.id,
        coordinate: newRoute.startCoordinate,
      }),
    }));
    updatePlannerPreview((prev) => ({
      ...prev,
      selectedRouteId: newRoute.id,
      mode: 'planner',
    }));
    setCustomRouteNameDraft('');
    setCustomRouteNotesDraft('');
    setShowCustomRouteSave(false);
    showToast({
      title: 'Custom route saved',
      message: newRoute.name,
      accent: newRoute.color,
      duration: 3000,
    });
    setScreen('routes');
  };

  const toggleDemoMode = () => {
    if (settings.demoMode) {
      updatePreferences((prev) => ({ ...prev, demoMode: false }));
      restoreCleanUserState({ markDirty: true });
      setScreen(normalizeScreenKey(appPreferences.defaultLandingTab));
      return;
    }

    updatePreferences((prev) => ({ ...prev, demoMode: true }));
    updateUserProgress(createDemoUserProgress());
    achievementStoreRef.current = DEFAULT_ACHIEVEMENT_STORE;
    setAchievementStore(DEFAULT_ACHIEVEMENT_STORE);
    placeSearchStoreRef.current = DEFAULT_PLACE_SEARCH_STORE;
    setPlaceSearchStore(DEFAULT_PLACE_SEARCH_STORE);
    poiStoreRef.current = DEFAULT_POI_STORE;
    setPoiStore(DEFAULT_POI_STORE);
    updatePlannerPreview(DEFAULT_PLANNER_PREVIEW);
    updateRouteLibraryState(DEFAULT_ROUTE_LIBRARY_STATE);
    setActiveRouteSession(null);
    savedDestinationsStoreRef.current = DEFAULT_SAVED_DESTINATIONS_STORE;
    setSavedDestinationsStore(DEFAULT_SAVED_DESTINATIONS_STORE);
    customRoutesStoreRef.current = DEFAULT_CUSTOM_ROUTES_STORE;
    setCustomRoutesStore(DEFAULT_CUSTOM_ROUTES_STORE);
    weeklyDriverScoreStoreRef.current = DEFAULT_WEEKLY_DRIVER_SCORE_STORE;
    setWeeklyDriverScoreStore(DEFAULT_WEEKLY_DRIVER_SCORE_STORE);
    recentSearchesStoreRef.current = DEFAULT_RECENT_SEARCHES_STORE;
    setRecentSearchesStore(DEFAULT_RECENT_SEARCHES_STORE);
    resetPassiveTrackingSession();
  };

  const openResetProgressConfirm = () => {
    setResetProgressConfirmationText('');
    setShowResetProgressConfirm(true);
  };

  const closeResetProgressConfirm = () => {
    setShowResetProgressConfirm(false);
    setResetProgressConfirmationText('');
  };

  const confirmResetProgress = () => {
    if (resetProgressConfirmationText.trim().toUpperCase() !== 'RESET') return;
    updatePreferences((prev) => ({ ...prev, demoMode: false }));
    restoreCleanUserState({ markDirty: true });
    closeResetProgressConfirm();
    showToast({
      title: 'Progress reset complete',
      message: 'Builder Drive data was cleared after confirmation.',
      accent: '#f97316',
      duration: 3000,
    });
    setScreen(normalizeScreenKey(appPreferences.defaultLandingTab));
  };

  const mapRouteMatchesFilter = (route, filterId) => {
    if (filterId === 'featured') return Boolean(route.featured);
    return route.type === filterId;
  };

  const allRoutesEnabled = mapVisibleFilters.length === ROUTE_TYPE_FILTER_CHIPS.length;
  const toggleMapFilter = (filterId) => {
    updatePlannerPreview((prev) => {
      const currentFilters = sanitizeMapVisibleFilters(prev.visibleFilters);
      const nextFilters = currentFilters.includes(filterId)
        ? currentFilters.filter((id) => id !== filterId)
        : [...currentFilters, filterId];
      return {
        ...prev,
        visibleFilters: nextFilters,
      };
    });
  };

  const fitPlannerRoutesOverview = useCallback(
    (routeCollection = nearbyRoutesBase) => {
      if (!exploreCameraRef.current) return;
      const routeCoordinates = sanitizeCoordinates(routeCollection.flatMap((route) => getRouteCoordinates(route)));
      const nextBounds =
        routeCoordinates.length > 0 ? coordinatesToBounds(routeCoordinates, 0.018) : regionToBounds(NORTH_BAY_REGION);

      exploreCameraStateRef.current = null;
      enterExploreMapOverview();
      exploreCameraRef.current.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 620);
    },
    [enterExploreMapOverview, nearbyRoutesBase]
  );

  const toggleAllRoutes = () => {
    clearPlannerRouteFocus({ restoreAllRoutes: true });
    fitPlannerRoutesOverview(nearbyRoutesBase);
  };

  const visibleMapRoutes = useMemo(
    () => nearbyRoutesBase.filter((route) => mapVisibleFilters.some((filterId) => mapRouteMatchesFilter(route, filterId))),
    [mapVisibleFilters, nearbyRoutesBase]
  );
  const routesShownOnMap = useMemo(() => {
    const baseRoutes = allRoutesEnabled || visibleMapRoutes.length === 0 ? nearbyRoutesBase : visibleMapRoutes;
    if (!selectedRoute) return baseRoutes;
    return isPlannerMode ? [selectedRoute] : baseRoutes;
  }, [allRoutesEnabled, isPlannerMode, nearbyRoutesBase, selectedRoute, visibleMapRoutes]);
  const mapFocusCoordinates = useMemo(() => routesShownOnMap.flatMap((route) => getRouteCoordinates(route)), [routesShownOnMap]);
  const mapFocusRegion = coordinatesToRegion(
    isPlannerMode ? mapFocusCoordinates : passiveTracking.location ? [...mapFocusCoordinates, currentMapCoordinate] : mapFocusCoordinates,
    1.35
  );
  const applySmoothedFollowCamera = useCallback(
    (cameraRef, stateRef, { mode = 'explore', coordinate, heading = 0, speedMph = 0, isMoving = false, roadName = '', route = null, padding = null, force = false }) => {
      if (!cameraRef?.current || !isValidCoordinate(coordinate)) return false;

      const nextCameraState = buildSmoothedFollowCamera({
        mode,
        previousState: stateRef.current,
        targetCoordinate: coordinate,
        speedMph,
        isMoving,
        heading,
        roadName,
        route,
        followMode: settings.mapFollowMode,
      });

      const minimumIntervalMs = mode === 'drive' ? 180 : 260;
      if (!force && !shouldCommitFollowCameraUpdate(stateRef.current, nextCameraState, minimumIntervalMs)) {
        return false;
      }

      const nextCameraConfig = {
        centerCoordinate: coordinateToPosition(nextCameraState.centerCoordinate),
        heading: settings.mapFollowMode === 'north-up' ? 0 : nextCameraState.heading,
        zoomLevel: nextCameraState.zoomLevel,
        animationMode: 'easeTo',
        animationDuration: nextCameraState.animationDuration,
      };
      if (mode === 'drive') {
        nextCameraConfig.pitch = nextCameraState.pitch;
        nextCameraConfig.padding = padding || DRIVE_CAMERA_FOLLOW_PADDING;
      }

      cameraRef.current.setCamera(nextCameraConfig);

      stateRef.current = {
        ...nextCameraState,
        appliedAt: Date.now(),
      };
      return true;
    },
    [settings.mapFollowMode]
  );
  const recenterPassiveMap = () => {
    if (!exploreCameraRef.current) return;
    resumeExploreMapFollow();

    if (hasActiveRouteSession && passiveTracking.location) {
      applySmoothedFollowCamera(exploreCameraRef, exploreCameraStateRef, {
        mode: 'explore',
        coordinate: liveVehicleCoordinate,
        heading: activeNavigation?.snappedHeading || passiveTracking.heading || 0,
        speedMph: passiveTracking.speedMph,
        isMoving: passiveTracking.isMoving,
        roadName: activeNavigation?.currentRoadName || activeGuidanceStep?.name || activeRouteDisplay?.roadType || '',
        route: activeRouteDisplay,
        force: true,
      });
      return;
    }

    if (selectedDestinationCoordinate && destinationNavigationBounds) {
      exploreCameraStateRef.current = null;
      exploreCameraRef.current.fitBounds(destinationNavigationBounds.ne, destinationNavigationBounds.sw, [112, 32, 324, 32], 720);
      return;
    }

    if (passiveTracking.location) {
      applySmoothedFollowCamera(exploreCameraRef, exploreCameraStateRef, {
        mode: 'explore',
        coordinate: currentMapCoordinate,
        heading: passiveTracking.heading || 0,
        speedMph: passiveTracking.speedMph,
        isMoving: passiveTracking.isMoving,
        roadName: selectedRoute?.roadType || '',
        route: selectedRoute,
        force: true,
      });
      return;
    }

    exploreCameraStateRef.current = null;
    exploreCameraRef.current.setCamera({
      centerCoordinate: [NORTH_BAY_REGION.longitude, NORTH_BAY_REGION.latitude],
      zoomLevel: 9.4,
      animationDuration: 720,
    });
  };

  const recenterExploreMap = () => {
    if (!exploreCameraRef.current) return;

    if (!isPlannerMode) {
      recenterPassiveMap();
      return;
    }

    if (selectedRoute?.bounds?.region || selectedRouteCoordinates.length > 0) {
      setExploreMapInteractionMode(MAP_INTERACTION_MODES.FOLLOW);
      exploreCameraStateRef.current = null;
      const nextBounds = selectedRoute?.bounds?.region
        ? regionToBounds(selectedRoute.bounds.region)
        : coordinatesToBounds(selectedRouteCoordinates, 0.012);
      exploreCameraRef.current.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 520);
      return;
    }

    if (selectedDestinationCoordinate && destinationFocusRegion) {
      exploreCameraStateRef.current = null;
      const nextBounds = regionToBounds(destinationFocusRegion);
      exploreCameraRef.current.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 520);
      return;
    }

    if (isPlannerMode) {
      enterExploreMapOverview();
      fitPlannerRoutesOverview();
      return;
    }

    if (passiveTracking.location) {
      applySmoothedFollowCamera(exploreCameraRef, exploreCameraStateRef, {
        mode: 'explore',
        coordinate: currentMapCoordinate,
        heading: passiveTracking.heading || 0,
        speedMph: passiveTracking.speedMph,
        isMoving: passiveTracking.isMoving,
        roadName: selectedRoute?.roadType || '',
        route: selectedRoute,
        force: true,
      });
      return;
    }

    exploreCameraStateRef.current = null;
    const nextBounds = regionToBounds(mapFocusRegion);
    exploreCameraRef.current.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 520);
  };

  const addRouteCommunityPhoto = useCallback(
    async (route) => {
      if (!route?.id) return;
      const eligibility = getRoutePhotoEligibility(route);
      if (!eligibility.hasQualified) {
        showToast({
          title: 'Photo locked',
          message: eligibility.helper,
          accent: route.color || '#f59e0b',
          duration: 3000,
        });
        return;
      }
      if (!authUser?.id || !hasSupabaseBackendConfig) {
        showToast({
          title: 'Sign in required',
          message: 'Route photo sharing needs your Builder Drive cloud account before it can upload.',
          accent: '#f59e0b',
        });
        return;
      }

      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        showToast({
          title: 'Photo access needed',
          message: 'Allow photo library access so Builder Drive can add a route photo.',
          accent: '#f97316',
        });
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.72,
        selectionLimit: 1,
      });

      if (pickerResult.canceled || !pickerResult.assets?.[0]) return;

      setUploadingRoutePhotoId(route.id);

      try {
        const uploadedPhoto = await uploadRouteCommunityPhoto({
          userId: authUser.id,
          routeId: route.id,
          asset: pickerResult.assets[0],
          routeName: route.name,
          userDisplayName: accountProfile.displayName,
        });

        setRoutePhotoStore((prev) => mergeRoutePhotoIntoStore(prev, uploadedPhoto));
        showToast({
          title: 'Route photo shared',
          message: `${route.name} now has a shared photo in Builder Drive.`,
          accent: route.color || '#60a5fa',
          duration: 2400,
        });
      } catch (error) {
        showToast({
          title: 'Photo upload unavailable',
          message:
            error?.message ||
            'Shared route photos need the Supabase route_photos table and route-photos storage bucket configured first.',
          accent: '#f97316',
          duration: 3600,
        });
      } finally {
        setUploadingRoutePhotoId((current) => (current === route.id ? null : current));
      }
    },
    [accountProfile.displayName, authUser?.id, getRoutePhotoEligibility, showToast]
  );

  useEffect(() => {
    if (!hasSupabaseBackendConfig || routePhotoRouteIds.length === 0) return;

    let isActive = true;
    loadRouteCommunityPhotos(routePhotoRouteIds)
      .then((photoStore) => {
        if (!isActive) return;
        setRoutePhotoStore(normalizeRoutePhotoStorePayload(photoStore));
      })
      .catch(() => undefined);

    return () => {
      isActive = false;
    };
  }, [routePhotoRouteIds]);

  const handleExploreMapCameraChanged = useCallback(
    (mapState) => {
      if (mapState?.gestures?.isGestureActive) {
        markExploreMapManual();
      }
    },
    [markExploreMapManual]
  );

  const handleDriveMapStyleLoaded = useCallback(() => {
    // Mark drive map as ready when style is fully loaded
    driveMapReadyRef.current = true;
    setDriveMapStyleLoaded(true);
  }, []);

  const handleExploreMapStyleLoaded = useCallback(() => {
    // Mark explore map as ready when style is fully loaded
    exploreMapReadyRef.current = true;
    setExploreMapStyleLoaded(true);
  }, []);

  // Reset drive map style loaded flag when style URL changes
  // This ensures layers are re-added when the map style changes
  useEffect(() => {
    driveMapReadyRef.current = false;
    setDriveMapStyleLoaded(false);
  }, [activeMapStyleURL]);

  const handleDriveMapCameraChanged = useCallback(
    (mapState) => {
      if (mapState?.gestures?.isGestureActive) {
        markDriveMapManual();
      }
    },
    [markDriveMapManual]
  );

  const plannerAmbientRoutes = useMemo(() => {
    if (!isPlannerMode) return [];
    const baseRoutes = allRoutesEnabled || visibleMapRoutes.length === 0 ? nearbyRoutesBase : visibleMapRoutes;
    return baseRoutes.filter((route) => route.id !== selectedRoute?.id && getRouteCoordinates(route).length > 1);
  }, [allRoutesEnabled, isPlannerMode, nearbyRoutesBase, selectedRoute?.id, visibleMapRoutes]);
  const highlightedMapRoute = selectedRoute || null;
  const homeHeroEntranceStyle = {
    opacity: homeHeroEntrance,
    transform: [
      {
        translateY: homeHeroEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [14, 0],
        }),
      },
      {
        scale: homeHeroEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [0.992, 1],
        }),
      },
    ],
  };
  const homeGridEntranceStyle = {
    opacity: homeGridEntrance,
    transform: [
      {
        translateY: homeGridEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };
  const homeRouteEntranceStyle = {
    opacity: homeRouteEntrance,
    transform: [
      {
        translateY: homeRouteEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [10, 0],
        }),
      },
    ],
  };
  const homeBadgeEntranceStyle = {
    opacity: homeBadgeEntrance,
    transform: [
      {
        translateY: homeBadgeEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [10, 0],
        }),
      },
    ],
  };
  const routeDetailEntranceStyle = {
    opacity: routeDetailEntrance,
    transform: [
      {
        translateY: routeDetailEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };
  const driveModeEntranceStyle = {
    opacity: driveModeEntrance,
    transform: [
      {
        translateY: driveModeEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
      {
        scale: driveModeEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [0.994, 1],
        }),
      },
    ],
  };
  const livePulseStyle = settings.cinematicMotion
    ? {
        opacity: livePulse.interpolate({
          inputRange: [0, 1],
          outputRange: [0.82, 0.82 + 0.18 * signatureGlowFactor],
        }),
        transform: [
          {
            scale: livePulse.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 1 + 0.18 * signatureGlowFactor],
            }),
          },
        ],
      }
    : {
        opacity: 1,
        transform: [{ scale: 1 }],
      };
  const mapRoutePulseStyle =
    settings.cinematicMotion && settings.routePulse
      ? {
          opacity: routePulse.interpolate({
            inputRange: [0, 1],
            outputRange: [0.84, 0.84 + 0.16 * signatureGlowFactor],
          }),
        }
      : { opacity: 1 };
  useEffect(() => {
    if (!settings.cinematicMotion || !settings.routePulse) {
      setRoutePulsePhase(false);
      return undefined;
    }

    // Only start pulse effect when we're in drive mode and the map style is loaded
    // This prevents updates to layers that haven't been added yet
    if (screen !== 'drive' || !driveMapStyleLoaded) {
      setRoutePulsePhase(false);
      return undefined;
    }

    const intervalId = setInterval(() => {
      setRoutePulsePhase((prev) => !prev);
    }, 920);

    return () => clearInterval(intervalId);
  }, [settings.cinematicMotion, settings.routePulse, screen, driveMapStyleLoaded]);

  const plannerInactiveRouteLayerStyle = useMemo(
    () => ({
      halo: {
        lineColor: 'rgba(56, 189, 248, 0.16)',
        lineWidth: buildRouteLineWidthStops({
          compact: 4.5 * plannerOverlayScale,
          medium: 6.5 * plannerOverlayScale,
          wide: 9 * plannerOverlayScale,
          far: 11.5 * plannerOverlayScale,
        }),
        lineBlur: 1.3,
        lineOpacity: highlightedMapRoute ? 0.72 : 0.92,
        lineCap: 'round',
        lineJoin: 'round',
      },
      core: {
        lineColor: 'rgba(125, 211, 252, 0.8)',
        lineWidth: buildRouteLineWidthStops({
          compact: 2.2 * plannerOverlayScale,
          medium: 3.2 * plannerOverlayScale,
          wide: 4.4 * plannerOverlayScale,
          far: 5.6 * plannerOverlayScale,
        }),
        lineOpacity: highlightedMapRoute ? 0.74 : 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      },
    }),
    [highlightedMapRoute?.id, plannerOverlayScale]
  );
  const selectedRouteLayerStyle = useMemo(() => {
    const palette = getRouteRenderPalette(highlightedMapRoute?.color || '#38bdf8');
    const emphasisBoost = routePulsePhase ? 1.08 : 1;
    return {
      halo: {
        lineColor: routePulsePhase ? palette.haloStrong : palette.halo,
        lineWidth: buildRouteLineWidthStops({
          compact: 12 * plannerOverlayScale * emphasisBoost,
          medium: 16 * plannerOverlayScale * emphasisBoost,
          wide: 20 * plannerOverlayScale * emphasisBoost,
          far: 24 * plannerOverlayScale * emphasisBoost,
        }),
        lineBlur: 2.1,
        lineOpacity: routePulsePhase ? 1 : 0.94,
        lineCap: 'round',
        lineJoin: 'round',
      },
      mid: {
        lineColor: palette.mid,
        lineWidth: buildRouteLineWidthStops({
          compact: 7 * plannerOverlayScale,
          medium: 9.5 * plannerOverlayScale,
          wide: 12.5 * plannerOverlayScale,
          far: 15.5 * plannerOverlayScale,
        }),
        lineOpacity: routePulsePhase ? 1 : 0.97,
        lineCap: 'round',
        lineJoin: 'round',
      },
      core: {
        lineColor: palette.core,
        lineWidth: buildRouteLineWidthStops({
          compact: 4.2 * plannerOverlayScale,
          medium: 5.8 * plannerOverlayScale,
          wide: 7.4 * plannerOverlayScale,
          far: 9 * plannerOverlayScale,
        }),
        lineOpacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
      },
      palette,
    };
  }, [highlightedMapRoute?.color, plannerOverlayScale, routePulsePhase]);
  const liveRouteLayerStyle = useMemo(() => {
    // Only compute styles when map is ready to apply them
    // This prevents layer update errors when styles change before layers exist
    if (!driveMapStyleLoaded) {
      return null;
    }
    
    const palette = getRouteRenderPalette(activeRouteDisplay?.color || activeRouteSnapshot?.color || '#38bdf8');
    const emphasisBoost = routePulsePhase ? 1.06 : 1;
    return {
      track: {
        lineColor: routePulsePhase ? palette.haloStrong : palette.halo,
        lineWidth: buildRouteLineWidthStops({
          compact: 9.5 * emphasisBoost,
          medium: 12.5 * emphasisBoost,
          wide: 16.5 * emphasisBoost,
          far: 20,
        }),
        lineBlur: 2,
        lineOpacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
      },
      remaining: {
        lineColor: 'rgba(226, 232, 240, 0.24)',
        lineWidth: buildRouteLineWidthStops({
          compact: 4.5,
          medium: 5.8,
          wide: 7,
          far: 8,
        }),
        lineOpacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round',
      },
      completed: {
        lineColor: palette.core,
        lineWidth: buildRouteLineWidthStops({
          compact: 5.6,
          medium: 7.2,
          wide: 9,
          far: 11,
        }),
        lineOpacity: 1,
        lineCap: 'round',
        lineJoin: 'round',
      },
      palette,
    };
  }, [activeRouteDisplay?.color, activeRouteSnapshot?.color, routePulsePhase, driveMapStyleLoaded]);
  const splashGlowStyle = {
    opacity: splashGlowPulse.interpolate({
      inputRange: [0, 1],
      outputRange: [0.42, 0.88],
    }),
    transform: [
      {
        scale: splashGlowPulse.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 1.14],
        }),
      },
    ],
  };
  const splashBootWidth = splashBootProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, SCREEN_WIDTH],
  });
  const splashContentStyle = {
    opacity: splashOpacity,
    transform: [
      {
        scale: splashContentEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [0.97, 1],
        }),
      },
      {
        translateY: splashContentEntrance.interpolate({
          inputRange: [0, 1],
          outputRange: [10, 0],
        }),
      },
    ],
  };
  const currentSplashScene = SPLASH_SCENES[splashSceneIndex % SPLASH_SCENES.length] || {
    id: 'fallback',
    title: BRAND_PRODUCT_NAME,
    subtitle: 'North Bay drive archive',
    color: '#60a5fa',
  };
  const incomingSplashScene =
    splashIncomingSceneIndex != null ? SPLASH_SCENES[splashIncomingSceneIndex % SPLASH_SCENES.length] || null : null;
  const splashIncomingStyle = {
    opacity: splashSceneFade,
  };
  const toastAnimatedStyle = {
    opacity: toastOpacity,
    transform: [{ translateY: toastLift }],
  };
  const driveCompletionBackdropStyle = {
    opacity: driveCompletionOverlay,
  };
  const driveCompletionPanelStyle = {
    opacity: driveCompletionPanel,
    transform: [
      {
        translateY: driveCompletionPanel.interpolate({
          inputRange: [0, 1],
          outputRange: [28, 0],
        }),
      },
      {
        scale: driveCompletionPanel.interpolate({
          inputRange: [0, 1],
          outputRange: [0.976, 1],
        }),
      },
    ],
  };

  useEffect(() => {
    if (screen !== 'explore') {
      telemetrySheetGestureActiveRef.current = false;
      plannerSheetGestureActiveRef.current = false;
      setTelemetrySheetGestureActive(false);
      setPlannerSheetGestureActive(false);
      telemetrySheetScrollOffsetRef.current = 0;
      plannerSheetScrollOffsetRef.current = 0;
      telemetrySheetProgressRef.current = MAP_TELEMETRY_SHEET_SNAP_POINTS[0] ?? 0;
      plannerSheetProgressRef.current = PLANNER_SHEET_SNAP_POINTS[0] ?? 0;
      mapTelemetrySheetProgress.setValue(0);
      plannerSheetProgress.setValue(0);
    }
  }, [mapTelemetrySheetProgress, plannerSheetProgress, screen]);

  useEffect(() => {
    if (screen !== 'explore') return;
    if (telemetrySheetGestureActiveRef.current || plannerSheetGestureActiveRef.current) return;

    if (isPlannerMode) {
      telemetrySheetScrollOffsetRef.current = 0;
      telemetrySheetProgressRef.current = MAP_TELEMETRY_SHEET_SNAP_POINTS[0] ?? 0;
      mapTelemetrySheetProgress.setValue(0);
      const nextPlannerTarget = hasPriorityExploreSelection
        ? Math.max(defaultPlannerSheetSnap, PLANNER_SHEET_SNAP_POINTS[1] ?? 0.56)
        : defaultPlannerSheetSnap;
      animatePlannerSheet(nextPlannerTarget);
      return;
    }

    plannerSheetScrollOffsetRef.current = 0;
    plannerSheetProgressRef.current = PLANNER_SHEET_SNAP_POINTS[0] ?? 0;
    plannerSheetProgress.setValue(0);
    const nextTelemetryTarget = hasPriorityExploreSelection
      ? Math.max(defaultTelemetrySheetSnap, MAP_TELEMETRY_SHEET_SNAP_POINTS[1] ?? 0.54)
      : defaultTelemetrySheetSnap;
    animateMapTelemetrySheet(nextTelemetryTarget);
  }, [
    defaultPlannerSheetSnap,
    defaultTelemetrySheetSnap,
    hasPriorityExploreSelection,
    isPlannerMode,
    animateMapTelemetrySheet,
    animatePlannerSheet,
    screen,
  ]);

  useEffect(() => {
    if (!selectedPoiId) return;

    const visiblePoiIds = new Set([
      ...plannerVisiblePois.map((poi) => poi.id),
      ...nearbyMapPois.map((poi) => poi.id),
    ]);

    if (!visiblePoiIds.has(selectedPoiId)) {
      setSelectedPoiId(null);
    }
  }, [nearbyMapPois, plannerVisiblePois, selectedPoiId]);

  useEffect(() => {
    updatePoiStore((prev) => {
      if (prev.selectedPoiId === selectedPoiId) return prev;
      return {
        ...prev,
        selectedPoiId,
      };
    });
  }, [selectedPoiId]);

  useEffect(() => {
    if (screen !== 'explore') {
      resumeExploreMapFollow();
      return;
    }

    if (isPlannerMode || hasActiveRouteSession || selectedDestinationCoordinate) {
      resumeExploreMapFollow();
    }
  }, [
    hasActiveRouteSession,
    isPlannerMode,
    resumeExploreMapFollow,
    screen,
    selectedDestinationCoordinate?.latitude,
    selectedDestinationCoordinate?.longitude,
  ]);

  useEffect(() => {
    resumeDriveMapFollow();
  }, [activeRouteDisplay?.id, resumeDriveMapFollow, screen]);

  useEffect(() => {
    if (screen !== 'explore' || !exploreCameraRef.current) return;

    const timeoutId = setTimeout(() => {
      if (isPlannerMode) {
        if (exploreMapInteractionModeRef.current === MAP_INTERACTION_MODES.MANUAL) {
          return;
        }

        if (selectedRoute?.bounds?.region || selectedRouteCoordinates.length > 0) {
          exploreCameraStateRef.current = null;
          const nextBounds = selectedRoute?.bounds?.region
            ? regionToBounds(selectedRoute.bounds.region)
            : coordinatesToBounds(selectedRouteCoordinates, 0.012);
          exploreCameraRef.current?.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 760);
          return;
        }

        if (selectedDestinationCoordinate && destinationFocusRegion) {
          exploreCameraStateRef.current = null;
          const nextBounds = regionToBounds(destinationFocusRegion);
          exploreCameraRef.current?.fitBounds(nextBounds.ne, nextBounds.sw, [96, 34, 340, 34], 760);
          return;
        }

        exploreCameraStateRef.current = null;
        const plannerBounds = regionToBounds(mapFocusRegion);
        exploreCameraRef.current?.fitBounds(plannerBounds.ne, plannerBounds.sw, [90, 34, 240, 34], 720);
        return;
      }

      if (exploreMapInteractionModeRef.current === MAP_INTERACTION_MODES.MANUAL) {
        return;
      }

      if (!isPlannerMode && hasActiveRouteSession && passiveTracking.location) {
        applySmoothedFollowCamera(exploreCameraRef, exploreCameraStateRef, {
          mode: 'explore',
          coordinate: liveVehicleCoordinate,
          heading: activeNavigation?.snappedHeading || passiveTracking.heading || 0,
          speedMph: passiveTracking.speedMph,
          isMoving: passiveTracking.isMoving,
          roadName: activeNavigation?.currentRoadName || activeGuidanceStep?.name || activeRouteDisplay?.roadType || '',
          route: activeRouteDisplay,
        });
        return;
      }

      if (!isPlannerMode && selectedDestinationCoordinate && destinationNavigationBounds) {
        exploreCameraStateRef.current = null;
        exploreCameraRef.current?.fitBounds(destinationNavigationBounds.ne, destinationNavigationBounds.sw, [112, 32, 324, 32], 720);
        return;
      }

      if (!isPlannerMode && passiveTracking.location) {
        applySmoothedFollowCamera(exploreCameraRef, exploreCameraStateRef, {
          mode: 'explore',
          coordinate: currentMapCoordinate,
          heading: passiveTracking.heading || 0,
          speedMph: passiveTracking.speedMph,
          isMoving: passiveTracking.isMoving,
          roadName: selectedRoute?.roadType || '',
          route: selectedRoute,
        });
        return;
      }

      exploreCameraStateRef.current = null;
      const fallbackBounds = regionToBounds(NORTH_BAY_REGION);
      exploreCameraRef.current?.fitBounds(fallbackBounds.ne, fallbackBounds.sw, [90, 34, 240, 34], 720);
    }, isPlannerMode ? 120 : 0);

    return () => clearTimeout(timeoutId);
  }, [
    activeGuidanceStep?.name,
    currentMapLatitude,
    currentMapLongitude,
    destinationFocusRegion?.latitude,
    destinationFocusRegion?.longitude,
    destinationFocusRegion?.latitudeDelta,
    destinationFocusRegion?.longitudeDelta,
    destinationNavigationBounds?.ne?.[0],
    destinationNavigationBounds?.ne?.[1],
    destinationNavigationBounds?.sw?.[0],
    destinationNavigationBounds?.sw?.[1],
    hasActiveRouteSession,
    isPlannerMode,
    applySmoothedFollowCamera,
    activeRouteDisplay?.id,
    liveVehicleCoordinate?.latitude,
    liveVehicleCoordinate?.longitude,
    activeNavigation?.snappedHeading,
    activeNavigation?.currentRoadName,
    passiveTracking.heading,
    passiveTracking.isMoving,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    passiveTracking.speedMph,
    screen,
    selectedDestination?.id,
    selectedRoute?.id,
    settings.mapFollowMode,
    mapFocusRegion.latitude,
    mapFocusRegion.longitude,
    mapFocusRegion.latitudeDelta,
    mapFocusRegion.longitudeDelta,
    exploreMapInteractionMode,
  ]);

  useEffect(() => {
    if (screen !== 'explore') {
      exploreCameraStateRef.current = null;
    }
    if (screen !== 'driveMode') {
      driveCameraStateRef.current = null;
    }
  }, [screen, isPlannerMode, settings.mapFollowMode]);

  useEffect(() => {
    if (screen !== 'driveMode' || !driveCameraRef.current || !activeRouteDisplay) return;

    const timeoutId = setTimeout(() => {
      if (driveMapInteractionModeRef.current === MAP_INTERACTION_MODES.MANUAL) {
        return;
      }

      if (hasActiveRouteSession && passiveTracking.location) {
        applySmoothedFollowCamera(driveCameraRef, driveCameraStateRef, {
          mode: 'drive',
          coordinate: liveVehicleCoordinate,
          heading: activeNavigation?.snappedHeading || passiveTracking.heading || 0,
          speedMph: passiveTracking.speedMph,
          isMoving: passiveTracking.isMoving,
          roadName: driveCurrentRoadName || activeNavigation?.currentRoadName || activeRouteDisplay?.roadType || '',
          route: activeRouteDisplay,
          padding: DRIVE_CAMERA_FOLLOW_PADDING,
        });
        return;
      }

      if (activeRouteDisplay?.bounds?.region || liveRouteCoordinates.length > 0) {
        driveCameraStateRef.current = null;
        const nextBounds = activeRouteDisplay?.bounds?.region
          ? regionToBounds(activeRouteDisplay.bounds.region)
          : coordinatesToBounds(liveRouteCoordinates, 0.012);
        driveCameraRef.current?.fitBounds(
          nextBounds.ne,
          nextBounds.sw,
          [
            DRIVE_ROUTE_EDGE_PADDING.top,
            DRIVE_ROUTE_EDGE_PADDING.right,
            DRIVE_ROUTE_EDGE_PADDING.bottom,
            DRIVE_ROUTE_EDGE_PADDING.left,
          ],
          820
        );
      }
    }, hasActiveRouteSession && passiveTracking.location ? 0 : 160);

    return () => clearTimeout(timeoutId);
  }, [
    activeNavigation?.snappedHeading,
    applySmoothedFollowCamera,
    activeRouteDisplay,
    currentMapLatitude,
    currentMapLongitude,
    driveCurrentRoadName,
    hasActiveRouteSession,
    liveRouteCoordinates,
    liveVehicleCoordinate?.latitude,
    liveVehicleCoordinate?.longitude,
    passiveTracking.heading,
    passiveTracking.isMoving,
    passiveTracking.location?.latitude,
    passiveTracking.location?.longitude,
    passiveTracking.speedMph,
    screen,
    settings.mapFollowMode,
    driveMapInteractionMode,
  ]);

  useEffect(() => {
    if (screen !== 'driveMode') {
      driveSheetGestureActiveRef.current = false;
      setDriveSheetGestureActive(false);
      driveSheetScrollOffsetRef.current = 0;
      driveSheetProgressRef.current = DRIVE_SHEET_SNAP_POINTS[0] ?? 0;
      driveSheetProgress.setValue(0);
      return;
    }

    if (driveSheetGestureActiveRef.current) return;
    animateDriveSheet(defaultDriveSheetSnap);
  }, [animateDriveSheet, defaultDriveSheetSnap, driveSheetProgress, screen]);

  const settingsGoalProgressCount = SETTINGS_DRIVING_GOAL_KEYS.filter((key) => Number(settings[key]) > 0).length;
  const exploreMapIsManual = exploreMapInteractionMode === MAP_INTERACTION_MODES.MANUAL;
  const exploreMapIsOverview = exploreMapInteractionMode === MAP_INTERACTION_MODES.OVERVIEW;
  const driveMapIsManual = driveMapInteractionMode === MAP_INTERACTION_MODES.MANUAL;
  const exploreFollowStatusLabel = isPlannerMode
    ? exploreMapIsManual
      ? 'Free look'
      : exploreMapIsOverview
        ? 'Route overview'
        : 'Focused route'
    : exploreMapIsManual
      ? 'Free look'
      : hasActiveRouteSession
        ? 'Following route'
        : selectedDestinationCoordinate
          ? 'Destination focus'
          : 'Centered';
  const driveFollowStatusLabel = driveMapIsManual ? 'Free look' : 'Following';
  const settingsPageMeta = {
    home: {
      title: 'Settings',
      helper: 'Choose a section to tune Builder Drive without cramming every control into one page.',
    },
    account: {
      title: 'Account',
      helper: 'Identity, notifications, profile presentation, and sign-in controls.',
    },
    drive: {
      title: 'Drive Mode',
      helper: 'Tune what live driving feels like once a route starts.',
    },
    routes: {
      title: 'Route Preferences',
      helper: 'Shape discovery toward the kinds of roads and scenery you actually want.',
    },
    telemetry: {
      title: 'Map / Telemetry',
      helper: 'Keep the live map smoother, clearer, and less noisy while still staying useful.',
    },
    goals: {
      title: 'Goals',
      helper: 'Mileage, streaks, route milestones, and the targets that drive progression.',
    },
    appearance: {
      title: 'Appearance',
      helper: 'Theme, accent, map tone, and the overall cabin mood.',
    },
    cloud: {
      title: 'Cloud & Data',
      helper: 'Backup confidence, restore behavior, and your local reset controls.',
    },
    about: {
      title: 'Advanced / About',
      helper: 'Version, product behavior, and the lower-level controls you rarely need.',
    },
  };
  const settingsPageCards = [
    {
      id: 'account',
      eyebrow: 'Profile',
      title: 'Account',
      detail: authUser?.email || 'Signed-in session',
      accent: '#60a5fa',
    },
    {
      id: 'drive',
      eyebrow: 'In motion',
      title: 'Drive Mode',
      detail: `${formatPreferenceLabel(settings.speedometerStyle)} HUD • ${formatPreferenceLabel(settings.telemetryDensity)} telemetry`,
      accent: '#22d3ee',
    },
    {
      id: 'routes',
      eyebrow: 'Discovery',
      title: 'Route Preferences',
      detail: `${getScenicPriorityLabel(settings.scenicPriority)} • ${getRoadPreferenceLabel(settings.roadPreference)}`,
      accent: favoriteRoute?.color || '#60a5fa',
    },
    {
      id: 'telemetry',
      eyebrow: 'Map',
      title: 'Map / Telemetry',
      detail: `${formatPreferenceLabel(settings.mapFollowMode)} • ${formatPreferenceLabel(settings.speedHudPosition)}`,
      accent: '#38bdf8',
    },
    {
      id: 'goals',
      eyebrow: 'Progress',
      title: 'Goals',
      detail: `${settingsGoalProgressCount} active targets`,
      accent: '#f59e0b',
    },
    {
      id: 'appearance',
      eyebrow: 'Theme',
      title: 'Appearance',
      detail: `${formatPreferenceLabel(settings.themeMode)} mode • ${formatPreferenceLabel(settings.accentGlowColor)} accent`,
      accent: accentColor,
    },
    {
      id: 'cloud',
      eyebrow: 'Backup',
      title: 'Cloud & Data',
      detail: hasReliableCloudBackup ? 'Protected across reinstalls' : cloudStatusMetaLabel,
      accent: hasReliableCloudBackup ? '#22c55e' : '#f59e0b',
    },
    {
      id: 'about',
      eyebrow: 'Product',
      title: 'Advanced / About',
      detail: `Version ${APP_VERSION}`,
      accent: '#a855f7',
    },
  ];
  const isSettingsHome = settingsPage === SETTINGS_HOME_PAGE_ID;
  const activeSettingsPageCard = settingsPageCards.find((card) => card.id === settingsPage) || settingsPageCards[0];
  const activeSettingsPageMeta = settingsPageMeta[settingsPage] || settingsPageMeta[SETTINGS_HOME_PAGE_ID];
  const settingsHeaderTitle = isSettingsHome ? 'Settings' : activeSettingsPageMeta.title;
  const settingsHeaderEyebrow = isSettingsHome ? 'Builder Drive' : activeSettingsPageCard.eyebrow;
  const settingsHeaderSubtitle = isSettingsHome ? cloudStatusHelperText : activeSettingsPageMeta.helper;

  const homeScreen = (
    <Animated.ScrollView
      style={styles.homeDashboardScreen}
      contentContainerStyle={[
        styles.homeDashboardScrollContent,
        {
          paddingTop: homeDensityTopPadding,
          paddingBottom: homeDashboardBottomPadding,
        },
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <AppHeader
        title="Drive Dashboard"
        subtitle={dashboardHeaderSubtitle}
        onProfile={() => setShowProfile(true)}
        profileInitials={profileBadgeLabel}
        profileImageUri={profileImageUri}
        showProfileInitials={settings.showDisplayInitials}
      />

      <View style={styles.homeDashboardShell}>
        <Animated.View
          style={[
            styles.heroCard,
            styles.homeDashboardHero,
            homeHeroEntranceStyle,
            {
              borderColor: favoriteRoute.color + '44',
              shadowColor: favoriteRoute.color,
            },
          ]}
        >
          <View
            style={[
              styles.surfaceGlowOrb,
              styles.surfaceGlowOrbPrimary,
              styles.homeDashboardHeroGlowPrimary,
              { backgroundColor: favoriteRoute.color + '16', shadowColor: favoriteRoute.color },
            ]}
          />
          <View
            style={[
              styles.surfaceGlowOrb,
              styles.surfaceGlowOrbSecondary,
              styles.homeDashboardHeroGlowSecondary,
              { backgroundColor: '#60a5fa10', shadowColor: '#60a5fa' },
            ]}
          />
          <View style={styles.homeDashboardHeroHeader}>
            <View style={styles.homeDashboardHeroTitleWrap}>
              <Text style={styles.cardLabel}>Search</Text>
              <Text
                style={[
                  styles.homeDashboardHeroTitle,
                  isCompactDashboardViewport && styles.homeDashboardHeroTitleCompact,
                ]}
                numberOfLines={1}
              >
                {dashboardHeroTitle}
              </Text>
            </View>
            <Text style={styles.homeDashboardHeroMeta} numberOfLines={1}>
              {searchLoading ? 'Searching live' : selectedDestination ? 'Destination ready' : dashboardIsEstablished ? 'Quick launch' : 'Command center'}
            </Text>
          </View>
          {dashboardShouldShowExtendedGuidance ? (
            <Text style={styles.homeDashboardHeroHelper} numberOfLines={isVeryCompactDashboardViewport || dashboardIsSettled ? 1 : 2}>
              {dashboardHeroHelper}
            </Text>
          ) : null}

          <View style={styles.homeSearchBar}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search destinations, routes, coffee, overlooks..."
              placeholderTextColor="#7f8fad"
              style={styles.homeSearchInput}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>

          {dashboardHasHeroSearchResults ? (
            <View style={[styles.homeSearchResultsCard, styles.homeDashboardSearchResultsCard]}>
              <ScrollView
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                style={styles.homeDashboardSearchResultsScroller}
                showsVerticalScrollIndicator={false}
              >
                <SearchResultsPanel
                  results={searchResults}
                  onPress={handleSearchResultSelect}
                  emptyMessage="No results yet. Try an address, town, route name, or nearby stop."
                  limit={isVeryCompactDashboardViewport ? 3 : 4}
                />
              </ScrollView>
            </View>
          ) : null}

          {selectedDestination ? (
            <View
              style={[
                styles.homeDashboardDestinationStrip,
                { borderColor: (selectedDestination.accent || '#60a5fa') + '36' },
              ]}
            >
              <View style={styles.homeDashboardDestinationTextWrap}>
                <Text style={[styles.homeDashboardDestinationLabel, { color: selectedDestination.accent || '#60a5fa' }]}>
                  Destination
                </Text>
                <Text style={styles.homeDashboardDestinationTitle} numberOfLines={isVeryCompactDashboardViewport ? 1 : 2} ellipsizeMode="tail">
                  {selectedDestination.name}
                </Text>
                <Text style={styles.homeDashboardDestinationMeta} numberOfLines={2} ellipsizeMode="tail">
                  {selectedDestination.subtitle || selectedDestination.address || 'Ready in Explore'}
                </Text>
              </View>
              <View style={styles.homeDashboardDestinationActions}>
                <PremiumTouchable
                  style={[
                    styles.homeDashboardDestinationButton,
                    isVeryCompactDashboardViewport && styles.homeDashboardDestinationButtonStacked,
                  ]}
                  onPress={() => (destinationSuggestedRoute ? previewRoute(destinationSuggestedRoute) : openDestinationInExplore(selectedDestination, 'map'))}
                >
                  <Text style={styles.homeDashboardDestinationButtonText} numberOfLines={1}>
                    {destinationSuggestedRoute ? 'Preview' : 'Explore'}
                  </Text>
                </PremiumTouchable>
                <PremiumTouchable
                  style={[
                    styles.homeDashboardDestinationButton,
                    isVeryCompactDashboardViewport && styles.homeDashboardDestinationButtonStacked,
                    styles.homeDashboardDestinationButtonPrimary,
                    { borderColor: (selectedDestination.accent || '#60a5fa') + '52' },
                  ]}
                  onPress={startDestinationNavigation}
                >
                  <Text style={[styles.homeDashboardDestinationButtonText, { color: selectedDestination.accent || '#60a5fa' }]} numberOfLines={1}>
                    Navigate
                  </Text>
                </PremiumTouchable>
              </View>
            </View>
          ) : null}

          <View style={styles.homeDashboardQuickActionRow}>
            {dashboardQuickActions.map((action) => (
              <PremiumTouchable
                key={action.id}
                style={[styles.homeDashboardQuickActionChip, { borderColor: action.accent + '24' }]}
                onPress={action.onPress}
              >
                <Text style={[styles.homeDashboardQuickActionLabel, { color: action.accent }]} numberOfLines={1}>
                  {action.label}
                </Text>
                {!isVeryCompactDashboardViewport && !dashboardIsEstablished ? (
                  <Text style={styles.homeDashboardQuickActionMeta} numberOfLines={1}>{action.meta}</Text>
                ) : null}
              </PremiumTouchable>
            ))}
          </View>
        </Animated.View>

        <Animated.View style={[styles.homeDashboardStatsRow, homeGridEntranceStyle]}>
          <View style={styles.homeDashboardStatCard}>
            <Text style={styles.statPillLabel}>Today</Text>
            <Text style={styles.homeDashboardStatValue}>{formatDistance(milesToday, settings.units)}</Text>
          </View>
          <View style={styles.homeDashboardStatCard}>
            <Text style={styles.statPillLabel}>Week</Text>
            <Text style={[styles.homeDashboardStatValue, isCompactDashboardViewport && styles.homeDashboardStatValueCompact]} numberOfLines={1}>
              {formatDistance(weekMiles, settings.units)}
            </Text>
          </View>
          <View style={styles.homeDashboardStatCard}>
            <Text style={styles.statPillLabel}>Streak</Text>
            <Text style={styles.homeDashboardStatValue}>{streak}d</Text>
          </View>
        </Animated.View>

        <Animated.View style={[styles.homeDashboardMainGrid, homeRouteEntranceStyle]}>
          <View
            style={[
              styles.homeDashboardPrimaryPanel,
              styles.homeWeeklyScoreCard,
              { borderColor: '#22d3ee24', shadowColor: '#22d3ee' },
            ]}
          >
            <View style={styles.homeWeeklyScoreHeader}>
              <Text style={styles.cardLabel}>Weekly Driver Score</Text>
              <View style={styles.homeDashboardScoreMetaWrap}>
                <Text style={[styles.homeWeeklyScoreDelta, { color: weeklyDriverDelta >= 0 ? '#22c55e' : '#f59e0b' }]}>
                  {dashboardScoreDeltaLabel}
                </Text>
                <Text style={styles.homeDashboardScoreMeta}>Week of {safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.weekKey : 'this week'}</Text>
              </View>
            </View>
            <View style={styles.homeWeeklyScoreBody}>
              <Text style={[styles.homeWeeklyScoreValue, isCompactDashboardViewport && styles.homeWeeklyScoreValueCompact]}>
                {safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.score : 0}
              </Text>
              <View style={styles.homeWeeklyScoreTextWrap}>
                <Text style={styles.homeWeeklyScoreTier} numberOfLines={1}>{safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.tier : 'New Driver'}</Text>
                <Text style={styles.homeWeeklyScoreSummary} numberOfLines={dashboardIsEstablished ? 2 : 3}>
                  {getMeaningfulDashboardText(safeWeeklyDriverScore && typeof safeWeeklyDriverScore === 'object' ? safeWeeklyDriverScore.summary : '', weeklyDriverScoreFallback.summary)}
                </Text>
              </View>
            </View>
            <View style={styles.homeDashboardScoreSignalRow}>
              {weeklyDriverTopSignals.map((item) => (
                <View key={item.key} style={styles.homeDashboardScoreSignalCard}>
                  <Text style={styles.homeDashboardScoreSignalLabel} numberOfLines={1}>{item.label}</Text>
                  <Text style={styles.homeDashboardScoreSignalValue}>{item.value}</Text>
                </View>
              ))}
            </View>
            {dashboardShouldShowExtendedGuidance ? (
              <View style={styles.homeDashboardScoreGuideCard}>
                <Text style={styles.homeDashboardScoreGuideEyebrow}>How it works</Text>
                <Text style={styles.homeDashboardScoreGuideText} numberOfLines={dashboardIsSettled || isVeryCompactDashboardViewport ? 2 : 4}>
                  {dashboardIsEstablished
                    ? 'Weekly miles, consistency, discovery, and route quality shape this score.'
                    : weeklyDriverScoreGuide}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.homeDashboardUtilityColumn}>
            <Animated.View
              style={[
                styles.homeRecentSummaryCard,
                styles.homeDashboardUtilityCard,
                homeGridEntranceStyle,
                { borderColor: favoriteRoute.color + '1f', shadowColor: favoriteRoute.color },
              ]}
            >
              <View style={styles.homeRecentSummaryHeader}>
                <Text style={styles.cardLabel}>Recent overview</Text>
                <Text style={styles.homeRecentSummaryMeta}>{dashboardRecentStatusLabel}</Text>
              </View>
              <Text style={styles.homeRecentSummaryTitle} numberOfLines={dashboardIsEstablished ? 1 : 2}>
                {dashboardRecentTitle}
              </Text>
              {dashboardShouldShowSupportCopy ? (
                <Text style={styles.homeDashboardUtilityCopy} numberOfLines={dashboardIsEstablished ? 1 : 2}>
                  {dashboardRecentMeta}
                </Text>
              ) : null}
              {!dashboardIsEstablished ? (
                <View style={styles.homeDashboardUtilityMetaGrid}>
                  <View style={styles.homeDashboardUtilityMetric}>
                    <Text style={styles.homeDashboardUtilityMetricLabel}>Recent place</Text>
                    <Text style={styles.homeDashboardUtilityMetricValue} numberOfLines={1}>
                      {dashboardRecentPlaceLabel}
                    </Text>
                  </View>
                  <View style={styles.homeDashboardUtilityMetric}>
                    <Text style={styles.homeDashboardUtilityMetricLabel}>Recent route</Text>
                    <Text style={styles.homeDashboardUtilityMetricValue} numberOfLines={1}>
                      {dashboardRecentRouteLabel}
                    </Text>
                  </View>
                </View>
              ) : null}
            </Animated.View>

            <Animated.View style={[styles.homeDashboardUtilityStack, homeBadgeEntranceStyle]}>
              <PremiumTouchable
                style={[
                  styles.homeRefinedSupportCard,
                  styles.homeDashboardMiniRouteCard,
                  { borderColor: (dashboardAccentRoute?.color || '#60a5fa') + '28', shadowColor: dashboardAccentRoute?.color || '#60a5fa' },
                ]}
                onPress={() => {
                  if (selectedDestination) {
                    openDestinationInExplore(selectedDestination, 'planner');
                    return;
                  }
                  const previewTarget = isZeroState ? dashboardFeaturedRoute : dashboardAccentRoute;
                  if (previewTarget) previewRoute(previewTarget);
                }}
              >
                <Text style={styles.cardLabel}>{selectedDestination ? 'Map route' : isZeroState ? 'Planner shortcut' : 'Suggested route'}</Text>
                <Text style={styles.homeDashboardMiniRouteTitle} numberOfLines={1}>
                  {dashboardSuggestedTitle}
                </Text>
                {dashboardShouldShowSupportCopy ? (
                  <Text style={styles.homeDashboardUtilityCopy} numberOfLines={dashboardIsEstablished ? 1 : 2}>
                    {dashboardSuggestedCopy}
                  </Text>
                ) : null}
              </PremiumTouchable>

              <View
                style={[
                  styles.homeAchievementPreviewCard,
                  styles.homeDashboardAchievementCard,
                  { borderColor: dashboardAchievementAccent + '32' },
                ]}
              >
                <View style={styles.homeAchievementPreviewHeader}>
                  <Text style={styles.cardLabel}>Achievements</Text>
                  <Text style={styles.homeAchievementPreviewMeta}>{visibleAchievementsUnlocked}/{VISIBLE_ACHIEVEMENT_DEFINITIONS.length}</Text>
                </View>
                <Text style={styles.homeAchievementPreviewTitle} numberOfLines={1}>
                  {dashboardAchievementTitle}
                </Text>
                {dashboardShouldShowSupportCopy ? (
                  <Text style={styles.homeAchievementPreviewCopy} numberOfLines={dashboardIsEstablished ? 1 : 2}>
                    {dashboardAchievementCopy}
                  </Text>
                ) : null}
                <AnimatedProgressBar
                  progress={(safeCloseUnlockAchievement?.progress || 0) / 100}
                  trackStyle={styles.homeAchievementTrack}
                  fillStyle={styles.homeAchievementFill}
                  gradientColors={getGradientStops(safeCloseUnlockAchievement?.accent || '#a855f7').slice(0, 2)}
                />
              </View>
            </Animated.View>
          </View>
        </Animated.View>
      </View>
    </Animated.ScrollView>
  );

  const exploreScreen = !isMapboxRuntimeReady ? (
    <View style={styles.realMapScreen}>
      <MapboxFallbackSurface
        title={mapboxStatusTitle}
        message={mapboxStatusMessage}
        detail={mapboxStatusDetail}
      />
    </View>
  ) : (
    <View style={styles.realMapScreen}>
        <Mapbox.MapView
          ref={exploreMapRef}
          style={styles.realMap}
          styleURL={activeMapStyleURL}
          compassEnabled={false}
          scaleBarEnabled={false}
          logoEnabled={false}
          attributionEnabled={false}
          requestDisallowInterceptTouchEvent
          scrollEnabled={true}
          zoomEnabled={true}
          pitchEnabled={false}
          rotateEnabled={!isPlannerMode && settings.mapFollowMode !== 'north-up'}
          onCameraChanged={handleExploreMapCameraChanged}
          onDidFinishLoadingStyle={handleExploreMapStyleLoaded}
          onPress={() => {
            dismissSearchKeyboard();
            setSelectedPoiId(null);
          }}
        >
          <Mapbox.Camera
            ref={exploreCameraRef}
            centerCoordinate={coordinateToPosition(currentMapCoordinate)}
            zoomLevel={passiveTracking.hasFix ? 13.4 : 9.2}
            animationMode="easeTo"
            animationDuration={0}
          />
          {isPlannerMode
            ? plannerAmbientRoutes.map((route) => (
                <Mapbox.ShapeSource
                  key={`explore-route-${route.id}`}
                  id={`explore-route-${route.id}`}
                  shape={buildFeatureCollection([buildLineFeature(getRouteCoordinates(route), { routeId: route.id })])}
                  onPress={() => previewRoute(route)}
                >
                  <Mapbox.LineLayer
                    id={`explore-route-base-${route.id}`}
                    style={plannerInactiveRouteLayerStyle.halo}
                  />
                  <Mapbox.LineLayer
                    id={`explore-route-main-${route.id}`}
                    style={{
                      ...plannerInactiveRouteLayerStyle.core,
                      lineColor: getRouteRenderPalette(route.color).mid,
                    }}
                  />
                </Mapbox.ShapeSource>
              ))
            : null}

          {!isPlannerMode && hasActiveRouteSession && activeRouteSnapshot && liveRouteCoordinates.length > 1 ? (
            <>
              <Mapbox.ShapeSource
                id="live-route-track"
                shape={buildFeatureCollection([buildLineFeature(liveRouteCoordinates, { routeId: activeRouteSnapshot.id })])}
              >
                <Mapbox.LineLayer
                  id="live-route-track-base"
                  style={liveRouteLayerStyle.track}
                />
              </Mapbox.ShapeSource>
              <Mapbox.ShapeSource
                id="live-route-progress"
                shape={buildFeatureCollection([buildLineFeature(completedLiveCoordinates, { routeId: activeRouteSnapshot.id })])}
              >
                <Mapbox.LineLayer
                  id="live-route-progress-line"
                  style={liveRouteLayerStyle.completed}
                />
              </Mapbox.ShapeSource>
            </>
          ) : null}

          {isPlannerMode && highlightedMapRoute ? (
            <>
              <Mapbox.ShapeSource
                id={`selected-route-${highlightedMapRoute.id}`}
                shape={buildFeatureCollection([buildLineFeature(getRouteCoordinates(highlightedMapRoute), { routeId: highlightedMapRoute.id })])}
                onPress={() => previewRoute(highlightedMapRoute)}
              >
                <Mapbox.LineLayer
                  id={`selected-route-glow-${highlightedMapRoute.id}`}
                  style={selectedRouteLayerStyle.halo}
                />
                <Mapbox.LineLayer
                  id={`selected-route-mid-${highlightedMapRoute.id}`}
                  style={selectedRouteLayerStyle.mid}
                />
                <Mapbox.LineLayer
                  id={`selected-route-main-${highlightedMapRoute.id}`}
                  style={selectedRouteLayerStyle.core}
                />
              </Mapbox.ShapeSource>
              {selectedRouteStartCoordinate ? (
                <MapMarker coordinate={selectedRouteStartCoordinate} onPress={() => previewRoute(highlightedMapRoute)}>
                  <View
                    style={[
                      styles.realMapRoutePin,
                      styles.realMapRoutePinStart,
                      {
                        borderColor: selectedRouteLayerStyle.palette.endpoint,
                        shadowColor: selectedRouteLayerStyle.palette.core,
                        backgroundColor: selectedRouteLayerStyle.palette.haloStrong,
                      },
                    ]}
                  >
                    <View style={styles.realMapRoutePinStartCore} />
                  </View>
                </MapMarker>
              ) : null}
              {selectedRouteEndCoordinate ? (
                <MapMarker coordinate={selectedRouteEndCoordinate} onPress={() => previewRoute(highlightedMapRoute)}>
                  <Animated.View style={mapRoutePulseStyle}>
                    <View
                      style={[
                        styles.realMapRoutePin,
                        styles.realMapRoutePinActive,
                        {
                          borderColor: selectedRouteLayerStyle.palette.endpoint,
                          shadowColor: selectedRouteLayerStyle.palette.core,
                          backgroundColor: selectedRouteLayerStyle.palette.haloStrong,
                        },
                      ]}
                    >
                      <View style={[styles.realMapRoutePinCore, { backgroundColor: selectedRouteLayerStyle.palette.core }]} />
                    </View>
                  </Animated.View>
                </MapMarker>
              ) : null}
              {settings.routeLabels
                ? selectedRouteWaypoints.map((coordinate, index) => (
                    <MapMarker key={`route-waypoint-${highlightedMapRoute.id}-${index}`} coordinate={coordinate} onPress={() => previewRoute(highlightedMapRoute)}>
                      <Animated.View style={mapRoutePulseStyle}>
                        <View
                          style={[
                            styles.realMapWaypointMarker,
                            styles.realMapWaypointMarkerActive,
                            {
                              borderColor: selectedRouteLayerStyle.palette.endpoint,
                              shadowColor: selectedRouteLayerStyle.palette.core,
                              backgroundColor: selectedRouteLayerStyle.palette.haloStrong,
                            },
                          ]}
                        >
                          <Text style={[styles.realMapWaypointMarkerText, { color: selectedRouteLayerStyle.palette.core }]}>{index + 1}</Text>
                        </View>
                      </Animated.View>
                    </MapMarker>
                  ))
                : null}
            </>
          ) : null}

          {selectedDestinationCoordinate ? (
            <MapMarker coordinate={selectedDestinationCoordinate}>
              <View style={[styles.realMapDestinationMarker, { borderColor: selectedDestination.accent || '#60a5fa' }]}>
                <View style={[styles.realMapDestinationMarkerCore, { backgroundColor: selectedDestination.accent || '#60a5fa' }]} />
              </View>
            </MapMarker>
          ) : null}

          {settings.showPois
            ? (isPlannerMode ? plannerVisiblePois : nearbyMapPois).map((poi) => (
                <MapMarker
                  key={`explore-poi-${poi.id}`}
                  coordinate={poi.coordinate}
                  allowOverlap={false}
                  allowOverlapWithPuck={false}
                  onPress={() => selectExplorePoi(poi.id)}
                >
                  <View
                    style={[
                      styles.poiMarker,
                      {
                        borderColor: poi.accent,
                        shadowColor: poi.accent,
                        backgroundColor: selectedPoiId === poi.id ? poi.accent + '24' : 'rgba(5, 10, 18, 0.96)',
                      },
                    ]}
                  >
                    <Text style={[styles.poiMarkerText, { color: selectedPoiId === poi.id ? '#f8fbff' : poi.accent }]}>{poi.iconLabel}</Text>
                  </View>
                </MapMarker>
              ))
            : null}

          {locationPermissionStatus === 'granted' ? (
            <MapMarker coordinate={currentMapCoordinate}>
              {passiveTracking.isMoving ? (
                <VehiclePuck
                  moving
                  accent="#60a5fa"
                  style={{
                    transform: [
                      {
                        rotate: markerHeadingRotation.interpolate({
                          inputRange: [-360, 0, 360, 720],
                          outputRange: ['-360deg', '0deg', '360deg', '720deg'],
                        }),
                      },
                    ],
                  }}
                />
              ) : (
                <VehiclePuck accent="#38bdf8" />
              )}
            </MapMarker>
          ) : null}
        </Mapbox.MapView>

      <View style={styles.realMapTopFade} pointerEvents="none" />
      <View style={styles.realMapBottomFade} pointerEvents="none" />

      <View style={styles.realMapOverlay} pointerEvents="box-none">
        <View style={styles.realMapHeaderShell}>
          <View style={styles.realMapHeaderRow}>
            <View style={styles.realMapTitleWrap}>
              <Text style={styles.realMapEyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
              <Text style={styles.realMapTitle}>Explore</Text>
              {!isMinimalMode && exploreHeaderMeta ? <Text style={styles.realMapSubtitle} numberOfLines={1}>{exploreHeaderMeta}</Text> : null}
            </View>
            <ProfileBadge
              onPress={() => setShowProfile(true)}
              initials={profileBadgeLabel}
              imageUri={profileImageUri}
              showInitials={settings.showDisplayInitials}
            />
          </View>

          <View style={styles.realMapLiveRow}>
            <View style={[styles.realMapStatusPill, passiveTracking.isMoving && styles.realMapStatusPillActive]}>
              <Animated.View style={[styles.realMapStatusDot, livePulseStyle]} />
              <Text style={styles.realMapStatusText}>{passiveStatusLabel}</Text>
            </View>

            <View style={styles.realMapLiveActionRow}>
              <View style={[styles.realMapStatePill, exploreMapIsManual && styles.realMapStatePillManual]}>
                <Text style={[styles.realMapStatePillText, exploreMapIsManual && styles.realMapStatePillTextManual]}>
                  {exploreFollowStatusLabel}
                </Text>
              </View>
              <MapCenterButton
                onPress={recenterExploreMap}
                active={exploreMapIsManual || isPlannerMode}
                accent={isPlannerMode ? '#7dd3fc' : '#60a5fa'}
              />
            </View>
          </View>

          <ExploreModeSwitcher mode={exploreMode} onChange={setExploreMode} />

          <View style={styles.exploreSearchShell}>
            <TextInput
              ref={exploreSearchInputRef}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search places, routes, or saved destinations"
              placeholderTextColor="#7f8fad"
              style={styles.exploreSearchInput}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
          </View>

          {searchQuery.trim().length > 0 ? (
            <GlideInView
              style={styles.exploreSearchResultsCard}
              motionKey={`explore-search-${searchResults.length}-${searchQuery.trim()}`}
              translateFrom={10}
            >
              <SearchResultsPanel
                results={searchResults}
                onPress={handleSearchResultSelect}
                emptyMessage="No matches yet. Try an address, business, nearby stop, or scenic route."
                limit={6}
              />
            </GlideInView>
          ) : null}

          {isPlannerMode ? (
            <>
              <View style={styles.realMapControlRow}>
                <PremiumTouchable
                  style={[styles.realMapPrimaryControl, allRoutesEnabled && styles.realMapPrimaryControlActive]}
                  onPress={toggleAllRoutes}
                >
                  <Text style={[styles.realMapPrimaryControlText, allRoutesEnabled && styles.realMapPrimaryControlTextActive]}>
                    All Routes
                  </Text>
                </PremiumTouchable>
                <PremiumTouchable
                  style={[styles.realMapFilterControl, showMapFilters && styles.realMapFilterControlActive]}
                  onPress={() => updatePlannerPreview((prev) => ({ ...prev, showFilters: !prev.showFilters }))}
                >
                  <Text style={[styles.realMapFilterControlText, showMapFilters && styles.realMapFilterControlTextActive]}>Filters</Text>
                </PremiumTouchable>
              </View>

              {showMapFilters ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.realMapFilterRow}>
                  {ROUTE_TYPE_FILTER_CHIPS.map((chip) => (
                    <PremiumTouchable
                      key={chip.id}
                      style={[
                        styles.realMapFilterChip,
                        mapVisibleFilters.includes(chip.id) && styles.realMapFilterChipActive,
                      ]}
                      onPress={() => toggleMapFilter(chip.id)}
                    >
                      <Text
                        style={[
                          styles.realMapFilterChipText,
                          mapVisibleFilters.includes(chip.id) && styles.realMapFilterChipTextActive,
                        ]}
                      >
                        {chip.label}
                      </Text>
                    </PremiumTouchable>
                  ))}
                </ScrollView>
              ) : null}
            </>
          ) : null}
        </View>

        {!isPlannerMode ? (
          <View style={[styles.realMapMiddleStack, mapSpeedHudPlacementStyle]}>
            <GlideInView
              style={[styles.realMapSpeedMiniCard, exploreHudGlassStyle, speedHudSurfaceStyle]}
              motionKey={`map-speed-${liveSpeedDisplay}-${settings.speedometerStyle}`}
              pulseToken={liveSpeedDisplay}
              translateFrom={8}
            >
              <Text style={[styles.realMapSpeedMiniLabel, { color: speedometerAccent }]}>Live speed</Text>
              <View style={styles.realMapSpeedMiniRow}>
                <AnimatedCountText
                  value={liveSpeedDisplay}
                  style={[styles.realMapSpeedMiniValue, { color: liveSpeedTone }]}
                />
                <Text style={[styles.realMapSpeedMiniUnit, { color: speedometerAccent }]}>{speedometerUnitLabel}</Text>
              </View>
              <AnimatedSwapText value={liveHeadingLabel} style={styles.realMapSpeedMiniMeta} />
            </GlideInView>
          </View>
        ) : null}

        {!isPlannerMode ? (
          <Animated.View
            style={[
              styles.mapTelemetrySheetShell,
              {
                transform: [{ translateY: telemetrySheetTranslateY }],
              },
            ]}
            {...telemetrySheetPanResponder.panHandlers}
          >
            <View style={styles.mapTelemetrySheetHandle}>
              <PremiumTouchable
                style={styles.mapTelemetrySheetTapZone}
                onPress={() => {
                  if (Date.now() < telemetrySheetTapLockUntilRef.current) return;
                  animateMapTelemetrySheet(getNextSheetSnapPoint(telemetrySheetProgressRef.current, MAP_TELEMETRY_SHEET_SNAP_POINTS));
                }}
              >
                <View style={styles.mapTelemetrySheetGrabber} />
                <View style={styles.mapTelemetrySheetHeaderRow}>
                  <Text style={styles.cardLabel}>{hasActiveRouteSession ? 'Route session live' : 'Telemetry'}</Text>
                  <Text style={styles.realMapBottomSheetMeta}>
                    {settings.telemetryDensity === 'advanced' ? 'advanced' : settings.telemetryDensity}
                  </Text>
                </View>
                <Animated.Text style={[styles.mapTelemetrySheetSummary, { opacity: telemetrySheetCollapsedOpacity }]} numberOfLines={1}>
                  {telemetrySummaryLine}
                </Animated.Text>
              </PremiumTouchable>
            </View>

            <Animated.ScrollView
              style={[styles.mapTelemetrySheetExpandedScroll, { opacity: telemetrySheetExpandedOpacity }]}
              contentContainerStyle={styles.mapTelemetrySheetExpandedContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              nestedScrollEnabled
              scrollEnabled={!telemetrySheetGestureActive}
              scrollEventThrottle={16}
              onScroll={(event) => {
                telemetrySheetScrollOffsetRef.current = event.nativeEvent.contentOffset?.y || 0;
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            >
              {selectedDestination ? (
                <GlideInView
                  style={styles.sheetSelectionCard}
                  motionKey={`selected-destination-${selectedDestination.id}`}
                  translateFrom={12}
                >
                  <View style={styles.glidingCardContent}>
                    <Text style={[styles.realMapRouteCardTag, { color: selectedDestination.accent || '#60a5fa' }]}>
                      {selectedDestination.category || 'Destination'}
                    </Text>
                    <Text style={styles.liveMapPromptTitle} numberOfLines={1}>{selectedDestination.name}</Text>
                    <Text style={styles.liveMapPromptMeta} numberOfLines={2}>
                      {selectedDestination.subtitle || selectedDestination.address || 'Selected destination ready for navigation.'}
                    </Text>
                    <View style={styles.exploreFloatingActionRow}>
                      <PremiumTouchable
                        style={styles.realMapSecondaryAction}
                        onPress={destinationSuggestedRoute ? () => previewRoute(destinationSuggestedRoute) : () => openDestinationInExplore(selectedDestination, 'planner')}
                      >
                        <Text style={styles.realMapSecondaryActionText}>
                          {destinationSuggestedRoute ? 'Preview Scenic' : 'Planner'}
                        </Text>
                      </PremiumTouchable>
                      <PremiumTouchable
                        style={[
                          styles.realMapPrimaryAction,
                          { borderColor: (selectedDestination.accent || '#60a5fa') + '55' },
                        ]}
                        onPress={startDestinationNavigation}
                      >
                        <Text style={[styles.realMapPrimaryActionText, { color: selectedDestination.accent || '#60a5fa' }]}>
                          Navigate Here
                        </Text>
                      </PremiumTouchable>
                    </View>
                  </View>
                </GlideInView>
              ) : selectedMapPoi ? (
                <GlideInView
                  style={styles.sheetSelectionCard}
                  motionKey={`selected-poi-${selectedMapPoi.id}`}
                  translateFrom={12}
                >
                  <View style={styles.glidingCardContent}>
                    <Text style={[styles.realMapRouteCardTag, { color: selectedMapPoi.accent || '#60a5fa' }]}>
                      {selectedMapPoi.category}
                    </Text>
                    <Text style={styles.liveMapPromptTitle} numberOfLines={1}>{selectedMapPoi.name}</Text>
                    <Text style={styles.liveMapPromptMeta} numberOfLines={2}>
                      {selectedMapPoi.shortDescription || selectedMapPoi.address || 'Nearby place ready to pin as a destination.'}
                    </Text>
                    <View style={styles.exploreFloatingActionRow}>
                      <PremiumTouchable style={styles.realMapSecondaryAction} onPress={() => openDestinationInExplore(selectedMapPoi, 'planner')}>
                        <Text style={styles.realMapSecondaryActionText}>Preview</Text>
                      </PremiumTouchable>
                      <PremiumTouchable
                        style={[
                          styles.realMapPrimaryAction,
                          { borderColor: (selectedMapPoi.accent || '#60a5fa') + '55' },
                        ]}
                        onPress={() => openDestinationInExplore({ ...selectedMapPoi, source: selectedMapPoi.source || 'poi' }, 'map')}
                      >
                        <Text style={[styles.realMapPrimaryActionText, { color: selectedMapPoi.accent || '#60a5fa' }]}>
                          Set Destination
                        </Text>
                      </PremiumTouchable>
                    </View>
                  </View>
                </GlideInView>
              ) : null}

              <View style={styles.liveMapTelemetryRow}>
                {liveMapTelemetryItems.map((item) => (
                  <View key={item.label} style={styles.liveMapTelemetryPill}>
                    <Text style={styles.statPillLabel}>{item.label}</Text>
                    <Text style={styles.liveMapTelemetryValue}>{item.value}</Text>
                  </View>
                ))}
              </View>

              {settings.showPois ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.poiSheetControlRow}>
                  <PremiumTouchable
                    style={styles.poiSheetControlChip}
                    onPress={() => cyclePreference('poiCategoryMode', POI_CATEGORY_MODES.map((mode) => mode.id))}
                  >
                    <Text style={styles.poiSheetControlText}>
                      {POI_CATEGORY_MODES.find((mode) => mode.id === settings.poiCategoryMode)?.label || 'Categories'}
                    </Text>
                  </PremiumTouchable>
                  <PremiumTouchable
                    style={[styles.poiSheetControlChip, poiStore.selectedCategoryId === 'all' && styles.poiSheetControlChipActive]}
                    onPress={() =>
                      updatePoiStore((prev) => ({
                        ...prev,
                        selectedCategoryId: 'all',
                        nearbyResults: [],
                        routeResults: [],
                      }))
                    }
                  >
                    <Text style={[styles.poiSheetControlText, poiStore.selectedCategoryId === 'all' && styles.poiSheetControlTextActive]}>All</Text>
                  </PremiumTouchable>
                  {POPULAR_PLACE_CATEGORIES.map((category) => (
                    <PremiumTouchable
                      key={category.id}
                      style={[
                        styles.poiSheetControlChip,
                        poiStore.selectedCategoryId === category.id && styles.poiSheetControlChipActive,
                      ]}
                      onPress={() => searchNearbyCategory(category)}
                    >
                      <Text
                        style={[
                          styles.poiSheetControlText,
                          poiStore.selectedCategoryId === category.id && styles.poiSheetControlTextActive,
                        ]}
                      >
                        {category.label}
                      </Text>
                    </PremiumTouchable>
                  ))}
                </ScrollView>
              ) : null}

              {hasActiveRouteSession ? (
                <GlideInView
                  style={styles.liveMapPromptCard}
                  motionKey={`active-route-prompt-${activeRouteSnapshot?.id}-${routeProgressPct}`}
                  pulseToken={`${routeProgressPct}-${routeRemainingMiles}`}
                  translateFrom={10}
                >
                  <PremiumTouchable style={styles.glidePressTarget} onPress={() => navigateTo('driveMode')}>
                    <Text style={styles.cardLabel}>{driveStatusLabel}</Text>
                    <Text style={styles.liveMapPromptTitle} numberOfLines={1}>{activeRouteSnapshot?.name || 'Active route'}</Text>
                    <Text style={styles.liveMapPromptMeta} numberOfLines={1}>
                      {nextTurnLabel
                        ? `${nextTurnLabel} • ${nextTurnDistanceLabel || formatDistance(routeRemainingMiles, settings.units)}`
                        : `${routeProgressPct}% complete • ${formatDistance(routeRemainingMiles, settings.units)} remaining`}
                    </Text>
                  </PremiumTouchable>
                </GlideInView>
              ) : settings.showNearbyRouteHints && nearbyRoutes[0] ? (
                <GlideInView style={styles.liveMapPromptCard} motionKey={`nearby-hint-${nearbyRoutes[0].id}`} translateFrom={10}>
                  <PremiumTouchable style={styles.glidePressTarget} onPress={() => previewRoute(nearbyRoutes[0])}>
                    <Text style={styles.cardLabel}>Nearby route hint</Text>
                    <Text style={styles.liveMapPromptTitle} numberOfLines={1}>{nearbyRoutes[0].name}</Text>
                    <Text style={styles.liveMapPromptMeta} numberOfLines={1}>
                      {nearbyRoutes[0].region} • {formatDistance(getRouteDistanceMiles(nearbyRoutes[0]), settings.units)} • open in Planner mode
                    </Text>
                  </PremiumTouchable>
                </GlideInView>
              ) : null}

              {activeCustomRecording ? (
                <GlideInView
                  style={styles.mapRecordingSheetPillActive}
                  motionKey={`recording-active-${activeCustomRecording.id}-${activeCustomRouteDistance}`}
                  pulseToken={activeCustomRouteDistance}
                  translateFrom={8}
                >
                  <PremiumTouchable style={styles.glidePressTarget} onPress={stopCustomRouteRecording}>
                    <Text style={styles.mapRecordingPillText}>
                      Stop recording • {formatDistance(activeCustomRouteDistance, settings.units)}
                    </Text>
                  </PremiumTouchable>
                </GlideInView>
              ) : (
                <GlideInView style={styles.mapRecordingSheetPill} motionKey="recording-idle" translateFrom={8}>
                  <PremiumTouchable style={styles.glidePressTarget} onPress={startCustomRouteRecording}>
                    <Text style={styles.mapRecordingPillText}>Start route recording</Text>
                  </PremiumTouchable>
                </GlideInView>
              )}
            </Animated.ScrollView>
          </Animated.View>
        ) : (
          <Animated.View
            style={[
              styles.plannerRouteSheetShell,
              exploreSheetGlassStyle,
              {
                transform: [{ translateY: plannerSheetTranslateY }],
              },
            ]}
            {...plannerSheetPanResponder.panHandlers}
          >
            <View style={styles.mapTelemetrySheetHandle}>
              <PremiumTouchable
                style={styles.mapTelemetrySheetTapZone}
                onPress={() => {
                  if (Date.now() < plannerSheetTapLockUntilRef.current) return;
                  const nextSnapPoint = getNextSheetSnapPoint(plannerSheetProgressRef.current, PLANNER_SHEET_SNAP_POINTS);
                  if (selectedRoute && nextSnapPoint <= (PLANNER_SHEET_SNAP_POINTS[0] ?? 0)) {
                    clearPlannerRouteFocus();
                  }
                  animatePlannerSheet(nextSnapPoint);
                }}
              >
                <View style={styles.mapTelemetrySheetGrabber} />
                <View style={styles.mapTelemetrySheetHeaderRow}>
                  <Text style={styles.cardLabel}>{selectedRoute ? 'Route plan' : selectedDestination ? 'Destination' : 'Planner'}</Text>
                  <Text style={styles.realMapBottomSheetMeta}>
                    {selectedRoute ? selectedRoute.tag : selectedDestination ? selectedDestination.category : 'discovery'}
                  </Text>
                </View>
                <Animated.Text style={[styles.mapTelemetrySheetSummary, { opacity: plannerSheetCollapsedOpacity }]} numberOfLines={1}>
                  {plannerSheetSummaryLine}
                </Animated.Text>
              </PremiumTouchable>
            </View>

            <Animated.ScrollView
              style={[styles.plannerSheetExpandedScroll, { opacity: plannerSheetExpandedOpacity }]}
              contentContainerStyle={styles.mapTelemetrySheetExpandedContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              nestedScrollEnabled
              scrollEnabled={!plannerSheetGestureActive}
              scrollEventThrottle={16}
              onScroll={(event) => {
                plannerSheetScrollOffsetRef.current = event.nativeEvent.contentOffset?.y || 0;
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            >
              {selectedPlannerPoi && !highlightedMapRoute ? (
                <GlideInView
                  style={styles.sheetSelectionCard}
                  motionKey={`planner-poi-${selectedPlannerPoi.id}`}
                  translateFrom={12}
                >
                  <View style={styles.glidingCardContent}>
                    <Text style={[styles.realMapRouteCardTag, { color: selectedPlannerPoi.accent }]}>{selectedPlannerPoi.category}</Text>
                    <Text style={styles.liveMapPromptTitle} numberOfLines={1}>{selectedPlannerPoi.name}</Text>
                    <Text style={styles.liveMapPromptMeta} numberOfLines={2}>{selectedPlannerPoi.shortDescription}</Text>
                    <View style={styles.exploreFloatingActionRow}>
                      {selectedPlannerPoi.routeId && selectedPlannerPoi.route ? (
                        <PremiumTouchable style={styles.realMapSecondaryAction} onPress={() => previewRoute(selectedPlannerPoi.route)}>
                          <Text style={styles.realMapSecondaryActionText}>Preview Route</Text>
                        </PremiumTouchable>
                      ) : (
                        <PremiumTouchable style={styles.realMapSecondaryAction} onPress={() => openDestinationInExplore(selectedPlannerPoi, 'map')}>
                          <Text style={styles.realMapSecondaryActionText}>Open on Map</Text>
                        </PremiumTouchable>
                      )}
                      <PremiumTouchable
                        style={[
                          styles.realMapPrimaryAction,
                          { borderColor: (selectedPlannerPoi.accent || '#60a5fa') + '55' },
                        ]}
                        onPress={() => openDestinationInExplore({ ...selectedPlannerPoi, source: selectedPlannerPoi.source || 'poi' }, 'map')}
                      >
                        <Text style={[styles.realMapPrimaryActionText, { color: selectedPlannerPoi.accent || '#60a5fa' }]}>
                          Set Destination
                        </Text>
                      </PremiumTouchable>
                    </View>
                  </View>
                </GlideInView>
              ) : null}

              {highlightedMapRoute ? (
                <GlideInView
                  style={[
                    styles.realMapSelectedRouteCard,
                    {
                      borderColor: highlightedMapRoute.color + '66',
                      shadowColor: highlightedMapRoute.color,
                    },
                  ]}
                  motionKey={`planner-route-${highlightedMapRoute.id}`}
                  pulseToken={`${highlightedMapRoute.id}-${selectedPoiId || 'none'}`}
                  translateFrom={12}
                >
                  <Animated.View style={mapRoutePulseStyle}>
                    <RouteScenicArtwork
                      route={highlightedMapRoute}
                      style={styles.realMapRouteMedia}
                      contentContainerStyle={styles.realMapRouteMediaContent}
                    >
                      <Text style={styles.realMapRouteMediaCaption}>{highlightedMapRoute.atmosphereLabel || highlightedMapRoute.highlights[0]}</Text>
                    </RouteScenicArtwork>
                    <View style={[styles.realMapRouteCardAccent, { backgroundColor: highlightedMapRoute.color }]} />
                    <View style={styles.realMapSelectedRouteTopRow}>
                      <Text style={[styles.realMapRouteCardTag, { color: highlightedMapRoute.color }]}>{highlightedMapRoute.tag}</Text>
                      <PremiumTouchable style={styles.realMapSelectedRouteDismissButton} onPress={toggleAllRoutes}>
                        <Text style={styles.realMapSelectedRouteDismissText}>Show All</Text>
                      </PremiumTouchable>
                    </View>
                    <Text style={styles.realMapSelectedRouteTitle} numberOfLines={1}>{highlightedMapRoute.name}</Text>
                    <Text style={styles.realMapSelectedRouteMeta} numberOfLines={1}>
                      {highlightedMapRoute.region} • {formatDistance(getRouteDistanceMiles(highlightedMapRoute), settings.units)} • ETA {formatMinutes(getRouteEstimatedMinutes(highlightedMapRoute))}
                    </Text>
                    <Text style={styles.realMapSelectedRouteMeta} numberOfLines={1}>
                      {highlightedMapRoute.type} • {highlightedMapRoute.roadType} • {passiveTracking.hasFix ? `${formatDistance(selectedRouteDistanceFromUser, settings.units)} away` : 'preview ready'}
                    </Text>
                    <Text style={styles.plannerSelectedRouteDescription} numberOfLines={2}>
                      {highlightedMapRoute.recommendation || highlightedMapRoute.highlights.join(' • ')}
                    </Text>

                    <View style={styles.routeCommunityHeaderRow}>
                      <Text style={styles.routeCommunitySummaryText}>
                        {highlightedMapRoute.communityPhotoCount > 0
                          ? `${highlightedMapRoute.communityPhotoCount} shared photo${highlightedMapRoute.communityPhotoCount === 1 ? '' : 's'}`
                          : 'No shared route photos yet'}
                      </Text>
                      <PremiumTouchable
                        style={[
                          styles.routeCommunityAddButton,
                          !highlightedRoutePhotoEligibility?.hasQualified && styles.routeCommunityAddButtonDisabled,
                          { borderColor: highlightedMapRoute.color + '44' },
                        ]}
                        onPress={() => addRouteCommunityPhoto(highlightedMapRoute)}
                        disabled={uploadingRoutePhotoId === highlightedMapRoute.id || !highlightedRoutePhotoEligibility?.hasQualified}
                      >
                        <Text style={[styles.routeCommunityAddButtonText, { color: highlightedMapRoute.color }]}>
                          {uploadingRoutePhotoId === highlightedMapRoute.id
                            ? 'Uploading...'
                            : highlightedRoutePhotoEligibility?.hasQualified
                              ? 'Add Photo'
                              : 'Drive to Unlock'}
                        </Text>
                      </PremiumTouchable>
                    </View>
                    <Text style={styles.routeCommunityRequirementText}>
                      {highlightedRoutePhotoEligibility?.hasQualified
                        ? `Unlocked after ${highlightedRoutePhotoEligibility.progressPctValue}% route progress.`
                        : highlightedRoutePhotoEligibility?.helper}
                    </Text>

                    {highlightedMapRoute.communityPhotos.length > 0 ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routeCommunityThumbRow}>
                        {highlightedMapRoute.communityPhotos.slice(0, 4).map((photo) => (
                          <ImageBackground
                            key={photo.id}
                            source={{ uri: photo.photoUrl }}
                            style={styles.routeCommunityThumb}
                            imageStyle={styles.routeCommunityThumbImage}
                          >
                            <View style={styles.routeCommunityThumbOverlay} />
                          </ImageBackground>
                        ))}
                      </ScrollView>
                    ) : null}

                    {plannerVisiblePois.length > 0 ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plannerPoiPillRow}>
                        {plannerVisiblePois.map((poi) => (
                          <PremiumTouchable
                            key={`planner-poi-pill-${poi.id}`}
                            style={[
                              styles.plannerPoiPill,
                              {
                                borderColor: poi.accent + '55',
                                backgroundColor: selectedPoiId === poi.id ? poi.accent + '20' : '#091019',
                              },
                            ]}
                            onPress={() => selectExplorePoi(poi.id)}
                          >
                            <Text style={[styles.plannerPoiPillText, { color: poi.accent }]} numberOfLines={1}>
                              {poi.iconLabel} {poi.name}
                            </Text>
                          </PremiumTouchable>
                        ))}
                      </ScrollView>
                    ) : null}

                    <View style={styles.realMapSelectedRouteActions}>
                      <PremiumTouchable style={styles.realMapSecondaryAction} onPress={() => openRoute(highlightedMapRoute, 'explore')}>
                        <Text style={styles.realMapSecondaryActionText}>Details</Text>
                      </PremiumTouchable>
                      <PremiumTouchable
                        style={[
                          styles.realMapPrimaryAction,
                          { borderColor: highlightedMapRoute.color + '66', shadowColor: highlightedMapRoute.color },
                        ]}
                        onPress={isSelectedRouteActive ? () => navigateTo('driveMode') : startRoute}
                      >
                        <Text style={[styles.realMapPrimaryActionText, { color: highlightedMapRoute.color }]}>
                          {isSelectedRouteActive ? 'Resume Drive' : 'Start Route'}
                        </Text>
                      </PremiumTouchable>
                    </View>
                  </Animated.View>
                </GlideInView>
              ) : selectedDestination ? (
                <GlideInView
                  style={styles.exploreDestinationSheetCard}
                  motionKey={`planner-destination-${selectedDestination.id}`}
                  translateFrom={12}
                >
                  <Text style={[styles.realMapRouteCardTag, { color: selectedDestination.accent || '#60a5fa' }]}>
                    {selectedDestination.category}
                  </Text>
                  <Text style={styles.realMapSelectedRouteTitle} numberOfLines={1}>{selectedDestination.name}</Text>
                  <Text style={styles.realMapSelectedRouteMeta} numberOfLines={2}>
                    {selectedDestination.subtitle || 'Selected destination ready for map context.'}
                  </Text>
                  <Text style={styles.plannerSelectedRouteDescription} numberOfLines={2}>
                    Start navigation to this destination, or open an optional scenic preview when you want to compare nearby drives.
                  </Text>
                  <View style={styles.realMapSelectedRouteActions}>
                    <PremiumTouchable
                      style={styles.realMapSecondaryAction}
                      onPress={destinationSuggestedRoute ? () => previewRoute(destinationSuggestedRoute) : () => openDestinationInExplore(selectedDestination, 'map')}
                    >
                      <Text style={styles.realMapSecondaryActionText}>
                        {destinationSuggestedRoute ? 'Preview Scenic' : 'Map View'}
                      </Text>
                    </PremiumTouchable>
                    <PremiumTouchable
                      style={[
                        styles.realMapPrimaryAction,
                        { borderColor: (selectedDestination.accent || '#60a5fa') + '55' },
                      ]}
                      onPress={startDestinationNavigation}
                    >
                      <Text style={[styles.realMapPrimaryActionText, { color: selectedDestination.accent || '#60a5fa' }]}>
                        Navigate Here
                      </Text>
                    </PremiumTouchable>
                  </View>
                  {destinationSuggestedRoutes.length > 0 ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.plannerPoiPillRow}>
                      {destinationSuggestedRoutes.slice(0, 3).map((route) => (
                        <PremiumTouchable
                          key={`destination-suggestion-${route.id}`}
                          style={[
                            styles.plannerPoiPill,
                            {
                              borderColor: route.color + '44',
                              backgroundColor: 'rgba(8, 12, 18, 0.88)',
                            },
                          ]}
                          onPress={() => previewRoute(route)}
                        >
                          <Text style={[styles.plannerPoiPillText, { color: route.color }]} numberOfLines={1}>
                            {route.name}
                          </Text>
                        </PremiumTouchable>
                      ))}
                    </ScrollView>
                  ) : null}
                  <View style={styles.homePresetUtilityRow}>
                    {matchingSavedDestination ? (
                      <>
                        <PremiumTouchable style={styles.homePresetUtilityPill} onPress={() => toggleSavedDestinationFavorite(matchingSavedDestination.id)}>
                          <Text style={styles.homePresetUtilityText}>{matchingSavedDestination.isFavorite ? 'Unpin' : 'Pin Favorite'}</Text>
                        </PremiumTouchable>
                        <PremiumTouchable style={styles.homePresetUtilityPill} onPress={() => cycleSavedDestinationLabel(matchingSavedDestination.id)}>
                          <Text style={styles.homePresetUtilityText}>Edit Label</Text>
                        </PremiumTouchable>
                      </>
                    ) : (
                      <PremiumTouchable style={styles.homePresetUtilityPill} onPress={() => saveSelectedDestinationAsPreset()}>
                        <Text style={styles.homePresetUtilityText}>Save as Preset</Text>
                      </PremiumTouchable>
                    )}
                  </View>
                </GlideInView>
              ) : (
                <>
                  {settings.showPois ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.poiSheetControlRow}>
                      <PremiumTouchable
                        style={styles.poiSheetControlChip}
                        onPress={() => cyclePreference('poiCategoryMode', POI_CATEGORY_MODES.map((mode) => mode.id))}
                      >
                        <Text style={styles.poiSheetControlText}>
                          {POI_CATEGORY_MODES.find((mode) => mode.id === settings.poiCategoryMode)?.label || 'Categories'}
                        </Text>
                      </PremiumTouchable>
                      <PremiumTouchable
                        style={[styles.poiSheetControlChip, poiStore.selectedCategoryId === 'all' && styles.poiSheetControlChipActive]}
                        onPress={() =>
                          updatePoiStore((prev) => ({
                            ...prev,
                            selectedCategoryId: 'all',
                            nearbyResults: [],
                            routeResults: [],
                          }))
                        }
                      >
                        <Text style={[styles.poiSheetControlText, poiStore.selectedCategoryId === 'all' && styles.poiSheetControlTextActive]}>All</Text>
                      </PremiumTouchable>
                      {POPULAR_PLACE_CATEGORIES.map((category) => (
                        <PremiumTouchable
                          key={category.id}
                          style={[
                            styles.poiSheetControlChip,
                            poiStore.selectedCategoryId === category.id && styles.poiSheetControlChipActive,
                          ]}
                          onPress={() => searchNearbyCategory(category)}
                        >
                          <Text
                            style={[
                              styles.poiSheetControlText,
                              poiStore.selectedCategoryId === category.id && styles.poiSheetControlTextActive,
                            ]}
                          >
                            {category.label}
                          </Text>
                        </PremiumTouchable>
                      ))}
                    </ScrollView>
                  ) : null}

                  <GlideInView style={styles.plannerDiscoveryCard} motionKey={`planner-discovery-${plannerDiscoveryRoutes.length}`} translateFrom={10}>
                    <Text style={styles.cardLabel}>{isZeroState ? 'First launch' : 'Planner'}</Text>
                    <Text style={styles.plannerDiscoveryTitle}>
                      {isZeroState ? 'Search a destination or preview a first scenic route' : 'Select a scenic route to compare on the map'}
                    </Text>
                    <Text style={styles.plannerDiscoveryMeta}>
                      {isZeroState
                        ? 'Search for a destination, explore scenic drives, or open the library to build your first collection.'
                        : 'Preview routes on real road geometry, compare regions, then launch Drive Mode once you find the right fit.'}
                    </Text>
                    <View style={styles.plannerDiscoveryActionRow}>
                      <PremiumTouchable style={styles.realMapSecondaryAction} onPress={() => navigateTo('routes')}>
                        <Text style={styles.realMapSecondaryActionText}>Open Library</Text>
                      </PremiumTouchable>
                      {plannerDiscoveryRoutes[0] ? (
                        <PremiumTouchable
                          style={[
                            styles.realMapPrimaryAction,
                            {
                              borderColor: plannerDiscoveryRoutes[0].color + '66',
                              shadowColor: plannerDiscoveryRoutes[0].color,
                            },
                          ]}
                          onPress={() => previewRoute(plannerDiscoveryRoutes[0])}
                        >
                          <Text style={[styles.realMapPrimaryActionText, { color: plannerDiscoveryRoutes[0].color }]}>Preview Route</Text>
                        </PremiumTouchable>
                      ) : null}
                    </View>
                  </GlideInView>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.realMapCardRow}>
                    {plannerDiscoveryRoutes.map((route, index) => (
                      <GlideInView
                        key={`explore-card-${route.id}`}
                        delay={90 + index * 46}
                        motionKey={`planner-discovery-card-${route.id}`}
                        style={[
                          styles.realMapRouteCard,
                          selectedRoute?.id === route.id && styles.realMapRouteCardSelected,
                          { borderColor: route.color + '66', shadowColor: route.color },
                        ]}
                      >
                        <PremiumTouchable style={styles.glidePressTarget} onPress={() => previewRoute(route)}>
                          <RouteScenicArtwork route={route} style={styles.realMapRouteMedia} contentContainerStyle={styles.realMapRouteMediaContent}>
                            <Text style={styles.realMapRouteMediaCaption}>{route.atmosphereLabel || route.highlights?.[0]}</Text>
                          </RouteScenicArtwork>
                          <View style={[styles.realMapRouteCardAccent, { backgroundColor: route.color }]} />
                          <Text style={[styles.realMapRouteCardTag, { color: route.color }]}>{route.tag}</Text>
                          <Text style={styles.realMapRouteCardTitle} numberOfLines={1}>{route.name}</Text>
                          <Text style={styles.realMapRouteCardMeta} numberOfLines={1}>
                            {passiveTracking.hasFix
                              ? `${formatDistance(getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route)), settings.units)} away • ${formatDistance(getRouteDistanceMiles(route), settings.units)}`
                              : `${route.region} • ${formatDistance(getRouteDistanceMiles(route), settings.units)}`}
                          </Text>
                        </PremiumTouchable>
                      </GlideInView>
                    ))}
                  </ScrollView>
                </>
              )}
            </Animated.ScrollView>
          </Animated.View>
        )}
      </View>
    </View>
  );

  const routesScreen = (
    <ScrollView contentContainerStyle={[styles.scrollContent, densityContentStyle]}>
      <AppHeader
        title="Route Library"
        onProfile={() => setShowProfile(true)}
        profileInitials={profileBadgeLabel}
        profileImageUri={profileImageUri}
        showProfileInitials={settings.showDisplayInitials}
      />

      <View style={styles.routesLibraryHero}>
        <Text style={styles.cardLabel}>Routes V2</Text>
        <Text style={styles.routesLibraryHeroTitle}>Featured, nearby, and map-ready drives</Text>
        <Text style={styles.routesLibraryHeroHelper}>
          {routeLibraryState.scope === 'all'
            ? `Browse the full ${ROUTES.length}-route catalog when you want statewide range, or switch back to regional mode to keep discovery grounded nearby.`
            : `${regionalAnchorRoute?.regionCollection || regionalAnchorRoute?.region || 'Your current region'} is now the default shelf so the route feed stays local, faster, and easier to trust.`}
        </Text>
        <View style={styles.routesLibraryStatsRow}>
          <View style={styles.routesLibraryStatPill}>
            <Text style={styles.routesLibraryStatLabel}>Featured</Text>
            <Text style={styles.routesLibraryStatValue}>{routeLibraryFeaturedSwipeRoutes.length}</Text>
          </View>
          <View style={styles.routesLibraryStatPill}>
            <Text style={styles.routesLibraryStatLabel}>{routeLibraryState.scope === 'all' ? 'Statewide' : 'Nearby'}</Text>
            <Text style={styles.routesLibraryStatValue}>{routeLibrarySecondaryBrowseRoutes.length}</Text>
          </View>
          <View style={styles.routesLibraryStatPill}>
            <Text style={styles.routesLibraryStatLabel}>Saved</Text>
            <Text style={styles.routesLibraryStatValue}>{routeLibraryScopedSavedRoutes.length}</Text>
          </View>
          <View style={styles.routesLibraryStatPill}>
            <Text style={styles.routesLibraryStatLabel}>Completed</Text>
            <Text style={styles.routesLibraryStatValue}>{routeLibraryScopedCompletedRoutes.length}</Text>
          </View>
          <View style={styles.routesLibraryStatPill}>
            <Text style={styles.routesLibraryStatLabel}>Scope</Text>
            <Text style={styles.routesLibraryStatValue}>{routeLibraryState.scope === 'all' ? 'All' : 'Local'}</Text>
          </View>
        </View>
        <View style={styles.routesV2ActionRow}>
          <PremiumTouchable style={styles.routeLibraryZeroPrimary} onPress={() => previewRoute(routeLibraryFeaturedSpotlight)}>
            <Text style={styles.routeLibraryZeroPrimaryText}>Preview Featured</Text>
          </PremiumTouchable>
          <PremiumTouchable style={styles.routeLibraryZeroSecondary} onPress={() => previewRoute(routeLibraryFeaturedSpotlight)}>
            <Text style={styles.routeLibraryZeroSecondaryText}>Browse on Map</Text>
          </PremiumTouchable>
        </View>
      </View>

      <View style={styles.routeLibraryControlRow}>
        {[
          { id: 'regional', label: 'Regional shelf' },
          { id: 'all', label: 'Statewide shelf' },
        ].map((option) => {
          const isActive = routeLibraryState.scope === option.id;
          return (
            <PremiumTouchable
              key={option.id}
              style={[styles.routeLibraryFilterChip, isActive && styles.routeLibraryFilterChipActive]}
              onPress={() => updateRouteLibraryState((prev) => ({ ...prev, scope: option.id }))}
            >
              <Text style={[styles.routeLibraryFilterChipText, isActive && styles.routeLibraryFilterChipTextActive]}>
                {option.label}
              </Text>
            </PremiumTouchable>
          );
        })}
      </View>

      <View style={styles.routeLibraryFilterGroup}>
        <Text style={styles.cardLabel}>Quick shelf</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routeLibraryFilterRow}>
          {[
            { id: 'all', label: 'All picks' },
            { id: 'nearby', label: 'Nearby' },
            { id: 'saved', label: 'Saved' },
            { id: 'favorites', label: 'Favorites' },
            { id: 'completed', label: 'Completed' },
            { id: 'custom', label: 'Custom' },
          ].map((option) => {
            const isActive = routeLibraryState.filter === option.id;
            return (
              <PremiumTouchable
                key={option.id}
                style={[styles.routeLibraryFilterChip, isActive && styles.routeLibraryFilterChipActive]}
                onPress={() => updateRouteLibraryState((prev) => ({ ...prev, filter: option.id }))}
              >
                <Text style={[styles.routeLibraryFilterChipText, isActive && styles.routeLibraryFilterChipTextActive]}>
                  {option.label}
                </Text>
              </PremiumTouchable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Featured</Text>
        <Text style={styles.sectionLink}>{routeLibraryFeaturedSwipeRoutes.length}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={SCREEN_WIDTH - 72}
        contentContainerStyle={styles.routePreviewRow}
      >
        {routeLibraryFeaturedSwipeRoutes.map((route) => (
          <RoutePreviewCard
            key={`featured-v2-${route.id}`}
            route={route}
            onPress={previewRoute}
            units={settings.units}
            wide
            footerLabel={`${formatDistance(route.miles, settings.units)} • ${formatMinutes(route.minutes)} • ${route.regionCollection || route.region}`}
          />
        ))}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{routeLibraryState.scope === 'all' ? 'Statewide Discoveries' : 'Nearby'}</Text>
        <Text style={styles.sectionLink}>{routeLibraryState.scope === 'all' ? routeLibraryScopedCatalog.length : getNumericSettingDisplayValue('routeDiscoveryRadiusMiles', settings)}</Text>
      </View>
      {routeLibrarySecondaryBrowseRoutes.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={SCREEN_WIDTH - 72}
          contentContainerStyle={styles.routePreviewRow}
        >
          {routeLibrarySecondaryBrowseRoutes.map((route) => (
            <RoutePreviewCard
              key={`nearby-v2-${route.id}`}
              route={route}
              onPress={previewRoute}
              units={settings.units}
              wide
              footerLabel={
                routeLibraryState.scope !== 'all' && passiveTracking.hasFix
                  ? `${formatDistance(getDistanceBetweenCoordinatesMiles(currentMapCoordinate, getRouteStartCoordinate(route)), settings.units)} away • ${formatDistance(route.miles, settings.units)}`
                  : `${route.regionCollection || route.region} • ${formatDistance(route.miles, settings.units)}`
              }
            />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.routeLibraryEmptyCard}>
          <Text style={styles.cardLabel}>{routeLibraryState.scope === 'all' ? 'Statewide discovery' : 'Nearby discovery'}</Text>
          <Text style={styles.routeLibraryEmptyTitle}>No routes in range right now</Text>
          <Text style={styles.routeLibraryEmptyHelper}>
            {routeLibraryState.scope === 'all'
              ? 'No statewide routes are available in the current filtered dataset yet.'
              : 'The nearby shelf now stays regional by default. Switch to statewide mode when you want to browse farther out.'}
          </Text>
        </View>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Unlocks</Text>
        <Text style={styles.sectionLink}>{routeUnlocks.length}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routeUnlockRow}>
        {routeUnlocks.map((item) => (
          <RouteUnlockCard
            key={item.id}
            item={item}
            onPress={() => {
              if (!item.action) return;
              previewRoute(item.action);
            }}
          />
        ))}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Map-linked Browse</Text>
        <PremiumTouchable style={styles.routeLibraryInlineAction} onPress={() => navigateTo('explore')}>
          <Text style={styles.routeLibraryInlineActionText}>Open Explore</Text>
        </PremiumTouchable>
      </View>
      <Text style={styles.routesLibraryHeroHelper}>
        Tap any card here to jump straight into the live map preview instead of opening a separate list first.
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={SCREEN_WIDTH - 72}
        contentContainerStyle={styles.routePreviewRow}
      >
        {routeLibraryMapLinkedBrowseRoutes.map((route) => (
          <RoutePreviewCard
            key={`map-linked-${route.id}`}
            route={route}
            onPress={previewRoute}
            units={settings.units}
            wide
            footerLabel={`${route.tag} • ${formatMinutes(route.minutes)} • preview on map`}
          />
        ))}
      </ScrollView>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{routeLibraryState.scope === 'all' ? 'Statewide Shelf' : 'Regional Shelf'}</Text>
        <Text style={styles.sectionLink}>{sortedLibraryRoutes.length}</Text>
      </View>
      <Text style={styles.routeLibraryHelperLine}>
        Showing the top {routesFeedPreview.length} matches to keep the shelf fast and focused.
      </Text>
      {!routesReady ? (
        <View style={{ gap: 12, paddingHorizontal: 16 }}>
          <View style={{ height: 140, backgroundColor: '#111723', borderRadius: 16 }} />
          <View style={{ height: 140, backgroundColor: '#111723', borderRadius: 16 }} />
          <View style={{ height: 140, backgroundColor: '#111723', borderRadius: 16 }} />
        </View>
      ) : routesFeedPreview.length > 0 ? (
        routesFeedPreview.map((route) => (
          <RouteLibraryCardMemoized
            key={`library-v2-${route.id}`}
            route={route}
            onPress={previewRoute}
            onToggleSaved={toggleSavedRoute}
            onToggleFavorite={toggleFavoriteRoute}
            units={settings.units}
          />
        ))
      ) : (
        <View style={styles.routeLibraryEmptyCard}>
          <Text style={styles.cardLabel}>Filtered shelf</Text>
          <Text style={styles.routeLibraryEmptyTitle}>No routes match this shelf yet</Text>
          <Text style={styles.routeLibraryEmptyHelper}>
            Try another quick shelf, or switch from regional to statewide to widen the route pool.
          </Text>
        </View>
      )}
    </ScrollView>
  );

  const routeDetailScreen = selectedRoute ? (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      <AppHeader
        title={selectedRoute.name}
        onProfile={() => setShowProfile(true)}
        profileInitials={profileBadgeLabel}
        profileImageUri={profileImageUri}
        showProfileInitials={settings.showDisplayInitials}
        showBack
        onBack={() => navigateTo(normalizeScreenKey(routeDetailOrigin))}
      />

      <Animated.View style={routeDetailEntranceStyle}>
      <View style={[styles.routeDetailHeroCard, { borderColor: selectedRoute.color + '66', shadowColor: selectedRoute.color }]}>
        <RouteScenicArtwork
          route={selectedRoute}
          style={styles.routeDetailHeroImage}
          contentContainerStyle={styles.routeDetailHeroContent}
        >
          <View style={styles.routeDetailTopRow}>
            <View style={[styles.routeDetailBadge, { borderColor: selectedRoute.color }]}>
              <View style={[styles.routeDetailBadgeInner, { backgroundColor: selectedRoute.color + '22' }]}>
                <Text style={styles.routeDetailBadgeText}>{selectedRoute.tag}</Text>
              </View>
            </View>
            <View style={styles.routeDetailTitleWrap}>
              <Text style={styles.routeDetailTitle}>{selectedRoute.name}</Text>
              <Text style={styles.routeDetailSubtitle}>
                {selectedRoute.region} • {selectedRoute.completionCount > 0 ? `${selectedRoute.completionCount} completed` : 'ready for first completion'}
              </Text>
            </View>
          </View>

          <View style={styles.detailStatRow}>
            <View style={styles.detailStatCard}>
              <Text style={styles.cardLabel}>Distance</Text>
              <Text style={styles.detailStatValue}>{formatDistance(routeDistanceMiles, settings.units)}</Text>
            </View>
            <View style={styles.detailStatCard}>
              <Text style={styles.cardLabel}>Est. Time</Text>
              <Text style={styles.detailStatValue}>{formatMinutes(routeEstimatedMinutes)}</Text>
            </View>
          </View>
        </RouteScenicArtwork>
      </View>

      <View style={[styles.routeDetailInfoCard, { borderColor: selectedRoute.color + '3a' }]}>
        <Text style={styles.cardLabel}>Route Summary</Text>
        <View style={styles.routeSummaryGrid}>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Distance</Text>
            <Text style={styles.routeSummaryValue}>{formatDistance(routeDistanceMiles, settings.units)}</Text>
          </View>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Estimated</Text>
            <Text style={styles.routeSummaryValue}>{formatMinutes(routeEstimatedMinutes)}</Text>
          </View>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Best Time</Text>
            <Text style={styles.routeSummaryValue}>{selectedRoute.bestTime}</Text>
          </View>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Road Type</Text>
            <Text style={styles.routeSummaryValue}>{selectedRoute.roadType}</Text>
          </View>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Elevation</Text>
            <Text style={styles.routeSummaryValue}>{formatElevation(selectedRoute.elevationFeet || 0, settings.units)}</Text>
          </View>
          <View style={styles.routeSummaryItem}>
            <Text style={styles.routeSummaryLabel}>Completed</Text>
            <Text style={styles.routeSummaryValue}>{selectedRoute.completionCount} times</Text>
          </View>
        </View>
      </View>

      <View style={[styles.routeDetailInfoCard, { borderColor: selectedRoute.color + '32' }]}>
        <Text style={styles.cardLabel}>Best time</Text>
        <Text style={styles.routeDetailInfoValue}>{selectedRoute.bestTime}</Text>
        <Text style={styles.routeDetailInfoHelper}>{selectedRoute.weather}</Text>
      </View>

      <View style={[styles.routeDetailInfoCard, { borderColor: selectedRoute.color + '32' }]}>
        <Text style={styles.cardLabel}>Road character</Text>
        <Text style={styles.routeDetailInfoValue}>{selectedRoute.roadType}</Text>
        <Text style={styles.routeDetailInfoHelper}>{selectedRoute.highlights.join(' • ')}</Text>
        <Text style={styles.routeWorthTitle}>Why this route is worth it</Text>
        <Text style={styles.routeWorthText}>
          {selectedRoute.name} blends {selectedRoute.highlights[0]}, {selectedRoute.highlights[1]}, and {selectedRoute.highlights[2]} into a
          focused {formatMinutes(routeEstimatedMinutes)} session that rewards smooth pace and clean lines.
        </Text>
      </View>

      <View style={[styles.routeDetailInfoCard, { borderColor: selectedRoute.color + '32' }]}>
        <View style={styles.routeCommunityHeaderRow}>
          <View style={styles.routeCommunityCopyWrap}>
            <Text style={styles.cardLabel}>Route Photos</Text>
            <Text style={styles.routeCommunitySummaryText}>
              {selectedRoute.communityPhotoCount > 0
                ? `${selectedRoute.communityPhotoCount} shared photo${selectedRoute.communityPhotoCount === 1 ? '' : 's'} saved to Builder Drive cloud`
                : 'No route photos yet. Add one and it will show up for everyone using Builder Drive.'}
            </Text>
          </View>
          <PremiumTouchable
            style={[
              styles.routeCommunityAddButton,
              !selectedRoutePhotoEligibility?.hasQualified && styles.routeCommunityAddButtonDisabled,
              { borderColor: selectedRoute.color + '44' },
            ]}
            onPress={() => addRouteCommunityPhoto(selectedRoute)}
            disabled={uploadingRoutePhotoId === selectedRoute.id || !selectedRoutePhotoEligibility?.hasQualified}
          >
            <Text style={[styles.routeCommunityAddButtonText, { color: selectedRoute.color }]}>
              {uploadingRoutePhotoId === selectedRoute.id
                ? 'Uploading...'
                : selectedRoutePhotoEligibility?.hasQualified
                  ? 'Add Photo'
                  : 'Drive to Unlock'}
            </Text>
          </PremiumTouchable>
        </View>
        <Text style={styles.routeCommunityRequirementText}>
          {selectedRoutePhotoEligibility?.hasQualified
            ? `Unlocked after ${selectedRoutePhotoEligibility.progressPctValue}% route progress.`
            : selectedRoutePhotoEligibility?.helper}
        </Text>

        {selectedRoute.communityPhotos.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.routeCommunityThumbRow}>
            {selectedRoute.communityPhotos.map((photo) => (
              <ImageBackground
                key={photo.id}
                source={{ uri: photo.photoUrl }}
                style={styles.routeCommunityThumbLarge}
                imageStyle={styles.routeCommunityThumbImage}
              >
                <View style={styles.routeCommunityThumbOverlay} />
                <View style={styles.routeCommunityThumbMeta}>
                  <Text style={styles.routeCommunityThumbMetaText} numberOfLines={1}>
                    {photo.uploadedByName || 'Builder Driver'}
                  </Text>
                </View>
              </ImageBackground>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.routeDetailInfoHelper}>
            Builder Drive now uses scenic artwork by default. Shared route photos only appear when someone uploads one.
          </Text>
        )}
      </View>

      <PremiumTouchable
        style={[
          styles.primaryButton,
          { backgroundColor: selectedRoute.color, borderColor: selectedRoute.color + '99', shadowColor: selectedRoute.color },
        ]}
        onPress={startRoute}
      >
        <Text style={styles.primaryButtonText}>Start Route</Text>
        <Text style={styles.startRouteHint}>Begin live tracking and navigation telemetry</Text>
      </PremiumTouchable>
      </Animated.View>
    </ScrollView>
  ) : null;

  const achievementsScreen = (
    <ScrollView contentContainerStyle={[styles.scrollContent, densityContentStyle]}>
      <AppHeader
        title="Achievements"
        onProfile={() => setShowProfile(true)}
        profileInitials={profileBadgeLabel}
        profileImageUri={profileImageUri}
        showProfileInitials={settings.showDisplayInitials}
      />

      {!achievementsReady ? (
        // PERFORMANCE: Skeleton loader while achievements are computing
        <View>
          <View style={[styles.achievementSummaryCard, { opacity: 0.6 }]}>
            <View style={{ height: 120, backgroundColor: '#f5f5f5', borderRadius: 20, marginBottom: 16 }} />
          </View>
          <View style={{ paddingVertical: 16, paddingHorizontal: 16 }}>
            <View style={{ height: 24, backgroundColor: '#f5f5f5', borderRadius: 8, marginBottom: 12, width: '60%' }} />
          </View>
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            <View style={{ height: 80, backgroundColor: '#f5f5f5', borderRadius: 16 }} />
            <View style={{ height: 80, backgroundColor: '#f5f5f5', borderRadius: 16 }} />
            <View style={{ height: 80, backgroundColor: '#f5f5f5', borderRadius: 16 }} />
          </View>
        </View>
      ) : (
        <>
      <GlideInView style={styles.achievementSummaryCard} motionKey={`achievement-summary-${visibleAchievementsUnlocked}-${achievementCompletionAvg}`}>
        <RewardGradientFrame colors="royal" radius={32} strokeOpacity={0.34} fillOpacity={0.045} />
        <RewardGradientBand colors="royal" style={styles.rewardHeroAccentBand} />
        <View style={styles.achievementSummaryHeaderRow}>
          <View style={styles.achievementSummaryTextWrap}>
            <Text style={styles.cardLabel}>Achievement Analytics</Text>
            <View style={styles.achievementSummaryValueRow}>
              <AnimatedCountText value={visibleAchievementsUnlocked} style={styles.achievementSummaryValue} />
              <Text style={styles.achievementSummaryValueSuffix}> unlocked</Text>
            </View>
            <Text style={styles.achievementSummarySubcopy}>
              {`${leadingAchievement?.name || 'First Mile'} currently leads the visible archive.${secretAchievementsUnlocked > 0 ? ` ${secretAchievementsUnlocked} secret achievements have been discovered.` : ''}`}
            </Text>
          </View>
          <View style={styles.achievementSummaryStatusCard}>
            <RewardGradientFrame colors="archive" radius={22} strokeOpacity={0.3} fillOpacity={0.04} />
            <Text style={styles.achievementSummaryStatusLabel}>Archive avg</Text>
            <AnimatedCountText
              value={achievementCompletionAvg}
              formatter={(nextValue) => `${Math.round(nextValue)}%`}
              style={styles.achievementSummaryStatusValue}
            />
          </View>
        </View>

        <AchievementMilestoneBar
          progress={archivedAchievementCount ? Math.min(1, visibleAchievementsUnlocked / archivedAchievementCount) : 0}
          accent="#a855f7"
          labels={['0', '25', '50', '75', '100']}
        />

        <View style={styles.achievementSummaryPillRow}>
          <View style={styles.achievementSummaryPill}>
            <RewardGradientFrame colors="archive" radius={18} strokeOpacity={0.24} fillOpacity={0.02} />
            <Text style={styles.achievementSummaryPillLabel}>In Focus</Text>
            <Text style={styles.achievementSummaryPillValue}>{leadingAchievement?.name || 'First Mile'}</Text>
          </View>
          <View style={styles.achievementSummaryPill}>
            <RewardGradientFrame colors="telemetry" radius={18} strokeOpacity={0.24} fillOpacity={0.02} />
            <Text style={styles.achievementSummaryPillLabel}>Available Achievements</Text>
            <Text style={styles.achievementSummaryPillValue}>{VISIBLE_ACHIEVEMENT_DEFINITIONS.length} ready to track</Text>
          </View>
          <View style={styles.achievementSummaryPill}>
            <RewardGradientFrame colors="warm" radius={18} strokeOpacity={0.24} fillOpacity={0.02} />
            <Text style={styles.achievementSummaryPillLabel}>Secret Achievements</Text>
            <Text style={styles.achievementSummaryPillValue}>{revealedSecretAchievements.length} revealed</Text>
          </View>
        </View>

        <View style={styles.achievementSummaryChartGrid}>
          <View style={[styles.achievementSummaryChartCard, styles.achievementSummaryChartCardWide]}>
            <RewardGradientFrame colors="archive" radius={24} strokeOpacity={0.22} fillOpacity={0.025} />
            <View style={styles.achievementTrendHeader}>
              <Text style={styles.achievementTrendTitle}>Completion trend</Text>
              <View style={styles.achievementTrendDeltaRow}>
                <Text style={styles.achievementTrendDeltaPrefix}>Avg</Text>
                <AnimatedCountText
                  value={achievementCompletionAvg}
                  formatter={(nextValue) => `${Math.round(nextValue)}%`}
                  style={styles.achievementTrendDelta}
                />
              </View>
            </View>
            <AchievementTrendChart values={achievementMomentumSeries} accent="#a855f7" id="achievement-summary" />
          </View>

          <View style={[styles.achievementSummaryChartCard, styles.achievementSummaryChartCardHalf]}>
            <RewardGradientFrame colors="telemetry" radius={24} strokeOpacity={0.2} fillOpacity={0.022} />
            <View style={styles.achievementTrendHeader}>
              <Text style={styles.achievementTrendTitle}>Category Progress</Text>
              <Text style={styles.achievementTrendDeltaPrefix}>{achievementGroups.length} categories</Text>
            </View>
            <AchievementCategoryBarChart groups={achievementGroups} id="achievement-lanes" />
          </View>

          <View style={[styles.achievementSummaryChartCard, styles.achievementSummaryChartCardHalf]}>
            <RewardGradientFrame colors="warm" radius={24} strokeOpacity={0.2} fillOpacity={0.022} />
            <View style={styles.achievementTrendHeader}>
              <Text style={styles.achievementTrendTitle}>
                {recentAchievementTimeline.some((achievement) => achievement.unlockedAt) ? 'Recent Unlocks' : 'Next Unlocks'}
              </Text>
              <Text style={styles.achievementTrendDeltaPrefix}>
                {recentAchievementTimeline.some((achievement) => achievement.unlockedAt) ? 'Latest progress' : 'Upcoming'}
              </Text>
            </View>
            <AchievementUnlockTimeline items={recentAchievementTimeline} />
          </View>
        </View>
      </GlideInView>

      {achievementView === 'overview' ? (
        <>
          <View style={styles.achievementCompactSection}>
            <View style={styles.achievementCompactSectionHeader}>
              <View>
                <Text style={styles.achievementCompactSectionTitle}>Featured Achievements</Text>
                <Text style={styles.achievementCompactSectionMeta}>Known goals you can actively chase</Text>
              </View>
              <PremiumTouchable style={styles.achievementArchiveAction} onPress={() => setAchievementView('archive')}>
                <Text style={styles.achievementArchiveActionText}>See All Achievements</Text>
              </PremiumTouchable>
            </View>
            <View style={styles.closeUnlockRow}>
              {featuredVisibleAchievements.map((achievement, index) => (
                <AchievementInsightCard key={achievement.id} achievement={achievement} index={index} />
              ))}
            </View>
          </View>

          <View style={styles.achievementCompactSection}>
            <View style={styles.achievementCompactSectionHeader}>
              <Text style={styles.achievementCompactSectionTitle}>Category Progress</Text>
              <Text style={styles.achievementCompactSectionMeta}>{achievementGroups.length} visible categories</Text>
            </View>

            <View style={styles.achievementCategoryRow}>
              {achievementGroups.map((group, index) => (
                <GlideInView
                  key={group.category}
                  delay={60 + index * 34}
                  motionKey={`${group.category}-${group.avgProgress}-${group.unlockedCount}`}
                  pulseToken={`${group.avgProgress}-${group.unlockedCount}`}
                  style={[styles.achievementCategoryCard, { borderColor: group.accent + '55' }]}
                >
                  <RewardGradientFrame colors={group.accent} radius={22} strokeOpacity={0.2} fillOpacity={0.022} />
                  <View style={styles.achievementCategoryTopRow}>
                    <Text style={styles.cardLabel}>{group.category}</Text>
                    <AnimatedCountText
                      value={group.avgProgress}
                      formatter={(nextValue) => `${Math.round(nextValue)}%`}
                      style={[styles.achievementCategoryMeta, { color: group.accent }]}
                    />
                  </View>
                  <View style={styles.achievementCategoryValueRow}>
                    <AnimatedCountText value={group.unlockedCount} style={styles.achievementCategoryValue} />
                    <Text style={styles.achievementCategoryValueSuffix}>/{group.items.length}</Text>
                  </View>
                  <AchievementMilestoneBar progress={group.avgProgress / 100} accent={group.accent} compact showLabels={false} />
                </GlideInView>
              ))}
            </View>
          </View>

          {revealedSecretAchievements.length > 0 ? (
            <View style={styles.achievementCompactSection}>
              <View style={styles.achievementCompactSectionHeader}>
                <Text style={styles.achievementCompactSectionTitle}>Secret Discoveries</Text>
                <Text style={styles.achievementCompactSectionMeta}>{revealedSecretAchievements.length}/{SECRET_ACHIEVEMENT_DEFINITIONS.length} revealed</Text>
              </View>
              {revealedSecretAchievements.slice(0, 2).map((achievement, index) => (
                <AchievementAnalyticsCard key={achievement.id} achievement={achievement} index={index} />
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <>
          <View style={styles.achievementArchiveHeaderCard}>
            <View style={styles.achievementArchiveHeaderRow}>
              <PremiumTouchable style={styles.achievementArchiveBackButton} onPress={() => setAchievementView('overview')}>
                <Text style={styles.achievementArchiveBackButtonText}>Back</Text>
              </PremiumTouchable>
              <View style={styles.achievementArchiveHeaderTextWrap}>
                <Text style={styles.achievementCompactSectionTitle}>Achievement Archive</Text>
                <Text style={styles.achievementCompactSectionMeta}>
                  {achievementArchiveItems.length} visible results • {visibleAchievementsUnlocked}/{VISIBLE_ACHIEVEMENT_DEFINITIONS.length} unlocked
                </Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.achievementArchiveChipRow}>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveProgressFilter === 'all' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveProgressFilter('all')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveProgressFilter === 'all' && styles.achievementArchiveChipTextActive]}>All</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveProgressFilter === 'available' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveProgressFilter('available')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveProgressFilter === 'available' && styles.achievementArchiveChipTextActive]}>Available</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveProgressFilter === 'in-progress' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveProgressFilter('in-progress')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveProgressFilter === 'in-progress' && styles.achievementArchiveChipTextActive]}>In Progress</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveProgressFilter === 'completed' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveProgressFilter('completed')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveProgressFilter === 'completed' && styles.achievementArchiveChipTextActive]}>Completed</Text>
              </PremiumTouchable>
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.achievementArchiveChipRow}>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveCategory === 'all' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveCategory('all')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveCategory === 'all' && styles.achievementArchiveChipTextActive]}>All Categories</Text>
              </PremiumTouchable>
              {achievementCategoryOrder.map((category) => (
                <PremiumTouchable
                  key={`achievement-category-${category}`}
                  style={[styles.achievementArchiveChip, achievementArchiveCategory === category && styles.achievementArchiveChipActive]}
                  onPress={() => setAchievementArchiveCategory(category)}
                >
                  <Text style={[styles.achievementArchiveChipText, achievementArchiveCategory === category && styles.achievementArchiveChipTextActive]}>{category}</Text>
                </PremiumTouchable>
              ))}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.achievementArchiveChipRow}>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveSort === 'closest' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveSort('closest')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveSort === 'closest' && styles.achievementArchiveChipTextActive]}>Closest to Unlock</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveSort === 'completed' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveSort('completed')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveSort === 'completed' && styles.achievementArchiveChipTextActive]}>Recently Unlocked</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[styles.achievementArchiveChip, achievementArchiveSort === 'alphabetical' && styles.achievementArchiveChipActive]}
                onPress={() => setAchievementArchiveSort('alphabetical')}
              >
                <Text style={[styles.achievementArchiveChipText, achievementArchiveSort === 'alphabetical' && styles.achievementArchiveChipTextActive]}>A to Z</Text>
              </PremiumTouchable>
            </ScrollView>
          </View>

          {achievementArchiveItems.length > 0 ? (
            achievementArchiveItems.map((achievement, index) => (
              <AchievementAnalyticsCard key={achievement.id} achievement={achievement} index={index} />
            ))
          ) : (
            <View style={styles.achievementArchiveEmptyCard}>
              <Text style={styles.achievementCompactSectionTitle}>No visible achievements match this view</Text>
              <Text style={styles.achievementCompactSectionMeta}>
                Try another category or progress filter to browse the full archive.
              </Text>
            </View>
          )}

          {revealedSecretAchievements.length > 0 ? (
            <>
              <RewardSectionHeader
                title="Revealed Secret Achievements"
                meta={`${revealedSecretAchievements.length} discovered`}
                gradient="royal"
              />

              {revealedSecretAchievements.map((achievement, index) => (
                <AchievementAnalyticsCard key={achievement.id} achievement={achievement} index={index} />
              ))}
            </>
          ) : null}
        </>
      )}
        </>
      )}
    </ScrollView>
  );

  const historyScreen = (
    <ScrollView contentContainerStyle={[styles.scrollContent, styles.refinedScreenContent, densityContentStyle]}>
      <AppHeader
        title="History"
        onProfile={() => setShowProfile(true)}
        profileInitials={profileBadgeLabel}
        profileImageUri={profileImageUri}
        showProfileInitials={settings.showDisplayInitials}
      />

      <View style={styles.historyHeroCard}>
        <RewardGradientFrame colors="archive" radius={34} strokeOpacity={0.34} fillOpacity={0.05} />
        <RewardGradientBand colors="archive" style={styles.rewardHeroAccentBand} />
        <View
          style={[
            styles.surfaceGlowOrb,
            styles.surfaceGlowOrbHistory,
            { backgroundColor: 'rgba(34, 197, 94, 0.10)', shadowColor: '#22c55e' },
          ]}
        />
        <View
          style={[
            styles.surfaceGlowOrb,
            styles.surfaceGlowOrbHistoryWarm,
            { backgroundColor: 'rgba(245, 158, 11, 0.10)', shadowColor: '#f59e0b' },
          ]}
        />
        <Text style={styles.cardLabel}>This month</Text>
        <Text style={styles.historyHeroValue}>{formatDistance(monthMiles, settings.units)}</Text>
        <Text style={styles.historyHeroHelper} numberOfLines={1}>
          {isZeroState ? 'Analytics will appear here after your first logged drive.' : 'A cleaner view of your routes, rhythm, and momentum.'}
        </Text>

        <View style={styles.historyHighlightRow}>
          <View style={[styles.historyHighlightCard, styles.historyHighlightCardWarm]}>
            <RewardGradientFrame colors="warm" radius={20} strokeOpacity={0.28} fillOpacity={0.03} />
            <RewardGradientBand colors="warm" style={styles.rewardCardAccentBand} />
            <Text style={styles.historyHighlightLabel}>Best driving time</Text>
            <Text style={styles.historyHighlightValue}>{bestDrivingTime}</Text>
          </View>
          <View style={[styles.historyHighlightCard, styles.historyHighlightCardSuccess]}>
            <RewardGradientFrame colors="telemetry" radius={20} strokeOpacity={0.28} fillOpacity={0.03} />
            <RewardGradientBand colors="telemetry" style={styles.rewardCardAccentBand} />
            <Text style={styles.historyHighlightLabel}>Top region</Text>
            <Text style={styles.historyHighlightValue} numberOfLines={1}>{topRegion}</Text>
          </View>
        </View>
      </View>

      {isZeroState ? (
        <View style={styles.historyTrendCard}>
          <RewardGradientFrame colors="royal" radius={30} strokeOpacity={0.28} fillOpacity={0.03} />
          <RewardGradientBand colors="royal" style={styles.rewardChartAccentBand} />
          <Text style={styles.sectionTitle}>No drives yet</Text>
          <Text style={styles.cardHelper}>
            Start a first drive from Home or open Planner mode to preview a route. Builder Drive will turn completed drives into weekly trends, region usage, speed analytics, and milestone history.
          </Text>
        </View>
      ) : null}

      {!isZeroState ? (
        <>
          <View style={styles.historyTrendGrid}>
            <View style={[styles.historyTrendCard, styles.historyTrendCardHalf]}>
              <RewardGradientFrame colors="telemetry" radius={30} strokeOpacity={0.2} fillOpacity={0.022} />
              <View style={styles.historyTrendHeader}>
                <Text style={styles.sectionTitle}>Weekly Trend</Text>
                <Text style={styles.chartHelperText}>{formatDistance(weekMiles, settings.units)} this week</Text>
              </View>
              <DrivingTrendChart values={weeklyTrendSeries} accent="#22c55e" id="history-weekly" />
            </View>

            <View style={[styles.historyTrendCard, styles.historyTrendCardHalf]}>
              <RewardGradientFrame colors="archive" radius={30} strokeOpacity={0.2} fillOpacity={0.022} />
              <View style={styles.historyTrendHeader}>
                <Text style={styles.sectionTitle}>Monthly Miles</Text>
                <Text style={styles.chartHelperText}>{formatDistance(totalMiles, settings.units)} total</Text>
              </View>
              <DrivingTrendChart values={monthlyTrendSeries} accent="#60a5fa" id="history-monthly" />
            </View>

            <View style={[styles.historyTrendCard, styles.historyTrendCardHalf]}>
              <RewardGradientFrame colors="telemetry" radius={30} strokeOpacity={0.2} fillOpacity={0.022} />
              <View style={styles.historyTrendHeader}>
                <Text style={styles.sectionTitle}>Average Speed</Text>
                <Text style={styles.chartHelperText}>{formatSpeed(speedTrendSeries[speedTrendSeries.length - 1] || 0, settings.units)}</Text>
              </View>
              <DrivingTrendChart values={speedTrendSeries} accent="#22d3ee" id="history-speed" />
            </View>

            <View style={[styles.historyTrendCard, styles.historyTrendCardHalf]}>
              <RewardGradientFrame colors="royal" radius={30} strokeOpacity={0.2} fillOpacity={0.022} />
              <View style={styles.historyTrendHeader}>
                <Text style={styles.sectionTitle}>Streak Rhythm</Text>
                <Text style={styles.chartHelperText}>{streak} day current streak</Text>
              </View>
              <DrivingTrendChart values={weeklyActiveDaySeries} accent="#a855f7" id="history-streak" />
            </View>
          </View>

          <View style={styles.historySummaryBand}>
            <RewardSectionHeader title="Snapshot" meta={`${historySnapshotItems.length + 4} highlights`} gradient="warm" />

            <View style={styles.historySummaryGrid}>
              <View style={[styles.historyHighlightCard, styles.historyHighlightCardSuccess, styles.historyHighlightCardHalf]}>
                <RewardGradientFrame colors="telemetry" radius={20} strokeOpacity={0.2} fillOpacity={0.022} />
                <Text style={styles.historyHighlightLabel}>Longest drive</Text>
                <Text style={styles.historyHighlightValue} numberOfLines={1}>
                  {longestDrive ? formatDistance(longestDrive.miles, settings.units) : formatDistance(0, settings.units)}
                </Text>
              </View>

              <View style={[styles.historyHighlightCard, styles.historyHighlightCardWarm, styles.historyHighlightCardHalf]}>
                <RewardGradientFrame colors="warm" radius={20} strokeOpacity={0.2} fillOpacity={0.022} />
                <Text style={styles.historyHighlightLabel}>Fastest route</Text>
                <Text style={styles.historyHighlightValue} numberOfLines={1}>
                  {fastestDrive ? resolveDriveRoute(fastestDrive)?.name : 'No runs yet'}
                </Text>
              </View>

              <View style={[styles.historyHighlightCard, styles.historyHighlightCardInfo, styles.historyHighlightCardHalf]}>
                <RewardGradientFrame colors="archive" radius={20} strokeOpacity={0.2} fillOpacity={0.022} />
                <Text style={styles.historyHighlightLabel}>Best session</Text>
                <Text style={styles.historyHighlightValue} numberOfLines={1}>
                  {bestSession ? resolveDriveRoute(bestSession)?.name : 'No sessions yet'}
                </Text>
                <Text style={styles.historyHighlightSubvalue} numberOfLines={1}>
                  {bestSession ? `${formatDriveDate(bestSession)} • ${formatDistance(bestSession.miles, settings.units)}` : 'Drive once to unlock this view'}
                </Text>
              </View>

              <View style={[styles.historyHighlightCard, styles.historyHighlightCardPurple, styles.historyHighlightCardHalf]}>
                <RewardGradientFrame colors="royal" radius={20} strokeOpacity={0.2} fillOpacity={0.022} />
                <Text style={styles.historyHighlightLabel}>Most repeated</Text>
                <Text style={styles.historyHighlightValue} numberOfLines={1}>
                  {mostRepeatedRoute ? mostRepeatedRoute.name : 'No repeats yet'}
                </Text>
                <Text style={styles.historyHighlightSubvalue} numberOfLines={1}>
                  {mostRepeatedRoute ? `${mostRepeatedRoute.completionCount} completed` : 'History will rank routes here'}
                </Text>
              </View>

              {historySnapshotItems.map((item) => (
                <View key={item.id} style={[styles.routeCollectionCard, styles.historyRouteCollectionCard]}>
                  <RewardGradientFrame colors={item.accent} radius={24} strokeOpacity={0.18} fillOpacity={0.02} />
                  <Text style={styles.cardLabel}>{item.label}</Text>
                  <Text style={styles.routeCollectionValue} numberOfLines={1}>{item.value}</Text>
                  <Text style={styles.routeCollectionHelper} numberOfLines={2}>{item.helper}</Text>
                </View>
              ))}
            </View>
          </View>
        </>
      ) : null}

      {!isZeroState ? (
        <>
          <RewardSectionHeader title="Recent Drives" meta={`${Math.min(recentHistoryDrives.length, drives.length)} of ${drives.length}`} gradient="royal" />

          <View style={styles.historyTimeline}>
            {recentHistoryDrives.map((item) => {
              const route = resolveDriveRoute(item);
              const averageSpeed = getAverageSpeed(item.miles, item.minutes);

              return (
                <View key={item.id} style={[styles.historyTimelineCard, { borderColor: route.color + '55', shadowColor: route.color }]}>
                  <RewardGradientFrame colors={route.color} radius={28} strokeOpacity={0.26} fillOpacity={0.025} />
                  <RewardGradientBand colors={route.color} style={styles.historyTimelineAccent} vertical />
                  <View style={styles.historyTimelineBody}>
                    <View style={styles.historyTimelineTopRow}>
                      <Text style={styles.historyTimelineRoute} numberOfLines={1}>{route.name}</Text>
                      <Text style={styles.driveDate}>{formatDriveDate(item)}</Text>
                    </View>
                    <Text style={styles.historyTimelineRegion} numberOfLines={1}>{route.region} • {route.tag}</Text>
                    <View style={styles.historyTimelineMetricRow}>
                      <Text style={styles.historyTimelineMetric}>{formatDistance(item.miles, settings.units)}</Text>
                      <Text style={styles.historyTimelineMetric}>{item.minutes} min</Text>
                      <Text style={styles.historyTimelineMetric}>{formatSpeed(averageSpeed, settings.units)} avg</Text>
                    </View>
                    <View style={styles.historyTimelineFooter}>
                      <View style={[styles.historyTagPill, { borderColor: route.color + '55' }]}>
                        <Text style={[styles.historyTagText, { color: route.color }]}>{item.timeOfDay}</Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}
    </ScrollView>
  );

  const driveModeScreen = !activeRouteDisplay ? null : !isMapboxRuntimeReady ? (
    <View style={styles.realDriveScreen}>
      <MapboxFallbackSurface
        title={mapboxStatusTitle}
        message={mapboxStatusMessage}
        detail={mapboxStatusDetail}
        compact
      />
    </View>
  ) : (
    <View style={styles.realDriveScreen}>
      <Mapbox.MapView
          ref={driveMapRef}
          style={styles.realDriveMap}
          styleURL={activeMapStyleURL}
          compassEnabled={false}
          scaleBarEnabled={false}
          logoEnabled={false}
          attributionEnabled={false}
          requestDisallowInterceptTouchEvent
          scrollEnabled={true}
          zoomEnabled={true}
          pitchEnabled={true}
          rotateEnabled={false}
          onCameraChanged={handleDriveMapCameraChanged}
          onDidFinishLoadingStyle={handleDriveMapStyleLoaded}
        >
          <Mapbox.Camera
            ref={driveCameraRef}
            centerCoordinate={coordinateToPosition(liveVehicleCoordinate)}
            zoomLevel={13.8}
            pitch={46}
            padding={DRIVE_CAMERA_FOLLOW_PADDING}
            animationMode="easeTo"
            animationDuration={0}
          />
          {liveRouteCoordinates.length > 1 && driveMapStyleLoaded && liveRouteLayerStyle ? (
            <>
              <Mapbox.ShapeSource
                id="drive-route-track"
                shape={buildFeatureCollection([buildLineFeature(liveRouteCoordinates, { routeId: activeRouteDisplay.id })])}
              >
                <Mapbox.LineLayer
                  id="drive-route-track-base"
                  style={liveRouteLayerStyle.track}
                />
              </Mapbox.ShapeSource>
              <Mapbox.ShapeSource
                id="drive-route-remaining"
                shape={buildFeatureCollection([buildLineFeature(remainingLiveCoordinates, { routeId: activeRouteDisplay.id })])}
              >
                <Mapbox.LineLayer
                  id="drive-route-remaining-line"
                  style={liveRouteLayerStyle.remaining}
                />
              </Mapbox.ShapeSource>
              <Mapbox.ShapeSource
                id="drive-route-completed"
                shape={buildFeatureCollection([buildLineFeature(completedLiveCoordinates, { routeId: activeRouteDisplay.id })])}
              >
                <Mapbox.LineLayer
                  id="drive-route-completed-line"
                  style={liveRouteLayerStyle.completed}
                />
              </Mapbox.ShapeSource>
            </>
          ) : null}
          {activeRouteStartCoordinate ? (
            <MapMarker coordinate={activeRouteStartCoordinate}>
              <Animated.View style={mapRoutePulseStyle}>
                <View
                  style={[
                    styles.realDriveStartMarker,
                    {
                      borderColor: liveRouteLayerStyle.palette.endpoint,
                      shadowColor: liveRouteLayerStyle.palette.core,
                      backgroundColor: liveRouteLayerStyle.palette.haloStrong,
                    },
                  ]}
                />
              </Animated.View>
            </MapMarker>
          ) : null}
          {activeRouteEndCoordinate ? (
            <MapMarker coordinate={activeRouteEndCoordinate}>
              <View style={[styles.realDriveEndMarker, { borderColor: activeRouteDisplay.color }]}>
                <View style={[styles.realDriveEndMarkerCore, { backgroundColor: activeRouteDisplay.color }]} />
              </View>
            </MapMarker>
          ) : null}
          <MapMarker coordinate={liveVehicleCoordinate}>
            <VehiclePuck
              moving={passiveTracking.isMoving}
              accent={activeRouteDisplay.color}
              glowStyle={livePulseStyle}
            />
          </MapMarker>
        </Mapbox.MapView>

      <Animated.View style={[styles.realDriveOverlay, driveModeEntranceStyle]} pointerEvents="box-none">
        <View style={styles.realDriveGuidanceBar}>
          <View style={[styles.realDriveGuidanceIconShell, { borderColor: activeRouteDisplay.color + '44' }]}>
            <Text style={[styles.realDriveGuidanceIcon, { color: activeRouteDisplay.color }]}>{driveManeuverIcon}</Text>
          </View>

          <View style={styles.realDriveGuidanceContent}>
            <Text style={styles.realDriveGuidanceRoad} numberOfLines={1}>
              {activeNavigation?.arrived ? activeRouteDisplay.name : driveGuidancePrimaryLabel}
            </Text>
            <Text style={styles.realDriveGuidanceDistance} numberOfLines={1}>
              {activeNavigation?.arrived ? 'Arrival complete' : driveGuidanceSummaryLabel}
            </Text>
          </View>

          <View style={styles.realDriveGuidanceMeta}>
            <View style={styles.realDriveGuidanceMetaStack}>
              <Text style={styles.realDriveGuidanceMetaLabel}>ETA</Text>
              <AnimatedSwapText value={driveRemainingDurationLabel} style={styles.realDriveGuidanceMetaValue} />
            </View>
            <View style={styles.realDriveGuidanceMetaStack}>
              <Text style={styles.realDriveGuidanceMetaLabel}>Arrive</Text>
              <AnimatedSwapText value={driveArrivalTime} style={styles.realDriveGuidanceMetaValue} />
            </View>
          </View>
        </View>

        <View style={styles.realDriveMapControlRow} pointerEvents="box-none">
          <View style={[styles.realDriveMapStatePill, driveMapIsManual && styles.realDriveMapStatePillManual]}>
            <Text style={[styles.realDriveMapStateText, driveMapIsManual && styles.realDriveMapStateTextManual]}>
              {driveFollowStatusLabel}
            </Text>
          </View>
          <MapCenterButton
            onPress={recenterDriveMap}
            active={driveMapIsManual}
            accent={activeRouteDisplay.color}
          />
        </View>

        <Animated.View
          style={[
            styles.realDriveBottomSheet,
            driveSheetSurfaceStyle,
            {
              transform: [{ translateY: driveSheetTranslateY }],
            },
          ]}
          {...driveSheetPanResponder.panHandlers}
        >
          <View style={styles.realDriveSheetHandle}>
            <PremiumTouchable
              style={styles.realDriveSheetTapZone}
              onPress={() => {
                if (Date.now() < driveSheetTapLockUntilRef.current) return;
                animateDriveSheet(getNextSheetSnapPoint(driveSheetProgressRef.current, DRIVE_SHEET_SNAP_POINTS));
              }}
            >
              <View style={styles.realDriveSheetGrabber} />
              <View style={styles.realDriveBottomSheetPreviewRow}>
                <View style={[styles.realDriveBottomSheetSpeedBlock, speedHudSurfaceStyle]}>
                  <Text style={[styles.realDriveSpeedHudLabel, { color: speedometerAccent }]}>
                    {passiveStatusLabel === 'Parked' ? 'PARKED' : 'LIVE'}
                  </Text>
                  <View style={styles.realDriveSpeedHudRow}>
                    <AnimatedCountText value={liveSpeedDisplay} style={[styles.realDriveSpeedHudValue, { color: liveSpeedTone }]} />
                    <Text style={[styles.realDriveSpeedHudUnit, { color: speedometerAccent }]}>{speedometerUnitLabel}</Text>
                  </View>
                </View>

                <View style={styles.realDriveBottomSheetPreviewMeta}>
                  <Text style={styles.realDriveBottomSheetPreviewMetaLabel}>Remaining</Text>
                  <AnimatedSwapText value={driveRemainingDistanceLabel} style={styles.realDriveBottomSheetPreviewMetaValue} />
                </View>

                <View style={styles.realDriveBottomSheetPreviewMeta}>
                  <Text style={styles.realDriveBottomSheetPreviewMetaLabel}>Arrive</Text>
                  <AnimatedSwapText value={driveArrivalTime} style={styles.realDriveBottomSheetPreviewMetaValue} />
                </View>
              </View>
              <Animated.Text style={[styles.realDriveBottomSheetPreviewSummary, { opacity: driveSheetCollapsedOpacity }]} numberOfLines={1}>
                {driveSheetSummaryLine}
              </Animated.Text>
            </PremiumTouchable>
          </View>

          <Animated.ScrollView
            style={[styles.driveSheetExpandedScroll, { opacity: driveSheetExpandedOpacity }]}
            contentContainerStyle={styles.realDriveBottomSheetContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
            nestedScrollEnabled
            scrollEnabled={!driveSheetGestureActive}
            scrollEventThrottle={16}
            onScroll={(event) => {
              driveSheetScrollOffsetRef.current = event.nativeEvent.contentOffset?.y || 0;
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          >
            <View style={styles.realDriveBottomSheetHeader}>
              <Text style={[styles.realDriveBottomSheetTag, { color: activeRouteDisplay.color }]}>
                {driveStatusLabel}
              </Text>
              <Text style={styles.realDriveBottomSheetMeta}>
                {activeRouteSession?.mode === 'destination' ? 'Destination mode' : 'Scenic route mode'}
              </Text>
            </View>

            <Text style={styles.realDriveTurnText} numberOfLines={2}>
              {activeNavigation?.arrived ? activeRouteDisplay.name : driveGuidancePrimaryLabel}
            </Text>
            <Text style={styles.realDriveBottomSheetSummaryText} numberOfLines={1}>
              {activeNavigation?.arrived ? 'Route complete' : driveGuidanceSummaryLabel}
            </Text>

            {driveCurrentRoadName ? (
              <View style={styles.realDriveCheckpointRow}>
                <View style={[styles.realDriveCheckpointPill, { borderColor: activeRouteDisplay.color + '44' }]}>
                  <Text style={[styles.realDriveCheckpointLabel, { color: activeRouteDisplay.color }]}>Road</Text>
                </View>
                <Text style={styles.realDriveCheckpointText} numberOfLines={1}>
                  {driveCurrentRoadName}
                </Text>
              </View>
            ) : null}

            <View style={styles.realDriveProgressMetaRow}>
              <Text style={styles.realDriveProgressMeta}>{routeProgressPct}% complete</Text>
              <Text style={styles.realDriveProgressMeta}>{driveRemainingDistanceLabel}</Text>
            </View>
            <AnimatedProgressBar
              progress={routeProgressRatio}
              color={activeRouteDisplay.color}
              trackStyle={styles.realDriveProgressTrack}
              fillStyle={[styles.realDriveProgressFill, { backgroundColor: activeRouteDisplay.color, shadowColor: activeRouteDisplay.color }]}
            />

            <View style={styles.realDriveMetricsGrid}>
              {driveBottomSheetMetrics.map((item) => (
                <View key={item.label} style={styles.realDriveMetricCard}>
                  <Text style={styles.statPillLabel}>{item.label}</Text>
                  <Text style={styles.realDriveMetricValue} numberOfLines={1}>
                    {item.value}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.realDriveBottomSheetActions}>
              <PremiumTouchable style={[styles.realDriveControlButton, styles.realDriveControlButtonDanger]} onPress={endDrive}>
                <Text style={styles.realDriveControlButtonText}>{activeNavigation?.arrived ? 'Finish' : 'End Route'}</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.realDriveControlButton} onPress={toggleGuidanceMute}>
                <Text style={styles.realDriveControlButtonText}>{activeRouteSession?.guidanceMuted ? 'Unmute' : 'Mute'}</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.realDriveControlButton} onPress={cycleAlternateRoute}>
                <Text style={styles.realDriveControlButtonText}>Alternates</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={styles.realDriveControlButton}
                onPress={() => {
                  markDriveMapManual();
                  fitActiveRouteOverview();
                }}
              >
                <Text style={styles.realDriveControlButtonText}>Overview</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.realDriveControlButton} onPress={reportNavigationIssue}>
                <Text style={styles.realDriveControlButtonText}>Report</Text>
              </PremiumTouchable>
            </View>
          </Animated.ScrollView>
        </Animated.View>
      </Animated.View>
    </View>
  );

  const authConfigScreen = (
    <View style={styles.authScreen}>
      <View style={styles.authAmbientGlowPrimary} pointerEvents="none" />
      <View style={styles.authAmbientGlowSecondary} pointerEvents="none" />
      <View style={styles.authScrollContent}>
        <View style={styles.authHeroCard}>
          <Text style={styles.eyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
          <Text style={styles.authTitle}>Supabase config missing</Text>
          <Text style={styles.authSubtitle}>
            Add your Supabase URL and publishable key so {BRAND_PRODUCT_NAME} can restore sessions, sync routes, save trip history, and keep preferences in the cloud.
          </Text>
          {showCreatorBranding ? <Text style={styles.authBrandLine}>{BRAND_SIGNATURE}</Text> : null}
        </View>
      </View>
    </View>
  );

  const authLoadingScreen = (
    <View style={styles.authScreen}>
      <View style={styles.authAmbientGlowPrimary} pointerEvents="none" />
      <View style={styles.authAmbientGlowSecondary} pointerEvents="none" />
      <View style={styles.accountLoadingCard}>
        <ActivityIndicator color="#60a5fa" />
        <Text style={styles.accountLoadingTitle}>
          {isAuthenticated ? `Restoring ${BRAND_PRODUCT_NAME}` : 'Checking account'}
        </Text>
        <Text style={styles.accountLoadingSubtitle}>
          {isAuthenticated
            ? 'Syncing routes, trip history, achievements, and preferences from your cloud account.'
            : 'Preparing account access and restoring your last session.'}
        </Text>
        {showCreatorBranding ? <Text style={styles.accountLoadingBrand}>{BRAND_SIGNATURE}</Text> : null}
      </View>
    </View>
  );

  const authFlowScreen =
    authMode === 'confirmEmail' ? (
      <AuthConfirmationScreen
        email={authPendingConfirmationEmail || authEmail}
        onResend={handleResendConfirmation}
        onBackToLogin={() => switchAuthMode('signIn')}
        loading={authLoading}
        error={authError}
        message={authMessage}
        confirmationPreference={settings.confirmationEmailPreference}
        showCreatorBranding={showCreatorBranding}
      />
    ) : (
      <AuthScreen
        mode={authMode}
        onModeChange={switchAuthMode}
        email={authEmail}
        password={authPassword}
        confirmPassword={authConfirmPassword}
        onEmailChange={setAuthEmail}
        onPasswordChange={setAuthPassword}
        onConfirmPasswordChange={setAuthConfirmPassword}
        onSubmit={handleAuthSubmit}
        loading={authLoading}
        error={authError}
        message={authMessage}
        showCreatorBranding={showCreatorBranding}
      />
    );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: appBackgroundColor }]}>
      {!hasSupabaseBackendConfig ? authConfigScreen : !authReady || (isAuthenticated && !cloudReady) ? authLoadingScreen : !isAuthenticated ? authFlowScreen : null}

      {showMainApp ? (
        <>
          {screen === 'home' ? homeScreen : null}
          {screen === 'explore' ? exploreScreen : null}
          {screen === 'routes' ? routesScreen : null}
          {screen === 'routeDetail' ? routeDetailScreen : null}
          {screen === 'driveMode' ? driveModeScreen : null}
          {screen === 'achievements' ? achievementsScreen : null}
          {screen === 'history' ? historyScreen : null}

          {!['routeDetail', 'driveMode'].includes(screen) ? (
            <MainTabBar
              current={screen}
              onNavigate={navigateTo}
              accentColor={accentColor}
              speedHudPosition={settings.speedHudPosition}
              hidden={screen === 'explore' && hasPriorityExploreSelection}
            />
          ) : null}
        </>
      ) : null}

      <Modal visible={showMainApp && showProfile} transparent animationType="none">
        <View style={styles.modalScrim}>
          <Animated.View
            style={[
              styles.modalCard,
              modalSurfaceStyle,
              {
                opacity: profileModalEntrance,
                transform: [
                  {
                    scale: profileModalEntrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                  {
                    translateY: profileModalEntrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [10, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={styles.sectionTitle}>{accountDisplayName}</Text>
            <Text style={styles.cardHelper}>{accountIdentitySummary}</Text>

            <View style={styles.profileSummaryGrid}>
              <MetricCard label="Total Drives" value={`${drives.length}`} helper="logged sessions" />
              <MetricCard label="Achievements" value={`${visibleAchievementsUnlocked}`} helper="visible unlocked" />
              <MetricCard label="Saved Routes" value={`${savedRoutes.length}`} helper="saved collection" />
              <MetricCard label="Cloud" value={cloudStatusMetaLabel} helper="account sync" />
            </View>

            <View style={styles.profileActionRow}>
              <PremiumTouchable style={styles.settingsEntryButton} onPress={openSettings}>
                <Text style={styles.settingsEntryButtonText}>Settings</Text>
              </PremiumTouchable>
              <PremiumTouchable style={[styles.settingsDangerButton, styles.profileDangerButton]} onPress={handleSignOut}>
                <Text style={styles.settingsDangerButtonText}>Sign Out</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.endButton} onPress={() => setShowProfile(false)}>
                <Text style={styles.endButtonText}>Close</Text>
              </PremiumTouchable>
            </View>
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={showMainApp && showCustomRouteSave} transparent animationType="fade">
        <View style={styles.modalScrim}>
          <View style={[styles.modalCard, modalSurfaceStyle]}>
            <Text style={styles.sectionTitle}>Save Custom Route</Text>
            <Text style={styles.cardHelper}>
              Builder Drive recorded this path from your live location samples. Name it, add notes if you want, then save it into your route library.
            </Text>

            <View style={styles.homeWeeklyBreakdownRow}>
              <View style={styles.homeWeeklyBreakdownPill}>
                <Text style={styles.statPillLabel}>Distance</Text>
                <Text style={styles.homeWeeklyBreakdownValue}>{formatDistance(activeCustomRouteDistance, settings.units)}</Text>
              </View>
              <View style={styles.homeWeeklyBreakdownPill}>
                <Text style={styles.statPillLabel}>Duration</Text>
                <Text style={styles.homeWeeklyBreakdownValue}>{activeCustomRouteMinutes} min</Text>
              </View>
              <View style={styles.homeWeeklyBreakdownPill}>
                <Text style={styles.statPillLabel}>Points</Text>
                <Text style={styles.homeWeeklyBreakdownValue}>{activeCustomRecording?.points?.length || 0}</Text>
              </View>
            </View>

            <View style={styles.homeSearchBar}>
              <TextInput
                value={customRouteNameDraft}
                onChangeText={setCustomRouteNameDraft}
                placeholder="Name this route"
                placeholderTextColor="#7f8fad"
                style={styles.homeSearchInput}
                autoCorrect={false}
              />
            </View>
            <View style={[styles.homeSearchBar, { marginTop: 12 }]}>
              <TextInput
                value={customRouteNotesDraft}
                onChangeText={setCustomRouteNotesDraft}
                placeholder="Optional notes"
                placeholderTextColor="#7f8fad"
                style={[styles.homeSearchInput, { minHeight: 44 }]}
                multiline
              />
            </View>

            <View style={styles.profileActionRow}>
              <PremiumTouchable style={styles.settingsEntryButton} onPress={saveCustomRouteRecording}>
                <Text style={styles.settingsEntryButtonText}>Save Route</Text>
              </PremiumTouchable>
              <PremiumTouchable style={styles.endButton} onPress={discardCustomRouteRecording}>
                <Text style={styles.endButtonText}>Discard</Text>
              </PremiumTouchable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showMainApp && showSettings} transparent animationType="none" onRequestClose={closeSettings}>
        <View style={styles.modalScrim}>
          <Animated.View
            style={[
              styles.settingsModalCard,
              settingsModalSurfaceStyle,
              {
                opacity: settingsModalEntrance,
                transform: [
                  {
                    scale: settingsModalEntrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.97, 1],
                    }),
                  },
                  {
                    translateY: settingsModalEntrance.interpolate({
                      inputRange: [0, 1],
                      outputRange: [12, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.settingsTopBar}>
              <PremiumTouchable
                style={styles.settingsTopBarButton}
                onPress={closeSettings}
                pressScale={0.96}
              >
                <Text style={styles.settingsTopBarButtonText}>{isSettingsHome ? 'Close' : '‹ Back'}</Text>
              </PremiumTouchable>
              <View style={styles.settingsTopBarTitleWrap}>
                <Text style={styles.cardLabel}>{settingsHeaderEyebrow}</Text>
                <Text style={styles.settingsTopBarTitle}>{settingsHeaderTitle}</Text>
                <AnimatedSwapText
                  value={isSettingsHome ? cloudStatusMetaLabel : activeSettingsPageCard.detail}
                  style={styles.settingsTopBarStatus}
                />
              </View>
              {isSettingsHome ? (
                <View style={styles.settingsTopBarStatusBadge}>
                  <AnimatedSwapText value={cloudStatusModePillLabel} style={styles.settingsTopBarStatusBadgeText} />
                </View>
              ) : (
                <View style={styles.settingsTopBarStatusSpacer} />
              )}
            </View>
            <Animated.View
              style={[
                styles.settingsContentWrap,
                {
                  opacity: settingsContentEntrance,
                  transform: [
                    {
                      translateY: settingsContentEntrance.interpolate({
                        inputRange: [0, 1],
                        outputRange: [10, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {isSettingsHome ? (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.settingsScrollContent}>
                  <View style={[styles.settingsPageHeaderCard, styles.settingsHubHeaderCard, settingsSectionSurfaceStyle]}>
                    <Text style={[styles.cardLabel, { color: accentColor }]}>Control Center</Text>
                    <Text style={styles.settingsPageHeaderTitle}>Settings</Text>
                    <Text style={styles.settingsPageHeaderDetail}>{settingsPageMeta.home.helper}</Text>
                    <View style={styles.settingsPageHeaderMetaRow}>
                      <View style={styles.settingsPageHeaderMetaPill}>
                        <Text style={styles.statPillLabel}>Sync</Text>
                        <AnimatedSwapText value={cloudStatusMetaLabel} style={styles.settingsPageHeaderMetaValue} numberOfLines={1} />
                      </View>
                      <View style={styles.settingsPageHeaderMetaPill}>
                        <Text style={styles.statPillLabel}>Saving mode</Text>
                        <AnimatedSwapText value={cloudStatusModePillLabel} style={styles.settingsPageHeaderMetaValue} numberOfLines={1} />
                      </View>
                    </View>
                    <Text style={styles.settingsHubHint}>
                      Local first saves on this device first, then syncs to cloud quietly in the background.
                    </Text>
                  </View>

                  <View style={styles.settingsCategoryGrid}>
                    {settingsPageCards.map((card) => (
                      <PremiumTouchable
                        key={card.id}
                        style={[
                          styles.settingsCategoryCard,
                          {
                            borderColor: card.accent + '44',
                            shadowColor: card.accent,
                          },
                        ]}
                        onPress={() => openSettingsPage(card.id)}
                        pressScale={0.985}
                      >
                        <Text style={[styles.settingsCategoryEyebrow, { color: card.accent }]}>{card.eyebrow}</Text>
                        <Text style={styles.settingsCategoryTitle}>{card.title}</Text>
                        <Text style={styles.settingsCategoryDetail}>{card.detail}</Text>
                      </PremiumTouchable>
                    ))}
                  </View>
                </ScrollView>
              ) : (
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.settingsDetailScrollContent}>
                  <View style={[styles.settingsPageHeaderCard, styles.settingsDetailHeaderCard, settingsSectionSurfaceStyle]}>
                    <Text style={[styles.cardLabel, { color: activeSettingsPageCard.accent }]}>{activeSettingsPageCard.eyebrow}</Text>
                    <Text style={styles.settingsPageHeaderTitle}>{activeSettingsPageMeta.title}</Text>
                    <Text style={styles.settingsPageHeaderDetail}>{activeSettingsPageMeta.helper}</Text>
                    <View style={styles.settingsPageHeaderMetaRow}>
                      <View style={styles.settingsPageHeaderMetaPill}>
                        <Text style={styles.statPillLabel}>Focus</Text>
                        <Text style={styles.settingsPageHeaderMetaValue} numberOfLines={1}>{activeSettingsPageCard.detail}</Text>
                      </View>
                      <View style={styles.settingsPageHeaderMetaPill}>
                        <Text style={styles.statPillLabel}>Sync</Text>
                        <AnimatedSwapText value={cloudStatusMetaLabel} style={styles.settingsPageHeaderMetaValue} numberOfLines={1} />
                      </View>
                    </View>
                    {settingsPage === 'cloud' ? (
                      <Text style={styles.settingsHubHint}>
                        Local first means Builder Drive saves on this device immediately, then syncs your backup in the background.
                      </Text>
                    ) : null}
                  </View>

              {settingsPage === 'drive' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                  <Text style={styles.settingsSectionTitle}>Drive Mode</Text>
                  <Text style={styles.cardHelper}>
                    Keep drive mode deliberate, spacious, and readable once navigation starts.
                  </Text>
                  <SettingsCycleRow
                    label="Speedometer style"
                    helper="Tune the live speed personality across Explore and Drive Mode."
                    value={settings.speedometerStyle}
                    onPress={() => cyclePreference('speedometerStyle', ['performance', 'classic'])}
                    accent="#f59e0b"
                  />
                  <SettingsCycleRow
                    label="Telemetry density"
                    helper="Choose how much live telemetry appears while driving."
                    value={settings.telemetryDensity}
                    onPress={() => cyclePreference('telemetryDensity', ['minimal', 'standard', 'advanced'])}
                    accent="#10b981"
                  />
                  <SettingsSegmentRow
                    label="Bottom sheet default"
                    helper="Set how much of each drive sheet shows by default."
                    value={settings.bottomSheetDefaultHeight}
                    options={SETTINGS_SHEET_HEIGHT_OPTIONS}
                    onChange={(value) => updatePreferences((prev) => ({ ...prev, bottomSheetDefaultHeight: value }))}
                    accent="#60a5fa"
                  />
                  <SettingsSegmentRow
                    label="Dashboard density"
                    helper="Choose whether your driving UI feels compact or more relaxed."
                    value={settings.dashboardDensity}
                    options={SETTINGS_DENSITY_OPTIONS}
                    onChange={(value) => updatePreferences((prev) => ({ ...prev, dashboardDensity: value }))}
                    accent="#8b5cf6"
                  />
                  <SettingsToggleRow
                    label="Cinematic motion"
                    helper="Keep transitions smoother and more expressive while driving."
                    value={settings.cinematicMotion}
                    onToggle={() => toggleSetting('cinematicMotion')}
                    accent="#22d3ee"
                  />
                  <SettingsToggleRow
                    label="Minimal mode"
                    helper="Reduce supporting chrome and keep the cabin calmer."
                    value={settings.minimalMode}
                    onToggle={() => toggleSetting('minimalMode')}
                    accent="#94a3b8"
                  />
                </View>
              ) : null}

              {settingsPage === 'goals' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Driving Goals</Text>
                <Text style={styles.cardHelper}>
                  Set the targets that shape Builder Drive around your pace, routines, and route ambitions.
                </Text>
                <View style={styles.settingsInlineStatRow}>
                  <View style={styles.settingsInlineStatPill}>
                    <Text style={styles.statPillLabel}>Active goals</Text>
                    <Text style={styles.settingsInlineStatValue}>{settingsGoalProgressCount}/9</Text>
                  </View>
                  <View style={styles.settingsInlineStatPill}>
                    <Text style={styles.statPillLabel}>Weekly target</Text>
                    <Text style={styles.settingsInlineStatValue}>{getNumericSettingDisplayValue('weeklyGoalMiles', settings)}</Text>
                  </View>
                </View>
                <SettingsStepperRow
                  label="Weekly mileage"
                  helper="How far you want to drive each week."
                  value={getNumericSettingDisplayValue('weeklyGoalMiles', settings)}
                  onPress={() => openSettingsEditor({ key: 'weeklyGoalMiles', label: 'Weekly mileage target', helper: 'Type any value from 0 to 2000 and Builder Drive saves it instantly.', min: 0, max: 2000, step: 5, accent: '#f97316' })}
                  accent="#f97316"
                />
                <SettingsStepperRow
                  label="Monthly scenic routes"
                  helper="Target number of scenic routes to complete this month."
                  value={getNumericSettingDisplayValue('monthlyScenicRoutesGoal', settings)}
                  onPress={() => openSettingsEditor({ key: 'monthlyScenicRoutesGoal', label: 'Monthly scenic route goal', helper: 'Set how many curated routes you want to complete this month.', min: 0, max: 30, step: 1, accent: '#f59e0b' })}
                  accent="#f59e0b"
                />
                <SettingsStepperRow
                  label="Longest route goal"
                  helper="The kind of distance a great long-form drive should reach."
                  value={getNumericSettingDisplayValue('longestRouteGoalMiles', settings)}
                  onPress={() => openSettingsEditor({ key: 'longestRouteGoalMiles', label: 'Longest route goal', helper: 'Type any distance from 0 to 2000 for your stretch-route target.', min: 0, max: 2000, step: 5, accent: '#fb7185' })}
                  accent="#fb7185"
                />
                <SettingsStepperRow
                  label="Average speed goal"
                  helper="The cruising pace you want Builder Drive to watch for."
                  value={getNumericSettingDisplayValue('averageSpeedGoalMph', settings)}
                  onPress={() => openSettingsEditor({ key: 'averageSpeedGoalMph', label: 'Average speed goal', helper: 'Set the target average cruising speed for your ideal drive.', min: 15, max: 90, step: 1, accent: '#22d3ee' })}
                  accent="#22d3ee"
                />
                <SettingsStepperRow
                  label="Drive streak target"
                  helper="How many active days in a row feels like your rhythm."
                  value={getNumericSettingDisplayValue('driveStreakGoalDays', settings)}
                  onPress={() => openSettingsEditor({ key: 'driveStreakGoalDays', label: 'Drive streak target', helper: 'Choose the streak length that defines consistency for you.', min: 1, max: 60, step: 1, accent: '#a855f7' })}
                  accent="#a855f7"
                />
                <SettingsStepperRow
                  label="Fuel goal"
                  helper="Weekly fuel budget for longer scenic sessions."
                  value={getNumericSettingDisplayValue('fuelGoalGallons', settings)}
                  onPress={() => openSettingsEditor({ key: 'fuelGoalGallons', label: 'Fuel goal', helper: 'Set the weekly fuel target for your driving lifestyle.', min: 1, max: 80, step: 1, accent: '#22c55e' })}
                  accent="#22c55e"
                />
                <SettingsStepperRow
                  label="Time spent driving"
                  helper="Weekly hours you want to spend behind the wheel."
                  value={getNumericSettingDisplayValue('drivingTimeGoalHours', settings)}
                  onPress={() => openSettingsEditor({ key: 'drivingTimeGoalHours', label: 'Driving time goal', helper: 'Choose how many hours of driving you want each week.', min: 1, max: 40, step: 1, accent: '#38bdf8' })}
                  accent="#38bdf8"
                />
                <SettingsStepperRow
                  label="Achievement target"
                  helper="How many unlocks you want to chase in the near term."
                  value={getNumericSettingDisplayValue('achievementTargetCount', settings)}
                  onPress={() => openSettingsEditor({ key: 'achievementTargetCount', label: 'Achievement target', helper: 'Set how many visible achievements you want to unlock next.', min: 1, max: VISIBLE_ACHIEVEMENT_DEFINITIONS.length, step: 1, accent: '#c084fc' })}
                  accent="#c084fc"
                />
                <SettingsStepperRow
                  label="Discovery target"
                  helper="New destinations you want to uncover this month."
                  value={getNumericSettingDisplayValue('destinationDiscoveryGoal', settings)}
                  onPress={() => openSettingsEditor({ key: 'destinationDiscoveryGoal', label: 'Destination discovery target', helper: 'Choose how many new places you want to discover.', min: 1, max: 30, step: 1, accent: '#22c55e' })}
                  accent="#22c55e"
                />
                </View>
              ) : null}

              {settingsPage === 'routes' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Route Preferences</Text>
                <Text style={styles.cardHelper}>Shape how Builder Drive discovers roads, scenic mood, and practical stops around you.</Text>
                <SettingsSliderRow
                  label="Scenic priority"
                  helper="Bias route recommendations toward cinematic roads or direct movement."
                  value={settings.scenicPriority}
                  onChange={(value) => setSliderPreference('scenicPriority', value)}
                  formatDisplayValue={getScenicPriorityLabel}
                  displayValue={getScenicPriorityLabel(settings.scenicPriority)}
                  accent="#f59e0b"
                />
                <SettingsSliderRow
                  label="Fast roads vs back roads"
                  helper="Tune the route personality between direct highways and slower scenic roads."
                  value={settings.roadPreference}
                  onChange={(value) => setSliderPreference('roadPreference', value)}
                  formatDisplayValue={getRoadPreferenceLabel}
                  displayValue={getRoadPreferenceLabel(settings.roadPreference)}
                  accent="#60a5fa"
                />
                <SettingsToggleRow
                  label="Avoid highways"
                  helper="Keep route discovery focused away from major freeways when possible."
                  value={settings.avoidHighways}
                  onToggle={() => toggleSetting('avoidHighways')}
                  accent="#60a5fa"
                />
                <SettingsSliderRow
                  label="Elevation preference"
                  helper="Control how much vertical terrain Builder Drive favors."
                  value={settings.elevationPreference}
                  onChange={(value) => setSliderPreference('elevationPreference', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.elevationPreference)}
                  accent="#22c55e"
                />
                <SettingsSegmentRow
                  label="Landscape preference"
                  helper="Bias route suggestions toward the scenery you want more of."
                  value={settings.landscapePreference}
                  options={SETTINGS_LANDSCAPE_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, landscapePreference: value }))}
                  accent="#a855f7"
                />
                <SettingsSliderRow
                  label="Twisty road preference"
                  helper="Push toward technical curves or calmer sweepers."
                  value={settings.twistyRoadPreference}
                  onChange={(value) => setSliderPreference('twistyRoadPreference', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.twistyRoadPreference)}
                  accent="#ef4444"
                />
                <SettingsToggleRow
                  label="Gas stop suggestions"
                  helper="Surface fuel stops more proactively while planning or exploring."
                  value={settings.suggestGasStops}
                  onToggle={() => toggleSetting('suggestGasStops')}
                  accent="#22c55e"
                />
                <SettingsToggleRow
                  label="Coffee stop suggestions"
                  helper="Prioritize nearby cafes and quick break stops in discovery views."
                  value={settings.suggestCoffeeStops}
                  onToggle={() => toggleSetting('suggestCoffeeStops')}
                  accent="#f59e0b"
                />
                </View>
              ) : null}

              {settingsPage === 'telemetry' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Map / Telemetry</Text>
                <Text style={styles.cardHelper}>Keep the live cabin calm, but tuned to the level of data and guidance you actually want.</Text>
                <SettingsStepperRow
                  label="Route discovery distance"
                  helper="Control how far Builder Drive looks for nearby scenic routes in Explore."
                  value={getNumericSettingDisplayValue('routeDiscoveryRadiusMiles', settings)}
                  onPress={() =>
                    openSettingsEditor({
                      key: 'routeDiscoveryRadiusMiles',
                      label: 'Route discovery distance',
                      helper: 'Set how far Explore should look for nearby scenic routes around your current position.',
                      min: 5,
                      max: 250,
                      step: 5,
                      accent: '#60a5fa',
                    })
                  }
                  accent="#60a5fa"
                />
                <SettingsCycleRow
                  label="Map theme"
                  helper="Choose the map tone and contrast profile."
                  value={MAP_THEME_OPTIONS.find((option) => option.id === settings.mapTheme)?.label || formatPreferenceLabel(settings.mapTheme)}
                  onPress={() => cyclePreference('mapTheme', MAP_THEME_OPTIONS.map((option) => option.id))}
                  accent="#60a5fa"
                />
                <SettingsSegmentRow
                  label="Units"
                  helper="Switch distance and speed between imperial and metric."
                  value={settings.units}
                  options={[
                    { value: 'miles', label: 'Miles' },
                    { value: 'kilometers', label: 'Kilometers' },
                  ]}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, units: value }))}
                  accent="#22c55e"
                />
                <SettingsSegmentRow
                  label="Speed HUD position"
                  helper="Pin the live speed HUD to the corner that feels most natural."
                  value={settings.speedHudPosition}
                  options={SETTINGS_SPEED_HUD_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, speedHudPosition: value }))}
                  accent="#22d3ee"
                />
                <SettingsSegmentRow
                  label="Telemetry update interval"
                  helper="Control how quickly live telemetry refreshes while driving."
                  value={settings.telemetryUpdateIntervalSeconds}
                  options={SETTINGS_UPDATE_INTERVAL_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, telemetryUpdateIntervalSeconds: value }))}
                  accent="#22d3ee"
                />
                <SettingsSliderRow
                  label="Live averaging sensitivity"
                  helper="Smooth live readings more or let them react faster."
                  value={settings.liveAveragingSensitivity}
                  onChange={(value) => setSliderPreference('liveAveragingSensitivity', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.liveAveragingSensitivity)}
                  accent="#a855f7"
                />
                <SettingsSliderRow
                  label="Speed smoothing"
                  helper="Filter jitter more aggressively or keep readings raw and immediate."
                  value={settings.speedSmoothing}
                  onChange={(value) => setSliderPreference('speedSmoothing', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.speedSmoothing)}
                  accent="#38bdf8"
                />
                <SettingsSegmentRow
                  label="ETA refresh frequency"
                  helper="Choose how often route timing and guidance refresh in motion."
                  value={settings.etaRefreshSeconds}
                  options={SETTINGS_ETA_REFRESH_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, etaRefreshSeconds: value }))}
                  accent="#22c55e"
                />
                <SettingsCycleRow
                  label="Telemetry density"
                  helper="Choose how much live telemetry appears on map screens."
                  value={settings.telemetryDensity}
                  onPress={() => cyclePreference('telemetryDensity', ['minimal', 'standard', 'advanced'])}
                  accent="#10b981"
                />
                <SettingsCycleRow
                  label="Map follow mode"
                  helper="Choose heading-follow or north-up behavior."
                  value={settings.mapFollowMode}
                  onPress={() => cyclePreference('mapFollowMode', ['follow', 'north-up'])}
                  accent="#38bdf8"
                />
                <SettingsToggleRow
                  label="Route labels"
                  helper="Show integrated route labels directly on the map."
                  value={settings.routeLabels}
                  onToggle={() => toggleSetting('routeLabels')}
                  accent="#60a5fa"
                />
                <SettingsToggleRow
                  label="Active route pulse"
                  helper="Subtle pulse treatment for live route overlays."
                  value={settings.routePulse}
                  onToggle={() => toggleSetting('routePulse')}
                  accent="#38bdf8"
                />
                <SettingsToggleRow
                  label="Nearby route hints"
                  helper="Surface subtle route suggestions around your live map."
                  value={settings.showNearbyRouteHints}
                  onToggle={() => toggleSetting('showNearbyRouteHints')}
                  accent="#60a5fa"
                />
                <SettingsToggleRow
                  label="Points of interest"
                  helper="Show nearby practical and scenic markers directly on the map."
                  value={settings.showPois}
                  onToggle={() => toggleSetting('showPois')}
                  accent="#a855f7"
                />
                <SettingsCycleRow
                  label="POI categories"
                  helper="Choose whether Planner emphasizes scenic stops, practical stops, or everything."
                  value={POI_CATEGORY_MODES.find((mode) => mode.id === settings.poiCategoryMode)?.label || formatPreferenceLabel(settings.poiCategoryMode)}
                  onPress={() => cyclePreference('poiCategoryMode', POI_CATEGORY_MODES.map((mode) => mode.id))}
                  accent="#c084fc"
                />
                <SettingsCycleRow
                  label="Planner overlay"
                  helper="Set the visual intensity of route emphasis inside Planner."
                  value={settings.plannerOverlayIntensity}
                  onPress={() => cyclePreference('plannerOverlayIntensity', ['low', 'balanced', 'high'])}
                  accent="#22d3ee"
                />
                </View>
              ) : null}

              {settingsPage === 'appearance' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Appearance</Text>
                <Text style={styles.cardHelper}>Tune the visual mood of Builder Drive without turning it into a noisy dashboard.</Text>
                <SettingsSegmentRow
                  label="Theme mode"
                  helper="Choose between a darker night cabin and a brighter daylight treatment."
                  value={settings.themeMode}
                  options={SETTINGS_THEME_MODE_OPTIONS}
                  onChange={setThemeModePreference}
                  accent={accentColor}
                />
                <SettingsSwatchRow
                  label="Accent glow color"
                  helper="Choose the primary accent used for your premium highlights."
                  value={settings.accentGlowColor}
                  options={SETTINGS_ACCENT_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, accentGlowColor: value }))}
                />
                <SettingsSliderRow
                  label="Theme intensity"
                  helper="Dial the cabin toward darker restraint or more luminous contrast."
                  value={settings.themeIntensity}
                  onChange={(value) => setSliderPreference('themeIntensity', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.themeIntensity)}
                  accent={accentColor}
                />
                <SettingsSliderRow
                  label="Glass blur strength"
                  helper="Control how soft and layered Builder Drive surfaces feel."
                  value={settings.glassBlurStrength}
                  onChange={(value) => setSliderPreference('glassBlurStrength', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.glassBlurStrength)}
                  accent="#c084fc"
                />
                <SettingsSliderRow
                  label="Animation intensity"
                  helper="Make movement calmer or more expressive across sheets and panels."
                  value={settings.animationIntensity}
                  onChange={(value) => setSliderPreference('animationIntensity', value)}
                  formatDisplayValue={getIntensityLabel}
                  displayValue={getIntensityLabel(settings.animationIntensity)}
                  accent="#22d3ee"
                />
                <SettingsToggleRow
                  label="Signature glow"
                  helper={settings.signatureGlow ? 'Premium neon bloom with selective edge lighting.' : 'Balanced glow with a quieter cabin feel.'}
                  value={settings.signatureGlow}
                  onToggle={() => toggleSetting('signatureGlow')}
                  accent={accentColor}
                />
                <SettingsToggleRow
                  label="Minimal mode"
                  helper="Reduce extra supporting UI and keep the cabin more restrained."
                  value={settings.minimalMode}
                  onToggle={() => toggleSetting('minimalMode')}
                  accent="#94a3b8"
                />
                <SettingsSegmentRow
                  label="Dashboard density"
                  helper="Choose how compact or airy your dashboards should feel."
                  value={settings.dashboardDensity}
                  options={SETTINGS_DENSITY_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, dashboardDensity: value }))}
                  accent="#8b5cf6"
                />
                <SettingsSegmentRow
                  label="Bottom sheet default"
                  helper="Set how much of each sheet shows by default when it opens."
                  value={settings.bottomSheetDefaultHeight}
                  options={SETTINGS_SHEET_HEIGHT_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, bottomSheetDefaultHeight: value }))}
                  accent="#60a5fa"
                />
                <SettingsCycleRow
                  label="Dark style variant"
                  helper="Choose the black-first dashboard tone."
                  value={settings.darkModeVariant}
                  onPress={() => cyclePreference('darkModeVariant', ['midnight', 'graphite'])}
                  accent="#60a5fa"
                />
                <SettingsCycleRow
                  label="Scenic imagery"
                  helper="Control how much photography comes through on featured route surfaces."
                  value={formatPreferenceLabel(settings.scenicImageryIntensity)}
                  onPress={() => cyclePreference('scenicImageryIntensity', ['subtle', 'balanced', 'immersive'])}
                  accent="#f59e0b"
                />
                <SettingsToggleRow
                  label="Cinematic motion"
                  helper="Keeps dashboard transitions, fades, and soft pulses enabled."
                  value={settings.cinematicMotion}
                  onToggle={() => toggleSetting('cinematicMotion')}
                  accent="#22d3ee"
                />
                </View>
              ) : null}

              {settingsPage === 'account' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Account</Text>
                <Text style={styles.cardHelper}>
                  Account identity, branding presentation, and communication preferences all sync with your Builder Drive profile.
                </Text>
                <View style={styles.settingsAccountIdentityCard}>
                  <View style={styles.settingsAccountIdentityTopRow}>
                    <View style={styles.settingsAvatarShell}>
                      {profileImageUri ? (
                        <ImageBackground source={{ uri: profileImageUri }} style={styles.settingsAvatarImage} imageStyle={styles.settingsAvatarImageSource} />
                      ) : (
                        <Text style={styles.settingsAvatarText}>{profileBadgeLabel}</Text>
                      )}
                    </View>
                    <View style={styles.settingsAccountIdentityTextWrap}>
                      <Text style={styles.settingsAccountIdentityTitle}>{accountDisplayName}</Text>
                      <Text style={styles.settingsAccountIdentityMeta} numberOfLines={1}>
                        {authUser?.email || 'Signed in session'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.settingsInlineInputShell}>
                    <TextInput
                      value={settings.profileImageUri}
                      onChangeText={(text) => updatePreferences((prev) => ({ ...prev, profileImageUri: text }))}
                      placeholder="Optional profile image URL"
                      placeholderTextColor="#7f8fad"
                      style={styles.settingsInlineInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </View>
                <View style={styles.settingsAccountMetaRow}>
                  <View style={styles.settingsAccountMetaPill}>
                    <Text style={styles.statPillLabel}>Email</Text>
                    <Text style={styles.settingsAccountMetaText} numberOfLines={1}>{authUser?.email || 'Signed in session'}</Text>
                  </View>
                  <View style={styles.settingsAccountMetaPill}>
                    <Text style={styles.statPillLabel}>Sync</Text>
                    <AnimatedSwapText value={cloudStatusMetaLabel} style={styles.settingsAccountMetaText} numberOfLines={1} />
                  </View>
                </View>
                <View style={styles.settingsAccountSyncRow}>
                  <AnimatedSwapText value={cloudStatusHelperText} style={styles.settingsAccountSyncHelper} numberOfLines={2} />
                  <View style={styles.settingsAccountSyncActionSlot}>
                    {cloudStatusShowRetry ? (
                      <PremiumTouchable style={styles.settingsEntryButton} onPress={retryCloudSyncNow}>
                        <Text style={styles.settingsEntryButtonText}>Retry Sync</Text>
                      </PremiumTouchable>
                    ) : null}
                  </View>
                </View>
                <SettingsToggleRow
                  label="Display initials"
                  helper="Show your initials on Builder Drive profile badges."
                  value={settings.showDisplayInitials}
                  onToggle={() => toggleSetting('showDisplayInitials')}
                  accent="#60a5fa"
                />
                <SettingsToggleRow
                  label="Creator branding"
                  helper="Show the crafted-by Brady McKeever signature in branded moments."
                  value={settings.showCreatorBranding}
                  onToggle={() => toggleSetting('showCreatorBranding')}
                  accent="#a855f7"
                />
                <SettingsCycleRow
                  label="Greeting style"
                  helper="Adjust the tone of home messaging."
                  value={settings.greetingStyle}
                  onPress={() => cyclePreference('greetingStyle', ['friendly', 'minimal', 'motivational'])}
                  accent="#a855f7"
                />
                <SettingsSegmentRow
                  label="Confirmation email preferences"
                  helper="Set how much account email context Builder Drive should prefer."
                  value={settings.confirmationEmailPreference}
                  options={SETTINGS_CONFIRMATION_EMAIL_OPTIONS}
                  onChange={(value) => updatePreferences((prev) => ({ ...prev, confirmationEmailPreference: value }))}
                  accent="#22c55e"
                />
                <SettingsToggleRow
                  label="Drive reminders"
                  helper="Preview sunrise, night, and featured route prompts."
                  value={settings.notifications}
                  onToggle={() => toggleSetting('notifications')}
                  accent="#a855f7"
                />
                <SettingsToggleRow
                  label="Achievement alerts"
                  helper="Celebrate milestone unlocks and progress thresholds."
                  value={settings.achievementAlerts}
                  onToggle={() => toggleSetting('achievementAlerts')}
                  accent="#ec4899"
                />
                <PremiumTouchable style={styles.settingsDangerButton} onPress={handleSignOut}>
                  <Text style={styles.settingsDangerButtonText}>Sign Out</Text>
                </PremiumTouchable>
                </View>
              ) : null}

              {settingsPage === 'cloud' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Cloud & Data</Text>
                <Text style={styles.cardHelper}>Make sync trustworthy, understand backup status, and control local data intentionally.</Text>
                <View style={styles.settingsInlineStatRow}>
                  <View style={styles.settingsInlineStatPill}>
                    <Text style={styles.statPillLabel}>Cloud</Text>
                    <AnimatedSwapText value={cloudStatusLabel} style={styles.settingsInlineStatValue} />
                  </View>
                  <View style={styles.settingsInlineStatPill}>
                    <Text style={styles.statPillLabel}>Restore</Text>
                    <Text style={styles.settingsInlineStatValue}>{formatPreferenceLabel(syncMetadata.lastRestoreSource || 'none')}</Text>
                  </View>
                </View>
                <View style={styles.settingsAccountSyncRow}>
                  <AnimatedSwapText value={cloudStatusHelperText} style={styles.settingsAccountSyncHelper} numberOfLines={3} />
                  <View style={styles.settingsAccountSyncActionSlot}>
                    {cloudStatusShowRetry || !hasReliableCloudBackup ? (
                      <PremiumTouchable style={styles.settingsEntryButton} onPress={retryCloudSyncNow}>
                        <Text style={styles.settingsEntryButtonText}>{cloudStatusShowRetry ? 'Retry Sync' : 'Back Up Now'}</Text>
                      </PremiumTouchable>
                    ) : null}
                  </View>
                </View>
                <SettingsCycleRow
                  label="Default landing tab"
                  helper="Choose the first tab shown after launch."
                  value={formatPreferenceLabel(settings.defaultLandingTab)}
                  onPress={() => cyclePreference('defaultLandingTab', TAB_SCREENS)}
                  accent="#8b5cf6"
                />
                <SettingsToggleRow
                  label="Demo mode"
                  helper="Load a seeded preview profile intentionally when you need it."
                  value={settings.demoMode}
                  onToggle={toggleDemoMode}
                  accent="#a855f7"
                />
                <PremiumTouchable style={styles.settingsDangerButton} onPress={openResetProgressConfirm}>
                  <Text style={styles.settingsDangerButtonText}>Reset Progress</Text>
                </PremiumTouchable>
                </View>
              ) : null}

              {settingsPage === 'about' ? (
                <View style={[styles.settingsSectionCard, settingsSectionSurfaceStyle]}>
                <Text style={styles.settingsSectionTitle}>Advanced / About</Text>
                <View style={styles.settingsAboutHero}>
                  <Text style={styles.cardLabel}>{BRAND_PRODUCT_NAME}</Text>
                  <Text style={styles.settingsAboutTitle}>{BRAND_PRODUCT_NAME}</Text>
                  {showCreatorBranding ? <Text style={styles.settingsAboutCreator}>{BRAND_SIGNATURE}</Text> : null}
                  <Text style={styles.settingsAboutVersion}>Version {APP_VERSION}</Text>
                </View>

                <View style={styles.settingsAboutPillRow}>
                  <View style={styles.settingsAboutPill}>
                    <Text style={styles.settingsAboutPillLabel}>Website</Text>
                    <Text style={styles.settingsAboutPillValue}>Coming soon</Text>
                  </View>
                  <View style={styles.settingsAboutPill}>
                    <Text style={styles.settingsAboutPillLabel}>Support</Text>
                    <Text style={styles.settingsAboutPillValue}>Placeholder</Text>
                  </View>
                  <View style={styles.settingsAboutPill}>
                    <Text style={styles.settingsAboutPillLabel}>Socials</Text>
                    <Text style={styles.settingsAboutPillValue}>Placeholder</Text>
                  </View>
                </View>

                <View style={styles.settingsAboutPillRow}>
                  <View style={styles.settingsAboutPill}>
                    <Text style={styles.settingsAboutPillLabel}>Privacy</Text>
                    <Text style={styles.settingsAboutPillValue}>Placeholder</Text>
                  </View>
                  <View style={styles.settingsAboutPill}>
                    <Text style={styles.settingsAboutPillLabel}>Legal</Text>
                    <Text style={styles.settingsAboutPillValue}>Placeholder</Text>
                  </View>
                </View>

                <Text style={styles.settingsAboutCredits}>
                  Maps and directions powered by Mapbox. Authentication, cloud sync, and user data powered by Supabase.
                </Text>
                </View>
              ) : null}
                </ScrollView>
              )}
            </Animated.View>
            {settingsEditor ? (
              <View style={styles.settingsEditorOverlay}>
                <PremiumTouchable
                  style={styles.settingsEditorBackdropPressable}
                  onPress={closeSettingsEditor}
                  pressScale={1}
                  pressOpacity={1}
                />
                <View style={[styles.settingsEditorModalCard, modalSurfaceStyle]}>
                  <Text style={styles.cardLabel}>Numeric Value</Text>
                  <Text style={styles.sectionTitle}>{settingsEditor?.label || 'Edit setting'}</Text>
                  {settingsEditor?.helper ? <Text style={styles.cardHelper}>{settingsEditor.helper}</Text> : null}

                  <View style={styles.settingsEditorMetaRow}>
                    <View style={styles.settingsEditorMetaPill}>
                      <Text style={styles.statPillLabel}>Range</Text>
                      <Text style={styles.settingsEditorMetaValue}>
                        {settingsEditor.min} to {settingsEditor.max}
                      </Text>
                    </View>
                    <View style={styles.settingsEditorMetaPill}>
                      <Text style={styles.statPillLabel}>Unit</Text>
                      <Text style={styles.settingsEditorMetaValue}>{settingsEditor.unitLabel || 'value'}</Text>
                    </View>
                    <View style={styles.settingsEditorMetaPill}>
                      <Text style={styles.statPillLabel}>Save</Text>
                      <Text style={styles.settingsEditorMetaValue}>Instant</Text>
                    </View>
                  </View>

                  <View style={styles.settingsEditorInputShell}>
                    <TextInput
                      value={settingsEditorDraft}
                      onChangeText={handleSettingsEditorDraftChange}
                      onSubmitEditing={applySettingsEditor}
                      onEndEditing={() => {
                        if (`${settingsEditorDraft}`.trim().length > 0) {
                          commitSettingsEditorValue(settingsEditorDraft);
                        }
                      }}
                      placeholder="Enter a value"
                      placeholderTextColor="#7f8fad"
                      style={styles.settingsEditorInput}
                      keyboardType={settingsEditor?.keyboardType || 'number-pad'}
                      inputMode={settingsEditor?.keyboardType === 'decimal-pad' ? 'decimal' : 'numeric'}
                      autoCorrect={false}
                      autoCapitalize="none"
                      returnKeyType="done"
                      selectTextOnFocus
                      autoFocus
                    />
                  </View>

                  <View style={styles.settingsEditorPresetRow}>
                    {settingsEditorQuickValues.map((value) => {
                      const active = Number(settingsEditorDraft) === value;
                      return (
                        <PremiumTouchable
                          key={`settings-editor-preset-${value}`}
                          style={[styles.settingsEditorPresetChip, active && styles.settingsEditorPresetChipActive]}
                          onPress={() => commitSettingsEditorValue(value)}
                        >
                          <Text style={[styles.settingsEditorPresetText, active && styles.settingsEditorPresetTextActive]}>{value}</Text>
                        </PremiumTouchable>
                      );
                    })}
                  </View>

                  <View style={styles.settingsEditorStepperRow}>
                    <PremiumTouchable style={styles.settingsEditorStepperButton} onPress={() => nudgeSettingsEditorDraft(-1)}>
                      <Text style={styles.settingsStepperButtonText}>-{settingsEditor.step || 1}</Text>
                    </PremiumTouchable>
                    <PremiumTouchable style={styles.settingsEditorStepperButton} onPress={() => nudgeSettingsEditorDraft(1)}>
                      <Text style={styles.settingsStepperButtonText}>+{settingsEditor.step || 1}</Text>
                    </PremiumTouchable>
                  </View>

                  <View style={[styles.profileActionRow, styles.settingsEditorActionRow]}>
                    <PremiumTouchable style={styles.settingsEntryButton} onPress={closeSettingsEditor}>
                      <Text style={styles.settingsEntryButtonText}>Cancel</Text>
                    </PremiumTouchable>
                    <PremiumTouchable style={[styles.settingsEntryButton, styles.settingsEditorApplyButton]} onPress={applySettingsEditor}>
                      <Text style={styles.settingsEntryButtonText}>Save</Text>
                    </PremiumTouchable>
                  </View>
                </View>
              </View>
            ) : null}
          </Animated.View>
        </View>
      </Modal>

      <Modal visible={showMainApp && showResetProgressConfirm} transparent animationType="fade">
        <View style={styles.modalScrim}>
          <View style={[styles.resetProgressModalCard, modalSurfaceStyle]}>
            <Text style={styles.cardLabel}>Destructive Action</Text>
            <Text style={styles.sectionTitle}>Reset Builder Drive Progress?</Text>
            <Text style={styles.cardHelper}>
              This permanently deletes local driving data. If cloud backup is unavailable, this cannot be recovered.
            </Text>

            <View style={styles.resetProgressWarningList}>
              <Text style={styles.resetProgressWarningItem}>History and completed drives</Text>
              <Text style={styles.resetProgressWarningItem}>Achievements and unlock progress</Text>
              <Text style={styles.resetProgressWarningItem}>Saved routes and favorites</Text>
              <Text style={styles.resetProgressWarningItem}>Route progression and milestones</Text>
              <Text style={styles.resetProgressWarningItem}>Goals, preferences, and telemetry profile</Text>
            </View>

            <Text style={styles.resetProgressConfirmLabel}>Type RESET to confirm</Text>
            <TextInput
              value={resetProgressConfirmationText}
              onChangeText={setResetProgressConfirmationText}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="RESET"
              placeholderTextColor="#7f8fad"
              style={styles.resetProgressConfirmInput}
            />

            <View style={styles.profileActionRow}>
              <PremiumTouchable style={styles.settingsEntryButton} onPress={closeResetProgressConfirm}>
                <Text style={styles.settingsEntryButtonText}>Cancel</Text>
              </PremiumTouchable>
              <PremiumTouchable
                style={[
                  styles.settingsDangerButton,
                  styles.resetProgressDangerButton,
                  resetProgressConfirmationText.trim().toUpperCase() !== 'RESET' && styles.resetProgressDangerButtonDisabled,
                ]}
                onPress={confirmResetProgress}
                disabled={resetProgressConfirmationText.trim().toUpperCase() !== 'RESET'}
              >
                <Text style={styles.settingsDangerButtonText}>Delete Everything</Text>
              </PremiumTouchable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showMainApp && Boolean(activeSecretAchievementReveal)} transparent animationType="fade">
        <View style={styles.modalScrim}>
          {activeSecretAchievementReveal ? (
            <View style={[styles.secretAchievementRevealCard, modalSurfaceStyle]}>
              <RewardGradientFrame colors={activeSecretAchievementReveal.accent} radius={30} strokeOpacity={0.34} fillOpacity={0.04} />
              <RewardGradientBand colors={activeSecretAchievementReveal.accent} style={styles.rewardHeroAccentBand} />
              <Text style={styles.secretAchievementRevealEyebrow}>Secret Achievement</Text>
              <Text style={styles.secretAchievementRevealTitle}>{activeSecretAchievementReveal.name}</Text>
              <Text style={styles.secretAchievementRevealGoal}>{activeSecretAchievementReveal.goal}</Text>

              <View style={styles.secretAchievementRevealMetaRow}>
                <View style={styles.secretAchievementRevealPill}>
                  <Text style={styles.statPillLabel}>Category</Text>
                  <Text style={styles.secretAchievementRevealPillValue}>{activeSecretAchievementReveal.category}</Text>
                </View>
                <View style={styles.secretAchievementRevealPill}>
                  <Text style={styles.statPillLabel}>Archive</Text>
                  <Text style={styles.secretAchievementRevealPillValue}>Now revealed</Text>
                </View>
              </View>

              <Text style={styles.secretAchievementRevealHelper}>
                This hidden milestone is now permanently added to your archive and recent unlock history.
              </Text>

              <PremiumTouchable style={styles.secretAchievementRevealButton} onPress={dismissSecretAchievementReveal}>
                <Text style={styles.secretAchievementRevealButtonText}>Add to Archive</Text>
              </PremiumTouchable>
            </View>
          ) : null}
        </View>
      </Modal>

      <Modal visible={showMainApp && Boolean(driveCompletionSummary)} transparent animationType="none">
        <Animated.View style={[styles.modalScrim, styles.driveCompletionScrim, driveCompletionBackdropStyle]}>
          {driveCompletionSummary ? (
            <Animated.View style={[styles.driveCompletionModalCard, driveCompletionPanelStyle]}>
              {driveCompletionSummary.heroImage ? (
                <ImageBackground
                  source={{ uri: driveCompletionSummary.heroImage }}
                  style={styles.driveCompletionHero}
                  imageStyle={styles.driveCompletionHeroImage}
                >
                  <View style={styles.driveCompletionHeroOverlay} />
                  <GlideInView style={styles.driveCompletionHeroContent} motionKey={driveCompletionSummary.drive.id} translateFrom={10}>
                    <Text style={styles.driveCompletionEyebrow}>Drive Complete</Text>
                    <Text style={styles.driveCompletionTitle} numberOfLines={1}>
                      {driveCompletionSummary.route?.name || driveCompletionSummary.drive.routeName || 'Builder Drive session'}
                    </Text>
                    <Text style={styles.driveCompletionMeta} numberOfLines={1}>
                      {driveCompletionSummary.drive.tripType === 'destination'
                        ? driveCompletionSummary.drive.destinationName || 'Destination arrived'
                        : driveCompletionSummary.route?.region || 'Scenic route complete'}
                    </Text>
                  </GlideInView>
                </ImageBackground>
              ) : (
                <RouteScenicArtwork
                  route={driveCompletionSummary.route || favoriteRoute}
                  style={styles.driveCompletionHero}
                  contentContainerStyle={styles.driveCompletionHeroContent}
                >
                  <GlideInView motionKey={driveCompletionSummary.drive.id} translateFrom={10}>
                    <Text style={styles.driveCompletionEyebrow}>Drive Complete</Text>
                    <Text style={styles.driveCompletionTitle} numberOfLines={1}>
                      {driveCompletionSummary.route?.name || driveCompletionSummary.drive.routeName || 'Builder Drive session'}
                    </Text>
                    <Text style={styles.driveCompletionMeta} numberOfLines={1}>
                      {driveCompletionSummary.drive.tripType === 'destination'
                        ? driveCompletionSummary.drive.destinationName || 'Destination arrived'
                        : driveCompletionSummary.route?.region || 'Scenic route complete'}
                    </Text>
                  </GlideInView>
                </RouteScenicArtwork>
              )}

              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.driveCompletionScrollContent}>
                <GlideInView style={styles.driveCompletionStatRow} delay={80} motionKey={`${driveCompletionSummary.drive.id}-stats`}>
                  <View style={styles.driveCompletionStatCard}>
                    <Text style={styles.statPillLabel}>Miles</Text>
                    <AnimatedCountText
                      value={driveCompletionSummary.drive.miles}
                      formatter={(nextValue) => formatDistance(nextValue, settings.units)}
                      style={styles.driveCompletionStatValue}
                    />
                  </View>
                  <View style={styles.driveCompletionStatCard}>
                    <Text style={styles.statPillLabel}>Avg speed</Text>
                    <AnimatedCountText
                      value={driveCompletionSummary.drive.averageSpeedMph || 0}
                      formatter={(nextValue) => formatSpeed(nextValue, settings.units)}
                      style={styles.driveCompletionStatValue}
                    />
                  </View>
                  <View style={styles.driveCompletionStatCard}>
                    <Text style={styles.statPillLabel}>Scenic score</Text>
                    <AnimatedCountText
                      value={driveCompletionSummary.scenicScore}
                      formatter={(nextValue) => `${Math.round(nextValue)}`}
                      style={styles.driveCompletionStatValue}
                    />
                  </View>
                </GlideInView>

                <GlideInView style={styles.driveCompletionRewardCard} delay={150} motionKey={`${driveCompletionSummary.drive.id}-progress`}>
                  <View style={styles.driveCompletionRewardHeader}>
                    <Text style={styles.cardLabel}>Progression</Text>
                    <AnimatedCountText
                      value={driveCompletionSummary.xpEarned}
                      formatter={(nextValue) => `+${Math.round(nextValue)} XP`}
                      style={styles.driveCompletionRewardAccent}
                    />
                  </View>
                  <View style={styles.driveCompletionLevelRow}>
                    <View>
                      <Text style={styles.driveCompletionLevelValue}>Level {driveCompletionSummary.currentLevel.level}</Text>
                      <Text style={styles.driveCompletionLevelMeta}>
                        {driveCompletionSummary.currentLevel.currentLevelExperience}/{driveCompletionSummary.currentLevel.experiencePerLevel} XP this level
                      </Text>
                    </View>
                    <View style={styles.driveCompletionMiniPill}>
                      <Text style={styles.driveCompletionMiniPillText}>
                        {driveCompletionSummary.currentLevel.level > driveCompletionSummary.previousLevel.level ? 'Level Up' : 'Progress'}
                      </Text>
                    </View>
                  </View>
                  <AnimatedProgressBar
                    progress={driveCompletionSummary.currentLevel.progressRatio}
                    trackStyle={styles.driveCompletionProgressTrack}
                    fillStyle={styles.driveCompletionProgressFill}
                    gradientColors={['#38bdf8', '#a855f7']}
                  />
                  <View style={styles.driveCompletionRewardGrid}>
                    <View style={styles.driveCompletionMetricPill}>
                      <Text style={styles.statPillLabel}>Streak</Text>
                      <Text style={styles.driveCompletionMetricValue}>
                        {driveCompletionSummary.currentStreak} day{driveCompletionSummary.currentStreak === 1 ? '' : 's'}
                      </Text>
                    </View>
                    <View style={styles.driveCompletionMetricPill}>
                      <Text style={styles.statPillLabel}>Weekly score</Text>
                      <Text style={styles.driveCompletionMetricValue}>{driveCompletionSummary.weeklyScore}</Text>
                    </View>
                    <View style={styles.driveCompletionMetricPill}>
                      <Text style={styles.statPillLabel}>Momentum</Text>
                      <Text style={styles.driveCompletionMetricValue}>
                        {driveCompletionSummary.streakDelta > 0 ? `+${driveCompletionSummary.streakDelta} streak` : `${driveCompletionSummary.weeklyScoreDelta >= 0 ? '+' : ''}${driveCompletionSummary.weeklyScoreDelta} score`}
                      </Text>
                    </View>
                  </View>
                </GlideInView>

                <GlideInView style={styles.driveCompletionRewardCard} delay={220} motionKey={`${driveCompletionSummary.drive.id}-unlocks`}>
                  <View style={styles.driveCompletionRewardHeader}>
                    <Text style={styles.cardLabel}>Unlocks</Text>
                    <Text style={styles.driveCompletionRewardAccent}>
                      {driveCompletionSummary.unlockedAchievements.length + (driveCompletionSummary.unlockedSecretAchievements?.length || 0) + (driveCompletionSummary.unlockedRouteLanes?.length || 0) > 0
                        ? `${driveCompletionSummary.unlockedAchievements.length + (driveCompletionSummary.unlockedSecretAchievements?.length || 0) + (driveCompletionSummary.unlockedRouteLanes?.length || 0)} new`
                        : 'Keep pushing'}
                    </Text>
                  </View>
                  {driveCompletionSummary.unlockedAchievements.length > 0 || (driveCompletionSummary.unlockedSecretAchievements?.length || 0) > 0 || (driveCompletionSummary.unlockedRouteLanes?.length || 0) > 0 ? (
                    <View style={styles.driveCompletionAchievementStack}>
                      {(driveCompletionSummary.unlockedRouteLanes || []).slice(0, 2).map((lane, index) => (
                        <GlideInView
                          key={`completion-route-unlock-${lane.id}`}
                          delay={240 + index * 42}
                          motionKey={`${driveCompletionSummary.drive.id}-route-${lane.id}`}
                          style={[styles.driveCompletionAchievementPill, { borderColor: lane.accent + '55' }]}
                        >
                          <Text style={[styles.driveCompletionAchievementName, { color: lane.accent }]}>{lane.title}</Text>
                          <Text style={styles.driveCompletionAchievementMeta}>{lane.helperUnlocked}</Text>
                        </GlideInView>
                      ))}
                      {driveCompletionSummary.unlockedAchievements.slice(0, 3).map((achievement, index) => (
                        <GlideInView
                          key={`completion-achievement-${achievement.id}`}
                          delay={320 + index * 48}
                          motionKey={`${driveCompletionSummary.drive.id}-${achievement.id}`}
                          style={[styles.driveCompletionAchievementPill, { borderColor: achievement.accent + '55' }]}
                        >
                          <Text style={[styles.driveCompletionAchievementName, { color: achievement.accent }]}>{achievement.name}</Text>
                          <Text style={styles.driveCompletionAchievementMeta}>{achievement.goal}</Text>
                        </GlideInView>
                      ))}
                      {(driveCompletionSummary.unlockedSecretAchievements || []).slice(0, 1).map((achievement, index) => (
                        <GlideInView
                          key={`completion-secret-achievement-${achievement.id}`}
                          delay={420 + index * 48}
                          motionKey={`${driveCompletionSummary.drive.id}-secret-${achievement.id}`}
                          style={[styles.driveCompletionAchievementPill, { borderColor: achievement.accent + '55' }]}
                        >
                          <Text style={[styles.driveCompletionAchievementName, { color: achievement.accent }]}>Secret Achievement</Text>
                          <Text style={styles.driveCompletionAchievementMeta}>A hidden milestone was discovered and added to your archive.</Text>
                        </GlideInView>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.driveCompletionRewardHelper}>
                      No new unlocks this run, but the archive moved forward. The next lane is already filling in.
                    </Text>
                  )}
                </GlideInView>

                <GlideInView style={styles.driveCompletionRewardCard} delay={290} motionKey={`${driveCompletionSummary.drive.id}-summary`}>
                  <View style={styles.driveCompletionRewardHeader}>
                    <Text style={styles.cardLabel}>Session Summary</Text>
                    <Text style={styles.driveCompletionRewardAccent}>{driveCompletionSummary.drive.timeOfDay}</Text>
                  </View>
                  <Text style={styles.driveCompletionRewardHelper}>
                    {driveCompletionSummary.drive.tripType === 'destination'
                      ? `${driveCompletionSummary.drive.destinationName || 'Destination'} was completed with live Builder Drive guidance and refined telemetry.`
                      : `${driveCompletionSummary.route?.recommendation || 'A premium scenic route'} closed with clean telemetry, synced history, and route progression.`}
                  </Text>
                </GlideInView>

                <PremiumTouchable style={styles.endButtonLarge} onPress={dismissDriveCompletion}>
                  <Text style={styles.endButtonText}>Back to Dashboard</Text>
                </PremiumTouchable>
              </ScrollView>
            </Animated.View>
          ) : null}
        </Animated.View>
      </Modal>

      {showMainApp && toastState ? (
        <Animated.View pointerEvents="none" style={[styles.floatingToastWrap, toastAnimatedStyle]}>
          <View style={[styles.floatingToastCard, { borderColor: toastState.accent + '55', shadowColor: toastState.accent }]}>
            <Text style={[styles.floatingToastTitle, { color: toastState.accent }]}>{toastState.title}</Text>
            <Text style={styles.floatingToastMessage} numberOfLines={2}>{toastState.message}</Text>
          </View>
        </Animated.View>
      ) : null}

      {showSplash ? (
        <Animated.View style={[styles.splashOverlay, { opacity: splashOpacity }]}>
          <View style={styles.splashImageStage}>
            <RouteScenicArtwork route={currentSplashScene} style={styles.splashImage}>
              <View />
            </RouteScenicArtwork>
            {incomingSplashScene ? (
              <Animated.View style={[styles.splashImageLayer, splashIncomingStyle]}>
                <RouteScenicArtwork route={incomingSplashScene} style={styles.splashImage}>
                  <View />
                </RouteScenicArtwork>
              </Animated.View>
            ) : null}
            <View style={styles.splashImageOverlay} />
            <Animated.View style={[styles.splashGlowOrbPrimary, splashGlowStyle]} />
            <Animated.View style={[styles.splashGlowOrbSecondary, splashGlowStyle]} />

            <Animated.View style={[styles.splashContentWrap, splashContentStyle]}>
              <Text style={styles.splashEyebrow}>{BRAND_PRODUCT_NAME.toUpperCase()}</Text>
              <Text style={styles.splashTitle}>{BRAND_PRODUCT_NAME}</Text>
              <Text style={styles.splashSubtitle}>
                {selectedDestination?.name
                  ? `Preparing navigation to ${selectedDestination.name}.`
                  : activeRouteDisplay?.name
                    ? `Loading ${activeRouteDisplay.name} with live telemetry and cinematic route guidance.`
                    : 'Scenic navigation, real-time telemetry, and route intelligence are coming online.'}
              </Text>
              <Text style={styles.splashSceneLine}>
                {selectedDestination?.name
                  ? `Destination ready • ${selectedDestination.name}`
                  : `${currentSplashScene.title} • ${currentSplashScene.subtitle}`}
              </Text>
              {showCreatorBranding ? <Text style={styles.splashBrandSignature}>{BRAND_SIGNATURE}</Text> : null}
            </Animated.View>

            <View style={styles.splashBottomBarTrack}>
              <Animated.View style={[styles.splashBottomBarFill, { width: splashBootWidth }]} />
            </View>
          </View>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#040507',
  },
  scrollContent: {
    padding: 22,
    paddingBottom: 48,
  },
  refinedScreenContent: {
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 64,
  },
  mapScrollContent: {
    paddingHorizontal: 0,
    paddingTop: 10,
    paddingBottom: 18,
  },
  authScreen: {
    flex: 1,
    backgroundColor: '#020304',
    overflow: 'hidden',
  },
  authAmbientGlowPrimary: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 999,
    top: 64,
    right: -66,
    backgroundColor: 'rgba(75, 136, 255, 0.09)',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 42,
  },
  authAmbientGlowSecondary: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 999,
    bottom: 64,
    left: -54,
    backgroundColor: 'rgba(168, 85, 247, 0.08)',
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 34,
  },
  authScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 26,
    paddingVertical: 54,
  },
  authHeroCard: {
    marginBottom: 22,
  },
  authTitle: {
    color: '#f8fbff',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  authSubtitle: {
    color: '#a6b1c3',
    fontSize: 15,
    lineHeight: 24,
    marginTop: 12,
  },
  authCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.72)',
    borderRadius: 34,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.2,
    shadowRadius: 34,
    elevation: 8,
  },
  authModeRow: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  authModeChip: {
    flex: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    marginRight: 8,
    alignItems: 'center',
  },
  authModeChipLast: {
    marginRight: 0,
  },
  authModeChipActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(96, 165, 250, 0.24)',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
  authModeChipText: {
    color: '#91a0b7',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  authModeChipTextActive: {
    color: '#f8fbff',
  },
  authFieldGroup: {
    marginBottom: 14,
  },
  authFieldLabel: {
    color: '#8793a6',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  authInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 16,
    paddingVertical: 15,
    color: '#f8fbff',
    fontSize: 15,
  },
  authErrorText: {
    color: '#fda4af',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  authMessageText: {
    color: '#93c5fd',
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  authConfirmationBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(103, 232, 249, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: 18,
  },
  authConfirmationBadgeText: {
    color: '#dff7ff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  authConfirmationTitle: {
    color: '#f8fbff',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  authConfirmationBody: {
    color: '#9ca9d6',
    fontSize: 14,
    marginTop: 12,
  },
  authConfirmationEmail: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '700',
    marginTop: 10,
  },
  authConfirmationHelper: {
    color: '#9ca9d6',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
    marginBottom: 16,
  },
  authPrimaryButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.24)',
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
  },
  authPrimaryButtonText: {
    color: '#f8fbff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  authSecondaryButton: {
    marginTop: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authSecondaryButtonText: {
    color: '#dbeafe',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  authFootnote: {
    marginTop: 14,
    color: '#7f8fad',
    fontSize: 12,
    lineHeight: 18,
  },
  authBrandLine: {
    color: '#93a1b8',
    fontSize: 12,
    marginTop: 12,
    letterSpacing: 0.12,
  },
  accountLoadingCard: {
    marginHorizontal: 24,
    marginTop: '48%',
    backgroundColor: 'rgba(10, 14, 22, 0.96)',
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 28,
    borderWidth: 1,
    borderColor: '#1f2a3f',
    alignItems: 'center',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 8,
  },
  accountLoadingTitle: {
    marginTop: 14,
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  accountLoadingSubtitle: {
    marginTop: 8,
    color: '#9ca9d6',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  accountLoadingBrand: {
    marginTop: 12,
    color: '#93a1b8',
    fontSize: 12,
    letterSpacing: 0.12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 8,
    marginBottom: 24,
  },
  eyebrow: {
    color: '#7f8a9f',
    fontSize: 11,
    letterSpacing: 2.4,
    marginBottom: 8,
  },
  title: {
    color: '#f5f7fb',
    fontSize: 31,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  subtitle: {
    color: '#90a0b8',
    marginTop: 8,
    fontSize: 12,
    letterSpacing: 0.08,
  },
  profileBadge: {
    height: 44,
    width: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 3,
  },
  profileBadgeText: {
    color: '#ffffff',
    fontWeight: '700',
  },
  profileBadgeImage: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
  },
  profileBadgeImageSource: {
    borderRadius: 22,
  },
  profileBadgeImageOverlay: {
    backgroundColor: 'rgba(4, 8, 14, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  settingsAccountMetaRow: {
    flexDirection: 'row',
    marginTop: 14,
    marginBottom: 16,
  },
  settingsAccountMetaPill: {
    flex: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#0d131d',
    borderWidth: 1,
    borderColor: '#1f2a3b',
    marginRight: 10,
  },
  settingsAccountMetaText: {
    marginTop: 4,
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '700',
  },
  settingsAccountSyncRow: {
    marginTop: -4,
    marginBottom: 16,
    gap: 10,
    minHeight: 40,
  },
  settingsAccountSyncActionSlot: {
    minHeight: 42,
    justifyContent: 'flex-start',
  },
  settingsAccountSyncHelper: {
    color: '#c7d2e5',
    fontSize: 12,
    lineHeight: 18,
    minHeight: 36,
  },
  heroCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.58)',
    borderRadius: 30,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.16,
    shadowRadius: 30,
    elevation: 5,
    overflow: 'hidden',
    position: 'relative',
  },
  cardLabel: {
    color: '#95a2b7',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  surfaceGlowOrb: {
    position: 'absolute',
    borderRadius: 999,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
  },
  surfaceGlowOrbPrimary: {
    width: 180,
    height: 180,
    top: -84,
    right: -42,
    shadowRadius: 28,
  },
  surfaceGlowOrbSecondary: {
    width: 132,
    height: 132,
    bottom: -48,
    left: -26,
    shadowRadius: 20,
  },
  surfaceGlowOrbHistory: {
    width: 170,
    height: 170,
    top: -72,
    right: -34,
    shadowRadius: 26,
  },
  surfaceGlowOrbHistoryWarm: {
    width: 130,
    height: 130,
    bottom: -42,
    left: -18,
    shadowRadius: 18,
  },
  surfaceGlowOrbDrive: {
    width: 190,
    height: 190,
    top: -82,
    right: -48,
    shadowRadius: 28,
  },
  surfaceGlowOrbDriveSecondary: {
    width: 140,
    height: 140,
    bottom: -44,
    left: -22,
    shadowRadius: 22,
  },
  surfaceGlowOrbTelemetry: {
    width: 180,
    height: 180,
    top: -72,
    right: -50,
    shadowRadius: 26,
  },
  heroMiles: {
    color: '#f7fbff',
    fontSize: 46,
    fontWeight: '800',
    letterSpacing: 0.4,
    marginTop: 12,
  },
  heroMeta: {
    color: '#9ca9d6',
    fontSize: 14,
    marginTop: 6,
  },
  heroRouteName: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
    letterSpacing: 0.2,
  },
  heroRouteMeta: {
    color: '#9ca9d6',
    fontSize: 13,
    marginTop: 4,
    marginBottom: 2,
  },
  heroProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#1a1b25',
    marginTop: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#3a3448',
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: 999,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  heroProgressRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroProgressLabel: {
    color: '#8e9ed4',
    fontSize: 12,
    fontWeight: '600',
  },
  statRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  statPill: {
    flex: 1,
    backgroundColor: '#12131a',
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: '#4a4259',
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 5,
  },
  statPillLabel: {
    color: '#7b88b5',
    fontSize: 12,
    marginBottom: 4,
  },
  statPillValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  homeDashboardScreen: {
    flex: 1,
  },
  homeDashboardScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  homeDashboardShell: {
    gap: 18,
    minHeight: 0,
  },
  homeDashboardHero: {
    marginBottom: 0,
    paddingTop: 20,
    paddingBottom: 24,
    paddingHorizontal: 20,
  },
  homeDashboardHeroGlowPrimary: {
    width: 152,
    height: 152,
    top: -70,
    right: -34,
  },
  homeDashboardHeroGlowSecondary: {
    width: 116,
    height: 116,
    bottom: -42,
    left: -20,
  },
  homeDashboardHeroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 14,
  },
  homeDashboardHeroTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  homeDashboardHeroTitle: {
    color: '#f8fbff',
    fontSize: 30,
    fontWeight: '800',
    marginTop: 8,
    letterSpacing: -0.55,
  },
  homeDashboardHeroTitleCompact: {
    fontSize: 25,
  },
  homeDashboardHeroMeta: {
    color: '#a5b4cf',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'right',
    marginTop: 4,
    maxWidth: 118,
  },
  homeDashboardHeroHelper: {
    color: '#a2aec1',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  homeDashboardSearchResultsCard: {
    marginTop: 12,
    backgroundColor: 'rgba(7, 10, 15, 0.76)',
  },
  homeDashboardSearchResultsScroller: {
    maxHeight: SCREEN_HEIGHT < 760 ? 132 : 164,
  },
  homeDashboardDestinationStrip: {
    marginTop: 16,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 16,
  },
  homeDashboardDestinationTextWrap: {
    minWidth: 0,
  },
  homeDashboardDestinationLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.75,
    textTransform: 'uppercase',
  },
  homeDashboardDestinationTitle: {
    color: '#f8fbff',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '800',
    marginTop: 6,
  },
  homeDashboardDestinationMeta: {
    color: '#9fb0c8',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  homeDashboardDestinationActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  homeDashboardDestinationButton: {
    flexGrow: 1,
    flexBasis: SCREEN_WIDTH < 380 ? '100%' : '48%',
    minHeight: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  homeDashboardDestinationButtonPrimary: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  homeDashboardDestinationButtonText: {
    color: '#deebff',
    fontSize: 12,
    fontWeight: '800',
  },
  homeDashboardDestinationButtonStacked: {
    flexBasis: '100%',
  },
  homeDashboardQuickActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  homeDashboardQuickActionChip: {
    flex: 1,
    minWidth: SCREEN_WIDTH < 390 ? 96 : 0,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.024)',
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 11,
    justifyContent: 'center',
  },
  homeDashboardQuickActionLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  homeDashboardQuickActionMeta: {
    color: '#8e9cb4',
    fontSize: 10,
    marginTop: 4,
  },
  homeDashboardStatsRow: {
    flexDirection: 'row',
    gap: 14,
  },
  homeDashboardStatCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  homeDashboardStatValue: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 7,
  },
  homeDashboardStatValueCompact: {
    fontSize: 15,
  },
  homeDashboardMainGrid: {
    flexDirection: 'column',
    gap: 20,
    alignItems: 'stretch',
  },
  homeDashboardPrimaryPanel: {
    minHeight: 0,
    marginBottom: 0,
  },
  homeDashboardScoreMetaWrap: {
    alignItems: 'flex-end',
    marginLeft: 12,
    minWidth: 72,
  },
  homeDashboardScoreMeta: {
    color: '#7e8da6',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
  },
  homeWeeklyScoreValueCompact: {
    fontSize: 38,
    marginRight: 12,
  },
  homeDashboardScoreSignalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  homeDashboardScoreSignalCard: {
    flexGrow: 1,
    minWidth: SCREEN_WIDTH < 390 ? 105 : 128,
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  homeDashboardScoreSignalLabel: {
    color: '#8d9cb4',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  homeDashboardScoreSignalValue: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
  },
  homeDashboardScoreGuideCard: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(144, 212, 234, 0.16)',
    backgroundColor: 'rgba(15, 22, 33, 0.55)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  homeDashboardScoreGuideEyebrow: {
    color: '#90d4ea',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  homeDashboardScoreGuideText: {
    color: '#92a1b7',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 6,
  },
  homeDashboardUtilityColumn: {
    minWidth: 0,
    gap: 20,
  },
  homeDashboardUtilityCard: {
    marginBottom: 0,
    minHeight: 0,
    padding: 20,
  },
  homeDashboardUtilityCopy: {
    color: '#98a6bd',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  homeDashboardUtilityMetaGrid: {
    flexDirection: 'column',
    gap: 12,
    marginTop: 16,
  },
  homeDashboardUtilityMetric: {
    minWidth: 0,
    backgroundColor: 'transparent',
    borderRadius: 18,
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  homeDashboardUtilityMetricLabel: {
    color: '#7e8da6',
    fontSize: 11,
    fontWeight: '600',
  },
  homeDashboardUtilityMetricValue: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  homeDashboardUtilityStack: {
    gap: 20,
    minHeight: 0,
  },
  homeDashboardMiniRouteCard: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    marginBottom: 0,
    justifyContent: 'flex-start',
  },
  homeDashboardMiniRouteTitle: {
    color: '#f8fbff',
    fontSize: 19,
    fontWeight: '800',
    marginTop: 12,
  },
  homeDashboardAchievementCard: {
    marginBottom: 0,
    padding: 20,
    justifyContent: 'flex-start',
  },
  homeRefinedHeroCard: {
    paddingTop: 24,
    paddingBottom: 24,
  },
  homeSearchHeroCard: {
    paddingTop: 26,
    paddingBottom: 16,
  },
  homeRefinedHeroTitle: {
    color: '#f8fbff',
    fontSize: 36,
    fontWeight: '800',
    marginTop: 10,
    letterSpacing: -0.65,
  },
  homeRefinedHeroHelper: {
    color: '#9fabbc',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },
  homeSearchBar: {
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginTop: 18,
  },
  homeSearchInput: {
    color: '#f8fbff',
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 12,
  },
  homeSearchHint: {
    color: '#7f8ca3',
    fontSize: 12,
    marginTop: 10,
  },
  homeSearchResultsCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.62)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    marginTop: 16,
    overflow: 'hidden',
  },
  homeHeroPrimaryMetric: {
    backgroundColor: '#090d14',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#20283b',
    paddingHorizontal: 20,
    paddingVertical: 20,
    marginTop: 22,
  },
  homeHeroPrimaryValue: {
    color: '#f8fbff',
    fontSize: 60,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  homeHeroPrimaryUnit: {
    color: '#c8d5f3',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 6,
  },
  homeRefinedStatRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
    marginBottom: 22,
  },
  homeRefinedStatCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    padding: 16,
  },
  homeRefinedStatValue: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '700',
    marginTop: 8,
  },
  homeRefinedRouteValue: {
    fontSize: 15,
  },
  homePrimaryAction: {
    marginBottom: 14,
    minHeight: 68,
    justifyContent: 'center',
  },
  homeSecondaryAction: {
    backgroundColor: 'rgba(10, 13, 18, 0.5)',
    borderRadius: 22,
    paddingVertical: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  homeSecondaryActionText: {
    color: '#dbeafe',
    fontSize: 15,
    fontWeight: '700',
  },
  homeDestinationCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.56)',
    borderRadius: 30,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
  },
  homeDestinationTitle: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  homeDestinationMeta: {
    color: '#95a1b8',
    fontSize: 12,
    marginTop: 8,
  },
  homeDestinationHelper: {
    color: '#c7d0e2',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  homeDestinationActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  homeQuickLauncherCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.54)',
    borderRadius: 30,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
  },
  homeQuickLauncherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  homeQuickLauncherMeta: {
    color: '#7d889d',
    fontSize: 11,
    fontWeight: '700',
  },
  homeQuickChipRow: {
    gap: 10,
    paddingRight: 10,
  },
  homeQuickDestinationChip: {
    minWidth: 168,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  homeQuickDestinationChipActive: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  homeQuickDestinationIcon: {
    color: '#dff7ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  homeQuickDestinationTextWrap: {
    flex: 1,
  },
  homeQuickDestinationLabel: {
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '700',
  },
  homeQuickDestinationMetaText: {
    color: '#8a96ab',
    fontSize: 11,
    marginTop: 4,
  },
  homeQuickLauncherEmpty: {
    color: '#9db0cf',
    fontSize: 12,
    lineHeight: 18,
  },
  homeQuickSearchRow: {
    gap: 8,
    paddingRight: 10,
    marginTop: 12,
  },
  homeRecentSearchChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  homeRecentSearchChipText: {
    color: '#d8e4fb',
    fontSize: 11,
    fontWeight: '700',
  },
  homePresetUtilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  homePresetUtilityPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  homePresetUtilityText: {
    color: '#d8e4fb',
    fontSize: 11,
    fontWeight: '700',
  },
  homeWeeklyScoreCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.52)',
    borderRadius: 30,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
  },
  homeWeeklyScoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  homeWeeklyScoreDelta: {
    fontSize: 12,
    fontWeight: '800',
  },
  homeWeeklyScoreBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    marginTop: 0,
  },
  homeWeeklyScoreValue: {
    color: '#f8fbff',
    fontSize: 44,
    fontWeight: '800',
    marginRight: 12,
  },
  homeWeeklyScoreTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  homeWeeklyScoreTier: {
    color: '#e7f5ff',
    fontSize: 18,
    fontWeight: '800',
  },
  homeWeeklyScoreSummary: {
    color: '#97a3b8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  homeWeeklyBreakdownRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  homeWeeklyBreakdownPill: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    padding: 12,
  },
  homeWeeklyBreakdownValue: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 8,
  },
  homeRecentSummaryCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.5)',
    borderRadius: 30,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
  },
  homeRecentSummaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 4,
  },
  homeRecentSummaryMeta: {
    color: '#7d889d',
    fontSize: 12,
    fontWeight: '700',
  },
  homeRecentSummaryTitle: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 12,
    lineHeight: 26,
  },
  homeRecentSummaryCopy: {
    color: '#95a1b8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  homeRecentDataRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  homeRecentDataPill: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    padding: 14,
  },
  homeRecentDataValue: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  homeRefinedSupportCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.42)',
    borderRadius: 32,
    padding: 0,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.1,
    shadowRadius: 24,
    elevation: 4,
    overflow: 'hidden',
  },
  homeSupportImage: {
    minHeight: 198,
  },
  homeSupportImageContent: {
    padding: 24,
    justifyContent: 'flex-end',
  },
  homeSupportImageSource: {
    borderRadius: 30,
  },
  homeSupportImageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 8, 13, 0.24)',
  },
  homeSupportAccent: {
    width: 48,
    height: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  homeSupportRouteTitle: {
    color: '#f8fbff',
    fontSize: 19,
    fontWeight: '700',
    marginTop: 8,
  },
  homeSupportRouteMeta: {
    color: '#c0cadb',
    fontSize: 12,
    marginTop: 6,
  },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.035)',
    gap: 12,
  },
  searchResultAccent: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  searchResultBody: {
    flex: 1,
  },
  searchResultTitle: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '700',
  },
  searchResultMeta: {
    color: '#9aa5b9',
    fontSize: 11,
    marginTop: 5,
  },
  searchResultCategory: {
    fontSize: 11,
    fontWeight: '700',
    maxWidth: 94,
    textAlign: 'right',
  },
  searchResultsSectionStack: {
    gap: 10,
    paddingVertical: 10,
  },
  searchResultsSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.03)',
    paddingTop: 4,
  },
  searchResultsSectionTitle: {
    color: '#808b9f',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  dashboardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  smallCard: {
    width: '48%',
    backgroundColor: 'rgba(8, 10, 14, 0.5)',
    borderRadius: 28,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 3,
  },
  cardValue: {
    color: '#f7fbff',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
    letterSpacing: 0.2,
  },
  cardHelper: {
    color: '#8894a8',
    fontSize: 12,
    marginTop: 8,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#1a1b25',
    marginTop: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#3a3448',
  },
  progressFill: {
    width: '72%',
    height: '100%',
    backgroundColor: '#a855f7',
    borderRadius: 999,
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  progressAnimatedFill: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressGradientRow: {
    flex: 1,
    flexDirection: 'row',
  },
  progressGradientStop: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#f3f5f8',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  endButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#60a5fa',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 16,
    elevation: 6,
  },
  endButtonText: {
    color: '#ffffff',
    fontWeight: '600',
  },
  listContent: {
    gap: 10,
  },
  driveCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2c3244',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#232835',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
  driveMiles: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  driveMeta: {
    color: '#7b88b5',
    marginTop: 6,
    fontSize: 13,
  },
  driveDate: {
    color: '#9ca9d6',
    fontSize: 13,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitleTextWrap: {
    flex: 1,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0d0f14',
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#34394a',
  },
  backButtonText: {
    color: '#ffffff',
    fontSize: 26,
    lineHeight: 26,
  },
  cornerNavBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  cornerNavRoot: {
    position: 'absolute',
    zIndex: 60,
    alignItems: 'flex-end',
    gap: 10,
  },
  cornerNavRootLeft: {
    left: 18,
    alignItems: 'flex-start',
  },
  cornerNavRootRight: {
    right: 18,
    alignItems: 'flex-end',
  },
  cornerNavPanelWrap: {
    minWidth: 168,
  },
  cornerNavPanel: {
    backgroundColor: 'rgba(8, 12, 18, 0.86)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    padding: 8,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
  },
  cornerNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cornerNavItemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.32,
    shadowRadius: 8,
  },
  cornerNavItemText: {
    color: '#d7e1f2',
    fontSize: 13,
    fontWeight: '700',
  },
  cornerNavBubble: {
    minWidth: 112,
    height: 52,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 22,
  },
  cornerNavBubbleExpanded: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cornerNavBubbleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.34,
    shadowRadius: 9,
  },
  cornerNavBubbleLabel: {
    flex: 1,
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '800',
  },
  cornerNavBubbleChevron: {
    fontSize: 15,
    fontWeight: '900',
    marginTop: -2,
  },
  placeholderCardLarge: {
    backgroundColor: '#0d0f14',
    borderRadius: 30,
    padding: 20,
    borderWidth: 1,
    borderColor: '#2c3244',
    marginBottom: 16,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 5,
  },
  placeholderTitle: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 10,
  },
  placeholderText: {
    color: '#9ca9d6',
    fontSize: 14,
    lineHeight: 20,
  },
  routeCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 30,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2c3244',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
  routeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    marginRight: 14,
  },
  routeInfo: {
    flex: 1,
    gap: 10,
  },
  routeName: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  routeMetaLine: {
    color: '#9ca9d6',
    marginTop: 6,
    fontSize: 13,
  },
  routeRegion: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '600',
  },
  modalScrim: {
    flex: 1,
    backgroundColor: 'rgba(2, 4, 8, 0.74)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.74)',
    borderRadius: 36,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.2,
    shadowRadius: 28,
    elevation: 8,
  },
  settingsModalCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.9)',
    borderRadius: 36,
    width: '100%',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.24,
    shadowRadius: 34,
    elevation: 8,
    minHeight: Math.min(SCREEN_HEIGHT * 0.62, 560),
    maxHeight: '86%',
  },
  settingsTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  settingsTopBarTitleWrap: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  settingsTopBarTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
  },
  settingsTopBarStatus: {
    color: '#96a5c4',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
    textAlign: 'center',
    minHeight: 16,
  },
  settingsTopBarStatusBadge: {
    minWidth: 84,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.035)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsTopBarStatusSpacer: {
    minWidth: 84,
  },
  settingsTopBarStatusBadgeText: {
    color: '#c9d7ee',
    fontSize: 11,
    fontWeight: '700',
  },
  settingsTopBarButton: {
    minWidth: 72,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  settingsTopBarButtonText: {
    color: '#dbeafe',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsDoneButton: {
    minWidth: 72,
    backgroundColor: 'rgba(96, 165, 250, 0.14)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.28)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
  },
  settingsDoneButtonText: {
    color: '#eff6ff',
    fontSize: 12,
    fontWeight: '800',
  },
  settingsContentWrap: {
    flex: 1,
    minHeight: 0,
  },
  settingsScrollContent: {
    flexGrow: 1,
    paddingTop: 18,
    paddingBottom: 28,
  },
  settingsDetailScrollContent: {
    flexGrow: 1,
    paddingTop: 18,
    paddingBottom: 34,
  },
  settingsStickyTabRail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.035)',
  },
  settingsStickyTabChip: {
    width: '48%',
    minHeight: 58,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
    backgroundColor: 'rgba(255,255,255,0.022)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
  settingsStickyTabChipActive: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  settingsStickyTabLabel: {
    color: '#eef4ff',
    fontSize: 13,
    fontWeight: '800',
  },
  settingsStickyTabMeta: {
    color: '#90a0ba',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  profileActionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  profileDangerButton: {
    flex: 1,
    marginTop: 0,
  },
  settingsEntryButton: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsEntryButtonText: {
    color: '#eff6ff',
    fontWeight: '700',
  },
  settingsHeroCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.66)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    padding: 20,
    marginBottom: 18,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 4,
    overflow: 'hidden',
  },
  settingsHeroCardContent: {
    flex: 1,
    padding: 20,
  },
  settingsHeroImage: {
    borderRadius: 26,
  },
  settingsHeroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 6, 10, 0.46)',
  },
  settingsHeroIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  settingsHeroIdentityTextWrap: {
    flex: 1,
    paddingLeft: 14,
  },
  settingsHeroFootnote: {
    color: '#d3def0',
    fontSize: 12,
    marginTop: 8,
  },
  settingsAvatarShell: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(8, 12, 18, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  settingsAvatarImage: {
    width: '100%',
    height: '100%',
  },
  settingsAvatarImageSource: {
    borderRadius: 29,
  },
  settingsAvatarText: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  settingsPreviewCardRow: {
    gap: 10,
    paddingTop: 16,
  },
  settingsPreviewCard: {
    width: 174,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
  },
  settingsPreviewEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  settingsPreviewTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  settingsPreviewDetail: {
    color: '#c8d3e8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  settingsInlineStatRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    marginBottom: 12,
  },
  settingsInlineStatPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.028)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsInlineStatValue: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 5,
    minHeight: 18,
  },
  settingsIdentityTitle: {
    color: '#f8fbff',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  settingsIdentityHelper: {
    color: '#9ca9d6',
    fontSize: 13,
    marginTop: 6,
  },
  settingsIdentityPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  settingsIdentityPill: {
    backgroundColor: 'rgba(255,255,255,0.028)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  settingsIdentityPillText: {
    color: '#dbe8ff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  settingsSectionCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.68)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    padding: 18,
    marginBottom: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
  },
  settingsControlCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.036)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.055)',
    paddingHorizontal: 16,
    paddingVertical: 15,
    marginBottom: 12,
  },
  settingsSectionTitle: {
    color: '#f4f8ff',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  settingsCategoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
  },
  settingsCategoryCard: {
    width: '48%',
    minHeight: 138,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: 16,
    paddingVertical: 15,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
  },
  settingsCategoryEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  settingsCategoryTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
    lineHeight: 22,
  },
  settingsCategoryDetail: {
    color: '#b8c6df',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  settingsPageHeaderCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.72)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    padding: 18,
    marginBottom: 14,
  },
  settingsHubHeaderCard: {
    marginBottom: 18,
  },
  settingsDetailHeaderCard: {
    marginBottom: 16,
  },
  settingsPageHeaderTitle: {
    color: '#f8fbff',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  settingsPageHeaderDetail: {
    color: '#b7c4dd',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  settingsPageHeaderMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  settingsPageHeaderMetaPill: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.03)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  settingsPageHeaderMetaValue: {
    color: '#eff6ff',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    minHeight: 16,
  },
  settingsHubHint: {
    color: '#9fb0c8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 14,
  },
  settingsAboutHero: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    padding: 16,
    marginBottom: 12,
  },
  settingsAboutTitle: {
    color: '#f8fbff',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
  },
  settingsAboutCreator: {
    color: '#d6deee',
    fontSize: 13,
    marginTop: 8,
  },
  settingsAboutVersion: {
    color: '#8fa0c7',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
  },
  settingsAboutPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  settingsAboutPill: {
    minWidth: '30%',
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsAboutPillLabel: {
    color: '#8fa0c7',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  settingsAboutPillValue: {
    color: '#f8fbff',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
  settingsAboutCredits: {
    color: '#9ca9d6',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  settingsAccountIdentityCard: {
    backgroundColor: 'rgba(255,255,255,0.028)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.045)',
    padding: 14,
    marginTop: 12,
    marginBottom: 12,
  },
  settingsAccountIdentityTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsAccountIdentityTextWrap: {
    flex: 1,
    paddingLeft: 14,
  },
  settingsAccountIdentityTitle: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
  },
  settingsAccountIdentityMeta: {
    color: '#9ca9d6',
    fontSize: 12,
    marginTop: 4,
  },
  settingsInlineInputShell: {
    marginTop: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  settingsInlineInput: {
    color: '#f8fbff',
    minHeight: 44,
    fontSize: 13,
  },
  settingsToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.034)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.055)',
    paddingHorizontal: 15,
    paddingVertical: 13,
    marginBottom: 12,
  },
  settingsEditableControlCard: {
    paddingVertical: 15,
  },
  settingsStepperTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsStepperMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  settingsChevronWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  settingsChevron: {
    color: '#7f8fad',
    fontSize: 18,
    fontWeight: '700',
  },
  settingsValuePillInteractive: {
    minWidth: 96,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsValuePillHint: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  settingsStepperControls: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  settingsStepperHint: {
    color: '#7f8fad',
    fontSize: 11,
    marginTop: 10,
  },
  settingsStepperButton: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsStepperButtonText: {
    color: '#eef4ff',
    fontSize: 18,
    fontWeight: '800',
  },
  settingsSegmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  settingsSegmentChip: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(255,255,255,0.028)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsSegmentChipText: {
    color: '#cbd8ef',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsSliderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  settingsSliderTrackWrap: {
    marginTop: 14,
    height: 28,
    justifyContent: 'center',
    borderRadius: 14,
  },
  settingsSliderTrackWrapActive: {
    backgroundColor: 'rgba(148, 163, 184, 0.08)',
  },
  settingsSliderTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  settingsSliderTrackActive: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  settingsSliderFill: {
    position: 'absolute',
    left: 0,
    top: 11,
    height: 6,
    borderRadius: 999,
  },
  settingsSliderThumb: {
    position: 'absolute',
    top: 3,
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    backgroundColor: '#f8fbff',
    borderWidth: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  settingsSliderThumbActive: {
    shadowOpacity: 0.24,
    shadowRadius: 16,
  },
  settingsSliderLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  settingsSliderLegendText: {
    color: '#7f8fad',
    fontSize: 10,
    fontWeight: '700',
  },
  settingsSwatchRow: {
    gap: 10,
    paddingTop: 12,
  },
  settingsSwatchChip: {
    minWidth: 118,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(255,255,255,0.028)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 14,
  },
  settingsSwatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  settingsSwatchLabel: {
    color: '#cbd8ef',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsToggleTextWrap: {
    flex: 1,
    paddingRight: 12,
  },
  settingsToggleLabel: {
    color: '#f5f8ff',
    fontSize: 14,
    fontWeight: '700',
  },
  settingsToggleHelper: {
    color: '#9ca9d6',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  premiumSwitchTrack: {
    width: 44,
    height: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 8,
    shadowOpacity: 0,
  },
  premiumSwitchKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#020304',
    zIndex: 80,
  },
  splashImageStage: {
    flex: 1,
  },
  splashImageLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  splashImage: {
    ...StyleSheet.absoluteFillObject,
  },
  splashImageSource: {
    opacity: 0.98,
  },
  splashImageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 4, 8, 0.44)',
  },
  splashGlowOrbPrimary: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    top: 108,
    right: -54,
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.24,
    shadowRadius: 48,
  },
  splashGlowOrbSecondary: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(168, 85, 247, 0.08)',
    bottom: 132,
    left: -30,
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 34,
  },
  splashContentWrap: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.13,
    left: 26,
    right: 34,
    maxWidth: 400,
  },
  splashEyebrow: {
    color: '#d2dceb',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.2,
    textShadowColor: 'rgba(0, 0, 0, 0.36)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 12,
  },
  splashTitle: {
    color: '#f8fbff',
    fontSize: 40,
    fontWeight: '800',
    marginTop: 10,
    lineHeight: 46,
    textShadowColor: 'rgba(0, 0, 0, 0.38)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 18,
  },
  splashSubtitle: {
    color: '#dde6f2',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 12,
    maxWidth: 336,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 12,
  },
  splashSceneLine: {
    color: '#eff5ff',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginTop: 18,
    textShadowColor: 'rgba(0, 0, 0, 0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 10,
  },
  splashBottomBarTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(10, 14, 22, 0.82)',
    overflow: 'hidden',
  },
  splashBottomBarFill: {
    height: '100%',
    backgroundColor: '#58baff',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.36,
    shadowRadius: 14,
  },
  splashBrandSignature: {
    color: '#cfd7e6',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.16,
    marginTop: 18,
    textShadowColor: 'rgba(0, 0, 0, 0.24)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  modalBodyText: {
    color: '#9ca9d6',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
    marginBottom: 18,
  },
  detailStatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  detailStatCard: {
    flex: 1,
    marginRight: 6,
    backgroundColor: '#0a0c11',
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2c3244',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 4,
  },
  detailStatValue: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
  },
  detailLine: {
    color: '#d4d4d8',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 8,
  },
  detailLineLabel: {
    color: '#ffffff',
    fontWeight: '700',
  },
  primaryButton: {
    marginTop: 6,
    borderRadius: 20,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.32,
    shadowRadius: 18,
    elevation: 8,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  driveModeCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    borderColor: '#2c3244',
    marginBottom: 18,
  },
  driveModeMapMock: {
    height: 220,
    backgroundColor: '#0a0c11',
    borderRadius: 24,
    marginTop: 18,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  driveModeProgressLine: {
    height: 6,
    width: '78%',
    borderRadius: 999,
    alignSelf: 'center',
  },
  driveModeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    position: 'absolute',
    right: '18%',
    top: '46%',
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  endButtonLarge: {
    backgroundColor: '#0891b2',
    paddingVertical: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#67e8f9',
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 8,
  },
  mapHeroCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 30,
    padding: 18,
    borderWidth: 1,
    borderColor: '#2c3244',
    marginBottom: 16,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 5,
  },
  mapExperienceShell: {
    marginBottom: 0,
  },
  mapBaseLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  mapSvg: {
    ...StyleSheet.absoluteFillObject,
  },
  mapRoutesOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 8,
  },
  mapAtmosphereOrbA: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(18, 26, 52, 0.18)',
    top: -70,
    left: -80,
  },
  mapAtmosphereOrbB: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(11, 18, 40, 0.14)',
    top: 220,
    right: -70,
  },
  mapAtmosphereOrbC: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(9, 14, 30, 0.14)',
    bottom: 40,
    left: 50,
  },
  mapBaseRoad: {
    position: 'absolute',
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(156, 169, 214, 0.08)',
  },
  mapBaseRoadCore: {
    position: 'absolute',
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(205, 216, 247, 0.14)',
  },
  mapGridOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(105, 122, 173, 0.05)',
  },
  mapSurfaceScrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 132,
    backgroundColor: 'rgba(2, 4, 8, 0.28)',
    zIndex: 4,
  },
  mapSurfaceScrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 220,
    backgroundColor: 'rgba(2, 4, 8, 0.22)',
    zIndex: 4,
  },
  mapControlsOverlay: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    zIndex: 20,
  },
  mapControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mapAllRoutesButton: {
    minWidth: 128,
    backgroundColor: 'rgba(4, 7, 14, 0.86)',
    borderWidth: 1,
    borderColor: '#1e2a43',
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  mapAllRoutesButtonActive: {
    borderColor: '#4b72c7',
    backgroundColor: 'rgba(8, 13, 24, 0.92)',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
  },
  mapAllRoutesText: {
    color: '#c8d5f3',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.45,
  },
  mapAllRoutesTextActive: {
    color: '#eff6ff',
  },
  mapSettingsButton: {
    backgroundColor: 'rgba(4, 7, 14, 0.86)',
    borderWidth: 1,
    borderColor: '#1e2a43',
    borderRadius: 999,
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapSettingsButtonActive: {
    borderColor: '#7c3aed',
    backgroundColor: '#0d0a18',
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  mapSettingsButtonText: {
    color: '#9ca9d6',
    fontSize: 9,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 1.1,
  },
  mapSettingsButtonTextActive: {
    color: '#efe7ff',
  },
  mapFilterPanel: {
    alignSelf: 'flex-end',
    maxWidth: '86%',
    backgroundColor: 'rgba(3, 6, 13, 0.94)',
    borderWidth: 1,
    borderColor: '#202c46',
    borderRadius: 16,
    marginTop: 10,
    paddingVertical: 8,
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
  },
  mapFilterPanelRow: {
    gap: 8,
    paddingHorizontal: 8,
  },
  mapFilterChipCompact: {
    backgroundColor: '#070b14',
    borderWidth: 1,
    borderColor: '#23304c',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mapFilterChipCompactActive: {
    borderColor: '#4e76c7',
    backgroundColor: '#091428',
  },
  mapFilterChipCompactText: {
    color: '#99a8d9',
    fontSize: 12,
    fontWeight: '600',
  },
  mapFilterChipCompactTextActive: {
    color: '#dbeafe',
  },
  mapFullSurface: {
    height: 720,
    borderRadius: 0,
    backgroundColor: '#010307',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 0,
  },
  fakeMapSurface: {
    height: 390,
    borderRadius: 26,
    backgroundColor: '#0a0c11',
    marginTop: 14,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#434156',
  },
  mapRouteLine: {
    position: 'absolute',
    height: 6,
    borderRadius: 999,
  },
  mapRouteLineTouch: {
    position: 'absolute',
    height: 36,
    justifyContent: 'center',
    borderRadius: 999,
  },
  mapRouteLineGlow: {
    height: 14,
    borderRadius: 999,
    opacity: 0.28,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.72,
    shadowRadius: 16,
  },
  mapRouteLineCore: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 4,
    borderRadius: 999,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.58,
    shadowRadius: 8,
  },
  mapRouteLabelPill: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(3, 6, 13, 0.88)',
    borderWidth: 1,
    borderColor: '#243459',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
  },
  mapRouteLabelText: {
    color: '#dbe8ff',
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 6,
  },
  mapOverlayFooter: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#18223a',
    backgroundColor: 'rgba(2, 4, 9, 0.84)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mapRegionMarker: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 12,
  },
  mapDestinationPin: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#e2e8f0',
    marginRight: 6,
    shadowColor: '#7dd3fc',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  mapRegionLabel: {
    color: '#dbeafe',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  mapFeaturedDeck: {
    position: 'absolute',
    left: 14,
    right: 0,
    bottom: 18,
    zIndex: 16,
  },
  mapFeaturedDeckRow: {
    gap: 12,
    paddingTop: 10,
    paddingRight: 14,
  },
  mapFeaturedRouteCard: {
    width: 196,
    backgroundColor: 'rgba(5, 8, 14, 0.92)',
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    overflow: 'hidden',
  },
  mapFeaturedRouteVisual: {
    height: 82,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 12,
    marginBottom: 12,
  },
  mapFeaturedRouteVisualGlow: {
    position: 'absolute',
    width: 112,
    height: 112,
    borderRadius: 56,
    top: -38,
    right: -20,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
  },
  mapFeaturedRouteVisualGlowSecondary: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    left: -18,
    bottom: -24,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.34,
    shadowRadius: 14,
  },
  mapFeaturedRouteVisualRoad: {
    position: 'absolute',
    left: 18,
    bottom: 26,
    width: '62%',
    height: 2,
    borderRadius: 999,
    transform: [{ rotate: '-10deg' }],
  },
  mapFeaturedRouteScene: {
    color: '#eef4ff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  mapFeaturedRouteAccent: {
    width: 46,
    height: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  mapFeaturedRouteTag: {
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
    letterSpacing: 0.2,
  },
  mapFeaturedRouteTitle: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '800',
  },
  mapFeaturedRouteMeta: {
    color: '#9ca9d6',
    fontSize: 11,
    marginTop: 8,
  },
  mapRouteLineAmber: {
    width: '62%',
    top: '28%',
    left: '14%',
    backgroundColor: '#f59e0b',
    transform: [{ rotate: '-14deg' }],
  },
  mapRouteLineBlue: {
    width: '54%',
    top: '54%',
    left: '24%',
    backgroundColor: '#60a5fa',
    transform: [{ rotate: '10deg' }],
  },
  mapRouteLineGreen: {
    width: '38%',
    top: '42%',
    left: '46%',
    backgroundColor: '#22c55e',
    transform: [{ rotate: '-24deg' }],
  },
  mapPin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#e2e8ff',
    position: 'absolute',
    top: '34%',
    right: '18%',
    shadowColor: '#7dd3fc',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
  },
  mapLabelLeft: {
    position: 'absolute',
    left: 16,
    bottom: 16,
    color: '#9ca9d6',
    fontSize: 12,
  },
  mapLabelRight: {
    position: 'absolute',
    right: 16,
    top: 16,
    color: '#9ca9d6',
    fontSize: 12,
  },
  filterRow: {
    gap: 10,
    paddingBottom: 10,
    marginBottom: 10,
  },
  filterChip: {
    backgroundColor: '#0d0f14',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#2c3244',
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },
  filterChipActive: {
    borderColor: '#7c3aed',
    backgroundColor: '#12204a',
    shadowColor: '#8b5cf6',
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  filterChipText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: '#f4f8ff',
    textShadowColor: 'rgba(125, 211, 252, 0.4)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 7,
  },
  mapSelectionCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#2f437f',
    padding: 14,
    marginBottom: 4,
  },
  achievementCard: {
    backgroundColor: '#121019',
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
    borderColor: '#5b3f83',
    marginBottom: 12,
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
  },
  achievementHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  achievementIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    marginRight: 12,
  },
  achievementTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  achievementTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    flexShrink: 1,
  },
  achievementGoal: {
    color: '#9ca9d6',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  achievementPercent: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  achievementAnalyticsCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.74)',
    borderRadius: 28,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    marginBottom: 12,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
    overflow: 'hidden',
  },
  achievementAnalyticsTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  achievementAnalyticsBody: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    marginTop: 16,
  },
  achievementTrendWrap: {
    flex: 1,
    marginLeft: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.022)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    padding: 12,
  },
  achievementTrendHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 12,
    gap: 8,
  },
  achievementTrendTitle: {
    color: '#d7deec',
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  achievementTrendDelta: {
    color: '#ec4899',
    fontSize: 11,
    fontWeight: '800',
  },
  achievementMetricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  achievementMetricPill: {
    flex: 1,
    minWidth: 132,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.024)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  achievementMetricLabel: {
    color: '#8fa0c7',
    fontSize: 11,
    letterSpacing: 0.2,
  },
  achievementMetricValue: {
    color: '#f8fbff',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
    lineHeight: 17,
  },
  achievementTelemetryMetricColumn: {
    width: 94,
    backgroundColor: 'rgba(255, 255, 255, 0.018)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.028)',
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  achievementTelemetryValue: {
    color: '#f8fbff',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 8,
  },
  achievementTelemetryCaption: {
    color: '#9ca9d6',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 6,
  },
  achievementTelemetryChartShell: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.016)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.026)',
    padding: 14,
    overflow: 'hidden',
  },
  achievementTelemetryGoal: {
    color: '#f2f7ff',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },
  achievementTelemetryDetail: {
    color: '#99a7bd',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
  },
  rewardCardAccentBand: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 2,
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
  },
  rewardChartAccentBand: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 3,
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
  },
  rewardHeroAccentBand: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    height: 4,
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
  },
  rewardSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  rewardSectionTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rewardSectionAccent: {
    width: 28,
    height: 3,
    borderRadius: 999,
  },
  rewardSectionMeta: {
    color: '#8ea0bb',
    fontSize: 11,
    fontWeight: '700',
  },
  achievementMilestoneWrap: {
    marginTop: 14,
  },
  achievementMilestoneTrackShell: {
    justifyContent: 'center',
  },
  achievementMilestoneTrackShellCompact: {
    marginTop: -2,
  },
  achievementMilestoneTrack: {
    height: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.06)',
    overflow: 'hidden',
  },
  achievementMilestoneTrackCompact: {
    height: 9,
  },
  achievementMilestoneFill: {
    borderRadius: 999,
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  achievementMilestoneFillCompact: {
    shadowOpacity: 0.14,
    shadowRadius: 10,
  },
  achievementMilestoneMarkerRow: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  achievementMilestoneMarkerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementMilestoneMarker: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    backgroundColor: 'rgba(4, 8, 14, 0.96)',
  },
  achievementMilestoneMarkerCompact: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  achievementMilestoneLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  achievementMilestoneLabel: {
    color: '#8091ad',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  achievementMilestoneLabelCompact: {
    fontSize: 9,
  },
  achievementTrendChartShell: {
    width: '100%',
    overflow: 'hidden',
  },
  achievementTrendChartShellCompact: {
    minHeight: 62,
  },
  achievementBarChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    height: 118,
    paddingTop: 8,
  },
  achievementBarColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  achievementBarValue: {
    color: '#eef4ff',
    fontSize: 10,
    fontWeight: '700',
  },
  achievementBarTrack: {
    width: '100%',
    height: 72,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 6,
    paddingBottom: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  achievementBarFill: {
    width: '100%',
    borderRadius: 12,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    overflow: 'hidden',
  },
  achievementBarFillGradientColumn: {
    flex: 1,
  },
  achievementBarFillGradientStop: {
    flex: 1,
  },
  achievementBarLabel: {
    color: '#95a4bf',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  achievementTimelineList: {
    gap: 12,
  },
  achievementTimelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  achievementTimelineTrackWrap: {
    width: 14,
    alignItems: 'center',
  },
  achievementTimelineNode: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
  },
  achievementTimelineStem: {
    width: 2,
    flex: 1,
    marginTop: 4,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
  },
  achievementTimelineContentCard: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: 'hidden',
  },
  achievementTimelineContent: {
    flex: 1,
    paddingBottom: 2,
  },
  achievementTimelineTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  achievementTimelineTitle: {
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
    minWidth: 0,
    lineHeight: 18,
  },
  achievementTimelineStatus: {
    fontSize: 11,
    fontWeight: '800',
  },
  achievementTimelineMeta: {
    color: '#97a3b8',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  historyGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  metricCard: {
    width: '48%',
    backgroundColor: '#0d0f14',
    borderRadius: 26,
    padding: 16,
    borderWidth: 1,
    borderColor: '#2c3244',
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 4,
  },
  metricLabel: {
    color: '#7b88b5',
    fontSize: 12,
  },
  metricValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 8,
  },
  metricHelper: {
    color: '#9ca9d6',
    fontSize: 12,
    marginTop: 6,
  },
  chartCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 30,
    padding: 20,
    borderWidth: 1,
    borderColor: '#2c3244',
    marginBottom: 16,
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 4,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 120,
    marginTop: 16,
  },
  chartBarWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartBar: {
    width: 20,
    borderRadius: 10,
  },
  linkText: {
    color: '#7dd3fc',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
    textShadowColor: 'rgba(125, 211, 252, 0.45)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  routeSceneArtwork: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  routeScenePhoto: {
    ...StyleSheet.absoluteFillObject,
  },
  routeScenePhotoSource: {
    resizeMode: 'cover',
  },
  routeScenePhotoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 8, 14, 0.48)',
  },
  routeSceneGlow: {
    position: 'absolute',
    width: 164,
    height: 164,
    borderRadius: 82,
    top: -58,
    right: -18,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.52,
    shadowRadius: 24,
  },
  routeSceneGlowSecondary: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    left: -26,
    bottom: -38,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
  },
  routeSceneRoad: {
    position: 'absolute',
    left: 24,
    bottom: 34,
    width: '68%',
    height: 3,
    borderRadius: 999,
    transform: [{ rotate: '-11deg' }],
  },
  routeSceneRoadSecondary: {
    position: 'absolute',
    right: 18,
    top: 34,
    width: '34%',
    height: 2,
    borderRadius: 999,
    transform: [{ rotate: '18deg' }],
  },
  routeSceneArtworkContent: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 12,
  },
  routeSceneMetricPill: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(5, 8, 13, 0.76)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  routeSceneMetricText: {
    color: '#f8fbff',
    fontSize: 11,
    fontWeight: '700',
  },
  routeSceneCaption: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  routePreviewRow: {
    gap: 12,
    paddingBottom: 12,
    marginBottom: 8,
  },
  routePreviewCard: {
    width: 210,
    backgroundColor: 'rgba(4, 7, 12, 0.95)',
    borderRadius: 30,
    padding: 17,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.24,
    shadowRadius: 28,
    elevation: 10,
    overflow: 'hidden',
  },
  routePreviewCardWide: {
    width: SCREEN_WIDTH - 72,
  },
  routePreviewVisual: {
    height: 94,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.11)',
    overflow: 'hidden',
    marginBottom: 15,
  },
  routePreviewAccent: {
    width: 44,
    height: 6,
    borderRadius: 999,
    marginBottom: 12,
    shadowColor: '#7dd3fc',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 9,
  },
  routePreviewTag: {
    color: '#fcd34d',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  routePreviewTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
  },
  routePreviewMeta: {
    color: '#b6c4da',
    fontSize: 12,
    marginTop: 11,
  },
  badgeRow: {
    gap: 12,
    paddingBottom: 12,
    marginBottom: 10,
  },
  badgeCard: {
    width: 160,
    backgroundColor: 'rgba(12, 10, 18, 0.54)',
    borderRadius: 26,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
  },
  badgeIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    marginBottom: 12,
  },
  badgeTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  badgeHelper: {
    color: '#9ca9d6',
    fontSize: 12,
    marginTop: 8,
  },
  routesIntro: {
    color: '#9ca9d6',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 14,
  },
  routesLibraryHero: {
    backgroundColor: 'rgba(8, 10, 14, 0.5)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    padding: 18,
    marginBottom: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
  },
  routesLibraryHeroTitle: {
    color: '#f4f8ff',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
    letterSpacing: 0.25,
  },
  routesLibraryHeroHelper: {
    color: '#9ca9d6',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  routesLibraryStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  routesLibraryStatPill: {
    width: '48%',
    backgroundColor: 'rgba(255,255,255,0.028)',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  routesLibraryStatLabel: {
    color: '#8e9ed4',
    fontSize: 11,
  },
  routesLibraryStatValue: {
    color: '#f5f8ff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 5,
  },
  routeSpotlightCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.54)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    overflow: 'hidden',
    marginBottom: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 4,
  },
  routeSpotlightAccent: {
    height: 6,
  },
  routeSpotlightVisual: {
    height: 118,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: 14,
  },
  routeSpotlightVisualImage: {
    opacity: 0.96,
  },
  routeSpotlightVisualOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 8, 12, 0.28)',
  },
  routeSpotlightGlow: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    top: -60,
    right: -16,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.52,
    shadowRadius: 24,
  },
  routeSpotlightGlowSmall: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    left: -28,
    bottom: -36,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
  },
  routeSpotlightRoad: {
    position: 'absolute',
    left: 28,
    bottom: 34,
    width: '62%',
    height: 3,
    borderRadius: 999,
    transform: [{ rotate: '-11deg' }],
  },
  routeSpotlightSceneText: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.3,
  },
  routeSpotlightBody: {
    padding: 16,
  },
  routeSpotlightTitle: {
    color: '#f6f9ff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
    letterSpacing: 0.2,
  },
  routeSpotlightHelper: {
    color: '#b8c6dc',
    fontSize: 13,
    marginTop: 7,
  },
  routePillOuter: {
    borderRadius: 28,
    backgroundColor: 'rgba(8, 11, 16, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    marginBottom: 14,
    padding: 10,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 3,
  },
  routePillInner: {
    borderRadius: 22,
    backgroundColor: 'rgba(8, 12, 18, 0.76)',
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  routePillMedia: {
    height: 116,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 14,
  },
  routePillMediaContent: {
    justifyContent: 'space-between',
    padding: 12,
  },
  routePillMediaImage: {
    opacity: 0.95,
  },
  routePillMediaOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 8, 12, 0.3)',
  },
  routePillMediaTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  routePillTag: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    flex: 1,
  },
  routePillMediaMetric: {
    backgroundColor: 'rgba(5, 8, 13, 0.76)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  routePillMediaMetricText: {
    color: '#f8fbff',
    fontSize: 11,
    fontWeight: '700',
  },
  routePillMediaAccent: {
    width: '34%',
    height: 3,
    borderRadius: 999,
  },
  routePillMediaCaption: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  routeStatusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  routeStatusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
  },
  routeStatusFeatured: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: '#f59e0b',
  },
  routeStatusFavorite: {
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    borderColor: '#fbbf24',
  },
  routeStatusCompleted: {
    backgroundColor: 'rgba(34, 197, 94, 0.16)',
    borderColor: '#22c55e',
  },
  routeStatusNew: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: '#f59e0b',
  },
  routeStatusText: {
    color: '#f4f8ff',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  routeHeaderLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  routeHeaderTextWrap: {
    flex: 1,
  },
  routeLibraryCollectionLine: {
    color: '#91a0b6',
    fontSize: 12,
    marginTop: 4,
  },
  routeLibraryBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    maxWidth: '42%',
  },
  routeLibraryBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
  },
  routeDetailHeroCard: {
    backgroundColor: 'rgba(4, 7, 12, 0.96)',
    borderRadius: 32,
    padding: 0,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.26,
    shadowRadius: 32,
    elevation: 10,
    overflow: 'hidden',
  },
  routeDetailHeroImage: {
    minHeight: 220,
  },
  routeDetailHeroContent: {
    padding: 20,
    justifyContent: 'flex-end',
  },
  routeDetailHeroImageSource: {
    borderRadius: 30,
  },
  routeDetailHeroImageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 9, 14, 0.58)',
  },
  routeDetailTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  routeDetailBadge: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  routeDetailBadgeInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeDetailBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  routeDetailTitleWrap: {
    flex: 1,
  },
  routeDetailTitle: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
  },
  routeDetailSubtitle: {
    color: '#9ca9d6',
    fontSize: 13,
    marginTop: 6,
  },
  routeDetailInfoCard: {
    backgroundColor: 'rgba(4, 7, 12, 0.94)',
    borderRadius: 24,
    padding: 19,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.095)',
    marginBottom: 12,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 22,
    elevation: 8,
  },
  routeDetailInfoValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 10,
  },
  routeDetailInfoHelper: {
    color: '#9ca9d6',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  routeCommunityHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  routeCommunityCopyWrap: {
    flex: 1,
    gap: 4,
  },
  routeCommunitySummaryText: {
    flex: 1,
    color: '#aab8ce',
    fontSize: 12,
    lineHeight: 18,
  },
  routeCommunityAddButton: {
    minHeight: 34,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: 'rgba(8, 12, 18, 0.9)',
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeCommunityAddButtonDisabled: {
    opacity: 0.58,
  },
  routeCommunityAddButtonText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  routeCommunityRequirementText: {
    color: '#8fa3c7',
    fontSize: 11,
    lineHeight: 17,
    marginTop: 8,
  },
  routeCommunityThumbRow: {
    gap: 10,
    marginTop: 12,
    paddingRight: 4,
  },
  routeCommunityThumb: {
    width: 74,
    height: 74,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0b1119',
  },
  routeCommunityThumbLarge: {
    width: 176,
    height: 132,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0b1119',
  },
  routeCommunityThumbImage: {
    resizeMode: 'cover',
  },
  routeCommunityThumbOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(3, 7, 12, 0.18)',
  },
  routeCommunityThumbMeta: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(5, 10, 16, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  routeCommunityThumbMetaText: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '700',
  },
  routeSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
  },
  routeSummaryItem: {
    minWidth: '47%',
    backgroundColor: 'rgba(255,255,255,0.028)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  routeSummaryLabel: {
    color: '#8e9ed4',
    fontSize: 11,
    letterSpacing: 0.2,
  },
  routeSummaryValue: {
    color: '#f5f8ff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  routeWorthTitle: {
    color: '#e2e8ff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 12,
  },
  routeWorthText: {
    color: '#b8c4ef',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
  },
  startRouteHint: {
    color: '#f0f6ff',
    fontSize: 12,
    marginTop: 4,
    opacity: 0.86,
  },
  profileSummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 16,
    marginBottom: 18,
  },
  mapHeroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  mapHeroHelper: {
    color: '#9ca9d6',
    fontSize: 12,
    fontWeight: '600',
  },
  mapPulse: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 4,
    borderColor: 'rgba(125, 211, 252, 0.45)',
    backgroundColor: '#e2e8ff',
    position: 'absolute',
    left: '34%',
    top: '48%',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 14,
  },
  mapRouteCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#2c3244',
    marginBottom: 12,
    overflow: 'hidden',
    flexDirection: 'row',
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 15,
    elevation: 4,
  },
  mapRouteAccent: {
    width: 6,
  },
  mapRouteContent: {
    flex: 1,
    padding: 16,
  },
  driveModeHeroCard: {
    backgroundColor: '#0d0f14',
    borderRadius: 32,
    padding: 22,
    borderWidth: 1,
    borderColor: '#3a4255',
    marginBottom: 16,
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 6,
    overflow: 'hidden',
  },
  liveDriveHeroCard: {
    marginBottom: 16,
  },
  driveModeStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  driveModeLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0b0d12',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#22d3ee',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  driveModeLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 10,
  },
  driveModeLiveText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  driveModeRouteTag: {
    color: '#9ca9d6',
    fontSize: 12,
    fontWeight: '700',
  },
  driveModeRouteName: {
    color: '#f4f8ff',
    fontSize: 26,
    fontWeight: '800',
    marginTop: 2,
    marginBottom: 14,
  },
  liveDriveSummaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  liveDriveSummaryCard: {
    flex: 1,
    backgroundColor: '#090d14',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#223148',
    padding: 16,
  },
  liveDriveSummaryCardLive: {
    borderColor: 'rgba(34, 211, 238, 0.48)',
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
  },
  liveDriveSummaryValue: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  liveDriveMapPanel: {
    backgroundColor: '#0b0d12',
    borderRadius: 30,
    borderWidth: 1,
    padding: 18,
    marginBottom: 18,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
  },
  liveDriveMapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  liveDriveMapHelper: {
    color: '#9ca9d6',
    fontSize: 12,
    marginLeft: 12,
    flex: 1,
    textAlign: 'right',
  },
  liveDriveMapCanvas: {
    height: 292,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#05070c',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  liveDriveMapOverlayTop: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    alignItems: 'flex-start',
  },
  liveDriveTurnPill: {
    backgroundColor: 'rgba(5, 10, 18, 0.92)',
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#32415f',
  },
  liveDriveCompletionWrap: {
    position: 'absolute',
    right: 12,
    bottom: 12,
  },
  liveTelemetryCard: {
    backgroundColor: '#0c0f15',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#223148',
    padding: 20,
    marginBottom: 18,
    overflow: 'hidden',
  },
  liveTelemetryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  liveTelemetryHeaderValue: {
    color: '#9ca9d6',
    fontSize: 12,
    fontWeight: '700',
  },
  liveTelemetryHeaderValueActive: {
    color: '#67e8f9',
  },
  liveTelemetryBody: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liveTelemetryMetricColumn: {
    flex: 1,
    gap: 12,
    marginLeft: 16,
  },
  liveTelemetryMetricCard: {
    backgroundColor: '#090d14',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1f2937',
    padding: 16,
  },
  liveTelemetryMetricValue: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  speedGaugeShell: {
    width: 188,
    height: 188,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedGaugeCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedGaugeValue: {
    color: '#f8fbff',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  speedGaugeUnit: {
    color: '#9ca9d6',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginTop: 4,
  },
  liveDriveBottomGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  liveDriveInfoCard: {
    width: '48%',
    backgroundColor: '#0d1017',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#253044',
    padding: 18,
  },
  liveDriveInfoValue: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 8,
  },
  driveModeProgressCard: {
    backgroundColor: '#0b0d12',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#355165',
    marginTop: 12,
  },
  driveModeProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#1a1b25',
    marginTop: 8,
    marginBottom: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#3a3448',
  },
  driveModeProgressFill: {
    height: '100%',
    borderRadius: 999,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  driveModeProgressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  driveModeProgressText: {
    color: '#dbe8ff',
    fontSize: 12,
    fontWeight: '700',
  },
  driveModeMapMockPremium: {
    height: 240,
    backgroundColor: '#0a0c11',
    borderRadius: 26,
    marginTop: 18,
    overflow: 'hidden',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#434156',
  },
  driveModeProgressLineLong: {
    height: 6,
    width: '76%',
    borderRadius: 999,
    alignSelf: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  driveModeProgressLineShort: {
    position: 'absolute',
    height: 4,
    width: '38%',
    borderRadius: 999,
    left: '24%',
    top: '58%',
    transform: [{ rotate: '18deg' }],
  },
  driveModeDotLarge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    position: 'absolute',
    right: '18%',
    top: '42%',
    borderWidth: 4,
    borderColor: '#e2e8ff',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
  },
  driveModeStatsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  driveModeStatCard: {
    flex: 1,
    backgroundColor: '#0d0f14',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#3a4255',
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 13,
    elevation: 4,
  },
  driveModeStatValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 8,
  },
  achievementSummaryCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.72)',
    borderRadius: 32,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    marginBottom: 18,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 3,
    overflow: 'hidden',
  },
  achievementSummaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  achievementSummaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 16,
  },
  achievementSummaryTextWrap: {
    flex: 1,
  },
  achievementSummaryValue: {
    color: '#ffffff',
    fontSize: 40,
    fontWeight: '800',
  },
  achievementSummaryHelper: {
    color: '#9aa5b9',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  achievementSummarySubcopy: {
    color: '#d0d8e8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  achievementSummaryStatusCard: {
    minWidth: 84,
    alignItems: 'flex-end',
    backgroundColor: 'rgba(255, 255, 255, 0.025)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.038)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  achievementSummaryStatusLabel: {
    color: '#8fa0c7',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  achievementSummaryStatusValue: {
    color: '#f8fbff',
    fontSize: 24,
    fontWeight: '800',
    marginTop: 8,
  },
  achievementSummaryChartCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.018)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.032)',
    padding: 18,
    overflow: 'hidden',
  },
  achievementSummaryChartGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 18,
  },
  achievementSummaryChartCardWide: {
    width: '100%',
  },
  achievementSummaryChartCardHalf: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 154,
    maxWidth: '100%',
  },
  achievementSummaryPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  achievementSummaryPill: {
    flex: 1,
    minWidth: '46%',
    backgroundColor: 'rgba(255, 255, 255, 0.024)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  achievementSummaryPillLabel: {
    color: '#8fa0c7',
    fontSize: 10,
    letterSpacing: 0.25,
  },
  achievementSummaryPillValue: {
    color: '#f8fbff',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 5,
    lineHeight: 18,
  },
  closeUnlockRow: {
    flexDirection: 'column',
    gap: 12,
  },
  achievementCompactSection: {
    marginBottom: 18,
  },
  achievementCompactSectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    marginBottom: 12,
    gap: 8,
  },
  achievementCompactSectionTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
  },
  achievementCompactSectionMeta: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.45,
  },
  achievementArchiveAction: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.28)',
    backgroundColor: 'rgba(10, 16, 24, 0.82)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  achievementArchiveActionText: {
    color: '#dbeafe',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  achievementArchiveHeaderCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.78)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    padding: 16,
    marginBottom: 16,
  },
  achievementArchiveHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  achievementArchiveBackButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  achievementArchiveBackButtonText: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  achievementArchiveHeaderTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  achievementArchiveChipRow: {
    gap: 8,
    paddingRight: 10,
    paddingBottom: 8,
  },
  achievementArchiveChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  achievementArchiveChipActive: {
    backgroundColor: 'rgba(14, 24, 38, 0.92)',
    borderColor: 'rgba(96, 165, 250, 0.34)',
  },
  achievementArchiveChipText: {
    color: '#b9c6dc',
    fontSize: 11,
    fontWeight: '700',
  },
  achievementArchiveChipTextActive: {
    color: '#eef4ff',
  },
  achievementArchiveEmptyCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.72)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    padding: 18,
    marginBottom: 16,
  },
  secretAchievementRevealCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: 'rgba(4, 7, 12, 0.96)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.22)',
    padding: 22,
    overflow: 'hidden',
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 26,
    elevation: 8,
  },
  secretAchievementRevealEyebrow: {
    color: '#d8b4fe',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  secretAchievementRevealTitle: {
    color: '#f8fbff',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 12,
  },
  secretAchievementRevealGoal: {
    color: '#d6e1f4',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
  },
  secretAchievementRevealMetaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  secretAchievementRevealPill: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  secretAchievementRevealPillValue: {
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  secretAchievementRevealHelper: {
    color: '#aebad0',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 16,
    marginBottom: 18,
  },
  secretAchievementRevealButton: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.34)',
    backgroundColor: 'rgba(18, 24, 36, 0.94)',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secretAchievementRevealButtonText: {
    color: '#f3e8ff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  closeUnlockCard: {
    flex: 1,
    backgroundColor: 'rgba(8, 10, 14, 0.72)',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.035)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 2,
    overflow: 'hidden',
  },
  achievementInsightTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 12,
  },
  achievementInsightBody: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
  },
  achievementInsightTextWrap: {
    flex: 1,
    marginLeft: 12,
  },
  achievementInsightValueGroup: {
    flex: 1,
    justifyContent: 'center',
  },
  achievementInsightTargetCard: {
    minWidth: 148,
    justifyContent: 'center',
  },
  closeUnlockValue: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '800',
    marginBottom: 4,
  },
  achievementInsightMeta: {
    color: '#cdbfe5',
    fontSize: 11,
    marginTop: 6,
  },
  historyHeroCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.52)',
    borderRadius: 34,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    marginBottom: 18,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 3,
    overflow: 'hidden',
  },
  historyTrendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  historyHighlightRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 18,
  },
  historyHighlightCard: {
    flex: 1,
    minWidth: 148,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.028)',
    padding: 18,
    overflow: 'hidden',
  },
  historyHighlightCardHalf: {
    width: '48%',
    flexBasis: '48%',
    flexGrow: 0,
  },
  historyHighlightCardWarm: {
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  historyHighlightCardSuccess: {
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  historyHighlightLabel: {
    color: '#8fa0c7',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  historyHighlightValue: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
    lineHeight: 24,
  },
  historyTrendCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.48)',
    borderRadius: 30,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
    overflow: 'hidden',
  },
  historyTrendCardHalf: {
    width: '48%',
    minWidth: 164,
  },
  historyTrendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    marginBottom: 10,
    gap: 8,
  },
  historyTimeline: {
    gap: 14,
  },
  historyTimelineCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.5)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.038)',
    overflow: 'hidden',
    flexDirection: 'row',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  historySummaryBand: {
    marginBottom: 18,
  },
  historySummaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  historyTimelineAccent: {
    width: 6,
    alignSelf: 'stretch',
  },
  historyTimelineBody: {
    flex: 1,
    padding: 20,
  },
  historyTimelineTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  historyTimelineRoute: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
    marginRight: 10,
    minWidth: 0,
    lineHeight: 24,
  },
  historyTimelineRegion: {
    color: '#97a3b8',
    fontSize: 12,
    marginTop: 5,
  },
  historyTimelineMetricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 12,
  },
  historyTimelineMetric: {
    color: '#dbeafe',
    fontSize: 11,
    fontWeight: '700',
  },
  historyTimelineFooter: {
    flexDirection: 'row',
    marginTop: 14,
  },
  historyHeroValue: {
    color: '#ffffff',
    fontSize: 44,
    fontWeight: '800',
    marginTop: 10,
  },
  historyHeroHelper: {
    color: '#97a3b8',
    fontSize: 12,
    marginTop: 10,
  },
  chartHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chartHelperText: {
    color: '#9eacbd',
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
    lineHeight: 17,
  },
  historyDriveCard: {
    backgroundColor: 'rgba(10, 13, 18, 0.62)',
    borderRadius: 28,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 4,
    overflow: 'hidden',
  },
  historyDriveTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyDriveTagRow: {
    flexDirection: 'row',
    marginTop: 12,
  },
  historyTagPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  historyTagText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  realMapScreen: {
    flex: 1,
    backgroundColor: '#04060b',
  },
  realMap: {
    flex: 1,
  },
  realMapTopFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 116,
    backgroundColor: 'rgba(4, 6, 11, 0.08)',
  },
  realMapBottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 92,
    backgroundColor: 'rgba(4, 6, 11, 0.06)',
  },
  realMapOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'space-between',
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  realMapHeaderShell: {
    gap: 12,
    zIndex: 4,
  },
  exploreModeSwitch: {
    flexDirection: 'row',
    backgroundColor: 'rgba(8, 12, 18, 0.34)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    padding: 3,
    gap: 4,
    marginTop: 6,
  },
  exploreModeOption: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreModeOptionActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  exploreModeText: {
    color: '#95a3bb',
    fontSize: 12,
    fontWeight: '700',
  },
  exploreModeTextActive: {
    color: '#f8fbff',
  },
  realMapHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  realMapTitleWrap: {
    flex: 1,
    marginRight: 14,
  },
  realMapEyebrow: {
    color: '#8c98ab',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  realMapTitle: {
    color: '#f5f7fb',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 5,
    letterSpacing: -0.45,
  },
  realMapSubtitle: {
    color: '#9aa7ba',
    fontSize: 11,
    marginTop: 6,
  },
  exploreSearchShell: {
    backgroundColor: 'rgba(8, 12, 18, 0.38)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 4,
  },
  exploreSearchInput: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 10,
  },
  exploreSearchHint: {
    color: '#7f8a9d',
    fontSize: 10,
  },
  exploreSearchResultsCard: {
    backgroundColor: 'rgba(8, 10, 14, 0.74)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    overflow: 'hidden',
  },
  exploreSearchEmpty: {
    color: '#9db0cf',
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  exploreRecentSearchRow: {
    gap: 8,
    paddingRight: 10,
  },
  exploreRecentSearchChip: {
    backgroundColor: 'rgba(5, 10, 18, 0.94)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#233145',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  exploreRecentSearchChipText: {
    color: '#d8e4fb',
    fontSize: 11,
    fontWeight: '700',
  },
  realMapControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  realMapLiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  realMapLiveActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  realMapStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(8, 12, 18, 0.46)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  realMapStatusPillActive: {
    borderColor: 'rgba(34, 211, 238, 0.24)',
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  realMapStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22d3ee',
    marginRight: 8,
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.58,
    shadowRadius: 8,
  },
  realMapStatusText: {
    color: '#eef4ff',
    fontSize: 11,
    fontWeight: '700',
  },
  mapCenterButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(7, 12, 18, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  mapCenterButtonActive: {
    backgroundColor: 'rgba(10, 18, 32, 0.92)',
    borderColor: 'rgba(96, 165, 250, 0.4)',
    shadowOpacity: 0.28,
    shadowRadius: 22,
  },
  realMapRecenterButton: {
    backgroundColor: 'rgba(8, 12, 18, 0.46)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  realMapRecenterButtonText: {
    color: '#d7e1f2',
    fontSize: 11,
    fontWeight: '700',
  },
  realMapRecenterButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderColor: 'rgba(96, 165, 250, 0.34)',
  },
  realMapRecenterButtonTextActive: {
    color: '#eff6ff',
  },
  realMapStatePill: {
    backgroundColor: 'rgba(8, 12, 18, 0.46)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  realMapStatePillManual: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderColor: 'rgba(251, 191, 36, 0.34)',
  },
  realMapStatePillText: {
    color: '#cfd9eb',
    fontSize: 11,
    fontWeight: '700',
  },
  realMapStatePillTextManual: {
    color: '#fde68a',
  },
  realMapPrimaryControl: {
    minWidth: 118,
    backgroundColor: 'rgba(8, 12, 18, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 9,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  realMapPrimaryControlActive: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#3b82f6',
    shadowOpacity: 0.02,
  },
  realMapPrimaryControlText: {
    color: '#d6deec',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.7,
  },
  realMapPrimaryControlTextActive: {
    color: '#f8fbff',
  },
  realMapFilterControl: {
    minWidth: 76,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8, 12, 18, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 14,
  },
  realMapFilterControlActive: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#7c3aed',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  realMapFilterControlText: {
    color: '#d6deec',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  realMapFilterControlTextActive: {
    color: '#f4edff',
  },
  realMapFilterRow: {
    gap: 8,
    paddingRight: 10,
  },
  realMapFilterChip: {
    backgroundColor: 'rgba(8, 12, 18, 0.28)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  realMapFilterChipActive: {
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  realMapFilterChipText: {
    color: '#a6b2c6',
    fontSize: 11,
    fontWeight: '600',
  },
  realMapFilterChipTextActive: {
    color: '#eef4ff',
  },
  realMapMiddleStack: {
    position: 'absolute',
    left: 16,
    bottom: 152,
    alignItems: 'flex-start',
    gap: 6,
    zIndex: 6,
  },
  mapRecordingControlRow: {
    alignItems: 'flex-start',
  },
  mapRecordingPill: {
    backgroundColor: 'rgba(5, 10, 18, 0.82)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#223449',
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  mapRecordingPillActive: {
    backgroundColor: 'rgba(12, 24, 20, 0.88)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#22c55e',
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  mapRecordingPillText: {
    color: '#e7f5ff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.24,
  },
  realMapSpeedMiniCard: {
    minWidth: 78,
    backgroundColor: 'rgba(7, 10, 16, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.035)',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 8,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
  },
  realMapSpeedMiniLabel: {
    color: '#8fa3c7',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  realMapSpeedMiniRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
  },
  realMapSpeedMiniValue: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  realMapSpeedMiniUnit: {
    color: '#d5e1f5',
    fontSize: 9,
    fontWeight: '700',
    marginLeft: 5,
    marginBottom: 4,
  },
  realMapSpeedMiniMeta: {
    color: '#8fa3c7',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
  },
  poiCategoryShortcutRow: {
    gap: 8,
    right: 20,
    paddingRight: 10,
  },
  poiCategoryShortcutChip: {
    backgroundColor: 'rgba(5, 10, 18, 0.92)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#223146',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  poiCategoryShortcutChipActive: {
    borderColor: '#22d3ee',
    backgroundColor: 'rgba(8, 18, 28, 0.96)',
  },
  poiCategoryShortcutText: {
    color: '#b9cae8',
    fontSize: 11,
    fontWeight: '700',
  },
  poiCategoryShortcutTextActive: {
    color: '#f0fbff',
  },
  realMapSpeedCard: {
    width: 196,
    backgroundColor: 'rgba(4, 8, 14, 0.95)',
    borderWidth: 1,
    borderColor: '#183344',
    borderRadius: 28,
    padding: 14,
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
  },
  realMapSpeedCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  realMapSpeedCardHeading: {
    color: '#67e8f9',
    fontSize: 12,
    fontWeight: '700',
  },
  realMapSpeedCardMeta: {
    color: '#a7b4cf',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 8,
  },
  realMapBottomSheet: {
    backgroundColor: 'rgba(4, 8, 14, 0.86)',
    borderWidth: 1,
    borderColor: '#1a2538',
    borderRadius: 26,
    paddingTop: 14,
    paddingBottom: 16,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
  },
  realMapBottomSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 14,
  },
  realMapBottomSheetMeta: {
    color: '#8fa3c7',
    fontSize: 11,
    fontWeight: '600',
  },
  realMapCardRow: {
    gap: 12,
    paddingHorizontal: 16,
    paddingRight: 24,
  },
  realMapRouteCard: {
    width: 210,
    backgroundColor: 'rgba(4, 7, 12, 0.95)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    padding: 15,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.22,
    shadowRadius: 26,
    elevation: 9,
    overflow: 'hidden',
  },
  realMapRouteCardSelected: {
    backgroundColor: 'rgba(5, 9, 14, 0.985)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  realMapRouteCardAccent: {
    width: 44,
    height: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  realMapRouteMedia: {
    height: 88,
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 12,
  },
  realMapRouteMediaContent: {
    justifyContent: 'flex-end',
    padding: 10,
  },
  realMapRouteMediaImage: {
    borderRadius: 18,
  },
  realMapRouteMediaOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 8, 12, 0.5)',
  },
  realMapRouteMediaCaption: {
    color: '#eef4ff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  realMapRouteCardTag: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginBottom: 6,
  },
  realMapRouteCardTitle: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '800',
  },
  realMapRouteCardMeta: {
    color: '#acb9d0',
    fontSize: 12,
    marginTop: 8,
  },
  realMapRoutePin: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    backgroundColor: 'rgba(5, 10, 18, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.46,
    shadowRadius: 16,
  },
  realMapRoutePinActive: {
    shadowOpacity: 0.72,
    shadowRadius: 22,
    transform: [{ scale: 1.06 }],
  },
  realMapRoutePinStart: {
    backgroundColor: 'rgba(6, 12, 18, 0.96)',
  },
  realMapRoutePinStartCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#f8fafc',
  },
  realMapRoutePinCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  realMapWaypointMarker: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 7,
    backgroundColor: 'rgba(5, 10, 18, 0.94)',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  realMapWaypointMarkerActive: {
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.68,
    shadowRadius: 18,
  },
  realMapWaypointMarkerText: {
    fontSize: 11,
    fontWeight: '800',
  },
  realMapSelectedRouteCard: {
    marginHorizontal: 16,
    backgroundColor: 'rgba(4, 7, 12, 0.985)',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.115)',
    padding: 16,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.28,
    shadowRadius: 32,
  },
  realMapSelectedRouteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  realMapSelectedRouteTitle: {
    color: '#f8fbff',
    fontSize: 19,
    fontWeight: '800',
    marginTop: 4,
  },
  realMapSelectedRouteMeta: {
    color: '#91a5c9',
    fontSize: 12,
    marginTop: 8,
  },
  realMapSelectedRouteActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  realMapSelectedRouteDismissButton: {
    minHeight: 30,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.055)',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  realMapSelectedRouteDismissText: {
    color: '#e6eefb',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  exploreFloatingActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  plannerSelectedRouteDescription: {
    color: '#d6e1f4',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  plannerPoiPillRow: {
    gap: 8,
    paddingTop: 12,
    paddingRight: 12,
  },
  plannerPoiPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  plannerPoiPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  poiSheetControlRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 2,
  },
  poiSheetControlChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.028)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  poiSheetControlChipActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderColor: 'rgba(255, 255, 255, 0.075)',
  },
  poiSheetControlText: {
    color: '#aab5c8',
    fontSize: 10,
    fontWeight: '700',
  },
  poiSheetControlTextActive: {
    color: '#eef4ff',
  },
  realMapSecondaryAction: {
    flex: 1,
    height: 40,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    backgroundColor: 'rgba(12, 17, 25, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  realMapSecondaryActionText: {
    color: '#eef4ff',
    fontSize: 12,
    fontWeight: '800',
  },
  realMapPrimaryAction: {
    flex: 1,
    height: 40,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: 'rgba(11, 20, 31, 0.985)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  realMapPrimaryActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  realMapUserMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(6, 182, 212, 0.12)',
    borderWidth: 1,
    borderColor: '#67e8f9',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  vehiclePuckWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehiclePuckGlow: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(8, 16, 30, 0.3)',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  vehiclePuckGlowMoving: {
    width: 36,
    height: 36,
    borderRadius: 18,
    shadowOpacity: 0.3,
    shadowRadius: 16,
  },
  vehiclePuckShell: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(7, 11, 18, 0.94)',
    borderWidth: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehiclePuckShellMoving: {
    borderRadius: 10,
    transform: [{ rotate: '45deg' }],
  },
  vehiclePuckHeading: {
    position: 'absolute',
    top: 2.8,
    width: 6,
    height: 6,
    borderRadius: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  vehiclePuckCore: {
    width: 12,
    height: 12,
    borderRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
  },
  vehiclePuckInner: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#f8fbff',
  },
  realMapUserMarkerCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ecfeff',
  },
  realMapUserMarkerDrive: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  realMapUserMarkerDriveArrow: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#67e8f9',
  },
  realMapUserMarkerDriveTrail: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(6, 182, 212, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(102, 232, 249, 0.4)',
  },
  realMapDestinationMarker: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(5, 10, 18, 0.96)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
  },
  realMapDestinationMarkerCore: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  mapMarkerWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  poiMarker: {
    minWidth: 28,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 7,
    backgroundColor: 'rgba(5, 10, 18, 0.96)',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.18,
    shadowRadius: 7,
  },
  poiMarkerText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  poiFilterRow: {
    gap: 8,
    paddingRight: 10,
  },
  poiFilterChip: {
    backgroundColor: 'rgba(4, 8, 14, 0.9)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#312446',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  poiFilterChipActive: {
    backgroundColor: 'rgba(18, 11, 30, 0.94)',
    borderColor: '#a855f7',
  },
  poiFilterChipText: {
    color: '#c8b8ea',
    fontSize: 12,
    fontWeight: '700',
  },
  poiFilterChipTextActive: {
    color: '#f5efff',
  },
  realMapPoiCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 224,
    backgroundColor: 'rgba(8, 12, 18, 0.78)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.035)',
    padding: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  realMapPoiTitle: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
  },
  realMapPoiMeta: {
    color: '#9eb1cf',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  mapFallbackSurface: {
    flex: 1,
    backgroundColor: '#04070d',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  mapFallbackSurfaceCompact: {
    paddingTop: 88,
    paddingBottom: 88,
  },
  mapFallbackGlow: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    alignSelf: 'center',
    top: '26%',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 42,
  },
  mapFallbackCard: {
    backgroundColor: 'rgba(5, 10, 18, 0.86)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#213247',
    padding: 20,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.24,
    shadowRadius: 24,
  },
  mapFallbackCardCompact: {
    marginHorizontal: 12,
  },
  mapFallbackTitle: {
    color: '#f8fbff',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 8,
  },
  mapFallbackMessage: {
    color: '#d8e4fb',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 10,
  },
  mapFallbackDetail: {
    color: '#9cb0d0',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
  mapTelemetrySheetShell: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 18,
    maxHeight: MAP_TELEMETRY_SHEET_MAX_HEIGHT,
    backgroundColor: 'rgba(6, 9, 14, 0.98)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 34,
    paddingBottom: 20,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.24,
    shadowRadius: 32,
    overflow: 'hidden',
    zIndex: 24,
    elevation: 20,
  },
  mapTelemetrySheetHandle: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  mapTelemetrySheetTapZone: {
    minHeight: 78,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    justifyContent: 'center',
  },
  mapTelemetrySheetGrabber: {
    alignSelf: 'center',
    width: 50,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    marginBottom: 12,
  },
  mapTelemetrySheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mapTelemetrySheetSummary: {
    color: '#c7d1e0',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  mapTelemetrySheetExpandedContent: {
    paddingTop: 12,
    paddingBottom: 12,
  },
  mapTelemetrySheetExpandedScroll: {
    maxHeight: MAP_TELEMETRY_SHEET_MAX_HEIGHT - 82,
  },
  sheetSelectionCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: 'rgba(4, 7, 12, 0.965)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    padding: 15,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  sheetSelectionHelper: {
    color: '#7f8da5',
    fontSize: 11,
    marginTop: 8,
  },
  plannerRouteSheetShell: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 18,
    maxHeight: PLANNER_SHEET_MAX_HEIGHT,
    backgroundColor: 'rgba(4, 7, 12, 0.985)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 34,
    paddingBottom: 20,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.28,
    shadowRadius: 34,
    overflow: 'hidden',
    zIndex: 24,
    elevation: 20,
  },
  plannerSheetExpandedScroll: {
    maxHeight: PLANNER_SHEET_MAX_HEIGHT - 82,
  },
  exploreDestinationSheetCard: {
    marginHorizontal: 16,
    backgroundColor: 'rgba(4, 7, 12, 0.95)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    padding: 15,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 22,
  },
  exploreSuggestedRouteCard: {
    marginTop: 14,
    backgroundColor: 'rgba(8, 12, 18, 0.92)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    padding: 15,
  },
  exploreSuggestedRouteTitle: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
  },
  realDriveScreen: {
    flex: 1,
    backgroundColor: '#04060b',
  },
  realDriveMap: {
    flex: 1,
  },
  realDriveTopFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 188,
    backgroundColor: 'rgba(3, 5, 10, 0.06)',
  },
  realDriveBottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 320,
    backgroundColor: 'rgba(3, 5, 10, 0.08)',
  },
  realDriveOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  realDriveGuidanceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 12, 18, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 24,
    paddingHorizontal: 13,
    paddingVertical: 12,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
  },
  realDriveMapControlRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    marginBottom: 4,
  },
  realDriveMapStatePill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    backgroundColor: 'rgba(9, 12, 18, 0.52)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  realDriveMapStatePillManual: {
    borderColor: 'rgba(251, 191, 36, 0.34)',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
  realDriveMapStateText: {
    color: '#d9e2f2',
    fontSize: 11,
    fontWeight: '700',
  },
  realDriveMapStateTextManual: {
    color: '#fde68a',
  },
  realDriveMapActionButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    backgroundColor: 'rgba(9, 12, 18, 0.52)',
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  realDriveMapActionButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderColor: 'rgba(96, 165, 250, 0.34)',
  },
  realDriveMapActionButtonText: {
    color: '#eaf0fb',
    fontSize: 11,
    fontWeight: '700',
  },
  realDriveMapActionButtonTextActive: {
    color: '#eff6ff',
  },
  realDriveGuidanceIconShell: {
    width: 48,
    height: 48,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  realDriveGuidanceIcon: {
    fontSize: 25,
    fontWeight: '800',
  },
  realDriveGuidanceContent: {
    flex: 1,
    marginRight: 12,
  },
  realDriveGuidanceRoad: {
    color: '#f8fbff',
    fontSize: 15,
    fontWeight: '800',
  },
  realDriveGuidanceDistance: {
    color: '#9ba9bf',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  realDriveGuidanceMeta: {
    alignItems: 'flex-end',
    gap: 7,
  },
  realDriveGuidanceMetaStack: {
    alignItems: 'flex-end',
  },
  realDriveGuidanceMetaLabel: {
    color: '#8290a7',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  realDriveGuidanceMetaValue: {
    color: '#f3f7ff',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3,
  },
  realDriveHeaderStack: {
    gap: 12,
  },
  realDriveTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  realDriveBackButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(9, 12, 18, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    marginRight: 12,
  },
  realDriveBackButtonText: {
    color: '#f8fbff',
    fontSize: 28,
    fontWeight: '400',
    marginTop: -3,
  },
  realDriveTitleWrap: {
    flex: 1,
    marginRight: 12,
  },
  realDriveEyebrow: {
    color: '#8792a5',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  realDriveTitle: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  realDriveLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(9, 12, 18, 0.26)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  realDriveLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22d3ee',
    marginRight: 8,
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  realDriveLiveBadgeText: {
    color: '#eef5ff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  realDriveTelemetryBar: {
    flexDirection: 'row',
    gap: 10,
  },
  realDriveTelemetryPill: {
    flex: 1,
    backgroundColor: 'rgba(9, 12, 18, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  realDriveTelemetryLabel: {
    color: '#90a0bb',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  realDriveTelemetryValue: {
    color: '#f8fbff',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 5,
  },
  realDriveSpeedHud: {
    position: 'absolute',
    left: 18,
    bottom: 98,
    minWidth: 106,
    backgroundColor: 'rgba(9, 12, 18, 0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 24,
    paddingHorizontal: 13,
    paddingVertical: 11,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
  },
  realDriveSpeedHudLabel: {
    color: '#8f9db6',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.95,
  },
  realDriveSpeedHudRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 4,
  },
  realDriveSpeedHudValue: {
    fontSize: 31,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  realDriveSpeedHudUnit: {
    color: '#d5dff0',
    fontSize: 10,
    fontWeight: '700',
    marginLeft: 6,
    marginBottom: 6,
  },
  realDriveControlDock: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: 'rgba(9, 12, 18, 0.34)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 26,
    padding: 10,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
  },
  realDriveControlButton: {
    minWidth: '31%',
    flexGrow: 1,
    height: 42,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  realDriveControlButtonDanger: {
    borderColor: 'rgba(248, 113, 113, 0.28)',
    backgroundColor: 'rgba(248, 113, 113, 0.08)',
  },
  realDriveControlButtonText: {
    color: '#eaf0fb',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  realDriveSpeedCard: {
    alignSelf: 'flex-end',
    width: 230,
    backgroundColor: 'rgba(4, 8, 14, 0.95)',
    borderWidth: 1,
    borderColor: '#1a3444',
    borderRadius: 28,
    padding: 16,
    shadowColor: '#22d3ee',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
  },
  realDriveSpeedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  realDriveSpeedHeaderMeta: {
    color: '#8fe8f5',
    fontSize: 11,
    fontWeight: '700',
  },
  realDriveSpeedFooter: {
    color: '#a7b4cf',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 10,
  },
  realDriveBottomSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    maxHeight: DRIVE_SHEET_MAX_HEIGHT,
    backgroundColor: 'rgba(6, 9, 14, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 34,
    paddingBottom: 20,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 26,
    overflow: 'hidden',
    zIndex: 28,
    elevation: 24,
  },
  driveSheetExpandedScroll: {
    maxHeight: DRIVE_SHEET_MAX_HEIGHT - 108,
  },
  realDriveSheetHandle: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.03)',
  },
  realDriveSheetTapZone: {
    minHeight: 96,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    justifyContent: 'center',
  },
  realDriveSheetGrabber: {
    alignSelf: 'center',
    width: 52,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.11)',
    marginBottom: 12,
  },
  realDriveBottomSheetPreviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  realDriveBottomSheetSpeedBlock: {
    minWidth: 116,
  },
  realDriveBottomSheetPreviewMeta: {
    flex: 1,
    alignItems: 'flex-end',
  },
  realDriveBottomSheetPreviewMetaLabel: {
    color: '#8290a7',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  realDriveBottomSheetPreviewMetaValue: {
    color: '#f3f7ff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 5,
  },
  realDriveBottomSheetPreviewSummary: {
    color: '#aab5c8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 8,
  },
  realDriveBottomSheetContent: {
    paddingTop: 14,
    paddingBottom: 14,
  },
  realDriveBottomSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  realDriveBottomSheetTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  realDriveBottomSheetMeta: {
    color: '#8fa3c7',
    fontSize: 11,
    fontWeight: '600',
  },
  realDriveTurnText: {
    color: '#f8fbff',
    fontSize: 17,
    fontWeight: '800',
    paddingHorizontal: 16,
    marginTop: 8,
    lineHeight: 24,
  },
  realDriveCheckpointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  realDriveCheckpointPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  realDriveCheckpointLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  realDriveCheckpointText: {
    flex: 1,
    color: '#a7b4cf',
    fontSize: 12,
    fontWeight: '600',
  },
  realDriveBottomSheetSummaryText: {
    color: '#a7b4cf',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  realDriveProgressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 10,
  },
  realDriveProgressMeta: {
    color: '#a7b4cf',
    fontSize: 11,
    fontWeight: '600',
  },
  realDriveProgressTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(255, 255, 255, 0.05)',
    marginHorizontal: 16,
    marginTop: 0,
  },
  realDriveProgressFill: {
    shadowOpacity: 0.48,
    shadowRadius: 10,
  },
  realDriveMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 16,
    marginTop: 16,
    marginBottom: 16,
  },
  realDriveMetricCard: {
    width: '48%',
    backgroundColor: 'rgba(255, 255, 255, 0.022)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.032)',
    borderRadius: 22,
    padding: 14,
  },
  realDriveMetricValue: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 8,
  },
  realDriveBottomSheetActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  realDriveStartMarker: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#e2e8f0',
    borderWidth: 2.5,
    borderColor: '#020617',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.72,
    shadowRadius: 16,
  },
  realDriveEndMarker: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(4, 8, 14, 0.95)',
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  realDriveEndMarkerCore: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  realDriveVehicleMarker: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(4, 8, 14, 0.94)',
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.38,
    shadowRadius: 12,
  },
  realDriveVehicleMarkerCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  routeLibraryHelperLine: {
    color: '#8fa3c7',
    fontSize: 11,
    marginTop: 8,
  },
  routeLibraryMetricRow: {
    flexDirection: 'row',
    gap: 8,
  },
  routeLibraryMetricPill: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.026)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  routeLibraryMetricValue: {
    color: '#f8fbff',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 5,
  },
  routeLibraryTagPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.024)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
  },
  routeLibraryTagText: {
    color: '#c8d4e8',
    fontSize: 11,
    fontWeight: '600',
  },
  routeLibraryLocationLine: {
    color: '#90a0ba',
    fontSize: 12,
    marginTop: 6,
    marginBottom: 2,
  },
  routeLibraryFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
    gap: 10,
  },
  routeLibraryFooterMeta: {
    color: '#c6d3e6',
    fontSize: 12,
    flex: 1,
  },
  routeLibraryActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  routeLibraryActionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    backgroundColor: 'rgba(9, 17, 26, 0.82)',
  },
  routeLibraryActionText: {
    color: '#d8e4fb',
    fontSize: 11,
    fontWeight: '700',
  },
  routeLibraryControlRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  routesV2ActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  routeLibraryControlPill: {
    width: '48%',
    backgroundColor: 'rgba(10, 13, 18, 0.48)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  routeLibraryControlValue: {
    color: '#f8fbff',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
  },
  routeLibraryFilterStack: {
    gap: 14,
    marginBottom: 22,
  },
  routeLibraryFilterGroup: {
    gap: 8,
  },
  routeLibraryFilterRow: {
    gap: 10,
    paddingRight: 10,
  },
  routeLibraryFilterChip: {
    backgroundColor: 'rgba(10, 13, 18, 0.46)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  routeLibraryFilterChipActive: {
    backgroundColor: 'rgba(18, 26, 40, 0.88)',
    borderColor: 'rgba(96, 165, 250, 0.4)',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  routeLibraryFilterChipText: {
    color: '#b8c4d8',
    fontSize: 12,
    fontWeight: '700',
  },
  routeLibraryFilterChipTextActive: {
    color: '#eef4ff',
  },
  routeLibraryEmptyCard: {
    backgroundColor: 'rgba(4, 7, 12, 0.95)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    padding: 19,
    marginBottom: 16,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.19,
    shadowRadius: 24,
  },
  routeLibraryEmptyTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  routeLibraryEmptyHelper: {
    color: '#9fb0c8',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  routeUnlockRow: {
    gap: 12,
    paddingBottom: 12,
    marginBottom: 8,
  },
  routeUnlockCard: {
    width: Math.min(SCREEN_WIDTH - 72, 320),
    backgroundColor: 'rgba(4, 7, 12, 0.94)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    padding: 17,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 8,
  },
  routeUnlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  routeUnlockProgressValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  routeUnlockHelper: {
    color: '#b8c6dc',
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  routeUnlockTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
    overflow: 'hidden',
    marginTop: 14,
  },
  routeUnlockFill: {
    height: '100%',
    borderRadius: 999,
  },
  routeUnlockAction: {
    alignSelf: 'flex-start',
    marginTop: 14,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(10, 16, 24, 0.94)',
  },
  routeUnlockActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  routeLibraryInlineAction: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: 'rgba(8, 12, 18, 0.72)',
  },
  routeLibraryInlineActionText: {
    color: '#dbeafe',
    fontSize: 12,
    fontWeight: '700',
  },
  routeCollectionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  routeCollectionCard: {
    minWidth: '30%',
    flex: 1,
    backgroundColor: 'rgba(10, 13, 18, 0.36)',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.026)',
    padding: 16,
  },
  routeCollectionCardActive: {
    backgroundColor: 'rgba(16, 23, 34, 0.92)',
    borderColor: 'rgba(96, 165, 250, 0.32)',
    shadowColor: '#60a5fa',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
  },
  historyRouteCollectionCard: {
    minWidth: '48%',
    flexBasis: '48%',
    flexGrow: 0,
    overflow: 'hidden',
  },
  routeCollectionValue: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
    lineHeight: 24,
  },
  routeCollectionHelper: {
    color: '#8fa3c7',
    fontSize: 11,
    marginTop: 4,
    lineHeight: 17,
  },
  liveMapTelemetryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 16,
  },
  liveMapTelemetryPill: {
    minWidth: '22%',
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  liveMapTelemetryValue: {
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  liveMapPromptCard: {
    marginTop: 14,
    marginHorizontal: 16,
    backgroundColor: 'rgba(4, 7, 12, 0.955)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.105)',
    padding: 17,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
  },
  liveMapPromptTitle: {
    color: '#f8fbff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 6,
  },
  liveMapPromptMeta: {
    color: '#91a5c9',
    fontSize: 12,
    marginTop: 8,
  },
  plannerDiscoveryCard: {
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: 'rgba(4, 7, 12, 0.95)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    padding: 17,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
  },
  plannerDiscoveryTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 8,
  },
  plannerDiscoveryMeta: {
    color: '#97a3b8',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 8,
  },
  plannerDiscoveryActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  mapRecordingSheetPill: {
    marginTop: 12,
    marginHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.045)',
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  mapRecordingSheetPillActive: {
    marginTop: 12,
    marginHorizontal: 16,
    backgroundColor: 'rgba(14, 22, 17, 0.78)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(46, 107, 72, 0.7)',
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
  },
  homeAchievementPreviewCard: {
    backgroundColor: 'rgba(9, 10, 15, 0.62)',
    borderRadius: 30,
    padding: 18,
    borderWidth: 1,
    marginBottom: 20,
    borderColor: 'rgba(96, 165, 250, 0.12)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 22,
    elevation: 4,
  },
  homeAchievementPreviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  homeAchievementPreviewMeta: {
    color: '#c9b6f7',
    fontSize: 12,
    fontWeight: '700',
  },
  homeAchievementPreviewTitle: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 2,
  },
  homeAchievementPreviewCopy: {
    color: '#97a5bd',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
    marginBottom: 14,
  },
  homeAchievementTrack: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderColor: 'rgba(168, 85, 247, 0.14)',
  },
  homeAchievementFill: {
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  routeLibraryZeroCard: {
    backgroundColor: 'rgba(4, 7, 12, 0.94)',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.095)',
    padding: 19,
    marginBottom: 14,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.2,
    shadowRadius: 22,
    elevation: 6,
  },
  routeLibraryZeroTitle: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  routeLibraryZeroHelper: {
    color: '#97a3b8',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
  routeLibraryZeroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  routeLibraryZeroSecondary: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    backgroundColor: 'rgba(12, 17, 25, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeLibraryZeroSecondaryText: {
    color: '#eef4ff',
    fontSize: 13,
    fontWeight: '800',
  },
  routeLibraryZeroPrimary: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.52)',
    backgroundColor: 'rgba(33, 24, 8, 0.97)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  routeLibraryZeroPrimaryText: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800',
  },
  achievementCategoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 10,
  },
  achievementCategoryCard: {
    minWidth: 146,
    flexBasis: '48%',
    flexGrow: 1,
    maxWidth: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.022)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.03)',
    paddingHorizontal: 15,
    paddingVertical: 15,
    overflow: 'hidden',
  },
  achievementCategoryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  achievementCategoryValue: {
    color: '#f8fbff',
    fontSize: 18,
    fontWeight: '800',
  },
  achievementCategoryValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 10,
    gap: 2,
  },
  achievementCategoryValueSuffix: {
    color: '#cfd9e8',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 1,
  },
  achievementCategoryMeta: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  achievementCategoryMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
  },
  achievementCategoryMetaPrefix: {
    color: '#91a4bf',
    fontSize: 11,
    fontWeight: '700',
  },
  achievementSummaryValueRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: 6,
    gap: 2,
  },
  achievementSummaryValueSuffix: {
    color: '#d6dff0',
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
  },
  achievementTrendDeltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  achievementTrendDeltaPrefix: {
    color: '#8ea0bb',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  driveCompletionScrim: {
    paddingHorizontal: 18,
    paddingVertical: 28,
    backgroundColor: 'rgba(2, 6, 11, 0.78)',
  },
  driveCompletionModalCard: {
    width: '100%',
    maxHeight: DRIVE_COMPLETION_MAX_HEIGHT,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: 'rgba(7, 10, 16, 0.98)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.34,
    shadowRadius: 34,
    elevation: 16,
  },
  driveCompletionHero: {
    height: 220,
    justifyContent: 'flex-end',
  },
  driveCompletionHeroImage: {
    resizeMode: 'cover',
  },
  driveCompletionHeroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 8, 13, 0.44)',
  },
  driveCompletionHeroContent: {
    paddingHorizontal: 22,
    paddingBottom: 20,
  },
  driveCompletionEyebrow: {
    color: '#b7c4da',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  driveCompletionTitle: {
    color: '#f8fbff',
    fontSize: 28,
    fontWeight: '800',
    marginTop: 8,
  },
  driveCompletionMeta: {
    color: '#d5deee',
    fontSize: 14,
    marginTop: 6,
  },
  driveCompletionScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 26,
    gap: 14,
  },
  driveCompletionStatRow: {
    flexDirection: 'row',
    gap: 10,
  },
  driveCompletionStatCard: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  driveCompletionStatValue: {
    color: '#f8fbff',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 8,
  },
  driveCompletionRewardCard: {
    borderRadius: 24,
    padding: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  driveCompletionRewardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  driveCompletionRewardAccent: {
    color: '#7dd3fc',
    fontSize: 13,
    fontWeight: '800',
  },
  driveCompletionLevelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 14,
  },
  driveCompletionLevelValue: {
    color: '#f8fbff',
    fontSize: 22,
    fontWeight: '800',
  },
  driveCompletionLevelMeta: {
    color: '#9fb0c9',
    fontSize: 12,
    marginTop: 4,
  },
  driveCompletionMiniPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.24)',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  driveCompletionMiniPillText: {
    color: '#dff7ff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  driveCompletionProgressTrack: {
    marginTop: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(56, 189, 248, 0.12)',
  },
  driveCompletionProgressFill: {
    shadowOpacity: 0.38,
    shadowRadius: 14,
  },
  driveCompletionRewardGrid: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  driveCompletionMetricPill: {
    flex: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: 'rgba(9, 14, 22, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  driveCompletionMetricValue: {
    color: '#f8fbff',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 6,
  },
  driveCompletionAchievementStack: {
    marginTop: 14,
    gap: 10,
  },
  driveCompletionAchievementPill: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(9, 14, 22, 0.94)',
    borderWidth: 1,
  },
  driveCompletionAchievementName: {
    fontSize: 14,
    fontWeight: '800',
  },
  driveCompletionAchievementMeta: {
    color: '#9fb0c9',
    fontSize: 12,
    marginTop: 4,
  },
  driveCompletionRewardHelper: {
    color: '#a6b6cd',
    fontSize: 13,
    lineHeight: 20,
    marginTop: 12,
  },
  floatingToastWrap: {
    position: 'absolute',
    left: 18,
    right: 18,
    bottom: 108,
    zIndex: 80,
  },
  floatingToastCard: {
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: 'rgba(7, 11, 18, 0.94)',
    borderWidth: 1,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 10,
  },
  floatingToastTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  floatingToastMessage: {
    color: '#e4ecf8',
    fontSize: 13,
    lineHeight: 18,
    marginTop: 5,
  },
  glidePressTarget: {
    width: '100%',
  },
  glidingCardContent: {
    width: '100%',
  },
  historyHighlightCardInfo: {
    borderColor: 'rgba(56, 189, 248, 0.28)',
  },
  historyHighlightCardPurple: {
    borderColor: 'rgba(168, 85, 247, 0.28)',
  },
  historyHighlightSubvalue: {
    color: '#9db0cf',
    fontSize: 11,
    marginTop: 8,
  },
  settingsValuePill: {
    minWidth: 84,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: '#0b1119',
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  settingsValuePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  settingsDangerButton: {
    marginTop: 14,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.42)',
    backgroundColor: 'rgba(50, 13, 17, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsDangerButtonText: {
    color: '#fecaca',
    fontSize: 13,
    fontWeight: '800',
  },
  settingsEditorModalCard: {
    backgroundColor: 'rgba(10, 13, 18, 0.92)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    padding: 20,
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 26,
    elevation: 10,
  },
  settingsEditorOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  settingsEditorBackdropPressable: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 13, 0.62)',
    borderRadius: 24,
  },
  resetProgressModalCard: {
    backgroundColor: 'rgba(9, 12, 18, 0.94)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.28)',
    padding: 20,
    shadowColor: '#7f1d1d',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 10,
  },
  resetProgressWarningList: {
    marginTop: 14,
    marginBottom: 10,
    gap: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.22)',
    backgroundColor: 'rgba(90, 18, 28, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  resetProgressWarningItem: {
    color: '#fecaca',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  resetProgressConfirmLabel: {
    color: '#fda4af',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 8,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  resetProgressConfirmInput: {
    color: '#f8fbff',
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.28)',
    backgroundColor: 'rgba(8, 11, 18, 0.84)',
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  resetProgressDangerButton: {
    flex: 1,
    marginTop: 0,
    marginLeft: 8,
  },
  resetProgressDangerButtonDisabled: {
    borderColor: 'rgba(148, 163, 184, 0.24)',
    backgroundColor: 'rgba(30, 41, 59, 0.44)',
  },
  settingsEditorInputShell: {
    marginTop: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    backgroundColor: 'rgba(8, 11, 18, 0.82)',
    paddingHorizontal: 16,
  },
  settingsEditorInput: {
    color: '#f8fbff',
    minHeight: 52,
    fontSize: 20,
    fontWeight: '700',
  },
  settingsEditorMetaRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  settingsEditorMetaPill: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  settingsEditorMetaValue: {
    color: '#f8fbff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 5,
  },
  settingsEditorPresetRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  settingsEditorPresetChip: {
    flex: 1,
    height: 40,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsEditorPresetChipActive: {
    borderColor: 'rgba(96, 165, 250, 0.32)',
    backgroundColor: 'rgba(96, 165, 250, 0.08)',
  },
  settingsEditorPresetText: {
    color: '#dbe8ff',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsEditorPresetTextActive: {
    color: '#f8fbff',
  },
  settingsEditorStepperRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  settingsEditorStepperButton: {
    flex: 1,
    height: 42,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsEditorActionRow: {
    marginTop: 18,
  },
  settingsEditorApplyButton: {
    marginLeft: 10,
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    borderColor: 'rgba(56, 189, 248, 0.34)',
  },
});
