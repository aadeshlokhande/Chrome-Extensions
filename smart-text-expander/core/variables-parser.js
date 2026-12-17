/**
 * Smart Text Expander - Dynamic Variables Parser
 * Resolves {{date}}, {{time}}, {{datetime}}, {{day}}, {{clipboard}}, and custom {{var}} placeholders.
 */
(function (root) {
  'use strict';

  const { MESSAGE_TYPES } = root.STE_CONSTANTS;
  const BUILTIN_NAMES = new Set(['date', 'time', 'datetime', 'day', 'clipboard']);
  const VARIABLE_REGEX = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;

  function formatDate(now = new Date()) {
    return now.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit'
    });
  }

  function formatTime(now = new Date()) {
    return now.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDateTime(now = new Date()) {
    return `${formatDate(now)} ${formatTime(now)}`;
  }

  function formatDay(now = new Date()) {
    return now.toLocaleDateString(undefined, { weekday: 'long' });
  }

  /**
   * Safely reads clipboard text via Navigator API with Background Service Worker fallback.
   */
  async function readClipboardSafely() {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        return text || '';
      }
    } catch (_) {
      // Document may lack focus or permission; fall back to service worker
    }

    try {
      if (chrome?.runtime?.sendMessage) {
        const response = await chrome.runtime.sendMessage({
          type: MESSAGE_TYPES.GET_CLIPBOARD
        });
        return response && typeof response.text === 'string' ? response.text : '';
      }
    } catch (_) {
      // Ignore if unavailable
    }

    return '';
  }

  /**
   * Extracts unique custom variable names (e.g., ["name", "company"]) in order of appearance.
   */
  function extractCustomVariables(template) {
    if (!template || typeof template !== 'string') return [];
    const found = [];
    const seen = new Set();
    let match;

    VARIABLE_REGEX.lastIndex = 0;
    while ((match = VARIABLE_REGEX.exec(template)) !== null) {
      const rawName = match[1];
      const lower = rawName.toLowerCase();
      if (!BUILTIN_NAMES.has(lower) && !seen.has(rawName)) {
        seen.add(rawName);
        found.push(rawName);
      }
    }
    return found;
  }

  /**
   * Resolves all built-in and custom variables inside a template string.
   */
  async function resolveTemplate(template, customValues = {}) {
    if (!template || typeof template !== 'string') return '';

    const now = new Date();
    const needsClipboard = /\{\{\s*clipboard\s*\}\}/i.test(template);
    const clipboardText = needsClipboard ? await readClipboardSafely() : '';

    return template.replace(VARIABLE_REGEX, (fullMatch, varName) => {
      const lower = varName.toLowerCase();

      switch (lower) {
        case 'date':
          return formatDate(now);
        case 'time':
          return formatTime(now);
        case 'datetime':
          return formatDateTime(now);
        case 'day':
          return formatDay(now);
        case 'clipboard':
          return clipboardText;
        default:
          if (Object.prototype.hasOwnProperty.call(customValues, varName)) {
            return customValues[varName];
          }
          return fullMatch;
      }
    });
  }

  root.STE_VARIABLES = {
    extractCustomVariables,
    resolveTemplate,
    formatDate,
    formatTime,
    formatDateTime,
    formatDay
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);