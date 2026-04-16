import Constants from 'expo-constants';
import {
  ACHIEVEMENT_DEFINITIONS,
  DEFAULT_ACHIEVEMENT_STORE,
  DEFAULT_APP_PREFERENCES,
  DEFAULT_CUSTOM_ROUTES_STORE,
  DEFAULT_PLACE_SEARCH_STORE,
  DEFAULT_PLANNER_PREVIEW,
  DEFAULT_RECENT_SEARCHES_STORE,
  DEFAULT_ROUTE_LIBRARY_STATE,
  DEFAULT_SAVED_DESTINATIONS_STORE,
  DEFAULT_USER_PROGRESS,
  DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
} from '../productData';
import { hasSupabaseConfig, supabase } from './supabaseClient';

export const CLOUD_BACKUP_VERSION = 2;
const ROUTE_PHOTO_BUCKET =
  process.env.EXPO_PUBLIC_ROUTE_PHOTO_BUCKET ||
  Constants.expoConfig?.extra?.routePhotoBucket ||
  'route-photos';
const ROUTE_PHOTO_LIMIT = 6;

function isValidCoordinate(coordinate) {
  return Number.isFinite(coordinate?.latitude) && Number.isFinite(coordinate?.longitude);
}

function sanitizeCoordinates(coordinates = []) {
  if (!Array.isArray(coordinates)) return [];
  return coordinates.filter(isValidCoordinate).map((coordinate) => ({
    latitude: Number(coordinate.latitude),
    longitude: Number(coordinate.longitude),
  }));
}

function normalizeJsonObject(value, fallback = {}) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
}

function normalizeJsonArray(value) {
  return Array.isArray(value) ? value : [];
}

function getLatestUpdatedAt(rows = []) {
  return (rows || []).reduce((latest, row) => {
    const candidate = row?.updated_at;
    if (!candidate) return latest;
    if (!latest) return candidate;
    return new Date(candidate).getTime() > new Date(latest).getTime() ? candidate : latest;
  }, null);
}

function getUserDisplayName(user) {
  const metadata = user?.user_metadata || {};
  return (
    metadata.display_name ||
    metadata.full_name ||
    metadata.name ||
    user?.email?.split('@')[0] ||
    'Builder Driver'
  );
}

function getSupabaseErrorMessage(error) {
  return String(error?.message || error?.details || error?.hint || '').toLowerCase();
}

function isRecoverableProfilesError(error) {
  const message = getSupabaseErrorMessage(error);
  return (
    message.includes("public.profiles") ||
    message.includes('schema cache') ||
    message.includes("relation 'profiles'") ||
    (message.includes('profiles') && message.includes('relation'))
  );
}

function uniqueStringArray(values = []) {
  return Array.from(new Set(normalizeJsonArray(values).filter(Boolean)));
}

function normalizeObjectArray(values = []) {
  return normalizeJsonArray(values)
    .map((item) => normalizeJsonObject(item, null))
    .filter(Boolean);
}

function sortObjectsByTimestampDesc(items = [], selector) {
  return items
    .slice()
    .sort((first, second) => getLatestTimestampValue(selector?.(second)) - getLatestTimestampValue(selector?.(first)));
}

function getLatestTimestampValue(value) {
  const timestamp = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function mergeObjectArrays(baseItems = [], overlayItems = [], getKey) {
  const merged = normalizeJsonArray(baseItems).map((item) => ({ ...item }));

  normalizeJsonArray(overlayItems).forEach((item) => {
    const key = getKey(item);
    if (!key) return;
    const existingIndex = merged.findIndex((candidate) => getKey(candidate) === key);
    if (existingIndex >= 0) {
      merged[existingIndex] = {
        ...merged[existingIndex],
        ...item,
      };
      return;
    }
    merged.unshift(item);
  });

  return merged;
}

function getRoutePhotoPublicUrl(storagePath = '') {
  if (!supabase || !storagePath) return null;
  const { data } = supabase.storage.from(ROUTE_PHOTO_BUCKET).getPublicUrl(storagePath);
  return data?.publicUrl || null;
}

function normalizeRoutePhotoRow(row) {
  const record = normalizeJsonObject(row, null);
  if (!record?.route_id) return null;

  const metadata = normalizeJsonObject(record.metadata);
  const photoUrl = record.photo_url || getRoutePhotoPublicUrl(record.storage_path);
  if (!photoUrl) return null;

  return {
    id: record.id || `${record.route_id}-${record.storage_path || photoUrl}`,
    routeId: record.route_id,
    photoUrl,
    storagePath: record.storage_path || null,
    uploadedAt: record.created_at || null,
    uploadedByName: metadata.uploadedByName || 'Builder Driver',
    width: Number(record.width || 0) || null,
    height: Number(record.height || 0) || null,
  };
}

function getDriveEntryKey(drive = {}) {
  return drive.id || drive.client_drive_id || null;
}

function getRecentDestinationEntryKey(entry = {}) {
  return (
    entry.id ||
    `${entry.name || entry.label || 'destination'}-${entry.coordinate?.latitude || 'x'}-${entry.coordinate?.longitude || 'y'}`
  );
}

function getDestinationEntryKey(destination = {}) {
  return destination.id || destination.providerPlaceId || getRecentDestinationEntryKey(destination);
}

function normalizeDriveEntry(value) {
  const drive = normalizeJsonObject(value, null);
  if (!drive) return null;

  const completedAt = drive.completedAt || drive.date || null;
  return {
    ...drive,
    id:
      drive.id ||
      drive.client_drive_id ||
      `${completedAt || 'drive'}-${drive.routeId || drive.routeName || 'route'}-${Number(drive.miles || 0).toFixed(1)}`,
    completedAt,
    date: drive.date || completedAt,
    miles: Number(drive.miles || 0),
    minutes: Number(drive.minutes || 0),
    averageSpeedMph: Number(drive.averageSpeedMph || 0),
    maxSpeedMph: Number(drive.maxSpeedMph || 0),
  };
}

function normalizeUserProgressPayload(value) {
  const payload = normalizeJsonObject(value);
  const routeProgression = normalizeJsonObject(payload.routeProgression);
  return {
    ...DEFAULT_USER_PROGRESS,
    ...payload,
    drives: sortObjectsByTimestampDesc(
      normalizeObjectArray(payload.drives).map(normalizeDriveEntry).filter(Boolean),
      (drive) => drive.completedAt || drive.date
    ),
    favoriteRouteIds: uniqueStringArray(payload.favoriteRouteIds),
    savedRouteIds: uniqueStringArray(payload.savedRouteIds),
    recentlyViewedRouteIds: uniqueStringArray(payload.recentlyViewedRouteIds).slice(0, 8),
    recentStartupRouteIds: uniqueStringArray(payload.recentStartupRouteIds).slice(0, 9),
    plannedRouteIds: uniqueStringArray(payload.plannedRouteIds).slice(0, 8),
    recentDestinationEntries: normalizeObjectArray(payload.recentDestinationEntries)
      .map((entry) => ({
        ...entry,
        id: getRecentDestinationEntryKey(entry),
      }))
      .slice(0, 4),
    routeProgression: {
      ...DEFAULT_USER_PROGRESS.routeProgression,
      ...routeProgression,
      unlockedLaneIds: uniqueStringArray(routeProgression.unlockedLaneIds),
      localAnchorArea: routeProgression.localAnchorArea || null,
      localAnchorState: routeProgression.localAnchorState || null,
      lastProgressByLaneId: normalizeJsonObject(routeProgression.lastProgressByLaneId),
      qualifyingRouteIdsByLaneId: Object.entries(normalizeJsonObject(routeProgression.qualifyingRouteIdsByLaneId)).reduce(
        (accumulator, [laneId, routeIds]) => ({
          ...accumulator,
          [laneId]: uniqueStringArray(routeIds),
        }),
        {}
      ),
      lastUnlockedAtByLaneId: normalizeJsonObject(routeProgression.lastUnlockedAtByLaneId),
    },
  };
}

function normalizeAchievementStorePayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_ACHIEVEMENT_STORE,
    ...payload,
    unlockedAtById: normalizeJsonObject(payload.unlockedAtById),
    progressById: normalizeJsonObject(payload.progressById),
    currentValueById: normalizeJsonObject(payload.currentValueById),
    revealedSecretIds: uniqueStringArray(payload.revealedSecretIds),
    lastSyncedAt: payload.lastSyncedAt || null,
  };
}

function normalizeSavedDestinationsStorePayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_SAVED_DESTINATIONS_STORE,
    ...payload,
    destinations: normalizeObjectArray(payload.destinations),
  };
}

function normalizeCustomRoutesStorePayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_CUSTOM_ROUTES_STORE,
    ...payload,
    routes: normalizeObjectArray(payload.routes).filter((route) => !route.isTemporary),
    activeRecording: null,
  };
}

function normalizeWeeklyDriverScoreStorePayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
    ...payload,
    historyByWeekKey: normalizeJsonObject(payload.historyByWeekKey),
  };
}

function normalizeRecentSearchesStorePayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_RECENT_SEARCHES_STORE,
    ...payload,
    items: normalizeObjectArray(payload.items).slice(0, 10),
  };
}

function normalizePlannerPreviewPayload(value) {
  const payload = normalizeJsonObject(value);
  return {
    ...DEFAULT_PLANNER_PREVIEW,
    ...payload,
    visibleFilters: normalizeJsonArray(payload.visibleFilters),
    selectedRouteId: null,
    mode: payload.mode === 'planner' ? 'planner' : 'map',
  };
}

function normalizeRouteLibraryStatePayload(value) {
  return {
    ...DEFAULT_ROUTE_LIBRARY_STATE,
    ...normalizeJsonObject(value),
  };
}

function normalizePlaceSearchStorePayload(value) {
  return {
    ...DEFAULT_PLACE_SEARCH_STORE,
    ...normalizeJsonObject(value),
    sessionToken: null,
    selectedPlaceId: null,
    selectedPlaceSource: null,
    nearbyCategory: null,
    lastQuery: '',
    lastResolvedAt: null,
  };
}

function normalizeAppPreferencesPayload(value) {
  return {
    ...DEFAULT_APP_PREFERENCES,
    ...normalizeJsonObject(value),
  };
}

function mergeUserProgressPayloads(backupProgress, rowProgress) {
  const backupRouteProgression = backupProgress.routeProgression || DEFAULT_USER_PROGRESS.routeProgression;
  const rowRouteProgression = rowProgress.routeProgression || DEFAULT_USER_PROGRESS.routeProgression;
  const progressionValueKeys = uniqueStringArray([
    ...Object.keys(backupRouteProgression.lastProgressByLaneId || {}),
    ...Object.keys(rowRouteProgression.lastProgressByLaneId || {}),
  ]);
  return {
    ...backupProgress,
    ...rowProgress,
    drives: sortObjectsByTimestampDesc(
      mergeObjectArrays(backupProgress.drives, rowProgress.drives, getDriveEntryKey),
      (drive) => drive.completedAt || drive.date
    ),
    favoriteRouteIds: uniqueStringArray([...(backupProgress.favoriteRouteIds || []), ...(rowProgress.favoriteRouteIds || [])]),
    savedRouteIds: uniqueStringArray([...(backupProgress.savedRouteIds || []), ...(rowProgress.savedRouteIds || [])]),
    recentlyViewedRouteIds: uniqueStringArray([...(backupProgress.recentlyViewedRouteIds || []), ...(rowProgress.recentlyViewedRouteIds || [])]).slice(0, 8),
    recentStartupRouteIds: uniqueStringArray([...(backupProgress.recentStartupRouteIds || []), ...(rowProgress.recentStartupRouteIds || [])]).slice(0, 9),
    plannedRouteIds: uniqueStringArray([...(backupProgress.plannedRouteIds || []), ...(rowProgress.plannedRouteIds || [])]).slice(0, 8),
    recentDestinationEntries: mergeObjectArrays(
      backupProgress.recentDestinationEntries,
      rowProgress.recentDestinationEntries,
      getRecentDestinationEntryKey
    ).slice(0, 4),
    routeProgression: {
      ...DEFAULT_USER_PROGRESS.routeProgression,
      ...backupRouteProgression,
      ...rowRouteProgression,
      unlockedLaneIds: uniqueStringArray([
        ...(backupRouteProgression.unlockedLaneIds || []),
        ...(rowRouteProgression.unlockedLaneIds || []),
      ]),
      localAnchorArea: rowRouteProgression.localAnchorArea || backupRouteProgression.localAnchorArea || null,
      localAnchorState: rowRouteProgression.localAnchorState || backupRouteProgression.localAnchorState || null,
      lastProgressByLaneId: progressionValueKeys.reduce(
        (accumulator, laneId) => ({
          ...accumulator,
          [laneId]: Math.max(
            Number((backupRouteProgression.lastProgressByLaneId || {})[laneId] || 0),
            Number((rowRouteProgression.lastProgressByLaneId || {})[laneId] || 0)
          ),
        }),
        {}
      ),
      qualifyingRouteIdsByLaneId: uniqueStringArray(
        Object.keys({
          ...(backupRouteProgression.qualifyingRouteIdsByLaneId || {}),
          ...(rowRouteProgression.qualifyingRouteIdsByLaneId || {}),
        })
      ).reduce(
        (accumulator, laneId) => ({
          ...accumulator,
          [laneId]: uniqueStringArray([
            ...((backupRouteProgression.qualifyingRouteIdsByLaneId || {})[laneId] || []),
            ...((rowRouteProgression.qualifyingRouteIdsByLaneId || {})[laneId] || []),
          ]),
        }),
        {}
      ),
      lastUnlockedAtByLaneId: {
        ...(backupRouteProgression.lastUnlockedAtByLaneId || {}),
        ...(rowRouteProgression.lastUnlockedAtByLaneId || {}),
      },
    },
  };
}

function mergeAchievementStorePayloads(backupStore, rowStore) {
  const unlockedAtById = { ...(backupStore?.unlockedAtById || {}) };
  Object.entries(rowStore?.unlockedAtById || {}).forEach(([achievementId, unlockedAt]) => {
    if (!unlockedAt) return;
    const existing = unlockedAtById[achievementId];
    unlockedAtById[achievementId] =
      !existing || getLatestTimestampValue(unlockedAt) < getLatestTimestampValue(existing) ? unlockedAt : existing;
  });

  const progressById = { ...(backupStore?.progressById || {}) };
  Object.entries(rowStore?.progressById || {}).forEach(([achievementId, progress]) => {
    progressById[achievementId] = Math.max(Number(progressById[achievementId] || 0), Number(progress || 0));
  });

  const currentValueById = { ...(backupStore?.currentValueById || {}) };
  Object.entries(rowStore?.currentValueById || {}).forEach(([achievementId, currentValue]) => {
    currentValueById[achievementId] = Math.max(Number(currentValueById[achievementId] || 0), Number(currentValue || 0));
  });

  return {
    ...backupStore,
    ...rowStore,
    unlockedAtById,
    progressById,
    currentValueById,
    revealedSecretIds: uniqueStringArray([
      ...(backupStore?.revealedSecretIds || []),
      ...(rowStore?.revealedSecretIds || []),
    ]),
    lastSyncedAt: rowStore?.lastSyncedAt || backupStore?.lastSyncedAt || null,
  };
}

function buildCloudBackup({
  userId = null,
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
}) {
  const savedAt = new Date().toISOString();

  return {
    version: CLOUD_BACKUP_VERSION,
    userId,
    savedAt,
    appPreferences: normalizeAppPreferencesPayload(appPreferences),
    userProgress: normalizeUserProgressPayload(userProgress),
    achievementStore: normalizeAchievementStorePayload(achievementStore),
    placeSearchStore: normalizePlaceSearchStorePayload(placeSearchStore),
    savedDestinationsStore: normalizeSavedDestinationsStorePayload(savedDestinationsStore),
    customRoutesStore: normalizeCustomRoutesStorePayload(customRoutesStore),
    weeklyDriverScoreStore: normalizeWeeklyDriverScoreStorePayload(weeklyDriverScoreStore),
    recentSearchesStore: normalizeRecentSearchesStorePayload(recentSearchesStore),
    plannerPreview: normalizePlannerPreviewPayload(plannerPreview),
    routeLibraryState: normalizeRouteLibraryStatePayload(routeLibraryState),
  };
}

export async function ensureUserProfile(user) {
  if (!supabase || !user?.id) return null;

  const displayName = getUserDisplayName(user);
  const defaultCloudBackup = buildCloudBackup({
    userId: user.id,
    appPreferences: DEFAULT_APP_PREFERENCES,
    userProgress: DEFAULT_USER_PROGRESS,
    achievementStore: DEFAULT_ACHIEVEMENT_STORE,
    placeSearchStore: DEFAULT_PLACE_SEARCH_STORE,
    savedDestinationsStore: DEFAULT_SAVED_DESTINATIONS_STORE,
    customRoutesStore: DEFAULT_CUSTOM_ROUTES_STORE,
    weeklyDriverScoreStore: DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
    recentSearchesStore: DEFAULT_RECENT_SEARCHES_STORE,
    plannerPreview: DEFAULT_PLANNER_PREVIEW,
    routeLibraryState: DEFAULT_ROUTE_LIBRARY_STATE,
  });
  const baseProfile = {
    id: user.id,
    email: user.email || null,
    display_name: displayName,
    driving_identity: 'Builder Drive Member',
    updated_at: new Date().toISOString(),
  };

  const { error: profileError } = await supabase
    .from('profiles')
    .upsert(baseProfile, { onConflict: 'id' });

  if (profileError && !isRecoverableProfilesError(profileError)) throw profileError;

  const { error: preferencesError } = await supabase
    .from('user_preferences')
    .upsert(
      {
        user_id: user.id,
        preferences: {
          appPreferences: DEFAULT_APP_PREFERENCES,
          plannerPreview: DEFAULT_PLANNER_PREVIEW,
          routeLibraryState: DEFAULT_ROUTE_LIBRARY_STATE,
          recentDestinationEntries: DEFAULT_USER_PROGRESS.recentDestinationEntries,
          plannedRouteIds: DEFAULT_USER_PROGRESS.plannedRouteIds,
          recentlyViewedRouteIds: DEFAULT_USER_PROGRESS.recentlyViewedRouteIds,
          weeklyDriverScoreHistory: DEFAULT_WEEKLY_DRIVER_SCORE_STORE.historyByWeekKey,
          recentSearchItems: DEFAULT_RECENT_SEARCHES_STORE.items,
          placeSearchProvider: DEFAULT_PLACE_SEARCH_STORE.provider,
          cloudBackupVersion: CLOUD_BACKUP_VERSION,
          cloudBackedUpAt: defaultCloudBackup.savedAt,
          cloudBackup: defaultCloudBackup,
        },
      },
      {
        onConflict: 'user_id',
        ignoreDuplicates: true,
      }
    );

  if (preferencesError) throw preferencesError;

  return baseProfile;
}

function mapDriveRowToLocal(row) {
  return {
    id: row.client_drive_id || row.id,
    completedAt: row.completed_at,
    date: row.completed_at,
    miles: Number(row.distance_miles || 0),
    minutes: Number(row.duration_minutes || 0),
    timeOfDay: row.time_of_day || 'Day',
    routeId: row.route_id || null,
    routeName: row.route_name || null,
    destinationName: row.destination_name || null,
    tripType: row.trip_type || 'scenic',
    averageSpeedMph: Number(row.average_speed_mph || 0),
    maxSpeedMph: Number(row.max_speed_mph || 0),
    region: row.region || null,
    routeSnapshot: normalizeJsonObject(row.metadata?.routeSnapshot || row.metadata?.route_snapshot || null, null),
  };
}

function mapDestinationRowToLocal(row) {
  return {
    id: row.client_key,
    label: row.metadata?.label || row.name,
    name: row.name,
    address: row.address || row.subtitle || '',
    subtitle: row.subtitle || row.address || '',
    coordinate: isValidCoordinate(row.coordinate) ? row.coordinate : null,
    providerPlaceId: row.provider_place_id || null,
    routeId: row.route_id || null,
    icon: row.icon || row.metadata?.icon || 'ST',
    createdAt: row.created_at,
    isFavorite: Boolean(row.is_favorite),
  };
}

function mapCustomRouteRowToLocal(row) {
  const metadata = normalizeJsonObject(row.metadata);
  const polylineCoordinates = sanitizeCoordinates(row.polyline_coordinates || []);
  const startCoordinate = isValidCoordinate(row.coordinate?.start) ? row.coordinate.start : polylineCoordinates[0] || null;
  const endCoordinate = isValidCoordinate(row.coordinate?.end)
    ? row.coordinate.end
    : polylineCoordinates[polylineCoordinates.length - 1] || null;

  return {
    id: row.client_key,
    name: row.name,
    createdAt: row.created_at,
    polylineCoordinates,
    startCoordinate,
    endCoordinate,
    waypointCoordinates: sanitizeCoordinates(metadata.waypointCoordinates || []),
    distanceMiles: Number(metadata.distanceMiles || row.metadata?.distanceMiles || 0),
    estimatedDuration: Number(metadata.estimatedDuration || metadata.durationMinutes || 0),
    durationMinutes: Number(metadata.durationMinutes || 0),
    averageSpeed: Number(metadata.averageSpeed || 0),
    maxSpeed: Number(metadata.maxSpeed || 0),
    routeType: 'custom',
    type: 'custom',
    region: metadata.region || row.subtitle || 'Custom Route',
    tag: metadata.tag || 'Custom',
    color: metadata.color || '#22d3ee',
    bestTime: metadata.bestTime || 'Anytime',
    weather: metadata.weather || 'Live conditions vary',
    roadType: metadata.roadType || 'Recorded route',
    highlights: normalizeJsonArray(metadata.highlights).length > 0 ? metadata.highlights : ['Recorded route', 'Builder Drive', 'Custom'],
    featured: false,
    notes: metadata.notes || null,
    previewImage: metadata.previewImage || null,
    imageUri: metadata.imageUri || metadata.previewImage || null,
    scenicTags: normalizeJsonArray(metadata.scenicTags).length > 0 ? metadata.scenicTags : ['Recorded', 'Custom'],
    recommendation: metadata.recommendation || 'Recorded from your live Builder Drive session.',
    bounds: metadata.bounds || null,
    isTemporary: false,
    isFavorite: Boolean(row.is_favorite),
    isSaved: Boolean(row.is_saved),
  };
}

export async function loadCloudAppState(userId) {
  if (!supabase || !userId) {
    return {
      profile: null,
      appPreferences: DEFAULT_APP_PREFERENCES,
      userProgress: DEFAULT_USER_PROGRESS,
      achievementStore: DEFAULT_ACHIEVEMENT_STORE,
      placeSearchStore: DEFAULT_PLACE_SEARCH_STORE,
      savedDestinationsStore: DEFAULT_SAVED_DESTINATIONS_STORE,
      customRoutesStore: DEFAULT_CUSTOM_ROUTES_STORE,
      weeklyDriverScoreStore: DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
      recentSearchesStore: DEFAULT_RECENT_SEARCHES_STORE,
      plannerPreview: DEFAULT_PLANNER_PREVIEW,
      routeLibraryState: DEFAULT_ROUTE_LIBRARY_STATE,
      syncMeta: {
        profileUpdatedAt: null,
        preferencesUpdatedAt: null,
        savedRoutesUpdatedAt: null,
        driveHistoryUpdatedAt: null,
        achievementsUpdatedAt: null,
        hasRemoteData: false,
        hasCloudBackup: false,
        backupVersion: 0,
        backedUpAt: null,
      },
    };
  }

  const [
    profileResult,
    preferenceResult,
    savedRoutesResult,
    driveHistoryResult,
    achievementsResult,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('saved_routes').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('drive_history').select('*').eq('user_id', userId).order('completed_at', { ascending: false }),
    supabase.from('achievements_progress').select('*').eq('user_id', userId),
  ]);

  const queryError =
    (profileResult.error && !isRecoverableProfilesError(profileResult.error) ? profileResult.error : null) ||
    preferenceResult.error ||
    savedRoutesResult.error ||
    driveHistoryResult.error ||
    achievementsResult.error;

  if (queryError) {
    throw queryError;
  }

  const profile = profileResult.error && isRecoverableProfilesError(profileResult.error) ? null : profileResult.data;
  const preferenceRow = preferenceResult.data;
  const savedRows = savedRoutesResult.data;
  const driveRows = driveHistoryResult.data;
  const achievementRows = achievementsResult.data;

  const preferencesPayload = normalizeJsonObject(preferenceRow?.preferences);
  const cloudBackupPayload = normalizeJsonObject(preferencesPayload.cloudBackup);
  const hasCloudBackupSnapshot = Object.keys(cloudBackupPayload).length > 0;
  const scenicRouteRows = (savedRows || []).filter((row) => row.item_type === 'scenic_route');
  const destinationRows = (savedRows || []).filter((row) => row.item_type === 'destination');
  const customRouteRows = (savedRows || []).filter((row) => row.item_type === 'custom_route');
  const backupVersion = Number(cloudBackupPayload.version || preferencesPayload.cloudBackupVersion || 0);
  const backupSavedAt = cloudBackupPayload.savedAt || preferencesPayload.cloudBackedUpAt || preferenceRow?.updated_at || null;
  const backupUserProgress = normalizeUserProgressPayload(cloudBackupPayload.userProgress);
  const backupAchievementStore = normalizeAchievementStorePayload(cloudBackupPayload.achievementStore);
  const backupSavedDestinationsStore = normalizeSavedDestinationsStorePayload(cloudBackupPayload.savedDestinationsStore);
  const backupCustomRoutesStore = normalizeCustomRoutesStorePayload(cloudBackupPayload.customRoutesStore);
  const backupWeeklyDriverScoreStore = normalizeWeeklyDriverScoreStorePayload(cloudBackupPayload.weeklyDriverScoreStore);
  const backupRecentSearchesStore = normalizeRecentSearchesStorePayload(cloudBackupPayload.recentSearchesStore);
  const backupPlannerPreview = normalizePlannerPreviewPayload(cloudBackupPayload.plannerPreview);
  const backupRouteLibraryState = normalizeRouteLibraryStatePayload(cloudBackupPayload.routeLibraryState);
  const backupAppPreferences = normalizeAppPreferencesPayload(cloudBackupPayload.appPreferences);
  const backupPlaceSearchStore = normalizePlaceSearchStorePayload(cloudBackupPayload.placeSearchStore);

  const unlockedAtById = {};
  const progressById = {};
  const currentValueById = {};

  (achievementRows || []).forEach((row) => {
    if (!row?.achievement_id) return;
    if (row.unlocked_at) {
      unlockedAtById[row.achievement_id] = row.unlocked_at;
    }
    progressById[row.achievement_id] = Number(row.progress || 0);
    currentValueById[row.achievement_id] = Number(row.current_value || 0);
  });

  const rowUserProgress = normalizeUserProgressPayload({
    drives: (driveRows || []).map(mapDriveRowToLocal),
    favoriteRouteIds: [...scenicRouteRows, ...customRouteRows]
      .filter((row) => row.is_favorite)
      .map((row) => row.route_id)
      .filter(Boolean),
    savedRouteIds: [...scenicRouteRows, ...customRouteRows]
      .filter((row) => row.is_saved)
      .map((row) => row.route_id)
      .filter(Boolean),
    recentlyViewedRouteIds: normalizeJsonArray(preferencesPayload.recentlyViewedRouteIds),
    plannedRouteIds: normalizeJsonArray(preferencesPayload.plannedRouteIds),
    recentDestinationEntries: normalizeJsonArray(preferencesPayload.recentDestinationEntries),
  });
  const rowAchievementStore = normalizeAchievementStorePayload({
    unlockedAtById,
    progressById,
    currentValueById,
    lastSyncedAt: new Date().toISOString(),
  });
  const rowSavedDestinationsStore = normalizeSavedDestinationsStorePayload({
    destinations: destinationRows.map(mapDestinationRowToLocal).filter((destination) => isValidCoordinate(destination.coordinate)),
  });
  const rowCustomRoutesStore = normalizeCustomRoutesStorePayload({
    routes: customRouteRows.map(mapCustomRouteRowToLocal),
    activeRecording: null,
  });
  const rowWeeklyDriverScoreStore = normalizeWeeklyDriverScoreStorePayload({
    historyByWeekKey: normalizeJsonObject(preferencesPayload.weeklyDriverScoreHistory),
  });
  const rowRecentSearchesStore = normalizeRecentSearchesStorePayload({
    items: normalizeJsonArray(preferencesPayload.recentSearchItems),
  });
  const rowPlannerPreview = normalizePlannerPreviewPayload(preferencesPayload.plannerPreview);
  const rowRouteLibraryState = normalizeRouteLibraryStatePayload(preferencesPayload.routeLibraryState);
  const rowAppPreferences = normalizeAppPreferencesPayload(preferencesPayload.appPreferences);
  const rowPlaceSearchStore = normalizePlaceSearchStorePayload({
    provider: preferencesPayload.placeSearchProvider || DEFAULT_PLACE_SEARCH_STORE.provider,
  });

  const mergedUserProgress = mergeUserProgressPayloads(backupUserProgress, rowUserProgress);
  const mergedAchievementStore = mergeAchievementStorePayloads(backupAchievementStore, rowAchievementStore);
  const mergedSavedDestinationsStore = normalizeSavedDestinationsStorePayload({
    destinations: mergeObjectArrays(
      backupSavedDestinationsStore.destinations,
      rowSavedDestinationsStore.destinations,
      getDestinationEntryKey
    ).filter((destination) => isValidCoordinate(destination.coordinate)),
  });
  const mergedCustomRoutesStore = normalizeCustomRoutesStorePayload({
    routes: mergeObjectArrays(backupCustomRoutesStore.routes, rowCustomRoutesStore.routes, (route) => route.id),
    activeRecording: null,
  });
  const mergedWeeklyDriverScoreStore = normalizeWeeklyDriverScoreStorePayload({
    historyByWeekKey: {
      ...(backupWeeklyDriverScoreStore.historyByWeekKey || {}),
      ...(rowWeeklyDriverScoreStore.historyByWeekKey || {}),
    },
  });
  const mergedRecentSearchesStore = normalizeRecentSearchesStorePayload({
    items: mergeObjectArrays(backupRecentSearchesStore.items, rowRecentSearchesStore.items, getDestinationEntryKey).slice(0, 10),
  });
  const hasRemoteData = Boolean(
    profile ||
      preferenceRow ||
      (savedRows || []).length > 0 ||
      (driveRows || []).length > 0 ||
      (achievementRows || []).length > 0
  );

  return {
    profile,
    appPreferences: normalizeAppPreferencesPayload(
      hasCloudBackupSnapshot
        ? {
            ...rowAppPreferences,
            ...backupAppPreferences,
          }
        : rowAppPreferences
    ),
    placeSearchStore: normalizePlaceSearchStorePayload(
      hasCloudBackupSnapshot
        ? {
            ...rowPlaceSearchStore,
            ...backupPlaceSearchStore,
          }
        : rowPlaceSearchStore
    ),
    userProgress: mergedUserProgress,
    achievementStore: mergedAchievementStore,
    savedDestinationsStore: mergedSavedDestinationsStore,
    customRoutesStore: mergedCustomRoutesStore,
    weeklyDriverScoreStore: mergedWeeklyDriverScoreStore,
    recentSearchesStore: mergedRecentSearchesStore,
    plannerPreview: normalizePlannerPreviewPayload(
      hasCloudBackupSnapshot
        ? {
            ...rowPlannerPreview,
            ...backupPlannerPreview,
          }
        : rowPlannerPreview
    ),
    routeLibraryState: normalizeRouteLibraryStatePayload(
      hasCloudBackupSnapshot
        ? {
            ...rowRouteLibraryState,
            ...backupRouteLibraryState,
          }
        : rowRouteLibraryState
    ),
    syncMeta: {
      profileUpdatedAt: profile?.updated_at || null,
      preferencesUpdatedAt: preferenceRow?.updated_at || null,
      savedRoutesUpdatedAt: getLatestUpdatedAt(savedRows),
      driveHistoryUpdatedAt: getLatestUpdatedAt(driveRows),
      achievementsUpdatedAt: getLatestUpdatedAt(achievementRows),
      hasRemoteData,
      hasCloudBackup: hasCloudBackupSnapshot && backupVersion >= CLOUD_BACKUP_VERSION,
      backupVersion,
      backedUpAt: backupSavedAt,
    },
  };
}

function buildSavedRouteRows({ userId, routeCatalog = [], userProgress, savedDestinationsStore, customRoutesStore }) {
  const scenicRouteIds = Array.from(new Set([...(userProgress.savedRouteIds || []), ...(userProgress.favoriteRouteIds || [])]));
  const routeById = routeCatalog.reduce((accumulator, route) => {
    accumulator[route.id] = route;
    return accumulator;
  }, {});

  const scenicRows = scenicRouteIds
    .map((routeId) => {
      const route = routeById[routeId];
      if (!route || route.type === 'custom' || route.routeType === 'custom' || route.isTemporary) return null;
      return {
        user_id: userId,
        client_key: `scenic:${routeId}`,
        item_type: 'scenic_route',
        name: route.name,
        subtitle: `${route.region} • ${route.tag}`,
        address: route.region,
        route_id: route.id,
        provider_place_id: null,
        icon: null,
        coordinate: getSerializableCoordinate(route.startCoordinate),
        polyline_coordinates: [],
        metadata: {
          tag: route.tag,
          region: route.region,
          color: route.color,
          distanceMiles: route.miles ?? route.distanceMiles ?? 0,
          estimatedDuration: route.minutes ?? route.estimatedDuration ?? 0,
          roadType: route.roadType || null,
          imageUri: route.imageUri || null,
          scenicTags: route.scenicTags || [],
        },
        is_saved: (userProgress.savedRouteIds || []).includes(routeId),
        is_favorite: (userProgress.favoriteRouteIds || []).includes(routeId),
      };
    })
    .filter(Boolean);

  const destinationRows = (savedDestinationsStore.destinations || []).map((destination) => ({
    user_id: userId,
    client_key: destination.id,
    item_type: 'destination',
    name: destination.name || destination.label,
    subtitle: destination.subtitle || destination.address || '',
    address: destination.address || '',
    route_id: destination.routeId || null,
    provider_place_id: destination.providerPlaceId || null,
    icon: destination.icon || 'ST',
    coordinate: getSerializableCoordinate(destination.coordinate),
    polyline_coordinates: [],
    metadata: {
      label: destination.label || destination.name,
      icon: destination.icon || 'ST',
    },
    is_saved: true,
    is_favorite: Boolean(destination.isFavorite),
  }));

  const customRows = (customRoutesStore.routes || [])
    .filter((route) => !route.isTemporary)
    .map((route) => ({
      user_id: userId,
      client_key: route.id,
      item_type: 'custom_route',
      name: route.name,
      subtitle: route.region || 'Custom Route',
      address: route.notes || '',
      route_id: route.id,
      provider_place_id: null,
      icon: 'RT',
      coordinate: {
        start: getSerializableCoordinate(route.startCoordinate),
        end: getSerializableCoordinate(route.endCoordinate),
      },
      polyline_coordinates: sanitizeCoordinates(route.polylineCoordinates || []),
      metadata: {
        region: route.region || 'Custom Route',
        color: route.color || '#22d3ee',
        tag: route.tag || 'Custom',
        distanceMiles: Number(route.distanceMiles || route.miles || 0),
        estimatedDuration: Number(route.estimatedDuration || route.minutes || 0),
        durationMinutes: Number(route.durationMinutes || route.estimatedDuration || route.minutes || 0),
        averageSpeed: Number(route.averageSpeed || 0),
        maxSpeed: Number(route.maxSpeed || 0),
        roadType: route.roadType || 'Recorded route',
        previewImage: route.previewImage || route.imageUri || null,
        imageUri: route.imageUri || route.previewImage || null,
        scenicTags: route.scenicTags || ['Recorded', 'Custom'],
        highlights: route.highlights || ['Recorded route', 'Builder Drive', 'Custom'],
        recommendation: route.recommendation || 'Recorded from your Builder Drive session.',
        notes: route.notes || null,
        bestTime: route.bestTime || 'Anytime',
        weather: route.weather || 'Live conditions vary',
        waypointCoordinates: sanitizeCoordinates(route.waypointCoordinates || []),
        bounds: route.bounds || null,
      },
      is_saved: (userProgress.savedRouteIds || []).includes(route.id) || route.isSaved !== false,
      is_favorite: (userProgress.favoriteRouteIds || []).includes(route.id) || Boolean(route.isFavorite),
    }));

  return [...scenicRows, ...destinationRows, ...customRows];
}

function getSerializableCoordinate(coordinate) {
  return isValidCoordinate(coordinate)
    ? {
        latitude: Number(coordinate.latitude),
        longitude: Number(coordinate.longitude),
      }
    : null;
}

function buildDriveRows({ userId, drives = [], routeCatalog = [] }) {
  const routeById = routeCatalog.reduce((accumulator, route) => {
    accumulator[route.id] = route;
    return accumulator;
  }, {});

  return drives.map((drive) => {
    const route = drive.routeId ? routeById[drive.routeId] : null;
    const routeSnapshot = normalizeJsonObject(drive.routeSnapshot || route || {}, {});
    const tripType = drive.tripType || (route?.isTemporary ? 'destination' : route?.type === 'custom' ? 'custom' : 'scenic');

    return {
      user_id: userId,
      client_drive_id: drive.id,
      route_id: drive.routeId || null,
      route_name: drive.routeName || route?.name || routeSnapshot.name || null,
      destination_name: drive.destinationName || drive.routeName || route?.name || null,
      region: drive.region || route?.region || routeSnapshot.region || null,
      trip_type: tripType,
      distance_miles: Number(drive.miles || 0),
      duration_minutes: Number(drive.minutes || 0),
      average_speed_mph: Number(drive.averageSpeedMph || 0),
      max_speed_mph: Number(drive.maxSpeedMph || 0),
      time_of_day: drive.timeOfDay || null,
      completed_at: drive.completedAt || new Date().toISOString(),
      metadata: {
        routeSnapshot,
      },
    };
  });
}

function buildAchievementRows(userId, achievements = []) {
  return ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const achievement = achievements.find((item) => item.id === definition.id);
    return {
      user_id: userId,
      achievement_id: definition.id,
      progress: Number(achievement?.progress || 0),
      current_value: Number(achievement?.currentValue || 0),
      unlocked: Boolean(achievement?.unlocked),
      unlocked_at: achievement?.unlockedAt || null,
      metadata: {
        category: definition.category,
        target: definition.target,
        accent: definition.accent,
      },
    };
  });
}

async function deleteRowsById(table, ids = []) {
  if (!supabase || ids.length === 0) return;
  const { error } = await supabase.from(table).delete().in('id', ids);
  if (error) throw error;
}

export async function loadRouteCommunityPhotos(routeIds = []) {
  if (!supabase || routeIds.length === 0) {
    return {
      byRouteId: {},
      lastSyncedAt: null,
    };
  }

  const { data, error } = await supabase
    .from('route_photos')
    .select('*')
    .in('route_id', routeIds)
    .eq('is_visible', true)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const byRouteId = {};
  (data || []).map(normalizeRoutePhotoRow).filter(Boolean).forEach((photo) => {
    if (!byRouteId[photo.routeId]) {
      byRouteId[photo.routeId] = [];
    }
    if (byRouteId[photo.routeId].length < ROUTE_PHOTO_LIMIT) {
      byRouteId[photo.routeId].push(photo);
    }
  });

  return {
    byRouteId,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function uploadRouteCommunityPhoto({ userId, routeId, asset, routeName, userDisplayName }) {
  if (!supabase || !userId || !routeId || !asset?.uri) {
    throw new Error('Cloud route photo upload is not ready yet.');
  }

  const mimeType = asset.mimeType || 'image/jpeg';
  const extension = String(asset.fileName || mimeType.split('/')[1] || 'jpg')
    .split('.')
    .pop()
    .replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
  const filePath = `${routeId}/${userId}/${Date.now()}.${extension.toLowerCase()}`;
  const response = await fetch(asset.uri);
  const blob = await response.blob();

  const { error: uploadError } = await supabase.storage.from(ROUTE_PHOTO_BUCKET).upload(filePath, blob, {
    contentType: mimeType,
    upsert: false,
  });

  if (uploadError) throw uploadError;

  const photoUrl = getRoutePhotoPublicUrl(filePath);
  const insertPayload = {
    route_id: routeId,
    user_id: userId,
    storage_path: filePath,
    photo_url: photoUrl,
    width: Number(asset.width || 0) || null,
    height: Number(asset.height || 0) || null,
    is_visible: true,
    metadata: {
      routeName: routeName || null,
      uploadedByName: userDisplayName || 'Builder Driver',
      fileName: asset.fileName || null,
    },
  };

  const { data, error } = await supabase.from('route_photos').insert(insertPayload).select('*').single();
  if (error) throw error;

  return normalizeRoutePhotoRow(data || insertPayload);
}

export async function syncSavedRoutes(payload) {
  if (!supabase || !payload?.userId) return;

  const rows = buildSavedRouteRows(payload);
  const { data: existingRows, error: selectError } = await supabase
    .from('saved_routes')
    .select('id, client_key')
    .eq('user_id', payload.userId);

  if (selectError) throw selectError;

  const nextKeys = new Set(rows.map((row) => row.client_key));
  const staleIds = (existingRows || []).filter((row) => !nextKeys.has(row.client_key)).map((row) => row.id);

  if (rows.length > 0) {
    const { error: upsertError } = await supabase.from('saved_routes').upsert(rows, {
      onConflict: 'user_id,client_key',
    });
    if (upsertError) throw upsertError;
  }

  if (rows.length === 0 && (existingRows || []).length > 0) {
    await deleteRowsById('saved_routes', existingRows.map((row) => row.id));
    return;
  }

  await deleteRowsById('saved_routes', staleIds);
}

export async function syncDriveHistory(payload) {
  if (!supabase || !payload?.userId) return;

  const rows = buildDriveRows(payload);
  const { data: existingRows, error: selectError } = await supabase
    .from('drive_history')
    .select('id, client_drive_id')
    .eq('user_id', payload.userId);

  if (selectError) throw selectError;

  const nextIds = new Set(rows.map((row) => row.client_drive_id));
  const staleIds = (existingRows || []).filter((row) => !nextIds.has(row.client_drive_id)).map((row) => row.id);

  if (rows.length > 0) {
    const { error: upsertError } = await supabase.from('drive_history').upsert(rows, {
      onConflict: 'user_id,client_drive_id',
    });
    if (upsertError) throw upsertError;
  }

  if (rows.length === 0 && (existingRows || []).length > 0) {
    await deleteRowsById('drive_history', existingRows.map((row) => row.id));
    return;
  }

  await deleteRowsById('drive_history', staleIds);
}

export async function syncAchievementProgress({ userId, achievements }) {
  if (!supabase || !userId) return;

  const rows = buildAchievementRows(userId, achievements);
  const { error } = await supabase.from('achievements_progress').upsert(rows, {
    onConflict: 'user_id,achievement_id',
  });

  if (error) throw error;
}

export async function syncUserPreferences({
  userId,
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
}) {
  if (!supabase || !userId) return;

  const normalizedUserProgress = normalizeUserProgressPayload(userProgress);
  const normalizedPlannerPreview = normalizePlannerPreviewPayload(plannerPreview);
  const normalizedRouteLibraryState = normalizeRouteLibraryStatePayload(routeLibraryState);
  const normalizedWeeklyDriverScoreStore = normalizeWeeklyDriverScoreStorePayload(weeklyDriverScoreStore);
  const normalizedRecentSearchesStore = normalizeRecentSearchesStorePayload(recentSearchesStore);
  const normalizedPlaceSearchStore = normalizePlaceSearchStorePayload(placeSearchStore);

  const cloudBackup = buildCloudBackup({
    userId,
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
  });

  const payload = {
    user_id: userId,
    preferences: {
      appPreferences: normalizeAppPreferencesPayload(appPreferences),
      plannerPreview: {
        mode: normalizedPlannerPreview.mode,
        visibleFilters: normalizedPlannerPreview.visibleFilters,
        showFilters: normalizedPlannerPreview.showFilters,
      },
      routeLibraryState: normalizedRouteLibraryState,
      recentDestinationEntries: normalizedUserProgress.recentDestinationEntries,
      plannedRouteIds: normalizedUserProgress.plannedRouteIds,
      recentlyViewedRouteIds: normalizedUserProgress.recentlyViewedRouteIds,
      weeklyDriverScoreHistory: normalizedWeeklyDriverScoreStore.historyByWeekKey,
      recentSearchItems: normalizedRecentSearchesStore.items,
      placeSearchProvider: normalizedPlaceSearchStore.provider || DEFAULT_PLACE_SEARCH_STORE.provider,
      cloudBackupVersion: CLOUD_BACKUP_VERSION,
      cloudBackedUpAt: cloudBackup.savedAt,
      cloudBackup,
    },
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from('user_preferences').upsert(payload, {
    onConflict: 'user_id',
  });

  if (error) throw error;
}

export async function updateProfileIdentity({ userId, email, displayName }) {
  if (!supabase || !userId) return;

  const { error } = await supabase.from('profiles').upsert(
    {
      id: userId,
      email: email || null,
      display_name: displayName || (email ? email.split('@')[0] : 'Builder Driver'),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (error && !isRecoverableProfilesError(error)) throw error;
}

export function getDefaultCloudState() {
  return {
    profile: null,
    appPreferences: DEFAULT_APP_PREFERENCES,
    userProgress: DEFAULT_USER_PROGRESS,
    achievementStore: DEFAULT_ACHIEVEMENT_STORE,
    placeSearchStore: DEFAULT_PLACE_SEARCH_STORE,
    savedDestinationsStore: DEFAULT_SAVED_DESTINATIONS_STORE,
    customRoutesStore: DEFAULT_CUSTOM_ROUTES_STORE,
    weeklyDriverScoreStore: DEFAULT_WEEKLY_DRIVER_SCORE_STORE,
    recentSearchesStore: DEFAULT_RECENT_SEARCHES_STORE,
    plannerPreview: DEFAULT_PLANNER_PREVIEW,
    routeLibraryState: DEFAULT_ROUTE_LIBRARY_STATE,
    syncMeta: {
      profileUpdatedAt: null,
      preferencesUpdatedAt: null,
      savedRoutesUpdatedAt: null,
      driveHistoryUpdatedAt: null,
      achievementsUpdatedAt: null,
      hasRemoteData: false,
      hasCloudBackup: false,
      backupVersion: 0,
      backedUpAt: null,
    },
  };
}

export { hasSupabaseConfig, supabase };
