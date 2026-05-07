# Claude Hebrew RTL Fix

A lightweight Chrome extension (Manifest V3) that automatically detects Hebrew text in [claude.ai](https://claude.ai) conversations and applies proper right-to-left (RTL) rendering — so Hebrew speakers get correctly-aligned, readable responses without any manual effort.

---

## Features

| Feature | Detail |
|---|---|
| **Auto-detection** | Uses a MutationObserver to watch Claude's React-rendered DOM; applies RTL as soon as a message appears or streams in |
| **Hebrew detection** | Regex `/[\u0590-\u05FF]/` — covers the full Unicode Hebrew block |
| **RTL alignment** | Sets `dir="rtl"` and `text-align: right` on message bubbles containing Hebrew |
| **Mixed content** | Individual paragraphs get `unicode-bidi: plaintext` so Hebrew and English lines each render in the correct direction |
| **Code blocks preserved** | `<pre>` and `<code>` elements are explicitly kept LTR — source code is never flipped |
| **Toggle button** | Every message gets a small **RTL⇄LTR** button (visible on hover) so you can manually flip direction any time |
| **Dark mode** | Toggle button adapts to `prefers-color-scheme: dark` |

---

## Files

```
chrome-extension-claude-hebrew/
├── manifest.json   # Extension manifest (Manifest V3)
├── content.js      # MutationObserver logic + RTL detection + toggle button
├── styles.css      # RTL styles and toggle button UI
└── README.md       # This file
```

---

## How to load the extension unpacked in Chrome

1. **Download / clone** this repository to your computer:
   ```bash
   git clone https://github.com/emhamitay/chrome-extension-claude-hebrew.git
   ```

2. Open Chrome and navigate to **`chrome://extensions`**.

3. Enable **Developer mode** (toggle in the top-right corner).

4. Click **"Load unpacked"**.

5. Select the folder that contains `manifest.json` (i.e., the root of this repository).

6. The extension icon will appear in your toolbar. Open [claude.ai](https://claude.ai) and start chatting in Hebrew — messages are automatically aligned RTL.

> **Note:** The extension only runs on `https://claude.ai/*` pages, so it has no effect on any other site.

---

## How it works

```
Page load / DOM mutation
        │
        ▼
MutationObserver detects new message nodes
        │
        ▼
getTextWithoutCode()  ←── excludes <pre>/<code>
        │
        ├─ Hebrew found? ──► add .claude-hebrew-rtl, dir="rtl"
        │                     apply unicode-bidi: plaintext to paragraphs
        │                     keep <pre>/<code> dir="ltr"
        │
        └─ No Hebrew?   ──► remove RTL class/attribute (no change)

Attach RTL⇄LTR toggle button (once per message)
User clicks toggle ──► manually override direction (marked data-hebrew-manual)
```

---

## Permissions

The extension requests **no special permissions**. It only injects a content script and stylesheet on `claude.ai`.

---

## Browser support

Chrome 102+ (Manifest V3 baseline). Should also work in any Chromium-based browser (Edge, Brave, Vivaldi …) that supports Manifest V3.
