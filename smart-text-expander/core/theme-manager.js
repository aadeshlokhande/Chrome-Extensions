/**
 * Smart Text Expander - Theme Manager
 * Synchronizes Light, Dark, and System themes across all extension pages in real time.
 */
(function (root) {
  'use strict';

  const { STORAGE_KEYS, DEFAULT_SETTINGS, THEME_MODES } = root.STE_CONSTANTS;
  let mediaQueryList = null;
  let currentThemeSetting = THEME_MODES.SYSTEM;

  /**
   * Resolves 'system' to 'light' or 'dark' based on OS preference.
   */
  function resolveTheme(themeMode) {
    if (themeMode === THEME_MODES.LIGHT || themeMode === THEME_MODES.DARK) {
      return themeMode;
    }
    const prefersDark =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? THEME_MODES.DARK : THEME_MODES.LIGHT;
  }

  /**
   * Applies the resolved theme attribute onto <html>.
   */
  function applyTheme(themeMode) {
    currentThemeSetting = themeMode || THEME_MODES.SYSTEM;
    const effectiveTheme = resolveTheme(currentThemeSetting);
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    document.documentElement.setAttribute('data-theme-mode', currentThemeSetting);
  }

  /**
   * Loads saved theme from storage and listens for system & storage changes.
   */
  async function initTheme() {
    try {
      const result = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
      const settings = { ...DEFAULT_SETTINGS, ...(result[STORAGE_KEYS.SETTINGS] || {}) };
      applyTheme(settings.theme);
    } catch (err) {
      console.warn('[STE ThemeManager] Falling back to system theme:', err);
      applyTheme(THEME_MODES.SYSTEM);
    }

    // Listen for OS theme changes when set to 'system'
    if (window.matchMedia) {
      mediaQueryList = window.matchMedia('(prefers-color-scheme: dark)');
      const handleSystemChange = () => {
        if (currentThemeSetting === THEME_MODES.SYSTEM) {
          applyTheme(THEME_MODES.SYSTEM);
        }
      };
      if (mediaQueryList.addEventListener) {
        mediaQueryList.addEventListener('change', handleSystemChange);
      }
    }

    // Listen for theme updates made in another extension page (e.g., Popup <-> Dashboard)
    if (chrome?.storage?.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local' && changes[STORAGE_KEYS.SETTINGS]) {
          const newSettings = changes[STORAGE_KEYS.SETTINGS].newValue || DEFAULT_SETTINGS;
          applyTheme(newSettings.theme);
        }
      });
    }
  }

  root.STE_THEME = {
    initTheme,
    applyTheme,
    resolveTheme
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);