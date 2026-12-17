/**
 * Smart Text Expander - Categories Management UI
 * Allows creating, viewing, filtering, and deleting shortcut categories.
 */
(function (root) {
  'use strict';

  const Storage = root.STE_STORAGE;

  let getAppState = null;
  let notifyToast = null;
  let openConfirmDialog = null;
  let navigateView = null;

  const addCategoryForm = document.getElementById('addCategoryForm');
  const newCategoryName = document.getElementById('newCategoryName');
  const categoryColorPicker = document.getElementById('categoryColorPicker');
  const categoriesGrid = document.getElementById('categoriesGrid');

  let selectedColor = '#007AFF';

  function renderCategoriesView() {
    const { categories, shortcuts } = getAppState();
    categoriesGrid.innerHTML = '';

    categories.forEach((cat) => {
      const count = shortcuts.filter((s) => s.categoryId === cat.id).length;

      const card = document.createElement('div');
      card.className = 'cat-card glass-panel glass-card-interactive';

      const info = document.createElement('div');
      info.className = 'cat-card-info';
      info.style.cursor = 'pointer';
      info.title = 'Click to view shortcuts in this category';

      const swatch = document.createElement('div');
      swatch.className = 'cat-swatch';
      swatch.style.background = cat.color || '#007AFF';

      const textWrap = document.createElement('div');
      const nameEl = document.createElement('div');
      nameEl.className = 'cat-name';
      nameEl.textContent = cat.name;

      const countEl = document.createElement('div');
      countEl.className = 'cat-count';
      countEl.textContent = `${count} ${count === 1 ? 'shortcut' : 'shortcuts'}`;

      textWrap.append(nameEl, countEl);
      info.append(swatch, textWrap);

      info.addEventListener('click', () => {
        const filterSelect = document.getElementById('scCategoryFilter');
        if (filterSelect) {
          filterSelect.value = cat.id;
        }
        navigateView('shortcuts');
        root.STE_SHORTCUTS_UI.render();
      });

      const actions = document.createElement('div');
      if (cat.id !== 'cat_general') {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'glass-icon-btn danger';
        delBtn.title = 'Delete Category';
        delBtn.innerHTML = `
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
          </svg>
        `;
        delBtn.addEventListener('click', async () => {
          const ok = await openConfirmDialog({
            title: 'Delete Category',
            message: `Delete "${cat.name}"? Any shortcuts inside this category will be moved to "General".`,
            confirmLabel: 'Delete Category',
            danger: true
          });
          if (ok) {
            try {
              await Storage.deleteCategory(cat.id);
              notifyToast(`Category "${cat.name}" deleted`);
            } catch (err) {
              notifyToast(err.message, 'error');
            }
          }
        });
        actions.appendChild(delBtn);
      } else {
        const defaultBadge = document.createElement('span');
        defaultBadge.className = 'glass-badge';
        defaultBadge.textContent = 'Default';
        actions.appendChild(defaultBadge);
      }

      card.append(info, actions);
      categoriesGrid.appendChild(card);
    });
  }

  function initCategoriesUI(deps) {
    getAppState = deps.getState;
    notifyToast = deps.showToast;
    openConfirmDialog = deps.confirm;
    navigateView = deps.switchView;

    categoryColorPicker.addEventListener('click', (e) => {
      const dot = e.target.closest('.color-dot');
      if (!dot) return;
      categoryColorPicker.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('selected'));
      dot.classList.add('selected');
      selectedColor = dot.dataset.color || '#007AFF';
    });

    addCategoryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = newCategoryName.value.trim();
      if (!name) return;

      try {
        await Storage.addCategory({ name, color: selectedColor });
        newCategoryName.value = '';
        notifyToast(`Category "${name}" created`);
      } catch (err) {
        notifyToast(err.message || 'Could not create category', 'error');
      }
    });
  }

  root.STE_CATEGORIES_UI = {
    init: initCategoriesUI,
    render: renderCategoriesView
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);