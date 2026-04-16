import { NativeModules, Platform } from 'react-native';

const nativeModule = NativeModules.BuilderDriveLiveActivityModule;
const IOS_LIVE_ACTIVITY_MIN_VERSION = 16.1;
export const DRIVE_LIVE_ACTIVITY_DEEP_LINK_PREFIX = 'builderdriveclean://drive/active';

function getIOSVersionNumber() {
  if (Platform.OS !== 'ios') return 0;
  if (typeof Platform.Version === 'number') return Platform.Version;
  const parsed = parseFloat(String(Platform.Version || '0'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function canUseNativeLiveActivity() {
  return Platform.OS === 'ios' && getIOSVersionNumber() >= IOS_LIVE_ACTIVITY_MIN_VERSION && nativeModule;
}

function roundToSingleDecimal(value) {
  return Math.round(Number(value || 0) * 10) / 10;
}

function sanitizePayload(payload = {}) {
  return {
    driveId: String(payload.driveId || 'active-drive'),
    routeName: String(payload.routeName || 'Active drive'),
    regionName: String(payload.regionName || 'Builder Drive'),
    milesDriven: roundToSingleDecimal(payload.milesDriven || 0),
    etaMinutes: Math.max(0, Math.round(Number(payload.etaMinutes || 0))),
    elapsedMinutes: Math.max(0, Math.round(Number(payload.elapsedMinutes || 0))),
    compactTimeLabel: String(payload.compactTimeLabel || `${Math.max(0, Math.round(Number(payload.elapsedMinutes || 0)))}m`),
    detailTimeLabel: String(payload.detailTimeLabel || 'Drive active'),
    driverScoreGain: Math.max(0, Math.round(Number(payload.driverScoreGain || 0))),
    streakProgress: String(payload.streakProgress || '0/0d'),
    territoryDiscoveryPct: Math.max(0, Math.min(100, Math.round(Number(payload.territoryDiscoveryPct || 0)))),
    territoryLabel: String(payload.territoryLabel || '0% discovered'),
    isTracking: Boolean(payload.isTracking),
    statusLabel: String(payload.statusLabel || 'Drive active'),
    accentHex: String(payload.accentHex || '#60a5fa'),
    deepLinkURL: String(payload.deepLinkURL || getDriveLiveActivityDeepLink(payload.driveId || 'active-drive')),
  };
}

export function getDriveLiveActivityDeepLink(driveId = 'active-drive') {
  return `${DRIVE_LIVE_ACTIVITY_DEEP_LINK_PREFIX}?driveId=${encodeURIComponent(String(driveId || 'active-drive'))}`;
}

export async function isDriveLiveActivitySupported() {
  if (!canUseNativeLiveActivity()) return false;
  try {
    return Boolean(await nativeModule.isSupported());
  } catch (error) {
    return false;
  }
}

export async function startDriveLiveActivity(payload = {}) {
  if (!canUseNativeLiveActivity()) return false;
  try {
    await nativeModule.start(sanitizePayload(payload));
    return true;
  } catch (error) {
    return false;
  }
}

export async function updateDriveLiveActivity(payload = {}) {
  if (!canUseNativeLiveActivity()) return false;
  try {
    await nativeModule.update(sanitizePayload(payload));
    return true;
  } catch (error) {
    return false;
  }
}

export async function endDriveLiveActivity(driveId = null) {
  if (!canUseNativeLiveActivity()) return false;
  try {
    await nativeModule.end(driveId ? { driveId: String(driveId) } : {});
    return true;
  } catch (error) {
    return false;
  }
}

export function buildPersistedDriveLiveActivityPayload(snapshot) {
  if (!snapshot?.session) return null;

  const driveId = snapshot.session.id || snapshot.session.routeId || 'active-drive';
  const tracking = snapshot.tracking || {};
  const session = snapshot.session || {};
  const routeSnapshot = session.routeSnapshot || {};
  const milesDriven = Math.max(0, roundToSingleDecimal(tracking.sessionMiles || 0));
  const elapsedMinutes = Math.max(0, Math.round(Number(tracking.sessionMinutes || 0)));
  const isTracking = snapshot.status === 'active';
  const statusLabel =
    snapshot.status === 'paused' ? 'Paused' : snapshot.status === 'preparing' ? 'Preparing' : 'Drive active';

  return sanitizePayload({
    driveId,
    routeName: routeSnapshot.name || session.destination?.name || 'Active drive',
    regionName:
      routeSnapshot.region || session.destination?.subtitle || session.destination?.address || 'Builder Drive',
    milesDriven,
    etaMinutes: 0,
    elapsedMinutes,
    compactTimeLabel: `${elapsedMinutes}m`,
    detailTimeLabel: `${elapsedMinutes} min elapsed`,
    driverScoreGain: 0,
    streakProgress: `${Math.max(0, Math.round(Number(session.startStreak || 0)))}+ streak`,
    territoryDiscoveryPct: Math.max(0, Math.round(Number(session.startTerritoryProgress || 0))),
    territoryLabel: 'Tracking live',
    isTracking,
    statusLabel,
    accentHex: routeSnapshot.color || '#60a5fa',
    deepLinkURL: getDriveLiveActivityDeepLink(driveId),
  });
}
