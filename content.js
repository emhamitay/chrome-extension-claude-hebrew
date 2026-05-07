/**
 * Claude Hebrew RTL Fix — content script
 *
 * Watches claude.ai's React-rendered DOM and applies dir="auto" to message
 * wrappers, paragraphs, and the composer input. The browser then picks the
 * correct direction (RTL for Hebrew, LTR for English) per block based on the
 * first strong character — no manual Hebrew detection required.
 *
 * Code blocks (<pre>/<code>) are forced to LTR so source code is never flipped.
 * A small toggle button on each message lets the user override direction.
 */

(() => {
  'use strict';

  const RTL_CLASS = 'claude-hebrew-rtl';
  const MANUAL_ATTR = 'data-hebrew-manual';
  const PROCESSED_ATTR = 'data-hebrew-processed';

  // Message wrappers across multiple Claude UI revisions.
  const MESSAGE_SELECTORS = [
    '[data-testid="user-message"]',
    '[data-testid="claude-response"]',
    '[data-testid^="conversation-turn"]',
    '[data-testid^="message-"]',
    '[data-testid="human-turn"]',
    '[data-testid="assistant-turn"]',
    '[data-message-author-role]',
    '.font-claude-message',
    '.font-user-message',
    'div[class*="font-user-message"]',
    'div[class*="font-claude-message"]',
    '.prose',
  ].join(', ');

  // The input area (ProseMirror in current Claude, contenteditable fallback).
  const COMPOSER_SELECTORS = [
    '.ProseMirror',
    'div[contenteditable="true"]',
    'div[role="textbox"][contenteditable]',
  ].join(', ');

  const BLOCK_SELECTOR =
    'p, li, h1, h2, h3, h4, h5, h6, blockquote, dt, dd, td, th, summary, figcaption';

  /**
   * Marks a wrapper for RTL handling: dir="auto" so the browser auto-detects
   * direction from text content, plus a class that hooks our CSS.
   */
  function applyAutoDir(el) {
    if (el.hasAttribute(MANUAL_ATTR)) return;

    el.classList.add(RTL_CLASS);
    if (el.getAttribute('dir') !== 'auto') {
      el.setAttribute('dir', 'auto');
    }

    // Per-paragraph dir="auto" so mixed Hebrew/English messages pick the right
    // direction line by line.
    el.querySelectorAll(BLOCK_SELECTOR).forEach((block) => {
      if (block.closest('pre, code')) return;
      if (!block.hasAttribute('dir')) {
        block.setAttribute('dir', 'auto');
      }
    });

    // Force code blocks to LTR — source code must never be flipped.
    el.querySelectorAll('pre, code').forEach((code) => {
      code.setAttribute('dir', 'ltr');
    });
  }

  /**
   * Cycles direction between RTL and LTR (relative to the currently effective
   * direction) and locks it via MANUAL_ATTR so the observer won't revert it.
   */
  function toggleDirection(el) {
    const effective =
      getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr';
    const next = effective === 'rtl' ? 'ltr' : 'rtl';

    el.setAttribute('dir', next);
    el.setAttribute(MANUAL_ATTR, next);

    el.querySelectorAll(BLOCK_SELECTOR).forEach((block) => {
      if (block.closest('pre, code')) return;
      block.setAttribute('dir', next);
    });
  }

  function attachToggleButton(el) {
    if (el.hasAttribute(PROCESSED_ATTR)) return;
    el.setAttribute(PROCESSED_ATTR, 'true');

    const btn = document.createElement('button');
    btn.className = 'claude-hebrew-toggle';
    btn.type = 'button';
    btn.title = 'Toggle RTL / LTR direction';
    btn.textContent = 'RTL/LTR';
    btn.setAttribute('aria-label', 'Toggle text direction');
    btn.setAttribute('dir', 'ltr');

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      toggleDirection(el);
    });

    if (getComputedStyle(el).position === 'static') {
      el.style.position = 'relative';
    }
    el.appendChild(btn);
  }

  function processComposer(el) {
    if (el.hasAttribute(MANUAL_ATTR)) return;
    el.classList.add(RTL_CLASS);
    if (el.getAttribute('dir') !== 'auto') {
      el.setAttribute('dir', 'auto');
    }
    el.querySelectorAll(BLOCK_SELECTOR).forEach((block) => {
      if (!block.hasAttribute('dir')) {
        block.setAttribute('dir', 'auto');
      }
    });
  }

  function processAll() {
    const matched = document.querySelectorAll(MESSAGE_SELECTORS);
    const matchedSet = new Set(matched);

    matched.forEach((el) => {
      applyAutoDir(el);

      // Only attach the toggle to the outermost matching wrapper to avoid
      // stacking multiple buttons on nested matches.
      let parent = el.parentElement;
      let isOutermost = true;
      while (parent) {
        if (matchedSet.has(parent)) {
          isOutermost = false;
          break;
        }
        parent = parent.parentElement;
      }
      if (isOutermost) attachToggleButton(el);
    });

    document.querySelectorAll(COMPOSER_SELECTORS).forEach(processComposer);
  }

  let rafPending = false;
  function scheduleProcess() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      processAll();
    });
  }

  const observer = new MutationObserver(scheduleProcess);

  function init() {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    processAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
