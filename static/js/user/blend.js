// Duo Blend Mix Functionality

function generateBlend() {
    if (!currentUser) {
        document.getElementById('login-overlay').classList.remove('hidden');
        return;
    }
    const user2 = document.getElementById('blend-user2').value.trim();
    if(!user2) {
        showCustomAlert('Please enter a friend\'s name to blend!');
        return;
    }
    
    document.getElementById('blend-user1').value = currentUser;
    
    // Show loading state
    const resultsEl = document.getElementById('blend-results');
    if (resultsEl) resultsEl.classList.remove('hidden');
    const scoreEl = document.getElementById('blend-similarity-score');
    if (scoreEl) scoreEl.innerText = '...';
    const vibeEl = document.getElementById('blend-vibe-tag');
    if (vibeEl) vibeEl.innerText = 'Analyzing...';
    const gridEl = document.getElementById('blend-songs-grid');
    if (gridEl) gridEl.innerHTML = '<div class="col-span-full text-center text-[#b3b3b3] animate-pulse py-10">Blending music tastes...</div>';
    
    fetchBlendResults(currentUser, user2);
}

async function fetchBlendResults(u1, u2) {
    try {
        const res = await fetch(`/api/blend?user1=${encodeURIComponent(u1)}&user2=${encodeURIComponent(u2)}`);
        if(res.ok) {
            const data = await res.json();
            
            document.getElementById('blend-results').classList.remove('hidden');
            document.getElementById('blend-similarity-score').innerText = `${data.similarity}%`;
            document.getElementById('blend-vibe-tag').innerText = data.vibe_description;
            
            document.getElementById('blend-match-desc').innerHTML = `You and <span class="text-white font-bold">${data.user2}</span> are a <span class="text-[#1ed760] font-black">${data.similarity}%</span> match in music taste. You both enjoy: <span class="text-white font-bold">${data.vibe_description}</span>.`;
            
            currentSectionSongs = data.recommendations;
            
            // Use explicit callback to avoid passing array index as customImgUrl
            document.getElementById('blend-songs-grid').innerHTML = data.recommendations.map(song => generateCard(song)).join('');
        } else {
            const errText = await res.text().catch(() => '');
            console.error('Blend API error:', res.status, errText);
            showCustomAlert('Error blending music taste. Make sure the username is correct and both users have listening history!');
        }
    } catch(e) {
        console.error('Blend fetch error:', e);
        showCustomAlert('Server connection error! Check the console for details.');
    }
}
