import datetime
from fastapi import APIRouter
from pydantic import BaseModel
from utils.db import get_db_connection, normalize_username

router = APIRouter(tags=["User"])

class TrackAction(BaseModel):
    track_name: str
    artists: str

@router.get("/history/{user_id}")
def get_user_history(user_id: str):
    """ Lấy 50 bài hát vừa nghe nhất của User kèm số lượt nghe """
    user_id = normalize_username(user_id)
    conn = get_db_connection()
    query = """
        WITH history_counts AS (
            SELECT
                track_name,
                artists,
                MAX(played_at) as played_at,
                COUNT(*) as play_count
            FROM history
            WHERE user_id = ?
            GROUP BY track_name, artists
        ),
        song_catalog AS (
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
        SELECT sc.*, hc.played_at, hc.play_count
        FROM history_counts hc
        JOIN song_catalog sc ON hc.track_name = sc.track_name AND hc.artists = sc.artists
        ORDER BY hc.played_at DESC
        LIMIT 50
    """
    results = conn.execute(query, (user_id,)).fetchall()
    conn.close()
    return [dict(row) for row in results]


@router.post("/api/history/{username}")
def add_to_history(username: str, req: TrackAction):
    username = normalize_username(username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS history (user_id TEXT, track_name TEXT, artists TEXT, played_at TEXT)')
    now = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    try:
        conn.execute('INSERT INTO history (user_id, track_name, artists, played_at) VALUES (?, ?, ?, ?)', (username, req.track_name, req.artists, now))
        conn.commit()
    except Exception as e:
        print("History add error:", e)
    conn.close()
    return {"status": "ok"}
