import os
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware

# Import modular routers
from routers import auth
from routers.user import recommend, history, favorites, blend, journey, follows, playlists, liked_playlists
from routers.admin import stats, galaxy, songs, country

app = FastAPI(
    title="GrindMusic API",
    description="Hệ thống gợi ý nhạc dựa trên phân cụm K-Means",
    version="1.0.0"
)

# Gzip compression for all responses >= 1KB (giảm /api/galaxy từ ~15MB → ~3MB)
app.add_middleware(GZipMiddleware, minimum_size=1024)


# Configure templates & static
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
templates = Jinja2Templates(directory=os.path.join(BASE_DIR, "templates"))
app.mount("/static", StaticFiles(directory=os.path.join(BASE_DIR, "static")), name="static")

# Include modular routes
app.include_router(auth.router)
app.include_router(recommend.router)
app.include_router(history.router)
app.include_router(favorites.router)
app.include_router(blend.router)
app.include_router(journey.router)
app.include_router(follows.router)
app.include_router(playlists.router)
app.include_router(liked_playlists.router)
app.include_router(stats.router)
app.include_router(galaxy.router)
app.include_router(songs.router)
app.include_router(country.router)

# Page Rendering Routes
@app.get("/", response_class=HTMLResponse)
async def landing_page(request: Request):
    """ Trang chào mừng chọn vai trò """
    return templates.TemplateResponse(request=request, name="landing.html")

@app.get("/app", response_class=HTMLResponse)
async def user_app(request: Request):
    """ Giao diện chính người dùng """
    return templates.TemplateResponse(request=request, name="index.html")

@app.get("/admin", response_class=HTMLResponse)
async def admin_dashboard(request: Request):
    """ Giao diện quản trị """
    return templates.TemplateResponse(request=request, name="admin.html")

if __name__ == "__main__":
    import uvicorn
    print("Starting server at http://127.0.0.1:8000")
    print("Docs available at http://127.0.0.1:8000/docs")
    uvicorn.run(app, host="0.0.0.0", port=8000)
