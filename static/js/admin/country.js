// ============================================================
// Country Trends Analytics
// Admin panel: country-level music trends
// ============================================================

const CLUSTER_COLORS_CT = [
    '#1ed760', '#3d91ff', '#ff6b6b', '#ffd43b', '#cc5de8',
    '#ff922b', '#20c997', '#5c7cfa', '#f06595', '#a9e34b',
    '#51cf66', '#339af0', '#f783ac', '#ffc078', '#845ef7'
];

/**
 * Main entry: load trends for a country and render the UI.
 * Called by the country selector onchange, and on page init.
 */
async function loadCountryTrends(country) {
    // Reset panels to loading state
    document.getElementById('ct-users').textContent = '--';
    document.getElementById('ct-plays').textContent = '--';
    document.getElementById('ct-songs').textContent = '--';
    document.getElementById('ct-top-tracks').innerHTML =
        '<div class="text-xs text-[#b3b3b3]/50 animate-pulse py-4 text-center">Loading...</div>';
    document.getElementById('ct-top-artists').innerHTML =
        '<div class="text-xs text-[#b3b3b3]/50 animate-pulse py-2 text-center">Loading...</div>';
    document.getElementById('ct-cluster-dist').innerHTML =
        '<div class="text-xs text-[#b3b3b3]/50 animate-pulse py-2 text-center">Loading...</div>';

    try {
        const res  = await fetch(`/api/admin/country-trends?country=${encodeURIComponent(country)}`);
        const data = await res.json();
        renderCountryTrends(data);
    } catch (e) {
        console.error('Country trends fetch error:', e);
    }
}

/** Render all panels from the API response */
function renderCountryTrends(data) {
    // ── Stats bar ──────────────────────────────────────────
    document.getElementById('ct-users').textContent = (data.total_users || 0).toLocaleString('en-US');
    document.getElementById('ct-plays').textContent = (data.total_plays || 0).toLocaleString('en-US');
    document.getElementById('ct-songs').textContent = (data.unique_songs || 0).toLocaleString('en-US');

    // ── Top 10 Tracks ─────────────────────────────────────
    const tracksEl  = document.getElementById('ct-top-tracks');
    const maxPlays  = data.top_tracks.length ? data.top_tracks[0].play_count : 1;

    if (!data.top_tracks.length) {
        tracksEl.innerHTML = '<div class="text-xs text-[#b3b3b3]/50 py-4 text-center">No data yet</div>';
    } else {
        tracksEl.innerHTML = data.top_tracks.map((t, i) => {
            const clusterColor = t.cluster_id >= 0 ? (CLUSTER_COLORS_CT[t.cluster_id] || '#b3b3b3') : '#b3b3b3';
            const barWidth     = Math.max(4, Math.round(t.play_count / maxPlays * 100));
            const medal        = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `<span class="text-[#b3b3b3]/60 font-bold text-xs">${i + 1}</span>`;
            return `
            <div class="flex items-center gap-3 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.04] rounded-xl px-4 py-2.5 transition-colors group">
                <div class="w-6 text-center flex-shrink-0 text-base">${medal}</div>
                <div class="flex-1 min-w-0">
                    <div class="text-white text-xs font-bold truncate">${escapeHtml(t.track_name)}</div>
                    <div class="flex items-center gap-2 mt-1">
                        <div class="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                            <div class="h-full rounded-full transition-all" style="width:${barWidth}%;background:${clusterColor};"></div>
                        </div>
                        <span class="text-[9px] font-bold text-[#b3b3b3]/70 flex-shrink-0">${t.play_count.toLocaleString('en-US')} plays</span>
                    </div>
                </div>
                <div class="flex-shrink-0">
                    <span class="text-[9px] font-bold px-2 py-0.5 rounded-full border" style="color:${clusterColor};border-color:${clusterColor}44;background:${clusterColor}11;">${escapeHtml(t.cluster_name.split(' ').slice(-1)[0])}</span>
                </div>
            </div>`;
        }).join('');
    }

    // ── Top Artists ───────────────────────────────────────
    const artistsEl  = document.getElementById('ct-top-artists');
    const maxAPlays  = data.top_artists.length ? data.top_artists[0].play_count : 1;

    if (!data.top_artists.length) {
        artistsEl.innerHTML = '<div class="text-xs text-[#b3b3b3]/50 py-2 text-center">No data yet</div>';
    } else {
        artistsEl.innerHTML = data.top_artists.slice(0, 6).map((a, i) => {
            const barWidth = Math.max(4, Math.round(a.play_count / maxAPlays * 100));
            return `
            <div class="flex items-center gap-2">
                <span class="text-[9px] text-[#b3b3b3]/50 w-4 text-right flex-shrink-0">${i + 1}</span>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between mb-0.5">
                        <span class="text-xs font-bold text-white truncate">${escapeHtml(a.artists)}</span>
                        <span class="text-[9px] text-[#b3b3b3]/60 ml-2 flex-shrink-0">${a.play_count.toLocaleString('en-US')}</span>
                    </div>
                    <div class="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div class="h-full bg-[#1ed760] rounded-full" style="width:${barWidth}%"></div>
                    </div>
                </div>
            </div>`;
        }).join('');
    }

    // ── Cluster Distribution ──────────────────────────────
    const clusterEl = document.getElementById('ct-cluster-dist');
    const topClusters = data.cluster_distribution.slice(0, 5);

    if (!topClusters.length) {
        clusterEl.innerHTML = '<div class="text-xs text-[#b3b3b3]/50 py-2 text-center">No data yet</div>';
    } else {
        clusterEl.innerHTML = topClusters.map((c, i) => {
            const color = CLUSTER_COLORS_CT[c.cluster_id] || '#b3b3b3';
            return `
            <div class="flex items-center gap-2">
                <div class="w-2 h-2 rounded-full flex-shrink-0" style="background:${color};box-shadow:0 0 5px ${color}88;"></div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center justify-between mb-0.5">
                        <span class="text-[10px] font-bold truncate" style="color:${color};">${escapeHtml(c.cluster_name)}</span>
                        <span class="text-[9px] text-[#b3b3b3]/60 ml-1 flex-shrink-0">${c.percentage}%</span>
                    </div>
                    <div class="h-1 bg-white/10 rounded-full overflow-hidden">
                        <div class="h-full rounded-full" style="width:${c.percentage}%;background:${color};"></div>
                    </div>
                </div>
            </div>`;
        }).join('');
    }
}

/** HTML escape helper */
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Auto-load Vietnam on page start (called from main.js or DOMContentLoaded)
document.addEventListener('DOMContentLoaded', () => {
    const sel = document.getElementById('country-selector');
    if (sel) loadCountryTrends(sel.value || 'Vietnam');
});
