import { useCallback, useEffect, useRef, useState } from 'react';
import AlbumList from './components/AlbumList.jsx';
import AlbumDetails from './components/AlbumDetails.jsx';
import MusicPlayer from './components/MusicPlayer.jsx';
import { DEFAULT_PLAYLIST } from './data/fallback.js';
import { fetchAlbumDetails, fetchAlbums } from './lib/api.js';
import { loadPlaylist, removeTrack, savePlaylist, stepIndex } from './lib/playlist.js';

// A tiny silent WAV used to "unlock" both audio elements inside a user
// gesture, so either one may start playback later with the screen off.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';

// Modernized App: class component -> hooks, axios -> fetch,
// react-device-detect -> CSS, react-sidebar -> a small built-in drawer.
// Behaviour preserved: album list, album view, Play All / Add All,
// localStorage playlist ("ns-songs"), next/prev with wraparound,
// auto-advance on track end, mute, seek.
//
// Screen-off auto-advance (the hard part): mobile browsers refuse to
// start a *fresh* source in the background. Changing src on the playing
// element and calling play() in the 'ended' handler is not enough on
// every browser. So playback uses two audio elements that swap roles:
// while one plays, the next song is preloaded into the other (which was
// unlocked by an earlier tap). At track end we synchronously play the
// preloaded element — no fresh load, no React re-render in between.
// Media Session gives lock-screen controls, and an optional wake lock
// can keep the screen on as a fallback.
export default function App() {
  const [albums, setAlbums] = useState([]);
  const [offline, setOffline] = useState(false);
  const [view, setView] = useState({ mode: 'playlist', albumName: null, songs: [] });
  const [albumLoading, setAlbumLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [playlist, setPlaylist] = useState(() => loadPlaylist(localStorage, DEFAULT_PLAYLIST));
  const [current, setCurrent] = useState({ track: null, playlistIdx: -1 });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [keepScreenOn, setKeepScreenOn] = useState(
    () => localStorage.getItem('ns-keep-screen-on') === '1',
  );

  const slotRefs = useRef([null, null]); // the two <audio> elements
  const activeSlotRef = useRef(0);
  const slotTrackRef = useRef([null, null]); // link loaded in each slot
  const unlockedRef = useRef([false, false]);
  const mutedRef = useRef(false);
  const wakeLockRef = useRef(null);
  // Latest values for callbacks that must not go stale (media-session
  // handlers, the audio 'ended' handler firing with the screen off).
  const stateRef = useRef({});
  stateRef.current = { playlist, current, isPlaying };

  const activeAudio = useCallback(
    () => slotRefs.current[activeSlotRef.current],
    [],
  );

  useEffect(() => {
    let cancelled = false;
    fetchAlbums().then(({ albums: list, offline: isOffline }) => {
      if (cancelled) return;
      setAlbums(list);
      setOffline(isOffline);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { savePlaylist(localStorage, playlist); }, [playlist]);

  // Unlock both elements on the first tap anywhere: play a silent clip
  // (muted) in each so the browser later lets either start in the
  // background. Runs before click handlers, so it never fights playback.
  useEffect(() => {
    const unlock = () => {
      slotRefs.current.forEach((el, slot) => {
        if (!el || unlockedRef.current[slot] || slotTrackRef.current[slot]) return;
        unlockedRef.current[slot] = true;
        el.muted = true;
        el.src = SILENT_WAV;
        el.play()
          .then(() => {
            el.pause();
            el.removeAttribute('src');
            el.load();
            el.muted = mutedRef.current;
          })
          .catch(() => { el.muted = mutedRef.current; });
      });
    };
    document.addEventListener('pointerdown', unlock, { capture: true });
    return () => document.removeEventListener('pointerdown', unlock, { capture: true });
  }, []);

  const playElement = useCallback((el) => {
    el.muted = mutedRef.current;
    const attempt = el.play();
    if (attempt) {
      attempt.catch(() => {
        // One retry once enough of the track has buffered.
        el.addEventListener('canplay', () => { el.play().catch(() => {}); }, { once: true });
      });
    }
  }, []);

  // Preload the track after `idx` into the idle slot.
  const preloadNext = useCallback((list, idx) => {
    if (!list || list.length === 0 || idx < 0) return;
    const next = list[stepIndex(idx, list.length, 1)];
    const idle = 1 - activeSlotRef.current;
    const el = slotRefs.current[idle];
    if (!el || !next || slotTrackRef.current[idle] === next.link) return;
    slotTrackRef.current[idle] = next.link;
    el.preload = 'auto';
    el.src = next.link;
    el.load();
  }, []);

  // Start a track now. If it is already preloaded in the idle slot,
  // swap slots and play it synchronously (the screen-off path);
  // otherwise load it into the active slot. State mirrors for the UI.
  const startTrack = useCallback((track, playlistIdx, autoplay = true) => {
    if (!track) return;
    const idx = playlistIdx ?? -1;
    setCurrent({ track, playlistIdx: idx });
    stateRef.current = {
      ...stateRef.current,
      current: { track, playlistIdx: idx },
    };
    setCurrentTime(0);
    setDuration(0);

    const idle = 1 - activeSlotRef.current;
    if (slotTrackRef.current[idle] === track.link && slotRefs.current[idle]) {
      const old = activeAudio();
      if (old) old.pause();
      activeSlotRef.current = idle;
      const el = slotRefs.current[idle];
      el.currentTime = 0;
      if (autoplay) playElement(el);
    } else {
      const el = activeAudio();
      if (!el) return;
      slotTrackRef.current[activeSlotRef.current] = track.link;
      el.src = track.link;
      if (autoplay) playElement(el);
      else el.load();
    }
    preloadNext(stateRef.current.playlist, idx);
  }, [activeAudio, playElement, preloadNext]);

  const stopPlayback = useCallback(() => {
    setCurrent({ track: null, playlistIdx: -1 });
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    slotRefs.current.forEach((el, slot) => {
      if (!el) return;
      el.pause();
      el.removeAttribute('src');
      el.load();
      slotTrackRef.current[slot] = null;
    });
  }, []);

  const playTrack = useCallback((track, playlistIdx) => {
    startTrack(track, playlistIdx, true);
  }, [startTrack]);

  const playFromPlaylist = useCallback((idx) => {
    const list = stateRef.current.playlist;
    if (list.length === 0) return;
    const wrapped = ((idx % list.length) + list.length) % list.length;
    playTrack(list[wrapped], wrapped);
  }, [playTrack]);

  // Read through stateRef so the 'ended' handler and media-session
  // buttons always act on the latest playlist/index, even when they
  // fire while the page is hidden and React has not re-rendered.
  const step = useCallback((delta) => {
    const { playlist: list, current: cur } = stateRef.current;
    if (list.length === 0) return;
    const idx = stepIndex(cur.playlistIdx, list.length, delta);
    startTrack(list[idx], idx, true);
  }, [startTrack]);

  const playNext = useCallback(() => step(1), [step]);
  const playPrev = useCallback(() => step(-1), [step]);

  const handleEnded = useCallback((slot) => {
    if (slot !== activeSlotRef.current) return;
    step(1);
  }, [step]);

  // If the playlist changes under the current track, refresh preload.
  useEffect(() => {
    preloadNext(playlist, current.playlistIdx);
  }, [playlist, current.playlistIdx, preloadNext]);

  // Media Session: tells Android/Chrome this is a media player, which
  // keeps background playback alive and gives lock-screen controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const handlers = {
      play: () => { const el = activeAudio(); if (el) playElement(el); },
      pause: () => { activeAudio()?.pause(); },
      previoustrack: () => step(-1),
      nexttrack: () => step(1),
      seekto: (details) => {
        const el = activeAudio();
        if (el && Number.isFinite(details.seekTime)) el.currentTime = details.seekTime;
      },
    };
    for (const [action, handler] of Object.entries(handlers)) {
      try { ms.setActionHandler(action, handler); } catch { /* unsupported action */ }
    }
    return () => {
      for (const action of Object.keys(handlers)) {
        try { ms.setActionHandler(action, null); } catch { /* ignore */ }
      }
    };
  }, [step, activeAudio, playElement]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = current.track
      ? new MediaMetadata({ title: current.track.title, artist: 'Nadeem-Shravan' })
      : null;
  }, [current.track]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [isPlaying]);

  // Optional wake lock: keep the screen on while playing (fallback for
  // browsers that still refuse background starts). Re-acquired when
  // the page becomes visible again, since the OS drops it on hide.
  useEffect(() => {
    localStorage.setItem('ns-keep-screen-on', keepScreenOn ? '1' : '0');
    if (!keepScreenOn || !isPlaying || !('wakeLock' in navigator)) {
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
      return undefined;
    }
    let cancelled = false;
    const acquire = async () => {
      try {
        const lock = await navigator.wakeLock.request('screen');
        if (cancelled) { lock.release().catch(() => {}); return; }
        wakeLockRef.current = lock;
      } catch { /* wake lock is best-effort */ }
    };
    acquire();
    const onVisible = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    };
  }, [keepScreenOn, isPlaying]);

  const selectAlbum = useCallback(async (albumName) => {
    setSidebarOpen(false);
    setAlbumLoading(true);
    setView({ mode: 'album', albumName, songs: [] });
    const { songs, offline: isOffline } = await fetchAlbumDetails(albumName);
    setOffline(isOffline);
    setView({ mode: 'album', albumName, songs });
    setAlbumLoading(false);
  }, []);

  const addToPlaylist = useCallback((tracks) => {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    setPlaylist((prev) => [...prev, ...list]);
  }, []);

  const playAll = useCallback((songs) => {
    if (songs.length === 0) return;
    setPlaylist(songs);
    stateRef.current = { ...stateRef.current, playlist: songs };
    startTrack(songs[0], 0, true);
  }, [startTrack]);

  const clearPlaylist = useCallback(() => {
    // The original forgot to persist this; the save effect above fixes that.
    setPlaylist([]);
    stopPlayback();
  }, [stopPlayback]);

  const removeFromPlaylist = useCallback((idx) => {
    const result = removeTrack(playlist, idx, current.playlistIdx);
    setPlaylist(result.playlist);
    stateRef.current = { ...stateRef.current, playlist: result.playlist };
    if (result.playlist.length === 0) {
      stopPlayback();
    } else if (result.removedCurrent) {
      // Keep playing (or stay paused) with the track that took its place.
      startTrack(result.playlist[result.currentIdx], result.currentIdx, isPlaying);
    } else {
      setCurrent((prev) => ({ ...prev, playlistIdx: result.currentIdx }));
    }
  }, [playlist, current.playlistIdx, isPlaying, startTrack, stopPlayback]);

  const togglePlay = useCallback(() => {
    const el = activeAudio();
    if (!el || !stateRef.current.current.track) return;
    if (el.paused) playElement(el);
    else el.pause();
  }, [activeAudio, playElement]);

  const albumList = (
    <AlbumList
      albums={albums}
      selectedAlbum={view.mode === 'album' ? view.albumName : null}
      onSelect={selectAlbum}
    />
  );

  return (
    <div className="App">
      <header>
        <button
          className="sidebar-toggle"
          aria-label="Show albums"
          onClick={() => setSidebarOpen((open) => !open)}
        >
          ☰
        </button>
        <h1>Nadeem-Shravan</h1>
        <hr />
      </header>

      {offline && (
        <p className="offline-note">
          Playing from the bundled catalog — the original server is offline, so no backend is needed.
        </p>
      )}

      <div className="app-body">
        <div className={`sidebar${sidebarOpen ? ' open' : ''}`}>{albumList}</div>
        {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
        <AlbumDetails
          mode={view.mode}
          albumName={view.albumName}
          songs={view.mode === 'playlist' ? playlist : view.songs}
          loading={albumLoading}
          playingLink={isPlaying ? current.track?.link : null}
          onPlayTrack={playTrack}
          onPlayAll={playAll}
          onAddAll={addToPlaylist}
          onAdd={addToPlaylist}
          onRemove={removeFromPlaylist}
          onClearAll={clearPlaylist}
        />
      </div>

      <MusicPlayer
        slotRefs={slotRefs}
        activeSlotRef={activeSlotRef}
        track={current.track}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        muted={muted}
        keepScreenOn={keepScreenOn}
        onToggleKeepScreenOn={() => setKeepScreenOn((v) => !v)}
        onTogglePlay={togglePlay}
        onNext={playNext}
        onPrev={playPrev}
        onSeek={(t) => {
          const el = activeAudio();
          if (el) el.currentTime = t;
          setCurrentTime(t);
        }}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          mutedRef.current = next;
          slotRefs.current.forEach((el) => { if (el) el.muted = next; });
        }}
        onViewPlaylist={() => setView({ mode: 'playlist', albumName: null, songs: [] })}
        onTimeUpdate={(slot, e) => {
          if (slot !== activeSlotRef.current) return;
          const el = e.currentTarget;
          setCurrentTime(el.currentTime);
          if ('mediaSession' in navigator && Number.isFinite(el.duration) && el.duration > 0) {
            try {
              navigator.mediaSession.setPositionState({
                duration: el.duration,
                playbackRate: el.playbackRate,
                position: Math.min(el.currentTime, el.duration),
              });
            } catch { /* position state is best-effort */ }
          }
        }}
        onLoadedMetadata={(slot, e) => {
          if (slot === activeSlotRef.current) setDuration(e.currentTarget.duration || 0);
        }}
        onPlay={(slot) => { if (slot === activeSlotRef.current) setIsPlaying(true); }}
        onPause={(slot) => { if (slot === activeSlotRef.current) setIsPlaying(false); }}
        onEnded={handleEnded}
      />
    </div>
  );
}
