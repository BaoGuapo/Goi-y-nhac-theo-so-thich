// Global Application States
let currentUser = localStorage.getItem('grind_username');
let currentTrack = { track_name: 'Blinding Lights', artists: 'The Weeknd' };
let isFavorite = false;
let userDriftChartInstance = null;
window.followedArtists = [];
window.likedSongsCount = 0;
window.userFavorites = [];
window.likedPlaylists = []; // [{playlist_id, playlist_name}]
window.currentCuratedId = null;
window.currentCuratedName = null;


// Player States
let isPlaying = false;
let trackDuration = 210; 
let trackElapsed = 0;
let playTimer = null;
let shuffleActive = false;
let repeatActive = false;
let connectActive = false;
let currentSongList = []; 
let currentSongIndex = -1;
let recentSongsList = []; 
let currentSectionSongs = []; 

// Mock Your Library Data (15+ items: Playlists, Artists, Albums, Podcasts)
const libraryItemsData = [
    {
        id: 'liked-songs',
        type: 'playlist',
        title: 'Liked Songs',
        subtitle: 'Playlist • 0 songs',
        img: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=100&h=100&fit=crop',
        pinned: true,
        targetView: 'favorites'
    },
    {
        id: 'recent-history',
        type: 'playlist',
        title: 'Recently Played',
        subtitle: 'Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=100&h=100&fit=crop',
        pinned: true,
        targetView: 'history'
    },
    {
        id: 'duo-blend',
        type: 'playlist',
        title: 'Duo Blend Mix',
        subtitle: 'Blend • 👥 2 people',
        img: 'https://images.unsplash.com/photo-1526218626217-dc65a29bb444?w=100&h=100&fit=crop',
        pinned: true,
        targetView: 'blend'
    },

    {
        id: 'artist-playlist-weeknd',
        type: 'artist_playlist',
        title: 'The Weeknd',
        subtitle: 'Artist Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=100&h=100&fit=crop',
        pinned: false,
        artistName: 'The Weeknd'
    },
    {
        id: 'artist-playlist-billie',
        type: 'artist_playlist',
        title: 'Billie Eilish',
        subtitle: 'Artist Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&h=100&fit=crop',
        pinned: false,
        artistName: 'Billie Eilish'
    },
    {
        id: 'playlist-chill',
        type: 'playlist',
        title: 'Chill Vibes Only',
        subtitle: 'Playlist • Spotify',
        img: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?w=100&h=100&fit=crop',
        pinned: false
    },
    {
        id: 'artist-playlist-daftpunk',
        type: 'artist_playlist',
        title: 'Daft Punk',
        subtitle: 'Artist Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=100&h=100&fit=crop',
        pinned: false,
        artistName: 'Daft Punk'
    },
    {
        id: 'playlist-focus',
        type: 'playlist',
        title: 'Deep Focus',
        subtitle: 'Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1483478550801-ceba5fe5043a?w=100&h=100&fit=crop',
        pinned: false
    },
    {
        id: 'artist-playlist-dualipa',
        type: 'artist_playlist',
        title: 'Dua Lipa',
        subtitle: 'Artist Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1487180142328-0c4e37023af5?w=100&h=100&fit=crop',
        pinned: false,
        artistName: 'Dua Lipa'
    },
    {
        id: 'playlist-workout',
        type: 'playlist',
        title: 'Beast Mode Workout',
        subtitle: 'Playlist • GymRadio',
        img: 'https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=100&h=100&fit=crop',
        pinned: false
    },
    {
        id: 'podcast-vietsucc',
        type: 'podcast',
        title: 'Vietcetera Podcast',
        subtitle: 'Podcast • Vietcetera',
        img: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=100&h=100&fit=crop',
        pinned: false
    }
];

// Initialize application components
async function init() {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        const loginInput = document.getElementById('login-username');
        if (loginInput) loginInput.focus();
        // Show unauth UI
        const unauthBtns = document.getElementById('unauth-buttons');
        const authBtns = document.getElementById('auth-buttons');
        const signupBanner = document.getElementById('signup-banner');
        if (unauthBtns) unauthBtns.classList.remove('hidden');
        if (authBtns) authBtns.classList.add('hidden');
        if (signupBanner) signupBanner.style.display = '';
    } else {
        completeLogin(currentUser);
    }

    setupSidebarResize();
    setupProgressSlider();
    setupVolumeSlider();
    setupLibrarySearch();
    renderLibrary();
}

function setupSidebarResize() {
    const handle = document.getElementById('resize-handle');
    const container = document.getElementById('app-container') || document.getElementById('sidebar');
    if (!handle || !container) return; // Skip if elements don't exist in new layout

    let isResizing = false;

    handle.addEventListener('mousedown', (e) => {
        isResizing = true;
        document.body.style.cursor = 'col-resize';
        document.addEventListener('mousemove', resize);
        document.addEventListener('mouseup', stopResize);
    });

    function resize(e) {
        if (!isResizing) return;
        let offset = e.clientX;
        if(offset < 280) offset = 280;
        if(offset > 420) offset = 420;
        container.style.setProperty('--sidebar-width', `${offset}px`);
    }

    function stopResize() {
        isResizing = false;
        document.body.style.cursor = 'default';
        document.removeEventListener('mousemove', resize);
        document.removeEventListener('mouseup', stopResize);
    }
}

async function performLogin() {
    const username = document.getElementById('login-username').value.trim();
    if(!username) return;
    const res = await fetch('/api/auth', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({username})
    });
    const data = await res.json();
    completeLogin(data.username);
}

function completeLogin(username) {
    currentUser = username;
    localStorage.setItem('grind_username', username);
    document.getElementById('login-overlay').classList.add('hidden');
    
    // Toggle auth UI
    const unauthBtns = document.getElementById('unauth-buttons');
    const authBtns = document.getElementById('auth-buttons');
    const signupBanner = document.getElementById('signup-banner');
    if (unauthBtns) unauthBtns.classList.add('hidden');
    if (authBtns) authBtns.classList.remove('hidden');
    if (signupBanner) signupBanner.style.display = 'none';
    
    const headerUsername = document.getElementById('header-username');
    if (headerUsername) headerUsername.innerText = username;
    const headerAvatar = document.getElementById('header-avatar');
    if (headerAvatar) headerAvatar.src = `https://api.dicebear.com/7.x/notionists/svg?seed=${username}`;
    
    const blendUser1 = document.getElementById('blend-user1');
    if (blendUser1) blendUser1.value = username;
    
    // Core loaders
    loadMadeForYou();
    loadRecommendations();
    loadTopCharts();
    loadGenres();
    loadHistory();
    loadFavorites();
    loadFollows();
    loadLikedPlaylists();
    if (typeof checkFavoriteStatus === 'function') {
        checkFavoriteStatus('Blinding Lights', 'The Weeknd');
    }
    loadRecentGrid();
    loadFeaturedVibe();
    loadCuratedPlaylists();
    setGreeting();
    setupGradientBackground();
    setupHeaderScroll();
}

function logout() {
    localStorage.removeItem('grind_username');
    location.reload();
}

function setGreeting() {
    const greetingEl = document.getElementById('greeting-title');
    if (greetingEl) {
        const hours = new Date().getHours();
        let greeting = "Good evening 🌌";
        if (hours < 12) {
            greeting = "Good morning ☀️";
        } else if (hours < 18) {
            greeting = "Good afternoon ☕";
        }
        greetingEl.innerText = greeting;
    }
}

function setupGradientBackground() {
    const container = document.getElementById('hero-gradient-container');
    if (container) {
        const gradientColors = ['#4527a0', '#1e3222', '#1c3d5a', '#5f0f40', '#0f4c5c', '#3f37c9', '#5c3d2e'];
        const randomColor = gradientColors[Math.floor(Math.random() * gradientColors.length)];
        container.style.backgroundImage = `linear-gradient(to bottom, ${randomColor}80, #121212)`;
    }
}

function setupHeaderScroll() {
    const mainView = document.getElementById('main-view');
    const header = document.querySelector('#main-header') || document.querySelector('#home-filters');
    if (!mainView || !header) return;
    if (mainView && header) {
        mainView.addEventListener('scroll', () => {
            const scrollTop = mainView.scrollTop;
            const opacity = Math.min(0.95, scrollTop / 120);
            header.style.backgroundColor = `rgba(18, 18, 18, ${opacity})`;
            if (scrollTop > 50) {
                header.style.borderBottom = '1px solid rgba(255, 255, 255, 0.05)';
            } else {
                header.style.borderBottom = 'none';
            }
        });
    }
}

// Load 6 horizontal cards for Recent Grid
async function loadRecentGrid() {
    try {
        const res = await fetch('/top?limit=6');
        const songs = await res.json();
        recentSongsList = songs; 
        const container = document.getElementById('recent-grid');
        if (!container || songs.length === 0) return;
        
        container.innerHTML = songs.map((song, idx) => {
            const imgUrl = `https://picsum.photos/seed/recent-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
            
            return `
                <div class="recent-card flex items-center bg-[#2a2a2a]/60 hover:bg-[#3e3e3e] focus-visible:bg-[#3e3e3e] focus-visible:outline-none rounded-[4px] overflow-hidden relative cursor-pointer group transition-all duration-300 h-16 select-none"
                     tabindex="0"
                     onclick="playSongFromRecent(${idx})"
                     onkeydown="handleCardKeydown(event, () => playSongFromRecent(${idx}))">
                    <img src="${imgUrl}" class="w-16 h-16 object-cover flex-shrink-0" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    <div class="flex-1 px-4 min-w-0 pr-16 flex items-center h-full">
                        <span class="text-[16px] font-bold text-white truncate block">${song.track_name}</span>
                    </div>
                    <div class="play-btn-overlay absolute right-4 opacity-0 scale-90 transition-all duration-300 ease-out z-10">
                        <div class="w-10 h-10 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 active:scale-95 rounded-full flex items-center justify-center shadow-lg transition-transform">
                            <svg class="w-5 h-5 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    } catch(e) {
        console.error("Error loading recent grid:", e);
    }
}

// Load cluster 2 songs for Shelf 3 (Góc Chill Chọn Lọc)
async function loadFeaturedVibe() {
    try {
        const res = await fetch('/cluster/2/songs?limit=6');
        const data = await res.json();
        const grid = document.getElementById('featured-vibe-grid');
        if (grid) {
            grid.innerHTML = data.map(song => {
                const imgUrl = `https://picsum.photos/seed/vibe-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
                return generateCard(song, imgUrl);
            }).join('');
        }
    } catch(e) {
        console.error("Error loading featured vibe:", e);
    }
}

async function loadMadeForYou() {
    try {
        const grid = document.getElementById('made-for-you-grid');
        if (!grid) return;

        const res = await fetch(`/made-for-you/${currentUser}?limit=6`);
        if (!res.ok) return;
        const data = await res.json();
        const songs = data.songs || [];

        grid.innerHTML = songs.map(song => {
            const imgUrl = `https://picsum.photos/seed/made-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
            return generateCard(song, imgUrl);
        }).join('');
    } catch(e) {
        console.error("Error loading made for you:", e);
    }
}

async function loadRecommendations() {
    try {
        const res = await fetch(`/recommend/${currentUser}`);
        if(res.ok) {
            const data = await res.json();
            const grid = document.getElementById('recommendation-grid');
            if (grid) {
                grid.innerHTML = data.recommendations.map(song => {
                    const imgUrl = `https://picsum.photos/seed/rec-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
                    return generateCard(song, imgUrl);
                }).join('');
            }
        } else {
            // Fallback to top charts if new user has no history
            const resTop = await fetch('/top?limit=6');
            const dataTop = await resTop.json();
            const grid = document.getElementById('recommendation-grid');
            if (grid) {
                grid.innerHTML = dataTop.map(song => {
                    const imgUrl = `https://picsum.photos/seed/rec-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
                    return generateCard(song, imgUrl);
                }).join('');
            }
        }
    } catch(e) {
        console.error("Error loading recommendations:", e);
    }
}

async function loadTopCharts() {
    try {
        const res = await fetch('/trending?limit=6');
        if (res.ok) {
            const data = await res.json();
            const grid = document.getElementById('top-charts-grid');
            if (grid) {
                grid.innerHTML = data.map(song => {
                    const imgUrl = `https://picsum.photos/seed/chart-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
                    return generateCard(song, imgUrl);
                }).join('');
            }
        }
    } catch(e) {
        console.error("Error loading top charts:", e);
    }
}

async function loadGenres() {
    try {
        const res = await fetch('/genres');
        if (res.ok) {
            const data = await res.json();
            window.dynamicGenres = data;
            renderLibrary();
        }
    } catch(e) {
        console.error("Error loading genres:", e);
    }
}

async function loadFollows() {
    if (!currentUser) return;
    try {
        const res = await fetch(`/api/follows/${currentUser}`);
        if (res.ok) {
            window.followedArtists = await res.json();
            renderLibrary();
            if (typeof updateFollowButtonUI === 'function') {
                updateFollowButtonUI();
            }
        }
    } catch(e) {
        console.error("Error loading follows:", e);
    }
}

// ---- Curated Playlists (KMeans) ----
let currentPlaylistSongs = [];

async function loadCuratedPlaylists() {
    try {
        const res = await fetch('/api/playlists/curated');
        if (!res.ok) return;
        const playlists = await res.json();
        const grid = document.getElementById('curated-playlists-grid');
        if (!grid) return;

        grid.innerHTML = playlists.map(pl => {
            const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(pl.cover_seed)}/400/400`;
            const idEscaped = pl.id.replace(/'/g, "\\'");
            return `
                <div class="spotify-card p-4 rounded-md cursor-pointer group relative transition-colors duration-200 hover:bg-[#282828]"
                     onclick="openCuratedPlaylist('${idEscaped}')">
                    <div class="aspect-square rounded-md mb-4 overflow-hidden relative shadow-lg" style="background-color: ${pl.color}">
                        <img src="${imgUrl}" class="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" loading="lazy" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        <div class="play-btn-overlay absolute bottom-2 right-2 translate-y-2 opacity-0 transition-all duration-200 ease-out z-10">
                            <div class="w-12 h-12 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 rounded-full flex items-center justify-center shadow-lg transition-transform">
                                <svg class="w-5 h-5 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            </div>
                        </div>
                    </div>
                    <h4 class="font-bold text-white truncate text-[15px] mb-1">${pl.name}</h4>
                    <p class="text-[13px] text-[#b3b3b3] line-clamp-2" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${pl.description}</p>
                </div>
            `;
        }).join('');
    } catch(e) {
        console.error("Error loading curated playlists:", e);
    }
}

async function openCuratedPlaylist(playlistId, addToHistory = true) {
    if (addToHistory && typeof executeViewSwitch === 'function') {
        executeViewSwitch({ view: 'playlist', detail: { type: 'curated', playlistId } }, true);
        return;
    }
    // Switch to playlist view
    switchView('playlist');
    
    // Track current curated playlist
    window.currentOpenPlaylistId = null;
    window.currentCuratedId = playlistId;
    
    // Hide delete button (curated playlists can't be deleted)
    const deleteBtn = document.getElementById('playlist-detail-delete-btn');
    if (deleteBtn) deleteBtn.classList.add('hidden');
    
    // Show the like button (hidden for user playlists)
    const likeBtn = document.getElementById('playlist-detail-like-btn');
    if (likeBtn) likeBtn.classList.remove('hidden');

    // Show loading state
    const songsContainer = document.getElementById('playlist-detail-songs');
    if (songsContainer) songsContainer.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-sm">Loading playlist...</div>';

    try {
        const res = await fetch(`/api/playlists/curated/${playlistId}`);
        if (!res.ok) return;
        const data = await res.json();
        
        // Store name for toggle
        window.currentCuratedName = data.name;

        // Update header
        const headerEl = document.getElementById('playlist-detail-header');
        if (headerEl) headerEl.style.background = `linear-gradient(to bottom, ${data.color}, #121212)`;

        const titleEl = document.getElementById('playlist-detail-title');
        if (titleEl) titleEl.innerText = data.name;

        const descEl = document.getElementById('playlist-detail-desc');
        if (descEl) descEl.innerText = data.description;

        const countEl = document.getElementById('playlist-detail-count');
        if (countEl) countEl.innerText = `${data.songs.length} songs`;

        // Cover image from first song
        const coverEl = document.getElementById('playlist-detail-cover');
        if (coverEl && data.songs.length > 0) {
            coverEl.src = `https://picsum.photos/seed/${encodeURIComponent(data.songs[0].track_name.replace(/\s/g, ''))}/400/400`;
        }

        // Store songs for playback
        currentPlaylistSongs = data.songs;
        currentSectionSongs = data.songs;

        // Render track rows
        if (songsContainer && typeof generateTrackRow === 'function') {
            songsContainer.innerHTML = data.songs.map((song, i) => generateTrackRow(song, i)).join('');
        }
        
        // Update like button state
        updatePlaylistLikeBtn();
    } catch(e) {
        console.error("Error opening curated playlist:", e);
    }
}

function playAllPlaylistSongs() {
    if (currentPlaylistSongs.length > 0) {
        currentSectionSongs = currentPlaylistSongs;
        const song = currentPlaylistSongs[0];
        const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g, ''))}/400/400`;
        if (typeof playSongFromSection === 'function') {
            playSongFromSection(song.track_name, song.artists, imgUrl);
        } else if (typeof playSong === 'function') {
            playSong(song.track_name, song.artists, imgUrl);
        }
    }
}

// ---- Liked Playlists ----

async function loadLikedPlaylists() {
    if (!currentUser) return;
    try {
        const res = await fetch(`/api/liked-playlists/${currentUser}`);
        if (!res.ok) return;
        window.likedPlaylists = await res.json();
        updatePlaylistLikeBtn();
        renderLikedPlaylistsInLibrary();
    } catch(e) {
        console.warn('loadLikedPlaylists error:', e);
    }
}

function updatePlaylistLikeBtn() {
    const btn = document.getElementById('playlist-detail-like-btn');
    if (!btn || !window.currentCuratedId) return;
    
    const isLiked = window.likedPlaylists.some(p => p.playlist_id === window.currentCuratedId);
    if (isLiked) {
        btn.innerHTML = `<svg class="w-8 h-8 fill-current text-[#1ed760]" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
        btn.classList.add('text-[#1ed760]');
        btn.classList.remove('text-[#b3b3b3]');
    } else {
        btn.innerHTML = `<svg class="w-8 h-8 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/></svg>`;
        btn.classList.remove('text-[#1ed760]');
        btn.classList.add('text-[#b3b3b3]');
    }
}

async function toggleLikedPlaylist() {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    if (!window.currentCuratedId) return;
    
    try {
        const res = await fetch(`/api/liked-playlists/${currentUser}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                playlist_id: window.currentCuratedId,
                playlist_name: window.currentCuratedName || window.currentCuratedId
            })
        });
        if (!res.ok) return;
        await loadLikedPlaylists();
    } catch(e) {
        console.error('toggleLikedPlaylist error:', e);
    }
}

function renderLikedPlaylistsInLibrary() {
    // Re-render the library if it's currently visible to show updated liked playlists
    const libraryView = document.getElementById('view-library');
    if (libraryView && libraryView.classList.contains('active') && typeof loadLibraryView === 'function') {
        loadLibraryView();
    }
}

// Bind load hooks
window.onload = init;

window.toggleFavorite = async function(title, artist) {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    try {
        const res = await fetch(`/api/favorites/${currentUser}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({track_name: title, artists: artist})
        });
        const result = await res.json();
        
        // If the currently playing song was toggled, update player bar icon
        if (typeof currentTrack !== 'undefined' && currentTrack && currentTrack.track_name === title && currentTrack.artists === artist) {
            if (typeof isFavorite !== 'undefined') {
                isFavorite = result.status === 'added';
            }
            if (typeof updateFavoriteBtnUI === 'function') {
                updateFavoriteBtnUI();
            }
        }
        
        // Always refresh global favorites state & sidebar count
        if (typeof loadFavorites === 'function') {
            await loadFavorites();
        }
        
        // Re-render views if necessary to update hearts
        const activeView = document.querySelector('.view-section.active');
        if (activeView) {
            // view-favorites is already re-rendered by loadFavorites()
            if (activeView.id === 'view-library' && typeof renderLibrarySongs === 'function') renderLibrarySongs();
            else if (activeView.id === 'view-history' && typeof loadHistory === 'function') loadHistory();
            else if (activeView.id === 'view-playlist' && typeof openCuratedPlaylist === 'function' && window.currentCuratedId) openCuratedPlaylist(window.currentCuratedId, false);
            else if (activeView.id === 'view-playlist' && typeof openCustomPlaylist === 'function' && window.currentOpenPlaylistId) openCustomPlaylist(window.currentOpenPlaylistId, false);
            else if (activeView.id === 'view-playlist' && Array.isArray(currentPlaylistSongs)) {
                const songsContainer = document.getElementById('playlist-detail-songs');
                if (songsContainer && typeof generateTrackRow === 'function') {
                    songsContainer.innerHTML = currentPlaylistSongs.map((song, i) => generateTrackRow(song, i)).join('');
                }
            }
            else if (activeView.id === 'view-cluster' && typeof renderClusterView === 'function') renderClusterView(window.currentClusterTitle, window.currentClusterSongs);
        }
    } catch(e) {
        console.error("Error toggling favorite:", e);
    }
};

window.fuzzyMatch = function(query, text) {
    if (!query) return true;
    if (!text) return false;
    query = query.toLowerCase().trim();
    text = text.toLowerCase().trim();
    if (text.includes(query)) return true;

    // Subsequence match
    let i = 0;
    for (let j = 0; j < text.length && i < query.length; j++) {
        if (query[i] === text[j]) i++;
    }
    if (i === query.length) return true;

    // Levenshtein distance for words
    const getDistance = (a, b) => {
        if (!a.length) return b.length;
        if (!b.length) return a.length;
        let prev = Array.from({length: a.length + 1}, (_, i) => i);
        let curr = new Array(a.length + 1);
        for (let i = 0; i < b.length; i++) {
            curr[0] = i + 1;
            for (let j = 0; j < a.length; j++) {
                if (b[i] === a[j]) curr[j + 1] = prev[j];
                else curr[j + 1] = Math.min(curr[j], prev[j + 1], prev[j]) + 1;
            }
            let temp = prev; prev = curr; curr = temp;
        }
        return prev[a.length];
    };

    const words = text.split(/[\s\-]+/);
    const maxTypos = query.length <= 4 ? 1 : 2;
    for (const word of words) {
        if (getDistance(query, word) <= maxTypos) return true;
        if (word.length >= query.length) {
            if (getDistance(query, word.substring(0, query.length)) <= maxTypos) return true;
        }
    }
    return false;
};
