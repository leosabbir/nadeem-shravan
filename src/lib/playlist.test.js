import { describe, expect, it } from 'vitest';
import { formatTime, loadPlaylist, removeTrack, stepIndex } from './playlist.js';

const track = (title) => ({ title, link: `https://example.test/${title}.mp3` });
const fakeStorage = (value) => ({ getItem: () => value });

describe('loadPlaylist', () => {
  it('loads a playlist saved by the original app', () => {
    const saved = JSON.stringify([track('A'), track('B')]);
    expect(loadPlaylist(fakeStorage(saved), [track('Default')])).toHaveLength(2);
  });
  it('falls back on corrupted or missing storage', () => {
    expect(loadPlaylist(fakeStorage('{nope'), [track('Default')])[0].title).toBe('Default');
    expect(loadPlaylist(fakeStorage(null), [track('Default')])[0].title).toBe('Default');
  });
  it('keeps an intentionally emptied playlist empty', () => {
    expect(loadPlaylist(fakeStorage('[]'), [track('Default')])).toEqual([]);
  });
});

describe('stepIndex', () => {
  it('wraps around both ends', () => {
    expect(stepIndex(2, 3, 1)).toBe(0);
    expect(stepIndex(0, 3, -1)).toBe(2);
    expect(stepIndex(-1, 3, 1)).toBe(0);
    expect(stepIndex(0, 0, 1)).toBe(-1);
  });
});

describe('removeTrack', () => {
  const list = [track('A'), track('B'), track('C')];
  it('removing before current shifts the index', () => {
    expect(removeTrack(list, 0, 2)).toMatchObject({ currentIdx: 1, removedCurrent: false });
  });
  it('removing current plays the track that slides into its slot', () => {
    const r = removeTrack(list, 1, 1);
    expect(r.removedCurrent).toBe(true);
    expect(r.playlist[r.currentIdx].title).toBe('C');
  });
  it('removing the last track while it plays wraps to the top', () => {
    const r = removeTrack(list, 2, 2);
    expect(r.playlist[r.currentIdx].title).toBe('A');
  });
  it('removing the only track empties playback', () => {
    expect(removeTrack([track('A')], 0, 0)).toMatchObject({ playlist: [], currentIdx: -1 });
  });
});

describe('formatTime', () => {
  it('formats m:ss and guards bad input', () => {
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(NaN)).toBe('0:00');
  });
});
