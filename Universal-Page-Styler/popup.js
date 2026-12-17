const defaultSettings = {
  bold: false,
  size: "",
  font: "",
  color: ""
};

let currentScope = "global";
let currentHostname = "";
let globalSettings = { ...defaultSettings };
let siteSettingsMap = {};
let isLightUI = false;

// UI Elements
const uiModeBtn = document.getElementById("uiModeBtn");
const scopeGlobalBtn = document.getElementById("scopeGlobalBtn");
const scopeSiteBtn = document.getElementById("scopeSiteBtn");
const boldToggle = document.getElementById("boldToggle");
const fontSizeSlider = document.getElementById("fontSize");
const fontSizeVal = document.getElementById("fontSizeVal");
const fontFamilySelect = document.getElementById("fontFamily");
const textColorPicker = document.getElementById("textColor");
const swatchDots = document.querySelectorAll(".swatch-dot");
const resetBtn = document.getElementById("resetBtn");

function applyPopupTheme() {
  document.body.classList.toggle("light-ui", isLightUI);
  uiModeBtn.textContent = isLightUI ? "🌙" : "☀️";
}

function getActiveSettings() {
  if (currentScope === "site" && currentHostname && siteSettingsMap[currentHostname]) {
    return siteSettingsMap[currentHostname];
  }
  return globalSettings;
}

document.addEventListener("DOMContentLoaded", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url) {
      try {
        currentHostname = new URL(tabs[0].url).hostname;
      } catch (e) {
        currentHostname = "";
      }
    }

    chrome.storage.local.get(["pageStylerGlobal", "pageStylerSites", "popupLightUI"], (result) => {
      if (result.pageStylerGlobal) globalSettings = { ...defaultSettings, ...result.pageStylerGlobal };
      if (result.pageStylerSites) siteSettingsMap = result.pageStylerSites;
      if (typeof result.popupLightUI === "boolean") isLightUI = result.popupLightUI;

      applyPopupTheme();

      if (currentHostname && siteSettingsMap[currentHostname]) {
        currentScope = "site";
      }
      syncUI();
    });
  });
});

// Popup Light/Dark Toggle Button
uiModeBtn.addEventListener("click", () => {
  isLightUI = !isLightUI;
  chrome.storage.local.set({ popupLightUI: isLightUI });
  applyPopupTheme();
});

function syncUI() {
  scopeGlobalBtn.classList.toggle("active", currentScope === "global");
  scopeSiteBtn.classList.toggle("active", currentScope === "site");

  const active = getActiveSettings();
  boldToggle.checked = active.bold;

  if (currentScope === "site" || active.size) {
    if (active.size) {
      fontSizeSlider.value = active.size;
      fontSizeVal.textContent = `${active.size}px`;
    } else {
      fontSizeSlider.value = 16;
      fontSizeVal.textContent = "Default";
    }
  } else {
    fontSizeSlider.value = 16;
    fontSizeVal.textContent = "Default";
  }

  fontFamilySelect.value = active.font || "";
  textColorPicker.value = active.color || "#f5f5f7";
}

function saveAndBroadcast(updatedSettings) {
  if (currentScope === "site" && currentHostname) {
    siteSettingsMap[currentHostname] = { ...updatedSettings };
    chrome.storage.local.set({ pageStylerSites: siteSettingsMap });
  } else {
    globalSettings = { ...updatedSettings };
    chrome.storage.local.set({ pageStylerGlobal: globalSettings });
  }

  syncUI();

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].id) {
      chrome.tabs.sendMessage(tabs[0].id, {
        action: "APPLY_STYLES",
        settings: updatedSettings
      }).catch(() => {});
    }
  });
}

scopeGlobalBtn.addEventListener("click", () => {
  currentScope = "global";
  if (currentHostname && siteSettingsMap[currentHostname]) {
    delete siteSettingsMap[currentHostname];
    chrome.storage.local.set({ pageStylerSites: siteSettingsMap });
  }
  saveAndBroadcast(globalSettings);
});

scopeSiteBtn.addEventListener("click", () => {
  currentScope = "site";
  if (currentHostname && !siteSettingsMap[currentHostname]) {
    siteSettingsMap[currentHostname] = { ...globalSettings };
  }
  saveAndBroadcast(getActiveSettings());
});

boldToggle.addEventListener("change", (e) => {
  const active = { ...getActiveSettings(), bold: e.target.checked };
  saveAndBroadcast(active);
});

fontSizeSlider.addEventListener("input", (e) => {
  const active = { ...getActiveSettings(), size: e.target.value };
  saveAndBroadcast(active);
});

fontFamilySelect.addEventListener("change", (e) => {
  const active = { ...getActiveSettings(), font: e.target.value };
  saveAndBroadcast(active);
});

textColorPicker.addEventListener("input", (e) => {
  const active = { ...getActiveSettings(), color: e.target.value };
  saveAndBroadcast(active);
});

swatchDots.forEach((dot) => {
  dot.addEventListener("click", () => {
    const chosenColor = dot.getAttribute("data-color");
    const active = { ...getActiveSettings(), color: chosenColor };
    saveAndBroadcast(active);
  });
});

resetBtn.addEventListener("click", () => {
  if (currentScope === "site" && currentHostname) {
    delete siteSettingsMap[currentHostname];
    chrome.storage.local.set({ pageStylerSites: siteSettingsMap });
    saveAndBroadcast(defaultSettings);
  } else {
    saveAndBroadcast(defaultSettings);
  }
});