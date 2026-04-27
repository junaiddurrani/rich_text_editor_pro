const GRIP = 'rte-col-grip';

/**
 * Pairs <col> and every <td> in the same column; layout follows cell widths in contenteditable.
 */
function setPairColumnWidths(
  table: HTMLTableElement,
  colL: HTMLTableColElement,
  colR: HTMLTableColElement,
  leftIndex: number,
  wLpx: number,
  wRpx: number,
  tableW: number
) {
  if (tableW < 1) return;
  const pL = (wLpx / tableW) * 100;
  const pR = (wRpx / tableW) * 100;
  colL.style.width = `${pL.toFixed(4)}%`;
  colR.style.width = `${pR.toFixed(4)}%`;
  for (const row of Array.from(table.rows)) {
    if (row.cells.length <= leftIndex + 1) continue;
    row.cells[leftIndex]!.style.width = `${pL.toFixed(4)}%`;
    row.cells[leftIndex + 1]!.style.width = `${pR.toFixed(4)}%`;
  }
}

/**
 * (Re)insert grip UI only. Drag is handled via `startRteColumnDragFromEvent` on the contenteditable
 * (delegation) because per-node listeners and pointer capture are unreliable inside contenteditable.
 */
export function refreshRteTableGrips(root: HTMLElement) {
  for (const t of Array.from(
    root.querySelectorAll('table.rte-data-table, table[data-rte-table="true"]')
  ) as HTMLTableElement[]) {
    rebalanceTableColGroup(t);
    for (const g of Array.from(t.querySelectorAll(`.${GRIP}`))) {
      g.remove();
    }
    const tr = t.tBodies[0]?.rows[0] ?? t.rows[0];
    if (!tr || tr.cells.length < 2) continue;
    for (let i = 0; i < tr.cells.length - 1; i++) {
      const h = document.createElement('div');
      h.className = GRIP;
      h.setAttribute('contenteditable', 'false');
      h.setAttribute('data-rte-grip-col', String(i));
      h.setAttribute('role', 'separator');
      h.setAttribute('aria-label', 'Resize column');
      h.setAttribute('tabindex', '-1');
      h.title = 'Drag to resize column';
      tr.cells[i]!.appendChild(h);
    }
  }
}

function findColGripInEvent(e: PointerEvent): Element | null {
  for (const n of e.composedPath()) {
    if (n instanceof Element && n.classList?.contains(GRIP)) {
      return n;
    }
  }
  if (e.target instanceof Element) {
    return e.target.closest(`.${GRIP}`);
  }
  const p = (e.target as Node | null)?.parentElement;
  return p?.closest(`.${GRIP}`) ?? null;
}

/**
 * If the pointer is on a column grip, start drag. Prefer `document` `capture` from the host
 * (fires before `contenteditable` default actions). Uses `composedPath` so a hit on
 * inner text nodes is still found when needed.
 * Returns `true` if the event was fully handled.
 */
export function startRteColumnDragFromEvent(e: PointerEvent, onDragEnd: () => void): boolean {
  const grip = findColGripInEvent(e);
  if (!grip) {
    return false;
  }
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  if (e.button !== 0) {
    return true;
  }
  const table = grip.closest('table') as HTMLTableElement | null;
  if (!table) {
    return true;
  }
  const i = Number.parseInt(grip.getAttribute('data-rte-grip-col') ?? '', 10);
  if (!Number.isInteger(i) || i < 0) {
    return true;
  }
  const tr = table.tBodies[0]?.rows[0] ?? table.rows[0];
  if (!tr || tr.cells.length < 2) {
    return true;
  }
  const cols = Array.from(
    table.querySelectorAll('colgroup col')
  ) as HTMLTableColElement[];
  if (cols.length < 2 || i + 1 >= cols.length) {
    return true;
  }
  const cL = cols[i]!;
  const cR = cols[i + 1]!;

  const tW0 = table.getBoundingClientRect().width;
  if (tW0 < 2) {
    return true;
  }
  const wL0 = tr.cells[i]!.getBoundingClientRect().width || estimateColPx(cL, tW0, cols.length);
  const wR0 =
    tr.cells[i + 1]!.getBoundingClientRect().width || estimateColPx(cR, tW0, cols.length);
  const startX = e.clientX;
  let active = true;

  try {
    (grip as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    // continue without capture
  }
  document.body.classList.add('rte-col-resize-active');

  const onMove = (pe: PointerEvent) => {
    if (!active) return;
    pe.preventDefault();
    const tW2 = table.getBoundingClientRect().width;
    if (tW2 < 2) return;
    const dx = pe.clientX - startX;
    let wL = wL0 + dx;
    let wR = wR0 - dx;
    if (wL < 20) {
      wR += wL - 20;
      wL = 20;
    }
    if (wR < 20) {
      wL += wR - 20;
      wR = 20;
    }
    setPairColumnWidths(table, cL, cR, i, wL, wR, tW2);
  };

  const onUp = (pe: PointerEvent) => {
    if (!active) return;
    active = false;
    try {
      (grip as HTMLElement).releasePointerCapture(pe.pointerId);
    } catch {
      // ignore
    }
    document.removeEventListener('pointermove', onMove, capOpts);
    document.removeEventListener('pointerup', onUp, capOpts);
    document.removeEventListener('pointercancel', onUp, capOpts);
    document.body.classList.remove('rte-col-resize-active');
    normalizeTableFromFirstRow(table);
    onDragEnd();
  };

  const capOpts: AddEventListenerOptions = { capture: true, passive: false };
  document.addEventListener('pointermove', onMove, capOpts);
  document.addEventListener('pointerup', onUp, capOpts);
  document.addEventListener('pointercancel', onUp, capOpts);

  return true;
}

function estimateColPx(col: HTMLTableColElement, tableW: number, n: number): number {
  const sw = (col.getAttribute('style') ?? col.style?.width ?? '').trim();
  if (sw.includes('%')) {
    const p = parseFloat(sw);
    if (Number.isFinite(p)) return (p / 100) * tableW;
  }
  if (sw.endsWith('px')) {
    const p = parseFloat(sw);
    if (Number.isFinite(p)) return p;
  }
  return tableW / n;
}

function normalizeTableFromFirstRow(table: HTMLTableElement) {
  const tr = table.tBodies[0]?.rows[0] ?? table.rows[0];
  if (!tr) return;
  const n = tr.cells.length;
  if (n < 1) return;
  const colEls = Array.from(
    table.querySelectorAll('colgroup col')
  ) as HTMLTableColElement[];
  if (colEls.length !== n) return;
  const tW = table.getBoundingClientRect().width;
  if (tW < 1) return;
  const pxs: number[] = [];
  for (let j = 0; j < n; j++) {
    const w = tr.cells[j]!.getBoundingClientRect().width;
    pxs.push(w > 0.1 ? w : tW / n);
  }
  const total = pxs.reduce((a, b) => a + b, 0);
  if (total < 0.1) return;
  for (let j = 0; j < n; j++) {
    const s = `${((pxs[j]! / total) * 100).toFixed(3)}%`;
    colEls[j]!.style.width = s;
    for (const row of Array.from(table.rows)) {
      if (j < row.cells.length) {
        row.cells[j]!.style.width = s;
      }
    }
  }
}

/**
 * Ensure <colgroup> with one <col> per column and equal % widths.
 */
export function rebalanceTableColGroup(table: HTMLTableElement) {
  const row = table.tBodies[0]?.rows[0];
  const n = row?.cells.length ?? 0;
  if (n < 1) return;
  let colgroup = table.querySelector('colgroup');
  if (!colgroup) {
    const first = table.firstElementChild;
    if (first?.nodeName === 'CAPTION') {
      colgroup = table.insertBefore(document.createElement('colgroup'), first.nextSibling);
    } else {
      colgroup = table.insertBefore(document.createElement('colgroup'), table.firstChild);
    }
  }
  if (colgroup.querySelectorAll('col').length === n) return;
  colgroup.textContent = '';
  const pct = 100 / n;
  for (let c = 0; c < n; c++) {
    const el = document.createElement('col');
    el.setAttribute('data-rte-col', String(c));
    el.style.width = `${pct.toFixed(3)}%`;
    colgroup.appendChild(el);
  }
}
