/**
 * Smart Text Expander - Shared Constants & Default Configurations
 * Attached to globalThis so both content scripts and ES modules can access cleanly.
 */
(function (root) {
  'use strict';

  const STORAGE_KEYS = {
    SHORTCUTS: 'ste_shortcuts',
    CATEGORIES: 'ste_categories',
    SETTINGS: 'ste_settings',
    INITIALIZED: 'ste_initialized'
  };

  const TRIGGER_MODES = {
    SPACE: 'space',
    ENTER: 'enter',
    TAB: 'tab',
    AUTO: 'auto'
  };

  const THEME_MODES = {
    SYSTEM: 'system',
    LIGHT: 'light',
    DARK: 'dark'
  };

  const DEFAULT_SETTINGS = {
    enabled: true,
    triggerMode: TRIGGER_MODES.SPACE,
    caseSensitive: false,
    showNotification: true,
    theme: THEME_MODES.SYSTEM,
    excludedDomains: []
  };

  const DEFAULT_CATEGORIES = [
    {
      id: 'cat_general',
      name: 'General',
      color: '#007AFF',
      createdAt: Date.now()
    },
    {
      id: 'cat_email',
      name: 'Email & Replies',
      color: '#34C759',
      createdAt: Date.now()
    },
    {
      id: 'cat_work',
      name: 'Work & Snippets',
      color: '#AF52DE',
      createdAt: Date.now()
    }
  ];

  const BUILTIN_VARIABLES = [
    {
      token: '{{date}}',
      label: 'Current Date',
      example: 'Dec 16, 2026'
    },
    {
      token: '{{time}}',
      label: 'Current Time',
      example: '02:06 AM'
    },
    {
      token: '{{datetime}}',
      label: 'Date & Time',
      example: 'Dec 16, 2026 02:06 AM'
    },
    {
      token: '{{day}}',
      label: 'Day of Week',
      example: 'Wednesday'
    },
    {
      token: '{{clipboard}}',
      label: 'Clipboard Text',
      example: 'Copied content'
    }
  ];

  const MESSAGE_TYPES = {
    GET_CLIPBOARD: 'STE_GET_CLIPBOARD',
    OPEN_DASHBOARD: 'STE_OPEN_DASHBOARD',
    SHORTCUT_EXPANDED: 'STE_SHORTCUT_EXPANDED',
    RESET_ALL_DATA: 'STE_RESET_ALL_DATA'
  };

  root.STE_CONSTANTS = Object.freeze({
    STORAGE_KEYS,
    TRIGGER_MODES,
    THEME_MODES,
    DEFAULT_SETTINGS,
    DEFAULT_CATEGORIES,
    BUILTIN_VARIABLES,
    MESSAGE_TYPES,
    MAX_BUFFER_LENGTH: 100,
    EXPORT_SCHEMA_VERSION: '1.0'
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);