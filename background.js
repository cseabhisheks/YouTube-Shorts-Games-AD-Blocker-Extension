function updateRules() {
    chrome.storage.local.get(['blockShorts', 'blockGames'], (result) => {
        const blockShorts = result.blockShorts !== false; // default true
        const blockGames = result.blockGames !== false;   // default true
        
        const rules = [];
        
        if (blockShorts) {
            rules.push({
                "id": 1,
                "priority": 1,
                "action": {
                    "type": "redirect",
                    "redirect": { "regexSubstitution": "https://www.youtube.com/watch?v=\\2&blocked_feature=shorts" }
                },
                "condition": {
                    "regexFilter": "^https?://(?:www\\.)?youtube\\.com/shorts/([^/?]+)",
                    "resourceTypes": ["main_frame"]
                }
            });
        }
        
        if (blockGames) {
            rules.push({
                "id": 2,
                "priority": 1,
                "action": {
                    "type": "redirect",
                    "redirect": { "regexSubstitution": "https://www.youtube.com/?blocked_feature=games" }
                },
                "condition": {
                    "regexFilter": "^https?://(?:www\\.)?youtube\\.com/playables",
                    "resourceTypes": ["main_frame"]
                }
            });
        }

        chrome.declarativeNetRequest.updateDynamicRules({
            removeRuleIds: [1, 2],
            addRules: rules
        });
    });
}

// Run on install or startup
chrome.runtime.onInstalled.addListener(updateRules);
chrome.runtime.onStartup.addListener(updateRules);

// Run when settings change
chrome.storage.onChanged.addListener((changes) => {
    if (changes.blockShorts !== undefined || changes.blockGames !== undefined) {
        updateRules();
    }
});
