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
    'punk', 'indie', 'folk', 'country', 'r&b', 'classical',
  ]);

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
      const data = await deezer('/search/artist', { q: name });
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
      const data = await deezer('/search', { q: query });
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

  async function extractArtistsAndGenres(query) {
    const q = String(query || '').trim();
    const splitParts = text => text
      .split(/\s*(?:,|;|\band\b|\bplus\b|\+|[/|])\s*/i)
      .map(part => part.replace(/^[ ."']+|[ ."']+$/g, ''))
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
      if (DESCRIPTOR_HINTS[lc] || KNOWN_GENRES.has(lc)) {
        genres.push(candidate);
        continue;
      }
      const matches = await deezerSearchArtist(candidate, 1);
      if (matches.length && normalize(matches[0].name || '') === lc) {
        artists.push(matches[0].name || candidate);
      } else if (matches.length) {
        const name = matches[0].name || candidate;
        const n = normalize(name);
        if (lc.includes(n) || n.includes(lc) || candidate.split(/\s+/).length <= 4) {
          artists.push(name);
        } else {
          genres.push(candidate);
        }
      } else {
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
    };

    const mapped = found.map(d => aliases[d] || d);
    const final = mapped.filter(d => {
      const redundant = mapped.some(other =>
        d !== other && other.length > d.length && (' ' + other + ' ').includes(' ' + d + ' ')
      );
      return !(redundant && d === 'male vocalist' && mapped.includes('female vocalist'));
    });
    return unique(final);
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

  async function searchMusic(query, manualArtists, manualGenres, manualDescriptors, limit) {
    query = String(query || '').trim();
    manualArtists = (manualArtists || []).map(a => String(a).trim()).filter(Boolean);
    manualGenres = (manualGenres || []).map(g => String(g).trim()).filter(Boolean);
    manualDescriptors = (manualDescriptors || []).map(d => String(d).trim()).filter(Boolean);
    limit = limit || 18;

    let parsedArtists = [];
    let parsedGenres = [];
    if (query) {
      const parsed = await extractArtistsAndGenres(query);
      parsedArtists = parsed[0];
      parsedGenres = parsed[1];
    }

    const seedArtists = unique(manualArtists.concat(parsedArtists));
    const seedGenres = unique(manualGenres.concat(parsedGenres));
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

      const related = await deezerRelated(seed.id, 15);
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
      const tracks = await deezerSearchTracks(genre, 8);
      const tracks2 = await deezerSearchTracks(genre + ' music', 6);
      const artistIds = unique(tracks.concat(tracks2).map(t => t && t.artist && t.artist.id).filter(Boolean));
      await Promise.all(artistIds.map(async id => {
        const full = (await deezerArtist(id)) || { id: id };
        addCandidate(full, "Matches genre/style '" + genre + "'", 1.6);
      }));
    }));

    // 3) Descriptor refinement
    const descriptorHints = unique(activeDescriptors.reduce((acc, d) => {
      return acc.concat(DESCRIPTOR_HINTS[normalize(d)] || [d]);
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
        const chart = await deezerChartArtists(limit);
        chart.forEach(artist => addCandidate(artist, 'Popular artist (fallback)', 0.5));
      }
    }

    let ranked = Array.from(candidates.values()).sort((a, b) =>
      (b.score - a.score) || ((b.artist.nb_fan || 0) - (a.artist.nb_fan || 0))
    );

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
      results: results,
      source: 'Deezer JSONP API + iTunes artwork + local heuristics',
      notes: [
        'Results are based on related-artist graph and style/descriptor search heuristics.',
        "For best results, include a few seed artists and add descriptors like 'heavier', 'dreamy', or 'female vocalist'.",
        'Some descriptors (like vocal gender) are inferred from a curated list and may not be perfect for every artist.',
      ],
    };
  }

  global.SoundScoutSearch = { searchMusic: searchMusic };
})(window);
