# ALT TAB for browser with preview feature

A Manifest V3 browser extension for switching between tabs in the current window using an OS-style `Alt+Tab` overlay with visual previews.

## Features

- **MRU Tab Ordering**: Tabs are ordered by most recently used within the active window, starting with the previous tab selected.
- **Visual Tab Previews**: Captures JPEG previews of active tabs and falls back to the tab's favicon and domain when a preview isn't available yet.
- **Isolated UI**: Renders the switcher inside a Shadow DOM container so page styles don't interfere with the overlay.
- **Keyboard & Mouse Controls**:
  - Open / cycle forward: `Alt+Shift+Right` (default), `Tab`, `ArrowRight`, `ArrowDown`
  - Cycle backward: `Shift+Tab`, `ArrowLeft`, `ArrowUp`
  - Confirm switch: `Enter`, release `Alt`, or click a tab card
  - Cancel: `Esc`, click the backdrop, or switch focus away from the window
- **Restricted Page Fallback**: On pages where content scripts can't run (such as `chrome://` pages), pressing the shortcut switches directly to the next tab.

## Installation (Load Unpacked)

1. Open `chrome://extensions` (or your Chromium-based browser's extensions page).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

## Changing the Shortcut

You can change the default `Alt+Shift+Right` shortcut at `chrome://extensions/shortcuts` under **ALT TAB for browser with preview feature**.

## Permissions

- `tabs`: Query open tabs, track tab activation/updates, switch tabs, and capture visible tab previews.
- `scripting` & `activeTab`: Inject the switcher UI into already-open tabs when needed.
- `storage`: Persist MRU tab history in `chrome.storage.session` across service worker restarts.
- `<all_urls>`: Run the content script overlay on regular web pages.

## Files

- `manifest.json` — Extension manifest (MV3), permissions, content script, and command definition.
- `background.js` — Service worker managing MRU tab history, tab preview capture, and shortcut handling.
- `content.js` — Shadow DOM overlay UI, keyboard/mouse handlers, and tab switching trigger.
