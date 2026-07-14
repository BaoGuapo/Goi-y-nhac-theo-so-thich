// Taste Journey (Music Taste Drift timeline wrapped)

async function loadUserDrift() {
    try {
        const res = await fetch(`/api/drift/${encodeURIComponent(currentUser)}`);
        const data = await res.json();
        
        document.getElementById('user-drift-summary').innerText = data.wrapped_summary;
        document.getElementById('user-drift-start').innerText = data.start_vibe.split(' ')[0] || data.start_vibe;
        document.getElementById('user-drift-end').innerText = data.end_vibe.split(' ')[0] || data.end_vibe;

        const days = [...new Set(data.timeline.map(t => t.day))].sort();
        const activeClusters = [...new Set(data.timeline.map(t => t.cluster_id))];

        const clusterColors = [
            '#1ed760', '#3d91ff', '#ff6b6b', '#ffd43b', '#cc5de8',
            '#ff922b', '#20c997', '#5c7cfa', '#f06595', '#a9e34b',
            '#51cf66', '#339af0', '#f783ac', '#ffc078', '#845ef7'
        ];

        const datasets = activeClusters.map(cId => {
            const nameSample = data.timeline.find(t => t.cluster_id === cId);
            const clusterName = nameSample ? nameSample.cluster_name : `Cluster ${cId}`;
            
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

        const ctx = document.getElementById('userDriftChart').getContext('2d');
        if (userDriftChartInstance) userDriftChartInstance.destroy();

        userDriftChartInstance = new Chart(ctx, {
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
        console.error("Error loading taste drift:", e);
    }
}
