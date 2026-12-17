/**
 * Smart Text Expander - Main Dashboard Controller
 * Coordinates navigation, overview stats, live search, theme controls, and sub-modules.
 */
(function () {
  'use strict';

  const { STORAGE_KEYS } = globalThis.STE_CONSTANTS;
  const Storage = globalThis.STE_STORAGE;
  const Theme = globalThis.STE_THEME;

  const supportedVariablesGrid = document.getElementById('supportedVariablesGrid');
  if (supportedVariablesGrid) {
    supportedVariablesGrid.addEventListener('click', async (e) => {
      const card = e.target.closest('[data-copy-var]');
      if (!card) return;
      const token = card.dataset.copyVar;
      try {
        await navigator.clipboard.writeText(token);
        showToast(`Copied ${token} to clipboard`);
      } catch (_) {
        showToast('Could not copy variable', 'error');
      }
    });
  }

  let appState = {
    shortcuts: [],
    categories: [],
    settings: null
  };

  // Navigation & Global Controls
  const navItems = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const navShortcutsCount = document.getElementById('navShortcutsCount');
  const navCategoriesCount = document.getElementById('navCategoriesCount');
  const sidebarGlobalToggle = document.getElementById('sidebarGlobalToggle');
  const sidebarStatusSub = document.getElementById('sidebarStatusSub');
  const themeSegBtns = document.querySelectorAll('.theme-seg-btn');

  // Overview Elements
  const dashQuickAddBtn = document.getElementById('dashQuickAddBtn');
  const statTotalShortcuts = document.getElementById('statTotalShortcuts');
  const statActiveShortcuts = document.getElementById('statActiveShortcuts');
  const statFavoriteShortcuts = document.getElementById('statFavoriteShortcuts');
  const statTotalExpansions = document.getElementById('statTotalExpansions');
  const dashSearchInput = document.getElementById('dashSearchInput');
  const dashSearchResults = document.getElementById('dashSearchResults');
  const mostUsedList = document.getElementById('mostUsedList');
  const recentlyAddedList = document.getElementById('recentlyAddedList');

  // Confirmation Modal Elements
  const confirmModalOverlay = document.getElementById('confirmModalOverlay');
  const confirmModalTitle = document.getElementById('confirmModalTitle');
  const confirmModalMessage = document.getElementById('confirmModalMessage');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  const confirmPrimaryBtn = document.getElementById('confirmPrimaryBtn');
  const toastContainer = document.getElementById('dashboardToastContainer');

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `glass-toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => toast.remove(), 2500);
  }

  /**
   * Reusable Liquid Glass confirmation dialog supporting 2-button or 3-button choices.
   * Resolves to: true (primary), 'secondary' (secondary button), or false (cancel).
   */
  /**
   * Reusable Liquid Glass confirmation dialog.
   * Resolves to: true (primary confirm) or false (cancel).
   */
  function confirmAction({
    title = 'Confirm Action',
    message = '',
    confirmLabel = 'Confirm',
    danger = true
  }) {
    return new Promise((resolve) => {
      confirmModalTitle.textContent = title;
      confirmModalMessage.textContent = message;
      confirmPrimaryBtn.textContent = confirmLabel;
      confirmPrimaryBtn.className = `glass-btn ${danger ? 'glass-btn-danger' : 'glass-btn-primary'}`;

      confirmModalOverlay.classList.add('open');

      const cleanup = (result) => {
        confirmModalOverlay.classList.remove('open');
        confirmCancelBtn.removeEventListener('click', onCancel);
        confirmPrimaryBtn.removeEventListener('click', onPrimary);
        confirmModalOverlay.removeEventListener('click', onBackdrop);
        resolve(result);
      };

      const onCancel = () => cleanup(false);
      const onPrimary = () => cleanup(true);
      const onBackdrop = (e) => {
        if (e.target === confirmModalOverlay) cleanup(false);
      };

      confirmCancelBtn.addEventListener('click', onCancel);
      confirmPrimaryBtn.addEventListener('click', onPrimary);
      confirmModalOverlay.addEventListener('click', onBackdrop);
    });
  }

  function switchView(viewName) {
    navItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === viewName);
    });
    viewSections.forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    if (viewName) {
      history.replaceState(null, '', `#${viewName}`);
    }
  }

  function renderSidebarStatus() {
    const { shortcuts, categories, settings } = appState;
    navShortcutsCount.textContent = String(shortcuts.length);
    navCategoriesCount.textContent = String(categories.length);

    if (settings) {
      sidebarGlobalToggle.checked = Boolean(settings.enabled);
      sidebarStatusSub.textContent = settings.enabled ? 'Active across sites' : 'Globally paused';

      themeSegBtns.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.themeVal === settings.theme);
      });
    }
  }

  function renderMiniShortcutRow(sc, metaText) {
    const row = document.createElement('div');
    row.className = 'mini-row glass-card glass-card-interactive';
    row.style.cursor = 'pointer';

    const left = document.createElement('div');
    left.className = 'mini-row-left';

    const pill = document.createElement('span');
    pill.className = 'glass-trigger-pill';
    pill.textContent = sc.trigger;

    const title = document.createElement('span');
    title.className = 'mini-row-title';
    title.textContent = sc.title || sc.trigger;

    left.append(pill, title);

    const meta = document.createElement('span');
    meta.className = 'mini-row-meta';
    meta.textContent = metaText;

    row.append(left, meta);
    row.addEventListener('click', () => {
      globalThis.STE_SHORTCUTS_UI.openModal(sc);
    });

    return row;
  }

  function renderOverview() {
    const { shortcuts } = appState;
    const activeCount = shortcuts.filter((s) => s.enabled).length;
    const favCount = shortcuts.filter((s) => s.favorite).length;
    const totalUses = shortcuts.reduce((sum, s) => sum + (s.useCount || 0), 0);

    statTotalShortcuts.textContent = String(shortcuts.length);
    statActiveShortcuts.textContent = String(activeCount);
    statFavoriteShortcuts.textContent = String(favCount);
    statTotalExpansions.textContent = String(totalUses);

    // Most Used Top 5
    mostUsedList.innerHTML = '';
    const mostUsed = [...shortcuts]
      .sort((a, b) => (b.useCount || 0) - (a.useCount || 0))
      .slice(0, 5);

    if (mostUsed.length === 0) {
      mostUsedList.innerHTML = '<div class="popup-empty">No shortcuts yet.</div>';
    } else {
      mostUsed.forEach((sc) => {
        mostUsedList.appendChild(renderMiniShortcutRow(sc, `${sc.useCount || 0} uses`));
      });
    }

    // Recently Added Top 5
    recentlyAddedList.innerHTML = '';
    const recent = [...shortcuts]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 5);

    if (recent.length === 0) {
      recentlyAddedList.innerHTML = '<div class="popup-empty">No shortcuts yet.</div>';
    } else {
      recent.forEach((sc) => {
        const dateStr = new Date(sc.createdAt || Date.now()).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric'
        });
        recentlyAddedList.appendChild(renderMiniShortcutRow(sc, dateStr));
      });
    }

    renderDashboardSearch();
  }

  function renderDashboardSearch() {
    const q = dashSearchInput.value.trim().toLowerCase();
    if (!q) {
      dashSearchResults.hidden = true;
      dashSearchResults.innerHTML = '';
      return;
    }

    const matches = appState.shortcuts
      .filter(
        (s) =>
          s.trigger.toLowerCase().includes(q) ||
          (s.title && s.title.toLowerCase().includes(q)) ||
          s.expansion.toLowerCase().includes(q)
      )
      .slice(0, 6);

    dashSearchResults.hidden = false;
    dashSearchResults.innerHTML = '';

    if (matches.length === 0) {
      dashSearchResults.innerHTML = '<div class="setting-desc">No matching shortcuts found.</div>';
      return;
    }

    matches.forEach((sc) => {
      const preview = sc.expansion.replace(/\n+/g, ' ').slice(0, 42);
      dashSearchResults.appendChild(renderMiniShortcutRow(sc, preview));
    });
  }

  async function reloadAndRenderAll() {
    const [shortcuts, categories, settings] = await Promise.all([
      Storage.getShortcuts(),
      Storage.getCategories(),
      Storage.getSettings()
    ]);

    appState = { shortcuts, categories, settings };

    renderSidebarStatus();
    renderOverview();
    globalThis.STE_SHORTCUTS_UI.render();
    globalThis.STE_CATEGORIES_UI.render();
    globalThis.STE_SETTINGS_UI.render();
  }

  /* =========================================================================
     GLOBAL EVENT LISTENERS
     ========================================================================= */

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
  });

  dashQuickAddBtn.addEventListener('click', () => {
    globalThis.STE_SHORTCUTS_UI.openModal(null);
  });

  dashSearchInput.addEventListener('input', renderDashboardSearch);

  sidebarGlobalToggle.addEventListener('change', async () => {
    await Storage.updateSettings({ enabled: sidebarGlobalToggle.checked });
    showToast(sidebarGlobalToggle.checked ? 'Text expansion enabled' : 'Text expansion paused');
  });

  themeSegBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const selectedTheme = btn.dataset.themeVal;
      await Storage.updateSettings({ theme: selectedTheme });
      Theme.applyTheme(selectedTheme);
    });
  });

  // Escape key closes open modals
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      globalThis.STE_SHORTCUTS_UI.closeModal();
    }
  });

  // Live reactive updates whenever storage changes anywhere
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (
      areaName === 'local' &&
      (changes[STORAGE_KEYS.SHORTCUTS] ||
        changes[STORAGE_KEYS.CATEGORIES] ||
        changes[STORAGE_KEYS.SETTINGS])
    ) {
      reloadAndRenderAll();
    }
  });

  // Boot Dashboard Application
  (async function initDashboard() {
    await Theme.initTheme();

    const deps = {
      getState: () => appState,
      showToast,
      confirm: confirmAction,
      switchView
    };

    globalThis.STE_SHORTCUTS_UI.init(deps);
    globalThis.STE_CATEGORIES_UI.init(deps);
    globalThis.STE_SETTINGS_UI.init(deps);

    await reloadAndRenderAll();

    // Support direct URL hash routing (#shortcuts, #categories, #settings)
    const initialHash = window.location.hash.replace('#', '');
    if (['overview', 'shortcuts', 'categories', 'settings'].includes(initialHash)) {
      switchView(initialHash);
    }
  })();
})();