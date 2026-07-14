// Admin Radar Charts & Taste Drift Line Charts

function updateChart(clusterId) {
    const data = clusterData.find(c => c.cluster_id == clusterId);
    if (!data) return;

    document.getElementById('c-size').innerText = data.track_count.toLocaleString() + ' entities';
    document.getElementById('c-tempo').innerText = data.metrics['Tempo (BPM)'];
    document.getElementById('c-loudness').innerText = data.metrics['Loudness (dB)'];
    document.getElementById('c-popularity').innerText = data.metrics['Avg Popularity'] + ' / 100';
    document.getElementById('c-pop-bar').style.width = `${data.metrics['Avg Popularity']}%`;
    document.getElementById('c-top-track').innerText = data.top_track.name;
    document.getElementById('c-top-artist').innerText = data.top_track.artist;

    const labels = Object.keys(data.radar_data);
    const values = Object.values(data.radar_data);

    if (radarChart) radarChart.destroy();

    const ctx = document.getElementById('clusterRadarChart').getContext('2d');
    const gradient = 'rgba(30, 215, 96, 0.35)';

    radarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels.map(l => l.toUpperCase()),
            datasets: [{
                label: `Feature Metrics`,
                data: values,
                fill: true,
                backgroundColor: gradient,
                borderColor: '#1ed760',
                borderWidth: 2,
                pointBackgroundColor: '#1ed760',
                pointBorderColor: '#ffffff',
                pointHoverBackgroundColor: '#ffffff',
                pointHoverBorderColor: '#1ed760',
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    angleLines: { color: 'rgba(255, 255, 255, 0.1)' },
                    grid: { color: 'rgba(255, 255, 255, 0.08)', circular: true, lineWidth: 1.5 },
                    pointLabels: { color: '#b3b3b3', font: { family: 'Montserrat', size: 10, weight: '700', letterSpacing: 1 } },
                    ticks: { display: false },
                    suggestedMin: 0,
                    suggestedMax: 1
                }
            },
            plugins: {
                legend: { display: false },
                tooltip: { backgroundColor: '#181818', titleFont: { family: 'Montserrat' }, bodyFont: { family: 'Montserrat', size: 13 }, padding: 12, cornerRadius: 8, boxPadding: 6 }
            }
        }
    });
}

// Taste Drift line chart
async function loadDriftData(username) {
    const res = await fetch(`/api/drift/${encodeURIComponent(username)}`);
    const data = await res.json();

    // Populate Wrapped summary text
    document.getElementById('drift-summary-text').innerText = data.wrapped_summary;
    document.getElementById('drift-start-val').innerText = data.start_vibe.split(' ')[0] || data.start_vibe;
    document.getElementById('drift-end-val').innerText = data.end_vibe.split(' ')[0] || data.end_vibe;

    // Prepare line chart datasets
    const days = [...new Set(data.timeline.map(t => t.day))].sort();
    const activeClusters = [...new Set(data.timeline.map(t => t.cluster_id))];

    const clusterColors = [
        '#1ed760', '#3d91ff', '#ff6b6b', '#ffd43b', '#cc5de8',
        '#ff922b', '#20c997', '#5c7cfa', '#f06595', '#a9e34b',
        '#51cf66', '#339af0', '#f783ac', '#ffc078', '#845ef7'
    ];

    const datasets = activeClusters.map(cId => {
        const nameSample = data.timeline.find(t => t.cluster_id === cId);
        const clusterName = nameSample ? nameSample.cluster_name : `Node ${cId}`;
        
        const values = days.map(d => {
            const match = data.timeline.find(t => t.day === d && t.cluster_id === cId);
            return match ? match.count : 0;
        });

        return {
            label: clusterName,
            data: values,
            borderColor: clusterColors[cId],
            backgroundColor: clusterColors[cId] + '1A', 
            tension: 0.4,
            borderWidth: 2.5,
            pointRadius: 4,
            fill: true
        };
    });

    const ctx = document.getElementById('driftChart').getContext('2d');
    if (driftChartInstance) driftChartInstance.destroy();

    driftChartInstance = new Chart(ctx, {
        type: 'line',
        data: { labels: days, datasets: datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 10 } } },
                y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#b3b3b3', font: { family: 'Montserrat', size: 10 } } }
            },
            plugins: {
                legend: {
                    labels: { color: '#ffffff', font: { family: 'Montserrat', size: 10, weight: 'bold' } },
                    position: 'bottom'
                },
                tooltip: { backgroundColor: '#181818', titleFont: { family: 'Montserrat' }, bodyFont: { family: 'Montserrat', size: 12 } }
            }
        }
    });
}
