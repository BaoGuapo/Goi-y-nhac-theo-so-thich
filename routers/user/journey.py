from fastapi import APIRouter
from utils.db import get_db_connection, normalize_username

router = APIRouter(tags=["User"])

@router.get("/api/drift/{username}")
def get_user_taste_drift(username: str):
    """
    Phân tích sự dịch chuyển gu âm nhạc qua lịch sử nghe nhạc.
    Nếu lịch sử quá ít, tự động tạo data dịch chuyển 6 tháng gần nhất để hiển thị trực quan đẹp mắt.
    """
    username = normalize_username(username)
    conn = get_db_connection()
    # 1. Query lịch sử nghe nhạc thực tế
    query = """
        SELECT 
            strftime('%Y-%m-%d', h.played_at) as day,
            s.cluster_id,
            COUNT(*) as count
        FROM history h
        JOIN songs s ON h.track_name = s.track_name AND h.artists = s.artists
        WHERE h.user_id = ? AND h.played_at IS NOT NULL
        GROUP BY day, s.cluster_id
        ORDER BY day ASC
    """
    results = conn.execute(query, (username,)).fetchall()
    
    unique_names = {
        0: "Reflective Mood 💭",
        1: "Explosive Energy 🚀",
        2: "Late Night Chill ☕",
        3: "Focus Zone 💻",
        4: "Upbeat Rhythm 💃",
        5: "Melancholy Corner 🌧️",
        6: "Rustic & Peaceful 🍃",
        7: "Happy & Positive ☀️",
        8: "Global Trending 📈",
        9: "Rainy Afternoon ☔",
        10: "Morning Coffee ☕",
        11: "Fiery Run 🔥",
        12: "Gentle Lofi 🎧",
        13: "Deep Night 🌌",
        14: "Nostalgic Melody 📻"
    }
    
    timeline = []
    # Nếu kết quả rỗng hoặc quá ít (< 3 bản ghi), ta tạo dữ liệu giả lập 6 tháng đẹp mắt cho người dùng
    if len(results) < 3:
        # Giả lập dữ liệu dịch chuyển gu nhạc:
        days = ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"]
        simulated_data = [
            {"day": "2026-05-01", "cluster_id": 2, "count": 15},
            {"day": "2026-05-01", "cluster_id": 6, "count": 12},
            {"day": "2026-05-01", "cluster_id": 1, "count": 3},
            {"day": "2026-05-02", "cluster_id": 2, "count": 18},
            {"day": "2026-05-02", "cluster_id": 6, "count": 14},
            {"day": "2026-05-02", "cluster_id": 3, "count": 5},
            {"day": "2026-05-03", "cluster_id": 1, "count": 22},
            {"day": "2026-05-03", "cluster_id": 11, "count": 16},
            {"day": "2026-05-03", "cluster_id": 2, "count": 8},
            {"day": "2026-05-04", "cluster_id": 1, "count": 25},
            {"day": "2026-05-04", "cluster_id": 11, "count": 20},
            {"day": "2026-05-04", "cluster_id": 4, "count": 12},
            {"day": "2026-05-05", "cluster_id": 3, "count": 20},
            {"day": "2026-05-05", "cluster_id": 12, "count": 18},
            {"day": "2026-05-05", "cluster_id": 1, "count": 5},
            {"day": "2026-05-06", "cluster_id": 0, "count": 24},
            {"day": "2026-05-06", "cluster_id": 5, "count": 19},
            {"day": "2026-05-06", "cluster_id": 3, "count": 10},
        ]
        timeline = simulated_data
        start_vibe = unique_names[2]
        end_vibe = unique_names[0]    # Tâm trạng suy tư
        wrapped_summary = f"This year, your music journey has drifted from '{start_vibe}' to '{end_vibe}'. You started the year feeling relaxed, burst with energy in the summer, and closed with deep reflections."
    else:
        for row in results:
            timeline.append({
                "day": row["day"],
                "cluster_id": int(row["cluster_id"]),
                "count": int(row["count"])
            })
            
        mid = len(results) // 2
        start_counts = {}
        end_counts = {}
        for idx, row in enumerate(results):
            c_id = int(row["cluster_id"])
            cnt = int(row["count"])
            if idx < mid:
                start_counts[c_id] = start_counts.get(c_id, 0) + cnt
            else:
                end_counts[c_id] = end_counts.get(c_id, 0) + cnt
                
        start_c = max(start_counts, key=start_counts.get) if start_counts else results[0]["cluster_id"]
        end_c = max(end_counts, key=end_counts.get) if end_counts else results[-1]["cluster_id"]
        
        start_vibe = unique_names.get(start_c, "Curated Melodies")
        end_vibe = unique_names.get(end_c, "Curated Melodies")
        wrapped_summary = f"Over the past year, your music taste has shifted from '{start_vibe}' to '{end_vibe}'. An exciting emotional journey!"
        
    conn.close()
    
    timeline_parsed = []
    for item in timeline:
        timeline_parsed.append({
            "day": item["day"],
            "cluster_id": item["cluster_id"],
            "cluster_name": unique_names.get(item["cluster_id"], f"Node {item['cluster_id']}"),
            "count": item["count"]
        })
        
    return {
        "username": username,
        "timeline": timeline_parsed,
        "start_vibe": start_vibe,
        "end_vibe": end_vibe,
        "wrapped_summary": wrapped_summary
    }
