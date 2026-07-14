import numpy as np
import pandas as pd
from fastapi import APIRouter
from utils.db import get_db_connection
from utils.models import SCALER, FEATURES

router = APIRouter(tags=["User"])

# Music features that most represent personal taste (0-1 range, meaningful for comparison)
TASTE_FEATURES = ['danceability', 'energy', 'valence', 'acousticness', 'speechiness']

def get_user_profile(username: str, conn):
    """Return raw feature vector for a user based on their listening history."""
    query = """
        SELECT 
            AVG(s.danceability) as danceability, 
            AVG(s.energy) as energy, 
            AVG(s.loudness) as loudness, 
            AVG(s.speechiness) as speechiness, 
            AVG(s.acousticness) as acousticness, 
            AVG(s.instrumentalness) as instrumentalness, 
            AVG(s.liveness) as liveness, 
            AVG(s.valence) as valence, 
            AVG(s.tempo) as tempo, 
            AVG(s.popularity) as popularity,
            COUNT(*) as play_count
        FROM history h
        JOIN songs s ON h.track_name = s.track_name AND h.artists = s.artists
        WHERE h.user_id = ?
    """
    row = conn.execute(query, (username,)).fetchone()
    if row and row['danceability'] is not None:
        return np.array([row[f] for f in FEATURES]), int(row['play_count'])
    
    # Fallback to global average of all songs in DB
    global_query = f"SELECT {', '.join([f'AVG({f}) as {f}' for f in FEATURES])} FROM songs"
    global_row = conn.execute(global_query).fetchone()
    return np.array([global_row[f] for f in FEATURES]), 0


def compute_similarity(v1: np.ndarray, v2: np.ndarray) -> int:
    """
    Compute a musically meaningful similarity score between two user profiles.
    
    Uses per-feature absolute difference on the taste-defining features (0-1 range),
    then maps average difference to a [0, 100] score with exponential decay so that:
    - avg diff ≈ 0.0  -> ~95-100% match
    - avg diff ≈ 0.1  -> ~75-85% match  
    - avg diff ≈ 0.2  -> ~55-65% match
    - avg diff ≈ 0.3  -> ~35-45% match
    - avg diff ≈ 0.4+ -> ~20-30% match
    
    This gives meaningful, spread-out scores that reflect actual taste differences.
    """
    # Index positions in FEATURES for the taste features
    taste_indices = [FEATURES.index(f) for f in TASTE_FEATURES]
    
    taste_v1 = v1[taste_indices]
    taste_v2 = v2[taste_indices]
    
    # Per-feature absolute difference (all in 0-1 range)
    diffs = np.abs(taste_v1 - taste_v2)
    avg_diff = float(np.mean(diffs))
    
    # Per-feature weighted score (some features matter more for "taste")
    weights = np.array([1.5, 1.2, 1.8, 1.0, 0.5])  # valence and danceability matter most
    weighted_diffs = diffs * weights
    weighted_avg = float(np.sum(weighted_diffs) / np.sum(weights))
    
    # Exponential decay: score = 100 * e^(-k * weighted_avg)
    # k tuned so that weighted_avg=0.0 -> 100%, weighted_avg=0.3 -> ~45%
    k = 3.5
    raw_score = 100.0 * np.exp(-k * weighted_avg)
    
    # Clamp to [10, 98] for display purposes (no pair is 0% or 100%)
    similarity_pct = int(round(np.clip(raw_score, 10, 98)))
    
    return similarity_pct


@router.get("/api/blend")
def blend_users(user1: str, user2: str):
    """
    Blend music tastes between two users.
    Creates a 'Virtual Centroid' and finds songs closest to it.
    Similarity is computed via per-feature absolute difference on taste-defining features.
    """
    conn = get_db_connection()
    v1, plays1 = get_user_profile(user1, conn)
    v2, plays2 = get_user_profile(user2, conn)
    
    # Same user = 100%
    if user1.lower() == user2.lower():
        conn.close()
        return {"user1": user1, "user2": user2, "similarity": 100,
                "vibe_description": "Identical taste! 🎯",
                "recommendations": []}
    
    # Calculate similarity using the improved metric
    similarity_pct = compute_similarity(v1, v2)

    # Calculate Virtual Centroid for song recommendations
    v_blend = (v1 + v2) / 2.0
    
    # Load all unique songs
    query = "SELECT track_name, artists, danceability, energy, loudness, speechiness, acousticness, instrumentalness, liveness, valence, tempo, popularity, cluster_id, pca_x, pca_y FROM songs GROUP BY track_name, artists"
    df = pd.read_sql_query(query, conn)
    
    # Scale features for distance calculation
    if SCALER:
        try:
            import pandas as pd_inner
            df_features = pd_inner.DataFrame(df[FEATURES].values, columns=FEATURES)
            scaled_songs = SCALER.transform(df_features)
            v_blend_df = pd_inner.DataFrame([v_blend], columns=FEATURES)
            s_blend = SCALER.transform(v_blend_df)[0]
        except Exception as e:
            print("Scaling error, falling back to unscaled:", e)
            scaled_songs = df[FEATURES].values
            s_blend = v_blend
    else:
        scaled_songs = df[FEATURES].values
        s_blend = v_blend
    
    # Calculate Euclidean distance of all songs to blended centroid
    distances = np.linalg.norm(scaled_songs - s_blend, axis=1)
    df['distance'] = distances
    
    # Sort and pick top 15 closest songs
    top_matches = df.sort_values(by='distance').head(15)
    
    # Determine the vibe of the blend based on the centroid profile
    # Use the taste feature indices
    dance_idx = FEATURES.index('danceability')
    energy_idx = FEATURES.index('energy')
    valence_idx = FEATURES.index('valence')
    acoustic_idx = FEATURES.index('acousticness')
    
    vibe_desc = "Giai điệu Hài hòa 🎵"
    if v_blend[energy_idx] > 0.75 and v_blend[dance_idx] > 0.65:
        vibe_desc = "Nhạc sôi động & Bùng nổ 🔥"
    elif v_blend[acoustic_idx] > 0.5:
        vibe_desc = "Nhạc Chill & Acoustic ☕"
    elif v_blend[dance_idx] > 0.68:
        vibe_desc = "Nhạc Nhún nhảy & Dance Party 💃"
    elif v_blend[valence_idx] > 0.65:
        vibe_desc = "Vibe Vui Vẻ & Tích Cực ☀️"
    elif v_blend[valence_idx] < 0.35:
        vibe_desc = "Nhạc Melancholic & Sâu Sắc 🌙"
    elif v_blend[energy_idx] < 0.4:
        vibe_desc = "Nhạc Nhẹ Nhàng & Thư Giãn 🌿"
        
    conn.close()
    
    return {
        "user1": user1,
        "user2": user2,
        "similarity": similarity_pct,
        "vibe_description": vibe_desc,
        "recommendations": top_matches.drop(columns=['distance']).to_dict(orient='records')
    }
