export function isSelectionInside(root: HTMLElement): boolean {
  const sel = document.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  return isRangeInRoot(sel.getRangeAt(0), root);
}

function isRangeInRoot(range: Range, root: HTMLElement): boolean {
  const container = range.commonAncestorContainer;
  const el =
    container.nodeType === Node.ELEMENT_NODE ? (container as Node) : container.parentNode;
  return !!el && root.contains(el);
}

/**
 * Ensures a minimal block in an empty field so the caret and insertNode() behave reliably.
 */
function ensureMinimumContent(root: HTMLElement) {
  const html = root.innerHTML.trim();
  if (!html || html === '<br>') {
    root.innerHTML = '<p><br></p>';
  }
}

/**
 * If focus/selection is lost (e.g. after toolbar click, file dialog, or prompt),
 * place the caret at the end of the editor so insertHtmlAtCaret() can run.
 */
export function placeCaretInRootIfNeeded(root: HTMLElement) {
  root.focus();

  const sel = document.getSelection();
  if (sel && sel.rangeCount > 0) {
    const r = sel.getRangeAt(0);
    if (isRangeInRoot(r, root) && r.startContainer) {
      return;
    }
  }

  ensureMinimumContent(root);
  const range = document.createRange();
  range.selectNodeContents(root);
  range.collapse(false);
  const s = document.getSelection();
  if (!s) return;
  s.removeAllRanges();
  s.addRange(range);
}

/**
 * A <table> must not be a child of <p> or similar phrasing block — browsers
 * re-parent or drop it, so the grid never appears. Insert after that block instead.
 */
function getRangeToInsertTableAsBlockSibling(root: HTMLElement, range: Range): Range {
  const el =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? (range.startContainer as Element)
      : (range.startContainer as ChildNode).parentElement;
  if (!el) {
    return range;
  }
  // Prefer the innermost p/heading/quote; works for caret in td > p as well.
  const block = el.closest(
    'p, h1, h2, h3, h4, h5, h6, blockquote, pre'
  ) as HTMLElement | null;
  if (block && root.contains(block)) {
    const r = document.createRange();
    r.setStartAfter(block);
    r.collapse(true);
    if (isRangeInRoot(r, root)) {
      return r;
    }
  }

  // Caret in #text in a <td>/<th> without a paragraph wrapper
  const sc = range.startContainer;
  if (sc.nodeType === Node.TEXT_NODE) {
    const cell = (sc as Text).parentElement;
    if (cell && (cell.tagName === 'TD' || cell.tagName === 'TH') && root.contains(cell)) {
      const r2 = document.createRange();
      r2.setStartAfter(sc);
      r2.collapse(true);
      if (isRangeInRoot(r2, root)) {
        return r2;
      }
    }
  }
  if (el.parentNode === root) {
    const r3 = document.createRange();
    r3.setStartAfter(el);
    r3.collapse(true);
    if (isRangeInRoot(r3, root)) {
      return r3;
    }
  }

  return range;
}

/**
 * Inserts a fragment of nodes (e.g. a built <table> + a trailing <p>).
 * Preferred over parsing HTML for tables: avoids parser/engine quirks in contenteditable.
 */
export function insertNodeFragmentAtCaret(root: HTMLElement, frag: DocumentFragment) {
  placeCaretInRootIfNeeded(root);
  let sel = document.getSelection();
  if (!sel || sel.rangeCount === 0) {
    placeCaretInRootIfNeeded(root);
    sel = document.getSelection();
  }
  if (!sel || sel.rangeCount === 0) {
    return;
  }

  let range = sel.getRangeAt(0);
  if (!isRangeInRoot(range, root)) {
    placeCaretInRootIfNeeded(root);
    sel = document.getSelection();
    if (!sel || sel.rangeCount === 0) {
      return;
    }
    range = sel.getRangeAt(0);
  }

  const first = frag.firstElementChild;
  const lastNode = frag.lastChild;
  if (!first || !lastNode) {
    return;
  }

  if (first.nodeName === 'TABLE') {
    range = getRangeToInsertTableAsBlockSibling(root, range);
    if (!isRangeInRoot(range, root)) {
      placeCaretInRootIfNeeded(root);
      sel = document.getSelection();
      if (!sel || sel.rangeCount === 0) {
        return;
      }
      range = sel.getRangeAt(0);
    }
    sel.removeAllRanges();
    sel.addRange(range);
  }

  range.deleteContents();
  range.insertNode(frag);

  const newRange = document.createRange();
  newRange.setStartAfter(lastNode);
  newRange.collapse(true);
  sel.removeAllRanges();
  sel.addRange(newRange);
}

export function insertHtmlAtCaret(root: HTMLElement, html: string) {
  const template = document.createElement('template');
  template.innerHTML = html;
  const frag = document.createDocumentFragment();
  let n = template.content.firstChild;
  while (n) {
    const next = n.nextSibling;
    frag.appendChild(n);
    n = next;
  }
  if (!frag.hasChildNodes()) {
    return;
  }
  insertNodeFragmentAtCaret(root, frag);
}

function rteImageInRoot(root: HTMLElement, n: Node | null | undefined): HTMLImageElement | null {
  if (!(n instanceof HTMLImageElement)) return null;
  if (n.getAttribute('data-rte-image') !== 'true') return null;
  return root.contains(n) ? n : null;
}

/**
 * `Range.selectNode(img)` sets startContainer to the *parent* (with offset to the child index),
 * so `closest("img")` on the startContainer never finds the image — it must be resolved
 * from the child list at the range offsets.
 */
export function getSelectedImage(root: HTMLElement): HTMLImageElement | null {
  const sel = document.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);

  const a = sel.anchorNode;
  if (a instanceof HTMLImageElement) {
    const g = rteImageInRoot(root, a);
    if (g) return g;
  }
  if (sel.focusNode instanceof HTMLImageElement) {
    const g = rteImageInRoot(root, sel.focusNode);
    if (g) return g;
  }

  if (range.startContainer.nodeType === Node.ELEMENT_NODE) {
    const c = (range.startContainer as Element).childNodes[range.startOffset];
    const g = rteImageInRoot(root, c);
    if (g) return g;
  }
  if (range.endContainer.nodeType === Node.ELEMENT_NODE && range.endOffset > 0) {
    const c = (range.endContainer as Element).childNodes[range.endOffset - 1];
    const g = rteImageInRoot(root, c);
    if (g) return g;
  }

  const node = range.startContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;

  const img = el.closest('img[data-rte-image="true"]') as HTMLImageElement | null;
  if (!img) return null;
  return root.contains(img) ? img : null;
}

export function setImageAlignment(img: HTMLImageElement, alignment: 'top' | 'bottom' | 'left' | 'right') {
  img.classList.remove('rte-img--top', 'rte-img--bottom', 'rte-img--left', 'rte-img--right');
  img.classList.add(`rte-img--${alignment}`);
  img.setAttribute('data-rte-align', alignment);
}

export function deleteSelectedImage(img: HTMLImageElement) {
  img.remove();
}

export function findClosestRteTable(root: HTMLElement): HTMLTableElement | null {
  const sel = document.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const node = range.startContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el) return null;
  const table = el.closest(
    'table[data-rte-table="true"], table.rte-data-table'
  ) as HTMLTableElement | null;
  if (!table) return null;
  return root.contains(table) ? table : null;
}

