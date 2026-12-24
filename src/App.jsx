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
  const shouldPlayRef = useRef(false);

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

  // Load (and optionally play) whenever the current track changes.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current.track) return;
    audio.load();
    setCurrentTime(0);
    if (shouldPlayRef.current) {
      shouldPlayRef.current = false;
      audio.play().catch(() => { /* autoplay blocked; user can press play */ });
    }
  }, [current]);

  const playTrack = useCallback((track, playlistIdx) => {
    shouldPlayRef.current = true;
    setCurrent({ track, playlistIdx: playlistIdx ?? -1 });
  }, []);

  const playFromPlaylist = useCallback((idx) => {
    if (playlist.length === 0) return;
    const wrapped = ((idx % playlist.length) + playlist.length) % playlist.length;
    playTrack(playlist[wrapped], wrapped);
  }, [playlist, playTrack]);

  const playNext = useCallback(() => {
    playFromPlaylist(stepIndex(current.playlistIdx, playlist.length, 1));
  }, [current.playlistIdx, playlist.length, playFromPlaylist]);

  const playPrev = useCallback(() => {
    playFromPlaylist(stepIndex(current.playlistIdx, playlist.length, -1));
  }, [current.playlistIdx, playlist.length, playFromPlaylist]);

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
    shouldPlayRef.current = true;
    setCurrent({ track: songs[0], playlistIdx: 0 });
  }, []);

  const clearPlaylist = useCallback(() => {
    // The original forgot to persist this; the save effect above fixes that.
    setPlaylist([]);
    setCurrent({ track: null, playlistIdx: -1 });
  }, []);

  const removeFromPlaylist = useCallback((idx) => {
    const result = removeTrack(playlist, idx, current.playlistIdx);
    setPlaylist(result.playlist);
    if (result.playlist.length === 0) {
      setCurrent({ track: null, playlistIdx: -1 });
    } else if (result.removedCurrent) {
      // Keep playing (or stay paused) with the track that took its place.
      shouldPlayRef.current = isPlaying;
      setCurrent({ track: result.playlist[result.currentIdx], playlistIdx: result.currentIdx });
    } else {
      setCurrent((prev) => ({ ...prev, playlistIdx: result.currentIdx }));
    }
  }, [playlist, current.playlistIdx, isPlaying]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !current.track) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  }, [current.track]);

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
          if (audioRef.current) audioRef.current.muted = next;
        }}
        onViewPlaylist={() => setView({ mode: 'playlist', albumName: null, songs: [] })}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={playNext}
      />
    </div>
  );
}
