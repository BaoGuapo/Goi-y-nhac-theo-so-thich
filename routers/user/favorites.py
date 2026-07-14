from fastapi import APIRouter
from pydantic import BaseModel
from utils.db import get_db_connection, normalize_username

router = APIRouter(tags=["User"])

class TrackAction(BaseModel):
    track_name: str
    artists: str

@router.get("/api/favorites/{username}")
def get_favorites(username: str):
    username = normalize_username(username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS favorites (username TEXT, track_name TEXT, artists TEXT, UNIQUE(username, track_name, artists))')
    query = """
        SELECT s.* FROM favorites f
        JOIN songs s ON f.track_name = s.track_name AND f.artists = s.artists
        WHERE f.username = ?
        GROUP BY s.track_name, s.artists
    """
    results = conn.execute(query, (username,)).fetchall()
    conn.close()
    return [dict(row) for row in results]

@router.post("/api/favorites/{username}")
def toggle_favorite(username: str, req: TrackAction):
    username = normalize_username(username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS favorites (username TEXT, track_name TEXT, artists TEXT, UNIQUE(username, track_name, artists))')
    existing = conn.execute('SELECT * FROM favorites WHERE username=? AND track_name=? AND artists=?', (username, req.track_name, req.artists)).fetchone()
    status = ""
    if existing:
        conn.execute('DELETE FROM favorites WHERE username=? AND track_name=? AND artists=?', (username, req.track_name, req.artists))
        status = "removed"
    else:
        conn.execute('INSERT INTO favorites (username, track_name, artists) VALUES (?, ?, ?)', (username, req.track_name, req.artists))
        status = "added"
    conn.commit()
    conn.close()
    return {"status": status, "action": "favorite"}
