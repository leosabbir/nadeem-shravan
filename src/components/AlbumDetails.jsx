// Modernized AlbumDetails. Fixes from the original:
//  - no crash when details is empty (it read details[0].album unguarded)
//  - singers/lyricist from the catalog are actually shown
//  - text/SVG controls with aria-labels instead of background-image buttons
export default function AlbumDetails({
  mode, // 'playlist' | 'album'
  albumName,
  songs,
  loading,
  playingLink,
  onPlayTrack,
  onPlayAll,
  onAddAll,
  onAdd,
  onRemove,
  onClearAll,
}) {
  const isAlbum = mode === 'album';
  const albumPic = isAlbum ? songs[0]?.albumPic : null;

  return (
    <section className="album-details">
      <div className="album-detail-header">
        {albumPic ? (
          <img className="album-pic" src={albumPic} alt={albumName ?? ''} />
        ) : (
          <div className="album-pic album-pic-fallback" aria-hidden="true">NS</div>
        )}
        <div className="details">
          <h2 className="album-name">{isAlbum ? albumName : 'Current Playlist'}</h2>
          <p className="album-meta">
            {songs.length} {songs.length === 1 ? 'song' : 'songs'}
          </p>
          <div className="album-actions">
            {isAlbum && songs.length > 0 && (
              <>
                <button className="album-btn" onClick={() => onPlayAll(songs)}>▶ Play All</button>
                <button className="album-btn" onClick={() => onAddAll(songs)}>＋ Add All</button>
              </>
            )}
            {!isAlbum && songs.length > 0 && (
              <button className="album-btn" onClick={onClearAll}>Clear All</button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <p className="empty-note">Loading album…</p>
      ) : songs.length === 0 ? (
        <p className="empty-note">
          {isAlbum
            ? 'No songs found for this album.'
            : 'Your playlist is empty — pick an album and add some songs.'}
        </p>
      ) : (
        <ol className="album-song-list">
          {songs.map((track, idx) => {
            const isPlaying = track.link === playingLink;
            return (
              <li key={`${track.link}-${idx}`} className={`song-container${isPlaying ? ' playing' : ''}`}>
                <div className="song-text">
                  <span className="title">
                    {idx + 1}. {track.title}
                  </span>
                  {(track.singers?.length > 0 || track.lyricist) && (
                    <span className="song-meta">
                      {track.singers?.join(', ')}
                      {track.lyricist ? ` · Lyrics: ${track.lyricist}` : ''}
                    </span>
                  )}
                </div>
                <div className="controls">
                  {isPlaying && <span className="playing-indicator" aria-label="Now playing">♪</span>}
                  <button
                    className="control"
                    aria-label={`Play ${track.title}`}
                    onClick={() => onPlayTrack(track, isAlbum ? null : idx)}
                  >
                    ▶
                  </button>
                  {isAlbum ? (
                    <button className="control" aria-label={`Add ${track.title} to playlist`} onClick={() => onAdd(track)}>
                      ＋
                    </button>
                  ) : (
                    <button className="control" aria-label={`Remove ${track.title} from playlist`} onClick={() => onRemove(idx)}>
                      ✕
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
