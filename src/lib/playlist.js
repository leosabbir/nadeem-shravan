// Pure playlist logic, extracted from the original class component so it
// can be unit-tested. The localStorage key is unchanged ("ns-songs") so a
// playlist saved by the 2020 app still loads in this one.

export const LOCAL_STORAGE_KEY = 'ns-songs';

export function loadPlaylist(storage, fallback) {
  try {
    const parsed = JSON.parse(storage.getItem(LOCAL_STORAGE_KEY));
    if (Array.isArray(parsed)) return parsed.filter((t) => t && t.title && t.link);
  } catch {
    // corrupted storage -> fall through to the default playlist
  }
  return [...fallback];
}

export function savePlaylist(storage, playlist) {
  try {
    storage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(playlist));
  } catch {
    // storage full/unavailable: playback still works without persistence
  }
}

/** Index of the next/previous track, wrapping around like the original. */
export function stepIndex(currentIdx, length, delta) {
  if (length === 0) return -1;
  return (currentIdx + delta + length) % length;
}

/**
 * Remove a track and work out what should happen to playback.
 * Returns the new playlist, the new current index, and whether the
 * currently-playing track was the one removed.
 */
export function removeTrack(playlist, removeIdx, currentIdx) {
  const next = playlist.filter((_, i) => i !== removeIdx);
  if (next.length === 0) return { playlist: next, currentIdx: -1, removedCurrent: currentIdx === removeIdx };
  if (removeIdx < currentIdx) return { playlist: next, currentIdx: currentIdx - 1, removedCurrent: false };
  if (removeIdx === currentIdx) {
    // Play whatever slid into the removed track's slot (or wrap to the top).
    return { playlist: next, currentIdx: removeIdx % next.length, removedCurrent: true };
  }
  return { playlist: next, currentIdx, removedCurrent: false };
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
