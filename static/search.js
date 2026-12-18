/**
 * SoundScout - browser-side search engine.
 *
 * Ported from server.py so the app can run as a pure static site on GitHub Pages.
 * - Deezer API is called via JSONP (Deezer does not send CORS headers).
 * - iTunes/Apple Music API is called via fetch (it allows CORS).
 * - Artist images come from Apple Music artwork, which works in browsers.
 */
(function (global) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Data tables (mirrored from server.py)
  // ---------------------------------------------------------------------------

  const DESCRIPTOR_HINTS = {
    'heavier': ['metal', 'hard rock', 'heavy'],
    'softer': ['acoustic', 'indie', 'mellow'],
    'mellow': ['chill', 'ambient', 'soft'],
    'chill': ['lofi', 'downtempo', 'chill'],
    'energetic': ['upbeat', 'dance', 'punk'],
    'dark': ['gothic', 'darkwave', 'doom'],
    'upbeat': ['pop', 'dance', 'happy'],
    'sad': ['emo', 'melancholic', 'indie'],
    'happy': ['pop', 'feel-good', 'indie pop'],
    'aggressive': ['metal', 'hardcore', 'punk'],
    'atmospheric': ['post-rock', 'ambient', 'shoegaze'],
    'dreamy': ['dream pop', 'shoegaze', 'indie'],
    'funky': ['funk', 'disco', 'soul'],
    'jazzy': ['jazz', 'soul', 'neo-soul'],
    'electronic': ['electronic', 'synth', 'edm'],
    'acoustic': ['acoustic', 'folk', 'singer-songwriter'],
    'female vocalist': ['female vocal', 'female singer', 'women'],
    'male vocalist': ['male vocal', 'male singer'],
    'female singer': ['female vocal', 'female singer', 'women'],
    'hip-hop': ['hip hop', 'rap'],
    'hip hop': ['hip hop', 'rap'],
    'rap': ['rap', 'hip hop'],
    'r&b': ['r&b', 'soul'],
    'soulful': ['soul', 'r&b', 'neo-soul'],
    'punk': ['punk', 'pop punk'],
    'metal': ['metal', 'heavy metal'],
    'indie': ['indie', 'alternative'],
    'pop': ['pop'],
    'experimental': ['experimental', 'avant-garde'],
    'psychedelic': ['psychedelic', 'psych rock'],
  };

  const CURATED = {
    'linkin park': ['Bring Me The Horizon', 'Breaking Benjamin', 'Papa Roach', 'Three Days Grace', 'Starset', 'Evans Blue', 'From Ashes to New', 'I Prevail'],
    'system of a down': ['Mudvayne', 'Serj Tankian', 'Korn', 'Slipknot', 'Gojira', 'Jinjer', 'Avatar', 'Viza'],
    'deftones': ['Loathe', 'Thornhill', 'Hum', 'Far', 'Team Sleep', 'Quicksand', 'Narrow Head', 'Deafheaven'],
    'the clash': ['Rancid', 'The Jam', 'Stiff Little Fingers', 'Buzzcocks', 'Sex Pistols', 'The Damned', 'Sham 69', 'Billy Idol'],
    'taylor swift': ['Olivia Rodrigo', 'Gracie Abrams', 'Sabrina Carpenter', 'Kacey Musgraves', 'Lorde', 'Maisie Peters', 'Phoebe Bridgers', 'Maggie Rogers'],
    'sleep token': ['Bad Omens', 'Spiritbox', 'Loathe', 'Dayseeker', 'ERRA', 'Northlane', 'Invent Animate', 'Architects'],
  };

  const CURATED_COMBOS = {
    'sleep token|female vocalist': [
      'Spiritbox', 'Jinjer', 'Poppy', 'Conquer Divide', 'Future Palace', 'Vexed',
      'Lake Malice', 'Red Handed Denial', 'As Everything Unfolds', 'Amaranthe',
      'Halestorm', 'Evanescence', 'The Pretty Reckless', 'New Years Day', 'In This Moment',
    ],
    'linkin park|female vocalist': [
      'Poppy', 'Evanescence', 'Spiritbox', 'Flyleaf', 'Halestorm', 'Within Temptation',
      'The Pretty Reckless', 'Paramore', 'As Everything Unfolds', 'Stand Atlantic',
    ],
    'metal|female vocalist': [
      'Jinjer', 'Spiritbox', 'Arch Enemy', 'Lacuna Coil', 'Within Temptation', 'Epica',
      'Nightwish', 'Butcher Babies', 'Conquer Divide', 'Nervosa',
    ],
  };

  const FEMALE_VOCAL_ARTISTS = new Set([
    'spiritbox', 'jinjer', 'evanescence', 'within temptation', 'halestorm', 'the pretty reckless',
    'in this moment', 'new years day', 'flyleaf', 'butcher babies', 'arch enemy', 'the agonist',
    'delain', 'nightwish', 'epica', 'lacuna coil', 'amaranthe', 'conquer divide', 'poppy',
    'future palace', 'vexed', 'lake malice', 'wargasm', 'scarlett',
    'red handed denial', 'nemophila', 'hanabie.', 'lovebites', 'band-maid', 'babymetal',
    'sable hills', 'venom prison', 'crypta', 'nervosa', 'ad infimum',
    'as everything unfolds', 'employed to serve', 'dream state',
    'holding absence', 'cassyette', 'harper', 'zand', 'scene queen', 'meet me @ the altar',
    'yours truly', 'stand atlantic', 'nova twins', 'the warning', 'violent vira',
    'ankor', 'the nearly deads', 'stitch up the sky', 'elysion', 'make them suffer',
    'issues', 'svalbard', 'nerve', 'oceans of slumber', 'iapetus',
    'paramore', 'pvris', 'garbage', 'no doubt', 'the cranberries', 'metric', 'yeah yeah yeahs',
    'blondie', 'fleetwood mac', 'heart', 'the runaways', 'wolf alice', 'the distillers',
    'chvrches', 'st. vincent', 'mitski', 'phoebe bridgers', 'julien baker', 'lucy dacus',
    'boygenius', 'florence + the machine', 'florence and the machine', 'london grammar',
    'maggie rogers', 'haim', 'wet leg', 'beabadoobee', 'clairo', 'men i trust',
    'against the current',
    'taylor swift', 'olivia rodrigo', 'dua lipa', 'billie eilish', 'ariana grande', 'doja cat',
    'rihanna', 'beyonce', 'sza', 'halsey', 'lady gaga', 'adele', 'lana del rey',
  ]);

  const MALE_VOCAL_ARTISTS = new Set([
    'sleep token', 'bad omens', 'linkin park', 'breaking benjamin', 'three days grace',
    'bring me the horizon', 'architects', 'loathe', 'dayseeker', 'northlane', 'erra',
    'deftones', 'slipknot', 'korn', 'system of a down', 'radiohead', 'tool', 'rage against the machine',
  ]);

  const HEAVY_ARTISTS = new Set([
    'slipknot', 'korn', 'mudvayne', 'gojira', 'jinjer', 'architects', 'spiritbox',
    'knocked loose', 'loathe', 'meshuggah',
  ]);

  const HIPHOP_ARTISTS = new Set([
    'kendrick lamar', 'drake', 'kanye west', 'travis scott', 'doja cat', 'nicki minaj',
    'post malone', 'j. cole',
  ]);

  const KNOWN_GENRES = new Set([
    'rock', 'metal', 'pop', 'hip hop', 'hip-hop', 'rap', 'jazz', 'edm', 'electronic',
    'punk', 'indie', 'folk', 'country', 'r&b', 'classical', 'soul', 'blues', 'reggae',
    'latin', 'k-pop', 'j-pop', 'afrobeats', 'house', 'techno', 'ambient', 'post-rock',
    'alternative', 'alternative rock', 'indie pop', 'synthpop', 'new wave',
  ]);

  // Terms that should be treated as vibe/descriptor filters, not as a specific artist name.
  const NON_ARTIST_TERMS = new Set([
    'atmospheric', 'atmospheric pop', 'dreamy', 'mellow', 'chill', 'energetic', 'dark',
    'upbeat', 'sad', 'happy', 'aggressive', 'funky', 'jazzy', 'soulful', 'heavy',
    'heavier', 'softer', 'ethereal', 'cinematic', 'moody', 'ambient', 'groovy',
    'lofi', 'lo-fi', 'shoegaze', 'synthwave', 'gritty', 'smooth',
  ]);

  // Language/country filters. Values provide search hints for discovery.
  const LANGUAGE_HINTS = {
    'french': ['french pop', 'chanson francaise', 'french indie', 'french rap', 'stromae'],
    'francais': ['french pop', 'chanson francaise', 'french indie'],
    'spanish': ['latin pop', 'spanish pop', 'reggaeton', 'rosalia'],
    'espanol': ['latin pop', 'spanish pop', 'reggaeton'],
    'german': ['german pop', 'german rap', 'ndw', 'deutsch pop'],
    'italian': ['italian pop', 'italian indie', 'maneskin'],
    'japanese': ['j-pop', 'japanese rock', 'city pop', 'japanese indie'],
    'korean': ['k-pop', 'korean r&b', 'korean indie'],
    'portuguese': ['brazilian pop', 'mpb', 'portuguese pop'],
    'brazilian': ['brazilian pop', 'mpb', 'bossa nova'],
    'english': ['english pop', 'uk pop', 'british indie'],
    'russian': ['russian pop', 'russian indie'],
    'arabic': ['arabic pop', 'arabic indie'],
    'hindi': ['indian pop', 'bollywood pop', 'hindi indie'],
  };

  const COUNTRY_HINTS = {
    'france': ['french pop', 'chanson francaise', 'french indie'],
    'uk': ['british rock', 'british pop', 'uk indie'],
    'united kingdom': ['british rock', 'british pop', 'uk indie'],
    'british': ['british rock', 'british pop', 'uk indie'],
    'usa': ['american rock', 'american pop', 'us indie'],
    'american': ['american rock', 'american pop', 'us indie'],
    'canada': ['canadian indie', 'canadian pop'],
    'canadian': ['canadian indie', 'canadian pop'],
    'australia': ['australian indie', 'australian pop'],
    'australian': ['australian indie', 'australian pop'],
    'sweden': ['swedish pop', 'swedish indie'],
    'swedish': ['swedish pop', 'swedish indie'],
    'japan': ['j-pop', 'japanese rock', 'city pop'],
    'korea': ['k-pop', 'korean r&b'],
    'south korea': ['k-pop', 'korean r&b'],
    'mexico': ['mexican pop', 'latin pop'],
    'mexican': ['mexican pop', 'latin pop'],
    'brazil': ['brazilian pop', 'mpb'],
    'spain': ['spanish pop', 'latin pop'],
    'germany': ['german pop', 'german indie'],
    'italy': ['italian pop', 'italian indie'],
    'ireland': ['irish rock', 'irish folk'],
    'irish': ['irish rock', 'irish folk'],
  };

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  function normalize(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function unique(list) {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const key = normalize(item);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  const cache = new Map();
  function cached(key, factory) {
    if (cache.has(key)) return cache.get(key);
    const promise = Promise.resolve().then(factory).catch(() => null);
    cache.set(key, promise);
    return promise;
  }

  let jsonpCounter = 0;
  /** Call Deezer via JSONP because api.deezer.com does not send Access-Control-Allow-Origin. */
  function deezer(path, params) {
    return new Promise((resolve, reject) => {
      const callbackName = '__soundscout_cb_' + (++jsonpCounter) + '_' + Date.now();
      const url = new URL('https://api.deezer.com' + path);
      Object.keys(params || {}).forEach(key => url.searchParams.set(key, params[key]));
      url.searchParams.set('output', 'jsonp');
      url.searchParams.set('callback', callbackName);

      const script = document.createElement('script');
      let finished = false;
      let timer;

      function cleanup() {
        try { delete global[callbackName]; } catch (e) { global[callbackName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        if (timer) clearTimeout(timer);
      }

      timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error('Deezer request timed out'));
      }, 12000);

      global[callbackName] = function (data) {
        if (finished) return;
        finished = true;
        cleanup();
        resolve(data || {});
      };

      script.onerror = function () {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error('Deezer request failed'));
      };

      script.src = url.toString();
      document.head.appendChild(script);
    });
  }

  function deezerSearchArtist(name, limit) {
    limit = limit || 6;
    return cached('artistSearch:' + normalize(name) + ':' + limit, async () => {
      const data = await deezer('/search/artist', { q: name, limit: limit });
      return ((data && data.data) || []).slice(0, limit);
    }).then(items => items || []);
  }

  function deezerArtist(id) {
    if (!id) return Promise.resolve(null);
    return cached('artist:' + id, () => deezer('/artist/' + encodeURIComponent(id), {}));
  }

  function deezerRelated(id, limit) {
    limit = limit || 12;
    if (!id) return Promise.resolve([]);
    return cached('related:' + id + ':' + limit, async () => {
      const data = await deezer('/artist/' + encodeURIComponent(id) + '/related', { limit: limit });
      return ((data && data.data) || []).slice(0, limit);
    }).then(items => items || []);
  }

  function deezerTopTrack(id) {
    if (!id) return Promise.resolve(null);
    return cached('top:' + id, async () => {
      const data = await deezer('/artist/' + encodeURIComponent(id) + '/top', { limit: 1 });
      const items = (data && data.data) || [];
      return items.length ? items[0] : null;
    });
  }

  function deezerSearchTracks(query, limit) {
    limit = limit || 5;
    return cached('trackSearch:' + normalize(query) + ':' + limit, async () => {
      const data = await deezer('/search', { q: query, limit: limit });
      return ((data && data.data) || []).slice(0, limit);
    }).then(items => items || []);
  }

  function deezerChartArtists(limit) {
    limit = limit || 20;
    return cached('chart:' + limit, async () => {
      const data = await deezer('/chart/0/artists', { limit: limit });
      return ((data && data.data) || []).slice(0, limit);
    }).then(items => items || []);
  }

  async function itunesFetch(url) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
    try {
      const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!response.ok) throw new Error('iTunes request failed: ' + response.status);
      return await response.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** Reliable 600x600 Apple Music artwork for an artist. */
  function itunesArtistImage(name) {
    if (!name) return Promise.resolve(null);
    return cached('itunesImage:' + normalize(name), async () => {
      for (const entity of ['album', 'musicVideo', 'song']) {
        const url = 'https://itunes.apple.com/search?entity=' + entity +
          '&limit=5&term=' + encodeURIComponent(name);
        let data;
        try {
          data = await itunesFetch(url);
        } catch (e) {
          continue;
        }
        const results = (data && data.results) || [];
        if (!results.length) continue;
        const target = normalize(name);
        let selected = results.find(r => {
          const rn = normalize(r.artistName || '');
          return rn === target || rn.includes(target) || target.includes(rn);
        }) || results[0];
        if (selected && selected.artworkUrl100) {
          return selected.artworkUrl100.replace('100x100bb', '600x600bb');
        }
      }
      return null;
    });
  }

  // ---------------------------------------------------------------------------
  // Query parsing
  // ---------------------------------------------------------------------------

  function classifyNonArtistTerm(value) {
    const lc = normalize(value);
    if (!lc) return null;
    if (KNOWN_GENRES.has(lc)) return { kind: 'genre', value: lc };
    if (LANGUAGE_HINTS[lc]) return { kind: 'language', value: lc };
    if (COUNTRY_HINTS[lc]) return { kind: 'country', value: lc };

    // Multi-word vibe phrase like "Atmospheric Pop" / "German folk" / "French pop".
    const words = lc.split(' ').filter(Boolean);
    if (words.length > 1) {
      const last = words[words.length - 1];
      const first = words.slice(0, -1).join(' ');
      if (KNOWN_GENRES.has(last) && (DESCRIPTOR_HINTS[first] || NON_ARTIST_TERMS.has(first) || LANGUAGE_HINTS[first] || COUNTRY_HINTS[first])) {
        return { kind: 'compound', genre: last, descriptor: first };
      }
      if (KNOWN_GENRES.has(first) && (DESCRIPTOR_HINTS[last] || NON_ARTIST_TERMS.has(last) || LANGUAGE_HINTS[last] || COUNTRY_HINTS[last])) {
        return { kind: 'compound', genre: first, descriptor: last };
      }
    }

    if (DESCRIPTOR_HINTS[lc] || NON_ARTIST_TERMS.has(lc)) return { kind: 'descriptor', value: lc };
    return null;
  }

  async function extractArtistsAndGenres(query) {
    const q = String(query || '').trim();
    const splitParts = text => text
      .split(/\s*(?:,|;|\band\b|\bplus\b|\+|[/|])\s*/i)
      .map(part => part.replace(/^[ .\"']+|[ .\"']+$/g, ''))
      .filter(Boolean);

    let parts = splitParts(q);

    // Pull artists after "similar to" / "like" / typo variants.
    const natural = q.match(/\b(?:simil[a-z]*\s+to|like|sounds\s+like|influenced\s+by|based\s+on)\s+(.+)/i);
    if (natural) {
      let tail = natural[1].split(/\b(?:but|with|mixed\s+with|meets)\b/i)[0];
      parts = splitParts(tail);
    } else {
      // Descriptions like "The Clash but heavier" / "Taylor Swift with hip-hop":
      // the artist seeds live before the descriptor clause.
      const beforeDescriptor = q.split(/\b(?:but|with|mixed\s+with|meets)\b/i)[0].trim();
      if (beforeDescriptor) parts = splitParts(beforeDescriptor);
    }

    const candidates = [];
    for (let part of parts) {
      part = part.replace(/^(?:bands?|artists?|music|songs?)\s+(?:similar\s+to|like)\s+/i, '').trim();
      if (part) candidates.push(part);
    }
    if (!candidates.length && q) candidates.push(q);

    const artists = [];
    const genres = [];
    for (const candidate of candidates) {
      const lc = normalize(candidate);
      const classified = classifyNonArtistTerm(lc);
      if (classified) {
        if (classified.kind === 'compound') {
          genres.push(classified.genre);
          // descriptor part is picked up by extractDescriptors.
        } else if (classified.kind === 'genre') {
          genres.push(candidate);
        } else if (classified.kind === 'descriptor') {
          // Vibe-only term: let descriptor extraction handle it; don't treat as an artist.
          genres.push(candidate); // also use as search context
        } else {
          // language/country: handled by extractFilters; don't treat as an artist.
        }
        continue;
      }

      const matches = await deezerSearchArtist(candidate, 1);
      if (matches.length && normalize(matches[0].name || '') === lc) {
        artists.push(matches[0].name || candidate);
      } else if (matches.length) {
        const name = matches[0].name || candidate;
        const n = normalize(name);
        // Only accept a fuzzy artist match when the query looks like a real name/seed,
        // not a vibe phrase. This prevents "Atmospheric Pop" -> "Atmospheric Sounds".
        const looksLikeVibe = NON_ARTIST_TERMS.has(lc) || DESCRIPTOR_HINTS[lc] || LANGUAGE_HINTS[lc] || COUNTRY_HINTS[lc];
        if (!looksLikeVibe && (lc.includes(n) || n.includes(lc) || candidate.split(/\s+/).length <= 3)) {
          artists.push(name);
        } else {
          genres.push(candidate);
        }
      } else {
        // no artist match; treat as genre/style phrase
        genres.push(candidate);
      }
    }
    return [unique(artists), unique(genres)];
  }

  function extractDescriptors(query, manualDescriptors) {
    const q = normalize(query);
    const found = [];

    for (const key of Object.keys(DESCRIPTOR_HINTS)) {
      const pattern = new RegExp('(?:^|[^a-z])' + escapeRegExp(key) + '(?:$|[^a-z])');
      if (pattern.test(q)) found.push(key);
    }

    // Also recognize standalone vibe terms that aren't in DESCRIPTOR_HINTS keys.
    for (const term of NON_ARTIST_TERMS) {
      if (KNOWN_GENRES.has(term)) continue;
      const pattern = new RegExp('(?:^|[^a-z])' + escapeRegExp(term) + '(?:$|[^a-z])');
      if (pattern.test(q)) found.push(term);
    }

    const butMatch = String(query || '').match(/\bbut\s+([a-zA-Z\- ]{2,30})/i);
    if (butMatch) found.push(normalize(butMatch[1]));

    const withMatch = String(query || '').match(/\bwith\s+(?:a\s+)?([a-zA-Z\- ]{2,40})/i);
    if (withMatch) {
      let value = normalize(withMatch[1]).split(/\band\b|\bplus\b|,|[/]/)[0].trim();
      if (value) found.push(value);
    }

    for (const descriptor of manualDescriptors || []) {
      const d = normalize(descriptor);
      if (d) found.push(d);
    }

    const aliases = {
      'female vocal': 'female vocalist',
      'female vocals': 'female vocalist',
      'woman singer': 'female vocalist',
      'female singer': 'female vocalist',
      'male vocals': 'male vocalist',
      'hip hop': 'hip-hop',
      'heavy': 'heavier',
    };

    const mapped = found.map(d => aliases[d] || d);
    // Drop language/country names from descriptors; they are handled as filters.
    const noFilters = mapped.filter(d => !LANGUAGE_HINTS[normalize(d)] && !COUNTRY_HINTS[normalize(d)]);
    const final = noFilters.filter(d => {
      const redundant = noFilters.some(other =>
        d !== other && other.length > d.length && (' ' + other + ' ').includes(' ' + d + ' ')
      );
      return !(redundant && d === 'male vocalist' && noFilters.includes('female vocalist'));
    });
    return unique(final);
  }

  function extractFilters(query, manualLanguages) {
    const q = normalize(query);
    const languages = [];
    const countries = [];

    const scan = (value) => {
      const lc = normalize(value);
      if (!lc) return;
      if (LANGUAGE_HINTS[lc]) languages.push(lc);
      if (COUNTRY_HINTS[lc]) countries.push(lc);
      // detect inside longer query text
      for (const key of Object.keys(LANGUAGE_HINTS)) {
        const pattern = new RegExp('(?:^|[^a-z])' + escapeRegExp(key) + '(?:$|[^a-z])');
        if (pattern.test(lc)) languages.push(key);
      }
      for (const key of Object.keys(COUNTRY_HINTS)) {
        const pattern = new RegExp('(?:^|[^a-z])' + escapeRegExp(key) + '(?:$|[^a-z])');
        if (pattern.test(lc)) countries.push(key);
      }
    };

    scan(q);
    for (const item of (manualLanguages || [])) scan(item);
    return { languages: unique(languages), countries: unique(countries) };
  }

  function descriptorArtistScore(name, descriptors) {
    const n = normalize(name);
    let bonus = 0;
    const matched = [];

    for (const raw of descriptors) {
      const d = normalize(raw);
      if (d === 'female vocalist') {
        if (FEMALE_VOCAL_ARTISTS.has(n)) { bonus += 6; matched.push('female vocalist'); }
        else if (MALE_VOCAL_ARTISTS.has(n)) bonus -= 4;
      } else if (d === 'male vocalist') {
        if (MALE_VOCAL_ARTISTS.has(n)) { bonus += 4; matched.push('male vocalist'); }
        else if (FEMALE_VOCAL_ARTISTS.has(n)) bonus -= 4;
      } else if (d === 'heavier') {
        if (HEAVY_ARTISTS.has(n)) { bonus += 2; matched.push('heavier'); }
      } else if (d === 'hip-hop') {
        if (HIPHOP_ARTISTS.has(n)) { bonus += 3; matched.push('hip-hop'); }
      }
    }
    return { bonus: bonus, matched: matched };
  }

  async function buildArtistPayload(artist, reason, score) {
    const id = artist.id;
    const name = artist.name || 'Unknown Artist';
    const [image, top] = await Promise.all([
      itunesArtistImage(name),
      deezerTopTrack(id),
    ]);

    let track = null;
    if (top) {
      track = {
        title: top.title,
        preview: top.preview,
        link: top.link,
        album: (top.album && (top.album.title || top.album.title_short)) || null,
        cover: (top.album && (top.album.cover_medium || top.album.cover)) || null,
      };
    }

    const ytLink = 'https://music.youtube.com/search?q=' + encodeURIComponent(name + ' top songs');
    return {
      id: id,
      name: name,
      image: image || artist.picture_xl || artist.picture_big || artist.picture_medium || artist.picture || '',
      nb_fan: artist.nb_fan,
      link: artist.link || (id ? 'https://www.deezer.com/artist/' + id : null),
      topTrack: track,
      youtubeMusicSearch: ytLink,
      reason: reason,
      score: Math.round(score * 100) / 100,
    };
  }

  // ---------------------------------------------------------------------------
  // Main search
  // ---------------------------------------------------------------------------

  async function searchMusic(query, manualArtists, manualGenres, manualDescriptors, limit, manualLanguages) {
    query = String(query || '').trim();
    manualArtists = (manualArtists || []).map(a => String(a).trim()).filter(Boolean);
    manualGenres = (manualGenres || []).map(g => String(g).trim()).filter(Boolean);
    manualDescriptors = (manualDescriptors || []).map(d => String(d).trim()).filter(Boolean);
    manualLanguages = (manualLanguages || []).map(l => String(l).trim()).filter(Boolean);
    // Backward compat: older callers passed (query, artists, genres, descriptors, limit)
    // so manualLanguages may actually be a number.
    if (typeof limit !== 'number') {
      if (typeof manualLanguages === 'number') { limit = manualLanguages; manualLanguages = []; }
      else limit = 36;
    }

    let parsedArtists = [];
    let parsedGenres = [];
    if (query) {
      const parsed = await extractArtistsAndGenres(query);
      parsedArtists = parsed[0];
      parsedGenres = parsed[1];
    }

    const filters = extractFilters(query + ' ' + manualGenres.join(' ') + ' ' + manualDescriptors.join(' '), manualLanguages);
    const activeLanguages = filters.languages;
    const activeCountries = filters.countries;

    const seedArtists = unique(manualArtists.concat(parsedArtists));
    // Remove pure language/country tokens from genres so they don't get treated as artist-name noise;
    // they are handled via language/country hints.
    const seedGenres = unique(manualGenres.concat(parsedGenres).filter(g => {
      const lc = normalize(g);
      return !LANGUAGE_HINTS[lc] && !COUNTRY_HINTS[lc];
    }));
    const activeDescriptors = extractDescriptors(query, manualDescriptors);
    const activeNorm = activeDescriptors.map(normalize);

    const candidates = new Map();
    const seedNames = new Set();
    const resolvedSeeds = [];

    function addCandidate(artist, reason, scoreDelta, descriptorMatches) {
      if (!artist || !artist.name) return;
      const key = normalize(artist.name);
      if (seedNames.has(key)) return;

      const entry = candidates.get(key);
      if (!entry) {
        candidates.set(key, {
          artist: artist,
          score: scoreDelta,
          reasons: [reason],
          sourceCount: /Similar to/i.test(reason) ? 1 : 0,
          descriptorMatches: descriptorMatches || 0,
        });
      } else {
        entry.score += scoreDelta;
        if (entry.reasons.indexOf(reason) === -1) entry.reasons.push(reason);
        if (/Similar to/i.test(reason)) entry.sourceCount += 1;
        entry.descriptorMatches = Math.max(entry.descriptorMatches, descriptorMatches || 0);
        if ((artist.nb_fan || 0) > (entry.artist.nb_fan || 0)) entry.artist = artist;
      }
    }

    // 1) Artist-based related search
    await Promise.all(seedArtists.map(async name => {
      const matches = await deezerSearchArtist(name, 1);
      if (!matches.length) return;
      const seed = matches[0];
      const seedName = seed.name || name;
      const resolvedIndex = resolvedSeeds.indexOf(seedName);
      if (resolvedIndex === -1) resolvedSeeds.push(seedName);
      seedNames.add(normalize(seedName));

      const related = await deezerRelated(seed.id, 20);
      related.forEach(rel => addCandidate(rel, 'Similar to ' + seedName, 2));

      for (const key of Object.keys(CURATED)) {
        if (key.includes(normalize(name)) || normalize(name).includes(key)) {
          await Promise.all(CURATED[key].map(async value => {
            const found = await deezerSearchArtist(value, 1);
            if (found.length) addCandidate(found[0], 'Similar to ' + seedName, 1.8);
          }));
        }
      }
    }));

    // Descriptor-sensitive curated combos
    await Promise.all(Object.keys(CURATED_COMBOS).map(async comboKey => {
      const parts = comboKey.split('|');
      const seedKey = parts[0];
      const descKey = parts[1];
      if (activeNorm.indexOf(descKey) === -1) return;
      const allSeeds = (resolvedSeeds.length ? resolvedSeeds : seedArtists).map(normalize);
      if (!allSeeds.some(s => s.includes(seedKey))) return;
      await Promise.all(CURATED_COMBOS[comboKey].map(async value => {
        const found = await deezerSearchArtist(value, 1);
        if (found.length) addCandidate(found[0], "Matches descriptor '" + descKey + "'", 5, 1);
      }));
    }));

    // 2) Genre/style-based search
    await Promise.all(seedGenres.map(async genre => {
      const tracks = await deezerSearchTracks(genre, 18);
      const tracks2 = await deezerSearchTracks(genre + ' music', 14);
      const tracks3 = await deezerSearchTracks(genre + ' songs', 12);
      const artistIds = unique(tracks.concat(tracks2, tracks3).map(t => t && t.artist && t.artist.id).filter(Boolean));
      await Promise.all(artistIds.map(async id => {
        const full = (await deezerArtist(id)) || { id: id };
        addCandidate(full, "Matches genre/style '" + genre + "'", 1.6);
      }));
    }));

    // When multiple genres are given, also search for blended/crossover matches.
    if (seedGenres.length > 1) {
      const joined = seedGenres.join(' ');
      const reversed = seedGenres.slice().reverse().join(' ');
      const blendQueries = unique([
        joined,
        reversed,
        joined + ' music',
        reversed + ' music',
        seedGenres.join(' fusion'),
      ]);
      await Promise.all(blendQueries.slice(0, 5).map(async q => {
        const tracks = await deezerSearchTracks(q, 12);
        const artistIds = unique(tracks.map(t => t && t.artist && t.artist.id).filter(Boolean));
        await Promise.all(artistIds.map(async id => {
          const full = (await deezerArtist(id)) || { id: id };
          addCandidate(full, "Blends genres '" + seedGenres.join(' + ') + "'", 2.8, seedGenres.length);
        }));
      }));
    }

    // 2b) Language/country-based search (e.g. "French", "Japanese", "Brazil")
    const locationTerms = unique(activeLanguages.concat(activeCountries));
    if (locationTerms.length) {
      await Promise.all(locationTerms.map(async term => {
        const hints = unique((LANGUAGE_HINTS[term] || []).concat(COUNTRY_HINTS[term] || []));
        const styleContext = unique(
          seedGenres.slice(0, 3).concat(activeNorm.filter(d => KNOWN_GENRES.has(normalize(d))).slice(0, 2))
        );

        let queries = [];
        if (styleContext.length) {
          // When the user specified genres/styles, combine location with them so
          // "German folk" means German + folk (not just German).
          styleContext.forEach(style => {
            queries.push(term + ' ' + style);
            queries.push(style + ' ' + term);
            queries.push(term + ' ' + style + ' music');
            queries.push(style + ' music ' + term);
          });
          // Only keep broad hints that also contain one of the requested styles.
          const styleMatchedHints = hints.filter(h => styleContext.some(style => normalize(h).includes(normalize(style))));
          queries = queries.concat(styleMatchedHints.slice(0, 2));
        } else {
          // No style constraints: use language/country hints directly.
          queries = hints.length ? hints.slice(0, 6) : [term + ' music', term + ' pop', term + ' rock'];
        }

        await Promise.all(unique(queries).slice(0, 8).map(async q => {
          const tracks = await deezerSearchTracks(q, 12);
          const artistIds = unique(tracks.map(t => t && t.artist && t.artist.id).filter(Boolean));
          const qNorm = normalize(q);
          await Promise.all(artistIds.map(async id => {
            const full = (await deezerArtist(id)) || { id: id };
            addCandidate(full, "Matches language/country '" + term + "'", styleContext.length ? 2.2 : 2.8, 1);
            // Credit style when this query was explicitly constrained by style.
            if (styleContext.length) {
              styleContext.forEach(style => {
                if (qNorm.includes(normalize(style))) {
                  addCandidate(full, "Matches genre/style '" + style + "'", 0.8);
                }
              });
            }
          }));
        }));
      }));
    }

    // 3) Descriptor refinement
    const descriptorHints = unique(activeDescriptors.reduce((acc, d) => {
      const n = normalize(d);
      const hints = DESCRIPTOR_HINTS[n];
      if (hints) return acc.concat(hints);
      // For plain vibe words like "atmospheric", use the word itself as a hint.
      if (NON_ARTIST_TERMS.has(n) || n) return acc.concat([n]);
      return acc;
    }, []));

    if (descriptorHints.length) {
      const contextTerms = seedArtists.slice(0, 2).concat(seedGenres.slice(0, 2));
      let queries = [];
      if (contextTerms.length) {
        contextTerms.slice(0, 2).forEach(term => {
          descriptorHints.slice(0, 3).forEach(hint => {
            queries.push(hint + ' ' + term);
            queries.push(term + ' ' + hint);
          });
        });
      } else {
        descriptorHints.slice(0, 4).forEach(hint => queries.push(hint));
      }

      if (activeNorm.indexOf('female vocalist') !== -1) {
        const seedContext = seedArtists.concat(seedGenres).join(' ').toLowerCase();
        const heavyContext = ['sleep token', 'bad omens', 'metal', 'rock', 'djent', 'metalcore', 'punk']
          .some(k => seedContext.includes(k));
        if (heavyContext) {
          queries = [
            'female fronted metalcore',
            'female fronted alternative metal',
            'female fronted progressive metal',
            'female metal vocalist',
            'spiritbox jinjer type female vocalist metal',
            'female fronted djent',
          ].concat(queries);
          await Promise.all([
            'Spiritbox', 'Jinjer', 'Poppy', 'Future Palace', 'Conquer Divide',
            'Red Handed Denial', 'As Everything Unfolds', 'Vexed', 'Lake Malice',
            'Amaranthe', 'Halestorm', 'The Pretty Reckless',
          ].map(async value => {
            const found = await deezerSearchArtist(value, 1);
            if (found.length) addCandidate(found[0], "Matches descriptor 'female vocalist'", 3, 1);
          }));
        } else {
          queries = ['female vocalist rock', 'female fronted indie band', 'female pop vocalist'].concat(queries);
        }
      }
      if (activeNorm.indexOf('hip-hop') !== -1) {
        queries = ['hip hop pop', 'rap pop collaboration'].concat(queries);
      }

      await Promise.all(queries.slice(0, 12).map(async q => {
        const tracks = await deezerSearchTracks(q, 6);
        const artistIds = unique(tracks.map(t => t && t.artist && t.artist.id).filter(Boolean));
        await Promise.all(artistIds.map(async id => {
          const full = (await deezerArtist(id)) || { id: id };
          addCandidate(full, "Matches descriptor '" + activeDescriptors.slice(0, 3).join(', ') + "'", 1.6, 1);
        }));
      }));

      candidates.forEach(entry => {
        const result = descriptorArtistScore(entry.artist.name || '', activeDescriptors);
        entry.score += result.bonus;
        if (result.matched.length) {
          entry.descriptorMatches = Math.max(entry.descriptorMatches, result.matched.length);
          result.matched.forEach(m => {
            const reason = "Matches descriptor '" + m + "'";
            if (entry.reasons.indexOf(reason) === -1) entry.reasons.push(reason);
          });
        }
      });
    }

    // Boost artists that match multiple requested genres (intersection over union).
    if (seedGenres.length > 1) {
      const wanted = seedGenres.map(normalize);
      candidates.forEach(entry => {
        const reasons = entry.reasons || [];
        const matched = wanted.filter(g => reasons.some(r => normalize(r).includes("matches genre/style '" + g + "'") || normalize(r).includes("blends genres")));
        if (matched.length > 1) {
          entry.score += matched.length * 2.5;
          const reason = "Matches genres '" + matched.join(', ') + "'";
          if (entry.reasons.indexOf(reason) === -1) entry.reasons.unshift(reason);
        } else if (matched.length === 1 && seedGenres.length > 1) {
          // slight penalty so single-genre-only results don't dominate multi-genre query
          entry.score -= 0.4;
        }
      });
    }

    // 4) Fallbacks
    if (!candidates.size) {
      const qn = normalize(query);
      const curatedKeys = Object.keys(CURATED).filter(key =>
        qn.includes(key) || seedArtists.some(seed => normalize(seed).includes(key))
      );
      await Promise.all(curatedKeys.flatMap(key => CURATED[key]).map(async value => {
        const found = await deezerSearchArtist(value, 1);
        if (found.length) addCandidate(found[0], 'Curated recommendation', 1);
      }));
      if (!candidates.size) {
        const chart = await deezerChartArtists(Math.max(limit, 36));
        chart.forEach(artist => addCandidate(artist, 'Popular artist (fallback)', 0.5));
      }
    }

    // If a language/country filter is active, prefer results that came from that filter.
    if (locationTerms.length) {
      const hasStyleContext = seedGenres.length > 0 || activeNorm.some(d => KNOWN_GENRES.has(normalize(d)));
      const hasLocReason = (entry) => (entry.reasons || []).some(r => /Matches language\/country/i.test(r));
      const hasStyleReason = (entry) => (entry.reasons || []).some(r => /Matches genre\/style|Blends genres|Matches genres '/i.test(r));
      const locMatched = Array.from(candidates.values()).filter(hasLocReason);
      const bothMatched = locMatched.filter(hasStyleReason);
      const styleMatched = Array.from(candidates.values()).filter(hasStyleReason);

      if (hasStyleContext) {
        // Location + style query (e.g. "German folk"): combine both constraints.
        // Important: do NOT let location override the requested style/genre.
        candidates.forEach(entry => {
          const hasLoc = hasLocReason(entry);
          const hasStyle = hasStyleReason(entry);
          if (hasLoc && hasStyle) entry.score += 4.0;
          else if (!hasLoc && hasStyle) entry.score += 0.6; // keep style matches
          else if (hasLoc && !hasStyle) entry.score -= 2.5;  // demote location-only
        });

        const pruneTo = (predicate) => {
          const kept = Array.from(candidates.entries()).filter(([, entry]) => predicate(entry));
          if (kept.length >= Math.min(4, limit)) {
            candidates.clear();
            kept.forEach(([k, v]) => candidates.set(k, v));
          }
        };

        if (bothMatched.length >= Math.min(4, limit)) {
          // Best: keep only matches satisfying both.
          pruneTo(entry => hasLocReason(entry) && hasStyleReason(entry));
        } else if (styleMatched.length >= Math.min(4, limit)) {
          // Preserve requested style; prefer location-matching ones via score.
          pruneTo(entry => hasStyleReason(entry));
        } else if (locMatched.length >= Math.min(4, limit)) {
          // Weak style signal: keep location/style candidates, drop unrelated noise.
          pruneTo(entry => hasLocReason(entry) || hasStyleReason(entry));
        }
      } else {
        // Location-only query: prefer location matches when available.
        if (locMatched.length >= Math.min(4, limit)) {
          candidates.forEach(entry => { if (!hasLocReason(entry)) entry.score -= 2.0; });
        }
      }
    }

    let ranked = Array.from(candidates.values()).sort((a, b) =>
      (b.score - a.score) || ((b.artist.nb_fan || 0) - (a.artist.nb_fan || 0))
    );

    // For multi-genre queries, prefer blended matches when we have enough.
    if (seedGenres.length > 1) {
      const blended = ranked.filter(entry => (entry.reasons || []).some(r => /Blends genres|Matches genres '/i.test(r)));
      if (blended.length >= 6) {
        ranked = blended.concat(ranked.filter(entry => blended.indexOf(entry) === -1));
      }
    }

    // For location+style queries, prefer results that satisfy both.
    if (locationTerms.length && (seedGenres.length > 0 || activeNorm.some(d => KNOWN_GENRES.has(d)))) {
      const both = ranked.filter(entry => {
        const reasons = entry.reasons || [];
        const hasLoc = reasons.some(r => /Matches language\/country/i.test(r));
        const hasStyle = reasons.some(r => /Matches genre\/style|Blends genres|Matches genres '/i.test(r));
        return hasLoc && hasStyle;
      });
      if (both.length >= 4) {
        ranked = both.concat(ranked.filter(entry => both.indexOf(entry) === -1));
      }
    }

    if (activeNorm.indexOf('female vocalist') !== -1) {
      const matched = ranked.filter(entry =>
        descriptorArtistScore(entry.artist.name || '', activeDescriptors).matched.length
      );
      if (matched.length) {
        ranked = matched.concat(ranked.filter(entry => matched.indexOf(entry) === -1));
      }
    }

    const results = await Promise.all(ranked.slice(0, limit).map(entry => {
      let reason = entry.reasons[0];
      if (activeNorm.indexOf('female vocalist') !== -1) {
        const scored = descriptorArtistScore(entry.artist.name || '', activeDescriptors);
        if (scored.matched.indexOf('female vocalist') !== -1 && !/female vocalist/i.test(reason)) {
          reason = "Matches descriptor 'female vocalist' · " + reason;
        } else if (scored.matched.indexOf('female vocalist') === -1 && /similar to/i.test(reason)) {
          reason += ' (similar vibe; vocal match not confirmed)';
        }
      }
      if (entry.reasons.length > 1 && !/more signals/.test(reason)) {
        reason += ' (+' + (entry.reasons.length - 1) + ' more signals)';
      }
      return buildArtistPayload(entry.artist, reason, entry.score);
    }));

    return {
      query: query,
      seedArtists: resolvedSeeds.length ? resolvedSeeds : seedArtists,
      seedGenres: seedGenres,
      descriptors: activeDescriptors,
      languages: activeLanguages,
      countries: activeCountries,
      results: results,
      source: 'Deezer JSONP API + iTunes artwork + local heuristics',
      notes: [
        'Results are based on related-artist graph and style/descriptor search heuristics.',
        "For best results, include a few seed artists and add descriptors like 'heavier', 'dreamy', or 'female vocalist'.",
        'Language/country filters use search hints and may not be perfect for every artist.',
        'Some descriptors (like vocal gender) are inferred from a curated list and may not be perfect for every artist.',
      ],
    };
  }

  global.SoundScoutSearch = { searchMusic: searchMusic };
})(window);
