/**
 * Smart Text Expander - Storage Engine
 * Handles all chrome.storage.local persistence for shortcuts, categories, and settings.
 */
(function (root) {
  'use strict';

  const {
    STORAGE_KEYS,
    DEFAULT_SETTINGS,
    DEFAULT_CATEGORIES,
    EXPORT_SCHEMA_VERSION
  } = root.STE_CONSTANTS;

  function generateId(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /* =========================================================================
     SHORTCUTS CRUD
     ========================================================================= */

  async function getShortcuts() {
    const res = await chrome.storage.local.get(STORAGE_KEYS.SHORTCUTS);
    return Array.isArray(res[STORAGE_KEYS.SHORTCUTS]) ? res[STORAGE_KEYS.SHORTCUTS] : [];
  }

  async function saveShortcuts(shortcuts) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SHORTCUTS]: shortcuts });
    return shortcuts;
  }

  async function addShortcut(data) {
    const shortcuts = await getShortcuts();
    const now = Date.now();
    const newShortcut = {
      id: generateId('sc'),
      trigger: data.trigger.trim(),
      title: (data.title || '').trim() || data.trigger.trim(),
      expansion: data.expansion,
      categoryId: data.categoryId || 'cat_general',
      enabled: data.enabled !== undefined ? Boolean(data.enabled) : true,
      favorite: Boolean(data.favorite),
      useCount: 0,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now
    };
    shortcuts.unshift(newShortcut);
    await saveShortcuts(shortcuts);
    return newShortcut;
  }

  async function updateShortcut(id, updates) {
    const shortcuts = await getShortcuts();
    const idx = shortcuts.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new Error('Shortcut not found.');
    }

    const updated = {
      ...shortcuts[idx],
      ...updates,
      updatedAt: Date.now()
    };

    if (typeof updated.trigger === 'string') {
      updated.trigger = updated.trigger.trim();
    }
    if (typeof updated.title === 'string') {
      updated.title = updated.title.trim() || updated.trigger;
    }

    shortcuts[idx] = updated;
    await saveShortcuts(shortcuts);
    return updated;
  }

  async function deleteShortcut(id) {
    const shortcuts = await getShortcuts();
    const filtered = shortcuts.filter((s) => s.id !== id);
    await saveShortcuts(filtered);
    return true;
  }

  async function toggleShortcutEnabled(id) {
    const shortcuts = await getShortcuts();
    const target = shortcuts.find((s) => s.id === id);
    if (!target) return null;
    return updateShortcut(id, { enabled: !target.enabled });
  }

  async function toggleShortcutFavorite(id) {
    const shortcuts = await getShortcuts();
    const target = shortcuts.find((s) => s.id === id);
    if (!target) return null;
    return updateShortcut(id, { favorite: !target.favorite });
  }

  async function incrementUsageCount(id) {
    const shortcuts = await getShortcuts();
    const idx = shortcuts.findIndex((s) => s.id === id);
    if (idx === -1) return;
    shortcuts[idx].useCount = (shortcuts[idx].useCount || 0) + 1;
    shortcuts[idx].lastUsedAt = Date.now();
    await saveShortcuts(shortcuts);
  }

  /* =========================================================================
     CATEGORIES CRUD
     ========================================================================= */

  async function getCategories() {
    const res = await chrome.storage.local.get(STORAGE_KEYS.CATEGORIES);
    const cats = res[STORAGE_KEYS.CATEGORIES];
    if (!Array.isArray(cats) || cats.length === 0) {
      await chrome.storage.local.set({ [STORAGE_KEYS.CATEGORIES]: DEFAULT_CATEGORIES });
      return [...DEFAULT_CATEGORIES];
    }
    return cats;
  }

  async function saveCategories(categories) {
    await chrome.storage.local.set({ [STORAGE_KEYS.CATEGORIES]: categories });
    return categories;
  }

  async function addCategory({ name, color = '#007AFF' }) {
    const categories = await getCategories();
    const trimmed = name.trim();
    const exists = categories.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      throw new Error(`Category "${trimmed}" already exists.`);
    }

    const newCat = {
      id: generateId('cat'),
      name: trimmed,
      color,
      createdAt: Date.now()
    };
    categories.push(newCat);
    await saveCategories(categories);
    return newCat;
  }

  async function updateCategory(id, updates) {
    const categories = await getCategories();
    const idx = categories.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error('Category not found.');
    }

    if (updates.name) {
      const trimmed = updates.name.trim();
      const duplicate = categories.some(
        (c) => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (duplicate) {
        throw new Error(`Category "${trimmed}" already exists.`);
      }
      updates.name = trimmed;
    }

    categories[idx] = { ...categories[idx], ...updates };
    await saveCategories(categories);
    return categories[idx];
  }

  async function deleteCategory(id) {
    if (id === 'cat_general') {
      throw new Error('Default "General" category cannot be deleted.');
    }
    const categories = await getCategories();
    const filtered = categories.filter((c) => c.id !== id);
    await saveCategories(filtered);

    // Reassign orphaned shortcuts to General
    const shortcuts = await getShortcuts();
    let changed = false;
    const updatedShortcuts = shortcuts.map((sc) => {
      if (sc.categoryId === id) {
        changed = true;
        return { ...sc, categoryId: 'cat_general', updatedAt: Date.now() };
      }
      return sc;
    });
    if (changed) {
      await saveShortcuts(updatedShortcuts);
    }
    return true;
  }

  /* =========================================================================
     SETTINGS & WEBSITE EXCLUSIONS
     ========================================================================= */

  async function getSettings() {
    const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
    return {
      ...DEFAULT_SETTINGS,
      ...(res[STORAGE_KEYS.SETTINGS] || {})
    };
  }

  async function updateSettings(partialSettings) {
    const current = await getSettings();
    const next = { ...current, ...partialSettings };
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: next });
    return next;
  }

  async function resetSettings() {
    const fresh = { ...DEFAULT_SETTINGS, excludedDomains: [] };
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: fresh });
    return fresh;
  }

  /* =========================================================================
     IMPORT / EXPORT & BACKUP
     ========================================================================= */

  async function exportAllData() {
    const [shortcuts, categories, settings] = await Promise.all([
      getShortcuts(),
      getCategories(),
      getSettings()
    ]);

    return {
      app: 'Smart Text Expander',
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        shortcuts,
        categories,
        settings
      }
    };
  }

  /**
   * Imports validated data with mode: 'merge' | 'overwrite'
   */
  async function importData(validatedPayload, mode = 'merge') {
    const incomingShortcuts = validatedPayload.shortcuts || [];
    const incomingCategories = validatedPayload.categories || [];
    const incomingSettings = validatedPayload.settings || null;

    if (mode === 'overwrite') {
      const finalCategories =
        incomingCategories.length > 0 ? incomingCategories : [...DEFAULT_CATEGORIES];
      if (!finalCategories.some((c) => c.id === 'cat_general')) {
        finalCategories.unshift(DEFAULT_CATEGORIES[0]);
      }

      await chrome.storage.local.set({
        [STORAGE_KEYS.SHORTCUTS]: incomingShortcuts,
        [STORAGE_KEYS.CATEGORIES]: finalCategories,
        ...(incomingSettings
          ? { [STORAGE_KEYS.SETTINGS]: { ...DEFAULT_SETTINGS, ...incomingSettings } }
          : {})
      });

      return {
        added: incomingShortcuts.length,
        updated: 0,
        skipped: 0
      };
    }

    // Merge mode: preserve existing shortcuts unless explicitly overwritten
    const existingShortcuts = await getShortcuts();
    const existingCategories = await getCategories();
    const catIds = new Set(existingCategories.map((c) => c.id));

    for (const cat of incomingCategories) {
      if (!catIds.has(cat.id)) {
        existingCategories.push(cat);
        catIds.add(cat.id);
      }
    }

    const triggerMap = new Map(
      existingShortcuts.map((s) => [s.trigger.toLowerCase(), s])
    );

    let added = 0;
    let skipped = 0;

    for (const item of incomingShortcuts) {
      const key = item.trigger.toLowerCase();
      if (triggerMap.has(key)) {
        skipped++;
        continue;
      }

      const safeCatId = catIds.has(item.categoryId) ? item.categoryId : 'cat_general';
      const now = Date.now();
      const normalized = {
        ...item,
        id: generateId('sc'),
        categoryId: safeCatId,
        createdAt: item.createdAt || now,
        updatedAt: now
      };
      existingShortcuts.unshift(normalized);
      triggerMap.set(key, normalized);
      added++;
    }

    await saveCategories(existingCategories);
    await saveShortcuts(existingShortcuts);

    return { added, updated: 0, skipped };
  }

  root.STE_STORAGE = {
    generateId,
    getShortcuts,
    saveShortcuts,
    addShortcut,
    updateShortcut,
    deleteShortcut,
    toggleShortcutEnabled,
    toggleShortcutFavorite,
    incrementUsageCount,
    getCategories,
    saveCategories,
    addCategory,
    updateCategory,
    deleteCategory,
    getSettings,
    updateSettings,
    resetSettings,
    exportAllData,
    importData
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);