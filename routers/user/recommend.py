from fastapi import APIRouter, HTTPException, Query
from utils.db import get_db_connection, normalize_username
import difflib
import math

# Caching for fuzzy search
_search_cache = {"titles": [], "artists": [], "loaded": False, "titles_lower": {}, "artists_lower": {}}

def split_artist_credit(artists: str):
    if not artists:
        return []
    return [name.strip() for name in artists.split(';') if name.strip()]


def artist_credit_contains(artists: str, artist_name: str):
    artist_lower = artist_name.lower().strip()
    return any(name.lower() == artist_lower for name in split_artist_credit(artists))


def _artist_sort_key(item, q_lower: str):
    name_lower = item["artists"].lower()
    exact = name_lower == q_lower
    starts = name_lower.startswith(q_lower)
    contains = q_lower in name_lower
    return (exact, starts, contains, item["max_pop"])


def build_artist_results(rows, q: str = "", exclude: str = "", limit: int = 5):
    q_lower = q.lower().strip()
    excluded = {name.lower() for name in split_artist_credit(exclude)}
    artist_map = {}

    for row in rows:
        credit = row["artists"]
        max_pop = row["max_pop"] if "max_pop" in row.keys() else row["popularity"]
        for artist_name in split_artist_credit(credit):
            artist_lower = artist_name.lower()
            if artist_lower in excluded:
                continue
            if q_lower and q_lower not in artist_lower:
                continue
            current = artist_map.get(artist_lower)
            if not current or max_pop > current["max_pop"]:
                artist_map[artist_lower] = {
                    "artists": artist_name,
                    "max_pop": max_pop
                }

    artists = list(artist_map.values())
    artists.sort(key=lambda item: _artist_sort_key(item, q_lower), reverse=True)
    return artists[:limit]


def get_fuzzy_matches(q: str, conn, limit=10, cutoff=0.5):
    global _search_cache
    if not _search_cache["loaded"]:
        titles = [r[0] for r in conn.execute('SELECT DISTINCT track_name FROM songs').fetchall()]
        artist_credits = [r[0] for r in conn.execute('SELECT DISTINCT artists FROM songs').fetchall()]
        artists = sorted({name for credit in artist_credits for name in split_artist_credit(credit)})
        _search_cache["titles_lower"] = {t.lower(): t for t in titles if t}
        _search_cache["artists_lower"] = {a.lower(): a for a in artists if a}
        _search_cache["loaded"] = True

    q_lower = q.lower().strip()
    if not q_lower: return [], []
    
    m_titles_lower = difflib.get_close_matches(q_lower, _search_cache["titles_lower"].keys(), n=limit, cutoff=cutoff)
    m_artists_lower = difflib.get_close_matches(q_lower, _search_cache["artists_lower"].keys(), n=limit, cutoff=cutoff)
    
    m_titles = [_search_cache["titles_lower"][t] for t in m_titles_lower]
    m_artists = [_search_cache["artists_lower"][a] for a in m_artists_lower]
    return m_titles, m_artists

router = APIRouter(tags=["User"])

RECOMMENDATION_FEATURES = [
    "danceability",
    "energy",
    "speechiness",
    "acousticness",
    "instrumentalness",
    "liveness",
    "valence",
]

SONG_CATALOG_CTE = """
    WITH song_catalog AS (
        SELECT
            track_name,
            artists,
            danceability,
            energy,
            loudness,
            speechiness,
            acousticness,
            instrumentalness,
            liveness,
            valence,
            tempo,
            MAX(popularity) as popularity,
            cluster_id,
            pca_x,
            pca_y
        FROM songs
        GROUP BY track_name, artists
    )
"""


def _feature_similarity(song, profile):
    if not profile:
        return 0.0

    squared_distance = 0.0
    feature_count = 0
    for feature in RECOMMENDATION_FEATURES:
        song_value = song.get(feature)
        profile_value = profile.get(feature)
        if song_value is None or profile_value is None:
            continue
        squared_distance += (float(song_value) - float(profile_value)) ** 2
        feature_count += 1

    if feature_count == 0:
        return 0.0

    distance = math.sqrt(squared_distance / feature_count)
    return max(0.0, 1.0 - distance)


def _score_recommendation(song, profile, cluster_weights):
    cluster_affinity = cluster_weights.get(int(song["cluster_id"]), 0.0)
    audio_similarity = _feature_similarity(song, profile)
    popularity = max(0.0, min(float(song.get("popularity") or 0) / 100.0, 1.0))
    return (0.45 * cluster_affinity) + (0.35 * audio_similarity) + (0.20 * popularity)


def _dedupe_songs(rows, limit):
    seen = set()
    songs = []
    for row in rows:
        song = dict(row)
        key = (song["track_name"], song["artists"])
        if key in seen:
            continue
        seen.add(key)
        songs.append(song)
        if len(songs) >= limit:
            break
    return songs

@router.get("/top")
def get_top_songs(limit: int = 10):
    conn = get_db_connection()
    query = "SELECT *, MAX(popularity) as max_pop FROM songs GROUP BY track_name, artists ORDER BY max_pop DESC LIMIT ?"
    results = conn.execute(query, (limit,)).fetchall()
    conn.close()
    return [dict(row) for row in results]


@router.get("/trending")
def get_trending_songs(limit: int = Query(10, ge=1, le=50)):
    conn = get_db_connection()
    query = """
        WITH song_catalog AS (
            SELECT
                track_name,
                artists,
                danceability,
                energy,
                loudness,
                speechiness,
                acousticness,
                instrumentalness,
                liveness,
                valence,
                tempo,
                MAX(popularity) as popularity,
                cluster_id,
                pca_x,
                pca_y
            FROM songs
            GROUP BY track_name, artists
        ),
        history_counts AS (
            SELECT
                track_name,
                artists,
                COUNT(*) as play_count
            FROM history
            GROUP BY track_name, artists
        ),
        max_history AS (
            SELECT COALESCE(MAX(play_count), 0) as max_play_count
            FROM history_counts
        )
        SELECT
            sc.*,
            sc.popularity as max_pop,
            COALESCE(hc.play_count, 0) as play_count,
            ROUND(
                (0.65 * (COALESCE(sc.popularity, 0) / 100.0)) +
                (0.35 * CASE
                    WHEN mh.max_play_count > 0 THEN COALESCE(hc.play_count, 0) * 1.0 / mh.max_play_count
                    ELSE 0
                END),
                4
            ) as trending_score
        FROM song_catalog sc
        LEFT JOIN history_counts hc
            ON sc.track_name = hc.track_name
           AND sc.artists = hc.artists
        CROSS JOIN max_history mh
        ORDER BY trending_score DESC, play_count DESC, popularity DESC
        LIMIT ?
    """
    results = conn.execute(query, (limit,)).fetchall()
    conn.close()
    return [dict(row) for row in results]


@router.get("/genres")
def get_genres():
    conn = get_db_connection()
    query = """
        SELECT cluster_id, 
               AVG(energy) as e, 
               AVG(danceability) as d, 
               AVG(acousticness) as a
        FROM songs 
        GROUP BY cluster_id
    """
    clusters = conn.execute(query).fetchall()
    conn.close()
    
    unique_names = {
        0: "Reflective Mood",
        1: "Explosive Energy",
        2: "Late Night Chill",
        3: "Focus Zone",
        4: "Upbeat Rhythm",
        5: "Sad Corner",
        6: "Rustic & Peaceful",
        7: "Happy & Positive",
        8: "Global Trending",
        9: "Rainy Afternoon",
        10: "Morning Coffee",
        11: "Fiery Run",
        12: "Gentle Lofi",
        13: "Deep Night",
        14: "Nostalgic Melody"
    }
    
    genres = []
    for c in clusters:
        c_id = int(c['cluster_id'])
        vibe_name = unique_names.get(c_id, "Curated Melodies")
        genres.append({
            "id": c_id,
            "name": vibe_name,
            "stat": round(max(c['e'] or 0, c['d'] or 0, c['a'] or 0), 2)
        })
    return genres

@router.get("/cluster/{cluster_id}/songs")
def get_cluster_songs(cluster_id: int, limit: int = 20):
    conn = get_db_connection()
    query = "SELECT *, MAX(popularity) as max_pop FROM songs WHERE cluster_id = ? GROUP BY track_name, artists ORDER BY max_pop DESC LIMIT ?"
    results = conn.execute(query, (cluster_id, limit)).fetchall()
    conn.close()
    return [dict(row) for row in results]


@router.get("/made-for-you/{user_id}")
def get_made_for_you(user_id: str, limit: int = Query(6, ge=1, le=30)):
    user_id = normalize_username(user_id)
    conn = get_db_connection()
    query = SONG_CATALOG_CTE + """
        SELECT
            sc.*,
            COUNT(*) as play_count,
            MAX(h.played_at) as last_played
        FROM history h
        JOIN song_catalog sc ON h.track_name = sc.track_name AND h.artists = sc.artists
        WHERE h.user_id = ?
        GROUP BY sc.track_name, sc.artists
        ORDER BY play_count DESC, last_played DESC, sc.popularity DESC
        LIMIT ?
    """
    rows = conn.execute(query, (user_id, limit)).fetchall()

    if not rows:
        rows = conn.execute(
            SONG_CATALOG_CTE + """
                SELECT sc.*, 0 as play_count, NULL as last_played
                FROM song_catalog sc
                ORDER BY sc.popularity DESC
                LIMIT ?
            """,
            (limit,)
        ).fetchall()

    conn.close()
    return {
        "user_id": user_id,
        "method": "repeat_listening_history",
        "songs": [dict(row) for row in rows]
    }


@router.get("/search")
def search_songs(q: str = Query(..., description="Ten bai hat hoac nghe si", min_length=1)):
    conn = get_db_connection()
    query = "SELECT *, MAX(popularity) as max_pop FROM songs WHERE track_name LIKE ? OR artists LIKE ? GROUP BY track_name, artists ORDER BY max_pop DESC LIMIT 20"
    results = [dict(row) for row in conn.execute(query, (f'%{q}%', f'%{q}%')).fetchall()]
    
    if len(results) < 5:
        f_titles, f_artists = get_fuzzy_matches(q, conn, limit=10, cutoff=0.5)
        if f_titles or f_artists:
            conditions = []
            params = []
            if f_titles:
                conditions.append(f"track_name IN ({','.join('?'*len(f_titles))})")
                params.extend(f_titles)
            if f_artists:
                conditions.append("(" + " OR ".join(["artists LIKE ?"] * len(f_artists)) + ")")
                params.extend([f"%{artist}%" for artist in f_artists])
            
            query_fuzzy = f"SELECT *, MAX(popularity) as max_pop FROM songs WHERE {' OR '.join(conditions)} GROUP BY track_name, artists ORDER BY max_pop DESC LIMIT 20"
            fuzzy_results = [dict(row) for row in conn.execute(query_fuzzy, params).fetchall()]
            
            existing_tracks = {(r['track_name'], r['artists']) for r in results}
            for fr in fuzzy_results:
                track_key = (fr['track_name'], fr['artists'])
                if track_key not in existing_tracks:
                    results.append(fr)
                    existing_tracks.add(track_key)
                    
    conn.close()
    return results[:20]

@router.get("/recommend/{user_id}")
def recommend_songs(user_id: str):
    user_id = normalize_username(user_id)
    conn = get_db_connection()

    history_query = SONG_CATALOG_CTE + """
        SELECT
            sc.*,
            COUNT(*) as play_count,
            MAX(h.played_at) as last_played
        FROM history h
        JOIN song_catalog sc ON h.track_name = sc.track_name AND h.artists = sc.artists
        WHERE h.user_id = ?
        GROUP BY sc.track_name, sc.artists
        ORDER BY last_played DESC
        LIMIT 200
    """
    history_rows = [dict(row) for row in conn.execute(history_query, (user_id,)).fetchall()]

    if not history_rows:
        fallback_rows = conn.execute(
            SONG_CATALOG_CTE + """
                SELECT *
                FROM song_catalog
                ORDER BY popularity DESC
                LIMIT 10
            """
        ).fetchall()
        conn.close()
        return {
            "user_id": user_id,
            "method": "cold_start_top_popular",
            "favorite_cluster": None,
            "favorite_clusters": [],
            "recommendations": [dict(row) for row in fallback_rows]
        }

    total_weight = sum(row["play_count"] for row in history_rows) or 1
    profile = {}
    for feature in RECOMMENDATION_FEATURES:
        profile[feature] = sum((row[feature] or 0) * row["play_count"] for row in history_rows) / total_weight

    cluster_play_counts = {}
    for row in history_rows:
        cluster_id = int(row["cluster_id"])
        cluster_play_counts[cluster_id] = cluster_play_counts.get(cluster_id, 0) + row["play_count"]

    cluster_weights = {
        cluster_id: plays / total_weight
        for cluster_id, plays in cluster_play_counts.items()
    }
    favorite_clusters = [
        cluster_id
        for cluster_id, _ in sorted(cluster_play_counts.items(), key=lambda item: item[1], reverse=True)[:3]
    ]
    top_cluster_id = favorite_clusters[0]

    placeholders = ",".join("?" * len(favorite_clusters))
    candidate_query = SONG_CATALOG_CTE + f"""
        SELECT sc.*
        FROM song_catalog sc
        WHERE sc.cluster_id IN ({placeholders})
          AND NOT EXISTS (
              SELECT 1
              FROM history h
              WHERE h.user_id = ?
                AND h.track_name = sc.track_name
                AND h.artists = sc.artists
          )
        ORDER BY sc.popularity DESC
        LIMIT 500
    """
    candidate_rows = [dict(row) for row in conn.execute(candidate_query, (*favorite_clusters, user_id)).fetchall()]

    if len(candidate_rows) < 10:
        global_rows = conn.execute(
            SONG_CATALOG_CTE + """
                SELECT sc.*
                FROM song_catalog sc
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM history h
                    WHERE h.user_id = ?
                      AND h.track_name = sc.track_name
                      AND h.artists = sc.artists
                )
                ORDER BY sc.popularity DESC
                LIMIT 200
            """,
            (user_id,)
        ).fetchall()
        candidate_rows.extend(dict(row) for row in global_rows)

    conn.close()

    scored_recommendations = []
    for song in _dedupe_songs(candidate_rows, 700):
        song["recommendation_score"] = round(_score_recommendation(song, profile, cluster_weights), 4)
        scored_recommendations.append(song)

    scored_recommendations.sort(
        key=lambda song: (song["recommendation_score"], song.get("popularity") or 0),
        reverse=True
    )

    return {
        "user_id": user_id,
        "method": "history_cluster_audio_similarity",
        "favorite_cluster": int(top_cluster_id),
        "favorite_clusters": favorite_clusters,
        "profile": {key: round(value, 3) for key, value in profile.items()},
        "recommendations": scored_recommendations[:10]
    }

@router.get("/api/search/explore")
def explore_search(q: str = Query(..., min_length=1)):
    conn = get_db_connection()
    q_clean = q.strip()
    q_lower = q_clean.lower()
    query_tracks = """
        SELECT *, MAX(popularity) as max_pop 
        FROM songs 
        WHERE track_name LIKE ? OR artists LIKE ? 
        GROUP BY track_name, artists 
        ORDER BY max_pop DESC 
        LIMIT 15
    """
    tracks = [dict(row) for row in conn.execute(query_tracks, (f'%{q}%', f'%{q}%')).fetchall()]
    
    query_artist_credits = """
        SELECT artists, MAX(popularity) as max_pop
        FROM songs
        WHERE artists LIKE ?
        GROUP BY artists
        ORDER BY max_pop DESC
        LIMIT 100
    """
    artist_credit_rows = conn.execute(query_artist_credits, (f'%{q}%',)).fetchall()
    artists_matched = build_artist_results(artist_credit_rows, q, limit=5)
    exact_artist_found = any(artist["artists"].lower() == q.lower().strip() for artist in artists_matched)
    
    if len(tracks) < 5 or len(artists_matched) < 2:
        f_titles, f_artists = get_fuzzy_matches(q, conn, limit=10, cutoff=0.5)
        
        if f_titles or f_artists:
            conditions = []
            params = []
            if f_titles:
                conditions.append(f"track_name IN ({','.join('?'*len(f_titles))})")
                params.extend(f_titles)
            if f_artists:
                conditions.append("(" + " OR ".join(["artists LIKE ?"] * len(f_artists)) + ")")
                params.extend([f"%{artist}%" for artist in f_artists])
            query_fuzzy_tracks = f"SELECT *, MAX(popularity) as max_pop FROM songs WHERE {' OR '.join(conditions)} GROUP BY track_name, artists ORDER BY max_pop DESC LIMIT 15"
            fuzzy_tracks = [dict(row) for row in conn.execute(query_fuzzy_tracks, params).fetchall()]
            existing_tracks = {(r['track_name'], r['artists']) for r in tracks}
            for ft in fuzzy_tracks:
                track_key = (ft['track_name'], ft['artists'])
                if track_key not in existing_tracks:
                    tracks.append(ft)
                    existing_tracks.add(track_key)
                    
        if f_artists and not exact_artist_found:
            query_fuzzy_artists = (
                "SELECT artists, MAX(popularity) as max_pop FROM songs WHERE "
                + " OR ".join(["artists LIKE ?"] * len(f_artists))
                + " GROUP BY artists ORDER BY max_pop DESC LIMIT 100"
            )
            fuzzy_artist_rows = conn.execute(query_fuzzy_artists, [f"%{artist}%" for artist in f_artists]).fetchall()
            fuzzy_artist_names = {artist.lower() for artist in f_artists}
            fuzzy_arts = [
                artist
                for artist in build_artist_results(fuzzy_artist_rows, "", limit=50)
                if artist["artists"].lower() in fuzzy_artist_names
            ][:10]
            existing_a_names = {r['artists'].lower() for r in artists_matched}
            for fa in fuzzy_arts:
                if fa['artists'].lower() not in existing_a_names:
                    artists_matched.append(fa)
                    existing_a_names.add(fa['artists'].lower())
                    
    exact_artist_found = any(artist["artists"].lower() == q.lower().strip() for artist in artists_matched)
    if exact_artist_found:
        exact_artist_rows = conn.execute(
            f"""
            {SONG_CATALOG_CTE}
            SELECT *, popularity as max_pop
            FROM song_catalog
            WHERE artists LIKE ?
            ORDER BY popularity DESC
            LIMIT 300
            """,
            (f'%{q}%',)
        ).fetchall()
        exact_artist_tracks = [
            dict(row)
            for row in exact_artist_rows
            if artist_credit_contains(row["artists"], q)
        ]
        if exact_artist_tracks:
            tracks = exact_artist_tracks

    tracks = sorted(tracks, key=lambda x: x['max_pop'], reverse=True)[:15]
    artists_matched = sorted(artists_matched, key=lambda x: x['max_pop'], reverse=True)[:5]
    
    similar_artists = []
    vibe_playlists = []
    curated_playlists = []
    unique_names = {
        0: "Moody Reflections",
        1: "High Energy Boost",
        2: "Chill Corner",
        3: "Focus Zone",
        4: "Dance Rhythms",
        5: "Melancholy Hour",
        6: "Acoustic & Peaceful",
        7: "Happy & Positive",
        8: "Global Trending",
        9: "Rainy Day Feels",
        10: "Morning Coffee",
        11: "Blazing Run",
        12: "Soft Lofi",
        13: "Late Night Soul",
        14: "Nostalgic Melodies"
    }
    
    if tracks:
        top_track = tracks[0]
        dominant_cluster = top_track['cluster_id']
        query_sim_artists = """
            SELECT artists, MAX(popularity) as max_pop
            FROM songs
            WHERE cluster_id = ? AND artists NOT LIKE ?
            GROUP BY artists
            ORDER BY max_pop DESC
            LIMIT 100
        """
        similar_artist_rows = conn.execute(query_sim_artists, (dominant_cluster, f'%{q}%')).fetchall()
        similar_artists = build_artist_results(similar_artist_rows, exclude=q, limit=6)
        vibe_name = unique_names.get(dominant_cluster, "Curated Melodies")
        emoji = vibe_name.split(' ')[-1] if ' ' in vibe_name else "Music"
        vibe_playlists.append({
            "id": dominant_cluster,
            "name": vibe_name,
            "emoji": emoji
        })

    try:
        from routers.user.playlists import build_playlist_metadata, get_all_curated_playlist_defs

        matched_defs = [
            pl for pl in get_all_curated_playlist_defs(conn)
            if q_lower in pl["name"].lower() or q_lower in pl["description"].lower()
        ]
        curated_playlists = [build_playlist_metadata(conn, pl) for pl in matched_defs[:8]]
    except Exception:
        curated_playlists = []

    conn.close()
    return {
        "query": q,
        "tracks": tracks,
        "artists": artists_matched,
        "similar_artists": similar_artists,
        "playlists": curated_playlists,
        "vibe_playlists": vibe_playlists
    }


@router.get("/api/artist/{artist_name}/songs")
def get_artist_songs(artist_name: str, limit: int = Query(50, ge=1, le=100)):
    conn = get_db_connection()
    candidate_rows = conn.execute(
        f"""
        {SONG_CATALOG_CTE}
        SELECT *
        FROM song_catalog
        WHERE artists LIKE ?
        ORDER BY popularity DESC
        LIMIT 500
        """,
        (f"%{artist_name}%",)
    ).fetchall()
    conn.close()

    songs = [
        dict(row)
        for row in candidate_rows
        if artist_credit_contains(row["artists"], artist_name)
    ][:limit]

    return {
        "artist": artist_name,
        "songs": songs,
        "count": len(songs)
    }
