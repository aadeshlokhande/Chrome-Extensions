/**
 * Smart Text Expander - In-Page Custom Variable Dialog & Toast (Shadow DOM)
 * Prompts user for dynamic {{custom}} placeholders without host-page CSS interference.
 */
(function (root) {
  'use strict';

  const HOST_ID = 'ste-shadow-ui-host';
  let activeModalResolve = null;

  function isContextAlive() {
    return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
  }

  function detectEffectiveTheme(themeSetting) {
    if (themeSetting === 'dark' || themeSetting === 'light') {
      return themeSetting;
    }
    const prefersDark =
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  function removeExistingHost() {
    const existing = document.getElementById(HOST_ID);
    if (existing) existing.remove();
  }

  function createShadowContainer() {
    if (!isContextAlive()) return null;

    removeExistingHost();
    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.all = 'initial';
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = chrome.runtime.getURL('styles/content-modal.css');
    shadow.appendChild(link);

    return { host, shadow };
  }

  /**
   * Opens a Liquid Glass dialog asking the user to fill custom variable values.
   * Returns a Promise resolving to an object { varName: value } or null if cancelled.
   */
  function promptForCustomVariables(variableNames, shortcutTrigger, themeSetting = 'system') {
    if (!isContextAlive()) return Promise.resolve(null);

    if (activeModalResolve) {
      activeModalResolve(null);
      activeModalResolve = null;
    }

    return new Promise((resolve) => {
      const container = createShadowContainer();
      if (!container) {
        resolve(null);
        return;
      }

      activeModalResolve = resolve;
      const effectiveTheme = detectEffectiveTheme(themeSetting);
      const { host, shadow } = container;

      const overlay = document.createElement('div');
      overlay.className = `ste-overlay ${effectiveTheme === 'dark' ? 'ste-theme-dark' : ''}`;

      const dialog = document.createElement('form');
      dialog.className = 'ste-dialog';
      dialog.setAttribute('autocomplete', 'off');

      // Header
      const header = document.createElement('div');
      header.className = 'ste-header';

      const title = document.createElement('h3');
      title.className = 'ste-title';
      title.textContent = 'Fill Dynamic Variables';

      const badge = document.createElement('span');
      badge.className = 'ste-badge';
      badge.textContent = shortcutTrigger;

      header.append(title, badge);

      const subtitle = document.createElement('p');
      subtitle.className = 'ste-subtitle';
      subtitle.textContent = 'Enter values for the placeholders below to complete your text expansion.';

      // Input Fields
      const fieldsWrap = document.createElement('div');
      fieldsWrap.className = 'ste-fields';

      const inputMap = new Map();

      variableNames.forEach((varName, index) => {
        const field = document.createElement('div');
        field.className = 'ste-field';

        const label = document.createElement('label');
        label.className = 'ste-label';
        label.textContent = formatVariableLabel(varName);

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'ste-input';
        input.placeholder = `Value for {{${varName}}}`;
        input.dataset.varName = varName;

        field.append(label, input);
        fieldsWrap.appendChild(field);
        inputMap.set(varName, input);

        if (index === 0) {
          requestAnimationFrame(() => {
            setTimeout(() => input.focus(), 30);
          });
        }
      });

      // Footer Buttons
      const footer = document.createElement('div');
      footer.className = 'ste-footer';

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'ste-btn';
      cancelBtn.textContent = 'Cancel';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'ste-btn ste-btn-primary';
      submitBtn.textContent = 'Insert Text';

      footer.append(cancelBtn, submitBtn);
      dialog.append(header, subtitle, fieldsWrap, footer);
      overlay.appendChild(dialog);
      shadow.appendChild(overlay);

      const cleanup = (result) => {
        document.removeEventListener('keydown', onKeyDown, true);
        host.remove();
        activeModalResolve = null;
        resolve(result);
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cleanup(null);
        }
      };

      document.addEventListener('keydown', onKeyDown, true);

      cancelBtn.addEventListener('click', () => cleanup(null));

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          cleanup(null);
        }
      });

      dialog.addEventListener('submit', (e) => {
        e.preventDefault();
        const values = {};
        inputMap.forEach((inputEl, key) => {
          values[key] = inputEl.value;
        });
        cleanup(values);
      });
    });
  }

  function formatVariableLabel(varName) {
    return varName
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  /**
   * Shows a brief, non-intrusive Liquid Glass pill toast when a shortcut expands.
   */
  function showExpansionToast(trigger, themeSetting = 'system') {
    if (activeModalResolve || !isContextAlive()) return;

    const container = createShadowContainer();
    if (!container) return;

    const effectiveTheme = detectEffectiveTheme(themeSetting);
    const { host, shadow } = container;

    const toast = document.createElement('div');
    toast.className = `ste-toast ${effectiveTheme === 'dark' ? 'dark' : ''}`;

    const dot = document.createElement('span');
    dot.className = 'ste-toast-dot';

    const label = document.createElement('span');
    label.textContent = `Expanded ${trigger}`;

    toast.append(dot, label);
    shadow.appendChild(toast);

    setTimeout(() => {
      if (host.isConnected) host.remove();
    }, 1600);
  }

  root.STE_DIALOG = {
    promptForCustomVariables,
    showExpansionToast
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);