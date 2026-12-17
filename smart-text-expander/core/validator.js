/**
 * Smart Text Expander - Validation & Schema Guard
 */
(function (root) {
  'use strict';

  /**
   * Validates a shortcut form payload and checks for duplicate triggers.
   */
  function validateShortcutInput(input, existingShortcuts = [], excludeId = null, caseSensitive = false) {
    const errors = [];
    const trigger = typeof input.trigger === 'string' ? input.trigger.trim() : '';
    const expansion = typeof input.expansion === 'string' ? input.expansion : '';

    if (!trigger) {
      errors.push('Shortcut trigger is required.');
    } else if (trigger.length < 2) {
      errors.push('Shortcut trigger must be at least 2 characters long.');
    } else if (/\s/.test(trigger)) {
      errors.push('Shortcut trigger cannot contain spaces.');
    }

    if (!expansion || expansion.trim().length === 0) {
      errors.push('Expanded text cannot be empty.');
    }

    // Duplicate check
    const duplicate = findDuplicateShortcut(trigger, existingShortcuts, excludeId, caseSensitive);
    if (duplicate) {
      errors.push(`Trigger "${duplicate.trigger}" is already used by "${duplicate.title}".`);
    }

    return {
      valid: errors.length === 0,
      errors,
      duplicate
    };
  }

  /**
   * Finds any conflicting shortcut trigger.
   */
  function findDuplicateShortcut(trigger, existingShortcuts = [], excludeId = null, caseSensitive = false) {
    if (!trigger) return null;
    const normalizedInput = caseSensitive ? trigger.trim() : trigger.trim().toLowerCase();

    return (
      existingShortcuts.find((sc) => {
        if (excludeId && sc.id === excludeId) return false;
        const normalizedExisting = caseSensitive
          ? sc.trigger.trim()
          : sc.trigger.trim().toLowerCase();
        return normalizedExisting === normalizedInput;
      }) || null
    );
  }

  /**
   * Normalizes a URL or domain string into a clean hostname (e.g., "https://docs.google.com/foo" -> "docs.google.com").
   */
  function normalizeDomain(rawInput) {
    if (!rawInput || typeof rawInput !== 'string') return '';
    let cleaned = rawInput.trim().toLowerCase();
    if (!cleaned) return '';

    try {
      if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
        cleaned = 'https://' + cleaned;
      }
      const url = new URL(cleaned);
      return url.hostname.replace(/^www\./, '');
    } catch (_) {
      return rawInput
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .split('/')[0]
        .split('?')[0];
    }
  }

  function isValidDomain(domain) {
    if (!domain) return false;
    return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(domain) || domain === 'localhost';
  }

  /**
   * Validates imported JSON structure and sanitizes records.
   */
  function validateImportJson(rawText, existingShortcuts = []) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return {
        valid: false,
        error: 'Invalid JSON file format. Please select a valid Smart Text Expander JSON backup.'
      };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'Imported JSON root must be an object.' };
    }

    // Support both wrapped export format ({ data: { shortcuts } }) and raw array/shortcuts object
    const container = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
    const rawShortcuts = Array.isArray(container)
      ? container
      : Array.isArray(container.shortcuts)
      ? container.shortcuts
      : null;

    if (!rawShortcuts) {
      return {
        valid: false,
        error: 'No valid "shortcuts" array found in the imported file.'
      };
    }

    const sanitizedShortcuts = [];
    const seenTriggers = new Set();

    for (const item of rawShortcuts) {
      if (!item || typeof item !== 'object') continue;
      const trigger = typeof item.trigger === 'string' ? item.trigger.trim() : '';
      const expansion = typeof item.expansion === 'string' ? item.expansion : '';

      if (!trigger || trigger.length < 2 || /\s/.test(trigger) || !expansion) {
        continue;
      }

      const lowerKey = trigger.toLowerCase();
      if (seenTriggers.has(lowerKey)) continue;
      seenTriggers.add(lowerKey);

      sanitizedShortcuts.push({
        id: item.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        trigger,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : trigger,
        expansion,
        categoryId: typeof item.categoryId === 'string' ? item.categoryId : 'cat_general',
        enabled: item.enabled !== undefined ? Boolean(item.enabled) : true,
        favorite: Boolean(item.favorite),
        useCount: Number.isFinite(item.useCount) ? item.useCount : 0,
        lastUsedAt: item.lastUsedAt || null,
        createdAt: item.createdAt || Date.now(),
        updatedAt: item.updatedAt || Date.now()
      });
    }

    if (sanitizedShortcuts.length === 0) {
      return {
        valid: false,
        error: 'The imported file contains zero valid shortcuts.'
      };
    }

    // Sanitize categories if present
    const sanitizedCategories = [];
    if (Array.isArray(container.categories)) {
      for (const cat of container.categories) {
        if (cat && typeof cat.id === 'string' && typeof cat.name === 'string' && cat.name.trim()) {
          sanitizedCategories.push({
            id: cat.id,
            name: cat.name.trim(),
            color: typeof cat.color === 'string' ? cat.color : '#007AFF',
            createdAt: cat.createdAt || Date.now()
          });
        }
      }
    }

    // Detect duplicates against existing shortcuts
    const existingSet = new Set(existingShortcuts.map((s) => s.trigger.trim().toLowerCase()));
    const duplicateTriggers = sanitizedShortcuts
      .filter((s) => existingSet.has(s.trigger.toLowerCase()))
      .map((s) => s.trigger);

    return {
      valid: true,
      payload: {
        shortcuts: sanitizedShortcuts,
        categories: sanitizedCategories,
        settings: container.settings && typeof container.settings === 'object' ? container.settings : null
      },
      summary: {
        totalValid: sanitizedShortcuts.length,
        duplicateCount: duplicateTriggers.length,
        duplicateTriggers
      }
    };
  }

  root.STE_VALIDATOR = {
    validateShortcutInput,
    findDuplicateShortcut,
    normalizeDomain,
    isValidDomain,
    validateImportJson
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);