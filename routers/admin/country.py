from fastapi import APIRouter, Query
from utils.db import get_db_connection

router = APIRouter(tags=["Admin"])

COUNTRY_FLAGS = {
    "Vietnam":        "🇻🇳",
    "USA":            "🇺🇸",
    "Japan":          "🇯🇵",
    "United Kingdom": "🇬🇧",
    "Brazil":         "🇧🇷",
}

COUNTRIES = list(COUNTRY_FLAGS.keys())

CLUSTER_NAMES = {
    0: "Reflective Mood", 1: "Explosive Energy",
    2: "Late Night Chill", 3: "Focus Zone",
    4: "Upbeat Rhythm", 5: "Melancholy Corner",
    6: "Rustic & Peaceful", 7: "Happy & Positive",
    8: "Global Trending", 9: "Rainy Afternoon",
    10: "Morning Coffee", 11: "Fiery Run",
    12: "Gentle Lofi", 13: "Deep Night",
    14: "Nostalgic Melody",
}


@router.get("/api/admin/countries")
def get_countries():
    """Trả về danh sách 5 quốc gia kèm số lượng user mỗi quốc gia."""
    conn = get_db_connection()
    result = []
    for c in COUNTRIES:
        row = conn.execute(
            "SELECT COUNT(*) as cnt FROM user_countries WHERE country=?", (c,)
        ).fetchone()
        result.append({
            "country": c,
            "flag": COUNTRY_FLAGS[c],
            "user_count": int(row["cnt"]),
        })
    conn.close()
    return result


@router.get("/api/admin/country-trends")
def get_country_trends(country: str = Query("Vietnam")):
    """
    Thống kê xu hướng âm nhạc của một quốc gia:
    - Top 10 bài hát nghe nhiều nhất
    - Top 5 nghệ sĩ nổi trội nhất
    - Phân bổ theo cụm gu nhạc (cluster distribution)
    - Tổng lượt nghe, số user, số bài unique
    """
    if country not in COUNTRIES:
        country = "Vietnam"

    conn = get_db_connection()
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA cache_size=-32000")  # 32MB cache

    # Đếm số user của quốc gia (nhanh, chỉ query user_countries)
    total_users_row = conn.execute(
        "SELECT COUNT(*) as cnt FROM user_countries WHERE country=?", (country,)
    ).fetchone()
    total_users = int(total_users_row["cnt"])

    if total_users == 0:
        conn.close()
        return {
            "country": country, "flag": COUNTRY_FLAGS.get(country, "🌍"),
            "total_users": 0, "total_plays": 0, "unique_songs": 0,
            "top_tracks": [], "top_artists": [], "cluster_distribution": []
        }

    # Tổng lượt nghe và bài unique (JOIN trực tiếp, không dùng IN với 2k params)
    stats = conn.execute(
        """SELECT COUNT(*) as total_plays, COUNT(DISTINCT h.track_name||'|'||h.artists) as unique_songs
           FROM history h
           JOIN user_countries uc ON uc.user_id = h.user_id
           WHERE uc.country = ?""",
        (country,)
    ).fetchone()

    # Top 10 bài hát
    top_tracks_rows = conn.execute(
        """SELECT h.track_name, h.artists,
                  COUNT(*) as play_count,
                  s.cluster_id,
                  s.popularity
           FROM history h
           JOIN user_countries uc ON uc.user_id = h.user_id
           LEFT JOIN songs s ON h.track_name = s.track_name
                            AND h.artists    = s.artists
           WHERE uc.country = ?
           GROUP BY h.track_name, h.artists
           ORDER BY play_count DESC
           LIMIT 10""",
        (country,)
    ).fetchall()

    top_tracks = [
        {
            "track_name":   r["track_name"],
            "artists":      r["artists"],
            "play_count":   int(r["play_count"]),
            "cluster_id":   int(r["cluster_id"]) if r["cluster_id"] is not None else -1,
            "cluster_name": CLUSTER_NAMES.get(int(r["cluster_id"]), "Unknown") if r["cluster_id"] is not None else "Unknown",
            "popularity":   int(r["popularity"] or 0),
        }
        for r in top_tracks_rows
    ]

    # Top 6 nghệ sĩ
    top_artists_rows = conn.execute(
        """SELECT h.artists, COUNT(*) as play_count
           FROM history h
           JOIN user_countries uc ON uc.user_id = h.user_id
           WHERE uc.country = ?
           GROUP BY h.artists
           ORDER BY play_count DESC
           LIMIT 8""",
        (country,)
    ).fetchall()

    top_artists = [
        {"artists": r["artists"], "play_count": int(r["play_count"])}
        for r in top_artists_rows
    ]

    # Cluster distribution
    cluster_rows = conn.execute(
        """SELECT s.cluster_id, COUNT(*) as play_count
           FROM history h
           JOIN user_countries uc ON uc.user_id = h.user_id
           JOIN songs s ON h.track_name = s.track_name
                       AND h.artists    = s.artists
           WHERE uc.country = ? AND s.cluster_id IS NOT NULL
           GROUP BY s.cluster_id
           ORDER BY play_count DESC""",
        (country,)
    ).fetchall()

    total_clustered = sum(r["play_count"] for r in cluster_rows) or 1
    cluster_dist = [
        {
            "cluster_id":   int(r["cluster_id"]),
            "cluster_name": CLUSTER_NAMES.get(int(r["cluster_id"]), f"Node {r['cluster_id']}"),
            "play_count":   int(r["play_count"]),
            "percentage":   round(int(r["play_count"]) / total_clustered * 100, 1),
        }
        for r in cluster_rows
    ]

    conn.close()

    return {
        "country":           country,
        "flag":              COUNTRY_FLAGS.get(country, "🌍"),
        "total_users":       total_users,
        "total_plays":       int(stats["total_plays"]),
        "unique_songs":      int(stats["unique_songs"]),
        "top_tracks":        top_tracks,
        "top_artists":       top_artists,
        "cluster_distribution": cluster_dist,
    }
