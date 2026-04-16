import AsyncStorage from '@react-native-async-storage/async-storage';

export const ACTIVE_DRIVE_SESSION_STORAGE_KEY = 'builder-drive-active-session-v1';
export const COMPLETED_DRIVE_QUEUE_STORAGE_KEY = 'builder-drive-completed-drive-queue-v1';
export const DRIVE_APP_STATE_STORAGE_KEY = 'builder-drive-app-state-v1';
export const ACTIVE_DRIVE_BACKGROUND_TASK = 'builder-drive-active-location';
export const DRIVE_SESSION_VERSION = 1;
export const DRIVE_SESSION_STATES = Object.freeze({
  IDLE: 'idle',
  PREPARING: 'preparing',
  ACTIVE: 'active',
  PAUSED: 'paused',
  ENDED: 'ended',
});

const MIN_MOVEMENT_MILES = 0.0025;
const MAX_REASONABLE_LEG_MILES = 0.35;
const MAX_REASONABLE_SPEED_MPH = 120;
const BACKGROUND_STOP_GRACE_MS = 3 * 60 * 1000;
const AUTO_END_IDLE_MS = 8 * 60 * 1000;
const AUTO_END_DESTINATION_MILES = 0.03;
const AUTO_END_MIN_DRIVE_MILES = 0.15;

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function isValidCoordinate(coordinate) {
  return Number.isFinite(coordinate?.latitude) && Number.isFinite(coordinate?.longitude);
}

function sanitizeCoordinate(coordinate) {
  return isValidCoordinate(coordinate)
    ? {
        latitude: Number(coordinate.latitude),
        longitude: Number(coordinate.longitude),
      }
    : null;
}

function normalizeHeading(degrees) {
  return (((Number(degrees) || 0) % 360) + 360) % 360;
}

function getHeadingLabel(heading = 0) {
  const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return labels[Math.round(normalizeHeading(heading) / 45) % 8];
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
  return Math.round((toDegrees(Math.atan2(y, x)) + 360) % 360);
}

function getDistanceBetweenCoordinatesMiles(first, second) {
  if (!isValidCoordinate(first) || !isValidCoordinate(second)) return 0;

  const toRadians = (value) => (value * Math.PI) / 180;
  const earthRadiusMiles = 3958.8;
  const latitudeDelta = toRadians(second.latitude - first.latitude);
  const longitudeDelta = toRadians(second.longitude - first.longitude);
  const firstLatitude = toRadians(first.latitude);
  const secondLatitude = toRadians(second.latitude);
  const a =
    Math.sin(latitudeDelta / 2) * Math.sin(latitudeDelta / 2) +
    Math.sin(longitudeDelta / 2) * Math.sin(longitudeDelta / 2) * Math.cos(firstLatitude) * Math.cos(secondLatitude);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMiles * c;
}

function getAverageSpeed(miles = 0, minutes = 0) {
  return Math.round(Number(miles || 0) / Math.max(Number(minutes || 0) / 60, 0.2));
}

function getTimeBucketFromTimestamp(timestamp = Date.now()) {
  const hour = new Date(timestamp).getHours();
  if (hour >= 5 && hour < 10) return 'Sunrise';
  if (hour >= 18 || hour < 5) return 'Night';
  return 'Day';
}

function getMovementStatus(speedMph = 0, hasFix = false) {
  if (!hasFix) return 'Waiting for GPS';
  if (speedMph >= 60) return 'Freeway pace';
  if (speedMph >= 32) return 'Cruising';
  if (speedMph >= 8) return 'Rolling';
  return 'Stopped';
}

function sortCoordinatesByTime(points = []) {
  return (points || [])
    .filter((point) => isValidCoordinate(point) && Number.isFinite(new Date(point.timestamp || 0).getTime()))
    .sort((first, second) => new Date(first.timestamp).getTime() - new Date(second.timestamp).getTime());
}

function dedupePathAppend(path = [], coordinate, timestamp) {
  if (!isValidCoordinate(coordinate)) return path;
  const nextPoint = {
    latitude: Number(coordinate.latitude),
    longitude: Number(coordinate.longitude),
    timestamp: timestamp || new Date().toISOString(),
  };
  const previousPoint = path[path.length - 1];
  if (!previousPoint) return [nextPoint];
  const deltaMiles = getDistanceBetweenCoordinatesMiles(previousPoint, nextPoint);
  const sameTimestamp = previousPoint.timestamp && nextPoint.timestamp && previousPoint.timestamp === nextPoint.timestamp;
  if (deltaMiles < 0.0004 && sameTimestamp) return path;
  if (deltaMiles < 0.0004) {
    return [...path.slice(0, -1), nextPoint];
  }
  return [...path, nextPoint];
}

export function createDefaultPassiveTracking() {
  return {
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
  };
}

function createDefaultTelemetryState(startedAt = Date.now(), initialCoordinate = null) {
  const seedPath = isValidCoordinate(initialCoordinate)
    ? [
        {
          latitude: Number(initialCoordinate.latitude),
          longitude: Number(initialCoordinate.longitude),
          timestamp: new Date(startedAt).toISOString(),
        },
      ]
    : [];

  return {
    path: seedPath,
    lastTrackedCoordinate: sanitizeCoordinate(initialCoordinate),
    lastTrackedTimestamp: startedAt,
    lastMovementAt: null,
    movingSampleStreak: 0,
    stationarySampleStreak: 0,
    recentSpeedSamples: [],
    lastStableHeading: 0,
    lastHeadingUpdate: 0,
    endedAt: null,
    endReason: null,
  };
}

function buildTrackingFromLocation(previousTracking, telemetry, sessionStartedAt, locationSample) {
  const coords = locationSample?.coords || {};
  const accuracy = typeof coords.accuracy === 'number' ? coords.accuracy : 999;
  const nextCoordinate = sanitizeCoordinate({
    latitude: coords.latitude,
    longitude: coords.longitude,
  });
  if (!nextCoordinate) {
    return {
      tracking: previousTracking,
      telemetry,
      status: previousTracking?.isMoving ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED,
    };
  }

  const timestamp = locationSample?.timestamp || Date.now();
  const previousCoordinate = telemetry?.lastTrackedCoordinate || null;
  const previousTimestamp = telemetry?.lastTrackedTimestamp || null;
  const elapsedSeconds = previousTimestamp && timestamp > previousTimestamp ? (timestamp - previousTimestamp) / 1000 : 0;

  let speedMph = coords.speed != null && coords.speed >= 0 ? coords.speed * 2.236936 : 0;
  let heading = coords.heading != null && coords.heading >= 0 ? coords.heading : telemetry?.lastStableHeading || 0;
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

  const gpsSpeedCandidate = Number.isFinite(speedMph) && speedMph > 0 && speedMph < 140 ? speedMph : 0;
  const speedCandidate = gpsSpeedCandidate > 0 ? gpsSpeedCandidate : derivedSpeedMph;
  const hasReliableAccuracy = accuracy <= 32;
  const hasUsableAccuracy = accuracy <= 55;
  const lowConfidenceAccuracy = accuracy > 80;
  const impossibleJump = (elapsedSeconds > 0 && derivedSpeedMph > MAX_REASONABLE_SPEED_MPH) || legMiles > MAX_REASONABLE_LEG_MILES;
  const likelyStationary = (legMiles < MIN_MOVEMENT_MILES && speedCandidate < 3) || (lowConfidenceAccuracy && speedCandidate < 4);
  const reliableMotionSignal =
    hasUsableAccuracy &&
    (gpsSpeedCandidate >= 5 || (elapsedSeconds >= 2 && elapsedSeconds <= 10 && legMiles >= 0.005 && derivedSpeedMph >= 5));
  const softMotionSignal = hasReliableAccuracy && elapsedSeconds >= 2 && legMiles >= 0.003 && derivedSpeedMph >= 4;

  if (impossibleJump) {
    return {
      tracking: {
        ...previousTracking,
        hasFix: true,
        location: nextCoordinate,
        accuracy: Math.round(accuracy),
        updatedAt: timestamp,
      },
      telemetry: {
        ...telemetry,
        lastTrackedCoordinate: nextCoordinate,
        lastTrackedTimestamp: timestamp,
      },
      status: previousTracking?.isMoving ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED,
    };
  }

  let movingSampleStreak = telemetry?.movingSampleStreak || 0;
  let stationarySampleStreak = telemetry?.stationarySampleStreak || 0;

  if (reliableMotionSignal || softMotionSignal) {
    movingSampleStreak = Math.min(movingSampleStreak + 1, 5);
    stationarySampleStreak = 0;
  } else if (likelyStationary) {
    stationarySampleStreak = Math.min(stationarySampleStreak + 1, 5);
    movingSampleStreak = Math.max(0, movingSampleStreak - 1);
  } else {
    movingSampleStreak = Math.max(0, movingSampleStreak - 1);
    stationarySampleStreak = Math.max(0, stationarySampleStreak - 1);
  }

  let movementConfirmed = movingSampleStreak >= 2 && stationarySampleStreak < 2;
  if (likelyStationary && stationarySampleStreak >= 2) {
    movementConfirmed = false;
  }

  let recentSpeedSamples = telemetry?.recentSpeedSamples || [];
  let normalizedSpeedMph = 0;
  if (movementConfirmed) {
    recentSpeedSamples = [...recentSpeedSamples, Math.min(speedCandidate, 110)].slice(-4);
    const weightedSpeedTotal = recentSpeedSamples.reduce((total, value, index) => total + value * (index + 1), 0);
    const totalWeight = recentSpeedSamples.reduce((total, _, index) => total + index + 1, 0);
    normalizedSpeedMph = totalWeight > 0 ? weightedSpeedTotal / totalWeight : speedCandidate;
  } else {
    recentSpeedSamples = [];
  }

  if (!movementConfirmed || normalizedSpeedMph < 3.5) {
    normalizedSpeedMph = 0;
  }

  if (movementConfirmed && hasUsableAccuracy && legMiles >= MIN_MOVEMENT_MILES && derivedSpeedMph <= MAX_REASONABLE_SPEED_MPH) {
    incrementalMiles = legMiles;
  }

  let stableHeading = telemetry?.lastStableHeading || 0;
  let lastHeadingUpdate = telemetry?.lastHeadingUpdate || 0;
  if (movementConfirmed && normalizedSpeedMph >= 1) {
    const headingDelta = Math.abs(heading - lastHeadingUpdate);
    const headingWrapped = Math.abs(360 - headingDelta);
    if (Math.min(headingDelta, headingWrapped) >= 8) {
      stableHeading = Math.round(heading);
      lastHeadingUpdate = heading;
    }
  }

  const nextSessionMiles = +Number((previousTracking?.sessionMiles || 0) + incrementalMiles).toFixed(2);
  const sessionMinutes = Math.max(0, Math.round((timestamp - sessionStartedAt) / 60000));
  const movementStatus = getMovementStatus(normalizedSpeedMph, true);
  const path = dedupePathAppend(telemetry?.path || [], nextCoordinate, new Date(timestamp).toISOString());
  const nextLastMovementAt =
    movementConfirmed && normalizedSpeedMph >= 3
      ? timestamp
      : telemetry?.lastMovementAt || (previousTracking?.isMoving ? timestamp : null);

  return {
    tracking: {
      ...previousTracking,
      hasFix: true,
      location: nextCoordinate,
      speedMph: +normalizedSpeedMph.toFixed(1),
      heading: stableHeading,
      headingLabel: movementConfirmed && normalizedSpeedMph > 0 ? getHeadingLabel(stableHeading) : previousTracking?.headingLabel || 'N',
      isMoving: movementConfirmed && normalizedSpeedMph >= 3,
      movementStatus,
      sessionMiles: nextSessionMiles,
      sessionMinutes,
      maxSpeedMph: Math.max(previousTracking?.maxSpeedMph || 0, Math.round(normalizedSpeedMph)),
      accuracy: Math.round(accuracy),
      updatedAt: timestamp,
    },
    telemetry: {
      ...telemetry,
      path,
      lastTrackedCoordinate: nextCoordinate,
      lastTrackedTimestamp: timestamp,
      lastMovementAt: nextLastMovementAt,
      movingSampleStreak,
      stationarySampleStreak,
      recentSpeedSamples,
      lastStableHeading: stableHeading,
      lastHeadingUpdate,
    },
    status: movementConfirmed && normalizedSpeedMph >= 3 ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED,
  };
}

export function createPersistedDriveSession({ session, tracking, status = DRIVE_SESSION_STATES.ACTIVE }) {
  const startedAt = Number(session?.startedAt || Date.now());
  const nextTracking = {
    ...createDefaultPassiveTracking(),
    ...(tracking || {}),
  };

  return {
    version: DRIVE_SESSION_VERSION,
    status,
    session: session || null,
    tracking: nextTracking,
    telemetry: createDefaultTelemetryState(startedAt, nextTracking.location),
    createdAt: startedAt,
    updatedAt: nextTracking.updatedAt || startedAt,
  };
}

export function mergeForegroundStateIntoPersistedDrive(snapshot, { session, tracking, status }) {
  if (!session) return null;

  const previousSnapshot = snapshot || createPersistedDriveSession({ session, tracking, status });
  const nextTracking = {
    ...previousSnapshot.tracking,
    ...tracking,
  };
  const nextStatus =
    status ||
    (nextTracking.isMoving
      ? DRIVE_SESSION_STATES.ACTIVE
      : previousSnapshot.status === DRIVE_SESSION_STATES.PREPARING
        ? DRIVE_SESSION_STATES.PREPARING
        : DRIVE_SESSION_STATES.PAUSED);
  const timestamp = nextTracking.updatedAt || Date.now();

  return {
    ...previousSnapshot,
    status: nextStatus,
    session: session || previousSnapshot.session,
    tracking: nextTracking,
    telemetry: {
      ...previousSnapshot.telemetry,
      path: dedupePathAppend(previousSnapshot.telemetry?.path || [], nextTracking.location, new Date(timestamp).toISOString()),
      lastTrackedCoordinate: sanitizeCoordinate(nextTracking.location) || previousSnapshot.telemetry?.lastTrackedCoordinate || null,
      lastTrackedTimestamp: timestamp,
      lastMovementAt: nextTracking.isMoving ? timestamp : previousSnapshot.telemetry?.lastMovementAt || null,
      lastStableHeading: Number(nextTracking.heading || previousSnapshot.telemetry?.lastStableHeading || 0),
      lastHeadingUpdate: Number(nextTracking.heading || previousSnapshot.telemetry?.lastHeadingUpdate || 0),
      recentSpeedSamples:
        nextTracking.speedMph > 0 ? [Number(nextTracking.speedMph || 0)] : previousSnapshot.telemetry?.recentSpeedSamples || [],
      movingSampleStreak: nextTracking.isMoving ? Math.max(previousSnapshot.telemetry?.movingSampleStreak || 0, 2) : 0,
      stationarySampleStreak: nextTracking.isMoving ? 0 : Math.max(previousSnapshot.telemetry?.stationarySampleStreak || 0, 2),
    },
    updatedAt: timestamp,
  };
}

export function reducePersistedDriveSessionWithLocations(snapshot, locations = []) {
  if (!snapshot?.session) return snapshot;

  const orderedLocations = (locations || [])
    .filter((location) => Number.isFinite(location?.timestamp) && Number.isFinite(location?.coords?.latitude) && Number.isFinite(location?.coords?.longitude))
    .sort((first, second) => first.timestamp - second.timestamp);

  return orderedLocations.reduce((currentSnapshot, locationSample) => {
    const reduction = buildTrackingFromLocation(
      currentSnapshot.tracking,
      currentSnapshot.telemetry,
      Number(currentSnapshot.session?.startedAt || currentSnapshot.createdAt || locationSample.timestamp),
      locationSample
    );

    const nextSnapshot = {
      ...currentSnapshot,
      status: reduction.status,
      tracking: reduction.tracking,
      telemetry: reduction.telemetry,
      updatedAt: reduction.tracking.updatedAt || currentSnapshot.updatedAt,
    };

    return maybeAutoEndDriveSession(nextSnapshot);
  }, snapshot);
}

export function maybeAutoEndDriveSession(snapshot) {
  if (!snapshot?.session || snapshot.status === DRIVE_SESSION_STATES.ENDED) return snapshot;

  const sessionMiles = Number(snapshot.tracking?.sessionMiles || 0);
  const updatedAt = Number(snapshot.tracking?.updatedAt || snapshot.updatedAt || Date.now());
  const lastMovementAt = Number(snapshot.telemetry?.lastMovementAt || 0);
  const idleMs = lastMovementAt ? Math.max(0, updatedAt - lastMovementAt) : 0;
  const destinationDistanceMiles = isValidCoordinate(snapshot.tracking?.location) && isValidCoordinate(snapshot.session?.destinationCoordinate)
    ? getDistanceBetweenCoordinatesMiles(snapshot.tracking.location, snapshot.session.destinationCoordinate)
    : Infinity;

  if (
    sessionMiles >= AUTO_END_MIN_DRIVE_MILES &&
    !snapshot.tracking?.isMoving &&
    ((destinationDistanceMiles <= AUTO_END_DESTINATION_MILES && idleMs >= BACKGROUND_STOP_GRACE_MS) ||
      idleMs >= AUTO_END_IDLE_MS)
  ) {
    return {
      ...snapshot,
      status: DRIVE_SESSION_STATES.ENDED,
      telemetry: {
        ...snapshot.telemetry,
        endedAt: updatedAt,
        endReason: destinationDistanceMiles <= AUTO_END_DESTINATION_MILES ? 'arrived' : 'idle-timeout',
      },
      updatedAt,
    };
  }

  return snapshot;
}

export function buildCompletedDriveFromPersistedSession(snapshot) {
  if (!snapshot?.session) return null;

  const routeSnapshot = snapshot.session.routeSnapshot || null;
  const completedAt = snapshot.telemetry?.endedAt || snapshot.tracking?.updatedAt || Date.now();
  const miles = Number(snapshot.tracking?.sessionMiles || 0);
  const minutes = Math.max(1, Number(snapshot.tracking?.sessionMinutes || 0));
  const averageSpeedMph = getAverageSpeed(miles, minutes);
  const tripType =
    snapshot.session?.mode === 'destination'
      ? 'destination'
      : routeSnapshot?.type === 'custom'
        ? 'custom'
        : 'scenic';

  return {
    id: `${snapshot.session.id || 'drive'}-${completedAt}`,
    completedAt: new Date(completedAt).toISOString(),
    date: new Date(completedAt).toLocaleDateString([], { month: 'short', day: 'numeric' }),
    miles,
    minutes,
    timeOfDay: getTimeBucketFromTimestamp(completedAt),
    routeId: routeSnapshot?.id || snapshot.session?.routeId || null,
    routeName: routeSnapshot?.name || snapshot.session?.destination?.name || null,
    destinationName: tripType === 'destination' ? snapshot.session?.destination?.name || routeSnapshot?.name || null : null,
    tripType,
    averageSpeedMph,
    maxSpeedMph: Math.max(Number(snapshot.tracking?.maxSpeedMph || 0), averageSpeedMph),
    region:
      routeSnapshot?.region ||
      snapshot.session?.destination?.subtitle ||
      snapshot.session?.destination?.address ||
      null,
    routeSnapshot,
    source: 'background-recovery',
    endReason: snapshot.telemetry?.endReason || 'manual',
  };
}

async function readJsonStorage(key, fallback) {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
}

export async function loadPersistedDriveSession() {
  return readJsonStorage(ACTIVE_DRIVE_SESSION_STORAGE_KEY, null);
}

export async function savePersistedDriveSession(snapshot) {
  if (!snapshot) {
    await AsyncStorage.removeItem(ACTIVE_DRIVE_SESSION_STORAGE_KEY);
    return;
  }
  await AsyncStorage.setItem(ACTIVE_DRIVE_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
}

export async function clearPersistedDriveSession() {
  await AsyncStorage.removeItem(ACTIVE_DRIVE_SESSION_STORAGE_KEY);
}

export async function queueCompletedDriveFromPersistedSession(snapshot) {
  const completedDrive = buildCompletedDriveFromPersistedSession(snapshot);
  if (!completedDrive) return null;

  const existingQueue = await readJsonStorage(COMPLETED_DRIVE_QUEUE_STORAGE_KEY, []);
  const dedupedQueue = [completedDrive, ...(existingQueue || []).filter((item) => item?.id !== completedDrive.id)];
  await AsyncStorage.setItem(COMPLETED_DRIVE_QUEUE_STORAGE_KEY, JSON.stringify(dedupedQueue.slice(0, 8)));
  return completedDrive;
}

export async function loadQueuedCompletedDrives() {
  const queue = await readJsonStorage(COMPLETED_DRIVE_QUEUE_STORAGE_KEY, []);
  return Array.isArray(queue) ? queue : [];
}

export async function clearQueuedCompletedDrives() {
  await AsyncStorage.removeItem(COMPLETED_DRIVE_QUEUE_STORAGE_KEY);
}

export async function setPersistedDriveAppState(nextState = 'active') {
  await AsyncStorage.setItem(DRIVE_APP_STATE_STORAGE_KEY, String(nextState || 'active'));
}

export async function getPersistedDriveAppState() {
  try {
    return (await AsyncStorage.getItem(DRIVE_APP_STATE_STORAGE_KEY)) || null;
  } catch (error) {
    return null;
  }
}

export async function loadPersistedDriveAppStateRaw() {
  try {
    return (await AsyncStorage.getItem(DRIVE_APP_STATE_STORAGE_KEY)) || null;
  } catch (error) {
    return null;
  }
}

export function restorePassiveTrackingFromPersistedSession(snapshot) {
  if (!snapshot?.tracking) return createDefaultPassiveTracking();
  return {
    ...createDefaultPassiveTracking(),
    ...snapshot.tracking,
  };
}

export function restoreNavigationSessionFromPersistedSession(snapshot) {
  return snapshot?.session || null;
}

export function normalizePersistedDriveSession(snapshot) {
  if (!snapshot?.session) return null;

  const normalizedTracking = {
    ...createDefaultPassiveTracking(),
    ...(snapshot.tracking || {}),
  };
  const normalizedTelemetry = {
    ...createDefaultTelemetryState(snapshot.session?.startedAt || snapshot.createdAt || Date.now(), normalizedTracking.location),
    ...(snapshot.telemetry || {}),
    path: sortCoordinatesByTime(snapshot.telemetry?.path || []),
    lastTrackedCoordinate: sanitizeCoordinate(snapshot.telemetry?.lastTrackedCoordinate || normalizedTracking.location),
  };

  return {
    version: snapshot.version || DRIVE_SESSION_VERSION,
    status: snapshot.status || (normalizedTracking.isMoving ? DRIVE_SESSION_STATES.ACTIVE : DRIVE_SESSION_STATES.PAUSED),
    session: snapshot.session,
    tracking: normalizedTracking,
    telemetry: normalizedTelemetry,
    createdAt: snapshot.createdAt || snapshot.session?.startedAt || Date.now(),
    updatedAt: snapshot.updatedAt || normalizedTracking.updatedAt || Date.now(),
  };
}
