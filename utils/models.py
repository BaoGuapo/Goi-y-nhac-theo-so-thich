import os
import joblib

SCALER = None
KMEANS_MODEL = None
PCA_MODEL = None

FEATURES = [
    'danceability', 'energy', 'loudness', 'speechiness', 'acousticness', 
    'instrumentalness', 'liveness', 'valence', 'tempo', 'popularity'
]

# Get root directory path to ensure models are found regardless of where python is executed
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

scaler_path = os.path.join(ROOT_DIR, 'models', 'scaler.pkl')
kmeans_path = os.path.join(ROOT_DIR, 'models', 'kmeans.pkl')
pca_path = os.path.join(ROOT_DIR, 'models', 'pca.pkl')

if os.path.exists(scaler_path):
    try:
        SCALER = joblib.load(scaler_path)
    except Exception as e:
        print("Error loading scaler.pkl:", e)

if os.path.exists(kmeans_path):
    try:
        KMEANS_MODEL = joblib.load(kmeans_path)
    except Exception as e:
        print("Error loading kmeans.pkl:", e)

if os.path.exists(pca_path):
    try:
        PCA_MODEL = joblib.load(pca_path)
    except Exception as e:
        print("Error loading pca.pkl:", e)
