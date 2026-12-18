# SoundScout

SoundScout is a static music-discovery web app that helps you find artists based on the sound you're looking for. Describe a vibe, name a few artists, mix genres, or add a language/country hint, and SoundScout returns artist matches with artwork and a top-track preview/listen path.

Live site: https://happytovarisch.github.io/SoundScout/

## Features

- **Natural-language search** for prompts like `Bands similar to Linkin Park, System of a Down, and Deftones`
- **Artist / genre / vibe search** (e.g. `Atmospheric Pop`, `Rock, Rap`, `German folk`)
- **Refine controls** for artist influences, genres/styles, language/country, and mood descriptors
- **Crossover/multi-genre matching** (e.g. `Rock, Rap` favors blended results)
- **`Surprise me`** for a random genre + descriptor combo
- **`Clear`** to reset the search form and results
- **Artist cards** with:
  - artist image (Apple Music/iTunes artwork)
  - match reason
  - top track preview when available
  - links to Deezer and YouTube Music (artist-name search)
- **Dark neon UI** designed to work on desktop and mobile
- **Fully static hosting**: runs on GitHub Pages with no backend required

## How it works

The hosted app runs entirely in the browser:

- `static/search.js` handles query parsing and candidate discovery.
- Artist/track data is fetched from the **Deezer** public API via JSONP.
- Artwork is fetched from the **iTunes/Apple Music** search API.
- Results are ranked with local heuristics (related artists, genre/style matches, descriptor hints, and language/country hints).

> Note: Language/country filtering is heuristic (based on search hints/track discovery), not authoritative artist nationality metadata.

## Project structure

```text
.
├── static/                 # Deployable static site (GitHub Pages)
│   ├── index.html          # App UI
│   ├── styles.css          # Styling / responsive layout
│   ├── app.js              # Frontend behavior and rendering
│   ├── search.js           # Browser-side search/ranking logic
│   ├── favicon.svg
│   ├── favicon.png
│   └── favicon.ico
├── server.py               # Optional local dev server (Python stdlib only)
└── .github/workflows/
    └── deploy-pages.yml    # Deploys static/ to GitHub Pages
```

## Local development

No external Python or Node dependencies are required.

1. Start the local static server:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory static
```

2. Open:

```text
http://127.0.0.1:8765/index.html
```

### Optional: `server.py`

`server.py` is an optional local stdlib server used during development. The deployed GitHub Pages site does **not** use it; Pages serves the files in `static/` directly.

## Deployment

Deployment is handled by GitHub Actions (`.github/workflows/deploy-pages.yml`).

- Push to `main` (or run the workflow manually) to deploy the contents of `static/` to GitHub Pages.
- The live site is served from: https://happytovarisch.github.io/SoundScout/

## Example searches

- `Lady Gaga, Olivia Rodrigo, Sia`
- `Linkin Park, SOAD, Deftones`
- `Rock, Rap`
- `Atmospheric Pop`
- `German folk`
- `French pop`

## Limitations

- Results depend on third-party public APIs (Deezer/iTunes) and may vary over time.
- Some matches are heuristic/approximate, especially for mood descriptors and language/country filters.
- Preview audio is only available when Deezer provides a preview URL for a track.

## License

No license file is currently included in this repository.
