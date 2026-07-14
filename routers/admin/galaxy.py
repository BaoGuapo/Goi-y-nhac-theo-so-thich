import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from utils.db import get_db_connection
from utils.models import SCALER, KMEANS_MODEL, PCA_MODEL, FEATURES

router = APIRouter(tags=["Admin"])

class NewSongRequest(BaseModel):
    track_name: str
    artists: str
    danceability: float
    energy: float
    loudness: float
    speechiness: float
    acousticness: float
    instrumentalness: float
    liveness: float
    valence: float
    tempo: float
    popularity: float

@router.get("/api/galaxy")
def get_music_galaxy():
    """ Trả về tọa độ PCA 2D của TẤT CẢ bài hát và tọa độ tâm các cụm """
    conn = get_db_connection()
    
    # Lấy tất cả bài hát, sắp xếp theo cluster để grouping hiệu quả hơn phía client
    query_songs = """
        SELECT track_name, artists, cluster_id, pca_x, pca_y, popularity 
        FROM songs 
        WHERE pca_x IS NOT NULL AND pca_y IS NOT NULL
        ORDER BY cluster_id
    """
    songs = conn.execute(query_songs).fetchall()
    
    # Tọa độ tâm cụm
    query_centroids = "SELECT cluster_id, AVG(pca_x) as pca_x, AVG(pca_y) as pca_y, COUNT(*) as track_count FROM songs GROUP BY cluster_id"
    centroids = conn.execute(query_centroids).fetchall()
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
    
    return {
        "songs": [
            {
                "track_name": row["track_name"],
                "artists": row["artists"],
                "cluster_id": int(row["cluster_id"]),
                "x": float(row["pca_x"] or 0),
                "y": float(row["pca_y"] or 0),
                "popularity": int(row["popularity"] or 0)
            } for row in songs
        ],
        "centroids": [
            {
                "cluster_id": int(row["cluster_id"]),
                "name": unique_names.get(int(row["cluster_id"]), "Curated Melody"),
                "x": float(row["pca_x"] or 0),
                "y": float(row["pca_y"] or 0),
                "count": int(row["track_count"] or 0)
            } for row in centroids
        ]
    }

@router.get("/api/galaxy/search")
def search_galaxy(q: str = "", limit: int = 10):
    """
    Tìm kiếm bài hát theo tên hoặc nghệ sĩ.
    Trả về danh sách kết quả kèm tọa độ PCA 2D để navigate trên bản đồ.
    """
    if not q or len(q.strip()) < 1:
        return []
    
    conn = get_db_connection()
    results = conn.execute(
        """
        SELECT track_name, artists, cluster_id, pca_x, pca_y, popularity
        FROM songs
        WHERE (track_name LIKE ? OR artists LIKE ?)
          AND pca_x IS NOT NULL AND pca_y IS NOT NULL
        ORDER BY popularity DESC
        LIMIT ?
        """,
        (f"%{q}%", f"%{q}%", limit)
    ).fetchall()
    conn.close()
    
    unique_names = {
        0: "Reflective Mood", 1: "Explosive Energy",
        2: "Late Night Chill", 3: "Focus Zone",
        4: "Upbeat Rhythm", 5: "Melancholy Corner",
        6: "Rustic & Peaceful", 7: "Happy & Positive",
        8: "Global Trending", 9: "Rainy Afternoon",
        10: "Morning Coffee", 11: "Fiery Run",
        12: "Gentle Lofi", 13: "Deep Night",
        14: "Nostalgic Melody"
    }
    
    return [
        {
            "track_name": row["track_name"],
            "artists": row["artists"],
            "cluster_id": int(row["cluster_id"]),
            "vibe_name": unique_names.get(int(row["cluster_id"]), "Curated Melody"),
            "x": float(row["pca_x"]),
            "y": float(row["pca_y"]),
            "popularity": int(row["popularity"] or 0)
        }
        for row in results
    ]

@router.post("/api/admin/add-song")
def add_new_song(req: NewSongRequest):
    """
    Thêm bài hát mới. Chạy realtime K-Means và PCA để phóng chiếu
    bài hát mới lên bản đồ vũ trụ.
    """
    # 1. Chuẩn bị vector đặc trưng dưới dạng DataFrame (khớp feature names mà scaler đã fit)
    features_vec = pd.DataFrame([[
        req.danceability, req.energy, req.loudness, req.speechiness, req.acousticness,
        req.instrumentalness, req.liveness, req.valence, req.tempo, req.popularity
    ]], columns=FEATURES)
        
    # 2. Chuẩn hóa & Dự đoán cụm & PCA Phóng chiếu
    cluster_id = 0
    pca_x = 0.0
    pca_y = 0.0
    
    if SCALER and KMEANS_MODEL and PCA_MODEL:
        try:
            scaled_features = SCALER.transform(features_vec)
            cluster_id = int(KMEANS_MODEL.predict(scaled_features)[0])
            pca_coords = PCA_MODEL.transform(scaled_features)[0]
            pca_x = float(pca_coords[0])
            pca_y = float(pca_coords[1])
        except Exception as e:
            print("Realtime prediction failed:", e)
            
    # 3. Lưu bài hát vào Database
    conn = get_db_connection()
    try:
        conn.execute(
            """
            INSERT INTO songs (
                track_name, artists, danceability, energy, loudness, speechiness, 
                acousticness, instrumentalness, liveness, valence, tempo, popularity, 
                cluster_id, pca_x, pca_y
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                req.track_name, req.artists, req.danceability, req.energy, req.loudness, req.speechiness,
                req.acousticness, req.instrumentalness, req.liveness, req.valence, req.tempo, req.popularity,
                cluster_id, pca_x, pca_y
            )
        )
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=500, detail=f"Database save failed: {str(e)}")
        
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
    
    return {
        "status": "success",
        "track_name": req.track_name,
        "artists": req.artists,
        "cluster_id": cluster_id,
        "vibe_name": unique_names.get(cluster_id, "Curated Melody"),
        "x": pca_x,
        "y": pca_y
    }
