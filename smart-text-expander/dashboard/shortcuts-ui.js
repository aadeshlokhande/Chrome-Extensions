/**
 * Smart Text Expander - Shortcuts Management UI
 * Handles CRUD operations, search, filtering, sorting, variable chip insertion, and modals.
 */
(function (root) {
  'use strict';

  const Storage = root.STE_STORAGE;
  const Validator = root.STE_VALIDATOR;

  let getAppState = null;
  let notifyToast = null;
  let openConfirmDialog = null;

  // DOM Elements
  const newShortcutBtn = document.getElementById('newShortcutBtn');
  const scSearchInput = document.getElementById('scSearchInput');
  const scCategoryFilter = document.getElementById('scCategoryFilter');
  const scStatusFilter = document.getElementById('scStatusFilter');
  const scSortSelect = document.getElementById('scSortSelect');
  const shortcutsGrid = document.getElementById('shortcutsGrid');

  // Add / Edit Modal Elements
  const modalOverlay = document.getElementById('shortcutModalOverlay');
  const modalTitle = document.getElementById('shortcutModalTitle');
  const modalForm = document.getElementById('shortcutModalForm');
  const modalShortcutId = document.getElementById('modalShortcutId');
  const modalTriggerInput = document.getElementById('modalTriggerInput');
  const modalTitleInput = document.getElementById('modalTitleInput');
  const modalCategorySelect = document.getElementById('modalCategorySelect');
  const modalEnabledCheck = document.getElementById('modalEnabledCheck');
  const modalFavoriteCheck = document.getElementById('modalFavoriteCheck');
  const modalExpansionInput = document.getElementById('modalExpansionInput');
  const modalVariableChips = document.getElementById('modalVariableChips');
  const modalFormError = document.getElementById('modalFormError');
  const closeShortcutModalBtn = document.getElementById('closeShortcutModalBtn');
  const cancelShortcutModalBtn = document.getElementById('cancelShortcutModalBtn');

  function formatDateShort(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function populateCategoryDropdowns(categories) {
    const currentFilterVal = scCategoryFilter.value || 'all';
    scCategoryFilter.innerHTML = '<option value="all">All Categories</option>';
    modalCategorySelect.innerHTML = '';

    categories.forEach((cat) => {
      const filterOpt = document.createElement('option');
      filterOpt.value = cat.id;
      filterOpt.textContent = cat.name;
      scCategoryFilter.appendChild(filterOpt);

      const modalOpt = document.createElement('option');
      modalOpt.value = cat.id;
      modalOpt.textContent = cat.name;
      modalCategorySelect.appendChild(modalOpt);
    });

    if ([...scCategoryFilter.options].some((o) => o.value === currentFilterVal)) {
      scCategoryFilter.value = currentFilterVal;
    }
  }

  function openShortcutModal(shortcut = null) {
    const { categories } = getAppState();
    populateCategoryDropdowns(categories);
    modalFormError.hidden = true;

    if (shortcut) {
      modalTitle.textContent = 'Edit Shortcut';
      modalShortcutId.value = shortcut.id;
      modalTriggerInput.value = shortcut.trigger;
      modalTitleInput.value = shortcut.title || '';
      modalCategorySelect.value = shortcut.categoryId || 'cat_general';
      modalEnabledCheck.checked = Boolean(shortcut.enabled);
      modalFavoriteCheck.checked = Boolean(shortcut.favorite);
      modalExpansionInput.value = shortcut.expansion;
    } else {
      modalTitle.textContent = 'New Shortcut';
      modalForm.reset();
      modalShortcutId.value = '';
      modalCategorySelect.value = 'cat_general';
      modalEnabledCheck.checked = true;
      modalFavoriteCheck.checked = false;
    }

    modalOverlay.classList.add('open');
    setTimeout(() => modalTriggerInput.focus(), 60);
  }

  function closeShortcutModal() {
    modalOverlay.classList.remove('open');
    modalFormError.hidden = true;
  }

  function insertTextAtTextareaCursor(textarea, snippet) {
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const before = textarea.value.slice(0, start);
    const after = textarea.value.slice(end);
    textarea.value = before + snippet + after;
    const nextPos = start + snippet.length;
    textarea.focus();
    textarea.setSelectionRange(nextPos, nextPos);
  }

  function getFilteredAndSortedShortcuts(shortcuts) {
    const query = scSearchInput.value.trim().toLowerCase();
    const catFilter = scCategoryFilter.value;
    const statusFilter = scStatusFilter.value;
    const sortBy = scSortSelect.value;

    let result = [...shortcuts];

    if (catFilter !== 'all') {
      result = result.filter((s) => s.categoryId === catFilter);
    }

    if (statusFilter === 'active') {
      result = result.filter((s) => s.enabled);
    } else if (statusFilter === 'disabled') {
      result = result.filter((s) => !s.enabled);
    } else if (statusFilter === 'favorites') {
      result = result.filter((s) => s.favorite);
    }

    if (query) {
      result = result.filter(
        (s) =>
          s.trigger.toLowerCase().includes(query) ||
          (s.title && s.title.toLowerCase().includes(query)) ||
          s.expansion.toLowerCase().includes(query)
      );
    }

    result.sort((a, b) => {
      if (sortBy === 'name') {
        return a.trigger.localeCompare(b.trigger);
      }
      if (sortBy === 'most_used') {
        return (b.useCount || 0) - (a.useCount || 0) || (b.createdAt || 0) - (a.createdAt || 0);
      }
      // Default: recently added
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    return result;
  }

  function renderShortcutsView() {
    const { shortcuts, categories } = getAppState();
    populateCategoryDropdowns(categories);

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const filtered = getFilteredAndSortedShortcuts(shortcuts);

    shortcutsGrid.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state-box glass-panel';
      empty.textContent =
        shortcuts.length === 0
          ? 'No shortcuts created yet. Click "New Shortcut" to create your first snippet!'
          : 'No shortcuts match the current search or filter criteria.';
      shortcutsGrid.appendChild(empty);
      return;
    }

    filtered.forEach((sc) => {
      const category = catMap.get(sc.categoryId) || { name: 'General', color: '#007AFF' };
      const card = document.createElement('article');
      card.className = `sc-card glass-panel ${sc.enabled ? '' : 'is-disabled'}`;

      // Top Header
      const top = document.createElement('div');
      top.className = 'sc-card-top';

      const identity = document.createElement('div');
      identity.className = 'sc-card-identity';

      const triggersRow = document.createElement('div');
      triggersRow.className = 'sc-card-triggers';

      const triggerPill = document.createElement('span');
      triggerPill.className = 'glass-trigger-pill';
      triggerPill.textContent = sc.trigger;

      const catBadge = document.createElement('span');
      catBadge.className = 'glass-badge';
      catBadge.innerHTML = `<span class="cat-dot" style="background:${category.color}"></span>${escapeHtml(category.name)}`;

      triggersRow.append(triggerPill, catBadge);

      const titleEl = document.createElement('div');
      titleEl.className = 'sc-card-title';
      titleEl.textContent = sc.title || sc.trigger;

      identity.append(triggersRow, titleEl);

      // Action Buttons (Favorite, Edit, Delete)
      const actions = document.createElement('div');
      actions.className = 'sc-card-actions';

      const favBtn = document.createElement('button');
      favBtn.type = 'button';
      favBtn.className = `glass-icon-btn favorite ${sc.favorite ? 'active' : ''}`;
      favBtn.title = sc.favorite ? 'Remove Favorite' : 'Favorite Shortcut';
      favBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="${sc.favorite ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
        </svg>
      `;
      favBtn.addEventListener('click', () => Storage.toggleShortcutFavorite(sc.id));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'glass-icon-btn';
      editBtn.title = 'Edit Shortcut';
      editBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>
        </svg>
      `;
      editBtn.addEventListener('click', () => openShortcutModal(sc));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'glass-icon-btn danger';
      deleteBtn.title = 'Delete Shortcut';
      deleteBtn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
        </svg>
      `;
      deleteBtn.addEventListener('click', async () => {
        const confirmed = await openConfirmDialog({
          title: 'Delete Shortcut',
          message: `Are you sure you want to delete "${sc.trigger}" (${sc.title})? This action cannot be undone.`,
          confirmLabel: 'Delete Shortcut',
          danger: true
        });
        if (confirmed) {
          await Storage.deleteShortcut(sc.id);
          notifyToast(`Deleted ${sc.trigger}`);
        }
      });

      actions.append(favBtn, editBtn, deleteBtn);
      top.append(identity, actions);

      // Expansion Preview Box
      const body = document.createElement('div');
      body.className = 'sc-card-body';
      body.textContent = sc.expansion;

      // Footer (Usage Stats + Enable Toggle)
      const footer = document.createElement('div');
      footer.className = 'sc-card-footer';

      const meta = document.createElement('span');
      meta.className = 'sc-meta-stats';
      meta.textContent = `Used ${sc.useCount || 0}× · Updated ${formatDateShort(sc.updatedAt || sc.createdAt)}`;

      const toggleLabel = document.createElement('label');
      toggleLabel.className = 'glass-switch sm';
      toggleLabel.title = sc.enabled ? 'Disable Shortcut' : 'Enable Shortcut';

      const toggleInput = document.createElement('input');
      toggleInput.type = 'checkbox';
      toggleInput.checked = Boolean(sc.enabled);
      toggleInput.addEventListener('change', () => Storage.toggleShortcutEnabled(sc.id));

      const slider = document.createElement('span');
      slider.className = 'glass-switch-slider';
      toggleLabel.append(toggleInput, slider);

      footer.append(meta, toggleLabel);
      card.append(top, body, footer);
      shortcutsGrid.appendChild(card);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"');
  }

  function initShortcutsUI(deps) {
    getAppState = deps.getState;
    notifyToast = deps.showToast;
    openConfirmDialog = deps.confirm;

    newShortcutBtn.addEventListener('click', () => openShortcutModal(null));
    closeShortcutModalBtn.addEventListener('click', closeShortcutModal);
    cancelShortcutModalBtn.addEventListener('click', closeShortcutModal);

    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) closeShortcutModal();
    });

    modalVariableChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.glass-var-chip');
      if (!chip) return;
      insertTextAtTextareaCursor(modalExpansionInput, chip.dataset.var);
    });

    modalForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      modalFormError.hidden = true;

      const { shortcuts, settings } = getAppState();
      const editingId = modalShortcutId.value || null;

      const payload = {
        trigger: modalTriggerInput.value,
        title: modalTitleInput.value,
        categoryId: modalCategorySelect.value || 'cat_general',
        enabled: modalEnabledCheck.checked,
        favorite: modalFavoriteCheck.checked,
        expansion: modalExpansionInput.value
      };

      const check = Validator.validateShortcutInput(
        payload,
        shortcuts,
        editingId,
        settings.caseSensitive
      );

      if (!check.valid) {
        modalFormError.textContent = check.errors[0];
        modalFormError.hidden = false;
        return;
      }

      try {
        if (editingId) {
          await Storage.updateShortcut(editingId, payload);
          notifyToast(`Updated "${payload.trigger.trim()}"`);
        } else {
          await Storage.addShortcut(payload);
          notifyToast(`Created "${payload.trigger.trim()}"`);
        }
        closeShortcutModal();
      } catch (err) {
        modalFormError.textContent = err.message || 'Failed to save shortcut.';
        modalFormError.hidden = false;
      }
    });

    scSearchInput.addEventListener('input', renderShortcutsView);
    scCategoryFilter.addEventListener('change', renderShortcutsView);
    scStatusFilter.addEventListener('change', renderShortcutsView);
    scSortSelect.addEventListener('change', renderShortcutsView);
  }

  root.STE_SHORTCUTS_UI = {
    init: initShortcutsUI,
    render: renderShortcutsView,
    openModal: openShortcutModal,
    closeModal: closeShortcutModal
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);