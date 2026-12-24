import { CATALOG, CATALOG_ALBUMS } from '../data/catalog.js';

// The original app fetched everything from the Java backend:
//   POST https://listen-utube.appspot.com/api/ns/albums
//   POST https://listen-utube.appspot.com/api/ns/album_details/{albumName}
// That backend now returns 500/503, and the 2020 frontend had no error
// handling, so it sat on a loading spinner forever.
//
// The catalog is now bundled (src/data/catalog.js, recovered from the
// Dropbox data file the backend itself read), so the app loads instantly
// with no server. If you revive the API, set VITE_NS_API_BASE and it will
// be tried first, falling back to the bundled catalog on any failure.
const API_BASE = import.meta.env.VITE_NS_API_BASE?.replace(/\/$/, '');
const TIMEOUT_MS = 4000;

async function postJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      body: '',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`NS API ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** @returns {Promise<{albums: string[], offline: boolean}>} */
export async function fetchAlbums() {
  if (!API_BASE) return { albums: CATALOG_ALBUMS, offline: true };
  try {
    const albums = await postJson('/api/ns/albums');
    if (!Array.isArray(albums) || albums.length === 0) throw new Error('Empty album list');
    return { albums, offline: false };
  } catch {
    return { albums: CATALOG_ALBUMS, offline: true };
  }
}

/** @returns {Promise<{songs: object[], offline: boolean}>} */
export async function fetchAlbumDetails(albumName) {
  if (!API_BASE) return { songs: CATALOG[albumName] ?? [], offline: true };
  try {
    const songs = await postJson(`/api/ns/album_details/${encodeURIComponent(albumName)}`);
    if (!Array.isArray(songs)) throw new Error('Bad album details');
    return { songs, offline: false };
  } catch {
    return { songs: CATALOG[albumName] ?? [], offline: true };
  }
}
