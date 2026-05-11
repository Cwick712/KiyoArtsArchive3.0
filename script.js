/* * KIYO_ARCHIVE v3.0.5 - Pro Museum Engine (Smooth Transit Edition)
 * Features: Anti-Flicker Swap, Hidden-until-loaded video logic, & Particle System.
 */

// 1. Initialize Particles
if (typeof particlesJS !== 'undefined') {
    particlesJS("particles-js", {
        "particles": {
            "number": { "value": 80, "density": { "enable": true, "value_area": 800 } },
            "color": { "value": "#74d1f6" },
            "shape": { "type": "circle" },
            "opacity": { "value": 0.5 },
            "size": { "value": 3, "random": true },
            "line_linked": { "enable": true, "distance": 150, "color": "#ffffff", "opacity": 0.4, "width": 1 },
            "move": { "enable": true, "speed": 4, "direction": "none" }
        },
        "interactivity": { "events": { "onclick": { "enable": true, "mode": "push" }, "resize": true } },
        "retina_detect": true
    });
}

// 2. Utility Functions
function decodeFBString(str) {
    if (!str) return "";
    try { return decodeURIComponent(escape(str)); } catch (e) { return str; }
}

function linkify(text) {
    if (!text) return "";
    const urlPattern = /(\b(https?|ftp|file):\/\/[-A-Z0-9+&@#\/%?=~_|!:,.;]*[-A-Z0-9+&@#\/%=~_|])|(\b[A-Z0-9._%+-]+\.(?:com|org|net|gov|io|art|shop|biz)\b([-A-Z0-9+&@#\/%?=~_|!:,.;]*[-A-Z0-9+&@#\/%=~_|])?)/ig;
    return text.replace(urlPattern, (url) => {
        let fullUrl = url.match(/^https?:\/\//i) ? url : 'https://' + url;
        return `<a href="${fullUrl}" target="_blank" class="museum-link">${url}</a>`;
    });
}

// 3. Main Engine
async function renderMuseum(filterType = 'all') {
    try {
        const gallery = document.querySelector('#gallery');
        if (!gallery) return;

        // --- STEP A: FADE OUT CURRENT CONTENT ---
        gallery.style.opacity = '0.4';
        gallery.style.transition = 'opacity 0.2s ease-in-out';

        const basePath = "./this_profile's_activity_across_facebook/posts/";
        const [postsResponse] = await Promise.all([
            fetch(`${basePath}profile_posts_1.json`).catch(() => ({ ok: false }))
        ]);

        let allContent = [];
        if (postsResponse.ok) allContent = [...await postsResponse.json()];
        allContent.sort((a, b) => b.timestamp - a.timestamp);

        // --- STEP B: BUILD FRAGMENT IN MEMORY ---
        // Using a DocumentFragment prevents the browser from re-rendering for every card
        const fragment = document.createDocumentFragment();
        const seenFingerprints = new Set(); 

        allContent.forEach((item) => {
            const rawText = (item.data && item.data[0] && item.data[0].post) ? item.data[0].post : "";
            const text = decodeFBString(rawText).trim();
            const attachments = item.attachments || [];
            
            const hasValidMedia = attachments.some(at => 
                at.data && at.data.some(m => (m.media && m.media.uri) || m.uri)
            );
            const hasValidText = /[a-zA-Z0-9]/.test(text);

            if (!hasValidText && !hasValidMedia) return;
            if (text.includes("{{product.brand}}")) return;

            const timestamp = item.timestamp;
            const dateObj = new Date(timestamp * 1000);
            const dateDisplay = dateObj.toLocaleDateString('en-US', {
                year: 'numeric', month: 'long', day: 'numeric'
            });

            const fingerprint = `${dateDisplay}-${text.substring(0, 30)}-${Math.floor(timestamp / 3600)}`;
            if (seenFingerprints.has(fingerprint)) return; 
            seenFingerprints.add(fingerprint);

            let mediaHtml = "";
            let hasVideo = false;
            let hasPhoto = false;

            if (hasValidMedia) {
                attachments[0].data.forEach(mediaItem => {
                    const uri = mediaItem.media ? mediaItem.media.uri : (mediaItem.uri || "");
                    if (!uri) return;

                    let cleanPath = uri;
                    const standardFolders = ['album/', 'media/'];
                    for (let folder of standardFolders) {
                        const idx = uri.indexOf(folder);
                        if (idx !== -1) { 
                            cleanPath = `${basePath}${uri.substring(idx)}`; 
                            break; 
                        }
                    }

                    const isVideo = cleanPath.toLowerCase().match(/\.(mp4|mov|webm|ogg)$/);

                    if (isVideo) {
                        hasVideo = true;
                        mediaHtml += `
                            <video controls muted preload="metadata" class="museum-piece video-loading" 
                                style="opacity: 0; transition: opacity 0.3s;"
                                onerror="this.closest('.exhibit-container').remove()" 
                                onloadeddata="if(this.duration > 0) { this.style.opacity = '1'; this.classList.remove('video-loading'); } else { this.closest('.exhibit-container').remove(); }">
                                <source src="${cleanPath}" type="video/mp4">
                            </video>`;
                    } else {
                        hasPhoto = true;
                        mediaHtml += `<img src="${cleanPath}" loading="lazy" class="museum-piece" onerror="this.closest('.exhibit-container').remove()">`;
                    }
                });
            }

            if (filterType === 'photos' && !hasPhoto) return;
            if (filterType === 'videos' && !hasVideo) return;
            if (filterType === 'text' && (hasPhoto || hasVideo)) return;

            const typeLabel = hasVideo ? "VIDEO" : (hasPhoto ? "PHOTO" : "TEXT");
            const labelClass = hasVideo ? "tag-video" : (hasPhoto ? "tag-photo" : "tag-text");

            const card = document.createElement('div');
            card.className = 'exhibit-container';
            card.dataset.mediaRequired = (hasVideo || hasPhoto) ? "true" : "false";

            card.innerHTML = `
                <details class="museum-folder">
                    <summary class="folder-header">
                        <div class="header-left">
                            <span class="date-text">${dateDisplay}</span>
                            <span class="post-type-tag ${labelClass}">${typeLabel}</span>
                        </div>
                        <span class="folder-status">[ + ]</span>
                    </summary>
                    <div class="folder-content">
                        <div class="media-container">${mediaHtml}</div>
                        ${text ? `<p class="caption">${linkify(text)}</p>` : ''}
                    </div>
                </details>
            `;
            fragment.appendChild(card);
        });

        // --- STEP C: SWAP CONTENT ---
        gallery.innerHTML = ''; 
        gallery.appendChild(fragment);
        
        // Immediate fade back in
        gallery.style.opacity = '1';

        setupObserver();

        // Safety scan remains, but because we used a fragment, the "jump" is minimized
        setTimeout(() => {
            document.querySelectorAll('.exhibit-container').forEach(card => {
                const container = card.querySelector('.media-container');
                const isMediaPost = card.dataset.mediaRequired === "true";
                const loadingVideo = card.querySelector('.video-loading');
                if (isMediaPost && (!container || container.children.length === 0 || loadingVideo)) {
                    card.remove();
                }
            });
        }, 800);

    } catch (error) {
        console.error("Archive Error:", error);
        gallery.style.opacity = '1';
    }
}

// 4. Observer for Dynamic Removal
function setupObserver() {
    const observer = new MutationObserver((mutations) => {
        mutations.forEach(mutation => {
            if (mutation.removedNodes.length > 0) {
                const container = mutation.target;
                if (container.classList?.contains('media-container')) {
                    const card = container.closest('.exhibit-container');
                    if (card && container.children.length === 0 && card.dataset.mediaRequired === "true") {
                        card.remove(); 
                    }
                }
            }
        });
    });
    document.querySelectorAll('.media-container').forEach(c => observer.observe(c, { childList: true }));
}

// 5. Interaction Listeners
document.addEventListener('click', (e) => {
    const el = e.target;

    // Handle Tab Clicking
    if (el.classList.contains('museum-tab')) {
        document.querySelectorAll('.museum-tab').forEach(t => t.classList.remove('active'));
        el.classList.add('active');
        renderMuseum(el.dataset.filter);
    }

    // NEW: Handle Zoom Trigger
    if (el.tagName === 'IMG' && el.classList.contains('museum-piece')) {
        const overlay = document.createElement('div');
        overlay.className = 'zoom-overlay';
        overlay.innerHTML = `
            <span class="zoom-close">&times;</span>
            <img src="${el.src}">
        `;
        
        // Close when clicking background or X
        overlay.onclick = () => overlay.remove();
        // Prevent closing when clicking the image itself
        overlay.querySelector('img').onclick = (event) => event.stopPropagation();
        
        document.body.appendChild(overlay);
    }

    // Handle Summary/Video logic
    if (e.target.closest('summary')) {
        const det = e.target.closest('details');
        if (det && det.open) {
            det.querySelectorAll('video').forEach(v => v.pause());
        }
    }
});

// Initial Render
renderMuseum();