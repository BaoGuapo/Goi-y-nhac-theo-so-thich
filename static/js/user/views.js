// Navigation and Views Setup
let viewHistory = [{ view: 'home' }];
let viewHistoryIndex = 0;

function switchView(viewName, addToHistory = true) {
    executeViewSwitch({ view: viewName }, addToHistory);
}

function sameViewState(a, b) {
    return JSON.stringify(a || {}) === JSON.stringify(b || {});
}

function pushViewState(state) {
    if (sameViewState(viewHistory[viewHistoryIndex], state)) {
        updateHistoryArrows();
        return;
    }
    viewHistory = viewHistory.slice(0, viewHistoryIndex + 1);
    viewHistory.push(state);
    viewHistoryIndex = viewHistory.length - 1;
    updateHistoryArrows();
}

function executeViewSwitch(state, addToHistory = true) {
    const viewName = state.view;
    document.querySelectorAll('.view-section').forEach(el => el.classList.remove('active'));
    
    const targetView = document.getElementById(`view-${viewName}`);
    if(targetView) targetView.classList.add('active');
    
    // Manage active navigation link highlights
    document.querySelectorAll('.sidebar-nav-link').forEach(el => {
        el.classList.remove('text-white', 'active');
        el.classList.add('text-[#b3b3b3]');
    });
    
    const activeLink = document.getElementById(`nav-${viewName}`);
    if (activeLink) {
        activeLink.classList.add('text-white', 'active');
        activeLink.classList.remove('text-[#b3b3b3]');
    }

    if (addToHistory) {
        pushViewState(state);
    }

    if (viewName === 'search' && state.query) {
        const input = document.getElementById('global-search-input');
        if (input) input.value = state.query;
        loadSearchResults(state.query, false);
        return;
    }

    if (viewName === 'playlist' && state.detail) {
        const detail = state.detail;
        if (detail.type === 'custom') openCustomPlaylist(detail.playlistId, false);
        if (detail.type === 'curated' && typeof openCuratedPlaylist === 'function') openCuratedPlaylist(detail.playlistId, false);
        if (detail.type === 'artist') openArtistPlaylist(detail.artistName, detail.imgUrl, detail.displayTitle, false);
        if (detail.type === 'mock') openMockDetail(detail.title, detail.itemType, detail.imgUrl, detail.subtitle, false);
        updateHistoryArrows();
        return;
    }

    if(viewName === 'library') loadLibraryView();
    if(viewName === 'favorites') loadFavorites();
    if(viewName === 'history') loadHistory();
    if(viewName === 'journey') loadUserDrift();
    if(viewName === 'blend') {
        const blendUserEl = document.getElementById('blend-user1');
        if (blendUserEl) blendUserEl.value = currentUser || '';
    }

    if(viewName === 'cluster' && state.params) {
        const [clusterId, name, emoji] = state.params;
        loadVibeData(clusterId, name, emoji);
    }
    
    updateHistoryArrows();
}

function updateHistoryArrows() {
    const backBtn = document.getElementById('history-back');
    const forwardBtn = document.getElementById('history-forward');
    if (!backBtn || !forwardBtn) return;
    
    if (viewHistoryIndex > 0) {
        backBtn.classList.remove('opacity-60', 'cursor-not-allowed');
        backBtn.removeAttribute('disabled');
    } else {
        backBtn.classList.add('opacity-60', 'cursor-not-allowed');
        backBtn.setAttribute('disabled', 'true');
    }
    
    if (viewHistoryIndex < viewHistory.length - 1) {
        forwardBtn.classList.remove('opacity-60', 'cursor-not-allowed');
        forwardBtn.removeAttribute('disabled');
    } else {
        forwardBtn.classList.add('opacity-60', 'cursor-not-allowed');
        forwardBtn.setAttribute('disabled', 'true');
    }
}

function navigateBack() {
    if (viewHistoryIndex > 0) {
        viewHistoryIndex--;
        executeViewSwitch(viewHistory[viewHistoryIndex], false);
    }
}

function navigateForward() {
    if (viewHistoryIndex < viewHistory.length - 1) {
        viewHistoryIndex++;
        executeViewSwitch(viewHistory[viewHistoryIndex], false);
    }
}

function generateCard(song, customImgUrl = null) {
    const imgUrl = customImgUrl || `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g,''))}/400/400`;
    const titleEscaped = song.track_name.replace(/'/g, "\\'");
    const artistEscaped = song.artists.replace(/'/g, "\\'");
    return `
        <div class="spotify-card p-4 rounded-md cursor-pointer group relative focus-visible:outline-none focus-visible:bg-[#282828] focus-visible:ring-2 focus-visible:ring-[#1ed760] transition-colors duration-200"
             tabindex="0"
             onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}')"
             onkeydown="handleCardKeydown(event, () => playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}'))">
            <div class="aspect-square rounded mb-4 overflow-hidden relative shadow-md bg-zinc-800">
                <img src="${imgUrl}" class="w-full h-full object-cover" loading="lazy" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                <div class="play-btn-overlay absolute bottom-2 right-2 translate-y-2 opacity-0 transition-all duration-200 ease-out z-10">
                    <div class="w-10 h-10 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 rounded-full flex items-center justify-center shadow-lg transition-transform">
                        <svg class="w-5 h-5 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z"/>
                        </svg>
                    </div>
                </div>
            </div>
            <h4 class="font-bold text-white truncate text-[16px] pt-4 mb-1 hover:underline">${song.track_name}</h4>
            <p class="text-[14px] text-[#b3b3b3] font-medium hover:text-white hover:underline mt-0.5 line-clamp-2" style="display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">${song.artists}</p>
        </div>
    `;
}

function splitArtistCredit(artists) {
    return (artists || '').split(';').map(name => name.trim()).filter(Boolean);
}

function artistCreditHas(artists, artistName) {
    const target = (artistName || '').toLowerCase().trim();
    return splitArtistCredit(artists).some(name => name.toLowerCase() === target);
}


function generateTrackRow(song, index, customImgUrl = null) {
    const imgUrl = customImgUrl || `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
    const titleEscaped = song.track_name.replace(/'/g, "\\'");
    const artistEscaped = song.artists.replace(/'/g, "\\'");
    const album = song.track_name + " (Single)";
    
    const isFav = window.userFavorites && window.userFavorites.some(s => s.track_name === song.track_name && s.artists === song.artists);
    const heartIcon = isFav ? 
        `<svg class="w-4 h-4 fill-current text-[#1ed760]" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>` : 
        `<svg class="w-4 h-4 fill-none stroke-current hover:text-white" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/></svg>`;
    
    return `
        <div class="track-row grid grid-cols-[30px_minmax(200px,1fr)_minmax(150px,1fr)_80px] gap-4 px-4 py-2 rounded-md hover:bg-white/10 group cursor-pointer text-sm text-[#b3b3b3] border border-transparent hover:border-white/5"
             onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}')">
            <div class="flex items-center justify-center relative">
                <span class="track-index font-variant-numeric">${index + 1}</span>
                <span class="track-play-icon hidden absolute">
                    <svg class="w-4 h-4 fill-current text-white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                </span>
            </div>
            <div class="flex items-center gap-3 overflow-hidden">
                <img src="${imgUrl}" class="w-10 h-10 object-cover shrink-0 rounded bg-zinc-800" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                <div class="flex flex-col min-w-0">
                    <span class="text-white font-medium truncate group-hover:underline">${song.track_name}</span>
                    <span class="truncate hover:underline hover:text-white" onclick="event.stopPropagation(); if(window.exploreArtist) exploreArtist('${artistEscaped.split(';')[0].trim()}');">${song.artists}</span>
                </div>
            </div>
            <div class="flex items-center truncate">${album}</div>
            <div class="flex items-center justify-end gap-2">
                <button class="${isFav ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity hover:scale-105" onclick="event.stopPropagation(); if(typeof toggleFavorite === 'function') toggleFavorite('${titleEscaped}', '${artistEscaped}');">
                    ${heartIcon}
                </button>
                <button class="text-[#b3b3b3] hover:text-white opacity-0 group-hover:opacity-100 transition-opacity px-2" onclick="event.stopPropagation(); showAddToPlaylistModal('${titleEscaped}', '${artistEscaped}', '${imgUrl}')" title="More options">
                    <svg class="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M4.5 13.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm15 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm-7.5 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"/></svg>
                </button>
            </div>
        </div>
    `;
}


async function loadFavorites() {
    if (!currentUser) return;
    const res = await fetch(`/api/favorites/${currentUser}`);
    const data = await res.json();
    
    window.userFavorites = data;
    window.likedSongsCount = data.length;
    const sidebarFavEl = document.getElementById('sidebar-fav-count');
    if (sidebarFavEl) {
        sidebarFavEl.innerText = `Playlist • ${data.length} songs`;
    }
    if (typeof renderLibrary === 'function') {
        renderLibrary();
    }

    const favHeaderCountEl = document.getElementById('fav-header-count');
    if (favHeaderCountEl) {
        favHeaderCountEl.innerText = `${data.length} songs`;
    }
    const favHeaderUsernameEl = document.getElementById('fav-header-username');
    if(favHeaderUsernameEl) {
        favHeaderUsernameEl.innerText = currentUser;
    }
    
    const favListEl = document.getElementById('favorites-list');
    if (favListEl) {
        if(data.length === 0){
            favListEl.innerHTML = `<div class="py-10 text-[#b3b3b3] text-center font-bold text-sm">No liked songs yet.</div>`;
        } else {
            currentSectionSongs = data;
            favListEl.innerHTML = data.map((song, i) => generateTrackRow(song, i)).join('');
        }
    }
}

async function loadHistory() {
    const res = await fetch(`/history/${currentUser}`);
    const data = await res.json();
    currentSectionSongs = data;
    document.getElementById('history-container').innerHTML = data.length === 0 ? '<div class="text-[#b3b3b3]">No activity yet.</div>' : data.map(item => {
        const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(item.track_name.replace(/\s/g,''))}/100/100`;
        const playCountBadge = item.play_count > 1 ? `<span class="bg-[#1ed760]/10 text-[#1ed760] text-[10px] px-1.5 py-0.5 rounded font-bold ml-2">${item.play_count} plays</span>` : '';
        return `
        <div class="flex items-center gap-4 group cursor-pointer hover:bg-white/10 p-2 -mx-2 rounded transition-colors" onclick="playSongFromSection('${item.track_name.replace(/'/g, "\\'")}', '${item.artists.replace(/'/g, "\\'")}', '${imgUrl}')">
            <img src="${imgUrl}" class="w-10 h-10 rounded object-cover shadow-md" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
            <div class="flex-1 min-w-0">
                <div class="flex items-center">
                    <div class="text-sm font-bold text-white truncate hover:underline max-w-[180px]" title="${item.track_name}">${item.track_name}</div>
                    ${playCountBadge}
                </div>
                <div class="text-xs text-[#b3b3b3] hover:text-white hover:underline truncate mt-0.5" title="${item.artists}">${item.artists}</div>
            </div>
            <div class="text-[10px] text-[#b3b3b3] whitespace-nowrap font-medium pr-2">${item.played_at?.split(' ')[0] || 'Today'}</div>
        </div>
    `}).join('');
}

function focusSearchInput() {
    switchView('search');
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) {
        searchInput.focus();
        document.getElementById('main-view').scrollTop = 0;
    }
}

// Dynamic Vibe Filtering
async function showVibe(clusterId, name, emoji = "🎵", addToHistory = true) {
    if (addToHistory) {
        executeViewSwitch({ view: 'cluster', params: [clusterId, name, emoji] }, true);
    } else {
        loadVibeData(clusterId, name, emoji);
    }
}

async function loadVibeData(clusterId, name, emoji) {
    const emojiEl = document.getElementById('cluster-emoji');
    if (emojiEl) emojiEl.innerText = emoji;
    const titleEl = document.getElementById('cluster-title');
    if (titleEl) titleEl.innerText = name;
    
    const listEl = document.getElementById('cluster-songs-list');
    if (!listEl) return;
    listEl.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-sm">Loading playlist...</div>';
    
    const res = await fetch(`/cluster/${clusterId}/songs`);
    const data = await res.json();
    
    currentSectionSongs = data;
    listEl.innerHTML = data.map((song, i) => generateTrackRow(song, i)).join('');
}

// Real-time Search Listener & Explore Functions
async function loadSearchResults(query, addToHistory = true) {
    if (addToHistory) {
        pushViewState({ view: 'search', query });
    }
    switchView('search', false); // don't push duplicate search states if already searching
    const topResultContainer = document.getElementById('search-top-result');
    const songsListContainer = document.getElementById('search-songs-list');
    const artistsSection = document.getElementById('search-artists-section');
    const artistsGrid = document.getElementById('search-artists-grid');
    const similarArtistsSection = document.getElementById('search-similar-artists-section');
    const similarArtistsGrid = document.getElementById('search-similar-artists-grid');
    const vibesSection = document.getElementById('search-vibes-section');
    const vibesGrid = document.getElementById('search-vibes-grid');
    const vibesTitle = document.getElementById('search-vibes-title');

    if (!topResultContainer || !songsListContainer) return;

    // Show loading
    topResultContainer.innerHTML = '<div class="animate-pulse text-[#b3b3b3] p-4">Loading...</div>';
    songsListContainer.innerHTML = '<div class="animate-pulse text-[#b3b3b3] p-4">Loading...</div>';
    artistsSection.classList.add('hidden');
    similarArtistsSection.classList.add('hidden');
    vibesSection.classList.add('hidden');

    try {
        const response = await fetch(`/api/search/explore?q=${encodeURIComponent(query)}`);
        const data = await response.json();

        // --- Detect if this is an artist-focused search ---
        const topArtist = data.artists?.[0]?.artists || null;
        const qLower = query.toLowerCase().trim();
        const isArtistSearch = topArtist && (
            topArtist.toLowerCase().includes(qLower) ||
            qLower.includes(topArtist.toLowerCase())
        );

        // 1. Render Top Result
        if (isArtistSearch) {
            // ---- Artist card ----
            const artistName = topArtist;
            const imgUrl = `https://picsum.photos/seed/artist-${encodeURIComponent(artistName.replace(/\s/g,''))}/400/400`;
            const nameEscaped = artistName.replace(/'/g, "\\'");

            topResultContainer.innerHTML = `
                <div class="flex flex-col justify-between h-full w-full cursor-pointer group/top"
                     onclick="exploreArtist('${nameEscaped}')">
                    <img src="${imgUrl}" alt="${artistName}"
                         class="w-24 h-24 object-cover rounded-full shadow-2xl mb-4 ring-4 ring-[#1ed760]/20" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    <div>
                        <h2 class="text-3xl font-bold text-white tracking-tight mb-2 truncate">${artistName}</h2>
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-bold text-white uppercase tracking-wider bg-white/10 px-2.5 py-1 rounded-full">Artist</span>
                        </div>
                    </div>
                    <div class="play-btn-overlay absolute bottom-6 right-6 opacity-0 scale-90 translate-y-2 transition-all duration-300 ease-out z-10 group-hover/top:opacity-100 group-hover/top:scale-100 group-hover/top:translate-y-0">
                        <div class="w-14 h-14 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 rounded-full flex items-center justify-center shadow-xl transition-transform">
                            <svg class="w-6 h-6 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </div>
                    </div>
                </div>
            `;
        } else if (data.tracks && data.tracks.length > 0) {
            // ---- Song card ----
            const topTrack = data.tracks[0];
            const imgUrl = `https://picsum.photos/seed/top-${encodeURIComponent(topTrack.track_name.replace(/\s/g,''))}/200/200`;
            const titleEscaped = topTrack.track_name.replace(/'/g, "\\'");
            const artistEscaped = topTrack.artists.replace(/'/g, "\\'");

            topResultContainer.innerHTML = `
                <div class="flex flex-col justify-between h-full w-full group/top"
                     onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}')">
                    <img src="${imgUrl}" class="w-24 h-24 object-cover rounded-md shadow-lg mb-4" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    <div>
                        <h2 class="text-3xl font-bold text-white tracking-tight mb-2 truncate">${topTrack.track_name}</h2>
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-bold text-[#b3b3b3] uppercase tracking-wider bg-white/10 px-2.5 py-1 rounded-full">Song</span>
                            <span class="text-sm font-semibold text-white hover:underline truncate">${topTrack.artists}</span>
                        </div>
                    </div>
                    <div class="play-btn-overlay absolute bottom-6 right-6 opacity-0 scale-90 translate-y-2 transition-all duration-300 ease-out z-10 group-hover/top:opacity-100 group-hover/top:scale-100 group-hover/top:translate-y-0">
                        <div class="w-14 h-14 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 rounded-full flex items-center justify-center shadow-xl transition-transform">
                            <svg class="w-6 h-6 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </div>
                    </div>
                </div>
            `;
        } else {
            topResultContainer.innerHTML = `<div class="text-[#b3b3b3] p-4 font-semibold text-center w-full">No results found.</div>`;
        }

        // 2. Render Tracks
        // If artist search → filter songs to only those by the top artist
        let tracksToShow = data.tracks || [];
        if (isArtistSearch && topArtist) {
            const filtered = tracksToShow.filter(s => artistCreditHas(s.artists, topArtist));
            if (filtered.length > 0) tracksToShow = filtered;
        }

        if (tracksToShow.length > 0) {
            currentSectionSongs = tracksToShow;
            songsListContainer.innerHTML = tracksToShow.map((song, idx) => {
                const imgUrl = `https://picsum.photos/seed/track-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
                const titleEscaped = song.track_name.replace(/'/g, "\\'");
                const artistEscaped = song.artists.replace(/'/g, "\\'");
                return `
                    <div class="flex items-center justify-between p-2 rounded-md hover:bg-white/5 group/track cursor-pointer transition-all"
                         onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}')">
                        <div class="flex items-center gap-4 min-w-0 flex-1">
                            <div class="relative w-10 h-10 shrink-0">
                                <img src="${imgUrl}" class="w-full h-full object-cover rounded" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                                <div class="absolute inset-0 bg-black/40 opacity-0 group-hover/track:opacity-100 flex items-center justify-center transition-opacity">
                                    <span class="text-xs text-white">▶</span>
                                </div>
                            </div>
                            <div class="min-w-0 flex-1">
                                <span class="text-sm font-bold text-white truncate block hover:underline">${song.track_name}</span>
                                <span class="text-xs text-[#b3b3b3] truncate block mt-0.5 hover:text-white hover:underline">${song.artists}</span>
                            </div>
                        </div>
                        <span class="text-xs text-[#b3b3b3] font-medium pr-2">Popularity: ${song.popularity}</span>
                    </div>
                `;
            }).join('');
        } else {
            songsListContainer.innerHTML = `<div class="text-[#b3b3b3] p-4 text-center font-medium">No songs found.</div>`;
        }

        // 3. Render Artists Matched
        if (data.artists && data.artists.length > 0) {
            artistsSection.classList.remove('hidden');
            artistsGrid.innerHTML = data.artists.map(art => {
                const imgUrl = `https://picsum.photos/seed/artist-${encodeURIComponent(art.artists.replace(/\s/g,''))}/300/300`;
                const nameEscaped = art.artists.replace(/'/g, "\\'");
                return `
                    <div class="spotify-card p-4 rounded-md cursor-pointer group text-center hover:bg-[#282828] transition-colors relative"
                         onclick="exploreArtist('${nameEscaped}')">
                        <div class="aspect-square rounded-full mb-4 overflow-hidden shadow-lg bg-zinc-800 mx-auto max-w-[150px]">
                            <img src="${imgUrl}" class="w-full h-full object-cover" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        </div>
                        <h4 class="font-bold text-white truncate text-sm hover:underline">${art.artists}</h4>
                        <p class="text-xs text-[#b3b3b3] mt-1 font-semibold">Artist</p>
                    </div>
                `;
            }).join('');
        } else {
            artistsSection.classList.add('hidden');
        }

        // 4. Render Similar Artists
        if (data.similar_artists && data.similar_artists.length > 0) {
            similarArtistsSection.classList.remove('hidden');
            similarArtistsGrid.innerHTML = data.similar_artists.map(art => {
                const imgUrl = `https://picsum.photos/seed/artist-${encodeURIComponent(art.artists.replace(/\s/g,''))}/300/300`;
                const nameEscaped = art.artists.replace(/'/g, "\\'");
                return `
                    <div class="spotify-card p-4 rounded-md cursor-pointer group text-center hover:bg-[#282828] transition-colors relative"
                         onclick="exploreArtist('${nameEscaped}')">
                        <div class="aspect-square rounded-full mb-4 overflow-hidden shadow-lg bg-zinc-800 mx-auto max-w-[150px]">
                            <img src="${imgUrl}" class="w-full h-full object-cover" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        </div>
                        <h4 class="font-bold text-white truncate text-sm hover:underline">${art.artists}</h4>
                        <p class="text-xs text-[#b3b3b3] mt-1 font-semibold">Similar Artist</p>
                    </div>
                `;
            }).join('');
        } else {
            similarArtistsSection.classList.add('hidden');
        }

        // 5. Render curated, artist, and vibe playlists
        const curatedPlaylistHtml = (data.playlists || []).map(pl => {
            const nameEscaped = pl.name.replace(/'/g, "\\'");
            const idEscaped = String(pl.id).replace(/'/g, "\\'");
            const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(pl.cover_seed || pl.id)}/300/300`;
            return `
                <div class="spotify-card p-4 rounded-md cursor-pointer group hover:bg-[#282828] transition-colors relative"
                     onclick="openCuratedPlaylist('${idEscaped}')">
                    <div class="aspect-square rounded mb-4 overflow-hidden shadow-md" style="background-color:${pl.color || '#1ed760'}">
                        <img src="${imgUrl}" class="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    </div>
                    <h4 class="font-bold text-white truncate text-sm hover:underline">${pl.name}</h4>
                    <p class="text-xs text-[#b3b3b3] mt-1 font-semibold">${pl.total_songs || 0} songs</p>
                </div>
            `;
        }).join('');

        const artistPlaylistNames = isArtistSearch && topArtist
            ? [topArtist]
            : (data.artists || []).slice(0, 3).map(artist => artist.artists);

        const artistPlaylistHtml = artistPlaylistNames.map(artistName => {
            const nameEscaped = artistName.replace(/'/g, "\\'");
            const imgUrl = `https://picsum.photos/seed/artist-playlist-${encodeURIComponent(artistName.replace(/\s/g,''))}/300/300`;
            return `
                <div class="spotify-card p-4 rounded-md cursor-pointer group hover:bg-[#282828] transition-colors relative"
                     onclick="openArtistPlaylist('${nameEscaped}', '${imgUrl}', '${nameEscaped}')">
                    <div class="aspect-square rounded mb-4 overflow-hidden shadow-md bg-zinc-800">
                        <img src="${imgUrl}" class="w-full h-full object-cover" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    </div>
                    <h4 class="font-bold text-white truncate text-sm hover:underline">${artistName}</h4>
                    <p class="text-xs text-[#b3b3b3] mt-1 font-semibold">Artist Playlist</p>
                </div>
            `;
        }).join('');

        const vibePlaylistHtml = (data.vibe_playlists || []).map(pl => {
            const nameEscaped = pl.name.replace(/'/g, "\\'");
            const imgUrl = `https://picsum.photos/seed/vibe-${pl.id}/300/300`;
            return `
                <div class="spotify-card p-4 rounded-md cursor-pointer group hover:bg-[#282828] transition-colors relative"
                     onclick="showVibe(${pl.id}, '${nameEscaped}', '${pl.emoji}')">
                    <div class="aspect-square rounded mb-4 overflow-hidden shadow-md bg-gradient-to-br from-[#1ed760] to-[#121212] flex items-center justify-center text-4xl text-white">
                        ${pl.emoji}
                    </div>
                    <h4 class="font-bold text-white truncate text-sm hover:underline">${pl.name}</h4>
                    <p class="text-xs text-[#b3b3b3] mt-1 font-semibold">Vibe Playlist</p>
                </div>
            `;
        }).join('');

        if (curatedPlaylistHtml || artistPlaylistHtml || vibePlaylistHtml) {
            vibesSection.classList.remove('hidden');
            if (vibesTitle) vibesTitle.innerText = curatedPlaylistHtml ? 'Matching Playlists' : (artistPlaylistHtml ? 'Artist Playlists' : 'Matching Vibes');
            vibesGrid.innerHTML = curatedPlaylistHtml + artistPlaylistHtml + vibePlaylistHtml;
        } else {
            vibesSection.classList.add('hidden');
        }

    } catch (e) {
        console.error("Error loading search results dashboard:", e);
        topResultContainer.innerHTML = `<div class="text-red-500 p-4">Error loading results.</div>`;
        songsListContainer.innerHTML = `<div class="text-red-500 p-4">Error loading results.</div>`;
    }
}

function exploreArtist(artistName) {
    const input = document.getElementById('global-search-input');
    if (input) input.value = artistName;
    loadSearchResults(artistName);
}

document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('global-search-input');
    if (searchInput) {
        // Debounce / Real-time floating dropdown
        searchInput.addEventListener('input', async (e) => {
            const q = e.target.value.trim();
            const dropdown = document.getElementById('search-dropdown');
            
            if (q.length > 2) {
                dropdown.classList.remove('hidden');
                dropdown.innerHTML = '<div class="p-4 text-sm text-[#b3b3b3] text-center animate-pulse">Searching...</div>';
                
                const response = await fetch(`/api/search/explore?q=${encodeURIComponent(q)}`);
                const searchData = await response.json();
                const playlistResults = searchData.playlists || [];
                const artistResults = searchData.artists || [];
                const results = searchData.tracks || [];
                
                if (playlistResults.length === 0 && artistResults.length === 0 && results.length === 0) {
                    dropdown.innerHTML = '<div class="p-4 text-sm text-[#b3b3b3] text-center font-medium">No results found.</div>';
                    return;
                }

                const playlistsHtml = playlistResults.slice(0, 4).map(pl => {
                    const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(pl.cover_seed || pl.id)}/100/100`;
                    const idEscaped = String(pl.id).replace(/'/g, "\\'");
                    return `
                    <div class="flex items-center gap-4 p-3 hover:bg-[#282828] cursor-pointer border-b border-[#282828] last:border-0 transition-colors"
                         onclick="document.getElementById('search-dropdown').classList.add('hidden'); document.getElementById('global-search-input').value='${pl.name.replace(/'/g, "\\'")}'; openCuratedPlaylist('${idEscaped}');">
                        <img src="${imgUrl}" class="w-10 h-10 rounded object-cover shadow-md" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-bold truncate text-white">${pl.name}</div>
                            <div class="text-xs text-[#b3b3b3] truncate font-medium mt-0.5">Playlist • ${pl.total_songs || 0} songs</div>
                        </div>
                    </div>
                    `;
                }).join('');
                
                const artistsHtml = artistResults.slice(0, 4).map(artist => {
                    const artistName = artist.artists;
                    const imgUrl = `https://picsum.photos/seed/artist-${encodeURIComponent(artistName.replace(/\s/g,''))}/100/100`;
                    const nameEscaped = artistName.replace(/'/g, "\\'");
                    return `
                    <div class="flex items-center gap-4 p-3 hover:bg-[#282828] cursor-pointer border-b border-[#282828] last:border-0 transition-colors"
                         onclick="document.getElementById('search-dropdown').classList.add('hidden'); document.getElementById('global-search-input').value='${nameEscaped}'; loadSearchResults('${nameEscaped}');">
                        <img src="${imgUrl}" class="w-10 h-10 rounded-full object-cover shadow-md" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-bold truncate text-white">${artistName}</div>
                            <div class="text-xs text-[#b3b3b3] truncate font-medium mt-0.5">Artist</div>
                        </div>
                    </div>
                    `;
                }).join('');

                const tracksHtml = results.slice(0, 12).map(song => {
                    const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
                    const titleEscaped = song.track_name.replace(/'/g, "\\'");
                    const artistEscaped = song.artists.replace(/'/g, "\\'");
                    return `
                    <div class="flex items-center gap-4 p-3 hover:bg-[#282828] cursor-pointer border-b border-[#282828] last:border-0 transition-colors" 
                         onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}'); document.getElementById('search-dropdown').classList.add('hidden'); document.getElementById('global-search-input').value='${titleEscaped}'; loadSearchResults('${titleEscaped}');">
                        <img src="${imgUrl}" class="w-10 h-10 rounded object-cover shadow-md" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-bold truncate text-white">${song.track_name}</div>
                            <div class="text-xs text-[#b3b3b3] truncate font-medium mt-0.5">${song.artists}</div>
                        </div>
                        <div class="text-[10px] text-[#1ed760] font-bold">▶</div>
                    </div>
                    `;
                }).join('');
                dropdown.innerHTML = playlistsHtml + artistsHtml + tracksHtml;
            } else {
                dropdown.classList.add('hidden');
            }
        });

        // Trigger search dashboard on Enter keypress
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const q = searchInput.value.trim();
                if (q.length > 0) {
                    document.getElementById('search-dropdown').classList.add('hidden');
                    loadSearchResults(q);
                }
            }
        });
    }
    
    // Hide dropdown when clicking outside
    document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('search-dropdown');
        const input = document.getElementById('global-search-input');
        if (dropdown && input && !e.target.closest('#global-search-input') && !e.target.closest('#search-dropdown')) {
            dropdown.classList.add('hidden');
        }
    });
});

// ====== COMPREHENSIVE YOUR LIBRARY VIEW CONTROLLER ======
let activeLibraryViewFilter = 'all';
let libraryViewSearchQuery = '';

function loadLibraryView() {
    const grid = document.getElementById('library-view-grid');
    if (!grid) return;

    // Build the consolidated list of library items
    if (typeof loadCustomPlaylists === 'function') {
        loadCustomPlaylists();
    }

    let items = [];

    // 1. Liked Songs
    items.push({
        id: 'liked-songs',
        type: 'playlist',
        title: 'Liked Songs',
        subtitle: `Playlist • ${window.likedSongsCount || 0} songs`,
        img: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&h=300&fit=crop',
        targetView: 'favorites',
        pinned: true
    });

    // 2. Recently Played
    items.push({
        id: 'recent-history',
        type: 'playlist',
        title: 'Recently Played',
        subtitle: 'Playlist • GrindMusic',
        img: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=300&h=300&fit=crop',
        targetView: 'history',
        pinned: true
    });

    // 3. Duo Blend Mix
    items.push({
        id: 'duo-blend',
        type: 'playlist',
        title: 'Duo Blend Mix',
        subtitle: 'Blend • 👥 2 people',
        img: 'https://images.unsplash.com/photo-1526218626217-dc65a29bb444?w=300&h=300&fit=crop',
        targetView: 'blend',
        pinned: true
    });



    // 6. Custom playlists from localStorage
    if (currentUser) {
        const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
        if (stored) {
            try {
                const customPls = JSON.parse(stored);
                customPls.forEach(pl => {
                    items.push({
                        id: pl.id,
                        type: 'playlist',
                        title: pl.title,
        subtitle: 'Playlist • Yours',
                        img: pl.img || `https://picsum.photos/seed/playlist-${pl.id}/300/300`,
                        isCustom: true
                    });
                });
            } catch(e) {
                console.error(e);
            }
        }
    }

    // 7. Followed Artists
    if (window.followedArtists && window.followedArtists.length > 0) {
        window.followedArtists.forEach(artistName => {
            items.push({
                id: `followed-artist-${encodeURIComponent(artistName)}`,
                type: 'artist_playlist',
                title: artistName,
                subtitle: 'Artist Playlist • Following',
                img: `https://picsum.photos/seed/${encodeURIComponent(artistName.replace(/\s/g,''))}/300/300`,
                artistName: artistName,
                isFollowed: true
            });
        });
    }

    // 7b. Liked Curated Playlists
    if (window.likedPlaylists && window.likedPlaylists.length > 0) {
        window.likedPlaylists.forEach(pl => {
            items.push({
                id: `liked-pl-${pl.playlist_id}`,
                type: 'playlist',
                title: pl.playlist_name,
                subtitle: 'Playlist • ❤️ Saved',
                img: `https://picsum.photos/seed/${encodeURIComponent(pl.playlist_id)}/300/300`,
                curatedId: pl.playlist_id
            });
        });
    }

    // 8. Static library items from libraryItemsData (skipping duplicates)
    if (typeof libraryItemsData !== 'undefined') {
        libraryItemsData.forEach(item => {
            const isDuplicate = items.some(x => x.id === item.id || (x.type === item.type && x.title.toLowerCase() === item.title.toLowerCase()));
            if (!isDuplicate) {
                let subtitle = item.subtitle;
                let isFollowed = false;
                if (item.type === 'artist') {
                    const following = window.followedArtists && window.followedArtists.includes(item.title);
                    subtitle = following ? 'Artist • Following' : 'Artist';
                    isFollowed = following;
                }
                items.push({
                    id: item.id,
                    type: item.type,
                    title: item.title,
                    subtitle: subtitle,
                    img: item.img ? item.img.replace('w=100&h=100', 'w=300&h=300') : `https://picsum.photos/seed/${encodeURIComponent(item.title.replace(/\s/g,''))}/300/300`,
                    targetView: item.targetView,
                    targetUrl: item.targetUrl,
                    artistName: item.artistName,
                    isFollowed: isFollowed,
                    isMockArtist: item.type === 'artist'
                });
            }
        });
    }

    // 9. Vibe Genres
    if (window.dynamicGenres && window.dynamicGenres.length > 0) {
        window.dynamicGenres.forEach(g => {
            const emoji = g.name.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\p{Emoji}/gu)?.[0] || "🎵";
            const isDuplicate = items.some(x => x.title.toLowerCase() === g.name.toLowerCase());
            if (!isDuplicate) {
                items.push({
                    id: `genre-${g.id}`,
                    type: 'playlist',
                    title: g.name,
                    subtitle: 'Vibe Playlist • GrindMusic',
                    img: `https://picsum.photos/seed/genre-${g.id}/300/300`,
                    clusterId: g.id,
                    emoji: emoji
                });
            }
        });
    }

    // Apply Filter Pills
    if (activeLibraryViewFilter !== 'all') {
        items = items.filter(item => item.type === activeLibraryViewFilter);
    }

    // Apply Search Query
    const q = libraryViewSearchQuery.toLowerCase().trim();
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

    if (items.length === 0) {
        grid.innerHTML = `<div class="col-span-full text-center py-20 text-[#b3b3b3] text-sm">No items found in your library.</div>`;
        return;
    }

    grid.innerHTML = items.map(item => {
        const isArtist = item.type === 'artist';
        const imgClass = isArtist ? 'rounded-full' : 'rounded-md';
        
        let clickHandler = '';
        if (item.isCustom || (item.id && String(item.id).startsWith('custom-playlist-'))) {
            clickHandler = `openCustomPlaylist('${item.id}')`;
        } else if (item.curatedId) {
            clickHandler = `openCuratedPlaylist('${item.curatedId.replace(/'/g, "\\'")}')` ;
        } else if (item.targetView) {
            clickHandler = `switchView('${item.targetView}')`;
        } else if (item.targetUrl) {
            clickHandler = `window.location.href='${item.targetUrl}'`;
        } else if (item.clusterId !== undefined) {
            clickHandler = `showVibe(${item.clusterId}, '${item.title.replace(/'/g, "\\'")}', '${item.emoji}')`;
        } else if (item.type === 'artist_playlist') {
            clickHandler = `openArtistPlaylist('${(item.artistName || item.title).replace(/'/g, "\\'")}', '${item.img}', '${item.title.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'album') {
            clickHandler = `openMockDetail('${item.title.replace(/'/g, "\\'")}', '${item.type.replace(/'/g, "\\'")}', '${item.img}', '${item.subtitle.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'artist') {
            clickHandler = `exploreArtist('${item.title.replace(/'/g, "\\'")}')`;
        } else if (item.type === 'playlist') {
            clickHandler = `openMockDetail('${item.title.replace(/'/g, "\\'")}', '${item.type}', '${item.img}', '${item.subtitle.replace(/'/g, "\\'")}')`;
        } else {
            clickHandler = `playMockList('${item.title.replace(/'/g, "\\'")}', '${item.type}')`;
        }

        // Action button on hover (Unfollow or Delete)
        let actionBtn = '';
        if (item.isCustom) {
            actionBtn = `
                <button onclick="event.stopPropagation(); deleteLibraryPlaylist('${item.id}')" title="Delete Playlist" class="w-8 h-8 rounded-full bg-black/60 hover:bg-red-600 hover:scale-105 active:scale-95 flex items-center justify-center text-white transition-all shadow-md focus-visible:outline-none">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                </button>
            `;
        } else if (item.isFollowed || (item.isMockArtist && window.followedArtists && window.followedArtists.includes(item.title))) {
            actionBtn = `
                <button onclick="event.stopPropagation(); toggleFollowArtist('${item.title.replace(/'/g, "\\'")}')" title="Unfollow" class="w-8 h-8 rounded-full bg-black/60 hover:bg-yellow-600 hover:scale-105 active:scale-95 flex items-center justify-center text-[#1ed760] hover:text-white transition-all shadow-md focus-visible:outline-none">
                    <svg class="w-4 h-4 fill-current" viewBox="0 0 24 24">
                        <path d="M19 13H5v-2h14v2z"/>
                    </svg>
                </button>
            `;
        } else if (item.type === 'artist') {
            actionBtn = `
                <button onclick="event.stopPropagation(); toggleFollowArtist('${item.title.replace(/'/g, "\\'")}')" title="Follow" class="w-8 h-8 rounded-full bg-black/60 hover:bg-green-600 hover:scale-105 active:scale-95 flex items-center justify-center text-[#b3b3b3] hover:text-white transition-all shadow-md focus-visible:outline-none">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
                    </svg>
                </button>
            `;
        }

        const titleEscaped = item.title.replace(/'/g, "\\'");
        const typeEscaped = item.type.replace(/'/g, "\\'");

        return `
            <div class="spotify-card p-4 rounded-md cursor-pointer group relative focus-visible:outline-none focus-visible:bg-[#282828] focus-visible:ring-2 focus-visible:ring-[#1ed760] transition-colors duration-200 select-none"
                 tabindex="0"
                 onclick="${clickHandler}">
                <div class="aspect-square rounded mb-4 overflow-hidden relative shadow-md bg-zinc-800">
                    <img src="${item.img}" class="w-full h-full object-cover ${imgClass}" loading="lazy" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                    
                    <!-- Overlay Control Center on hover -->
                    <div class="absolute bottom-2 right-2 flex items-center gap-2 translate-y-2 opacity-0 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-200 ease-out z-10">
                        ${actionBtn}
                        <div class="w-10 h-10 bg-[#1ed760] hover:bg-[#1db954] hover:scale-105 active:scale-95 rounded-full flex items-center justify-center shadow-lg transition-transform">
                            <svg class="w-5 h-5 text-black ml-0.5" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M8 5v14l11-7z"/>
                            </svg>
                        </div>
                    </div>
                </div>
                <h4 class="font-bold text-white truncate text-[16px] mb-1 hover:underline">${item.title}</h4>
                <p class="text-[13px] text-[#b3b3b3] font-medium truncate">${item.subtitle}</p>
            </div>
        `;
    }).join('');
}

function filterLibraryView(type, btnEl) {
    activeLibraryViewFilter = type;
    document.querySelectorAll('.lib-view-filter-btn').forEach(btn => {
        btn.classList.remove('bg-[#1ed760]', 'text-black');
        btn.classList.add('bg-[#2a2a2a]', 'text-white', 'hover:bg-[#333333]');
    });
    btnEl.classList.add('bg-[#1ed760]', 'text-black');
    btnEl.classList.remove('bg-[#2a2a2a]', 'text-white', 'hover:bg-[#333333]');
    loadLibraryView();
}

function searchLibraryView() {
    const input = document.getElementById('lib-view-search');
    if (input) {
        libraryViewSearchQuery = input.value;
        loadLibraryView();
    }
}

function createLibraryPlaylist() {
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
            img: `https://picsum.photos/seed/playlist-${Date.now()}/300/300`,
            pinned: false,
            isCustom: true,
            songs: []
        };
        
        if (typeof libraryItemsData !== 'undefined') {
            libraryItemsData.push(newPlaylist);
        }
        
        try {
            const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
            let playlists = stored ? JSON.parse(stored) : [];
            playlists.push(newPlaylist);
            localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
        } catch(e) {
            console.error("Error saving playlist:", e);
        }
        
        loadLibraryView();
        if (typeof renderLibrary === 'function') {
            renderLibrary();
        }
    });
}

window.openCustomPlaylist = async function(playlistId, addToHistory = true) {
    if (addToHistory) {
        executeViewSwitch({ view: 'playlist', detail: { type: 'custom', playlistId } }, true);
        return;
    }
    window.currentOpenPlaylistId = playlistId;
    window.currentCuratedId = null;
    window.currentCuratedName = null;
    switchView('playlist');
    
    const deleteBtn = document.getElementById('playlist-detail-delete-btn');
    if (deleteBtn) deleteBtn.classList.remove('hidden');
    const likeBtn = document.getElementById('playlist-detail-like-btn');
    if (likeBtn) likeBtn.classList.add('hidden');
    
    const { playlists, playlist: pl } = getCustomPlaylistById(playlistId);
    if (!pl) return;
    
    const headerEl = document.getElementById('playlist-detail-header');
    if (headerEl) headerEl.style.background = `linear-gradient(to bottom, #509bf5, #121212)`;
    const titleEl = document.getElementById('playlist-detail-title');
    if (titleEl) titleEl.innerText = pl.title;
    const descEl = document.getElementById('playlist-detail-desc');
    if (descEl) descEl.innerText = 'Created by ' + currentUser;
    
    if (!pl.songs) pl.songs = [];
    
    const countEl = document.getElementById('playlist-detail-count');
    if (countEl) countEl.innerText = `${pl.songs.length} songs`;
    
    const coverEl = document.getElementById('playlist-detail-cover');
    if (coverEl) coverEl.src = pl.img || `https://picsum.photos/seed/${playlistId}/400/400`;
    
    const container = document.getElementById('playlist-detail-songs');
    if (pl.songs.length === 0) {
        if (pl.autoRecommendAsked) {
            renderCustomPlaylistSongs(pl);
            return;
        }

        const wantsRecommendedSongs = await showCustomConfirm(
            "Add recommended songs?",
            "Do you want GrindMusic to add recommend songs for you?"
        );
        pl.autoRecommendAsked = true;

        if (!wantsRecommendedSongs) {
            saveCustomPlaylists(playlists);
            renderCustomPlaylistSongs(pl);
            return;
        }

        container.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-sm">Generating recommended songs based on your taste...</div>';
        try {
            const res = await fetch('/recommend/' + currentUser);
            let data = [];
            if (res.ok) {
                const json = await res.json();
                data = json.recommendations;
            } else {
                const resTop = await fetch('/top?limit=10');
                data = await resTop.json();
            }
            pl.songs = data;
            saveCustomPlaylists(playlists);
            renderCustomPlaylistSongs(pl);
        } catch(e) {
            container.innerHTML = '<div class="py-10 text-center text-red-500 text-sm">Error generating mix.</div>';
        }
    } else {
        renderCustomPlaylistSongs(pl);
    }
};

function deleteLibraryPlaylist(id) {
    if (!confirm("Are you sure you want to delete this playlist?")) return false;
    
    if (typeof libraryItemsData !== 'undefined') {
        const idx = libraryItemsData.findIndex(item => item.id === id);
        if (idx !== -1) libraryItemsData.splice(idx, 1);
    }
    
    try {
        const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
        if (stored) {
            let playlists = JSON.parse(stored);
            playlists = playlists.filter(pl => pl.id !== id);
            localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
        }
    } catch(e) {
        console.error("Error deleting playlist:", e);
    }
    
    loadLibraryView();
    if (typeof renderLibrary === 'function') {
        renderLibrary();
    }
    return true;
}

window.currentOpenPlaylistId = null;
window.draggedPlaylistSongIndex = null;

function saveCustomPlaylists(playlists) {
    localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
}

function getCustomPlaylistById(playlistId = window.currentOpenPlaylistId) {
    const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
    const playlists = stored ? JSON.parse(stored) : [];
    const playlist = playlists.find(pl => pl.id === playlistId);
    return { playlists, playlist };
}

function renderCustomPlaylistSongs(pl) {
    const container = document.getElementById('playlist-detail-songs');
    const countEl = document.getElementById('playlist-detail-count');
    if (!container) return;

    if (!pl.songs) pl.songs = [];
    currentPlaylistSongs = pl.songs;
    currentSectionSongs = pl.songs;
    if (countEl) countEl.innerText = `${pl.songs.length} songs`;

    if (pl.songs.length === 0) {
        container.innerHTML = '<div class="py-10 text-center text-[#b3b3b3] text-sm">This playlist is empty. Add songs from search, recommendations, or any track menu.</div>';
        return;
    }

    container.innerHTML = pl.songs.map((song, i) => generateCustomPlaylistTrackRow(song, i)).join('');
}

function generateCustomPlaylistTrackRow(song, index) {
    const imgUrl = song.img || `https://picsum.photos/seed/${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
    const titleEscaped = song.track_name.replace(/'/g, "\\'");
    const artistEscaped = song.artists.replace(/'/g, "\\'");
    const album = song.track_name + " (Single)";

    return `
        <div class="track-row grid grid-cols-[30px_minmax(200px,1fr)_minmax(150px,1fr)_80px] gap-4 px-4 py-2 rounded-md hover:bg-white/10 group cursor-grab active:cursor-grabbing text-sm text-[#b3b3b3] border border-transparent hover:border-white/5"
             draggable="true"
             ondragstart="handlePlaylistSongDragStart(event, ${index})"
             ondragover="handlePlaylistSongDragOver(event)"
             ondrop="handlePlaylistSongDrop(event, ${index})"
             onclick="playSongFromSection('${titleEscaped}', '${artistEscaped}', '${imgUrl}')">
            <div class="flex items-center justify-center relative">
                <span class="track-index font-variant-numeric">${index + 1}</span>
                <span class="track-play-icon hidden absolute">
                    <svg class="w-4 h-4 fill-current text-white" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                </span>
            </div>
            <div class="flex items-center gap-3 overflow-hidden">
                <img src="${imgUrl}" class="w-10 h-10 object-cover shrink-0 rounded bg-zinc-800" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                <div class="flex flex-col min-w-0">
                    <span class="text-white font-medium truncate group-hover:underline">${song.track_name}</span>
                    <span class="truncate hover:underline hover:text-white" onclick="event.stopPropagation(); if(window.exploreArtist) exploreArtist('${artistEscaped.split(';')[0].trim()}');">${song.artists}</span>
                </div>
            </div>
            <div class="flex items-center truncate">${album}</div>
            <div class="flex items-center justify-end">
                <button class="text-[#b3b3b3] hover:text-[#f15e6c] opacity-100 transition-colors px-2"
                        onclick="event.stopPropagation(); removeSongFromCurrentPlaylist(${index})"
                        title="Remove from playlist">
                    <svg class="w-5 h-5 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7h6m-5-3h4a1 1 0 011 1v2H9V5a1 1 0 011-1z"/>
                    </svg>
                </button>
            </div>
        </div>
    `;
}

window.handlePlaylistSongDragStart = function(event, index) {
    window.draggedPlaylistSongIndex = index;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
    }
};

window.handlePlaylistSongDragOver = function(event) {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
};

window.handlePlaylistSongDrop = function(event, targetIndex) {
    event.preventDefault();
    const fromIndex = window.draggedPlaylistSongIndex;
    window.draggedPlaylistSongIndex = null;
    if (fromIndex === null || fromIndex === targetIndex) return;

    const { playlists, playlist } = getCustomPlaylistById();
    if (!playlist || !playlist.songs) return;

    const [movedSong] = playlist.songs.splice(fromIndex, 1);
    playlist.songs.splice(targetIndex, 0, movedSong);
    saveCustomPlaylists(playlists);
    renderCustomPlaylistSongs(playlist);
    if (typeof loadLibraryView === 'function') loadLibraryView();
};

window.removeSongFromCurrentPlaylist = function(index) {
    const { playlists, playlist } = getCustomPlaylistById();
    if (!playlist || !playlist.songs || !playlist.songs[index]) return;
    playlist.songs.splice(index, 1);
    saveCustomPlaylists(playlists);
    renderCustomPlaylistSongs(playlist);
    if (typeof loadLibraryView === 'function') loadLibraryView();
    if (typeof renderLibrary === 'function') renderLibrary();
};

window.deleteCurrentPlaylist = function() {
    if (!window.currentOpenPlaylistId) return;
    if (deleteLibraryPlaylist(window.currentOpenPlaylistId)) {
        switchView('library');
    }
};

window.pendingAddSong = null;

window.showAddToPlaylistModal = function(trackName, artists, imgUrl) {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    
    window.pendingAddSong = {
        track_name: trackName,
        artists: artists,
        img: imgUrl
    };
    
    const listContainer = document.getElementById('add-to-playlist-list');
    const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
    let playlists = stored ? JSON.parse(stored) : [];
    
    if (playlists.length === 0) {
        listContainer.innerHTML = '<div class="text-center py-6 text-[#b3b3b3] text-sm">You don\'t have any playlists yet.</div>';
    } else {
        listContainer.innerHTML = playlists.map(pl => {
            const cover = pl.img || `https://picsum.photos/seed/${pl.id}/100/100`;
            return `
                <div class="flex items-center gap-3 p-2 rounded-md hover:bg-white/10 cursor-pointer transition-colors" onclick="addSongToPlaylist('${pl.id}')">
                    <img src="${cover}" class="w-12 h-12 object-cover rounded shadow">
                    <div class="flex-1 min-w-0">
                        <div class="text-white font-bold truncate">${pl.title}</div>
                        <div class="text-xs text-[#b3b3b3] mt-1">${pl.songs ? pl.songs.length : 0} songs</div>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    const modal = document.getElementById('add-to-playlist-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('add-to-playlist-content').classList.remove('scale-95');
    }, 10);
};

window.closeAddToPlaylistModal = function() {
    const modal = document.getElementById('add-to-playlist-modal');
    modal.classList.add('opacity-0');
    document.getElementById('add-to-playlist-content').classList.add('scale-95');
    setTimeout(() => {
        modal.classList.add('hidden');
        window.pendingAddSong = null;
    }, 200);
};

window.addSongToPlaylist = function(playlistId) {
    if (!window.pendingAddSong) return;
    
    const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
    let playlists = stored ? JSON.parse(stored) : [];
    const pl = playlists.find(p => p.id === playlistId);
    if (!pl) return;
    
    if (!pl.songs) pl.songs = [];
    
    const exists = pl.songs.some(s => s.track_name === window.pendingAddSong.track_name && s.artists === window.pendingAddSong.artists);
    if (!exists) {
        pl.songs.unshift(window.pendingAddSong);
        localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
        
        const titleEl = document.getElementById('playlist-detail-title');
        if (titleEl && titleEl.innerText === pl.title) {
            openCustomPlaylist(playlistId);
        }
        
        showCustomAlert('Added to ' + pl.title);
    } else {
        showCustomAlert('Song is already in this playlist!');
    }
    
    closeAddToPlaylistModal();
};

window.createAndAddToPlaylist = function() {
    showCustomPrompt("Enter your new playlist name:", "My Playlist #1", (playlistName) => {
        if (!playlistName || !playlistName.trim()) return;
        
        const newPlaylist = {
            id: `custom-playlist-${Date.now()}`,
            type: 'playlist',
            title: playlistName.trim(),
            subtitle: 'Playlist • Yours',
            img: `https://picsum.photos/seed/playlist-${Date.now()}/300/300`,
            pinned: false,
            isCustom: true,
            songs: window.pendingAddSong ? [window.pendingAddSong] : []
        };
        
        if (typeof libraryItemsData !== 'undefined') {
            libraryItemsData.push(newPlaylist);
        }
        
        try {
            const stored = localStorage.getItem(`custom_playlists_${currentUser}`);
            let playlists = stored ? JSON.parse(stored) : [];
            playlists.push(newPlaylist);
            localStorage.setItem(`custom_playlists_${currentUser}`, JSON.stringify(playlists));
        } catch(e) {
            console.error("Error saving playlist:", e);
        }
        
        if (typeof loadLibraryView === 'function') loadLibraryView();
        if (typeof renderLibrary === 'function') renderLibrary();
        
        showCustomAlert('Playlist created and song added!');
        closeAddToPlaylistModal();
    });
};

window.customPromptCallback = null;
window.customConfirmCallback = null;
window.customAlertCallback = null;

window.showCustomPrompt = function(title, placeholder, callback) {
    document.getElementById('custom-prompt-title').innerText = title;
    const input = document.getElementById('custom-prompt-input');
    input.placeholder = placeholder || '';
    input.value = '';
    window.customPromptCallback = callback;
    
    const modal = document.getElementById('custom-prompt-modal');
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        document.getElementById('custom-prompt-content').classList.remove('scale-95');
        input.focus();
    }, 10);
    
    input.onkeydown = function(e) {
        if (e.key === 'Enter') closeCustomPrompt(true);
        if (e.key === 'Escape') closeCustomPrompt(false);
    };
};

window.closeCustomPrompt = function(isConfirm) {
    const modal = document.getElementById('custom-prompt-modal');
    const input = document.getElementById('custom-prompt-input');
    const val = input.value.trim();
    
    modal.classList.add('opacity-0');
    document.getElementById('custom-prompt-content').classList.add('scale-95');
    
    setTimeout(() => {
        modal.classList.add('hidden');
        if (isConfirm && window.customPromptCallback) {
            window.customPromptCallback(val);
        }
        window.customPromptCallback = null;
    }, 200);
};

window.showCustomConfirm = function(title, message) {
    return new Promise(resolve => {
        const titleEl = document.getElementById('custom-confirm-title');
        const messageEl = document.getElementById('custom-confirm-message');
        const modal = document.getElementById('custom-confirm-modal');
        const content = document.getElementById('custom-confirm-content');

        if (!modal || !content) {
            resolve(false);
            return;
        }

        if (titleEl) titleEl.innerText = title || 'Please confirm';
        if (messageEl) messageEl.innerText = message || '';
        window.customConfirmCallback = resolve;

        modal.classList.remove('hidden');
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            content.classList.remove('scale-95');
        }, 10);
    });
};

window.closeCustomConfirm = function(isYes) {
    const modal = document.getElementById('custom-confirm-modal');
    const content = document.getElementById('custom-confirm-content');
    if (!modal || !content) return;

    modal.classList.add('opacity-0');
    content.classList.add('scale-95');

    setTimeout(() => {
        modal.classList.add('hidden');
        if (window.customConfirmCallback) {
            window.customConfirmCallback(!!isYes);
        }
        window.customConfirmCallback = null;
    }, 200);
};

window.showCustomAlert = function(message, title = 'GrindMusic') {
    const titleEl = document.getElementById('custom-alert-title');
    const messageEl = document.getElementById('custom-alert-message');
    const modal = document.getElementById('custom-alert-modal');
    const content = document.getElementById('custom-alert-content');

    if (!modal || !content) {
        console.log(message);
        return;
    }

    if (titleEl) titleEl.innerText = title;
    if (messageEl) messageEl.innerText = message || '';

    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        content.classList.remove('scale-95');
    }, 10);
};

window.closeCustomAlert = function() {
    const modal = document.getElementById('custom-alert-modal');
    const content = document.getElementById('custom-alert-content');
    if (!modal || !content) return;

    modal.classList.add('opacity-0');
    content.classList.add('scale-95');

    setTimeout(() => {
        modal.classList.add('hidden');
    }, 200);
};

function getArtistFromSubtitle(subtitle) {
    const separator = subtitle?.includes('•') ? '•' : 'â€¢';
    if (!subtitle || !subtitle.includes(separator)) return '';
    return subtitle.split(separator).pop().trim();
}

function songHasExactArtist(song, artistName) {
    if (!artistName || !song || !song.artists) return false;
    const target = artistName.toLowerCase().trim();
    return song.artists.split(';').some(name => name.trim().toLowerCase() === target);
}

window.openArtistPlaylist = async function(artistName, imgUrl = null, displayTitle = null, addToHistory = true) {
    if (addToHistory) {
        executeViewSwitch({ view: 'playlist', detail: { type: 'artist', artistName, imgUrl, displayTitle } }, true);
        return;
    }
    window.currentOpenPlaylistId = null;
    window.currentCuratedId = null;
    window.currentCuratedName = null;
    switchView('playlist');

    const deleteBtn = document.getElementById('playlist-detail-delete-btn');
    if (deleteBtn) deleteBtn.classList.add('hidden');
    const likeBtn = document.getElementById('playlist-detail-like-btn');
    if (likeBtn) likeBtn.classList.add('hidden');

    const title = displayTitle || artistName;
    const cover = imgUrl || `https://picsum.photos/seed/artist-playlist-${encodeURIComponent(artistName.replace(/\s/g,''))}/400/400`;

    const coverEl = document.getElementById('playlist-detail-cover');
    if (coverEl) coverEl.src = cover;
    const titleEl = document.getElementById('playlist-detail-title');
    if (titleEl) titleEl.innerText = title;
    const descEl = document.getElementById('playlist-detail-desc');
    if (descEl) descEl.innerText = `Songs by ${artistName}`;
    const countEl = document.getElementById('playlist-detail-count');
    if (countEl) countEl.innerText = 'Loading...';

    const songsContainer = document.getElementById('playlist-detail-songs');
    if (!songsContainer) return;
    songsContainer.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-sm">Loading artist playlist...</div>';

    try {
        const response = await fetch(`/api/artist/${encodeURIComponent(artistName)}/songs?limit=50`);
        const data = await response.json();
        const songs = (data.songs || [])
            .filter(song => songHasExactArtist(song, artistName));

        currentPlaylistSongs = songs;
        currentSectionSongs = songs;
        if (countEl) countEl.innerText = `${songs.length} songs`;

        if (songs.length === 0) {
            songsContainer.innerHTML = '<div class="py-10 text-center text-[#b3b3b3] text-sm">No songs found for this artist.</div>';
            return;
        }

        songsContainer.innerHTML = songs.map((song, i) => generateTrackRow(song, i)).join('');
    } catch (e) {
        console.error("Error loading artist playlist:", e);
        if (countEl) countEl.innerText = '0 songs';
        songsContainer.innerHTML = '<div class="py-10 text-center text-red-500 text-sm">Error loading artist playlist.</div>';
    }
};

window.openMockDetail = async function(title, type, imgUrl, subtitle, addToHistory = true) {
    if (addToHistory) {
        executeViewSwitch({ view: 'playlist', detail: { type: 'mock', title, itemType: type, imgUrl, subtitle } }, true);
        return;
    }
    window.currentOpenPlaylistId = null;
    window.currentCuratedId = null;
    window.currentCuratedName = null;
    switchView('playlist');
    
    const deleteBtn = document.getElementById('playlist-detail-delete-btn');
    if (deleteBtn) deleteBtn.classList.add('hidden');
    const likeBtn = document.getElementById('playlist-detail-like-btn');
    if (likeBtn) likeBtn.classList.add('hidden');
    
    document.getElementById('playlist-detail-cover').src = imgUrl;
    document.getElementById('playlist-detail-title').innerText = title;
    document.getElementById('playlist-detail-desc').innerText = subtitle;

    const songsContainer = document.getElementById('playlist-detail-songs');
    const countEl = document.getElementById('playlist-detail-count');
    songsContainer.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-sm">Loading songs from library data...</div>';
    if (countEl) countEl.innerText = 'Loading...';

    try {
        const artistName = type === 'album' ? getArtistFromSubtitle(subtitle) : '';
        const query = artistName || title;
        const response = await fetch(`/api/search/explore?q=${encodeURIComponent(query)}`);
        const data = await response.json();
        let songs = data.tracks || [];

        if (artistName) {
            const exactArtistSongs = songs.filter(song => songHasExactArtist(song, artistName));
            if (exactArtistSongs.length > 0) songs = exactArtistSongs;
        }

        songs = songs.slice(0, type === 'album' ? 12 : 20);
        currentPlaylistSongs = songs;
        currentSectionSongs = songs;

        if (countEl) countEl.innerText = `${songs.length} songs`;
        if (songs.length === 0) {
            songsContainer.innerHTML = '<div class="py-10 text-center text-[#b3b3b3] text-sm">No real tracks found for this item.</div>';
            return;
        }

        songsContainer.innerHTML = songs.map((song, i) => generateTrackRow(song, i)).join('');
    } catch (e) {
        console.error("Error loading library item detail:", e);
        if (countEl) countEl.innerText = '0 songs';
        songsContainer.innerHTML = '<div class="py-10 text-center text-red-500 text-sm">Error loading songs.</div>';
    }
};
