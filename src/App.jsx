import { useCallback, useEffect, useRef, useState } from 'react';
import AlbumList from './components/AlbumList.jsx';
import AlbumDetails from './components/AlbumDetails.jsx';
import MusicPlayer from './components/MusicPlayer.jsx';
import { DEFAULT_PLAYLIST } from './data/fallback.js';
import { fetchAlbumDetails, fetchAlbums } from './lib/api.js';
import { loadPlaylist, removeTrack, savePlaylist, stepIndex } from './lib/playlist.js';

// Modernized App: class component -> hooks, axios -> fetch,
// react-device-detect -> CSS, react-sidebar -> a small built-in drawer.
// Behaviour preserved: album list, album view, Play All / Add All,
// localStorage playlist ("ns-songs"), next/prev with wraparound,
// auto-advance on track end, mute, seek.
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

  const audioRef = useRef(null);
  const mutedRef = useRef(false);
  // Latest values for callbacks that must not go stale (media-session
  // handlers, the audio 'ended' handler firing with the screen off).
  const stateRef = useRef({});
  stateRef.current = { playlist, current, isPlaying };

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

  // Start a track imperatively and synchronously: set src and call
  // play() in the same event handler. This matters when the screen is
  // off — routing track changes through React state + an effect delays
  // play() past a throttled re-render, and mobile browsers then block
  // it, leaving the next title loaded but silent. State is updated
  // alongside for the UI, never waited on.
  const startTrack = useCallback((track, playlistIdx, autoplay = true) => {
    const audio = audioRef.current;
    setCurrent({ track, playlistIdx: playlistIdx ?? -1 });
    setCurrentTime(0);
    setDuration(0);
    if (!audio || !track) return;
    audio.src = track.link;
    audio.muted = mutedRef.current;
    if (autoplay) {
      audio.play().catch(() => {
        // One retry once enough of the track has buffered.
        const retry = () => { audio.play().catch(() => {}); };
        audio.addEventListener('canplay', retry, { once: true });
      });
    }
  }, []);

  const stopPlayback = useCallback(() => {
    const audio = audioRef.current;
    setCurrent({ track: null, playlistIdx: -1 });
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  }, []);

  const playTrack = useCallback((track, playlistIdx) => {
    startTrack(track, playlistIdx, true);
  }, [startTrack]);

  const playFromPlaylist = useCallback((idx) => {
    if (playlist.length === 0) return;
    const wrapped = ((idx % playlist.length) + playlist.length) % playlist.length;
    playTrack(playlist[wrapped], wrapped);
  }, [playlist, playTrack]);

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

  // Media Session: tells Android/Chrome this is a media player, which
  // keeps background playback alive and gives lock-screen controls.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const audio = () => audioRef.current;
    const handlers = {
      play: () => { audio()?.play().catch(() => {}); },
      pause: () => { audio()?.pause(); },
      previoustrack: () => step(-1),
      nexttrack: () => step(1),
      seekto: (details) => {
        const el = audio();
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
  }, [step]);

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
    const audio = audioRef.current;
    if (!audio || !current.track) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }, [current.track]);

  const nextTrack = playlist.length > 0 && current.playlistIdx >= 0
    ? playlist[stepIndex(current.playlistIdx, playlist.length, 1)]
    : null;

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
        audioRef={audioRef}
        track={current.track}
        nextTrack={nextTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        muted={muted}
        onTogglePlay={togglePlay}
        onNext={playNext}
        onPrev={playPrev}
        onSeek={(t) => { if (audioRef.current) audioRef.current.currentTime = t; setCurrentTime(t); }}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          mutedRef.current = next;
          if (audioRef.current) audioRef.current.muted = next;
        }}
        onViewPlaylist={() => setView({ mode: 'playlist', albumName: null, songs: [] })}
        onTimeUpdate={(e) => {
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
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={playNext}
      />
    </div>
  );
}
