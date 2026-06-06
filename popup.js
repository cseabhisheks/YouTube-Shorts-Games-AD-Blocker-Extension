document.addEventListener('DOMContentLoaded', () => {
    const toggleShorts = document.getElementById('toggleShorts');
    const toggleGames = document.getElementById('toggleGames');
    const toggleAds = document.getElementById('toggleAds');

    // Load initial state from Chrome storage
    chrome.storage.local.get(['blockShorts', 'blockGames', 'blockAds'], (result) => {
        // We default to true if the value isn't set yet
        toggleShorts.checked = result.blockShorts !== false; 
        toggleGames.checked = result.blockGames !== false;
        toggleAds.checked = result.blockAds !== false;
    });

    // Save state on change
    toggleShorts.addEventListener('change', () => {
        chrome.storage.local.set({ blockShorts: toggleShorts.checked });
    });

    toggleGames.addEventListener('change', () => {
        chrome.storage.local.set({ blockGames: toggleGames.checked });
    });

    toggleAds.addEventListener('change', () => {
        chrome.storage.local.set({ blockAds: toggleAds.checked });
    });
});
