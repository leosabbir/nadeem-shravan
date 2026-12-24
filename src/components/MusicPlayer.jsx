import { formatTime } from '../lib/playlist.js';

// Modernized MusicPlayer: no class component, no setInterval polling,
// no direct DOM scrubber manipulation, no .ico icon files.
// Progress comes from the audio element's own timeupdate event and
// seeking uses a real <input type="range"> (keyboard accessible).
//
// Two <audio> elements swap roles (see App.jsx): the idle one preloads
// the next song so screen-off auto-advance never has to start a fresh
// source in the background. Their src is managed imperatively by App;
// React must not own/reset it here.
export default function MusicPlayer({
  slotRefs,
  track,
  isPlaying,
  currentTime,
  duration,
  muted,
  keepScreenOn,
  onToggleKeepScreenOn,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleMute,
  onViewPlaylist,
  onTimeUpdate,
  onLoadedMetadata,
  onPlay,
  onPause,
  onEnded,
}) {
  return (
    <div className="player-container">
      <div className="now-playing" title={track?.title ?? ''}>
        {track ? `♪ ${track.title}` : 'Pick a song to play'}
      </div>
      <div className="player-row">
        <div className="controls">
          <button className="media-button" aria-label="See current playlist" onClick={onViewPlaylist}>☰</button>
          <button className="media-button" aria-label="Play previous" onClick={onPrev}>⏮</button>
          <button
            className="media-button play-pause"
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={onTogglePlay}
            disabled={!track}
          >
            {isPlaying ? '⏸' : '▶'}
          </button>
          <button className="media-button" aria-label="Play next" onClick={onNext}>⏭</button>
          <button className="media-button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={onToggleMute}>
            {muted ? '🔇' : '🔊'}
          </button>
          <button
            className={`keep-screen-button${keepScreenOn ? ' on' : ''}`}
            aria-pressed={keepScreenOn}
            title="Keep the screen on while playing (uses more battery)"
            onClick={onToggleKeepScreenOn}
          >
            {keepScreenOn ? '☀ Screen on' : '☀ Keep screen on'}
          </button>
        </div>
        <span className="time">{formatTime(currentTime)}</span>
        <input
          className="scrubber"
          type="range"
          min="0"
          max={duration || 0}
          step="1"
          value={Math.min(currentTime, duration || 0)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Seek"
          disabled={!track || !duration}
        />
        <span className="time">{formatTime(duration)}</span>
      </div>
      {[0, 1].map((slot) => (
        <audio
          key={slot}
          ref={(el) => { slotRefs.current[slot] = el; }}
          preload="auto"
          onTimeUpdate={(e) => onTimeUpdate(slot, e)}
          onLoadedMetadata={(e) => onLoadedMetadata(slot, e)}
          onPlay={() => onPlay(slot)}
          onPause={() => onPause(slot)}
          onEnded={() => onEnded(slot)}
        />
      ))}
    </div>
  );
}
