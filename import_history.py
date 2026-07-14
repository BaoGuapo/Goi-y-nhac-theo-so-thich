import sqlite3
import pandas as pd
import os
import random
import datetime

db_path = 'music.db'
csv_path = 'data/user_history.csv'

if not os.path.exists(csv_path):
    print(f"Error: {csv_path} not found!")
    exit(1)

print("Reading user_history.csv...")
# We read the entire CSV file to import all 10,000 users
chunks = []
for chunk in pd.read_csv(csv_path, chunksize=100000):
    # Filter for user_ids that follow the UXXXXX pattern
    filtered = chunk[chunk['user_id'].str.match(r'^U\d+$', na=False)]
    chunks.append(filtered)

df_import = pd.concat(chunks)
print(f"Loaded {len(df_import)} rows for all users.")

# Connect to database
conn = sqlite3.connect(db_path)
cursor = conn.cursor()

# Ensure history table exists
cursor.execute('''
    CREATE TABLE IF NOT EXISTS history (
        user_id TEXT, 
        track_name TEXT, 
        artists TEXT, 
        played_at TEXT
    )
''')

# Ensure favorites table exists
cursor.execute('''
    CREATE TABLE IF NOT EXISTS favorites (
        username TEXT,
        track_name TEXT,
        artists TEXT,
        UNIQUE(username, track_name, artists)
    )
''')
conn.commit()

# Query song popularity map in memory
cursor.execute("SELECT track_name, artists, popularity FROM songs")
popularity_map = {}
for track_name, artists, popularity in cursor.fetchall():
    key = (track_name, artists)
    if key not in popularity_map or popularity > popularity_map[key]:
        popularity_map[key] = popularity

# Generate mock favorites based on CSV interactions first
print("Generating mock favorites...")
unique_interactions = df_import[['user_id', 'track_name', 'artists']].drop_duplicates().values.tolist()
print(f"Total unique user-song interactions in CSV: {len(unique_interactions)}")

random.seed(42)  # Ensure reproducible results
mock_favs = []
fav_set = set()
for user_id, track_name, artists in unique_interactions:
    pop = popularity_map.get((track_name, artists), 0)
    
    # 50-80% probability for songs with popularity > 80, 5-15% baseline for others
    if pop > 80:
        prob = 0.50 + ((pop - 80) / 20.0) * 0.30
    else:
        prob = 0.05 + (pop / 80.0) * 0.10
        
    if random.random() < prob:
        mock_favs.append((user_id, track_name, artists))
        fav_set.add((user_id, track_name, artists))

print(f"Generated {len(mock_favs)} mock favorites.")

# Helper to generate repeat play timestamps
def generate_timestamps(base_time_str, num_plays):
    try:
        base_dt = datetime.datetime.strptime(base_time_str, "%Y-%m-%d %H:%M:%S")
    except Exception:
        base_dt = datetime.datetime.now()
        
    timestamps = [base_time_str]
    current_dt = base_dt
    for _ in range(1, num_plays):
        # Subtract between 1 hour and 7 days for realistic sequence of plays
        delta = datetime.timedelta(
            days=random.randint(0, 6),
            hours=random.randint(1, 23),
            minutes=random.randint(0, 59)
        )
        current_dt = current_dt - delta
        timestamps.append(current_dt.strftime("%Y-%m-%d %H:%M:%S"))
    return timestamps

# Generate detailed history play records with repeat plays for hot/favorite songs
print("Generating play history records (with repeat plays for hot/favorite songs)...")
history_insert_data = []
csv_rows = df_import[['user_id', 'track_name', 'artists', 'listened_at']].values.tolist()

for user_id, track_name, artists, listened_at in csv_rows:
    is_fav = (user_id, track_name, artists) in fav_set
    pop = popularity_map.get((track_name, artists), 0)
    
    if is_fav:
        # A user listens to their favorite songs between 10 and 30 times
        plays = random.randint(10, 30)
    elif pop > 70:
        # A user listens to popular songs between 2 and 10 times
        plays = random.randint(2, 10)
    else:
        # Normal songs have 1 play
        plays = 1
        
    timestamps = generate_timestamps(listened_at, plays)
    for ts in timestamps:
        history_insert_data.append((user_id, track_name, artists, ts))

print(f"Total history play events to insert: {len(history_insert_data)}")

# Clear existing mock users from history to avoid duplicate imports
print("Clearing old mock user history entries...")
cursor.execute("DELETE FROM history WHERE user_id LIKE 'U%' AND length(user_id) = 6")
conn.commit()

# Insert all history data
print("Inserting rows into history table...")
chunk_size = 50000
for idx in range(0, len(history_insert_data), chunk_size):
    chunk = history_insert_data[idx:idx + chunk_size]
    cursor.executemany(
        "INSERT INTO history (user_id, track_name, artists, played_at) VALUES (?, ?, ?, ?)",
        chunk
    )
    conn.commit()

# Rename U001 to U00001 across all tables for normalization
print("Normalizing U001 to U00001...")
tables_to_update = [
    ("history", "user_id"),
    ("favorites", "username"),
    ("users", "username"),
    ("liked_playlists", "username"),
    ("follows", "username")
]

for table, col in tables_to_update:
    try:
        cursor.execute(f"UPDATE {table} SET {col} = 'U00001' WHERE {col} = 'U001'")
        print(f" - Updated {table}.{col}")
    except Exception as e:
        print(f" - Failed to update {table}.{col}: {e}")

conn.commit()

# Clear old mock favorites
print("Clearing old mock favorites...")
cursor.execute("DELETE FROM favorites WHERE username LIKE 'U%' AND length(username) = 6")
conn.commit()

# Insert new mock favorites
print("Inserting new mock favorites...")
cursor.executemany(
    "INSERT OR IGNORE INTO favorites (username, track_name, artists) VALUES (?, ?, ?)",
    mock_favs
)
conn.commit()

# Verify counts
cursor.execute("SELECT COUNT(DISTINCT user_id) FROM history")
unique_users = cursor.fetchone()[0]
cursor.execute("SELECT COUNT(*) FROM history")
total_plays = cursor.fetchone()[0]
cursor.execute("SELECT COUNT(*) FROM favorites")
total_favorites = cursor.fetchone()[0]

print("\nVerification:")
print(f" - Unique users in history table: {unique_users}")
print(f" - Total plays in history table: {total_plays}")
print(f" - Total favorites in favorites table: {total_favorites}")

conn.close()
print("Import completed successfully!")
