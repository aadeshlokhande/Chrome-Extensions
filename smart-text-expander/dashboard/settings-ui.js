/**
 * Smart Text Expander - Settings, Website Exclusions & Import/Export UI
 */
(function (root) {
  'use strict';

  const Storage = root.STE_STORAGE;
  const Validator = root.STE_VALIDATOR;
  const Theme = root.STE_THEME;

  let getAppState = null;
  let notifyToast = null;
  let openConfirmDialog = null;

  // Settings Controls
  const setGlobalEnabled = document.getElementById('setGlobalEnabled');
  const setTriggerMode = document.getElementById('setTriggerMode');
  const setCaseSensitive = document.getElementById('setCaseSensitive');
  const setShowNotification = document.getElementById('setShowNotification');
  const setThemeMode = document.getElementById('setThemeMode');

  // Website Exclusions
  const addExclusionForm = document.getElementById('addExclusionForm');
  const exclusionDomainInput = document.getElementById('exclusionDomainInput');
  const exclusionTagsList = document.getElementById('exclusionTagsList');

  // Import / Export / Reset
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  const importJsonBtn = document.getElementById('importJsonBtn');
  const importJsonFileInput = document.getElementById('importJsonFileInput');
  const resetSettingsBtn = document.getElementById('resetSettingsBtn');

  function renderSettingsView() {
    const { settings } = getAppState();
    if (!settings) return;

    setGlobalEnabled.checked = Boolean(settings.enabled);
    setTriggerMode.value = settings.triggerMode || 'space';
    setCaseSensitive.checked = Boolean(settings.caseSensitive);
    setShowNotification.checked = Boolean(settings.showNotification);
    setThemeMode.value = settings.theme || 'system';

    renderExclusionsList(settings.excludedDomains || []);
  }

  function renderExclusionsList(domains) {
    exclusionTagsList.innerHTML = '';

    if (!domains || domains.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'setting-desc';
      empty.textContent = 'No excluded websites. Text expansion is active on all websites.';
      exclusionTagsList.appendChild(empty);
      return;
    }

    domains.forEach((domain) => {
      const chip = document.createElement('span');
      chip.className = 'exclusion-chip';

      const label = document.createElement('span');
      label.textContent = domain;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.title = `Remove ${domain}`;
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', async () => {
        const { settings } = getAppState();
        const nextList = (settings.excludedDomains || []).filter((d) => d !== domain);
        await Storage.updateSettings({ excludedDomains: nextList });
        notifyToast(`Removed ${domain} from exclusions`);
      });

      chip.append(label, removeBtn);
      exclusionTagsList.appendChild(chip);
    });
  }

  async function handleExportJson() {
    try {
      const exportPayload = await Storage.exportAllData();
      const jsonString = JSON.stringify(exportPayload, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const dateStamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement('a');
      link.href = url;
      link.download = `smart-text-expander-backup-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      notifyToast('Backup exported as JSON');
    } catch (err) {
      notifyToast('Export failed: ' + err.message, 'error');
    }
  }

  async function handleImportFile(file) {
    if (!file) return;

    try {
      const rawText = await file.text();
      const { shortcuts } = getAppState();
      const check = Validator.validateImportJson(rawText, shortcuts);

      if (!check.valid) {
        notifyToast(check.error, 'error');
        return;
      }

      const { totalValid, duplicateCount } = check.summary;

      if (duplicateCount > 0 || shortcuts.length > 0) {
        const confirmed = await openConfirmDialog({
          title: 'Import Shortcuts Backup',
          message:
            duplicateCount > 0
              ? `Found ${totalValid} valid shortcuts (${duplicateCount} match existing triggers). Importing will overwrite your existing shortcuts. Do you want to continue?`
              : `Found ${totalValid} valid shortcuts. Importing will replace your current shortcuts. Do you want to continue?`,
          confirmLabel: 'Overwrite & Import',
          danger: true
        });

        if (!confirmed) return;

        const stats = await Storage.importData(check.payload, 'overwrite');
        notifyToast(`Imported ${stats.added} shortcuts`);
      } else {
        const stats = await Storage.importData(check.payload, 'overwrite');
        notifyToast(`Imported ${stats.added} shortcuts`);
      }
    } catch (err) {
      notifyToast('Failed to read JSON file', 'error');
    } finally {
      importJsonFileInput.value = '';
    }
  }

  function initSettingsUI(deps) {
    getAppState = deps.getState;
    notifyToast = deps.showToast;
    openConfirmDialog = deps.confirm;

    setGlobalEnabled.addEventListener('change', async () => {
      await Storage.updateSettings({ enabled: setGlobalEnabled.checked });
      notifyToast(setGlobalEnabled.checked ? 'Expansion enabled' : 'Expansion disabled');
    });

    setTriggerMode.addEventListener('change', async () => {
      await Storage.updateSettings({ triggerMode: setTriggerMode.value });
      notifyToast('Trigger key updated');
    });

    setCaseSensitive.addEventListener('change', async () => {
      await Storage.updateSettings({ caseSensitive: setCaseSensitive.checked });
      notifyToast('Case-sensitivity updated');
    });

    setShowNotification.addEventListener('change', async () => {
      await Storage.updateSettings({ showNotification: setShowNotification.checked });
      notifyToast('Notification preference saved');
    });

    setThemeMode.addEventListener('change', async () => {
      const nextTheme = setThemeMode.value;
      await Storage.updateSettings({ theme: nextTheme });
      Theme.applyTheme(nextTheme);
      notifyToast('Theme updated');
    });

    addExclusionForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const normalized = Validator.normalizeDomain(exclusionDomainInput.value);
      if (!Validator.isValidDomain(normalized)) {
        notifyToast('Please enter a valid domain (e.g. example.com)', 'error');
        return;
      }

      const { settings } = getAppState();
      const currentList = settings.excludedDomains || [];
      if (currentList.includes(normalized)) {
        notifyToast(`${normalized} is already excluded`, 'error');
        return;
      }

      await Storage.updateSettings({ excludedDomains: [...currentList, normalized] });
      exclusionDomainInput.value = '';
      notifyToast(`Excluded ${normalized}`);
    });

    exportJsonBtn.addEventListener('click', handleExportJson);

    importJsonBtn.addEventListener('click', () => {
      importJsonFileInput.click();
    });

    importJsonFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      handleImportFile(file);
    });

    resetSettingsBtn.addEventListener('click', async () => {
      const confirmed = await openConfirmDialog({
        title: 'Reset Settings to Default',
        message: 'This will restore default trigger keys, theme, and clear excluded websites. Your saved shortcuts will NOT be deleted.',
        confirmLabel: 'Reset Settings',
        danger: true
      });
      if (confirmed) {
        const fresh = await Storage.resetSettings();
        Theme.applyTheme(fresh.theme);
        notifyToast('Settings restored to default');
      }
    });
  }

  root.STE_SETTINGS_UI = {
    init: initSettingsUI,
    render: renderSettingsView
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);