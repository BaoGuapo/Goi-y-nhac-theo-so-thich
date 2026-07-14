// Music Galaxy Scatter plot visualization & projection
// Supports 100k+ songs with zoom/pan via chartjs-plugin-zoom

const CLUSTER_COLORS = [
    '#1ed760', '#3d91ff', '#ff6b6b', '#ffd43b', '#cc5de8',
    '#ff922b', '#20c997', '#5c7cfa', '#f06595', '#a9e34b',
    '#51cf66', '#339af0', '#f783ac', '#ffc078', '#845ef7'
];

async function loadGalaxyMap() {
    // Show loading placeholder, hide chart
    const loadingEl = document.getElementById('galaxy-loading');
    const wrapperEl = document.getElementById('galaxy-canvas-wrapper');
    if (loadingEl) loadingEl.style.display = 'flex';
    if (wrapperEl) wrapperEl.style.display = 'none';

    const res = await fetch('/api/galaxy');
    const data = await res.json();

    // Update song count badge
    const countEl = document.getElementById('galaxy-song-count');
    if (countEl) countEl.textContent = data.songs.length.toLocaleString('en-US');

    // Build datasets grouped by cluster (pre-sorted from backend)
    const datasets = [];
    for (let c = 0; c < 15; c++) {
        const songsInCluster = data.songs.filter(s => s.cluster_id === c);
        datasets.push({
            label: `Node ${c}`,
            data: songsInCluster.map(s => ({
                x: s.x,
                y: s.y,
                label: `${s.track_name} — ${s.artists}`
            })),
            backgroundColor: CLUSTER_COLORS[c] + '55',  // 33% opacity
            borderColor: CLUSTER_COLORS[c],
            borderWidth: 0,         // no border for perf with 100k pts
            pointRadius: 2,
            pointHoverRadius: 6,
            zIndex: 1
        });
    }

    // Add centroid datasets (diamond shapes on top)
    data.centroids.forEach((centroid) => {
        datasets.push({
            label: `Centroid: ${centroid.name}`,
            data: [{ x: centroid.x, y: centroid.y, label: centroid.name }],
            backgroundColor: '#ffffff',
            borderColor: CLUSTER_COLORS[centroid.cluster_id],
            borderWidth: 3,
            pointRadius: 10,
            pointHoverRadius: 13,
            pointStyle: 'rectRot',
            zIndex: 10
        });
    });

    const ctx = document.getElementById('galaxyChart').getContext('2d');
    if (galaxyChartInstance) galaxyChartInstance.destroy();

    galaxyChartInstance = new Chart(ctx, {
        type: 'scatter',
        data: { datasets },
        options: {
            animation: false,           // disable for fast initial render
            responsive: true,
            maintainAspectRatio: false,
            elements: {
                point: { hoverBorderWidth: 2 }
            },
            scales: {
                x: {
                    grid: { color: 'rgba(255,255,255,0.04)' },
                    ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 9 } }
                },
                y: {
                    grid: { color: 'rgba(255,255,255,0.04)' },
                    ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 9 } }
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: '#1a1a1a',
                    borderColor: 'rgba(255,255,255,0.08)',
                    borderWidth: 1,
                    titleFont: { family: 'Montserrat', size: 11 },
                    bodyFont: { family: 'Montserrat', size: 10 },
                    padding: 10,
                    callbacks: {
                        label: function(context) {
                            if (context.raw.label) return context.raw.label;
                            return `(${context.raw.x.toFixed(2)}, ${context.raw.y.toFixed(2)})`;
                        },
                        title: function(items) {
                            return items[0].dataset.label;
                        }
                    }
                },
                zoom: {
                    zoom: {
                        wheel: { enabled: true, speed: 0.08 },
                        pinch: { enabled: true },
                        mode: 'xy',
                    },
                    pan: {
                        enabled: true,
                        mode: 'xy',
                        threshold: 5,
                    },
                    limits: {
                        x: { minRange: 0.1 },
                        y: { minRange: 0.1 }
                    }
                }
            }
        }
    });

    // Hide loading, show chart
    if (loadingEl) loadingEl.style.display = 'none';
    if (wrapperEl) wrapperEl.style.display = 'block';
}

// Zoom controls (called from HTML buttons)
function galaxyZoomIn() {
    if (galaxyChartInstance) galaxyChartInstance.zoom(1.3);
}
function galaxyZoomOut() {
    if (galaxyChartInstance) galaxyChartInstance.zoom(0.75);
}
function galaxyResetZoom() {
    if (galaxyChartInstance) galaxyChartInstance.resetZoom();
}

// ============================================================
// Galaxy Search System
// ============================================================

let _galaxySearchTimer = null;
let _searchResultsData = [];
let _searchActiveIdx = -1;
let _highlightDatasetIdx = -1;

/** Debounce wrapper — waits 280ms after user stops typing */
function galaxySearchDebounced(value) {
    const clearBtn = document.getElementById('galaxy-search-clear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !value);

    clearTimeout(_galaxySearchTimer);
    if (!value || value.trim().length < 1) {
        galaxyCloseDropdown();
        return;
    }
    const loadingSpan = document.getElementById('galaxy-search-loading');
    if (loadingSpan) loadingSpan.classList.remove('hidden');

    _galaxySearchTimer = setTimeout(() => galaxyDoSearch(value.trim()), 280);
}

/** Fetch /api/galaxy/search and render dropdown */
async function galaxyDoSearch(q) {
    const loadingSpan = document.getElementById('galaxy-search-loading');
    try {
        const res = await fetch(`/api/galaxy/search?q=${encodeURIComponent(q)}&limit=10`);
        _searchResultsData = await res.json();
    } catch(e) {
        _searchResultsData = [];
    }
    if (loadingSpan) loadingSpan.classList.add('hidden');
    galaxyRenderDropdown(_searchResultsData, q);
}

/** Render dropdown items */
function galaxyRenderDropdown(results, query) {
    const dropdown = document.getElementById('galaxy-search-dropdown');
    const container = document.getElementById('galaxy-search-results');
    if (!dropdown || !container) return;

    _searchActiveIdx = -1;

    if (!results.length) {
        container.innerHTML = `
            <div class="px-4 py-5 text-center text-[#b3b3b3]/60 text-sm">
                No matching tracks found
            </div>`;
        dropdown.classList.remove('hidden');
        return;
    }

    const highlight = (text) => {
        if (!text) return '';
        const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return text.replace(new RegExp(`(${escaped})`, 'gi'),
            '<mark class="bg-[#1ed760]/30 text-[#1ed760] rounded px-0.5">$1</mark>');
    };

    const stars = (pop) => {
        const filled = Math.round(pop / 20); // 0-5 stars out of 0-100
        return '★'.repeat(filled) + '☆'.repeat(5 - filled);
    };

    container.innerHTML = results.map((song, i) => {
        const clusterColor = CLUSTER_COLORS[song.cluster_id] || '#1ed760';
        return `
        <div class="galaxy-search-item px-4 py-3 flex items-center gap-3 cursor-pointer hover:bg-white/[0.06] transition-colors border-b border-white/[0.04] last:border-0"
             data-idx="${i}"
             onmouseenter="galaxySearchHighlightItem(${i})"
             onclick="galaxySelectResult(${i})">
            <div class="w-2 h-2 rounded-full flex-shrink-0" style="background:${clusterColor}; box-shadow: 0 0 6px ${clusterColor}88;"></div>
            <div class="flex-1 min-w-0">
                <div class="text-white text-sm font-semibold truncate">${highlight(song.track_name)}</div>
                <div class="text-[#b3b3b3] text-xs truncate mt-0.5">${highlight(song.artists)}</div>
                <div class="text-[9px] mt-0.5" style="color:${clusterColor}88;">${song.vibe_name}</div>
            </div>
            <div class="text-right flex-shrink-0">
                <div class="text-[10px] text-[#ffd43b]/70 tracking-wider">${stars(song.popularity)}</div>
                <div class="text-[9px] text-[#b3b3b3]/50 mt-0.5">${song.popularity}/100</div>
            </div>
        </div>`;
    }).join('');

    dropdown.classList.remove('hidden');
}

/** Highlight keyboard-active item */
function galaxySearchHighlightItem(idx) {
    _searchActiveIdx = idx;
    document.querySelectorAll('.galaxy-search-item').forEach((el, i) => {
        el.classList.toggle('bg-white/[0.08]', i === idx);
    });
}

/** Keyboard nav in dropdown */
function galaxySearchKeyNav(e) {
    const dropdown = document.getElementById('galaxy-search-dropdown');
    const isOpen = dropdown && !dropdown.classList.contains('hidden');

    if (e.key === 'Escape') { galaxyCloseDropdown(); return; }
    if (!isOpen || !_searchResultsData.length) return;

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        _searchActiveIdx = Math.min(_searchActiveIdx + 1, _searchResultsData.length - 1);
        galaxySearchHighlightItem(_searchActiveIdx);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        _searchActiveIdx = Math.max(_searchActiveIdx - 1, 0);
        galaxySearchHighlightItem(_searchActiveIdx);
    } else if (e.key === 'Enter' && _searchActiveIdx >= 0) {
        e.preventDefault();
        galaxySelectResult(_searchActiveIdx);
    }
}

/** User clicks or presses Enter on a result */
function galaxySelectResult(idx) {
    const song = _searchResultsData[idx];
    if (!song) return;

    // Update input and close dropdown
    const input = document.getElementById('galaxy-search-input');
    if (input) input.value = `${song.track_name} — ${song.artists}`;
    galaxyCloseDropdown();

    // Navigate to the song on the galaxy map
    galaxyFocusPoint(song.x, song.y, song.cluster_id, `${song.track_name} — ${song.artists}`);
}

/** Close and clear dropdown */
function galaxyCloseDropdown() {
    const dropdown = document.getElementById('galaxy-search-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
    _searchResultsData = [];
    _searchActiveIdx = -1;
}

/** Clear search completely */
function galaxyClearSearch() {
    const input = document.getElementById('galaxy-search-input');
    if (input) input.value = '';
    document.getElementById('galaxy-search-clear')?.classList.add('hidden');
    galaxyCloseDropdown();
    galaxyRemoveHighlight();
    if (galaxyChartInstance) galaxyChartInstance.resetZoom();
}

/**
 * Pan + Zoom the chart to center on (x, y), then show a pulsing highlight ring.
 * The ring dissolves after ~3 seconds.
 */
function galaxyFocusPoint(x, y, clusterId, label) {
    if (!galaxyChartInstance) return;

    // Remove any existing highlight
    galaxyRemoveHighlight();

    // Calculate zoom window: tight enough to distinguish the point clearly
    const margin = 1.5;
    galaxyChartInstance.zoomScale('x', { min: x - margin, max: x + margin });
    galaxyChartInstance.zoomScale('y', { min: y - margin, max: y + margin });

    const clusterColor = CLUSTER_COLORS[clusterId] || '#1ed760';

    // Add a pulsing highlight dataset (large ring) at the target
    _highlightDatasetIdx = galaxyChartInstance.data.datasets.length;
    galaxyChartInstance.data.datasets.push({
        label: '__highlight__',
        data: [{ x, y, label }],
        backgroundColor: clusterColor + '30',
        borderColor: clusterColor,
        borderWidth: 3,
        pointRadius: 18,
        pointHoverRadius: 20,
        showLine: false,
        zIndex: 30
    });
    galaxyChartInstance.update('none');

    // Pulse animation: shrink → grow → shrink
    let size = 18;
    let growing = false;
    const pulse = setInterval(() => {
        if (!galaxyChartInstance?.data?.datasets[_highlightDatasetIdx]) {
            clearInterval(pulse);
            return;
        }
        size = growing ? size + 1 : size - 1;
        if (size <= 12) growing = true;
        if (size >= 22) growing = false;
        galaxyChartInstance.data.datasets[_highlightDatasetIdx].pointRadius = size;
        galaxyChartInstance.update('none');
    }, 60);

    // Remove highlight after 3 seconds
    setTimeout(() => {
        clearInterval(pulse);
        galaxyRemoveHighlight();
    }, 3000);
}

/** Remove the search highlight dataset */
function galaxyRemoveHighlight() {
    if (!galaxyChartInstance?.data?.datasets) return;
    const idx = galaxyChartInstance.data.datasets.findIndex(d => d.label === '__highlight__');
    if (idx !== -1) {
        galaxyChartInstance.data.datasets.splice(idx, 1);
        galaxyChartInstance.update('none');
    }
    _highlightDatasetIdx = -1;
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
    if (!document.getElementById('galaxy-search-container')?.contains(e.target)) {
        galaxyCloseDropdown();
    }
});


// ============================================================
// Simulate Add Song & 3-Phase Fly-in Animation
// ============================================================
async function simulateAddSong() {
    const track_name = document.getElementById('sim-title').value.trim();
    const artists = document.getElementById('sim-artist').value.trim();
    const energy = parseFloat(document.getElementById('sim-energy').value);
    const speechiness = parseFloat(document.getElementById('sim-speech').value);
    const acousticness = parseFloat(document.getElementById('sim-acoustic').value);
    const instrumentalness = parseFloat(document.getElementById('sim-instrumental').value);
    const liveness = parseFloat(document.getElementById('sim-liveness').value);
    const danceability = parseFloat(document.getElementById('sim-dance').value);
    const valence = parseFloat(document.getElementById('sim-valence').value);

    if (!track_name || !artists) {
        if (typeof openAdminNotice === 'function') {
            openAdminNotice('Missing Track Details', 'Please enter both track title and artist.', 'error');
        }
        return;
    }

    const payload = {
        track_name,
        artists,
        danceability,
        energy,
        loudness: -6.0 - Math.random() * 4.0,
        speechiness,
        acousticness,
        instrumentalness,
        liveness,
        valence,
        tempo: 90 + Math.random() * 60,
        popularity: 50
    };

    const res = await fetch('/api/admin/add-song', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    if (!res.ok) {
        if (typeof openAdminNotice === 'function') {
            openAdminNotice('Upload Failed', 'Failed to add the simulated track.', 'error');
        }
        return;
    }

    const data = await res.json();

    // === PHASE 1: Tạo chấm to sáng ở trung tâm ===
    const clusterColor = CLUSTER_COLORS[data.cluster_id] || '#1ed760';
    const tempDatasetIndex = galaxyChartInstance.data.datasets.length;
    galaxyChartInstance.data.datasets.push({
        label: '__temp_new__',
        data: [{ x: 0, y: 0 }],
        backgroundColor: '#ffffff',
        borderColor: clusterColor,
        borderWidth: 3,
        pointRadius: 14,
        pointHoverRadius: 16,
        showLine: false,
        zIndex: 20
    });
    galaxyChartInstance.update('none'); // no animation

    // === PHASE 2: Bay vào tọa độ đích ===
    setTimeout(() => {
        if (!galaxyChartInstance?.data?.datasets[tempDatasetIndex]) return;
        galaxyChartInstance.data.datasets[tempDatasetIndex].data[0].x = data.x;
        galaxyChartInstance.data.datasets[tempDatasetIndex].data[0].y = data.y;
        galaxyChartInstance.update();

        // === PHASE 3: Hòa vào cluster - trở thành chấm thường ===
        setTimeout(() => {
            if (!galaxyChartInstance?.data?.datasets) return;

            // Xóa dataset tạm
            const idx = galaxyChartInstance.data.datasets.findIndex(d => d.label === '__temp_new__');
            if (idx !== -1) galaxyChartInstance.data.datasets.splice(idx, 1);

            // Thêm điểm vào đúng dataset cluster (index 0..14 = cluster 0..14)
            const clusterDatasetIndex = data.cluster_id;
            if (galaxyChartInstance.data.datasets[clusterDatasetIndex]) {
                galaxyChartInstance.data.datasets[clusterDatasetIndex].data.push({
                    x: data.x,
                    y: data.y,
                    label: `${data.track_name} — ${data.artists} (${data.vibe_name})`
                });
            }

            galaxyChartInstance.update('none');
        }, 800);
    }, 100);

    if (typeof openAdminNotice === 'function') {
        openAdminNotice(
            'Track Uploaded',
            `Track normalized and clustered. Assigned node: "${data.vibe_name}". Check the map to see the point move into its node.`
        );
    }
}
