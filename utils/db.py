import sqlite3
import os

DB_PATH = 'music.db'

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def get_readonly_db_connection():
    conn = sqlite3.connect(f'file:{DB_PATH}?mode=ro&immutable=1', uri=True)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA temp_store=MEMORY')
    return conn

def normalize_username(username: str) -> str:
    if username and username.startswith('U') and username[1:].isdigit():
        return f"U{int(username[1:]):05d}"
    return username
