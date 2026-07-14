// Admin Dashboard State & Helpers
let radarChart = null;
let galaxyChartInstance = null;
let driftChartInstance = null;
let clusterData = [];

function scrollToSection(e, id) {
    e.preventDefault();
    document.querySelectorAll('.nav-item').forEach(link => link.classList.remove('active'));
    e.currentTarget.classList.add('active');
    
    const container = document.getElementById('scroll-area');
    if (id === 'top') {
        container.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
        const el = document.getElementById(id);
        if (el) {
            container.scrollTo({ top: el.offsetTop - 20, behavior: 'smooth' });
        }
    }
}

async function initDashboard() {
    try {
        const statsResp = await fetch('/stats');
        const stats = await statsResp.json();
        document.getElementById('stat-songs').innerText = (stats.total_songs/1000).toFixed(1) + 'k';
        document.getElementById('stat-users').innerText = stats.total_users;
        document.getElementById('stat-plays').innerText = stats.total_plays;
    } catch(e) {}

    loadActivity();

    try {
        const clustersResp = await fetch('/clusters');
        clusterData = await clustersResp.json();
        
        const selector = document.getElementById('cluster-selector');
        // Clear any old options except maybe first or populate fresh
        selector.innerHTML = '';
        clusterData.forEach(c => {
            const opt = document.createElement('option');
            opt.value = c.cluster_id;
            opt.innerText = `Node ${c.cluster_id} · ${c.main_characteristic}`;
            selector.appendChild(opt);
        });

        updateChart(0);
    } catch(e) {}

    // Load Galaxy Map & Drift Analysis
    loadGalaxyMap();
    loadDriftData('Guest');
}

async function loadActivity() {
    try {
        const actResp = await fetch('/admin/activity');
        const activities = await actResp.json();
        const list = document.getElementById('activity-list');
        
        if(activities.length === 0) {
            list.innerHTML = `<div class="col-span-full text-center p-8 text-[#b3b3b3] font-medium text-sm">No system events detected</div>`;
            return;
        }

        list.innerHTML = activities.map(act => {
            const timeStr = act.played_at.split(' ')[1] || act.played_at;
            const avatar = `https://api.dicebear.com/7.x/shapes/svg?seed=${act.user_id}`;
            
            return `
            <div class="flex gap-4 p-4 rounded bg-[#1f1f1f] hover:bg-[#282828] transition-colors group">
                <img src="${avatar}" class="w-10 h-10 rounded bg-[#121212] group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&h=400&fit=crop';">
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between mb-1">
                        <span class="text-xs font-bold text-[#1ed760] tracking-wide">${act.user_id}</span>
                        <span class="text-[10px] text-[#b3b3b3]">${timeStr}</span>
                    </div>
                    <p class="text-sm font-bold text-white truncate">${act.track_name}</p>
                    <p class="text-xs text-[#b3b3b3] truncate font-medium mt-0.5">${act.artists}</p>
                </div>
            </div>
        `}).join('');
    } catch(e) {}
}

document.addEventListener('DOMContentLoaded', () => {
    const selector = document.getElementById('cluster-selector');
    if (selector) {
        selector.addEventListener('change', (e) => {
            updateChart(e.target.value);
        });
    }
});

window.onload = initDashboard;

// Users Directory Modal State & Handlers
let dirCurrentPage = 1;
let dirTotalPages = 1;
let dirSearchQuery = "";
let dirSearchTimeout = null;
let userDetailDriftChartInstance = null;

const CLUSTER_NAMES = {
    0: "Reflective Mood 💭",
    1: "Explosive Energy 🚀",
    2: "Late Night Chill ☕",
    3: "Focus Zone 💻",
    4: "Upbeat Rhythm 💃",
    5: "Melancholy Corner 🌧️",
    6: "Rustic & Peaceful 🍃",
    7: "Happy & Positive ☀️",
    8: "Global Trending 📈",
    9: "Rainy Afternoon ☔",
    10: "Morning Coffee ☕",
    11: "Fiery Run 🔥",
    12: "Gentle Lofi 🎧",
    13: "Deep Night 🌌",
    14: "Nostalgic Melody 📻"
};

function adminEscapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function openAdminNotice(title, message, type = 'success') {
    const modal = document.getElementById('admin-notice-modal');
    const panel = document.getElementById('admin-notice-panel');
    const icon = document.getElementById('admin-notice-icon');
    const titleEl = document.getElementById('admin-notice-title');
    const messageEl = document.getElementById('admin-notice-message');
    if (!modal || !panel || !titleEl || !messageEl) {
        console.log(`${title}: ${message}`);
        return;
    }

    titleEl.innerText = title;
    messageEl.innerText = message;
    if (icon) {
        const isError = type === 'error';
        icon.className = `w-10 h-10 rounded-full ${isError ? 'bg-[#f15e6c]/15 text-[#f15e6c]' : 'bg-[#1ed760]/15 text-[#1ed760]'} flex items-center justify-center flex-shrink-0`;
        icon.innerHTML = isError
            ? '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg>'
            : '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg>';
    }
    modal.classList.remove('opacity-0', 'pointer-events-none');
    panel.classList.remove('scale-95');
}

function closeAdminNotice() {
    const modal = document.getElementById('admin-notice-modal');
    const panel = document.getElementById('admin-notice-panel');
    if (!modal || !panel) return;
    modal.classList.add('opacity-0', 'pointer-events-none');
    panel.classList.add('scale-95');
}

function openUsersDirectory() {
    const modal = document.getElementById('users-directory-modal');
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.querySelector('> div').classList.remove('scale-95');
    
    // Reset view
    backToUsersList();
    dirCurrentPage = 1;
    dirSearchQuery = "";
    document.getElementById('dir-search-input').value = "";
    loadDirectoryUsers(1);
}

function closeUsersDirectory() {
    const modal = document.getElementById('users-directory-modal');
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.querySelector('> div').classList.add('scale-95');
    
    if (userDetailDriftChartInstance) {
        userDetailDriftChartInstance.destroy();
        userDetailDriftChartInstance = null;
    }
}

async function loadDirectoryUsers(page = 1) {
    try {
        dirCurrentPage = page;
        const grid = document.getElementById('dir-users-grid');
        grid.innerHTML = '<div class="col-span-full py-20 text-center animate-pulse text-[#b3b3b3] text-sm">Loading users...</div>';
        
        const url = `/api/admin/users?page=${page}&search=${encodeURIComponent(dirSearchQuery)}`;
        const res = await fetch(url);
        const data = await res.json();
        
        dirTotalPages = data.total_pages;
        
        if (data.users.length === 0) {
            grid.innerHTML = '<div class="col-span-full py-20 text-center text-[#b3b3b3] text-sm font-semibold">No matching users found.</div>';
            document.getElementById('dir-pagination-info').innerText = 'Showing 0 to 0 of 0 users';
            document.getElementById('dir-btn-prev').disabled = true;
            document.getElementById('dir-btn-next').disabled = true;
            return;
        }
        
        grid.innerHTML = data.users.map(user => {
            const avatar = `https://api.dicebear.com/7.x/shapes/svg?seed=${user.user_id}`;
            const vibeName = CLUSTER_NAMES[user.top_cluster] || 'Unknown Taste 🎵';
            
            return `
            <div onclick="viewUserDetails('${user.user_id}', ${user.play_count}, '${vibeName.replace(/'/g, "\\'")}')" class="bg-[#1f1f1f] hover:bg-[#282828] p-4 rounded border border-white/5 hover:border-[#1ed760]/20 transition-all cursor-pointer flex items-center gap-3 group">
                <img src="${avatar}" class="w-10 h-10 rounded bg-[#121212] group-hover:scale-105 transition-transform duration-300">
                <div class="min-w-0 flex-1">
                    <p class="font-bold text-white text-xs truncate group-hover:text-[#1ed760] transition-colors">${user.user_id}</p>
                    <p class="text-[10px] text-[#b3b3b3] mt-0.5 font-medium">${user.play_count} plays</p>
                    <p class="text-[9px] text-[#1ed760] mt-0.5 truncate font-semibold">${vibeName}</p>
                </div>
            </div>
            `;
        }).join('');
        
        const startItem = (page - 1) * 20 + 1;
        const endItem = Math.min(page * 20, data.total_users);
        document.getElementById('dir-pagination-info').innerText = `Showing ${startItem}-${endItem} of ${data.total_users} users`;
        
        document.getElementById('dir-btn-prev').disabled = page <= 1;
        document.getElementById('dir-btn-next').disabled = page >= data.total_pages;
    } catch (e) {
        console.error("Failed to load directory users:", e);
    }
}

function handleDirSearch(e) {
    dirSearchQuery = e.target.value;
    clearTimeout(dirSearchTimeout);
    dirSearchTimeout = setTimeout(() => {
        loadDirectoryUsers(1);
    }, 300);
}

function changeDirPage(direction) {
    const nextPage = dirCurrentPage + direction;
    if (nextPage >= 1 && nextPage <= dirTotalPages) {
        loadDirectoryUsers(nextPage);
    }
}

async function viewUserDetails(userId, playCount, topClusterText) {
    // Show Details Panel
    const listPanel = document.getElementById('dir-list-panel');
    const detailPanel = document.getElementById('dir-detail-panel');
    
    listPanel.classList.add('-translate-x-full', 'opacity-0', 'pointer-events-none');
    detailPanel.classList.remove('translate-x-full', 'opacity-0', 'pointer-events-none');
    
    // Set text details
    document.getElementById('detail-user-title').innerText = `Account Details: ${userId}`;
    document.getElementById('detail-user-id').innerText = userId;
    document.getElementById('detail-user-avatar').src = `https://api.dicebear.com/7.x/shapes/svg?seed=${userId}`;
    document.getElementById('detail-play-count').innerText = playCount;
    document.getElementById('detail-top-cluster').innerText = topClusterText;
    
    // Reset tabs
    switchDetailTab('favs');
    
    // Load Listening History
    const historyList = document.getElementById('detail-history-list');
    historyList.innerHTML = '<div class="py-10 text-center animate-pulse text-[#b3b3b3] text-xs">Loading listening history...</div>';
    
    try {
        const histRes = await fetch(`/history/${userId}`);
        const histData = await histRes.json();
        
        if (histData.length === 0) {
            historyList.innerHTML = '<div class="py-10 text-center text-[#b3b3b3] text-xs">No recent listening activity.</div>';
        } else {
            historyList.innerHTML = histData.map((item, idx) => {
                const imgUrl = `https://picsum.photos/seed/${encodeURIComponent(item.track_name.replace(/\s/g,''))}/100/100`;
                const playCountBadge = item.play_count > 1 ? `<span class="bg-[#1ed760]/10 text-[#1ed760] text-[9px] px-1.5 py-0.5 rounded font-bold ml-2">${item.play_count} plays</span>` : '';
                return `
                <div class="flex items-center gap-3 p-2 rounded bg-white/5 border border-white/5">
                    <span class="text-xs font-bold text-[#b3b3b3] w-5 text-center">${idx + 1}</span>
                    <img src="${imgUrl}" class="w-8 h-8 rounded object-cover">
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center">
                            <p class="text-xs font-bold text-white truncate max-w-[150px]" title="${item.track_name}">${item.track_name}</p>
                            ${playCountBadge}
                        </div>
                        <p class="text-[10px] text-[#b3b3b3] truncate mt-0.5" title="${item.artists}">${item.artists}</p>
                    </div>
                    <span class="text-[9px] text-[#b3b3b3] whitespace-nowrap pr-2">${item.played_at?.split(' ')[1] || 'Today'}</span>
                </div>
                `;
            }).join('');
        }
    } catch(e) {
        historyList.innerHTML = '<div class="py-10 text-center text-red-500 text-xs">Failed to load listening history.</div>';
    }
    
    // Load Favorites & Followed Artists
    const favsContent = document.getElementById('tab-content-favs');
    const followsContent = document.getElementById('tab-content-follows');
    favsContent.innerHTML = '<div class="py-4 text-center text-[#b3b3b3]">Loading...</div>';
    followsContent.innerHTML = '<div class="py-4 text-center text-[#b3b3b3]">Loading...</div>';
    
    try {
        const favsRes = await fetch(`/api/favorites/${userId}`);
        const favsData = await favsRes.json();
        if (favsData.length === 0) {
            favsContent.innerHTML = '<div class="py-4 text-center text-gray-500">No liked tracks yet.</div>';
        } else {
            favsContent.innerHTML = favsData.map(song => `
                <div class="p-2 rounded bg-white/5 truncate font-semibold text-white">❤️ ${song.track_name} - <span class="text-[#b3b3b3]">${song.artists}</span></div>
            `).join('');
        }
    } catch(e) {
        favsContent.innerHTML = '<div class="py-4 text-center text-red-500">Failed to load liked tracks.</div>';
    }
    
    try {
        const followsRes = await fetch(`/api/follows/${userId}`);
        const followsData = await followsRes.json();
        if (followsData.length === 0) {
            followsContent.innerHTML = '<div class="py-4 text-center text-gray-500">No followed artists yet.</div>';
        } else {
            followsContent.innerHTML = followsData.map(artist => `
                <div class="p-2 rounded bg-white/5 truncate font-semibold text-white">✨ ${artist}</div>
            `).join('');
        }
    } catch(e) {
        followsContent.innerHTML = '<div class="py-4 text-center text-red-500">Failed to load followed artists.</div>';
    }
    
    // Load Music Taste Drift
    document.getElementById('detail-drift-summary').innerText = "Loading taste drift analysis...";
    try {
        const driftRes = await fetch(`/api/drift/${userId}`);
        const driftData = await driftRes.json();
        
        document.getElementById('detail-drift-summary').innerText = driftData.wrapped_summary;
        
        // Render Detail Chart
        const days = [...new Set(driftData.timeline.map(t => t.day))].sort();
        const activeClusters = [...new Set(driftData.timeline.map(t => t.cluster_id))];
        
        const clusterColors = [
            '#1ed760', '#3d91ff', '#ff6b6b', '#ffd43b', '#cc5de8',
            '#ff922b', '#20c997', '#5c7cfa', '#f06595', '#a9e34b',
            '#51cf66', '#339af0', '#f783ac', '#ffc078', '#845ef7'
        ];
        
        const datasets = activeClusters.map(cId => {
            const nameSample = driftData.timeline.find(t => t.cluster_id === cId);
            const clusterName = nameSample ? nameSample.cluster_name : `Node ${cId}`;
            
            const values = days.map(d => {
                const match = driftData.timeline.find(t => t.day === d && t.cluster_id === cId);
                return match ? match.count : 0;
            });
            
            return {
                label: clusterName,
                data: values,
                borderColor: clusterColors[cId],
                backgroundColor: clusterColors[cId] + '1A', 
                tension: 0.4,
                borderWidth: 2,
                pointRadius: 2,
                fill: true
            };
        });
        
        const ctx = document.getElementById('userDetailDriftChart').getContext('2d');
        if (userDetailDriftChartInstance) userDetailDriftChartInstance.destroy();
        
        userDetailDriftChartInstance = new Chart(ctx, {
            type: 'line',
            data: { labels: days, datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 9 } } },
                    y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 9 } } }
                },
                plugins: {
                    legend: {
                        labels: { color: '#ffffff', font: { family: 'Montserrat', size: 9, weight: 'bold' } },
                        position: 'bottom'
                    },
                    tooltip: { backgroundColor: '#181818', titleFont: { family: 'Montserrat' }, bodyFont: { family: 'Montserrat', size: 11 } }
                }
            }
        });
    } catch(e) {
        document.getElementById('detail-drift-summary').innerText = "Failed to analyze taste drift.";
    }
}

function backToUsersList() {
    const listPanel = document.getElementById('dir-list-panel');
    const detailPanel = document.getElementById('dir-detail-panel');
    
    listPanel.classList.remove('-translate-x-full', 'opacity-0', 'pointer-events-none');
    detailPanel.classList.add('translate-x-full', 'opacity-0', 'pointer-events-none');
    
    if (userDetailDriftChartInstance) {
        userDetailDriftChartInstance.destroy();
        userDetailDriftChartInstance = null;
    }
}

function switchDetailTab(tab) {
    const tabFavsBtn = document.getElementById('btn-tab-favs');
    const tabFollowsBtn = document.getElementById('btn-tab-follows');
    const tabFavsContent = document.getElementById('tab-content-favs');
    const tabFollowsContent = document.getElementById('tab-content-follows');
    
    if (tab === 'favs') {
        tabFavsBtn.classList.add('text-[#1ed760]', 'border-[#1ed760]');
        tabFavsBtn.classList.remove('text-[#b3b3b3]', 'border-transparent');
        tabFollowsBtn.classList.add('text-[#b3b3b3]', 'border-transparent');
        tabFollowsBtn.classList.remove('text-[#1ed760]', 'border-[#1ed760]');
        
        tabFavsContent.classList.remove('hidden');
        tabFollowsContent.classList.add('hidden');
    } else {
        tabFollowsBtn.classList.add('text-[#1ed760]', 'border-[#1ed760]');
        tabFollowsBtn.classList.remove('text-[#b3b3b3]', 'border-transparent');
        tabFavsBtn.classList.add('text-[#b3b3b3]', 'border-transparent');
        tabFavsBtn.classList.remove('text-[#1ed760]', 'border-[#1ed760]');
        
        tabFollowsContent.classList.remove('hidden');
        tabFavsContent.classList.add('hidden');
    }
}

// Tracks & Playlists Explorer State & Handlers
let expCurrentTab = "tracks";
let expTracksPage = 1;
let expTracksTotalPages = 1;
let expTrackSearchQuery = "";
let expClusterFilterValue = "";
let expSearchTimeout = null;

function openTracksExplorer() {
    const modal = document.getElementById('tracks-explorer-modal');
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.querySelector('> div').classList.remove('scale-95');
    
    // Reset view
    switchExplorerTab("tracks");
}

function closeTracksExplorer() {
    const modal = document.getElementById('tracks-explorer-modal');
    modal.classList.add('opacity-0', 'pointer-events-none');
    modal.querySelector('> div').classList.add('scale-95');
}

function switchExplorerTab(tab) {
    expCurrentTab = tab;
    
    const tabTracksBtn = document.getElementById('btn-exp-tab-tracks');
    const tabPlaylistsBtn = document.getElementById('btn-exp-tab-playlists');
    const tracksPanel = document.getElementById('exp-tracks-panel');
    const playlistsPanel = document.getElementById('exp-playlists-panel');
    
    if (tab === "tracks") {
        tabTracksBtn.classList.add('text-[#1ed760]', 'border-[#1ed760]');
        tabTracksBtn.classList.remove('text-[#b3b3b3]', 'border-transparent');
        tabPlaylistsBtn.classList.add('text-[#b3b3b3]', 'border-transparent');
        tabPlaylistsBtn.classList.remove('text-[#1ed760]', 'border-[#1ed760]');
        
        tracksPanel.classList.remove('translate-x-full', '-translate-x-full', 'opacity-0', 'pointer-events-none');
        playlistsPanel.classList.add('translate-x-full', 'opacity-0', 'pointer-events-none');
        
        // Load default tracks list
        expTracksPage = 1;
        expTrackSearchQuery = "";
        expClusterFilterValue = "";
        document.getElementById('exp-track-search').value = "";
        document.getElementById('exp-cluster-filter').value = "";
        loadExplorerTracks(1);
    } else {
        tabPlaylistsBtn.classList.add('text-[#1ed760]', 'border-[#1ed760]');
        tabPlaylistsBtn.classList.remove('text-[#b3b3b3]', 'border-transparent');
        tabTracksBtn.classList.add('text-[#b3b3b3]', 'border-transparent');
        tabTracksBtn.classList.remove('text-[#1ed760]', 'border-[#1ed760]');
        
        playlistsPanel.classList.remove('translate-x-full', '-translate-x-full', 'opacity-0', 'pointer-events-none');
        tracksPanel.classList.add('-translate-x-full', 'opacity-0', 'pointer-events-none');
        
        // Load playlists list
        backToPlaylistsGrid();
        loadExplorerPlaylists();
    }
}

async function loadExplorerTracks(page = 1) {
    try {
        expTracksPage = page;
        const tbody = document.getElementById('exp-tracks-table-body');
        tbody.innerHTML = '<tr><td colspan="7" class="py-20 text-center animate-pulse text-[#b3b3b3]">Loading tracks...</td></tr>';
        
        let url = `/api/admin/tracks?page=${page}`;
        if (expTrackSearchQuery) url += `&search=${encodeURIComponent(expTrackSearchQuery)}`;
        if (expClusterFilterValue) url += `&cluster_id=${expClusterFilterValue}`;
        
        const res = await fetch(url);
        const data = await res.json();
        
        expTracksTotalPages = data.total_pages;
        
        if (data.tracks.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="py-20 text-center text-[#b3b3b3] font-semibold">No tracks found.</td></tr>';
            document.getElementById('exp-tracks-pagination-info').innerText = 'Showing 0-0 of 0 tracks';
            document.getElementById('exp-tracks-btn-prev').disabled = true;
            document.getElementById('exp-tracks-btn-next').disabled = true;
            return;
        }
        
        tbody.innerHTML = data.tracks.map((track, index) => {
            const num = (page - 1) * 20 + index + 1;
            const imgSeed = encodeURIComponent(track.track_name.replace(/\s/g,''));
            const imgUrl = `https://picsum.photos/seed/${imgSeed}/80/80`;
            const vibeName = CLUSTER_NAMES[track.cluster_id] || `Node ${track.cluster_id}`;
            
            return `
            <tr class="hover:bg-white/5 border-b border-white/5 transition-colors">
                <td class="py-3 px-4 text-center font-bold text-[#b3b3b3]">${num}</td>
                <td class="py-3 px-4 flex items-center gap-3">
                    <img src="${imgUrl}" class="w-8 h-8 rounded object-cover shadow-sm bg-white/5">
                    <div class="min-w-0">
                        <p class="font-bold text-white truncate max-w-[200px]" title="${track.track_name}">${track.track_name}</p>
                        <p class="text-[10px] text-[#b3b3b3] truncate max-w-[200px] mt-0.5" title="${track.artists}">${track.artists}</p>
                    </div>
                </td>
                <td class="py-3 px-4 text-[#1ed760] font-bold text-[10px]">${vibeName}</td>
                <td class="py-3 px-4 text-center text-[#b3b3b3] font-semibold">${track.popularity}</td>
                <td class="py-3 px-4 text-right font-bold text-white">${track.play_count}</td>
                <td class="py-3 px-4 text-right font-bold text-white">${track.listener_count}</td>
                <td class="py-3 px-4 text-right font-bold text-[#1ed760]">${track.favorite_count}</td>
            </tr>
            `;
        }).join('');
        
        const startItem = (page - 1) * 20 + 1;
        const endItem = Math.min(page * 20, data.total_tracks);
        document.getElementById('exp-tracks-pagination-info').innerText = `Showing ${startItem}-${endItem} of ${data.total_tracks} tracks`;
        
        document.getElementById('exp-tracks-btn-prev').disabled = page <= 1;
        document.getElementById('exp-tracks-btn-next').disabled = page >= data.total_pages;
    } catch(e) {
        console.error("Failed to load explorer tracks:", e);
    }
}

function handleTrackSearch(e) {
    expTrackSearchQuery = e.target.value;
    clearTimeout(expSearchTimeout);
    expSearchTimeout = setTimeout(() => {
        loadExplorerTracks(1);
    }, 300);
}

function handleClusterFilter(val) {
    expClusterFilterValue = val === "" ? "" : parseInt(val);
    loadExplorerTracks(1);
}

function changeExpTracksPage(direction) {
    const nextPage = expTracksPage + direction;
    if (nextPage >= 1 && nextPage <= expTracksTotalPages) {
        loadExplorerTracks(nextPage);
    }
}

async function loadExplorerPlaylists() {
    try {
        const grid = document.getElementById('exp-playlists-grid-view');
        grid.innerHTML = '<div class="col-span-full py-20 text-center animate-pulse text-[#b3b3b3]">Loading playlists...</div>';
        
        const res = await fetch('/api/playlists/curated');
        const playlists = await res.json();
        
        grid.innerHTML = playlists.map(pl => {
            const coverSeed = encodeURIComponent(pl.name.replace(/\s/g,''));
            const coverUrl = `https://picsum.photos/seed/${coverSeed}/300/300`;
            const safeId = String(pl.id).replace(/'/g, "\\'");
            const sourceBadge = pl.source === 'admin'
                ? '<span class="absolute top-3 left-3 bg-[#1ed760] text-black text-[9px] font-black uppercase tracking-wider px-2 py-1 rounded-full">Admin</span>'
                : '';
            
            return `
            <div onclick="viewPlaylistSongs('${safeId}')" class="bg-[#1f1f1f] hover:bg-[#282828] p-4 rounded border border-white/5 hover:border-[#1ed760]/20 transition-all cursor-pointer flex flex-col gap-3 group relative shadow-md">
                ${sourceBadge}
                <div class="aspect-square w-full rounded overflow-hidden relative shadow-md bg-white/5">
                    <img src="${coverUrl}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                    <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                        <button class="w-12 h-12 rounded-full bg-[#1ed760] text-black flex items-center justify-center shadow-lg transform translate-y-3 group-hover:translate-y-0 transition-all duration-300">
                            <!-- Eye icon -->
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                        </button>
                    </div>
                </div>
                <div class="min-w-0">
                    <h5 class="font-bold text-white text-sm truncate group-hover:text-[#1ed760] transition-colors">${adminEscapeHtml(pl.name)}</h5>
                    <p class="text-[10px] text-[#b3b3b3] mt-1 font-medium line-clamp-2 leading-relaxed" title="${adminEscapeHtml(pl.description)}">${adminEscapeHtml(pl.description)}</p>
                    <span class="text-[9px] text-[#1ed760] mt-2 font-semibold block uppercase tracking-wider">${pl.total_songs} songs</span>
                </div>
            </div>
            `;
        }).join('');
    } catch(e) {
        console.error("Failed to load curated playlists:", e);
    }
}

async function viewPlaylistSongs(playlistId) {
    const gridView = document.getElementById('exp-playlists-grid-view');
    const detailView = document.getElementById('exp-playlist-detail-view');
    
    gridView.classList.add('hidden');
    detailView.classList.remove('hidden');
    
    const tbody = document.getElementById('exp-playlist-songs-body');
    tbody.innerHTML = '<tr><td colspan="7" class="py-20 text-center animate-pulse text-[#b3b3b3]">Analyzing and loading track stats...</td></tr>';
    
    try {
        const res = await fetch(`/api/admin/playlists/${playlistId}/songs`);
        const data = await res.json();
        
        document.getElementById('exp-playlist-detail-title').innerText = `Playlist Details: ${data.name}`;
        document.getElementById('exp-playlist-name').innerText = data.name;
        document.getElementById('exp-playlist-desc').innerText = data.description;
        
        const coverSeed = encodeURIComponent(data.name.replace(/\s/g,''));
        document.getElementById('exp-playlist-cover').src = `https://picsum.photos/seed/${coverSeed}/300/300`;
        
        if (data.songs.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" class="py-20 text-center text-[#b3b3b3] font-semibold">No tracks found in this playlist.</td></tr>';
            return;
        }
        
        tbody.innerHTML = data.songs.map((song, index) => {
            const imgSeed = encodeURIComponent(song.track_name.replace(/\s/g,''));
            const imgUrl = `https://picsum.photos/seed/${imgSeed}/80/80`;
            const vibeName = CLUSTER_NAMES[song.cluster_id] || `Node ${song.cluster_id}`;
            
            return `
            <tr class="hover:bg-white/5 border-b border-white/5 transition-colors">
                <td class="py-3 px-4 text-center font-bold text-[#b3b3b3]">${index + 1}</td>
                <td class="py-3 px-4 flex items-center gap-3">
                    <img src="${imgUrl}" class="w-8 h-8 rounded object-cover shadow-sm bg-white/5">
                    <div class="min-w-0">
                        <p class="font-bold text-white truncate max-w-[200px]" title="${song.track_name}">${song.track_name}</p>
                        <p class="text-[10px] text-[#b3b3b3] truncate max-w-[200px] mt-0.5" title="${song.artists}">${song.artists}</p>
                    </div>
                </td>
                <td class="py-3 px-4 text-[#1ed760] font-bold text-[10px]">${vibeName}</td>
                <td class="py-3 px-4 text-center text-[#b3b3b3] font-semibold">${song.popularity}</td>
                <td class="py-3 px-4 text-right font-bold text-white">${song.play_count}</td>
                <td class="py-3 px-4 text-right font-bold text-white">${song.listener_count}</td>
                <td class="py-3 px-4 text-right font-bold text-[#1ed760]">${song.favorite_count}</td>
            </tr>
            `;
        }).join('');
    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-20 text-center text-red-500 font-semibold">Failed to load playlist track details.</td></tr>';
    }
}

function backToPlaylistsGrid() {
    const gridView = document.getElementById('exp-playlists-grid-view');
    const detailView = document.getElementById('exp-playlist-detail-view');
    
    gridView.classList.remove('hidden');
    detailView.classList.add('hidden');
}

function openAdminPlaylistCreateModal() {
    const modal = document.getElementById('admin-playlist-create-modal');
    const panel = document.getElementById('admin-playlist-create-panel');
    const picker = document.getElementById('admin-playlist-node-picker');
    if (!modal || !panel || !picker) return;

    document.getElementById('admin-playlist-name').value = '';
    document.getElementById('admin-playlist-description').value = '';
    document.getElementById('admin-playlist-color').value = '#1ed760';
    document.getElementById('admin-playlist-sort').value = 'popularity';
    document.getElementById('admin-playlist-limit').value = 50;
    document.getElementById('admin-playlist-all-nodes').checked = false;
    document.getElementById('admin-playlist-create-error').classList.add('hidden');

    picker.innerHTML = Object.entries(CLUSTER_NAMES).map(([id, name]) => `
        <label class="flex items-center gap-2 bg-white/5 hover:bg-white/10 border border-white/5 rounded px-3 py-2 text-[11px] font-bold text-white cursor-pointer transition-colors">
            <input type="checkbox" class="admin-playlist-node-checkbox accent-[#1ed760]" value="${id}">
            <span class="truncate">Node ${id} · ${adminEscapeHtml(name)}</span>
        </label>
    `).join('');
    toggleAdminPlaylistNodePicker(false);

    modal.classList.remove('opacity-0', 'pointer-events-none');
    panel.classList.remove('scale-95');
}

function closeAdminPlaylistCreateModal() {
    const modal = document.getElementById('admin-playlist-create-modal');
    const panel = document.getElementById('admin-playlist-create-panel');
    if (!modal || !panel) return;
    modal.classList.add('opacity-0', 'pointer-events-none');
    panel.classList.add('scale-95');
}

function toggleAdminPlaylistNodePicker(useAllNodes) {
    document.querySelectorAll('.admin-playlist-node-checkbox').forEach(cb => {
        cb.disabled = useAllNodes;
        cb.closest('label')?.classList.toggle('opacity-40', useAllNodes);
    });
}

async function submitAdminPlaylistCreate(event) {
    event.preventDefault();
    const errorEl = document.getElementById('admin-playlist-create-error');
    const submitBtn = document.getElementById('admin-playlist-create-submit');
    const useAllNodes = document.getElementById('admin-playlist-all-nodes').checked;
    const selectedNodes = Array.from(document.querySelectorAll('.admin-playlist-node-checkbox:checked'))
        .map(cb => parseInt(cb.value, 10));

    if (!useAllNodes && selectedNodes.length === 0) {
        errorEl.innerText = 'Choose at least one taste node, or enable "Use all nodes".';
        errorEl.classList.remove('hidden');
        return;
    }

    const payload = {
        name: document.getElementById('admin-playlist-name').value.trim(),
        description: document.getElementById('admin-playlist-description').value.trim(),
        color: document.getElementById('admin-playlist-color').value,
        sort: document.getElementById('admin-playlist-sort').value,
        limit: parseInt(document.getElementById('admin-playlist-limit').value, 10),
        cluster_ids: useAllNodes ? null : selectedNodes
    };

    errorEl.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.innerText = 'Creating...';

    try {
        const res = await fetch('/api/admin/playlists/curated', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.detail || 'Could not create playlist.');
        }

        closeAdminPlaylistCreateModal();
        await loadExplorerPlaylists();
        openAdminNotice('Playlist Created', `"${data.name}" is now available in the user app and search results.`);
    } catch (e) {
        errorEl.innerText = e.message || 'Could not create playlist.';
        errorEl.classList.remove('hidden');
    } finally {
        submitBtn.disabled = false;
        submitBtn.innerText = 'Create Playlist';
    }
}
