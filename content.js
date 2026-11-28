(() => {
  // Prevent duplicate injection
  if (window.__altTabSwitcherInjected) return;
  window.__altTabSwitcherInjected = true;

  let hostElement = null;
  let shadowRoot = null;
  let isOpen = false;
  let currentTabs = [];
  let selectedIndex = 1;

  // Create isolated Shadow DOM container
  function ensureHost() {
    if (!hostElement || !hostElement.isConnected) {
      hostElement = document.createElement("div");
      hostElement.id = "browser-alt-tab-switcher-host";
      hostElement.style.cssText =
        "all: initial; position: absolute; top: 0; left: 0; z-index: 2147483647;";
      shadowRoot = hostElement.attachShadow({ mode: "open" });
      document.documentElement.appendChild(hostElement);
    }
  }

  function getDomain(url) {
    try {
      const parsed = new URL(url);
      return parsed.hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function render() {
    ensureHost();

    const styles = `
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        user-select: none;
      }

      .overlay-backdrop {
        position: fixed;
        inset: 0;
        width: 100vw;
        height: 100vh;
        background: rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        display: flex;
        align-items: center;
        justify-content: center;
        animation: fadeIn 0.12s ease-out;
      }

      @keyframes fadeIn {
        from { opacity: 0; transform: scale(0.98); }
        to { opacity: 1; transform: scale(1); }
      }

      .switcher-panel {
        background: rgba(26, 27, 35, 0.94);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 18px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(0, 0, 0, 0.5);
        padding: 20px 24px 22px;
        max-width: 90vw;
        min-width: 320px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
        padding-bottom: 12px;
      }

      .header-title {
        display: flex;
        align-items: center;
        gap: 10px;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        font-weight: 600;
        color: #e5e7eb;
        letter-spacing: 0.3px;
      }

      .header-badge {
        background: rgba(59, 130, 246, 0.2);
        color: #60a5fa;
        font-size: 11px;
        padding: 3px 8px;
        border-radius: 12px;
        font-weight: 500;
        border: 1px solid rgba(96, 165, 250, 0.3);
      }

      .header-hints {
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 11px;
        color: #9ca3af;
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .hint-key {
        background: rgba(255, 255, 255, 0.1);
        padding: 2px 6px;
        border-radius: 4px;
        font-family: monospace;
        color: #f3f4f6;
      }

      .cards-reel {
        display: flex;
        gap: 16px;
        max-width: 82vw;
        overflow-x: auto;
        padding: 6px 4px 10px;
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
      }

      .cards-reel::-webkit-scrollbar {
        height: 6px;
      }

      .cards-reel::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .tab-card {
        width: 220px;
        height: 155px;
        flex-shrink: 0;
        border-radius: 14px;
        overflow: hidden;
        background: rgba(255, 255, 255, 0.05);
        border: 2px solid transparent;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
        cursor: pointer;
        display: flex;
        flex-direction: column;
      }

      .tab-card:hover {
        background: rgba(255, 255, 255, 0.09);
      }

      .tab-card.selected {
        border-color: #3b82f6;
        background: rgba(59, 130, 246, 0.18);
        box-shadow: 0 8px 24px rgba(59, 130, 246, 0.4), 0 0 12px rgba(59, 130, 246, 0.6);
        transform: translateY(-4px) scale(1.02);
      }

      .preview-box {
        height: 108px;
        width: 100%;
        background: #14151b;
        position: relative;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .preview-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: top center;
      }

      .fallback-preview {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        height: 100%;
        background: linear-gradient(135deg, rgba(30, 32, 45, 0.9), rgba(15, 16, 22, 0.9));
      }

      .fallback-icon {
        width: 32px;
        height: 32px;
        border-radius: 6px;
      }

      .fallback-domain {
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        color: #9ca3af;
        max-width: 180px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .tab-footer {
        height: 47px;
        padding: 0 12px;
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(18, 19, 25, 0.88);
        border-top: 1px solid rgba(255, 255, 255, 0.06);
      }

      .tab-favicon {
        width: 18px;
        height: 18px;
        border-radius: 4px;
        flex-shrink: 0;
      }

      .tab-info {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
      }

      .tab-title {
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 12px;
        font-weight: 500;
        color: #f3f4f6;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .tab-domain {
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 10px;
        color: #9ca3af;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `;

    let cardsHtml = "";
    currentTabs.forEach((tab, index) => {
      const isSelected = index === selectedIndex;
      const domain = getDomain(tab.url);
      const title = escapeHtml(tab.title);
      const favicon = tab.favIconUrl
        ? `<img class="tab-favicon" src="${escapeHtml(tab.favIconUrl)}" onerror="this.style.display='none'">`
        : `<div class="tab-favicon" style="background:#374151;border-radius:4px;"></div>`;

      let previewContent = "";
      if (tab.preview) {
        previewContent = `<img class="preview-img" src="${escapeHtml(tab.preview)}" alt="tab preview">`;
      } else {
        previewContent = `
          <div class="fallback-preview">
            ${tab.favIconUrl ? `<img class="fallback-icon" src="${escapeHtml(tab.favIconUrl)}" onerror="this.style.display='none'">` : ""}
            <span class="fallback-domain">${escapeHtml(domain || "New Tab")}</span>
          </div>
        `;
      }

      cardsHtml += `
        <div class="tab-card ${isSelected ? "selected" : ""}" data-index="${index}" data-tab-id="${tab.id}">
          <div class="preview-box">
            ${previewContent}
          </div>
          <div class="tab-footer">
            ${favicon}
            <div class="tab-info">
              <span class="tab-title">${title}</span>
              <span class="tab-domain">${escapeHtml(domain)}</span>
            </div>
          </div>
        </div>
      `;
    });

    shadowRoot.innerHTML = `
      <style>${styles}</style>
      <div class="overlay-backdrop" id="backdrop">
        <div class="switcher-panel">
          <div class="header">
            <div class="header-title">
              <span>Browser Tab Switcher</span>
              <span class="header-badge">${selectedIndex + 1} of ${currentTabs.length}</span>
            </div>
            <div class="header-hints">
              <span>Cycle <span class="hint-key">Tab</span> or <span class="hint-key">Arrows</span></span>
              <span>•</span>
              <span>Confirm <span class="hint-key">Enter</span> or Release <span class="hint-key">Alt</span></span>
              <span>•</span>
              <span>Cancel <span class="hint-key">Esc</span></span>
            </div>
          </div>
          <div class="cards-reel" id="reel">
            ${cardsHtml}
          </div>
        </div>
      </div>
    `;

    // Ensure selected card is scrolled into view smoothly
    const selectedCard = shadowRoot.querySelector(".tab-card.selected");
    if (selectedCard) {
      selectedCard.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }

    // Attach click and hover events to tab cards
    const cards = shadowRoot.querySelectorAll(".tab-card");
    cards.forEach((card) => {
      const idx = parseInt(card.getAttribute("data-index"), 10);
      const tabId = parseInt(card.getAttribute("data-tab-id"), 10);

      card.addEventListener("mouseenter", () => {
        selectedIndex = idx;
        updateSelection();
      });

      card.addEventListener("click", (e) => {
        e.stopPropagation();
        confirmSwitch(tabId);
      });
    });

    // Click outside to cancel
    const backdrop = shadowRoot.getElementById("backdrop");
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) {
        closeSwitcher();
      }
    });
  }

  function updateSelection() {
    if (!shadowRoot) return;

    const cards = shadowRoot.querySelectorAll(".tab-card");
    cards.forEach((card, index) => {
      if (index === selectedIndex) {
        card.classList.add("selected");
        card.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      } else {
        card.classList.remove("selected");
      }
    });

    const badge = shadowRoot.querySelector(".header-badge");
    if (badge) {
      badge.textContent = `${selectedIndex + 1} of ${currentTabs.length}`;
    }
  }

  function confirmSwitch(targetTabId) {
    const tabId = targetTabId ?? currentTabs[selectedIndex]?.id;
    closeSwitcher();
    if (tabId) {
      chrome.runtime.sendMessage({ action: "switch_to_tab", tabId });
    }
  }

  function closeSwitcher() {
    isOpen = false;
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", closeSwitcher);
    if (hostElement && hostElement.parentNode) {
      hostElement.parentNode.removeChild(hostElement);
      hostElement = null;
      shadowRoot = null;
    }
  }

  function onKeyDown(e) {
    if (!isOpen || !currentTabs.length) return;

    if (e.key === "Tab" || e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey && e.key === "Tab") {
        selectedIndex = (selectedIndex - 1 + currentTabs.length) % currentTabs.length;
      } else {
        selectedIndex = (selectedIndex + 1) % currentTabs.length;
      }
      updateSelection();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      selectedIndex = (selectedIndex - 1 + currentTabs.length) % currentTabs.length;
      updateSelection();
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      confirmSwitch();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      closeSwitcher();
    }
  }

  function onKeyUp(e) {
    if (!isOpen) return;

    // When the user releases the Alt key (traditional Alt-Tab behavior), confirm switch
    if (e.key === "Alt" || e.key === "AltGraph") {
      confirmSwitch();
    }
  }

  // Listen for messages from background script
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "toggle_or_cycle") {
      if (!isOpen) {
        isOpen = true;
        currentTabs = message.tabs || [];
        selectedIndex = message.initialIndex !== undefined ? message.initialIndex : 0;
        if (selectedIndex >= currentTabs.length) selectedIndex = 0;

        render();
        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("keyup", onKeyUp, true);
        window.addEventListener("blur", closeSwitcher);
      } else if (currentTabs.length) {
        // Switcher is already open, cycle to next tab
        selectedIndex = (selectedIndex + 1) % currentTabs.length;
        updateSelection();
      }
      sendResponse({ status: "ok" });
      return true;
    }
  });
})();
