// Library and Sidebar Functionality
let activeLibFilter = null;
let customPlaylistsLoaded = false;

function renderLibrary() {
    loadCustomPlaylists();
    const container = document.getElementById('library-list-container');
    if (!container) return;
    const searchInput = document.getElementById('sidebar-search');
    const q = searchInput ? searchInput.value.toLowerCase().trim() : "";
    
    let items = [...libraryItemsData];
    
    // Hide admin dashboard for non-admins
    if (!currentUser || currentUser.toLowerCase() !== 'admin') {
        items = items.filter(item => item.id !== 'admin-dashboard-link');
    }
    
    // Update liked songs count dynamically
    const likedSongsItem = items.find(item => item.id === 'liked-songs');
    if (likedSongsItem) {
        likedSongsItem.subtitle = `Playlist • ${window.likedSongsCount || 0} songs`;
    }

    // Add followed artists dynamically
    if (window.followedArtists && window.followedArtists.length > 0) {
        window.followedArtists.forEach(artistName => {
            if (!items.some(item => (item.type === 'artist' || item.type === 'artist_playlist') && item.title.toLowerCase() === artistName.toLowerCase())) {
                items.push({
                    id: `followed-artist-playlist-${encodeURIComponent(artistName)}`,
                    type: 'artist_playlist',
                    title: artistName,
                    subtitle: 'Artist Playlist • Following',
                    img: `https://picsum.photos/seed/${encodeURIComponent(artistName.replace(/\s/g,''))}/100/100`,
                    artistName: artistName
                });
            }
        });
    }

    // Update follow subtitle for mock artists
    items.forEach(item => {
        if (item.type === 'artist' && window.followedArtists && window.followedArtists.includes(item.title)) {
            item.subtitle = 'Artist • Following';
        }
    });
    
    // Add dynamically loaded genres if available
    if (window.dynamicGenres && window.dynamicGenres.length > 0) {
        window.dynamicGenres.forEach(g => {
            const emoji = g.name.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\p{Emoji}/gu)?.[0] || "🎵";
            items.push({
                id: `genre-${g.id}`,
                type: 'playlist',
                title: g.name,
                subtitle: 'Vibe Playlist • GrindMusic',
                img: `https://picsum.photos/seed/genre-${g.id}/100/100`,
                clusterId: g.id,
                emoji: emoji
            });
        });
    }

    // Toggle create playlist banner visibility
    const hasCustomPlaylists = items.some(item => item.isCustom || (item.id && String(item.id).startsWith('custom-playlist-')));
    const banner = document.getElementById('sidebar-create-playlist-banner');
    if (banner) {
        if (hasCustomPlaylists) {
            banner.style.display = 'none';
        } else {
            banner.style.display = 'block';
        }
    }

    // Apply filter pill
    if (activeLibFilter) {
        items = items.filter(item => item.type === activeLibFilter);
    }
    
    // Apply search query
    if (q.length > 0) {
        items = items.filter(item => 
            fuzzyMatch(q, item.title) || 
            fuzzyMatch(q, item.subtitle)
        );
    }

    // Sort: pinned first, then by title
    items.sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return a.title.localeCompare(b.title);
    });

    container.innerHTML = items.map(item => {
        const isArtist = item.type === 'artist';
        const imgClass = isArtist ? 'rounded-full' : 'rounded-[4px]';
        
        let pinIndicator = '';
        if (item.pinned) {
            pinIndicator = `
                <svg class="w-3.5 h-3.5 text-[#1ed760] fill-current shrink-0" viewBox="0 0 24 24">
                    <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z"/>
                </svg>
            `;
        }

        let clickHandler = '';
        if (item.isCustom || (item.id && String(item.id).startsWith('custom-playlist-'))) {
            clickHandler = `openCustomPlaylist('${item.id}')`;
        } else if (item.curatedId) {
            clickHandler = `openCuratedPlaylist('${item.curatedId.replace(/'/g, "\\'")}')`;
        } else if (item.targetView) {
            clickHandler = `switchView('${item.targetView}')`;
        } else if (item.targetUrl) {
            clickHandler = `window.location.href='${item.targetUrl}'`;
        } else if (item.clusterId !== undefined) {
            clickHandler = `showVibe(${item.clusterId}, '${item.title.replace(/'/g, "\\'")}', '${item.emoji}')`;
        } else if (item.type === 'artist_playlist') {
            clickHandler = `openArtistPlaylist('${(item.artistName || item.title).replace(/'/g, "\\'")}', '${item.img}', '${item.title.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'album') {
            clickHandler = `openMockDetail('${item.title.replace(/'/g, "\\'")}', '${item.type}', '${item.img}', '${item.subtitle.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'artist') {
            clickHandler = `exploreArtist('${item.title.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'playlist') {
            clickHandler = `openMockDetail('${item.title.replace(/'/g, "\\'")}', '${item.type}', '${item.img}', '${item.subtitle.replace(/'/g, "\\'")}')`;
        } else {
            clickHandler = `playMockList('${item.title.replace(/'/g, "\\'")}', '${item.type}')`;
        }

        return `
            <div onclick="${clickHandler}" class="flex items-center gap-3 p-2 rounded-md hover:bg-[#1a1a1a] cursor-pointer transition-colors duration-150 select-none">
                <img src="${item.img}" class="w-12 h-12 object-cover ${imgClass} shadow-md shrink-0" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                <div class="min-w-0 flex-1 flex flex-col justify-center">
                    <span class="text-sm font-bold text-white truncate">${item.title}</span>
                    <div class="flex items-center gap-1.5 mt-1 text-[11.5px] text-[#b3b3b3] font-medium">
                        ${pinIndicator}
                        <span class="truncate">${item.subtitle}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function toggleLibFilter(type, btnEl) {
    if (activeLibFilter === type) {
        activeLibFilter = null;
        btnEl.classList.remove('bg-white', 'text-black');
        btnEl.classList.add('bg-[#232323]', 'text-white', 'hover:bg-[#2a2a2a]');
    } else {
        activeLibFilter = type;
        document.querySelectorAll('.filter-pill-btn').forEach(btn => {
            btn.classList.remove('bg-white', 'text-black');
            btn.classList.add('bg-[#232323]', 'text-white', 'hover:bg-[#2a2a2a]');
        });
        btnEl.classList.add('bg-white', 'text-black');
        btnEl.classList.remove('bg-[#232323]', 'text-white', 'hover:bg-[#2a2a2a]');
    }
    renderLibrary();
}

function setupLibrarySearch() {
    // Disabled sidebar search functionality as it was removed from UI
}

async function playMockList(title, type) {
    const res = await fetch('/top?limit=10');
    if (res.ok) {
        const data = await res.json();
        if(data && data.length > 0) {
            currentSectionSongs = data;
            const song = data[Math.floor(Math.random() * data.length)];
            const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
            playSong(song.track_name, song.artists, imgUrl);
        }
    }
}

function loadCustomPlaylists() {
    if (customPlaylistsLoaded || !currentUser) return;
    try {
        const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
        if (stored) {
            const playlists = JSON.parse(stored);
            playlists.forEach(pl => {
                if (!libraryItemsData.some(item => item.id === pl.id)) {
                    libraryItemsData.push(pl);
                }
            });
        }
        customPlaylistsLoaded = true;
    } catch(e) {
        console.error("Error loading custom playlists:", e);
    }
}

function createPlaylist() {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    showCustomPrompt("Enter your new playlist name:", "My Playlist #1", (playlistName) => {
        if (!playlistName || !playlistName.trim()) return;
        
        const newPlaylist = {
            id: `custom-playlist-${Date.now()}`,
            type: 'playlist',
            title: playlistName.trim(),
            subtitle: 'Playlist • Yours',
            img: `https://picsum.photos/seed/playlist-${Date.now()}/100/100`,
            pinned: false,
            isCustom: true,
            songs: []
        };
        
        libraryItemsData.push(newPlaylist);
        
        try {
            const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
            let playlists = stored ? JSON.parse(stored) : [];
            playlists.push(newPlaylist);
            localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
        } catch(e) {
            console.error("Error saving playlist:", e);
        }
        
        renderLibrary();
        if (typeof loadLibraryView === 'function') {
            loadLibraryView();
        }
        if (typeof openCustomPlaylist === 'function') {
            openCustomPlaylist(newPlaylist.id);
        }
    });
}
