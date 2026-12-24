import { formatTime } from '../lib/playlist.js';

// Modernized MusicPlayer: no class component, no setInterval polling,
// no direct DOM scrubber manipulation, no .ico icon files.
// Progress comes from the audio element's own timeupdate event and
// seeking uses a real <input type="range"> (keyboard accessible).
export default function MusicPlayer({
  audioRef,
  track,
  nextTrack,
  isPlaying,
  currentTime,
  duration,
  muted,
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
      {/* src is set imperatively by App.startTrack so play() can be
          called synchronously in the 'ended' handler (screen-off
          auto-advance); React must not own/reset it here. */}
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onPlay={onPlay}
        onPause={onPause}
        onEnded={onEnded}
      />
      {/* Buffer the next song while this one plays, so the screen-off
          transition starts instantly from cache. */}
      {nextTrack && nextTrack.link !== track?.link && (
        <audio preload="auto" src={nextTrack.link} aria-hidden="true" hidden />
      )}
    </div>
  );
}
