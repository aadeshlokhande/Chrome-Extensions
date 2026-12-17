const STYLE_TAG_ID = "liquid-glass-page-styler-css";

function applyPageStyles(settings) {
  let styleTag = document.getElementById(STYLE_TAG_ID);

  const isDefault =
    !settings ||
    (!settings.bold && !settings.size && !settings.font && !settings.color);

  if (isDefault) {
    if (styleTag) styleTag.remove();
    return;
  }

  if (!styleTag) {
    styleTag = document.createElement("style");
    styleTag.id = STYLE_TAG_ID;
    (document.head || document.documentElement).appendChild(styleTag);
  }

  // Icon classes (.material-icons, .fa, .fas, .far, .fab, i, svg) ko exclude kiya gaya hai taaki icons na bigdein
  styleTag.textContent = `
    html body *:not(img):not(video):not(canvas):not(iframe):not(svg):not(path):not(i):not(.material-icons):not(.material-symbols-outlined):not([class*="fa-"]):not([class*="icon"]) {
      ${settings.color ? `color: ${settings.color} !important; -webkit-text-fill-color: ${settings.color} !important;` : ""}
      ${settings.bold ? "font-weight: 700 !important;" : ""}
      ${settings.size ? `font-size: ${settings.size}px !important;` : ""}
      ${settings.font ? `font-family: ${settings.font} !important;` : ""}
    }
  `;
}

function loadAndApplyForCurrentSite() {
  const hostname = window.location.hostname;
  chrome.storage.local.get(["pageStylerGlobal", "pageStylerSites"], (result) => {
    const sites = result.pageStylerSites || {};
    const global = result.pageStylerGlobal || {};
    const activeSettings = sites[hostname] ? sites[hostname] : global;
    applyPageStyles(activeSettings);
  });
}

// Page load hote hi apply karein
loadAndApplyForCurrentSite();

// Popup se live changes receive karein
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === "APPLY_STYLES") {
    applyPageStyles(message.settings);
  }
});

// Storage changes sync karein
chrome.storage.onChanged.addListener(() => {
  loadAndApplyForCurrentSite();
});