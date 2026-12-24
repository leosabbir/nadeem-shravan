import { useMemo, useState } from 'react';

// Modernized MovieList: function component, album search added,
// scroll-arrow DOM poking dropped in favour of a plain scrollable list.
export default function AlbumList({ albums, selectedAlbum, onSelect }) {
  const [query, setQuery] = useState('');
  const visible = useMemo(
    () => albums.filter((a) => a.toLowerCase().includes(query.trim().toLowerCase())),
    [albums, query],
  );

  return (
    <nav className="album-list" aria-label="Albums">
      <input
        className="album-search"
        type="search"
        placeholder="Search albums…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Search albums"
      />
      <div className="album-list-items">
        {visible.map((album) => (
          <button
            key={album}
            className={`album-list-item${album === selectedAlbum ? ' selected' : ''}`}
            onClick={() => onSelect(album)}
          >
            {album}
          </button>
        ))}
        {visible.length === 0 && <p className="empty-note">No albums match “{query}”.</p>}
      </div>
    </nav>
  );
}
