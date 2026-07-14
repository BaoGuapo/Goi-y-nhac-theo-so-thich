import pandas as pd
import sqlite3
import os
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
import joblib

# Configuration
DATA_PATH = 'data/dataset.csv'
HISTORY_PATH = 'data/lich_su_nghe_nhac.csv'
DB_PATH = 'music.db'
SCALER_PATH = 'models/scaler.pkl'
KMEANS_PATH = 'models/kmeans.pkl'

def process_music_data():
    """
    Reads dataset, normalizes features, performs K-Means clustering, 
    and saves the result to a SQLite database.
    """
    if not os.path.exists(DATA_PATH):
        print(f"Error: {DATA_PATH} not found.")
        return

    print(f"Reading {DATA_PATH}...")
    # Load dataset
    df = pd.read_csv(DATA_PATH)
    
    # Columns to keep
    target_cols = [
        'track_name', 'artists', 'danceability', 'energy', 'loudness', 
        'speechiness', 'acousticness', 'instrumentalness', 'liveness', 
        'valence', 'tempo', 'popularity'
    ]
    
    # Filter columns
    df = df[target_cols].dropna()
    
    # Features for clustering
    features = [
        'danceability', 'energy', 'loudness', 'speechiness', 'acousticness', 
        'instrumentalness', 'liveness', 'valence', 'tempo', 'popularity'
    ]
    
    print("Normalizing data...")
    scaler = StandardScaler()
    scaled_features = scaler.fit_transform(df[features])
    
    # Save scaler for future use (recommendation phase)
    os.makedirs('models', exist_ok=True)
    joblib.dump(scaler, SCALER_PATH)
    
    print("Performing K-Means clustering (K=15)...")
    kmeans = KMeans(n_clusters=15, random_state=42, n_init=10)
    df['cluster_id'] = kmeans.fit_predict(scaled_features)
    
    # Save kmeans model
    joblib.dump(kmeans, KMEANS_PATH)

    print("Performing PCA dimension reduction (2D)...")
    pca = PCA(n_components=2, random_state=42)
    pca_features = pca.fit_transform(scaled_features)
    df['pca_x'] = pca_features[:, 0]
    df['pca_y'] = pca_features[:, 1]

    # Save PCA model
    PCA_PATH = 'models/pca.pkl'
    joblib.dump(pca, PCA_PATH)
    
    print(f"Saving to database {DB_PATH}...")
    conn = sqlite3.connect(DB_PATH)
    df.to_sql('songs', conn, if_exists='replace', index=False)
    conn.close()
    
    print("Processing complete! Songs saved to 'songs' table.")

def setup_auxiliary_tables():
    """
    Sets up empty tables for user interaction (history, users, etc.)
    using standard english column names and sets up indexes.
    """
    print("Setting up auxiliary tables (history)...")
    conn = sqlite3.connect(DB_PATH)
    conn.execute('''
        CREATE TABLE IF NOT EXISTS history (
            user_id TEXT, 
            track_name TEXT, 
            artists TEXT, 
            played_at TEXT
        )
    ''')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_history_user_id ON history(user_id)')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_history_track ON history(track_name, artists)')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_songs_track ON songs(track_name, artists)')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_songs_cluster_pop ON songs(cluster_id, popularity DESC)')
    conn.execute('CREATE INDEX IF NOT EXISTS idx_favorites_track ON favorites(track_name, artists)')
    conn.commit()
    conn.close()

if __name__ == "__main__":
    # Ensure data directory exists
    os.makedirs('data', exist_ok=True)
    
    # Run processing
    process_music_data()
    
    # Run table setup instead of loading mock history
    setup_auxiliary_tables()
