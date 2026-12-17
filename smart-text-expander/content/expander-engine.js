/**
 * Smart Text Expander - Core Text Expansion Engine
 * Detects shortcut triggers in real time across static and dynamically loaded web elements.
 */
(function (root) {
  'use strict';

  // Prevent duplicate initialization if injected multiple times
  if (root.__STE_EXPANDER_INITIALIZED__) return;
  root.__STE_EXPANDER_INITIALIZED__ = true;

  const {
    STORAGE_KEYS,
    TRIGGER_MODES,
    DEFAULT_SETTINGS,
    MESSAGE_TYPES,
    MAX_BUFFER_LENGTH
  } = root.STE_CONSTANTS;

  const DOM = root.STE_DOM;
  const VARS = root.STE_VARIABLES;
  const DIALOG = root.STE_DIALOG;

  let shortcuts = [];
  let settings = { ...DEFAULT_SETTINGS };
  let isExpanding = false;
  let isDomainBlocked = false;

  /**
   * Checks whether this content script is still connected to an active extension runtime.
   */
  function isExtensionContextValid() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  /* =========================================================================
     DOMAIN RESTRICTION CHECKER
     ========================================================================= */

  function getCurrentHostname() {
    try {
      return (window.location.hostname || '').toLowerCase().replace(/^www\./, '');
    } catch (_) {
      return '';
    }
  }

  function checkDomainExcluded(excludedList) {
    if (!Array.isArray(excludedList) || excludedList.length === 0) return false;
    const host = getCurrentHostname();
    if (!host) return false;

    return excludedList.some((rawDomain) => {
      const domain = String(rawDomain || '').trim().toLowerCase().replace(/^www\./, '');
      if (!domain) return false;
      return host === domain || host.endsWith(`.${domain}`);
    });
  }

  /* =========================================================================
     STATE LOADING & REAL-TIME SYNC
     ========================================================================= */

  async function loadInitialState() {
    if (!isExtensionContextValid()) return;
    try {
      const data = await chrome.storage.local.get([
        STORAGE_KEYS.SHORTCUTS,
        STORAGE_KEYS.SETTINGS
      ]);
      shortcuts = Array.isArray(data[STORAGE_KEYS.SHORTCUTS]) ? data[STORAGE_KEYS.SHORTCUTS] : [];
      settings = { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) };
      isDomainBlocked = checkDomainExcluded(settings.excludedDomains);
    } catch (_) {
      // Silently ignore if extension context was reloaded mid-flight
    }
  }

  if (isExtensionContextValid() && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (!isExtensionContextValid() || areaName !== 'local') return;

      if (changes[STORAGE_KEYS.SHORTCUTS]) {
        const nextList = changes[STORAGE_KEYS.SHORTCUTS].newValue;
        shortcuts = Array.isArray(nextList) ? nextList : [];
      }

      if (changes[STORAGE_KEYS.SETTINGS]) {
        const nextSettings = changes[STORAGE_KEYS.SETTINGS].newValue;
        settings = { ...DEFAULT_SETTINGS, ...(nextSettings || {}) };
        isDomainBlocked = checkDomainExcluded(settings.excludedDomains);
      }
    });
  }

  /* =========================================================================
     SHORTCUT MATCHING LOGIC
     ========================================================================= */

  function hasValidPrecedingBoundary(textBeforeTrigger) {
    if (!textBeforeTrigger || textBeforeTrigger.length === 0) return true;
    const prevChar = textBeforeTrigger[textBeforeTrigger.length - 1];
    return /[\s([{"'`<>\-–—.,!?;:/\\]/.test(prevChar);
  }

  function findMatchingShortcut(textBeforeCursor) {
    if (!textBeforeCursor || shortcuts.length === 0) return null;

    const caseSensitive = Boolean(settings.caseSensitive);
    const haystack = caseSensitive ? textBeforeCursor : textBeforeCursor.toLowerCase();

    let bestMatch = null;

    for (let i = 0; i < shortcuts.length; i++) {
      const sc = shortcuts[i];
      if (!sc || !sc.enabled || !sc.trigger) continue;

      const needle = caseSensitive ? sc.trigger : sc.trigger.toLowerCase();
      if (haystack.length < needle.length) continue;

      if (haystack.endsWith(needle)) {
        const prefix = textBeforeCursor.slice(0, textBeforeCursor.length - needle.length);
        if (!hasValidPrecedingBoundary(prefix)) continue;

        if (!bestMatch || needle.length > bestMatch.trigger.length) {
          bestMatch = sc;
        }
      }
    }

    return bestMatch;
  }

  /* =========================================================================
     EXPANSION EXECUTION PIPELINE
     ========================================================================= */

  async function executeExpansion(targetEl, shortcut, trailingDelimiter = '') {
    if (isExpanding || !isExtensionContextValid()) return;
    isExpanding = true;

    try {
      const customVars = VARS.extractCustomVariables(shortcut.expansion);
      let customValues = {};

      if (customVars.length > 0) {
        const savedSelection = DOM.captureSelectionState(targetEl);
        const userInputs = await DIALOG.promptForCustomVariables(
          customVars,
          shortcut.trigger,
          settings.theme
        );

        if (userInputs === null) {
          DOM.restoreSelectionState(savedSelection);
          return;
        }

        customValues = userInputs;
        DOM.restoreSelectionState(savedSelection);
      }

      const resolvedBody = await VARS.resolveTemplate(shortcut.expansion, customValues);
      const finalOutput = resolvedBody + trailingDelimiter;

      const replaceLen = shortcut.trigger.length;
      const replaced = DOM.replaceTextBeforeCursor(targetEl, replaceLen, finalOutput);

      if (replaced && isExtensionContextValid()) {
        if (settings.showNotification) {
          DIALOG.showExpansionToast(shortcut.trigger, settings.theme);
        }

        try {
          chrome.runtime.sendMessage({
            type: MESSAGE_TYPES.SHORTCUT_EXPANDED,
            shortcutId: shortcut.id
          }).catch(() => {});
        } catch (_) {
          // Ignore if service worker is waking up or context invalidated
        }
      }
    } catch (err) {
      if (isExtensionContextValid()) {
        console.warn('[STE Engine] Expansion skipped:', err?.message || err);
      }
    } finally {
      setTimeout(() => {
        isExpanding = false;
      }, 30);
    }
  }

  /* =========================================================================
     EVENT LISTENERS
     ========================================================================= */

  function isTriggerKeyMatch(event, triggerMode) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
      return false;
    }

    switch (triggerMode) {
      case TRIGGER_MODES.SPACE:
        return event.key === ' ' || event.code === 'Space';
      case TRIGGER_MODES.ENTER:
        return event.key === 'Enter';
      case TRIGGER_MODES.TAB:
        return event.key === 'Tab';
      default:
        return false;
    }
  }

  function getDelimiterForMode(triggerMode) {
    switch (triggerMode) {
      case TRIGGER_MODES.SPACE:
        return ' ';
      case TRIGGER_MODES.ENTER:
        return '\n';
      case TRIGGER_MODES.TAB:
        return '\t';
      default:
        return '';
    }
  }

  document.addEventListener(
    'keydown',
    (event) => {
      if (!isExtensionContextValid()) return;
      if (isExpanding || !settings.enabled || isDomainBlocked) return;
      if (settings.triggerMode === TRIGGER_MODES.AUTO) return;
      if (!isTriggerKeyMatch(event, settings.triggerMode)) return;

      const targetEl = DOM.getDeepActiveElement(document);
      if (!DOM.isEditableTarget(targetEl)) return;

      const textBefore = DOM.getTextBeforeCursor(targetEl, MAX_BUFFER_LENGTH);
      const matched = findMatchingShortcut(textBefore);
      if (!matched) return;

      event.preventDefault();
      event.stopPropagation();

      const delimiter = getDelimiterForMode(settings.triggerMode);
      executeExpansion(targetEl, matched, delimiter);
    },
    true
  );

  document.addEventListener(
    'input',
    (event) => {
      if (!isExtensionContextValid()) return;
      if (isExpanding || !settings.enabled || isDomainBlocked) return;
      if (settings.triggerMode !== TRIGGER_MODES.AUTO) return;
      if (event.isComposing) return;

      if (
        event.inputType &&
        (event.inputType.startsWith('delete') || event.inputType === 'historyUndo')
      ) {
        return;
      }

      const targetEl = DOM.getDeepActiveElement(document);
      if (!DOM.isEditableTarget(targetEl)) return;

      const textBefore = DOM.getTextBeforeCursor(targetEl, MAX_BUFFER_LENGTH);
      const matched = findMatchingShortcut(textBefore);
      if (!matched) return;

      executeExpansion(targetEl, matched, '');
    },
    true
  );

  loadInitialState();
})(typeof globalThis !== 'undefined' ? globalThis : this);