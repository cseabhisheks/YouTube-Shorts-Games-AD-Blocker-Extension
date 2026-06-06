// Inject invisible ad blocker into page context immediately
function injectAdblockScript() {
    if (document.getElementById('shortsblock-ad-interceptor')) return;
    
    const script = document.createElement('script');
    script.id = 'shortsblock-ad-interceptor';
    script.textContent = `
        (function() {
            function isAdBlockingEnabled() {
                return window.__shortsblock_blockAds !== false; 
            }

            function removeAds(data) {
                if (!data || !isAdBlockingEnabled()) return data;
                try {
                    if (data.adPlacements) delete data.adPlacements;
                    if (data.playerAds) delete data.playerAds;
                    if (data.playbackTracking && data.playbackTracking.pageadViewthroughConversionCommand) {
                        delete data.playbackTracking.pageadViewthroughConversionCommand;
                    }
                } catch (e) {}
                return data;
            }

            const originalFetch = window.fetch;
            window.fetch = async function(...args) {
                const response = await originalFetch.apply(this, args);
                const url = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url ? args[0].url : '');
                
                if (isAdBlockingEnabled() && (url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next'))) {
                    try {
                        const clone = response.clone();
                        const data = await clone.json();
                        removeAds(data);
                        return new Response(JSON.stringify(data), {
                            status: response.status,
                            statusText: response.statusText,
                            headers: response.headers
                        });
                    } catch (e) {}
                }
                return response;
            };

            let originalYtInitialPlayerResponse = window.ytInitialPlayerResponse;
            Object.defineProperty(window, 'ytInitialPlayerResponse', {
                get: function() { return originalYtInitialPlayerResponse; },
                set: function(val) {
                    removeAds(val);
                    originalYtInitialPlayerResponse = val;
                }
            });
        })();
    `;
    
    try {
        if (document.documentElement) {
            document.documentElement.appendChild(script);
            script.remove();
        }
    } catch (e) {
        console.error("ShortsBlocker: Failed to inject adblock script", e);
    }
}
injectAdblockScript();

function syncAdBlockStateToPage() {
    try {
        const script = document.createElement('script');
        script.textContent = `window.__shortsblock_blockAds = ${blockAds};`;
        if (document.documentElement) {
            document.documentElement.appendChild(script);
            script.remove();
        }
    } catch (e) {
        console.error("ShortsBlocker: Failed to sync ad block state", e);
    }
}

let blockShorts = true;
let blockGames = true;
let blockAds = true;

// Read initial state from Chrome Storage
try {
    chrome.storage.local.get(['blockShorts', 'blockGames', 'blockAds'], (result) => {
        blockShorts = result.blockShorts !== false;
        blockGames = result.blockGames !== false;
        blockAds = result.blockAds !== false;
        syncAdBlockStateToPage();
        applyStateClasses();
        runRemovalLogic();
        checkAndShowToast();
    });
} catch(e) {
    console.error("ShortsBlocker: Storage error", e);
}

// Listen for toggle changes from the popup
chrome.storage.onChanged.addListener((changes) => {
    if (changes.blockShorts !== undefined) {
        blockShorts = changes.blockShorts.newValue;
    }
    if (changes.blockGames !== undefined) {
        blockGames = changes.blockGames.newValue;
    }
    if (changes.blockAds !== undefined) {
        blockAds = changes.blockAds.newValue;
        syncAdBlockStateToPage();
    }
    applyStateClasses();
    runRemovalLogic();
    
    if (!blockShorts || !blockGames || !blockAds) {
        clearInlineStyles();
    }
});

function clearInlineStyles() {
    const allHidden = document.querySelectorAll('[style*="display: none"]');
    allHidden.forEach(el => {
        const isShorts = el.tagName.includes('YTD') && el.innerHTML.includes('SHORTS');
        const isGames = el.tagName.includes('YTD') && (el.innerHTML.includes('mini-game-card') || el.innerHTML.includes('Playables'));
        const isAd = el.tagName.includes('YTD-AD') || el.id === 'masthead-ad' || el.id === 'player-ads';
        
        if (!blockShorts && isShorts) el.style.display = '';
        if (!blockGames && isGames) el.style.display = '';
        if (!blockAds && isAd) el.style.display = '';
    });
}

function applyStateClasses() {
    if (!document.body) return;
    
    if (blockShorts) {
        document.body.classList.add('block-shorts-active');
    } else {
        document.body.classList.remove('block-shorts-active');
    }

    if (blockGames) {
        document.body.classList.add('block-games-active');
    } else {
        document.body.classList.remove('block-games-active');
    }

    if (blockAds) {
        document.body.classList.add('block-ads-active');
    } else {
        document.body.classList.remove('block-ads-active');
    }
}

if (document.documentElement || document.body) {
    applyStateClasses();
} else {
    window.addEventListener('DOMContentLoaded', applyStateClasses);
}

function runRemovalLogic() {
    checkAndRedirectURLs();
    removeDynamicElements();
}

let isRedirecting = false;

// Redirect if user manually navigates to blocked sections
function checkAndRedirectURLs() {
    if (isRedirecting) return;
    
    if (blockShorts && window.location.pathname.startsWith('/shorts/')) {
        isRedirecting = true;
        
        // Immediately stop playback and hide the UI to prevent brief flashing
        document.querySelectorAll('video').forEach(video => {
            video.pause();
            video.removeAttribute('src');
            video.load();
        });
        if (document.documentElement) {
            document.documentElement.style.display = 'none';
        }
        
        const videoId = window.location.pathname.split('/shorts/')[1];
        window.location.replace(`https://www.youtube.com/watch?v=${videoId}&blocked_feature=shorts`);
    }
    if (blockGames && window.location.pathname.startsWith('/playables')) {
        isRedirecting = true;
        if (document.documentElement) {
            document.documentElement.style.display = 'none';
        }
        window.location.replace(`https://www.youtube.com/?blocked_feature=games`);
    }
}

function removeDynamicElements() {
    let selectorsToHide = [];
    
    if (blockShorts) {
        selectorsToHide.push(
            'ytd-rich-shelf-renderer[is-shorts]',
            'ytd-reel-shelf-renderer',
            'ytd-guide-entry-renderer:has(a[title="Shorts"])',
            'ytd-mini-guide-entry-renderer[aria-label="Shorts"]',
            'ytd-rich-item-renderer:has(ytd-thumbnail-overlay-time-status-renderer[overlay-style="SHORTS"])',
            'ytd-grid-video-renderer:has(ytd-thumbnail-overlay-time-status-renderer[overlay-style="SHORTS"])',
            'ytd-video-renderer:has(ytd-thumbnail-overlay-time-status-renderer[overlay-style="SHORTS"])'
        );
    }
    
    if (blockGames) {
        selectorsToHide.push(
            'ytd-rich-shelf-renderer:has(mini-game-card-renderer)',
            'ytd-rich-item-renderer:has(mini-game-card-renderer)',
            'ytd-guide-entry-renderer:has(a[title="Playables"])',
            'ytd-rich-shelf-renderer:has([title*="Playables"])',
            'ytd-rich-shelf-renderer:has(*[class*="game-card"])'
        );
    }

    if (blockAds) {
        selectorsToHide.push(
            'ytd-ad-slot-renderer',
            'ytd-promoted-sparkles-web-renderer',
            'ytd-banner-promo-renderer',
            'ytd-video-masthead-ad-v3-renderer',
            'ytd-action-companion-ad-renderer',
            'ytd-player-legacy-desktop-watch-ads-renderer',
            '#masthead-ad',
            '#player-ads'
        );
    }

    selectorsToHide.forEach(selector => {
        try {
            const elements = document.querySelectorAll(selector);
            elements.forEach(el => {
                el.style.setProperty('display', 'none', 'important');
            });
        } catch (e) {
            console.error("ShortsBlocker: Invalid selector", selector, e);
        }
    });
}

// --- Toast Notification Logic ---
function checkAndShowToast() {
    const urlParams = new URLSearchParams(window.location.search);
    const blockedFeature = urlParams.get('blocked_feature');
    
    if (blockedFeature) {
        let message = "";
        if (blockedFeature === 'shorts') {
            message = "⚠️ YouTube Shorts is disabled. Redirected to standard video player.";
        } else if (blockedFeature === 'games') {
            message = "⚠️ YouTube Games is disabled. Redirected to homepage.";
        }
        
        if (document.body) {
            showToast(message);
        } else {
            window.addEventListener('DOMContentLoaded', () => showToast(message));
        }
        
        // Remove the parameter from the URL so it doesn't show again if they refresh
        urlParams.delete('blocked_feature');
        const newUrl = window.location.pathname + (urlParams.toString() ? '?' + urlParams.toString() : '');
        window.history.replaceState({}, document.title, newUrl);
    }
}

function showToast(message) {
    if (!document.body) return; // Failsafe
    
    const toast = document.createElement('div');
    toast.className = 'shorts-blocker-toast';
    toast.innerText = message;
    document.body.appendChild(toast);
    
    // Trigger animation
    setTimeout(() => {
        toast.classList.add('show');
    }, 100);
    
    // Remove after 4 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => {
            toast.remove();
        }, 500); // Wait for fade out transition
    }, 4000);
}

// Initial check
runRemovalLogic();

const observer = new MutationObserver((mutations) => {
    let shouldCheck = false;
    for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
            shouldCheck = true;
            break;
        }
    }
    
    if (shouldCheck) {
        try {
            runRemovalLogic();
            applyStateClasses();
        } catch(e) {
            console.error("ShortsBlocker: Mutation observer logic error", e);
        }
    }
});

if (document.documentElement || document.body) {
    observer.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true
    });
} else {
    window.addEventListener('DOMContentLoaded', () => {
        observer.observe(document.documentElement || document.body, {
            childList: true,
            subtree: true
        });
    });
}

window.addEventListener('yt-navigate-start', checkAndRedirectURLs);
window.addEventListener('yt-navigate-finish', () => {
    applyStateClasses();
    removeDynamicElements();
    checkAndShowToast();
});

// --- Fallback Ad Skipping & Static Ad Removal ---
function processAds() {
    if (!blockAds) return;

    // Fallback: Click on "Skip Ad" buttons just in case an ad slipped through the interceptor
    const skipButtons = document.querySelectorAll('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern');
    skipButtons.forEach(btn => btn.click());

    // Also remove static ads continuously (sometimes YouTube dynamically injects them late)
    const staticAds = document.querySelectorAll('ytd-ad-slot-renderer, ytd-banner-promo-renderer, #masthead-ad');
    staticAds.forEach(ad => ad.style.setProperty('display', 'none', 'important'));
}

setInterval(processAds, 1000);