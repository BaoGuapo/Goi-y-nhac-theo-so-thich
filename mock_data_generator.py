import os
import sys
import time
import random
import numpy as np
import pandas as pd
from datetime import datetime, timedelta

# Ensure UTF-8 output on Windows terminal
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8')

def main():
    t0 = time.time()
    
    dataset_path = 'data/dataset.csv'
    output_path = 'data/user_history.csv'
    
    # Ensure data directory exists
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    print("Đang đọc file dataset.csv...")
    if not os.path.exists(dataset_path):
        print(f"Lỗi: Không tìm thấy file {dataset_path}")
        return
        
    df = pd.read_csv(dataset_path)
    
    # Keep only the required columns and clean up missing data
    df_clean = df[['track_id', 'track_name', 'artists', 'track_genre']].dropna().reset_index(drop=True)
    
    # Get all unique genres
    genres = df_clean['track_genre'].unique()
    print(f"Tổng số bài hát: {len(df_clean):,}")
    print(f"Tổng số thể loại: {len(genres):,}")
    
    # Group indices by genre for extremely fast lookup
    genre_to_indices = {g: group.index.values for g, group in df_clean.groupby('track_genre')}
    all_indices = np.arange(len(df_clean))
    
    # Prepare lists to accumulate generated data
    user_ids = []
    sampled_indices = []
    offsets = []
    
    print("Bắt đầu sinh dữ liệu cho 10,000 người dùng...")
    for i in range(1, 10001):
        user_id = f"U{i:05d}"
        
        # Randomly choose 1 to 3 favorite genres
        num_fav_genres = random.randint(1, 3)
        fav_genres = random.sample(list(genres), num_fav_genres)
        
        # Combine indices of all favorite genres
        fav_indices = np.concatenate([genre_to_indices[g] for g in fav_genres])
        
        # Randomly choose number of plays: 20 to 100
        num_plays = random.randint(20, 100)
        
        # Compute distribution: 80% favorite, 20% global exploration
        num_fav = int(round(num_plays * 0.8))
        num_global = num_plays - num_fav
        
        # Sample track indices
        sampled_fav = np.random.choice(fav_indices, size=num_fav, replace=True)
        sampled_global = np.random.choice(all_indices, size=num_global, replace=True)
        
        # Interleave the samples to avoid all favorites at the beginning and global at the end
        user_tracks = np.concatenate([sampled_fav, sampled_global])
        np.random.shuffle(user_tracks)
        
        # Generate random offsets in seconds over 30 days
        user_offsets = np.random.randint(0, 30 * 24 * 3600, size=num_plays)
        # Ensure chronological order for this user
        user_offsets.sort()
        
        # Accumulate
        user_ids.extend([user_id] * num_plays)
        sampled_indices.append(user_tracks)
        offsets.append(user_offsets)
        
        if i % 1000 == 0:
            print(f"Đã tạo xong {i}/10000 users...")
            
    # Concatenate all accumulated lists/arrays
    print("Đang tổng hợp dữ liệu...")
    sampled_indices = np.concatenate(sampled_indices)
    offsets = np.concatenate(offsets)
    
    # Map track indices to their corresponding details in a single vectorized numpy operation
    # This is much faster than pandas indexing/iloc
    track_details = df_clean.values[sampled_indices]
    
    # Create the final DataFrame
    history_df = pd.DataFrame({
        'user_id': user_ids,
        'track_id': track_details[:, 0],
        'track_name': track_details[:, 1],
        'artists': track_details[:, 2],
        'track_genre': track_details[:, 3],
        'offset_seconds': offsets
    })
    
    # Calculate timestamps relative to the current time (last 30 days)
    print("Đang tính toán thời gian nghe (listened_at)...")
    now = datetime.now()
    base_time = now - timedelta(days=30)
    
    # Apply vectorized datetime conversion
    history_df['listened_at'] = base_time + pd.to_timedelta(history_df['offset_seconds'], unit='s')
    history_df['listened_at'] = history_df['listened_at'].dt.strftime('%Y-%m-%d %H:%M:%S')
    
    # Drop temporary column and write to CSV
    history_df = history_df.drop(columns=['offset_seconds'])
    
    print(f"Đang ghi dữ liệu ra file {output_path}...")
    history_df.to_csv(output_path, index=False)
    
    elapsed = time.time() - t0
    print(f"Sinh dữ liệu hoàn tất! Tổng số dòng: {len(history_df):,}")
    print(f"Thời gian thực hiện: {elapsed:.2f} giây.")

if __name__ == '__main__':
    main()
