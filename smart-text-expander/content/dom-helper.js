/**
 * Smart Text Expander - DOM Helper
 * Handles text extraction, replacement, cursor positioning, React/Lexical/SPA event dispatching,
 * and Ctrl+Z undo compatibility across <input>, <textarea>, and contenteditable elements.
 */
(function (root) {
  'use strict';

  const SUPPORTED_INPUT_TYPES = new Set([
    'text',
    'search',
    'email',
    'url',
    'tel',
    ''
  ]);

  /**
   * Resolves the deepest active editable element (including inside open shadow roots).
   */
  function getDeepActiveElement(doc = document) {
    let active = doc.activeElement;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    // If activeElement is a child inside a contenteditable host, walk up to the contenteditable root
    if (active && !isTextControl(active) && !active.isContentEditable && active.closest) {
      const editableAncestor = active.closest('[contenteditable="true"], [contenteditable=""], [role="textbox"]');
      if (editableAncestor) return editableAncestor;
    }
    return active;
  }

  /**
   * Checks whether an element is a valid text-expansion target.
   */
  function isEditableTarget(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.disabled || el.readOnly) return false;

    const tag = el.tagName.toLowerCase();
    if (tag === 'textarea') return true;

    if (tag === 'input') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      return SUPPORTED_INPUT_TYPES.has(type);
    }

    if (el.isContentEditable) return true;
    if (el.getAttribute('role') === 'textbox' && el.getAttribute('contenteditable') !== 'false') {
      return true;
    }

    return false;
  }

  function isTextControl(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea';
  }

  /**
   * Detects Meta's Lexical editor (used by WhatsApp Web, Instagram DMs, Facebook, Threads).
   */
  function isLexicalEditor(el) {
    if (!el || !el.getAttribute) return false;
    return (
      el.hasAttribute('data-lexical-editor') ||
      Boolean(el.closest && el.closest('[data-lexical-editor="true"]'))
    );
  }

  /**
   * Captures current selection/caret state so it can be restored after a custom variable modal.
   */
  function captureSelectionState(el) {
    if (!el) return null;

    if (isTextControl(el)) {
      return {
        kind: 'input',
        element: el,
        start: el.selectionStart ?? el.value.length,
        end: el.selectionEnd ?? el.value.length
      };
    }

    if (el.isContentEditable) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        return {
          kind: 'contenteditable',
          element: el,
          range: sel.getRangeAt(0).cloneRange()
        };
      }
    }

    return { kind: 'none', element: el };
  }

  /**
   * Restores focus and selection/caret state captured before opening a modal.
   */
  function restoreSelectionState(state) {
    if (!state || !state.element) return;
    const el = state.element;

    try {
      el.focus({ preventScroll: true });
    } catch (_) {
      el.focus();
    }

    if (state.kind === 'input' && isTextControl(el)) {
      try {
        el.setSelectionRange(state.start, state.end);
      } catch (_) {}
    } else if (state.kind === 'contenteditable' && state.range) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(state.range);
      }
    }
  }

  /**
   * Returns text immediately preceding the cursor inside the active editable element.
   */
  function getTextBeforeCursor(el, maxLen = 100) {
    if (!el) return '';

    if (isTextControl(el)) {
      const pos = el.selectionStart;
      if (typeof pos !== 'number') return '';
      const start = Math.max(0, pos - maxLen);
      return el.value.slice(start, pos);
    }

    if (el.isContentEditable) {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !sel.isCollapsed) return '';

      const caretRange = sel.getRangeAt(0);
      if (!el.contains(caretRange.startContainer)) return '';

      if (caretRange.startContainer.nodeType === Node.TEXT_NODE) {
        const text = caretRange.startContainer.textContent || '';
        const offset = caretRange.startOffset;
        if (offset >= maxLen) {
          return text.slice(offset - maxLen, offset);
        }
      }

      try {
        const preRange = document.createRange();
        preRange.selectNodeContents(el);
        preRange.setEnd(caretRange.startContainer, caretRange.startOffset);
        const raw = preRange.toString();
        return raw.slice(-maxLen);
      } catch (_) {
        return '';
      }
    }

    return '';
  }

  function dispatchFrameworkEvents(el, insertedText) {
    try {
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: insertedText
        })
      );
    } catch (_) {
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /**
   * Specialized replacement pipeline for Meta Lexical editors (WhatsApp Web, Instagram Web).
   * Lexical intercepts Selection.modify + deleteContentBackward + insertFromPaste/insertText.
   */
  function replaceInLexicalEditor(el, replaceLength, replacementText) {
    el.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return false;

    // 1. Extend selection backward character-by-character over the trigger
    for (let i = 0; i < replaceLength; i++) {
      sel.modify('extend', 'backward', 'character');
    }

    // 2. Ask Lexical to delete the selected trigger via beforeinput / execCommand('delete')
    const deleteHandled = !el.dispatchEvent(
      new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType: 'deleteContentBackward'
      })
    );

    if (!deleteHandled) {
      document.execCommand('delete', false);
    }

    // 3. Insert replacement text via DataTransfer paste simulation (Lexical's cleanest multiline path)
    let inserted = false;
    try {
      const dt = new DataTransfer();
      dt.setData('text/plain', replacementText);

      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: dt
      });

      // If Lexical calls preventDefault() on paste, it handled inserting the text into its state
      inserted = !el.dispatchEvent(pasteEvent);
    } catch (_) {
      inserted = false;
    }

    // Fallback if paste wasn't intercepted by this Lexical version
    if (!inserted) {
      const lines = replacementText.split('\n');
      lines.forEach((line, idx) => {
        if (idx > 0) {
          const brHandled = !el.dispatchEvent(
            new InputEvent('beforeinput', {
              bubbles: true,
              cancelable: true,
              inputType: 'insertParagraph'
            })
          );
          if (!brHandled) {
            document.execCommand('insertLineBreak', false);
          }
        }
        if (line.length > 0) {
          const textHandled = !el.dispatchEvent(
            new InputEvent('beforeinput', {
              bubbles: true,
              cancelable: true,
              inputType: 'insertText',
              data: line
            })
          );
          if (!textHandled) {
            document.execCommand('insertText', false, line);
          }
        }
      });
    }

    return true;
  }

  /**
   * Replaces `replaceLength` characters immediately before the cursor with `replacementText`.
   */
  function replaceTextBeforeCursor(el, replaceLength, replacementText) {
    if (!el || replaceLength < 0) return false;

    // Standard <input> and <textarea>
    if (isTextControl(el)) {
      const end = el.selectionStart ?? el.value.length;
      const start = Math.max(0, end - replaceLength);

      el.focus();
      el.setSelectionRange(start, end);

      let insertedViaCommand = false;
      try {
        insertedViaCommand = document.execCommand('insertText', false, replacementText);
      } catch (_) {
        insertedViaCommand = false;
      }

      if (!insertedViaCommand) {
        if (typeof el.setRangeText === 'function') {
          el.setRangeText(replacementText, start, end, 'end');
        } else {
          const val = el.value;
          el.value = val.slice(0, start) + replacementText + val.slice(end);
          const newPos = start + replacementText.length;
          el.setSelectionRange(newPos, newPos);
        }
        dispatchFrameworkEvents(el, replacementText);
      }

      return true;
    }

    // Rich-text contenteditable elements
    if (el.isContentEditable || el.getAttribute('role') === 'textbox') {
      // Dedicated path for WhatsApp Web & Instagram Web (Lexical Editor)
      if (isLexicalEditor(el)) {
        return replaceInLexicalEditor(el, replaceLength, replacementText);
      }

      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return false;

      const range = sel.getRangeAt(0).cloneRange();
      const deleted = deleteBackwardCharsInRange(el, range, replaceLength);
      if (!deleted) return false;

      sel.removeAllRanges();
      sel.addRange(range);

      let insertedViaCommand = false;
      try {
        insertedViaCommand = document.execCommand('insertText', false, replacementText);
      } catch (_) {
        insertedViaCommand = false;
      }

      if (!insertedViaCommand) {
        insertMultilineFragment(range, replacementText, sel);
        dispatchFrameworkEvents(el, replacementText);
      }

      return true;
    }

    return false;
  }

  function deleteBackwardCharsInRange(rootEl, range, charCount) {
    if (charCount === 0) return true;

    let remaining = charCount;
    let node = range.startContainer;
    let offset = range.startOffset;

    if (node.nodeType === Node.TEXT_NODE && offset >= remaining) {
      range.setStart(node, offset - remaining);
      range.deleteContents();
      return true;
    }

    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let current;
    while ((current = walker.nextNode())) {
      textNodes.push(current);
      if (current === node) break;
    }

    if (node.nodeType === Node.TEXT_NODE) {
      remaining -= offset;
      let startNode = node;
      let startOffset = 0;

      for (let i = textNodes.length - 2; i >= 0 && remaining > 0; i--) {
        const tNode = textNodes[i];
        const len = tNode.textContent.length;
        if (len >= remaining) {
          startNode = tNode;
          startOffset = len - remaining;
          remaining = 0;
        } else {
          startNode = tNode;
          startOffset = 0;
          remaining -= len;
        }
      }

      if (remaining > 0) return false;
      range.setStart(startNode, startOffset);
      range.deleteContents();
      return true;
    }

    try {
      for (let i = 0; i < charCount; i++) {
        const sel = window.getSelection();
        sel.modify('extend', 'backward', 'character');
      }
      window.getSelection().deleteFromDocument();
      return true;
    } catch (_) {
      return false;
    }
  }

  function insertMultilineFragment(range, text, selection) {
    range.deleteContents();
    const lines = text.split('\n');
    const frag = document.createDocumentFragment();
    let lastNode = null;

    lines.forEach((line, index) => {
      if (index > 0) {
        const br = document.createElement('br');
        frag.appendChild(br);
        lastNode = br;
      }
      if (line.length > 0) {
        const textNode = document.createTextNode(line);
        frag.appendChild(textNode);
        lastNode = textNode;
      }
    });

    range.insertNode(frag);

    if (lastNode) {
      const afterRange = document.createRange();
      if (lastNode.nodeType === Node.TEXT_NODE) {
        afterRange.setStart(lastNode, lastNode.textContent.length);
      } else {
        afterRange.setStartAfter(lastNode);
      }
      afterRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(afterRange);
    }
  }

  root.STE_DOM = {
    getDeepActiveElement,
    isEditableTarget,
    captureSelectionState,
    restoreSelectionState,
    getTextBeforeCursor,
    replaceTextBeforeCursor
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);