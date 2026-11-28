// In-memory caches for the service worker
let tabHistory = [];
const tabScreenshots = new Map();

// Restore MRU history from session storage on service worker startup
chrome.storage.session.get(["tabHistory"]).then((res) => {
  if (Array.isArray(res.tabHistory)) {
    tabHistory = res.tabHistory;
  }
});

function saveHistory() {
  chrome.storage.session.set({ tabHistory });
}

function updateMru(tabId) {
  tabHistory = [tabId, ...tabHistory.filter((id) => id !== tabId)];
  saveHistory();
}

// Clean up closed tabs
chrome.tabs.onRemoved.addListener((tabId) => {
  tabHistory = tabHistory.filter((id) => id !== tabId);
  tabScreenshots.delete(tabId);
  saveHistory();
});

// Capture screenshot and update MRU when a tab becomes active
async function captureActiveTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || !tab.active) return;
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: "jpeg",
      quality: 45,
    });
    if (dataUrl && tabId) {
      tabScreenshots.set(tabId, dataUrl);
    }
  } catch (err) {
    // Restricted or unloaded tabs cannot be captured; this is expected
  }
}

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  updateMru(tabId);
  // Delay capture slightly to let the tab finish rendering if newly switched
  setTimeout(() => captureActiveTab(tabId), 200);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.active) {
    captureActiveTab(tabId);
  }
});

// Helper to get tabs sorted in MRU order (active tab first, followed by most recent)
async function getTabsInMruOrder(windowId) {
  const tabs = await chrome.tabs.query({ windowId });
  const tabMap = new Map(tabs.map((t) => [t.id, t]));

  const sorted = [];
  // Add tabs in order of MRU history
  for (const id of tabHistory) {
    if (tabMap.has(id)) {
      sorted.push(tabMap.get(id));
      tabMap.delete(id);
    }
  }
  // Add remaining tabs (e.g., opened before extension was loaded)
  for (const tab of tabMap.values()) {
    sorted.push(tab);
  }

  // Ensure the currently active tab is first so initialIndex = 1 never selects it
  const activeIdx = sorted.findIndex((t) => t.active);
  if (activeIdx > 0) {
    const [active] = sorted.splice(activeIdx, 1);
    sorted.unshift(active);
  }

  // Format tab data for the switcher UI
  return sorted.map((tab) => ({
    id: tab.id,
    title: tab.title || "Untitled Tab",
    url: tab.url || "",
    favIconUrl: tab.favIconUrl || "",
    preview: tabScreenshots.get(tab.id) || null,
  }));
}

// Listen for keyboard shortcut command
chrome.commands.onCommand.addListener(async (command) => {
  if (command === "switch-tab") {
    const [activeTab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });

    if (!activeTab) return;

    // Capture the current tab's latest visual state
    await captureActiveTab(activeTab.id);

    const tabs = await getTabsInMruOrder(activeTab.windowId);
    if (tabs.length < 2) return;

    // In Alt+Tab, index 0 is current tab, index 1 is previous tab
    const initialIndex = 1;

    try {
      // First try sending the message to open or cycle the switcher
      const response = await chrome.tabs.sendMessage(activeTab.id, {
        action: "toggle_or_cycle",
        tabs,
        initialIndex,
      });

      if (!response) {
        throw new Error("No response from content script");
      }
    } catch (err) {
      // If content script is not yet injected (e.g. loaded page prior to extension install), try injecting it
      try {
        await chrome.scripting.executeScript({
          target: { tabId: activeTab.id },
          files: ["content.js"],
        });

        await chrome.tabs.sendMessage(activeTab.id, {
          action: "toggle_or_cycle",
          tabs,
          initialIndex,
        });
      } catch (injectErr) {
        // Fallback for restricted pages (e.g., helium://, chrome://, new tab page)
        // Directly cycle to next tab
        const nextTab = tabs[initialIndex] || tabs[0];
        if (nextTab) {
          await chrome.tabs.update(nextTab.id, { active: true });
        }
      }
    }
  }
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === "switch_to_tab") {
    chrome.tabs.update(message.tabId, { active: true }).catch(() => {});
    sendResponse({ success: true });
  }
});
