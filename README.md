# Chrome Extensions

Browser extensions built with JavaScript and Chrome Manifest V3.

## Extensions in this repo

### Smart Text Expander (`smart-text-expander/`)
Lightweight, fast and reliable text expansion with dynamic variables and local-first privacy. Published on the Chrome Web Store (v1.0.0).

- Type a short trigger and expand it into a full snippet
- Dynamic variables (date/time/clipboard and custom placeholders)
- Categories, site restrictions and a dashboard to manage snippets
- Local-only storage, JSON backup/restore
- Permissions: `storage`, `clipboardRead`, host access for expansion on pages

### TextExpander (`TextExpander/`)
Earlier version of the text-expander extension, kept for reference. Includes its own README and a packaged `TextExpander.zip`.

### Universal Page Styler (`Universal-Page-Styler/`)
Popup-based extension for styling web pages (`popup.html` / `popup.js` / `content.js`).

## Run locally (developer mode)
1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked** and select an extension folder, e.g. `smart-text-expander/`
4. Pin the extension and open its popup/dashboard to try it

## Tech
JavaScript • Chrome Manifest V3 • HTML/CSS
