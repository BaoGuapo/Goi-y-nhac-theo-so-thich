from fastapi import APIRouter
from pydantic import BaseModel
from utils.db import get_db_connection, normalize_username

router = APIRouter(tags=["User"])

class PlaylistLikeAction(BaseModel):
    playlist_id: str
    playlist_name: str


def ensure_table(conn):
    conn.execute('''
        CREATE TABLE IF NOT EXISTS liked_playlists (
            username TEXT,
            playlist_id TEXT,
            playlist_name TEXT,
            liked_at TEXT DEFAULT (datetime('now')),
            UNIQUE(username, playlist_id)
        )
    ''')


@router.get("/api/liked-playlists/{username}")
def get_liked_playlists(username: str):
    username = normalize_username(username)
    conn = get_db_connection()
    ensure_table(conn)
    rows = conn.execute(
        "SELECT playlist_id, playlist_name FROM liked_playlists WHERE username = ? ORDER BY liked_at DESC",
        (username,)
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


@router.post("/api/liked-playlists/{username}")
def toggle_liked_playlist(username: str, req: PlaylistLikeAction):
    username = normalize_username(username)
    conn = get_db_connection()
    ensure_table(conn)
    existing = conn.execute(
        "SELECT * FROM liked_playlists WHERE username = ? AND playlist_id = ?",
        (username, req.playlist_id)
    ).fetchone()
    if existing:
        conn.execute(
            "DELETE FROM liked_playlists WHERE username = ? AND playlist_id = ?",
            (username, req.playlist_id)
        )
        status = "removed"
    else:
        conn.execute(
            "INSERT INTO liked_playlists (username, playlist_id, playlist_name) VALUES (?, ?, ?)",
            (username, req.playlist_id, req.playlist_name)
        )
        status = "added"
    conn.commit()
    conn.close()
    return {"status": status, "playlist_id": req.playlist_id}
