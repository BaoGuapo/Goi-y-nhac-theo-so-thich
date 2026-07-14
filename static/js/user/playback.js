// Playback Actions and Controls

function playSongFromSection(title, artist, imgUrl) {
    currentSongList = [...currentSectionSongs];
    currentSongIndex = currentSongList.findIndex(s => s.track_name === title && s.artists === artist);
    playSong(title, artist, imgUrl);
}

function playSongFromRecent(idx) {
    currentSectionSongs = recentSongsList;
    currentSongIndex = idx;
    const song = recentSongsList[idx];
    const imgUrl = `https://picsum.photos/seed/recent-${encodeURIComponent(song.track_name.replace(/\s/g,''))}/100/100`;
    playSong(song.track_name, song.artists, imgUrl);
}

async function playSong(title, artist, imgUrl) {
    currentTrack = { track_name: title, artists: artist };
    
    // Update player UI elements
    const playerTitle = document.getElementById('player-title');
    const playerArtist = document.getElementById('player-artist');
    const playerImg = document.getElementById('player-img');
    if (playerTitle) playerTitle.innerText = title;
    if (playerArtist) playerArtist.innerText = artist;
    if (playerImg) playerImg.src = imgUrl;

    // Update Right Panel UI
    const rpTitle = document.getElementById('right-panel-title');
    const rpArtist = document.getElementById('right-panel-artist');
    const rpImg = document.getElementById('right-panel-img');
    const rpArtistName = document.getElementById('right-panel-artist-name');
    if (rpTitle) rpTitle.innerText = title;
    if (rpArtist) rpArtist.innerText = artist;
    if (rpImg) rpImg.src = imgUrl;
    if (rpArtistName) rpArtistName.innerText = artist;
    
    // Update artist banner
    const bannerImg = `https://picsum.photos/seed/${encodeURIComponent(artist.replace(/\s/g,''))}/400/250`;
    const bannerEl = document.getElementById('right-panel-artist-banner');
    if (bannerEl) bannerEl.src = bannerImg;
    
    // Update Monthly listeners and bio
    const listenerSeed = (artist.length * 7) % 99 + 1;
    const listenersEl = document.getElementById('right-panel-artist-listeners');
    const bioEl = document.getElementById('right-panel-artist-bio');
    if (listenersEl) listenersEl.innerText = `${listenerSeed},425,189 monthly listeners`;
    if (bioEl) bioEl.innerText = `${artist} is a beloved artist on the GrindMusic system. ${artist}'s songs are clustered using K-Means to provide optimal and accurate recommendations for listener's emotions.`;
    
    // Update Credits
    try { renderCreditsList(); } catch(e) { console.warn('renderCreditsList error:', e); }

    // Update Right Panel playlist source name
    let sourceName = "Made For You";
    const activeViewEl = document.querySelector('.view-section.active');
    if (activeViewEl) {
        if (activeViewEl.id === 'view-favorites') sourceName = "Liked Songs";
        else if (activeViewEl.id === 'view-history') sourceName = "Recently Played";
        else if (activeViewEl.id === 'view-cluster') {
            const clusterTitleEl = document.getElementById('cluster-title-h2');
            if (clusterTitleEl) sourceName = `${clusterTitleEl.innerText}`;
        } else if (activeViewEl.id === 'view-blend') sourceName = "Duo Blend Mix 👥";
    }
    const rpPlaylistName = document.getElementById('right-panel-playlist-name');
    if (rpPlaylistName) rpPlaylistName.innerText = sourceName;

    // Update Queue
    let nextTrack = null;
    if (currentSongList.length > 0 && currentSongIndex !== -1) {
        nextTrack = currentSongList[(currentSongIndex + 1) % currentSongList.length];
    }
    if (nextTrack) {
        const nextImg = `https://picsum.photos/seed/queue-${encodeURIComponent(nextTrack.track_name.replace(/\s/g,''))}/100/100`;
        const qTitle = document.getElementById('right-panel-queue-title');
        const qArtist = document.getElementById('right-panel-queue-artist');
        const qImg = document.getElementById('right-panel-queue-img');
        if (qTitle) qTitle.innerText = nextTrack.track_name;
        if (qArtist) qArtist.innerText = nextTrack.artists;
        if (qImg) qImg.src = nextImg;
    } else {
        const qTitle = document.getElementById('right-panel-queue-title');
        const qArtist = document.getElementById('right-panel-queue-artist');
        const qImg = document.getElementById('right-panel-queue-img');
        if (qTitle) qTitle.innerText = "Save Your Tears";
        if (qArtist) qArtist.innerText = "The Weeknd";
        if (qImg) qImg.src = "https://picsum.photos/seed/saveyourtears/100/100";
    }
    
    // Pulse animation trigger
    if (playerImg) {
        playerImg.classList.remove('animate-pulse');
        void playerImg.offsetWidth; 
        playerImg.classList.add('animate-pulse');
    }

    // START PLAYBACK TIMER IMMEDIATELY (before any async calls that could fail)
    resetPlaybackSimulation();
    startPlaybackSimulation();

    // Favorites checking (async, non-blocking)
    checkFavoriteStatus(title, artist);
    try { updateFollowButtonUI(); } catch(e) { console.warn('updateFollowButtonUI error:', e); }
    
    // Record history (non-critical, wrapped in try-catch)
    try {
        if (currentUser) {
            await fetch(`/api/history/${currentUser}`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({track_name: title, artists: artist})
            });
        }
    } catch(e) { console.warn('History record error:', e); }
    
    const historyView = document.getElementById('view-history');
    if (historyView && historyView.classList.contains('active') && typeof loadHistory === 'function') loadHistory();
}

async function checkFavoriteStatus(title, artist) {
    if (!currentUser) {
        isFavorite = false;
        updateFavoriteBtnUI();
        return;
    }
    try {
        const res = await fetch(`/api/favorites/${currentUser}`);
        const data = await res.json();
        isFavorite = data.some(s => s.track_name === title && s.artists === artist);
        updateFavoriteBtnUI();
    } catch(e) {
        console.warn('checkFavoriteStatus error:', e);
        isFavorite = false;
        updateFavoriteBtnUI();
    }
}

async function toggleCurrentFavorite() {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    if(!currentTrack) return;
    const res = await fetch(`/api/favorites/${currentUser}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(currentTrack)
    });
    const result = await res.json();
    isFavorite = result.status === 'added';
    updateFavoriteBtnUI();
    
    await loadFavorites();
}

function updateFavoriteBtnUI() {
    const btn = document.getElementById('player-fav-btn');
    const rpBtn = document.getElementById('right-panel-fav-btn');
    if(isFavorite) {
        const favSvg = `<svg class="w-5 h-5 fill-current text-[#1ed760]" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
        const rpFavSvg = `<svg class="w-5 h-5 fill-current text-[#1ed760]" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
        if(btn) btn.innerHTML = favSvg;
        if(rpBtn) rpBtn.innerHTML = rpFavSvg;
    } else {
        const unfavSvg = `<svg class="w-5 h-5 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/></svg>`;
        const rpUnfavSvg = `<svg class="w-5 h-5 fill-none stroke-current" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/></svg>`;
        if(btn) btn.innerHTML = unfavSvg;
        if(rpBtn) rpBtn.innerHTML = rpUnfavSvg;
    }
}

function playNext() {
    if (currentSongList.length === 0 || currentSongIndex === -1) return;
    
    if (shuffleActive) {
        currentSongIndex = Math.floor(Math.random() * currentSongList.length);
    } else {
        currentSongIndex = (currentSongIndex + 1) % currentSongList.length;
    }
    
    const nextSong = currentSongList[currentSongIndex];
    const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(nextSong.track_name.replace(/\s/g,''))}/400/400`;
    playSong(nextSong.track_name, nextSong.artists, imgUrl);
}

function playPrev() {
    if (currentSongList.length === 0 || currentSongIndex === -1) return;
    
    if (shuffleActive) {
        currentSongIndex = Math.floor(Math.random() * currentSongList.length);
    } else {
        currentSongIndex = (currentSongIndex - 1 + currentSongList.length) % currentSongList.length;
    }
    
    const prevSong = currentSongList[currentSongIndex];
    const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(prevSong.track_name.replace(/\s/g,''))}/400/400`;
    playSong(prevSong.track_name, prevSong.artists, imgUrl);
}

function togglePlay() {
    if (!currentTrack) return;
    isPlaying = !isPlaying;
    updatePlayBtnUI();
}

function updatePlayBtnUI() {
    const btn = document.getElementById('player-play-btn');
    if (!btn) return;
    if (isPlaying) {
        btn.innerHTML = `<svg class="w-4 h-4 fill-current" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
    } else {
        btn.innerHTML = `<svg class="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
    }
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
}

function updatePlaybackBarUI() {
    document.getElementById('player-current-time').innerText = formatTime(trackElapsed);
    document.getElementById('player-total-time').innerText = formatTime(trackDuration);
    const percent = (trackElapsed / trackDuration) * 100;
    document.getElementById('progress-fill').style.width = `${percent}%`;
}

function setupProgressSlider() {
    const slider = document.getElementById('progress-slider');
    slider.addEventListener('click', (e) => {
        if (!currentTrack) return;
        const rect = slider.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        const pct = Math.max(0, Math.min(1, clickX / width));
        trackElapsed = Math.floor(pct * trackDuration);
        updatePlaybackBarUI();
    });
}

function setupVolumeSlider() {
    const slider = document.getElementById('volume-slider');
    const fill = document.getElementById('volume-fill');
    slider.addEventListener('click', (e) => {
        const rect = slider.getBoundingClientRect();
        const clickX = e.clientX - rect.left;
        const width = rect.width;
        const pct = Math.max(0, Math.min(1, clickX / width));
        fill.style.width = `${pct * 100}%`;
    });
}

function resetPlaybackSimulation() {
    if (playTimer) clearInterval(playTimer);
    isPlaying = true;
    trackElapsed = 0;
    trackDuration = Math.floor(Math.random() * 60) + 180;
    updatePlaybackBarUI();
}

function startPlaybackSimulation() {
    if (playTimer) clearInterval(playTimer);
    playTimer = setInterval(() => {
        if (isPlaying) {
            trackElapsed++;
            if (trackElapsed >= trackDuration) {
                if (repeatActive) {
                    trackElapsed = 0;
                    updatePlaybackBarUI();
                } else {
                    playNext();
                }
            } else {
                updatePlaybackBarUI();
            }
        }
    }, 1000);
    updatePlayBtnUI();
}

function toggleShuffle() {
    shuffleActive = !shuffleActive;
    const btn = document.getElementById('player-shuffle');
    const dot = document.getElementById('shuffle-dot');
    if (shuffleActive) {
        btn.classList.add('text-[#1ed760]');
        btn.classList.remove('text-[#b3b3b3]');
        dot.classList.remove('opacity-0');
    } else {
        btn.classList.remove('text-[#1ed760]');
        btn.classList.add('text-[#b3b3b3]');
        dot.classList.add('opacity-0');
    }
}

function toggleRepeat() {
    repeatActive = !repeatActive;
    const btn = document.getElementById('player-repeat');
    const dot = document.getElementById('repeat-dot');
    if (repeatActive) {
        btn.classList.add('text-[#1ed760]');
        btn.classList.remove('text-[#b3b3b3]');
        dot.classList.remove('opacity-0');
    } else {
        btn.classList.remove('text-[#1ed760]');
        btn.classList.add('text-[#b3b3b3]');
        dot.classList.add('opacity-0');
    }
}

function toggleConnect() {
    connectActive = !connectActive;
    const btn = document.getElementById('player-connect');
    if (connectActive) {
        btn.classList.add('text-[#1ed760]');
        btn.classList.remove('text-[#b3b3b3]');
    } else {
        btn.classList.remove('text-[#1ed760]');
        btn.classList.add('text-[#b3b3b3]');
    }
}

function toggleRightPanel() {
    const container = document.getElementById('app-container') || document.body;
    const rightBtn = document.getElementById('player-right-panel-btn');
    container.classList.toggle('show-right-panel');

    if(container.classList.contains('show-right-panel')) {
        if (rightBtn) rightBtn.classList.add('text-[#1ed760]');
        if (rightBtn) rightBtn.classList.remove('text-[#b3b3b3]');
    } else {
        if (rightBtn) rightBtn.classList.remove('text-[#1ed760]');
        if (rightBtn) rightBtn.classList.add('text-[#b3b3b3]');
    }
}

function handleCardKeydown(event, callback) {
    if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        callback();
    }
}

async function toggleFollowArtist(artistName) {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    if (!artistName || !artistName.trim()) return;
    
    try {
        const res = await fetch(`/api/follows/${currentUser}`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ artist: artistName.trim() })
        });
        if (res.ok) {
            const postData = await res.json().catch(() => ({}));
            // Re-fetch full list to prevent stale state from concurrent loads
            const listRes = await fetch(`/api/follows/${currentUser}`);
            if (listRes.ok) {
                window.followedArtists = await listRes.json();
            } else {
                // Fallback: update local state from POST response
                if (postData.status === 'followed') {
                    if (!window.followedArtists.includes(artistName.trim())) {
                        window.followedArtists.push(artistName.trim());
                    }
                } else {
                    window.followedArtists = window.followedArtists.filter(a => a !== artistName.trim());
                }
            }
            renderLibrary();
            updateFollowButtonUI();
            if (typeof loadLibraryView === 'function') {
                loadLibraryView();
            }
        }
    } catch(e) {
        console.error("Error toggling follow:", e);
    }
}

function toggleFollowCurrentArtist() {
    if (currentTrack && currentTrack.artists) {
        toggleFollowArtist(currentTrack.artists);
    }
}

function updateFollowButtonUI() {
    const artistBtn = document.getElementById('right-panel-artist-follow-btn');
    const artistNameEl = document.getElementById('right-panel-artist-name');
    
    // Use displayed name from DOM (avoids race condition with currentTrack)
    const artistName = artistNameEl ? artistNameEl.innerText : (currentTrack ? currentTrack.artists : null);
    if (!artistName) return;
    
    const isFollowing = window.followedArtists.includes(artistName);
    const text = isFollowing ? 'Following' : 'Follow';
    
    if (artistBtn) {
        artistBtn.innerText = text;
        if (isFollowing) {
            artistBtn.classList.add('bg-white', 'text-black');
            artistBtn.classList.remove('text-white', 'bg-transparent', 'border-[#b3b3b3]');
            artistBtn.classList.add('border-white');
        } else {
            artistBtn.classList.remove('bg-white', 'text-black', 'border-white');
            artistBtn.classList.add('text-white', 'bg-transparent', 'border-[#b3b3b3]');
        }
    }

    // Sync static credits buttons (performer, lyricist, producer) before renderCreditsList fires
    const staticBtnMap = [
        { nameId: 'right-panel-credits-performer', btnId: 'right-panel-credits-follow-btn' },
        { nameId: 'right-panel-credits-lyricist',  btnId: 'right-panel-credits-lyricist-btn' },
        { nameId: 'right-panel-credits-producer',  btnId: 'right-panel-credits-producer-btn' },
    ];
    staticBtnMap.forEach(({ nameId, btnId }) => {
        const nameEl = document.getElementById(nameId);
        const btn = document.getElementById(btnId);
        if (!nameEl || !btn) return;
        const name = nameEl.innerText;
        const following = window.followedArtists.includes(name);
        btn.innerText = following ? 'Following' : 'Follow';
        if (following) {
            btn.classList.add('bg-white', 'text-black', 'border-white');
            btn.classList.remove('text-white', 'bg-transparent', 'border-[#b3b3b3]');
        } else {
            btn.classList.remove('bg-white', 'text-black', 'border-white');
            btn.classList.add('text-white', 'bg-transparent', 'border-[#b3b3b3]');
        }
    });
    
    renderCreditsList();
}

function renderCreditsList() {
    const listEl = document.getElementById('right-panel-credits-list');
    if (!listEl || !currentTrack || !currentTrack.artists) return;
    
    const artist = currentTrack.artists;
    const lyricistName = `${artist} & Co-writers`;
    const producerName = `Max Martin`;
    
    const credits = [
        { name: artist, role: "Main Performer" },
        { name: lyricistName, role: "Lyricist" },
        { name: producerName, role: "Producer" }
    ];

    listEl.innerHTML = credits.map(c => {
        const isFollowing = window.followedArtists.includes(c.name);
        const text = isFollowing ? 'Following' : 'Follow';
        const activeClasses = isFollowing ? 'bg-white text-black border-white' : 'text-white bg-transparent border-[#b3b3b3]';
        const nameEscaped = c.name.replace(/'/g, "\\'");
        
        return `
            <div class="flex items-center justify-between">
                <div class="min-w-0 pr-2">
                    <span class="text-sm font-bold text-white hover:underline cursor-pointer block truncate" onclick="exploreArtist('${nameEscaped}')">${c.name}</span>
                    <span class="text-[12px] text-[#b3b3b3] block mt-0.5">${c.role}</span>
                </div>
                <button onclick="toggleFollowArtist('${nameEscaped}')" class="border text-xs font-bold px-3 py-1 rounded-full transition-all hover:scale-105 active:scale-95 shrink-0 focus-visible:outline-none ${activeClasses}" tabindex="0">
                    ${text}
                </button>
            </div>
        `;
    }).join('');
}
