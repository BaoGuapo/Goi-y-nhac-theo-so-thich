from fastapi import APIRouter
from utils.db import get_db_connection

router = APIRouter(tags=["Admin"])

@router.get("/admin/latest")
def get_latest_songs():
    """ Trả về 20 bài hát mới nhất (theo thứ tự trong DB) """
    conn = get_db_connection()
    query = "SELECT * FROM songs LIMIT 20"
    results = conn.execute(query).fetchall()
    conn.close()
    return [dict(row) for row in results]

@router.get("/clusters")
def get_clusters():
    """ Danh sách chi tiết đặc trưng của từng cụm """
    conn = get_db_connection()
    
    # Các đặc trưng có thang điểm từ 0.0 - 1.0 dành cho Radar Chart
    radar_features = [
        'danceability', 'energy', 'speechiness', 'acousticness', 
        'instrumentalness', 'liveness', 'valence'
    ]
    # Các đặc trưng hệ đo khác
    other_features = ['tempo', 'loudness', 'popularity']
    
    all_f = radar_features + other_features
    avg_cols = ", ".join([f"AVG({f}) as avg_{f}" for f in all_f])
    
    query = f"""
        SELECT cluster_id, COUNT(*) as track_count, {avg_cols} 
        FROM songs 
        GROUP BY cluster_id 
        ORDER BY cluster_id
    """
    clusters_avg = conn.execute(query).fetchall()
    
    # Lấy thêm bài hát phổ biến nhất của cụm làm ví dụ đại diện
    rep_query = """
        SELECT cluster_id, track_name, artists 
        FROM (SELECT *, ROW_NUMBER() OVER(PARTITION BY cluster_id ORDER BY popularity DESC) as rn FROM songs)
        WHERE rn = 1
    """
    reps = conn.execute(rep_query).fetchall()
    rep_dict = {row['cluster_id']: {"name": row['track_name'], "artist": row['artists']} for row in reps}
    
    conn.close()
    
    unique_names = {
        0: "Reflective Mood",
        1: "Explosive Energy",
        2: "Late Night Chill",
        3: "Focus Zone",
        4: "Upbeat Rhythm",
        5: "Melancholy Corner",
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

    results = []
    for row in clusters_avg:
        row_dict = dict(row)
        c_id = int(row_dict['cluster_id'])
        
        radar_data = {f.capitalize(): round(row_dict[f'avg_{f}'], 4) for f in radar_features}
        vibe_name = unique_names.get(c_id, "Curated Melody")
        
        results.append({
            "cluster_id": c_id,
            "track_count": row_dict['track_count'],
            "main_characteristic": vibe_name,
            "radar_data": radar_data,
            "metrics": {
                "Tempo (BPM)": round(row_dict['avg_tempo'], 1),
                "Loudness (dB)": round(row_dict['avg_loudness'], 2),
                "Avg Popularity": round(row_dict['avg_popularity'], 1)
            },
            "top_track": rep_dict.get(c_id, {"name": "N/A", "artist": "N/A"})
        })
        
    return results
