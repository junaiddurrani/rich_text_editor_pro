import { rebalanceTableColGroup } from './table-column-resize.utils';

export interface CreateTableOptions {
  rows: number;
  cols: number;
}

/**
 * Build a real table in the document with colgroup, inline borders, and a class the editor styles.
 * (Strings parsed via <template> alone are stripped or mis-nested in some contenteditable cases.)
 */
export function buildRteTableElement(opts: CreateTableOptions): HTMLTableElement {
  const rows = Math.max(1, Math.min(20, Math.floor(opts.rows)));
  const cols = Math.max(1, Math.min(12, Math.floor(opts.cols)));

  const t = document.createElement('table');
  t.setAttribute('data-rte-table', 'true');
  t.className = 'rte-data-table';
  t.setAttribute('role', 'table');
  t.setAttribute('border', '1');
  t.style.setProperty('max-width', 'min(100%, 40rem)', 'important');
  t.style.width = '100%';
  t.style.boxSizing = 'border-box';
  t.style.borderCollapse = 'collapse';
  t.style.tableLayout = 'fixed';
  t.style.border = '1px solid rgba(128, 140, 160, 0.9)';
  t.style.minHeight = '2.5em';
  t.style.emptyCells = 'show';
  t.style.color = 'inherit';
  t.style.display = 'table';
  t.style.clear = 'both';
  t.style.setProperty('margin', '10px auto', 'important');

  const colgroup = document.createElement('colgroup');
  const pct = 100 / cols;
  for (let c = 0; c < cols; c++) {
    const col = document.createElement('col');
    col.setAttribute('data-rte-col', String(c));
    col.style.width = `${pct.toFixed(3)}%`;
    colgroup.appendChild(col);
  }
  t.appendChild(colgroup);

  const tbody = document.createElement('tbody');
  for (let r = 0; r < rows; r++) {
    const tr = document.createElement('tr');
    for (let c = 0; c < cols; c++) {
      const td = document.createElement('td');
      td.appendChild(document.createTextNode('\u00a0'));
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  t.appendChild(tbody);
  return t;
}

export function createTableHtml(opts: CreateTableOptions): string {
  return buildRteTableElement(opts).outerHTML + '<p><br></p>';
}

export function addTableRow(table: HTMLTableElement) {
  const tbody = table.tBodies.item(0) ?? table.createTBody();
  const colCount =
    tbody.rows.item(0)?.cells.length ??
    table.querySelector('tr')?.children.length ??
    1;
  const row = document.createElement('tr');
  for (let i = 0; i < colCount; i++) {
    const td = document.createElement('td');
    td.appendChild(document.createTextNode('\u00a0'));
    row.appendChild(td);
  }
  tbody.appendChild(row);
}

export function removeTableRow(table: HTMLTableElement) {
  const tbody = table.tBodies.item(0);
  if (!tbody) return;
  if (tbody.rows.length <= 1) return;
  tbody.deleteRow(tbody.rows.length - 1);
}

export function addTableColumn(table: HTMLTableElement) {
  const tbody = table.tBodies.item(0);
  if (!tbody) return;
  for (const row of Array.from(tbody.rows)) {
    const td = document.createElement('td');
    td.appendChild(document.createTextNode('\u00a0'));
    row.appendChild(td);
  }
  rebalanceTableColGroup(table);
}

export function removeTableColumn(table: HTMLTableElement) {
  const tbody = table.tBodies.item(0);
  if (!tbody) return;
  const firstRow = tbody.rows.item(0);
  if (!firstRow) return;
  if (firstRow.cells.length <= 1) return;
  for (const row of Array.from(tbody.rows)) {
    row.deleteCell(row.cells.length - 1);
  }
  rebalanceTableColGroup(table);
}

export function deleteTable(table: HTMLTableElement) {
  const p = document.createElement('p');
  p.innerHTML = '<br />';
  table.replaceWith(p);
}
