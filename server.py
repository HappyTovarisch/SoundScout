#!/usr/bin/env python3
"""Music discovery search engine - lightweight local server."""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
PORT = int(os.environ.get("PORT", "8765"))

# Small descriptor-to-search-hint mapping used to bias results.
DESCRIPTOR_HINTS = {
    "heavier": ["metal", "hard rock", "heavy"],
    "softer": ["acoustic", "indie", "mellow"],
    "mellow": ["chill", "ambient", "soft"],
    "chill": ["lofi", "downtempo", "chill"],
    "energetic": ["upbeat", "dance", "punk"],
    "dark": ["gothic", "darkwave", "doom"],
    "upbeat": ["pop", "dance", "happy"],
    "sad": ["emo", "melancholic", "indie"],
    "happy": ["pop", "feel-good", "indie pop"],
    "aggressive": ["metal", "hardcore", "punk"],
    "atmospheric": ["post-rock", "ambient", "shoegaze"],
    "dreamy": ["dream pop", "shoegaze", "indie"],
    "funky": ["funk", "disco", "soul"],
    "jazzy": ["jazz", "soul", "neo-soul"],
    "electronic": ["electronic", "synth", "edm"],
    "acoustic": ["acoustic", "folk", "singer-songwriter"],
    "female vocalist": ["female vocal", "female singer", "women"],
    "male vocalist": ["male vocal", "male singer"],
    "female singer": ["female vocal", "female singer", "women"],
    "hip-hop": ["hip hop", "rap"],
    "hip hop": ["hip hop", "rap"],
    "rap": ["rap", "hip hop"],
    "r&b": ["r&b", "soul"],
    "soulful": ["soul", "r&b", "neo-soul"],
    "punk": ["punk", "pop punk"],
    "metal": ["metal", "heavy metal"],
    "indie": ["indie", "alternative"],
    "pop": ["pop"],
    "experimental": ["experimental", "avant-garde"],
    "psychedelic": ["psychedelic", "psych rock"],
}

# Curated seeds for common/example-style queries so results feel relevant
# even when natural-language parsing is imperfect.
CURATED = {
    "linkin park": ["Bring Me The Horizon", "Breaking Benjamin", "Papa Roach", "Three Days Grace", "Starset", "Evans Blue", "From Ashes to New", "I Prevail"],
    "system of a down": ["Mudvayne", "Serj Tankian", "Korn", "Slipknot", "Gojira", "Jinjer", "Avatar", "Viza"],
    "deftones": ["Loathe", "Thornhill", "Hum", "Far", "Team Sleep", "Quicksand", "Narrow Head", "Deafheaven"],
    "the clash": ["Rancid", "The Jam", "Stiff Little Fingers", "Buzzcocks", "Sex Pistols", "The Damned", "Sham 69", "Billy Idol"],
    "taylor swift": ["Olivia Rodrigo", "Gracie Abrams", "Sabrina Carpenter", "Kacey Musgraves", "Lorde", "Maisie Peters", "Phoebe Bridgers", "Maggie Rogers"],
    "sleep token": ["Bad Omens", "Spiritbox", "Loathe", "Dayseeker", "ERRA", "Northlane", "Invent Animate", "Architects"],
}

# Extra curated combos for descriptor-sensitive queries.
CURATED_COMBOS = {
    ("sleep token", "female vocalist"): [
        "Spiritbox", "Jinjer", "Poppy", "Conquer Divide", "Future Palace", "Vexed",
        "Lake Malice", "Red Handed Denial", "As Everything Unfolds", "Amaranthe",
        "Halestorm", "Evanescence", "The Pretty Reckless", "New Years Day", "In This Moment",
    ],
    ("linkin park", "female vocalist"): [
        "Poppy", "Evanescence", "Spiritbox", "Flyleaf", "Halestorm", "Within Temptation",
        "The Pretty Reckless", "Paramore", "As Everything Unfolds", "Stand Atlantic",
    ],
    ("metal", "female vocalist"): [
        "Jinjer", "Spiritbox", "Arch Enemy", "Lacuna Coil", "Within Temptation", "Epica",
        "Nightwish", "Butcher Babies", "Conquer Divide", "Nervosa",
    ],
}

# Descriptor signal sets. These are used to boost/filter candidates when a
# descriptor is active. Kept intentionally small and genre-agnostic where possible.
FEMALE_VOCAL_ARTISTS = {
    # metal / hard rock / alt metal / metalcore / djent-adjacent
    "spiritbox", "jinjer", "evanescence", "within temptation", "halestorm", "the pretty reckless",
    "in this moment", "new years day", "flyleaf", "butcher babies", "arch enemy", "the agonist",
    "delain", "nightwish", "epica", "lacuna coil", "amaranthe", "conquer divide", "poppy",
    "future palace", "vexed", "lake malice", "wargasm", "scarlett",
    "red handed denial", "nemophila", "hanabie.", "lovebites", "band-maid", "babymetal",
    "sable hills", "venom prison", "crypta", "nervosa", "ad infimum",
    "as everything unfolds", "employed to serve", "dream state",
    "holding absence", "cassyette", "harper", "zand", "scene queen", "meet me @ the altar",
    "yours truly", "stand atlantic", "nova twins", "the warning", "violent vira",
    "ankor", "the nearly deads", "stitch up the sky", "elysion", "make them suffer",
    "issues", "svalbard", "nerve", "oceans of slumber", "iapetus",
    # rock / alt / indie
    "paramore", "pvris", "garbage", "no doubt", "the cranberries", "metric", "yeah yeah yeahs",
    "blondie", "fleetwood mac", "heart", "the runaways", "wolf alice", "the distillers",
    "chvrches", "st. vincent", "mitski", "phoebe bridgers", "julien baker", "lucy dacus",
    "boygenius", "florence + the machine", "florence and the machine", "london grammar",
    "maggie rogers", "haim", "wet leg", "beabadoobee", "clairo", "men i trust",
    "against the current",
    # pop / r&b
    "taylor swift", "olivia rodrigo", "dua lipa", "billie eilish", "ariana grande", "doja cat",
    "rihanna", "beyonce", "sza", "halsey", "lady gaga", "adele", "lana del rey",
}
# remove accidental male entry
FEMALE_VOCAL_ARTISTS.discard("hozier")

MALE_VOCAL_ARTISTS = {
    "sleep token", "bad omens", "linkin park", "breaking benjamin", "three days grace",
    "bring me the horizon", "architects", "loathe", "dayseeker", "northlane", "erra",
    "deftones", "slipknot", "korn", "system of a down", "radiohead", "tool", "rage against the machine",
}


def http_get_json(url: str, timeout: int = 8):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "MusicSearchEngine/1.0 (+local demo)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8", errors="replace"))


def http_get_bytes(url: str, timeout: int = 8):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "MusicSearchEngine/1.0 (+local demo)",
            "Accept": "image/*,*/*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
        content_type = resp.headers.get("Content-Type", "image/jpeg")
        return data, content_type


def deezer_search_artist(name: str, limit: int = 6):
    url = "https://api.deezer.com/search/artist?q=" + urllib.parse.quote(name) + "&limit=" + str(limit)
    try:
        data = http_get_json(url)
    except Exception:
        return []
    items = data.get("data") or []
    return items[:limit]


def deezer_artist(artist_id: int):
    try:
        return http_get_json(f"https://api.deezer.com/artist/{artist_id}")
    except Exception:
        return None


def deezer_related(artist_id: int, limit: int = 20):
    try:
        data = http_get_json(f"https://api.deezer.com/artist/{artist_id}/related?limit={limit}")
        return (data.get("data") or [])[:limit]
    except Exception:
        return []


def deezer_top_track(artist_id: int):
    try:
        data = http_get_json(f"https://api.deezer.com/artist/{artist_id}/top?limit=1")
        items = data.get("data") or []
        return items[0] if items else None
    except Exception:
        return None


def deezer_search_tracks(query: str, limit: int = 5):
    url = "https://api.deezer.com/search?q=" + urllib.parse.quote(query) + "&limit=" + str(limit)
    try:
        data = http_get_json(url)
        return (data.get("data") or [])[:limit]
    except Exception:
        return []


def deezer_chart_artists(limit: int = 20):
    try:
        data = http_get_json(f"https://api.deezer.com/chart/0/artists?limit={limit}")
        return (data.get("data") or [])[:limit]
    except Exception:
        return []


def itunes_artist_image(name: str):
    """Fetch a reliable 600x600 image from Apple Music/iTunes (album art for the artist)."""
    if not name:
        return None
    for entity in ("album", "musicVideo", "song"):
        url = (
            "https://itunes.apple.com/search?entity=" + entity +
            "&limit=5&term=" + urllib.parse.quote(name)
        )
        try:
            data = http_get_json(url)
        except Exception:
            continue
        results = data.get("results") or []
        # prefer an exact artist-name match when available
        target = normalize(name)
        selected = None
        for r in results:
            rn = normalize(r.get("artistName", ""))
            if rn == target or target in rn or rn in target:
                selected = r
                break
        if not selected and results:
            selected = results[0]
        if selected:
            art = selected.get("artworkUrl100")
            if art:
                return art.replace("100x100bb", "600x600bb")
    return None

def normalize(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower())


def unique(items):
    seen = set()
    out = []
    for x in items:
        k = normalize(x) if isinstance(x, str) else x
        if not k or k in seen:
            continue
        seen.add(k)
        out.append(x)
    return out


def extract_artists_and_genres(query: str):
    q = query.strip()
    # split on common separators
    parts = re.split(r"\s*(?:,|;|\band\b|\bplus\b|\+|/|\|)\s*", q, flags=re.I)
    parts = [p.strip(" .\"'") for p in parts if p.strip(" .\"'")]
    # If the query is a natural sentence, try to pull names after 'like/similar to'
    m = re.search(r"(?:simila?r?\s+to|similar to|like|sounds like|influenced by|based on)\s+(.+)", q, flags=re.I)
    if m:
        tail = m.group(1)
        tail = re.split(r"\bbut\b|\bwith\b|\bmixed with\b|\bmeets\b", tail, flags=re.I)[0]
        parts = re.split(r"\s*(?:,|;|\band\b|\bplus\b|\+|/|\|)\s*", tail, flags=re.I)
        parts = [p.strip(" .\"'") for p in parts if p.strip(" .\"'")]
    else:
        # Descriptions like "The Clash but heavier" / "Taylor Swift with hip-hop":
        # artist seeds live before the descriptor clause.
        before_descriptor = re.split(r"\bbut\b|\bwith\b|\bmixed with\b|\bmeets\b", q, flags=re.I)[0].strip()
        if before_descriptor:
            parts = re.split(r"\s*(?:,|;|\band\b|\bplus\b|\+|/|\|)\s*", before_descriptor, flags=re.I)
            parts = [p.strip(" .\"'") for p in parts if p.strip(" .\"'")]
    # Heuristic: keep short-ish tokens as artist/genre candidates
    candidates = []
    for p in parts:
        # remove leading phrases
        p = re.sub(r"^(?:bands?|artists?|music|songs?)\s+(?:similar to|like)\s+", "", p, flags=re.I).strip()
        if p:
            candidates.append(p)
    if not candidates and q:
        candidates = [q]
    # classify as genre vs artist by probing Deezer
    artists = []
    genres = []
    for c in candidates:
        # if it contains spaces and looks like a known genre phrase, treat as genre
        lc = normalize(c)
        if lc in DESCRIPTOR_HINTS or lc in {"rock", "metal", "pop", "hip hop", "hip-hop", "rap", "jazz", "edm", "electronic", "punk", "indie", "folk", "country", "r&b", "classical"}:
            genres.append(c)
            continue
        matches = deezer_search_artist(c, limit=1)
        if matches and normalize(matches[0].get("name", "")) == lc:
            artists.append(matches[0].get("name", c))
        elif matches:
            # if close enough, accept as artist
            name = matches[0].get("name", c)
            if lc in normalize(name) or normalize(name) in lc or len(c.split()) <= 4:
                artists.append(name)
            else:
                genres.append(c)
        else:
            # no artist match; treat as genre/style phrase
            genres.append(c)
    return unique(artists), unique(genres)


def extract_descriptors(query: str, manual_descriptors: list[str]):
    q = normalize(query)
    found = []
    # match descriptor keys using word boundaries to avoid substring false positives
    # (e.g. "male vocalist" inside "female vocalist")
    for key in DESCRIPTOR_HINTS:
        pattern = r'(?<![a-z])' + re.escape(key) + r'(?![a-z])'
        if re.search(pattern, q):
            found.append(key)
    # also parse "but heavier", "with hip-hop", "with a female vocalist"
    m = re.search(r"\bbut\s+([a-zA-Z\- ]{2,30})", query, flags=re.I)
    if m:
        found.append(normalize(m.group(1)))
    m2 = re.search(r"\bwith\s+(?:a\s+)?([a-zA-Z\- ]{2,40})", query, flags=re.I)
    if m2:
        # avoid swallowing artist lists by trimming common tails
        val = normalize(m2.group(1))
        val = re.split(r"\band\b|\bplus\b|,|/", val)[0].strip()
        if val:
            found.append(val)
    for d in manual_descriptors or []:
        d = normalize(str(d))
        if d:
            found.append(d)
    # normalize aliases
    aliases = {
        "female vocal": "female vocalist",
        "female vocals": "female vocalist",
        "woman singer": "female vocalist",
        "female singer": "female vocalist",
        "male vocals": "male vocalist",
        "hip hop": "hip-hop",
    }
    out = []
    for d in found:
        d = aliases.get(d, d)
        out.append(d)
    # remove redundant descriptors that are substrings of a more specific one already present
    final = []
    for d in out:
        if any(d != other and ((' ' + d + ' ') in (' ' + other + ' ')) and len(other) > len(d) for other in out):
            # keep 'male vocalist' only if 'female vocalist' not present etc.
            if d == 'male vocalist' and 'female vocalist' in out:
                continue
        final.append(d)
    return unique(final)


def score_candidate(name: str, source_count: int, descriptor_matches: int, base: float = 0.0):
    # simple transparent score
    return base + source_count * 2.0 + descriptor_matches * 1.5

def build_artist_payload(artist_obj: dict, reason: str, score: float):
    artist_id = artist_obj.get("id")
    artist_name = artist_obj.get("name", "Unknown Artist")
    # Deezer's CDN blocks hotlinking in many browsers; Apple Music artwork is reliable.
    itunes_image = itunes_artist_image(artist_name)
    top = deezer_top_track(artist_id) if artist_id else None
    track = None
    if top:
        track = {
            "title": top.get("title"),
            "preview": top.get("preview"),
            "link": top.get("link"),
            "album": ((top.get("album") or {}).get("title")),
            "cover": ((top.get("album") or {}).get("cover_medium")) or ((top.get("album") or {}).get("cover")),
        }
    # Fallback YouTube Music search link (no API key needed)
    yt_query = urllib.parse.quote(f"{artist_name} top songs")
    yt_link = f"https://music.youtube.com/search?q={yt_query}"
    image = (
        itunes_image
        or artist_obj.get("picture_xl")
        or artist_obj.get("picture_big")
        or artist_obj.get("picture_medium")
        or artist_obj.get("picture")
        or ""
    )
    return {
        "id": artist_id,
        "name": artist_name,
        "image": image,
        "nb_fan": artist_obj.get("nb_fan"),
        "link": artist_obj.get("link") or f"https://www.deezer.com/artist/{artist_id}" if artist_id else None,
        "topTrack": track,
        "youtubeMusicSearch": yt_link,
        "reason": reason,
        "score": round(score, 2),
    }


def descriptor_artist_score(name: str, descriptors: list[str]):
    """Return (bonus, matched_descriptors, hard_exclude) for descriptor-aware ranking."""
    n = normalize(name)
    bonus = 0.0
    matched = []
    hard_exclude = False

    for d in descriptors:
        dn = normalize(d)
        if dn == "female vocalist":
            if n in FEMALE_VOCAL_ARTISTS:
                bonus += 6.0
                matched.append("female vocalist")
            elif n in MALE_VOCAL_ARTISTS:
                bonus -= 4.0
            # no hard exclude; we may not know the artist, but we prefer known matches
        elif dn == "male vocalist":
            if n in MALE_VOCAL_ARTISTS:
                bonus += 4.0
                matched.append("male vocalist")
            elif n in FEMALE_VOCAL_ARTISTS:
                bonus -= 4.0
        elif dn == "heavier":
            # light heuristic boost for known heavy acts in common seeds
            heavy = {"slipknot","korn","mudvayne","gojira","jinjer","architects","spiritbox","knocked loose","loathe","meshuggah"}
            if n in heavy:
                bonus += 2.0
                matched.append("heavier")
        elif dn == "hip-hop":
            hiphop = {"kendrick lamar","drake","kanye west","travis scott","doja cat","nicki minaj","post malone","j. cole"}
            if n in hiphop:
                bonus += 3.0
                matched.append("hip-hop")
    return bonus, matched, hard_exclude


def search_music(query: str, manual_artists: list[str], manual_genres: list[str], descriptors: list[str], limit: int = 36):
    query = (query or "").strip()
    manual_artists = [a.strip() for a in (manual_artists or []) if str(a).strip()]
    manual_genres = [g.strip() for g in (manual_genres or []) if str(g).strip()]
    descriptors = [d.strip() for d in (descriptors or []) if str(d).strip()]

    parsed_artists, parsed_genres = ([], [])
    if query:
        parsed_artists, parsed_genres = extract_artists_and_genres(query)

    seed_artists = unique(manual_artists + parsed_artists)
    seed_genres = unique(manual_genres + parsed_genres)
    active_descriptors = extract_descriptors(query, descriptors)

    candidate_scores = {}  # name -> {score, reasons, source_count, descriptor_matches, artist_obj}
    seed_ids = set()

    def add_candidate(artist_obj, reason, score_delta, descriptor_matches=0):
        if not artist_obj:
            return
        name = artist_obj.get("name")
        if not name:
            return
        key = normalize(name)
        if key in seed_ids:
            return
        entry = candidate_scores.get(key)
        if not entry:
            candidate_scores[key] = {
                "artist": artist_obj,
                "score": score_delta,
                "reasons": [reason],
                "source_count": 1 if "Similar to" in reason else 0,
                "descriptor_matches": descriptor_matches,
            }
        else:
            entry["score"] += score_delta
            if reason not in entry["reasons"]:
                entry["reasons"].append(reason)
            if "Similar to" in reason:
                entry["source_count"] += 1
            entry["descriptor_matches"] = max(entry["descriptor_matches"], descriptor_matches)
            # prefer richer object (with picture/nb_fan)
            if (artist_obj.get("nb_fan") or 0) > (entry["artist"].get("nb_fan") or 0):
                entry["artist"] = artist_obj

    # 1) Artist-based related search
    resolved_seeds = []
    for name in seed_artists:
        matches = deezer_search_artist(name, limit=1)
        if not matches:
            continue
        seed = matches[0]
        resolved_seeds.append(seed.get("name", name))
        if seed.get("id"):
            seed_ids.add(normalize(seed.get("name", name)))
            for rel in deezer_related(seed["id"], limit=20):
                add_candidate(rel, f"Similar to {seed.get('name', name)}", 2.0)
        # also use curated fallbacks
        for k, vals in CURATED.items():
            if k in normalize(name) or normalize(name) in k:
                for v in vals:
                    m = deezer_search_artist(v, limit=1)
                    if m:
                        add_candidate(m[0], f"Similar to {seed.get('name', name)}", 1.8)

    # Descriptor-sensitive curated combos (applied before ranking)
    active_norm = [normalize(d) for d in active_descriptors]
    for (seed_key, desc_key), vals in CURATED_COMBOS.items():
        if desc_key in active_norm and any(seed_key in normalize(s) for s in (resolved_seeds or seed_artists)):
            for v in vals:
                m = deezer_search_artist(v, limit=1)
                if m:
                    add_candidate(m[0], f"Matches descriptor '{desc_key}'", 5.0, descriptor_matches=1)

    # 2) Genre/style-based search
    for genre in seed_genres:
        # use track search to discover artists active in that style
        tracks = deezer_search_tracks(genre, limit=18)
        for t in tracks:
            a = t.get("artist") or {}
            if a.get("id"):
                # fetch fuller artist object for image/fans
                full = deezer_artist(a["id"]) or a
                add_candidate(full, f"Matches genre/style '{genre}'", 1.6)
        # also try 'genre music' query
        tracks2 = deezer_search_tracks(f"{genre} music", limit=14)
        for t in tracks2:
            a = t.get("artist") or {}
            if a.get("id"):
                full = deezer_artist(a["id"]) or a
                add_candidate(full, f"Matches genre/style '{genre}'", 1.2)

    # 3) Descriptor refinement: bias by re-scoring and adding descriptor-driven searches
    descriptor_hints = []
    for d in active_descriptors:
        descriptor_hints.extend(DESCRIPTOR_HINTS.get(normalize(d), [d]))
    descriptor_hints = unique(descriptor_hints)

    if descriptor_hints:
        # add candidates based on descriptor + seed/genre context
        context_terms = seed_artists[:2] + seed_genres[:2]
        queries = []
        if context_terms:
            for term in context_terms[:2]:
                for hint in descriptor_hints[:3]:
                    queries.append(f"{hint} {term}")
                    queries.append(f"{term} {hint}")
        else:
            for hint in descriptor_hints[:4]:
                queries.append(hint)

        # Descriptor-specific targeted queries (important for cases like "female vocalist")
        active_norm = [normalize(d) for d in active_descriptors]
        if "female vocalist" in active_norm:
            # Use scene-aware queries to keep results relevant to the seed when possible
            seed_context = " ".join(seed_artists + seed_genres).lower()
            heavy_context = any(k in seed_context for k in ["sleep token", "bad omens", "metal", "rock", "djent", "metalcore", "punk"])
            if heavy_context:
                queries = [
                    "female fronted metalcore",
                    "female fronted alternative metal",
                    "female fronted progressive metal",
                    "female metal vocalist",
                    "spiritbox jinjer type female vocalist metal",
                    "female fronted djent",
                ] + queries
                # also seed known relevant artists so they can be ranked by similarity context
                for v in ["Spiritbox", "Jinjer", "Poppy", "Future Palace", "Conquer Divide", "Red Handed Denial", "As Everything Unfolds", "Vexed", "Lake Malice", "Amaranthe", "Halestorm", "The Pretty Reckless"]:
                    m = deezer_search_artist(v, limit=1)
                    if m:
                        add_candidate(m[0], "Matches descriptor 'female vocalist'", 3.0, descriptor_matches=1)
            else:
                queries = ["female vocalist rock", "female fronted indie band", "female pop vocalist"] + queries
        if "hip-hop" in active_norm:
            queries = ["hip hop pop", "rap pop collaboration"] + queries

        for q in queries[:12]:
            for t in deezer_search_tracks(q, limit=12):
                a = t.get("artist") or {}
                if not a.get("id"):
                    continue
                full = deezer_artist(a["id"]) or a
                dm = 1
                add_candidate(full, f"Matches descriptor '{', '.join(active_descriptors[:3])}'", 1.2 + 0.4 * dm, descriptor_matches=dm)

        # re-score existing candidates with descriptor-aware rules
        for key, entry in candidate_scores.items():
            name = entry["artist"].get("name", "")
            bonus, matched, _ = descriptor_artist_score(name, active_descriptors)
            entry["score"] += bonus
            if matched:
                entry["descriptor_matches"] = max(entry["descriptor_matches"], len(matched))
                for m in matched:
                    reason = f"Matches descriptor '{m}'"
                    if reason not in entry["reasons"]:
                        entry["reasons"].append(reason)

    # 4) If nothing found (e.g. offline), provide a graceful curated fallback
    if not candidate_scores:
        # try to use curated seeds from query text
        qn = normalize(query)
        for k, vals in CURATED.items():
            if k in qn or any(k in normalize(a) for a in seed_artists):
                for v in vals:
                    m = deezer_search_artist(v, limit=1)
                    if m:
                        add_candidate(m[0], "Curated recommendation", 1.0)
        # final fallback: chart artists
        if not candidate_scores:
            for a in deezer_chart_artists(limit=max(limit, 36)):
                add_candidate(a, "Popular artist (fallback)", 0.5)

    # Build ranked results
    ranked = sorted(candidate_scores.values(), key=lambda e: (e["score"], e["artist"].get("nb_fan") or 0), reverse=True)

    # Descriptor-aware filtering: if a strong descriptor is active, prefer candidates that actually match it.
    active_norm = [normalize(d) for d in active_descriptors]
    if "female vocalist" in active_norm:
        matched = [e for e in ranked if descriptor_artist_score(e["artist"].get("name",""), active_descriptors)[1]]
        # when the user explicitly asked for female vocalist, show confirmed matches first and
        # only fill remaining slots with unconfirmed similar-vibe artists.
        if matched:
            ranked = matched + [e for e in ranked if e not in matched]

    results = []
    for entry in ranked[:limit]:
        # annotate reason with descriptor note when relevant
        reason = entry["reasons"][0]
        if "female vocalist" in active_norm:
            bonus, matched_desc, _ = descriptor_artist_score(entry["artist"].get("name",""), active_descriptors)
            if "female vocalist" in matched_desc and "female vocalist" not in reason.lower():
                reason = "Matches descriptor 'female vocalist' · " + reason
            elif "female vocalist" not in matched_desc:
                # keep but mark as stylistically similar (lower-confidence for descriptor)
                if "similar to" in reason.lower():
                    reason = reason + " (similar vibe; vocal match not confirmed)"
        if len(entry["reasons"]) > 1 and "more signals" not in reason:
            reason += f" (+{len(entry['reasons'])-1} more signals)"
        results.append(build_artist_payload(entry["artist"], reason, entry["score"]))

    return {
        "query": query,
        "seedArtists": resolved_seeds or seed_artists,
        "seedGenres": seed_genres,
        "descriptors": active_descriptors,
        "results": results,
        "source": "Deezer public API (no key required) + local heuristics",
        "notes": [
            "Results are based on related-artist graph and style/descriptor search heuristics.",
            "For best results, include a few seed artists and add descriptors like 'heavier', 'dreamy', or 'female vocalist'.",
            "Some descriptors (like vocal gender) are inferred from a curated list and may not be perfect for every artist."
        ],
    }

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC), **kwargs)

    def log_message(self, fmt, *args):
        # quieter logs
        sys.stderr.write("[server] " + (fmt % args) + "\n")

    def _send_json(self, obj, status=200):
        data = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/search":
            params = urllib.parse.parse_qs(parsed.query)
            query = (params.get("q") or [""])[0]
            artists = (params.get("artists") or [""])[0]
            genres = (params.get("genres") or [""])[0]
            descriptors = (params.get("descriptors") or [""])[0]
            manual_artists = [s.strip() for s in artists.split(",") if s.strip()]
            manual_genres = [s.strip() for s in genres.split(",") if s.strip()]
            manual_descriptors = [s.strip() for s in descriptors.split(",") if s.strip()]
            try:
                result = search_music(query, manual_artists, manual_genres, manual_descriptors)
                self._send_json(result)
            except Exception as e:
                self._send_json({"error": str(e), "results": []}, status=500)
            return
        if parsed.path == "/api/health":
            self._send_json({"ok": True})
            return
        if parsed.path == "/api/image":
            params = urllib.parse.parse_qs(parsed.query)
            url = (params.get("url") or [""])[0]
            # allow only known image hosts (Apple Music/iTunes + Deezer)
            safe = False
            try:
                host = urllib.parse.urlparse(url).hostname or ""
                safe = (
                    host == "api.deezer.com"
                    or host.endswith("dzcdn.net")
                    or host.endswith("deezer.com")
                    or host.endswith("mzstatic.com")
                )
            except Exception:
                safe = False
            if not url or not safe:
                self.send_error(400, "Invalid image URL")
                return
            try:
                data, ctype = http_get_bytes(url)
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Cache-Control", "public, max-age=86400")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as e:
                self.send_error(502, "Could not fetch image")
            return
        # default static serving
        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()


def main():
    if not STATIC.exists():
        print(f"Static directory missing: {STATIC}", file=sys.stderr)
        sys.exit(1)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"Music search engine running at http://127.0.0.1:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
