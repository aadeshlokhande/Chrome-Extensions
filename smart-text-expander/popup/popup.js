/**
 * Smart Text Expander - Popup Controller
 */
(function () {
  'use strict';

  const { TRIGGER_MODES, THEME_MODES, MESSAGE_TYPES, STORAGE_KEYS } = globalThis.STE_CONSTANTS;
  const Storage = globalThis.STE_STORAGE;
  const Validator = globalThis.STE_VALIDATOR;
  const Theme = globalThis.STE_THEME;

  // DOM References
  const globalEnableToggle = document.getElementById('globalEnableToggle');
  const triggerModeLabel = document.getElementById('triggerModeLabel');
  const themeCycleBtn = document.getElementById('themeCycleBtn');
  const siteStatusDot = document.getElementById('siteStatusDot');
  const currentDomainText = document.getElementById('currentDomainText');
  const toggleSiteBtn = document.getElementById('toggleSiteBtn');
  const popupSearchInput = document.getElementById('popupSearchInput');
  const toggleQuickAddBtn = document.getElementById('toggleQuickAddBtn');
  const quickAddDrawer = document.getElementById('quickAddDrawer');
  const cancelQuickAddBtn = document.getElementById('cancelQuickAddBtn');
  const qaTrigger = document.getElementById('qaTrigger');
  const qaTitle = document.getElementById('qaTitle');
  const qaExpansion = document.getElementById('qaExpansion');
  const qaError = document.getElementById('qaError');
  const tabAll = document.getElementById('tabAll');
  const tabFav = document.getElementById('tabFav');
  const countAll = document.getElementById('countAll');
  const countFav = document.getElementById('countFav');
  const popupShortcutsList = document.getElementById('popupShortcutsList');
  const openDashboardBtn = document.getElementById('openDashboardBtn');
  const popupToastContainer = document.getElementById('popupToastContainer');

  let allShortcuts = [];
  let currentSettings = null;
  let activeFilter = 'all';
  let currentHostname = '';

  function showPopupToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `glass-toast ${type}`;
    toast.textContent = message;
    popupToastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
  }

  function formatTriggerLabel(mode) {
    switch (mode) {
      case TRIGGER_MODES.ENTER:
        return 'Trigger: Enter';
      case TRIGGER_MODES.TAB:
        return 'Trigger: Tab';
      case TRIGGER_MODES.AUTO:
        return 'Trigger: Automatic';
      default:
        return 'Trigger: Space';
    }
  }

  async function detectActiveTabDomain() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.url) {
        currentHostname = '';
        return;
      }
      const url = new URL(tab.url);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        currentHostname = url.hostname.toLowerCase().replace(/^www\./, '');
      } else {
        currentHostname = '';
      }
    } catch (_) {
      currentHostname = '';
    }
  }

  function renderHeaderAndSiteStatus() {
    if (!currentSettings) return;

    globalEnableToggle.checked = Boolean(currentSettings.enabled);
    triggerModeLabel.textContent = formatTriggerLabel(currentSettings.triggerMode);

    if (!currentHostname) {
      currentDomainText.textContent = 'Browser internal page';
      siteStatusDot.className = 'status-dot disabled';
      toggleSiteBtn.disabled = true;
      toggleSiteBtn.textContent = 'N/A';
      return;
    }

    const excluded = Array.isArray(currentSettings.excludedDomains)
      ? currentSettings.excludedDomains
      : [];
    const isPausedOnSite = excluded.some(
      (d) => currentHostname === d || currentHostname.endsWith(`.${d}`)
    );

    currentDomainText.textContent = currentHostname;
    toggleSiteBtn.disabled = false;

    if (!currentSettings.enabled) {
      siteStatusDot.className = 'status-dot disabled';
      toggleSiteBtn.textContent = isPausedOnSite ? 'Enable on Site' : 'Pause on Site';
    } else if (isPausedOnSite) {
      siteStatusDot.className = 'status-dot paused';
      toggleSiteBtn.textContent = 'Enable on Site';
    } else {
      siteStatusDot.className = 'status-dot active';
      toggleSiteBtn.textContent = 'Pause on Site';
    }
  }

  function renderShortcutsList() {
    const query = popupSearchInput.value.trim().toLowerCase();
    const favCount = allShortcuts.filter((s) => s.favorite).length;
    countAll.textContent = String(allShortcuts.length);
    countFav.textContent = String(favCount);

    let filtered = allShortcuts;
    if (activeFilter === 'favorites') {
      filtered = filtered.filter((s) => s.favorite);
    }

    if (query) {
      filtered = filtered.filter(
        (s) =>
          s.trigger.toLowerCase().includes(query) ||
          (s.title && s.title.toLowerCase().includes(query)) ||
          s.expansion.toLowerCase().includes(query)
      );
    }

    popupShortcutsList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'popup-empty';
      empty.textContent = query
        ? 'No shortcuts match your search.'
        : activeFilter === 'favorites'
        ? 'No favorite shortcuts yet. Star one to pin it here!'
        : 'No shortcuts yet. Click "+ Add" above to create one.';
      popupShortcutsList.appendChild(empty);
      return;
    }

    filtered.forEach((sc) => {
      const card = document.createElement('div');
      card.className = `popup-item glass-card glass-card-interactive ${sc.enabled ? '' : 'disabled-item'}`;

      const main = document.createElement('div');
      main.className = 'popup-item-main';

      const top = document.createElement('div');
      top.className = 'popup-item-top';

      const pill = document.createElement('span');
      pill.className = 'glass-trigger-pill';
      pill.textContent = sc.trigger;

      const title = document.createElement('span');
      title.className = 'popup-item-title';
      title.textContent = sc.title || sc.trigger;

      top.append(pill, title);

      const preview = document.createElement('div');
      preview.className = 'popup-item-preview';
      preview.textContent = sc.expansion.replace(/\n+/g, ' ↵ ');

      main.append(top, preview);

      // Controls: Copy, Favorite Star, Enable Switch
      const controls = document.createElement('div');
      controls.className = 'popup-item-controls';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'glass-icon-btn';
      copyBtn.title = 'Copy expanded text';
      copyBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
        </svg>
      `;
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(sc.expansion);
          showPopupToast('Copied to clipboard');
        } catch (_) {
          showPopupToast('Copy failed', 'error');
        }
      });

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `glass-icon-btn favorite ${sc.favorite ? 'active' : ''}`;
      favBtn.title = sc.favorite ? 'Remove from Favorites' : 'Add to Favorites';
      favBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="${sc.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      `;
      favBtn.addEventListener('click', async () => {
        await Storage.toggleShortcutFavorite(sc.id);
      });

      const switchLabel = document.createElement('label');
      switchLabel.className = 'glass-switch sm';
      switchLabel.title = sc.enabled ? 'Disable shortcut' : 'Enable shortcut';

      const switchInput = document.createElement('input');
      switchInput.type = 'checkbox';
      switchInput.checked = Boolean(sc.enabled);
      switchInput.addEventListener('change', async () => {
        await Storage.toggleShortcutEnabled(sc.id);
      });

      const slider = document.createElement('span');
      slider.className = 'glass-switch-slider';
      switchLabel.append(switchInput, slider);

      controls.append(copyBtn, favBtn, switchLabel);
      card.append(main, controls);
      popupShortcutsList.appendChild(card);
    });
  }

  async function refreshAll() {
    [allShortcuts, currentSettings] = await Promise.all([
      Storage.getShortcuts(),
      Storage.getSettings()
    ]);
    renderHeaderAndSiteStatus();
    renderShortcutsList();
  }

  /* =========================================================================
     EVENT LISTENERS
     ========================================================================= */

  globalEnableToggle.addEventListener('change', async () => {
    currentSettings = await Storage.updateSettings({ enabled: globalEnableToggle.checked });
    renderHeaderAndSiteStatus();
    showPopupToast(currentSettings.enabled ? 'Expansion enabled' : 'Expansion paused');
  });

  themeCycleBtn.addEventListener('click', async () => {
    const order = [THEME_MODES.LIGHT, THEME_MODES.DARK, THEME_MODES.SYSTEM];
    const currentIdx = order.indexOf(currentSettings?.theme || THEME_MODES.SYSTEM);
    const nextTheme = order[(currentIdx + 1) % order.length];
    currentSettings = await Storage.updateSettings({ theme: nextTheme });
    Theme.applyTheme(nextTheme);
    showPopupToast(`Theme: ${nextTheme.charAt(0).toUpperCase() + nextTheme.slice(1)}`);
  });

  toggleSiteBtn.addEventListener('click', async () => {
    if (!currentHostname || !currentSettings) return;
    const excluded = new Set(currentSettings.excludedDomains || []);
    if (excluded.has(currentHostname)) {
      excluded.delete(currentHostname);
      showPopupToast(`Enabled on ${currentHostname}`);
    } else {
      excluded.add(currentHostname);
      showPopupToast(`Paused on ${currentHostname}`);
    }
    currentSettings = await Storage.updateSettings({ excludedDomains: Array.from(excluded) });
    renderHeaderAndSiteStatus();
  });

  popupSearchInput.addEventListener('input', () => {
    renderShortcutsList();
  });

  tabAll.addEventListener('click', () => {
    activeFilter = 'all';
    tabAll.classList.add('active');
    tabFav.classList.remove('active');
    renderShortcutsList();
  });

  tabFav.addEventListener('click', () => {
    activeFilter = 'favorites';
    tabFav.classList.add('active');
    tabAll.classList.remove('active');
    renderShortcutsList();
  });

  toggleQuickAddBtn.addEventListener('click', () => {
    const isHidden = quickAddDrawer.hidden;
    quickAddDrawer.hidden = !isHidden;
    qaError.hidden = true;
    if (!quickAddDrawer.hidden) {
      qaTrigger.focus();
    }
  });

  cancelQuickAddBtn.addEventListener('click', () => {
    quickAddDrawer.reset();
    qaError.hidden = true;
    quickAddDrawer.hidden = true;
  });
  const qaVarChips = document.getElementById('qaVarChips');
  if (qaVarChips) {
    qaVarChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.glass-var-chip');
      if (!chip) return;
      const start = qaExpansion.selectionStart ?? qaExpansion.value.length;
      const end = qaExpansion.selectionEnd ?? qaExpansion.value.length;
      qaExpansion.value = qaExpansion.value.slice(0, start) + chip.dataset.var + qaExpansion.value.slice(end);
      const pos = start + chip.dataset.var.length;
      qaExpansion.focus();
      qaExpansion.setSelectionRange(pos, pos);
    });
  }

  quickAddDrawer.addEventListener('submit', async (e) => {
    e.preventDefault();
    qaError.hidden = true;

    const payload = {
      trigger: qaTrigger.value,
      title: qaTitle.value,
      expansion: qaExpansion.value
    };

    const validation = Validator.validateShortcutInput(
      payload,
      allShortcuts,
      null,
      currentSettings?.caseSensitive
    );

    if (!validation.valid) {
      qaError.textContent = validation.errors[0];
      qaError.hidden = false;
      return;
    }

    await Storage.addShortcut(payload);
    quickAddDrawer.reset();
    quickAddDrawer.hidden = true;
    showPopupToast('Shortcut saved!');
  });

  openDashboardBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: MESSAGE_TYPES.OPEN_DASHBOARD });
    window.close();
  });

  // Live sync if storage updates from Dashboard while popup is open
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && (changes[STORAGE_KEYS.SHORTCUTS] || changes[STORAGE_KEYS.SETTINGS])) {
      refreshAll();
    }
  });

  // Initialize Popup
  (async function init() {
    await Theme.initTheme();
    await detectActiveTabDomain();
    await refreshAll();
  })();
})();