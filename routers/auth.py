from fastapi import APIRouter
from pydantic import BaseModel
from utils.db import get_db_connection, normalize_username

router = APIRouter(prefix="/api/auth", tags=["Auth"])

class LoginRequest(BaseModel):
    username: str

@router.post("")
def login(req: LoginRequest):
    username = normalize_username(req.username)
    conn = get_db_connection()
    conn.execute('CREATE TABLE IF NOT EXISTS users (username TEXT PRIMARY KEY)')
    user = conn.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()
    if not user:
        conn.execute('INSERT INTO users (username) VALUES (?)', (username,))
        conn.commit()
    conn.close()
    return {"username": username}
