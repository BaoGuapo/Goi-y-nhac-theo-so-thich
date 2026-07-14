from fastapi import APIRouter
from utils.db import get_db_connection

router = APIRouter(tags=["Admin"])

@router.get("/stats")
def get_stats():
    """ Trả về thống kê tổng quan và dữ liệu phân bố cụm """
    conn = get_db_connection()
    
    # Tổng số bài hát
    total_songs = conn.execute("SELECT COUNT(*) FROM songs").fetchone()[0]
    
    # Tổng số User
    total_users = conn.execute("SELECT COUNT(DISTINCT user_id) FROM history").fetchone()[0]
    
    # Số lượng cụm thực tế
    total_clusters = conn.execute("SELECT COUNT(DISTINCT cluster_id) FROM songs").fetchone()[0]

    # Tổng lượt nghe
    total_plays = conn.execute("SELECT COUNT(*) FROM history").fetchone()[0]
    
    # Phân bố bài hát mỗi cụm (Dữ liệu cho biểu đồ)
    distribution_query = "SELECT cluster_id, COUNT(*) as song_count FROM songs GROUP BY cluster_id"
    distribution = conn.execute(distribution_query).fetchall()
    
    conn.close()
    
    return {
        "total_songs": total_songs,
        "total_users": total_users,
        "total_clusters": total_clusters,
        "total_plays": total_plays,
        "cluster_distribution": {int(row['cluster_id']): row['song_count'] for row in distribution}
    }

@router.get("/admin/activity")
def get_recent_activity():
    """ Trả về các lượt nghe nhạc gần nhất trên toàn hệ thống """
    conn = get_db_connection()
    query = """
        SELECT user_id, track_name, artists, played_at
        FROM history
        ORDER BY played_at DESC
        LIMIT 15
    """
    results = conn.execute(query).fetchall()
    conn.close()
    return [dict(row) for row in results]

@router.get("/api/admin/users")
def get_admin_users(page: int = 1, search: str = "", limit: int = 20):
    offset = (page - 1) * limit
    conn = get_db_connection()
    
    count_query = "SELECT COUNT(DISTINCT user_id) FROM history"
    params = []
    if search:
        count_query += " WHERE user_id LIKE ?"
        params.append(f"%{search}%")
    
    total_users = conn.execute(count_query, params).fetchone()[0]
    
    users_query = """
        SELECT 
            sub.user_id,
            sub.play_count,
            (
                SELECT s.cluster_id 
                FROM history h2 
                JOIN songs s ON h2.track_name = s.track_name AND h2.artists = s.artists 
                WHERE h2.user_id = sub.user_id 
                GROUP BY s.cluster_id 
                ORDER BY COUNT(*) DESC 
                LIMIT 1
            ) as top_cluster
        FROM (
            SELECT user_id, COUNT(*) as play_count
            FROM history
    """
    
    users_params = []
    if search:
        users_query += " WHERE user_id LIKE ?"
        users_params.append(f"%{search}%")
        
    users_query += """
            GROUP BY user_id
            ORDER BY play_count DESC
            LIMIT ? OFFSET ?
        ) sub
    """
    users_params.extend([limit, offset])
    
    rows = conn.execute(users_query, users_params).fetchall()
    conn.close()
    
    users_list = []
    for r in rows:
        users_list.append({
            "user_id": r["user_id"],
            "play_count": r["play_count"],
            "top_cluster": int(r["top_cluster"]) if r["top_cluster"] is not None else None
        })
        
    total_pages = (total_users + limit - 1) // limit if total_users > 0 else 0
    return {
        "users": users_list,
        "total_users": total_users,
        "total_pages": total_pages,
        "current_page": page
    }

@router.get("/api/admin/tracks")
def get_admin_tracks(page: int = 1, search: str = "", cluster_id: int = None, limit: int = 20):
    offset = (page - 1) * limit
    conn = get_db_connection()
    
    where_clauses = []
    params = []
    if cluster_id is not None:
        where_clauses.append("cluster_id = ?")
        params.append(cluster_id)
    if search:
        where_clauses.append("(track_name LIKE ? OR artists LIKE ?)")
        params.extend([f"%{search}%", f"%{search}%"])
        
    where_str = " AND ".join(where_clauses)
    if where_str:
        where_str = "WHERE " + where_str
        
    count_query = f"SELECT COUNT(*) FROM (SELECT 1 FROM songs {where_str} GROUP BY track_name, artists)"
    total_tracks = conn.execute(count_query, params).fetchone()[0]
    
    tracks_query = f"""
        SELECT 
            s.track_name,
            s.artists,
            s.cluster_id,
            s.popularity,
            (SELECT COUNT(*) FROM history h WHERE h.track_name = s.track_name AND h.artists = s.artists) as play_count,
            (SELECT COUNT(DISTINCT h.user_id) FROM history h WHERE h.track_name = s.track_name AND h.artists = s.artists) as listener_count,
            (SELECT COUNT(*) FROM favorites f WHERE f.track_name = s.track_name AND f.artists = s.artists) as favorite_count
        FROM (
            SELECT track_name, artists, cluster_id, popularity
            FROM songs
            {where_str}
            GROUP BY track_name, artists
            ORDER BY popularity DESC
            LIMIT ? OFFSET ?
        ) s
    """
    query_params = params + [limit, offset]
    rows = conn.execute(tracks_query, query_params).fetchall()
    conn.close()
    
    tracks_list = []
    for r in rows:
        tracks_list.append({
            "track_name": r["track_name"],
            "artists": r["artists"],
            "cluster_id": r["cluster_id"],
            "popularity": r["popularity"],
            "play_count": r["play_count"],
            "listener_count": r["listener_count"],
            "favorite_count": r["favorite_count"]
        })
        
    total_pages = (total_tracks + limit - 1) // limit if total_tracks > 0 else 0
    return {
        "tracks": tracks_list,
        "total_tracks": total_tracks,
        "total_pages": total_pages,
        "current_page": page
    }

@router.get("/api/admin/playlists/{playlist_id}/songs")
def get_admin_playlist_songs(playlist_id: str):
    from routers.user.playlists import fetch_playlist_songs, get_curated_playlist_def

    conn = get_db_connection()
    pl = get_curated_playlist_def(playlist_id, conn)
    if not pl:
        conn.close()
        return {"error": "Playlist not found", "songs": []}

    songs = fetch_playlist_songs(conn, pl)
        
    results = []
    for s in songs:
        play_cnt = conn.execute("SELECT COUNT(*) FROM history WHERE track_name = ? AND artists = ?", (s["track_name"], s["artists"])).fetchone()[0]
        listener_cnt = conn.execute("SELECT COUNT(DISTINCT user_id) FROM history WHERE track_name = ? AND artists = ?", (s["track_name"], s["artists"])).fetchone()[0]
        fav_cnt = conn.execute("SELECT COUNT(*) FROM favorites WHERE track_name = ? AND artists = ?", (s["track_name"], s["artists"])).fetchone()[0]
        
        results.append({
            "track_name": s["track_name"],
            "artists": s["artists"],
            "cluster_id": s["cluster_id"],
            "popularity": s["popularity"],
            "play_count": play_cnt,
            "listener_count": listener_cnt,
            "favorite_count": fav_cnt
        })
        
    conn.close()
    return {
        "id": pl["id"],
        "name": pl["name"],
        "description": pl["description"],
        "color": pl["color"],
        "songs": results
    }
