import json
import re
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from utils.db import get_db_connection

router = APIRouter(tags=["User"])

SORT_MAP = {
    "popularity": "popularity DESC",
    "energy": "energy DESC",
    "danceability": "danceability DESC",
    "acousticness": "acousticness DESC",
    "valence": "valence DESC",
    "valence_asc": "valence ASC",
    "instrumentalness": "instrumentalness DESC",
    "energy_asc": "energy ASC",
}

CURATED_PLAYLISTS = [
    {
        "id": "top-50-global",
        "name": "Top 50 Global",
        "description": "The most popular songs worldwide right now",
        "cluster_ids": None,
        "color": "#e13300",
        "sort": "popularity",
        "limit": 50,
    },
    {
        "id": "high-energy-workout",
        "name": "High Energy Workout",
        "description": "Explosive beats to fuel your workout",
        "cluster_ids": [1, 11],
        "color": "#e8115b",
        "sort": "energy",
        "limit": 50,
    },
    {
        "id": "chill-vibes",
        "name": "Chill Vibes",
        "description": "Laid-back tracks for relaxing moments",
        "cluster_ids": [2, 12],
        "color": "#8c67ab",
        "sort": "acousticness",
        "limit": 50,
    },
    {
        "id": "dance-party",
        "name": "Dance Party Mix",
        "description": "High danceability tracks to get you moving",
        "cluster_ids": [4, 8],
        "color": "#1e3264",
        "sort": "danceability",
        "limit": 50,
    },
    {
        "id": "morning-coffee",
        "name": "Morning Coffee",
        "description": "Easy-going tunes to start your day",
        "cluster_ids": [10, 6],
        "color": "#608108",
        "sort": "valence",
        "limit": 50,
    },
    {
        "id": "focus-flow",
        "name": "Deep Focus",
        "description": "Minimal distractions, maximum concentration",
        "cluster_ids": [3, 0],
        "color": "#503750",
        "sort": "instrumentalness",
        "limit": 50,
    },
    {
        "id": "happy-hits",
        "name": "Happy Hits!",
        "description": "Feel-good music to boost your mood",
        "cluster_ids": [7],
        "color": "#e61e32",
        "sort": "valence",
        "limit": 50,
    },
    {
        "id": "sad-songs",
        "name": "Melancholy Songs",
        "description": "Emotional and reflective tracks",
        "cluster_ids": [5, 9],
        "color": "#477d95",
        "sort": "valence_asc",
        "limit": 50,
    },
    {
        "id": "late-night",
        "name": "Late Night Feels",
        "description": "Atmospheric sounds for midnight sessions",
        "cluster_ids": [13],
        "color": "#1a1a2e",
        "sort": "energy_asc",
        "limit": 50,
    },
    {
        "id": "throwback-hits",
        "name": "Throwback Hits",
        "description": "Nostalgic classics that never get old",
        "cluster_ids": [14],
        "color": "#b49bc8",
        "sort": "popularity",
        "limit": 50,
    },
]


class AdminCuratedPlaylistRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    description: str = Field("", max_length=240)
    color: str = "#1ed760"
    cluster_ids: Optional[List[int]] = None
    sort: str = "popularity"
    limit: int = Field(50, ge=5, le=100)


def ensure_admin_playlist_tables(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS admin_curated_playlists (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            color TEXT NOT NULL DEFAULT '#1ed760',
            cluster_ids TEXT,
            sort TEXT NOT NULL DEFAULT 'popularity',
            limit_count INTEGER NOT NULL DEFAULT 50,
            created_at TEXT DEFAULT (datetime('now'))
        )
        """
    )
    conn.commit()


def slugify_playlist_name(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "admin-playlist"


def normalize_cluster_ids(cluster_ids):
    if not cluster_ids:
        return None
    cleaned = sorted({int(c) for c in cluster_ids if 0 <= int(c) <= 14})
    return cleaned or None


def load_admin_curated_playlists(conn):
    ensure_admin_playlist_tables(conn)
    rows = conn.execute(
        """
        SELECT id, name, description, color, cluster_ids, sort, limit_count
        FROM admin_curated_playlists
        ORDER BY datetime(created_at) DESC, name ASC
        """
    ).fetchall()

    playlists = []
    for row in rows:
        cluster_ids = json.loads(row["cluster_ids"]) if row["cluster_ids"] else None
        playlists.append({
            "id": row["id"],
            "name": row["name"],
            "description": row["description"],
            "cluster_ids": cluster_ids,
            "color": row["color"],
            "sort": row["sort"],
            "limit": int(row["limit_count"]),
            "source": "admin",
        })
    return playlists


def get_all_curated_playlist_defs(conn):
    return [{**pl, "source": "system"} for pl in CURATED_PLAYLISTS] + load_admin_curated_playlists(conn)


def get_curated_playlist_def(playlist_id: str, conn):
    return next((p for p in get_all_curated_playlist_defs(conn) if p["id"] == playlist_id), None)


def fetch_playlist_songs(conn, pl):
    limit = int(pl["limit"])
    order = SORT_MAP.get(pl["sort"], SORT_MAP["popularity"])

    if pl["cluster_ids"] is None:
        query = f"""
            SELECT *, MAX(popularity) as max_pop
            FROM songs
            GROUP BY track_name, artists
            ORDER BY {order}
            LIMIT ?
        """
        return conn.execute(query, (limit,)).fetchall()

    placeholders = ",".join("?" * len(pl["cluster_ids"]))
    query = f"""
        SELECT *, MAX(popularity) as max_pop
        FROM songs
        WHERE cluster_id IN ({placeholders})
        GROUP BY track_name, artists
        ORDER BY {order}
        LIMIT ?
    """
    return conn.execute(query, (*pl["cluster_ids"], limit)).fetchall()


def build_playlist_metadata(conn, pl):
    if pl["cluster_ids"] is None:
        row = conn.execute(
            "SELECT COUNT(DISTINCT track_name || '|||' || artists) as cnt FROM songs"
        ).fetchone()
        sample = conn.execute(
            """
            SELECT track_name, artists
            FROM songs
            GROUP BY track_name, artists
            ORDER BY popularity DESC
            LIMIT 1
            """
        ).fetchone()
    else:
        placeholders = ",".join("?" * len(pl["cluster_ids"]))
        row = conn.execute(
            f"""
            SELECT COUNT(DISTINCT track_name || '|||' || artists) as cnt
            FROM songs
            WHERE cluster_id IN ({placeholders})
            """,
            pl["cluster_ids"],
        ).fetchone()
        sample = conn.execute(
            f"""
            SELECT track_name, artists
            FROM songs
            WHERE cluster_id IN ({placeholders})
            GROUP BY track_name, artists
            ORDER BY popularity DESC
            LIMIT 1
            """,
            pl["cluster_ids"],
        ).fetchone()

    count = row["cnt"] if row else 0
    return {
        "id": pl["id"],
        "name": pl["name"],
        "description": pl["description"],
        "color": pl["color"],
        "total_songs": min(count, pl["limit"]),
        "cover_seed": sample["track_name"].replace(" ", "") if sample else pl["id"],
        "source": pl.get("source", "system"),
    }


@router.get("/api/playlists/curated")
def get_curated_playlists():
    conn = get_db_connection()
    try:
        return [build_playlist_metadata(conn, pl) for pl in get_all_curated_playlist_defs(conn)]
    finally:
        conn.close()


@router.get("/api/playlists/curated/{playlist_id}")
def get_curated_playlist_songs(playlist_id: str):
    conn = get_db_connection()
    try:
        pl = get_curated_playlist_def(playlist_id, conn)
        if not pl:
            return {"error": "Playlist not found", "songs": []}

        songs = fetch_playlist_songs(conn, pl)
        return {
            "id": pl["id"],
            "name": pl["name"],
            "description": pl["description"],
            "color": pl["color"],
            "songs": [dict(row) for row in songs],
        }
    finally:
        conn.close()


@router.post("/api/admin/playlists/curated")
def create_admin_curated_playlist(req: AdminCuratedPlaylistRequest):
    sort = req.sort if req.sort in SORT_MAP else "popularity"
    cluster_ids = normalize_cluster_ids(req.cluster_ids)
    name = req.name.strip()
    description = req.description.strip() or "Curated by GrindMusic Admin"
    color = req.color if re.match(r"^#[0-9A-Fa-f]{6}$", req.color or "") else "#1ed760"

    conn = get_db_connection()
    ensure_admin_playlist_tables(conn)

    base_id = f"admin-{slugify_playlist_name(name)}"
    playlist_id = base_id
    suffix = 2
    while conn.execute("SELECT 1 FROM admin_curated_playlists WHERE id = ?", (playlist_id,)).fetchone():
        playlist_id = f"{base_id}-{suffix}"
        suffix += 1

    conn.execute(
        """
        INSERT INTO admin_curated_playlists (id, name, description, color, cluster_ids, sort, limit_count)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            playlist_id,
            name,
            description,
            color,
            json.dumps(cluster_ids) if cluster_ids else None,
            sort,
            req.limit,
        ),
    )
    conn.commit()

    pl = get_curated_playlist_def(playlist_id, conn)
    if not pl:
        conn.close()
        raise HTTPException(status_code=500, detail="Playlist was created but could not be loaded.")

    metadata = build_playlist_metadata(conn, pl)
    conn.close()
    return metadata
