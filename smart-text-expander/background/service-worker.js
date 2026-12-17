/**
 * Smart Text Expander - Background Service Worker (Manifest V3)
 * Manages lifecycle initialization, seed data, badge state, and cross-context messaging.
 */

import '../core/constants.js';

const {
  STORAGE_KEYS,
  DEFAULT_SETTINGS,
  DEFAULT_CATEGORIES,
  MESSAGE_TYPES
} = globalThis.STE_CONSTANTS;

const STARTER_SHORTCUTS = [
  {
    id: 'sc_starter_greeting',
    trigger: ';greeting',
    title: 'Customer Greeting (Custom Variable)',
    expansion: 'Hello {{name}},\nThank you for contacting us.\nBest regards,\nSmart Text Expander',
    categoryId: 'cat_email',
    enabled: true,
    favorite: true,
    useCount: 0,
    lastUsedAt: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  },
  {
    id: 'sc_starter_today',
    trigger: ';today',
    title: 'Current Date & Day',
    expansion: '{{day}}, {{date}}',
    categoryId: 'cat_general',
    enabled: true,
    favorite: true,
    useCount: 0,
    lastUsedAt: null,
    createdAt: Date.now() - 1000,
    updatedAt: Date.now() - 1000
  },
  {
    id: 'sc_starter_clip',
    trigger: ';quote',
    title: 'Paste Clipboard Snippet',
    expansion: 'Reference ({{time}}):\n"{{clipboard}}"',
    categoryId: 'cat_work',
    enabled: true,
    favorite: false,
    useCount: 0,
    lastUsedAt: null,
    createdAt: Date.now() - 2000,
    updatedAt: Date.now() - 2000
  }
];

/**
 * Updates the toolbar icon badge to reflect global enabled/disabled state.
 */
async function syncActionBadge(enabled) {
  try {
    if (enabled) {
      await chrome.action.setBadgeText({ text: '' });
    } else {
      await chrome.action.setBadgeText({ text: 'OFF' });
      await chrome.action.setBadgeBackgroundColor({ color: '#FF3B30' });
      await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
    }
  } catch (err) {
    console.warn('[STE ServiceWorker] Badge update skipped:', err);
  }
}

/**
 * Initializes default data on fresh install without overwriting existing data on updates.
 */
async function initializeExtensionData() {
  try {
    const existing = await chrome.storage.local.get([
      STORAGE_KEYS.INITIALIZED,
      STORAGE_KEYS.SHORTCUTS,
      STORAGE_KEYS.CATEGORIES,
      STORAGE_KEYS.SETTINGS
    ]);

    const updates = {};

    if (!existing[STORAGE_KEYS.SETTINGS]) {
      updates[STORAGE_KEYS.SETTINGS] = { ...DEFAULT_SETTINGS };
    } else {
      // Ensure any newly introduced settings keys exist after an extension update
      updates[STORAGE_KEYS.SETTINGS] = {
        ...DEFAULT_SETTINGS,
        ...existing[STORAGE_KEYS.SETTINGS]
      };
    }

    if (!Array.isArray(existing[STORAGE_KEYS.CATEGORIES]) || existing[STORAGE_KEYS.CATEGORIES].length === 0) {
      updates[STORAGE_KEYS.CATEGORIES] = [...DEFAULT_CATEGORIES];
    }

    if (!existing[STORAGE_KEYS.INITIALIZED] && !Array.isArray(existing[STORAGE_KEYS.SHORTCUTS])) {
      updates[STORAGE_KEYS.SHORTCUTS] = [...STARTER_SHORTCUTS];
      updates[STORAGE_KEYS.INITIALIZED] = true;
    }

    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }

    const activeSettings = updates[STORAGE_KEYS.SETTINGS] || existing[STORAGE_KEYS.SETTINGS] || DEFAULT_SETTINGS;
    await syncActionBadge(activeSettings.enabled);
  } catch (err) {
    console.error('[STE ServiceWorker] Initialization error:', err);
  }
}

/* =========================================================================
   LIFECYCLE LISTENERS
   ========================================================================= */

chrome.runtime.onInstalled.addListener(() => {
  initializeExtensionData();
});

chrome.runtime.onStartup.addListener(async () => {
  const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const settings = { ...DEFAULT_SETTINGS, ...(res[STORAGE_KEYS.SETTINGS] || {}) };
  await syncActionBadge(settings.enabled);
});

// Keep badge synced whenever global enabled setting changes from Popup or Dashboard
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes[STORAGE_KEYS.SETTINGS]) {
    const newSettings = changes[STORAGE_KEYS.SETTINGS].newValue || DEFAULT_SETTINGS;
    syncActionBadge(newSettings.enabled);
  }
});

/* =========================================================================
   MESSAGE ROUTER
   ========================================================================= */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  switch (message.type) {
    case MESSAGE_TYPES.OPEN_DASHBOARD: {
      const targetTab = message.tab ? `#${message.tab}` : '';
      const dashboardUrl = chrome.runtime.getURL(`dashboard/dashboard.html${targetTab}`);

      chrome.tabs.query({}, (tabs) => {
        const baseDashboardUrl = chrome.runtime.getURL('dashboard/dashboard.html');
        const existingTab = tabs.find((t) => t.url && t.url.startsWith(baseDashboardUrl));

        if (existingTab && existingTab.id) {
          chrome.tabs.update(existingTab.id, { active: true, url: dashboardUrl });
          if (existingTab.windowId) {
            chrome.windows.update(existingTab.windowId, { focused: true });
          }
        } else {
          chrome.tabs.create({ url: dashboardUrl });
        }
        sendResponse({ ok: true });
      });
      return true;
    }

    case MESSAGE_TYPES.SHORTCUT_EXPANDED: {
      const { shortcutId } = message;
      if (!shortcutId) {
        sendResponse({ ok: false });
        return false;
      }

      chrome.storage.local.get(STORAGE_KEYS.SHORTCUTS, (res) => {
        const list = Array.isArray(res[STORAGE_KEYS.SHORTCUTS]) ? res[STORAGE_KEYS.SHORTCUTS] : [];
        const idx = list.findIndex((s) => s.id === shortcutId);
        if (idx !== -1) {
          list[idx].useCount = (list[idx].useCount || 0) + 1;
          list[idx].lastUsedAt = Date.now();
          chrome.storage.local.set({ [STORAGE_KEYS.SHORTCUTS]: list }, () => {
            sendResponse({ ok: true });
          });
        } else {
          sendResponse({ ok: false });
        }
      });
      return true;
    }

    case MESSAGE_TYPES.RESET_ALL_DATA: {
      chrome.storage.local.set(
        {
          [STORAGE_KEYS.SHORTCUTS]: [...STARTER_SHORTCUTS],
          [STORAGE_KEYS.CATEGORIES]: [...DEFAULT_CATEGORIES],
          [STORAGE_KEYS.SETTINGS]: { ...DEFAULT_SETTINGS },
          [STORAGE_KEYS.INITIALIZED]: true
        },
        () => {
          syncActionBadge(true);
          sendResponse({ ok: true });
        }
      );
      return true;
    }

    default:
      return false;
  }
});