/**
 * SoundScout - client-side app
 * Handles search, descriptor curation, and rendering of artist results.
 */
(() => {
  'use strict';

  // -------------------------
  // State
  // -------------------------
  const state = {
    descriptors: [],
    loading: false,
    lastResults: [],
    lastMeta: null,
    activePreview: null, // { audio, button, cardId }
  };

  // -------------------------
  // Elements
  // -------------------------
  const form = document.getElementById('search-form');
  const queryInput = document.getElementById('query');
  const artistsInput = document.getElementById('artists-input');
  const genresInput = document.getElementById('genres-input');
  const languageInput = document.getElementById('language-input');
  const descriptorInput = document.getElementById('descriptor-input');
  const descriptorPalette = document.getElementById('descriptor-palette');
  const selectedDescriptorsEl = document.getElementById('selected-descriptors');
  const resultsGrid = document.getElementById('results-grid');
  const resultsTitle = document.getElementById('results-title');
  const resultsSubtitle = document.getElementById('results-subtitle');
  const resultsMeta = document.getElementById('results-meta');
  const activeFiltersEl = document.getElementById('active-filters');
  const statusEl = document.getElementById('status');
  const searchBtn = document.getElementById('search-btn');
  const surpriseBtn = document.getElementById('surprise-btn');
  const clearBtn = document.getElementById('clear-btn');

  // -------------------------
  // Utilities
  // -------------------------
  function normalize(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function splitCommaList(value) {
    return String(value || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  function unique(list) {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const k = normalize(item);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return out;
  }

  function formatFans(n) {
    if (n == null || isNaN(n)) return null;
    const num = Number(n);
    if (num >= 1000000) return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(num);
  }

  function proxiedImage(url) {
    // Apple Music artwork is used for images, which loads directly in the browser.
    return url && /^https?:\/\//i.test(url) ? url : '';
  }

  function placeholderForName(name) {
    const initial = (name || '?').trim().charAt(0).toUpperCase() || '?';
    // Inline SVG placeholder as data URI (no external dependency)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#2A1142"/>
          <stop offset="100%" stop-color="#100819"/>
        </linearGradient>
      </defs>
      <rect width="600" height="600" fill="url(#g)"/>
      <circle cx="300" cy="255" r="92" fill="#C026FF" opacity="0.28"/>
      <circle cx="300" cy="560" r="220" fill="#C026FF" opacity="0.14"/>
      <text x="300" y="290" font-family="Georgia, 'Times New Roman', serif" font-size="160" fill="#FFFFFF" text-anchor="middle" dominant-baseline="middle">${initial}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  }

  function setStatus(message, type) {
    if (!message) {
      statusEl.innerHTML = '';
      return;
    }
    statusEl.innerHTML = `<div class="status-message status-message--${type || 'info'}">${escapeHtml(message)}</div>`;
  }

  function setLoading(isLoading) {
    state.loading = isLoading;
    searchBtn.disabled = isLoading;
    if (surpriseBtn) surpriseBtn.disabled = isLoading;
    if (clearBtn) clearBtn.disabled = isLoading;
    searchBtn.classList.toggle('is-loading', isLoading);
  }

  // -------------------------
  // Descriptors
  // -------------------------
  function renderDescriptors() {
    // Render selected tags
    selectedDescriptorsEl.innerHTML = state.descriptors.map(d => `
      <span class="descriptor-tag" data-descriptor="${escapeHtml(d)}">
        <span class="descriptor-tag-label">${escapeHtml(d)}</span>
        <button type="button" class="descriptor-tag-remove" data-remove-descriptor="${escapeHtml(d)}" aria-label="Remove ${escapeHtml(d)}">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18"/>
          </svg>
        </button>
      </span>
    `).join('');

    // Sync palette active states
    descriptorPalette.querySelectorAll('[data-descriptor]').forEach(btn => {
      const d = normalize(btn.getAttribute('data-descriptor'));
      btn.classList.toggle('is-active', state.descriptors.some(x => normalize(x) === d));
      btn.setAttribute('aria-pressed', state.descriptors.some(x => normalize(x) === d) ? 'true' : 'false');
    });
  }

  function addDescriptor(value) {
    const d = normalize(value);
    if (!d) return;
    // keep short reasonable descriptors
    const clean = d.slice(0, 40);
    if (state.descriptors.some(x => normalize(x) === clean)) return;
    state.descriptors.push(clean);
    renderDescriptors();
  }

  function removeDescriptor(value) {
    const d = normalize(value);
    state.descriptors = state.descriptors.filter(x => normalize(x) !== d);
    renderDescriptors();
  }

  function toggleDescriptor(value) {
    const d = normalize(value);
    if (state.descriptors.some(x => normalize(x) === d)) {
      removeDescriptor(d);
    } else {
      addDescriptor(d);
    }
  }

  // -------------------------
  // Audio preview (only one at a time)
  // -------------------------
  function stopActivePreview() {
    if (!state.activePreview) return;
    const { audio, button } = state.activePreview;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch (e) { /* ignore */ }
    if (button) {
      button.classList.remove('is-playing');
      button.setAttribute('aria-pressed', 'false');
      const label = button.querySelector('.track-play-label');
      if (label) label.textContent = 'Play preview';
    }
    state.activePreview = null;
  }

  function togglePreview(button, previewUrl, cardId) {
    if (!previewUrl) return;

    // If clicking the same button, stop
    if (state.activePreview && state.activePreview.button === button) {
      stopActivePreview();
      return;
    }

    // Stop any existing preview
    stopActivePreview();

    const audio = new Audio(previewUrl);
    audio.preload = 'none';
    state.activePreview = { audio, button, cardId };

    button.classList.add('is-playing');
    button.setAttribute('aria-pressed', 'true');
    const label = button.querySelector('.track-play-label');
    if (label) label.textContent = 'Pause';

    audio.addEventListener('ended', () => {
      if (state.activePreview && state.activePreview.audio === audio) {
        stopActivePreview();
      }
    });
    audio.addEventListener('error', () => {
      if (state.activePreview && state.activePreview.audio === audio) {
        stopActivePreview();
        setStatus('Preview could not be played for this track.', 'info');
      }
    });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (state.activePreview && state.activePreview.audio === audio) {
          stopActivePreview();
          setStatus('Preview playback was blocked by the browser. Try clicking play again.', 'info');
        }
      });
    }
  }

  // -------------------------
  // Rendering
  // -------------------------
  function renderActiveFilters(meta) {
    if (!meta) {
      activeFiltersEl.innerHTML = '';
      return;
    }
    const pills = [];
    (meta.seedArtists || []).forEach(a => {
      pills.push(`<span class="filter-pill"><span class="filter-pill-label">Artist</span> <strong>${escapeHtml(a)}</strong></span>`);
    });
    (meta.seedGenres || []).forEach(g => {
      pills.push(`<span class="filter-pill"><span class="filter-pill-label">Genre</span> <strong>${escapeHtml(g)}</strong></span>`);
    });
    (meta.languages || []).forEach(l => {
      pills.push(`<span class="filter-pill filter-pill--descriptor"><span class="filter-pill-label">Language</span> <strong>${escapeHtml(l)}</strong></span>`);
    });
    (meta.countries || []).forEach(c => {
      pills.push(`<span class="filter-pill filter-pill--descriptor"><span class="filter-pill-label">Country</span> <strong>${escapeHtml(c)}</strong></span>`);
    });
    (meta.descriptors || []).forEach(d => {
      pills.push(`<span class="filter-pill filter-pill--descriptor"><span class="filter-pill-label">Vibe</span> <strong>${escapeHtml(d)}</strong></span>`);
    });
    activeFiltersEl.innerHTML = pills.join('');
  }

  function renderSkeletons(count) {
    const n = count || 8;
    let html = '';
    for (let i = 0; i < n; i++) {
      html += `
        <article class="artist-card artist-card--skeleton" aria-hidden="true">
          <div class="artist-image-wrap skeleton-block"></div>
          <div class="artist-body">
            <div class="skeleton-line skeleton-line--title"></div>
            <div class="skeleton-line skeleton-line--meta"></div>
            <div class="skeleton-line skeleton-line--reason"></div>
            <div class="skeleton-track">
              <div class="skeleton-line skeleton-line--track"></div>
              <div class="skeleton-line skeleton-line--small"></div>
            </div>
          </div>
        </article>
      `;
    }
    resultsGrid.innerHTML = html;
  }

  function renderResults(data) {
    const results = (data && data.results) || [];
    state.lastResults = results;
    state.lastMeta = data;

    if (!results.length) {
      resultsGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="7"></circle>
              <path d="M20 20l-3.5-3.5"></path>
              <path d="M8 11h6"></path>
            </svg>
          </div>
          <h3>No matches found</h3>
          <p>Try a different combination of artists, genres, or descriptors. Adding a well-known artist as a seed usually gives the best results.</p>
        </div>
      `;
      resultsMeta.innerHTML = '';
      return;
    }

    resultsMeta.innerHTML = `<strong>${results.length}</strong> artist${results.length === 1 ? '' : 's'}`;

    resultsGrid.innerHTML = results.map((artist, index) => {
      const name = artist.name || 'Unknown artist';
      const image = artist.image ? proxiedImage(artist.image) : placeholderForName(name);
      const fallback = placeholderForName(name);
      const fans = formatFans(artist.nb_fan);
      const reason = artist.reason || 'Recommended based on your search';
      const track = artist.topTrack;
      const hasPreview = !!(track && track.preview);
      const trackTitle = track && track.title ? track.title : null;
      const trackAlbum = track && track.album ? track.album : null;
      const deezerLink = artist.link || '#';
      const ytLink = artist.youtubeMusicSearch || `https://music.youtube.com/search?q=${encodeURIComponent(name + ' top songs')}`;
      const cardId = 'card-' + index + '-' + (artist.id || normalize(name).replace(/[^a-z0-9]+/g, '-'));

      const trackBlock = trackTitle ? `
        <div class="track-block">
          <div class="track-top">
            <div class="track-label">
              <span class="track-label-dot" aria-hidden="true"></span>
              Top track
            </div>
          </div>
          <p class="track-title" title="${escapeHtml(trackTitle)}">${escapeHtml(trackTitle)}</p>
          ${trackAlbum ? `<p class="track-album" title="${escapeHtml(trackAlbum)}">${escapeHtml(trackAlbum)}</p>` : ''}
          <div class="track-actions">
            <button type="button"
              class="track-play-btn ${hasPreview ? '' : 'is-disabled'}"
              data-preview-url="${hasPreview ? escapeHtml(track.preview) : ''}"
              data-card-id="${escapeHtml(cardId)}"
              ${hasPreview ? '' : 'disabled'}
              aria-pressed="false"
              aria-label="${hasPreview ? `Play preview of ${escapeHtml(trackTitle)} by ${escapeHtml(name)}` : 'Preview not available'}">
              <span class="track-play-icon" aria-hidden="true">
                <svg class="icon-play" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg>
                <svg class="icon-pause" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7.5 5.5h3v13h-3v-13zm6 0h3v13h-3v-13z"/></svg>
              </span>
              <span class="track-play-label">${hasPreview ? 'Play preview' : 'No preview'}</span>
            </button>
            <a class="track-link" href="${escapeHtml(ytLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(name)} on YouTube Music">
              <span aria-hidden="true" class="track-link-icon">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
              </span>
              <span>YouTube Music</span>
            </a>
          </div>
          ${hasPreview ? '<p class="track-note">30s preview</p>' : '<p class="track-note track-note--muted">Preview unavailable · listen on YouTube Music</p>'}
        </div>
      ` : `
        <div class="track-block track-block--empty">
          <div class="track-label">
            <span class="track-label-dot" aria-hidden="true"></span>
            Top track
          </div>
          <p class="track-title track-title--muted">No track sample available</p>
          <div class="track-actions">
            <a class="track-link track-link--primary" href="${escapeHtml(ytLink)}" target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true" class="track-link-icon">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
              </span>
              <span>Find on YouTube Music</span>
            </a>
          </div>
        </div>
      `;

      return `
        <article class="artist-card" data-card-id="${escapeHtml(cardId)}">
          <a class="artist-image-wrap" href="${escapeHtml(deezerLink)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHtml(name)} on Deezer">
            <img class="artist-image" src="${escapeHtml(image)}" alt="Photo of ${escapeHtml(name)}" loading="lazy" onerror="this.onerror=null;this.src='${escapeHtml(fallback)}';" />
            <div class="artist-image-overlay" aria-hidden="true">
              <span class="artist-image-overlay-text">View on Deezer</span>
            </div>
          </a>
          <div class="artist-body">
            <div class="artist-top">
              <h3 class="artist-name">
                <a href="${escapeHtml(deezerLink)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)}</a>
              </h3>
              ${fans ? `<p class="artist-fans" title="${escapeHtml(String(artist.nb_fan))} fans on Deezer">${escapeHtml(fans)} fans</p>` : ''}
            </div>
            <p class="artist-reason">${escapeHtml(reason)}</p>
            ${trackBlock}
          </div>
        </article>
      `;
    }).join('');
  }

  // -------------------------
  // Search
  // -------------------------
  async function performSearch() {
    const query = queryInput.value.trim();
    const artists = splitCommaList(artistsInput.value);
    const genres = splitCommaList(genresInput.value);
    const languages = splitCommaList(languageInput ? languageInput.value : '');
    const descriptors = [...state.descriptors];

    if (!query && artists.length === 0 && genres.length === 0 && descriptors.length === 0 && languages.length === 0) {
      setStatus('Enter a query, an artist, a genre, or pick a descriptor to start discovering music.', 'info');
      queryInput.focus();
      return;
    }

    // Stop any playing preview when new results load
    stopActivePreview();
    setLoading(true);
    setStatus('Searching for artists that match your vibe...', 'loading');
    renderSkeletons(12);
    resultsTitle.textContent = 'Finding matches';
    resultsSubtitle.textContent = 'Looking through related artists, styles, and your descriptors...';
    resultsMeta.innerHTML = '';

    try {
      if (!window.SoundScoutSearch || typeof window.SoundScoutSearch.searchMusic !== 'function') {
        throw new Error('Search module failed to load. Make sure search.js is included.');
      }
      const data = await window.SoundScoutSearch.searchMusic(query, artists, genres, descriptors, 36, languages);

      renderActiveFilters(data);
      renderResults(data);

      const count = (data.results || []).length;
      if (count > 0) {
        resultsTitle.textContent = 'Artists you might like';
        const bits = [];
        if ((data.seedArtists || []).length) bits.push('influences: ' + data.seedArtists.join(', '));
        if ((data.languages || []).length) bits.push('language: ' + data.languages.join(', '));
        if ((data.countries || []).length) bits.push('country: ' + data.countries.join(', '));
        if ((data.seedGenres || []).length) bits.push('styles: ' + data.seedGenres.join(', '));
        if ((data.descriptors || []).length) bits.push('descriptors: ' + data.descriptors.join(', '));
        resultsSubtitle.textContent = bits.length
          ? 'Based on ' + bits.join(' · ')
          : 'Recommendations based on your search.';
        setStatus('', null);
      } else {
        resultsTitle.textContent = 'No close matches';
        resultsSubtitle.textContent = 'Try broadening your search or adding a more specific seed artist.';
        setStatus('No results came back for that combination. Try different seeds or fewer descriptors.', 'info');
      }
    } catch (err) {
      console.error('Search error:', err);
      resultsTitle.textContent = 'Something went wrong';
      resultsSubtitle.textContent = 'We could not complete the search.';
      resultsGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9"></circle>
              <path d="M9.5 9.5a2.8 2.8 0 0 1 5 1.8c0 1.8-2.5 2.2-2.5 4"></path>
              <circle cx="12" cy="17" r="0.7" fill="currentColor" stroke="none"></circle>
            </svg>
          </div>
          <h3>Could not fetch recommendations</h3>
          <p>${escapeHtml(err.message || 'An unexpected error occurred.')}<br><span style="color:#C6B8D8;">Check your internet connection — artist data is fetched from Deezer and Apple Music directly in the browser.</span></p>
        </div>
      `;
      resultsMeta.innerHTML = '';
      setStatus('Search failed. ' + (err.message || 'Please try again.'), 'error');
    } finally {
      setLoading(false);
    }
  }

  // -------------------------
  // Events
  // -------------------------
  function pickRandom(list, count) {
    const pool = list.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
  }

  function surpriseMe() {
    const genres = [
      'Pop', 'Rock', 'Indie', 'R&B', 'Hip-hop', 'Electronic', 'Jazz', 'Folk',
      'Metal', 'Punk', 'Soul', 'Disco', 'House', 'Ambient', 'Synthpop', 'Alt rock'
    ];
    const vibes = [
      'atmospheric', 'dreamy', 'energetic', 'dark', 'mellow', 'upbeat', 'moody',
      'cinematic', 'groovy', 'chill', 'heavy', 'ethereal', 'funky', 'psychedelic',
      'female vocalist', 'jazzy', 'acoustic'
    ];

    const pickedGenres = pickRandom(genres, 1 + Math.floor(Math.random() * 2)); // 1-2
    const pickedVibes = pickRandom(vibes, 2);   // 2 descriptors

    queryInput.value = pickedGenres.join(', ');
    if (artistsInput) artistsInput.value = '';
    if (genresInput) genresInput.value = '';
    if (languageInput) languageInput.value = '';
    state.descriptors = unique(pickedVibes);
    renderDescriptors();
    performSearch();
  }

  function clearSearch() {
    stopActivePreview();
    queryInput.value = '';
    if (artistsInput) artistsInput.value = '';
    if (genresInput) genresInput.value = '';
    if (languageInput) languageInput.value = '';
    if (descriptorInput) descriptorInput.value = '';
    state.descriptors = [];
    renderDescriptors();
    renderActiveFilters(null);
    setStatus('', null);
    resultsGrid.innerHTML = `
      <div class="empty-state" id="empty-state">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 18V5l12-2v13"></path>
            <circle cx="7" cy="18" r="2"></circle>
            <circle cx="19" cy="16" r="2"></circle>
          </svg>
        </div>
        <h3>Find your next favorite artist</h3>
        <p>Enter a few artists you love, a genre, or describe the sound you're looking for. You can also mix in descriptors like <em>"heavier"</em> or <em>"female vocalist"</em> to shape the results.</p>
      </div>
    `;
    resultsTitle.textContent = 'Find your next sound';
    resultsSubtitle.textContent = 'Enter an artist, genre, or vibe and hit Find artists.';
    resultsMeta.innerHTML = '';
    queryInput.focus();
  }

  function bindEvents() {
    // Form submit
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      performSearch();
    });

    if (surpriseBtn) {
      surpriseBtn.addEventListener('click', () => {
        if (state.loading) return;
        surpriseMe();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (state.loading) return;
        clearSearch();
      });
    }

    // Example chips
    document.querySelectorAll('.example-chip[data-query]').forEach(chip => {
      chip.addEventListener('click', () => {
        const q = chip.getAttribute('data-query') || '';
        queryInput.value = q;
        // For the "with ..." examples, also pre-populate descriptors to make the feature obvious
        if (normalize(q).includes('but heavier')) {
          addDescriptor('heavier');
        } else if (normalize(q).includes('with hip-hop')) {
          addDescriptor('hip-hop');
        } else if (normalize(q).includes('female vocalist')) {
          addDescriptor('female vocalist');
        }
        performSearch();
      });
    });

    // Descriptor palette toggles
    descriptorPalette.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-descriptor]');
      if (!btn) return;
      toggleDescriptor(btn.getAttribute('data-descriptor'));
    });

    // Remove descriptor tags (event delegation)
    selectedDescriptorsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-descriptor]');
      if (!btn) return;
      removeDescriptor(btn.getAttribute('data-remove-descriptor'));
    });

    // Add descriptor via text input (Enter or comma)
    descriptorInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ',') {
        e.preventDefault();
        const val = descriptorInput.value.replace(/,/g, '').trim();
        if (val) {
          addDescriptor(val);
          descriptorInput.value = '';
        }
      }
      // Backspace on empty input removes last descriptor
      if (e.key === 'Backspace' && !descriptorInput.value && state.descriptors.length > 0) {
        removeDescriptor(state.descriptors[state.descriptors.length - 1]);
      }
    });
    // Also handle blur/paste with commas
    descriptorInput.addEventListener('blur', () => {
      const val = descriptorInput.value.replace(/,/g, '').trim();
      if (val) {
        addDescriptor(val);
        descriptorInput.value = '';
      }
    });

    // Delegate play/pause on result cards
    resultsGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.track-play-btn');
      if (!btn || btn.disabled) return;
      const url = btn.getAttribute('data-preview-url');
      const cardId = btn.getAttribute('data-card-id');
      togglePreview(btn, url, cardId);
    });

    // Stop audio when navigating away
    window.addEventListener('beforeunload', stopActivePreview);
  }

  // -------------------------
  // Init
  // -------------------------
  function init() {
    bindEvents();
    renderDescriptors();

    // Keep the search box as a placeholder until the user types or picks an example.
    // No auto-search on first load.
    queryInput.value = '';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
