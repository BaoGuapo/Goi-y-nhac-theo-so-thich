from fastapi import APIRouter
from pydantic import BaseModel
from utils.db import get_db_connection, normalize_username

router = APIRouter(tags=["User"])

class FollowAction(BaseModel):
    artist: str

@router.get("/api/follows/{username}")
def get_followed_artists(username: str):
    username = normalize_username(username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS follows (username TEXT, artist TEXT, UNIQUE(username, artist))')
    results = conn.execute('SELECT artist FROM follows WHERE username = ?', (username,)).fetchall()
    conn.close()
    return [row['artist'] for row in results]

@router.post("/api/follows/{username}")
def toggle_follow(username: str, req: FollowAction):
    username = normalize_username(username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS follows (username TEXT, artist TEXT, UNIQUE(username, artist))')
    existing = conn.execute('SELECT * FROM follows WHERE username=? AND artist=?', (username, req.artist)).fetchone()
    if existing:
        conn.execute('DELETE FROM follows WHERE username=? AND artist=?', (username, req.artist))
        status = "unfollowed"
    else:
        conn.execute('INSERT INTO follows (username, artist) VALUES (?, ?)', (username, req.artist))
        status = "followed"
    conn.commit()
    conn.close()
    return {"status": status, "artist": req.artist}
