import * as TaskManager from 'expo-task-manager';

import {
  ACTIVE_DRIVE_BACKGROUND_TASK,
  DRIVE_SESSION_STATES,
  clearPersistedDriveSession,
  loadPersistedDriveAppStateRaw,
  loadPersistedDriveSession,
  normalizePersistedDriveSession,
  queueCompletedDriveFromPersistedSession,
  reducePersistedDriveSessionWithLocations,
  savePersistedDriveSession,
} from './driveSessionStore';
import {
  buildPersistedDriveLiveActivityPayload,
  endDriveLiveActivity,
  updateDriveLiveActivity,
} from './liveActivity';

let lastLiveActivityBackgroundUpdateAt = 0;

if (!TaskManager.isTaskDefined(ACTIVE_DRIVE_BACKGROUND_TASK)) {
  TaskManager.defineTask(ACTIVE_DRIVE_BACKGROUND_TASK, async ({ data, error }) => {
    if (error) {
      return;
    }

    const persistedAppState = await loadPersistedDriveAppStateRaw();
    if (persistedAppState === 'active') {
      return;
    }

    const snapshot = normalizePersistedDriveSession(await loadPersistedDriveSession());
    if (!snapshot?.session) {
      return;
    }

    const shouldProcessIdleFreeDrive =
      snapshot.status === DRIVE_SESSION_STATES.IDLE && snapshot.session?.mode === 'free';

    if (
      !shouldProcessIdleFreeDrive &&
      ![DRIVE_SESSION_STATES.PREPARING, DRIVE_SESSION_STATES.ACTIVE, DRIVE_SESSION_STATES.PAUSED].includes(snapshot.status)
    ) {
      return;
    }

    const nextSnapshot = reducePersistedDriveSessionWithLocations(snapshot, data?.locations || []);

    if (!nextSnapshot) return;

    if (nextSnapshot.status === DRIVE_SESSION_STATES.ENDED) {
      await endDriveLiveActivity(nextSnapshot.session?.id || nextSnapshot.session?.routeId || null);
      await queueCompletedDriveFromPersistedSession(nextSnapshot);
      await clearPersistedDriveSession();
      return;
    }

    await savePersistedDriveSession(nextSnapshot);

    const now = Date.now();
    if (now - lastLiveActivityBackgroundUpdateAt >= 15000) {
      const liveActivityPayload = buildPersistedDriveLiveActivityPayload(nextSnapshot);
      if (liveActivityPayload) {
        await updateDriveLiveActivity(liveActivityPayload);
        lastLiveActivityBackgroundUpdateAt = now;
      }
    }
  });
}
