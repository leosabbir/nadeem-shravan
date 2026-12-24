# NS — Nadeem-Shravan (modernized)

Modernized version of the NS React app from
[`leosabbir/listenyoutube`](https://github.com/leosabbir/listenyoutube)
(`war/react-ns/ns`, last touched June 2020). This public repo holds the modernized app (also in `ns-app/` of the
original private repo) and supersedes that old CRA app. Only the NS app
was modernized — ListenUTube, Harry Potter and Maha were left behind.

## Why it didn't load anymore

The app fetched its catalog from the Java backend at
`listen-utube.appspot.com`, which now returns **500/503**, and the 2020
frontend had no error handling on that fetch — so it sat on a loading
spinner forever.

The catalog itself survived: the backend read it from a Dropbox data
file, which is still alive. That catalog (**51 albums, 369 songs**, MP3
links still working) was recovered on 2026-12-24 and is now bundled in
`src/data/catalog.js`, so the app loads instantly with **no server at
all**. If the Java API is ever revived, set `VITE_NS_API_BASE` (see
`.env.example`) and it will be tried first, with the bundled catalog as
fallback.

## Run it

```sh
npm install
npm run dev      # local development
npm test         # playlist logic tests
npm run build    # static build in dist/ (relative paths, host anywhere)
```

## What changed

| 2020 | Now |
| --- | --- |
| Create React App 3.4.1, React 16 | Vite 6, React 19 |
| Class components | Function components + hooks |
| axios | `fetch` with timeout + fallback |
| node-sass / App.scss | Plain CSS, responsive media queries |
| react-device-detect | CSS breakpoints |
| react-sidebar | Small built-in drawer |
| .ico icon files, background-image buttons | Text/SVG-style controls with aria-labels |
| setInterval player polling, DOM scrubber | Audio events + `<input type="range">` seek |
| CRA service worker | Removed |
| Catalog from dead App Engine backend | Bundled catalog, optional API override |

Behaviour preserved: album list, album view, Play All / Add All,
playlist in `localStorage` under the same key (`ns-songs`, so an old
saved playlist still loads), next/prev wraparound, auto-advance on
track end, mute and seek. Album search and singer/lyricist display
(data the catalog always had) were added.

Bugs fixed along the way: infinite spinner when the API is down, crash
on an empty album (`details[0]` unguarded), Clear All not being
persisted, and stale scrubber width after resize.

## Deployment

Live on GitHub Pages at https://leosabbir.github.io/nadeem-shravan/
served from the `docs/` folder on the default branch (the committed
production build). To update: `npm run build`, copy `dist/` into
`docs/`, commit and push.
