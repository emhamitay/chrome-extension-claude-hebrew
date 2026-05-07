/**
 * Claude Hebrew RTL Fix — content script
 *
 * Watches for dynamically rendered messages on claude.ai (React-based SPA),
 * detects Hebrew text, and applies proper RTL direction/alignment.
 * Code blocks are intentionally kept LTR.
 * A small toggle button is injected on every message so users can manually
 * flip the direction whenever they need to.
 */

(() => {
  'use strict';

  // ─── Constants ──────────────────────────────────────────────────────────────

  /** Unicode Hebrew block (U+0590–U+05FF): Hebrew letters, vowel points, and cantillation marks. */
  const HEBREW_RE = /[\u0590-\u05FF]/;

  /**
   * CSS class added to a message wrapper when RTL is active.
   * Matches what styles.css uses so no inline styles are needed for the
   * direction itself (only the override toggle uses inline style).
   */
  const RTL_CLASS = 'claude-hebrew-rtl';

  /**
   * Attribute used to mark a block whose direction was manually overridden
   * by the user via the toggle button. We keep this so we don't re-process
   * the block on future MutationObserver callbacks.
   */
  const MANUAL_ATTR = 'data-hebrew-manual';

  /**
   * Attribute that marks a message wrapper as already processed so we don't
   * attach a second toggle button on subsequent mutations.
   */
  const PROCESSED_ATTR = 'data-hebrew-processed';

  /**
   * Selectors that identify individual message "turn" containers.
   * Claude's React UI uses data-testid attributes that have been stable across
   * recent redesigns. We target both the human and assistant turns so the
   * toggle is available on every message.
   *
   * Fallback: any element carrying the prose class that is a direct descendant
   * of a turn container is also captured by the MutationObserver subtree scan.
   */
  const MESSAGE_SELECTORS = [
    '[data-testid="human-turn"]',
    '[data-testid="assistant-turn"]',
    // Older / alternative selectors seen in some Claude UI versions
    '[data-testid="human-turn-content"]',
    '[data-testid="assistant-turn-content"]',
    // Generic fallback: any prose wrapper inside the conversation
    '.font-claude-message',
    '.prose',
  ].join(', ');

  // ─── Core logic ─────────────────────────────────────────────────────────────

  /**
   * Returns the plain-text content of `el` **excluding** text inside <pre>
   * and <code> descendants (code blocks must stay LTR).
   *
   * @param {Element} el
   * @returns {string}
   */
  function getTextWithoutCode(el) {
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const tag = node.tagName.toLowerCase();
        // Skip code blocks entirely
        if (tag === 'pre' || tag === 'code') continue;
        text += getTextWithoutCode(node);
      }
    }
    return text;
  }

  /**
   * Applies RTL direction to paragraphs that contain Hebrew text, and leaves
   * code blocks (<pre>/<code>) untouched (LTR).
   *
   * Works at two levels:
   *  1. The message wrapper itself gets `dir="rtl"` when its non-code text
   *     contains Hebrew.
   *  2. Individual <p>/<li>/<h1>–<h6> blocks within the message each get
   *     `unicode-bidi: plaintext` so that mixed Hebrew/English lines are
   *     handled correctly by the browser's bidi algorithm.
   *
   * @param {Element} messageEl  The message wrapper element.
   */
  function applyRTL(messageEl) {
    // Skip elements the user already toggled manually
    if (messageEl.hasAttribute(MANUAL_ATTR)) return;

    const text = getTextWithoutCode(messageEl);
    const hasHebrew = HEBREW_RE.test(text);

    if (hasHebrew) {
      messageEl.classList.add(RTL_CLASS);
      messageEl.setAttribute('dir', 'rtl');

      // Apply bidi treatment to block-level children so mixed lines work well
      applyBidiToChildren(messageEl);
    } else {
      messageEl.classList.remove(RTL_CLASS);
      messageEl.removeAttribute('dir');
    }
  }

  /**
   * Recursively walks an element's children and applies `unicode-bidi:
   * plaintext` to block-level text containers (p, li, headings, blockquote,
   * dt, dd) while skipping code blocks completely.
   *
   * @param {Element} el
   */
  function applyBidiToChildren(el) {
    const BLOCK_TAGS = new Set(['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'dt', 'dd']);
    const CODE_TAGS  = new Set(['pre', 'code']);

    for (const child of el.children) {
      const tag = child.tagName.toLowerCase();

      if (CODE_TAGS.has(tag)) {
        // Explicitly keep code LTR (overrides any inherited dir)
        child.setAttribute('dir', 'ltr');
        continue;
      }

      if (BLOCK_TAGS.has(tag)) {
        child.style.unicodeBidi = 'plaintext';
      }

      // Recurse, but not into code blocks (already handled above)
      applyBidiToChildren(child);
    }
  }

  /**
   * Toggles the RTL/LTR direction on a message wrapper when the user clicks
   * the toggle button.  Marks the element with MANUAL_ATTR so the observer
   * won't automatically revert the change.
   *
   * @param {Element} messageEl
   */
  function toggleDirection(messageEl) {
    const isRTL = messageEl.getAttribute('dir') === 'rtl';

    if (isRTL) {
      messageEl.classList.remove(RTL_CLASS);
      messageEl.setAttribute('dir', 'ltr');
      messageEl.setAttribute(MANUAL_ATTR, 'ltr');
    } else {
      messageEl.classList.add(RTL_CLASS);
      messageEl.setAttribute('dir', 'rtl');
      messageEl.setAttribute(MANUAL_ATTR, 'rtl');
      applyBidiToChildren(messageEl);
    }
  }

  /**
   * Creates and attaches the small RTL/LTR toggle button to a message wrapper.
   * The button is only added once (PROCESSED_ATTR guards against duplicates).
   *
   * @param {Element} messageEl
   */
  function attachToggleButton(messageEl) {
    if (messageEl.hasAttribute(PROCESSED_ATTR)) return;
    messageEl.setAttribute(PROCESSED_ATTR, 'true');

    const btn = document.createElement('button');
    btn.className = 'claude-hebrew-toggle';
    btn.title = 'Toggle RTL / LTR direction';
    btn.textContent = 'RTL/LTR';
    btn.setAttribute('aria-label', 'Toggle text direction');

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDirection(messageEl);
    });

    // Position the button inside the message wrapper (CSS handles visuals)
    messageEl.style.position = 'relative';
    messageEl.appendChild(btn);
  }

  // ─── Processing pipeline ────────────────────────────────────────────────────

  /**
   * Processes a single candidate element: applies RTL if needed and attaches
   * the toggle button.
   *
   * @param {Element} el
   */
  function processElement(el) {
    applyRTL(el);
    attachToggleButton(el);
  }

  /**
   * Queries the document for all known message selectors and processes each
   * one.  Called on initial load and after every DOM mutation batch.
   */
  function processAll() {
    document.querySelectorAll(MESSAGE_SELECTORS).forEach(processElement);
  }

  // ─── MutationObserver ───────────────────────────────────────────────────────

  /**
   * Handles batched DOM mutations.  For every added node we check whether it
   * matches (or contains) a message element and re-run the processing pipeline.
   *
   * We debounce slightly (requestAnimationFrame) to let React finish rendering
   * the full message before we inspect its text content.
   */
  let rafPending = false;

  function onMutations(mutations) {
    let relevant = false;

    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE) {
          relevant = true;
          break;
        }
      }
      // Also re-check when character data changes (streaming responses)
      if (mutation.type === 'characterData') {
        relevant = true;
      }
      if (relevant) break;
    }

    if (!relevant) return;

    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        processAll();
      });
    }
  }

  const observer = new MutationObserver(onMutations);

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  // Run once on load to handle any messages already in the DOM
  processAll();
})();
