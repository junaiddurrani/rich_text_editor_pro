import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild
} from '@angular/core';
import { NgClass, NgStyle } from '@angular/common';
import { EditorStateService } from '../../services/editor-state.service';
import { EditorHtmlHistoryService } from '../../services/editor-html-history.service';
import {
  deleteSelectedImage,
  findClosestRteTable,
  getSelectedImage,
  insertHtmlAtCaret,
  insertNodeFragmentAtCaret,
  isSelectionInside,
  setImageAlignment
} from '../../utils/editor-dom.utils';
import {
  refreshRteTableGrips,
  startRteColumnDragFromEvent
} from '../../utils/table-column-resize.utils';
import {
  addTableColumn,
  addTableRow,
  buildRteTableElement,
  deleteTable,
  removeTableColumn,
  removeTableRow
} from '../../utils/table.utils';
import { DragDropFilesDirective } from '../../../../shared/directives/drag-drop-files.directive';
import { ResizableOverlayDirective } from '../../../../shared/directives/resizable-overlay/resizable-overlay.directive';
import { toObservable } from '@angular/core/rxjs-interop';
import { combineLatest, debounceTime } from 'rxjs';

type ImageAlignment = 'top' | 'bottom' | 'left' | 'right';

@Component({
  selector: 'app-rich-text-editor',
  standalone: true,
  imports: [NgClass, NgStyle, DragDropFilesDirective, ResizableOverlayDirective],
  templateUrl: './rich-text-editor.component.html',
  styleUrl: './rich-text-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [EditorStateService, EditorHtmlHistoryService]
})
export class RichTextEditorComponent implements OnInit, AfterViewInit, OnDestroy {
  protected readonly state = inject(EditorStateService);
  protected readonly htmlHistory = inject(EditorHtmlHistoryService);

  protected readonly editorEl = viewChild.required<ElementRef<HTMLElement>>('editor');
  protected readonly editorScrollEl =
    viewChild.required<ElementRef<HTMLElement>>('editorScroll');
  protected readonly editorWrapEl =
    viewChild.required<ElementRef<HTMLElement>>('editorWrap');

  protected readonly isFocused = signal(false);
  protected readonly selectedImage = signal<HTMLImageElement | null>(null);
  protected readonly selectedTable = signal<HTMLTableElement | null>(null);
  protected readonly isDraggingFiles = signal(false);
  protected readonly lockAspectRatio = signal(true);
  protected readonly fmtBold = signal(false);
  protected readonly fmtItalic = signal(false);
  protected readonly fmtUnderline = signal(false);
  protected readonly selectedImageBox = signal<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  protected readonly maxPlainTextLength = 6000;

  /**
   * Values for `document.execCommand('fontName', …)` (first option clears to inherited).
   */
  protected readonly fontFamilyOptions: ReadonlyArray<{ label: string; value: string }> = [
    { label: 'Default', value: '' },
    { label: 'Roboto', value: 'Roboto' },
    { label: 'Montserrat', value: 'Montserrat' },
    { label: 'Poppins', value: 'Poppins' },
    { label: 'Calibri', value: 'Calibri' },
    { label: 'Aptos', value: 'Aptos' },
    { label: 'Arial', value: 'Arial' },
    { label: 'Georgia', value: 'Georgia' },
    { label: 'Times New Roman', value: 'Times New Roman' },
    { label: 'Courier New', value: 'Courier New' },
    { label: 'Verdana', value: 'Verdana' },
    { label: 'Trebuchet MS', value: 'Trebuchet MS' },
    { label: 'Palatino', value: 'Palatino Linotype' },
    { label: 'Garamond', value: 'Garamond' },
    { label: 'Comic Sans MS', value: 'Comic Sans MS' },
    { label: 'Impact', value: 'Impact' }
  ];

  protected readonly canImageActions = computed(() => !!this.selectedImage());
  protected readonly canTableActions = computed(() => !!this.selectedTable());
  protected readonly plainTextLength = computed(() => {
    const root = this.editorEl().nativeElement;
    return root.innerText.length;
  });
  protected readonly isOverLimit = computed(
    () => this.plainTextLength() > this.maxPlainTextLength
  );

  protected readonly watermarkOpacityPct = computed(() =>
    Math.round(this.state.watermarkOpacity() * 100)
  );

  /**
   * Pixel CSS for the resize frame; `ngStyle` must use `px` strings to layout correctly.
   */
  protected readonly imageResizeOverlayStyle = computed(() => {
    const b = this.selectedImageBox();
    if (!b || b.width < 0.5 || b.height < 0.5) {
      return { display: 'none' };
    }
    return {
      top: `${b.top}px`,
      left: `${b.left}px`,
      width: `${b.width}px`,
      height: `${b.height}px`
    };
  });

  private imageBoxRaf = 0;
  private readonly imageLoadBound = new WeakSet<HTMLImageElement>();

  /** Fires in capture on `document` so column-resize can `preventDefault` before `contenteditable` caret behavior. */
  private static readonly colGripPointerDownOpts: AddEventListenerOptions = {
    capture: true,
    passive: false
  } as const;
  private readonly onColGripPointerDownCapture = (e: Event): void => {
    if (!(e instanceof PointerEvent)) return;
    const root = this.editorEl().nativeElement;
    const inEditor = e.composedPath().some(
      n => n === root || (n instanceof Node && root.contains(n as Node))
    );
    if (!inEditor) return;
    startRteColumnDragFromEvent(e, () => {
      this.recordTableResizeInState();
    });
  };

  ngOnInit() {
    this.restoreAutosave();

    const html$ = toObservable(this.state.html);
    const watermark$ = toObservable(this.state.watermarkDataUrl);
    const opacity$ = toObservable(this.state.watermarkOpacity);

    combineLatest([html$, watermark$, opacity$])
      .pipe(debounceTime(600))
      .subscribe(([html, watermarkDataUrl, watermarkOpacity]) => {
        const payload: EditorExport = {
          version: 1,
          html,
          watermark: { dataUrl: watermarkDataUrl, opacity: watermarkOpacity },
          savedAt: new Date().toISOString()
        };
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
      });
  }

  ngAfterViewInit() {
    this.htmlHistory.reset(this.editorEl().nativeElement.innerHTML);
    document.addEventListener(
      'pointerdown',
      this.onColGripPointerDownCapture,
      RichTextEditorComponent.colGripPointerDownOpts
    );
  }

  ngOnDestroy() {
    document.removeEventListener(
      'pointerdown',
      this.onColGripPointerDownCapture,
      RichTextEditorComponent.colGripPointerDownOpts
    );
    cancelAnimationFrame(this.imageBoxRaf);
  }

  protected exec(cmd: string, value?: string) {
    // Using execCommand intentionally for broad browser support and to keep this editor dependency-free.
    // We'll progressively enhance with a command layer if needed.
    this.focusEditor();
    document.execCommand(cmd, false, value);
    this.syncFromDom();
  }

  /** Apply font to current selection; empty string resets toward inherited. */
  protected setFontFamily(family: string) {
    this.focusEditor();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore
    }
    if (!family) {
      document.execCommand('fontName', false, 'inherit');
    } else {
      document.execCommand('fontName', false, family);
    }
    this.syncFromDom();
  }

  protected onFontFamilySelect(e: Event) {
    const t = e.target as HTMLSelectElement | null;
    if (!t) return;
    this.setFontFamily(t.value);
  }

  /**
   * Relative font size using native commands, with a span-based fallback.
   */
  protected nudgeFontSize(delta: number) {
    this.focusEditor();
    const root = this.editorEl().nativeElement;
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore
    }
    const cmd = delta > 0 ? 'increaseFontSize' : 'decreaseFontSize';
    if (nudgeFontSizeByExec(cmd)) {
      this.syncFromDom();
      return;
    }
    nudgeFontSizeBySpan(root, delta);
    this.syncFromDom();
  }

  protected undoEdit() {
    const html = this.htmlHistory.undo();
    if (html === null) return;
    this.editorEl().nativeElement.innerHTML = html;
    this.syncFromDom();
  }

  protected redoEdit() {
    const html = this.htmlHistory.redo();
    if (html === null) return;
    this.editorEl().nativeElement.innerHTML = html;
    this.syncFromDom();
  }

  protected onImageResizeEnd() {
    this.syncFromDom();
  }

  /** Update resize frame while scrolling; avoid full `syncFromDom` (that would re-record history). */
  protected onEditorScroll() {
    const img = this.selectedImage();
    if (img) {
      this.refreshImageBox();
      this.scheduleImageBoxRaf(img);
    }
  }

  protected focusEditor() {
    this.editorEl().nativeElement.focus();
  }

  protected onInput() {
    if (this.isOverLimit()) {
      // Keep input but visually warn; hard-blocking tends to be a poor UX in rich editors.
    }
    this.syncFromDom();
  }

  protected onPaste(e: ClipboardEvent) {
    // If clipboard contains images, insert them inline.
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItems = items.filter((i) => i.type.startsWith('image/'));
    if (imageItems.length) {
      e.preventDefault();
      const root = this.editorEl().nativeElement;
      this.focusEditor();
      Promise.all(
        imageItems.map(async (item) => {
          const file = item.getAsFile();
          if (!file) return;
          const dataUrl = await fileToDataUrl(file);
          insertHtmlAtCaret(
            root,
            `<img src="${escapeAttr(dataUrl)}" alt="${escapeAttr(file.name)}" data-rte-image="true" />`
          );
        })
      ).finally(() => this.syncFromDom());
      return;
    }

    queueMicrotask(() => this.syncFromDom());
  }

  protected insertLink() {
    const root = this.editorEl().nativeElement;
    const selection = document.getSelection();
    const hadRange = selection && selection.rangeCount > 0 && !selection.isCollapsed;
    const selectedText = hadRange ? selection!.toString() : '';
    const nameDefault = selectedText.trim().length > 0 ? selectedText.trim() : 'Link';
    const defaultLine = `${nameDefault} | https://`;
    const raw = prompt(
      'Link: display text, a pipe character, then the URL (https://...)\nExample: Google | https://www.google.com',
      defaultLine
    );
    if (raw == null) {
      return;
    }
    const bar = raw.indexOf('|');
    if (bar < 0) {
      alert('Separate the link text and URL with | (e.g. My page | https://example.com).');
      return;
    }
    const name = raw.slice(0, bar).trim();
    const url = raw.slice(bar + 1).trim();
    if (!name || !url) {
      alert('Enter both link text and a URL, separated by | .');
      return;
    }

    // Prompts destroy the selection; always insert via controlled HTML at a valid caret.
    this.focusEditor();
    queueMicrotask(() => {
      insertHtmlAtCaret(
        root,
        `<a href="${escapeAttr(url)}" target="_blank" rel="noopener noreferrer" data-rte-link="true">${escapeHtml(name)}</a>`
      );
      this.syncFromDom();
    });
  }

  protected async insertImageFromPicker() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;

    input.onchange = async () => {
      const files = Array.from(input.files ?? []);
      if (!files.length) return;
      const root = this.editorEl().nativeElement;
      this.focusEditor();
      // File dialog returns asynchronously; selection is never preserved.
      await new Promise<void>((r) => queueMicrotask(() => r()));
      for (const file of files) {
        const dataUrl = await fileToDataUrl(file);
        insertHtmlAtCaret(
          root,
          `<img src="${escapeAttr(dataUrl)}" alt="${escapeAttr(file.name)}" data-rte-image="true" />`
        );
      }
      this.syncFromDom();
    };

    input.click();
  }

  protected alignSelectedImage(alignment: ImageAlignment) {
    const img = this.selectedImage();
    if (!img) return;
    setImageAlignment(img, alignment);
    this.syncFromDom();
  }

  protected deleteSelectedImage() {
    const img = this.selectedImage();
    if (!img) return;
    deleteSelectedImage(img);
    this.selectedImage.set(null);
    this.syncFromDom();
  }

  protected onFilesDropped(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    this.isDraggingFiles.set(false);
    const root = this.editorEl().nativeElement;
    this.focusEditor();
    void Promise.all(
      images.map(async (file) => {
        const dataUrl = await fileToDataUrl(file);
        insertHtmlAtCaret(
          root,
          `<img src="${escapeAttr(dataUrl)}" alt="${escapeAttr(file.name)}" data-rte-image="true" />`
        );
      })
    ).finally(() => this.syncFromDom());
  }

  protected setDragState(state: 'enter' | 'leave') {
    this.isDraggingFiles.set(state === 'enter');
  }

  protected async pickWatermark() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = false;
    input.onchange = async () => {
      const file = input.files?.item(0);
      if (!file) return;
      const dataUrl = await fileToDataUrl(file);
      this.state.setWatermark(dataUrl);
    };
    input.click();
  }

  protected clearWatermark() {
    this.state.setWatermark(null);
  }

  protected setWatermarkOpacity(value: string) {
    const n = Number.parseFloat(value);
    if (!Number.isFinite(n)) return;
    this.state.setWatermarkOpacity(n);
  }

  protected exportJson() {
    const payload: EditorExport = {
      version: 1,
      html: this.state.html(),
      watermark: {
        dataUrl: this.state.watermarkDataUrl(),
        opacity: this.state.watermarkOpacity()
      },
      savedAt: new Date().toISOString()
    };

    navigator.clipboard.writeText(JSON.stringify(payload, null, 2)).catch(() => {});
    alert('JSON copied to clipboard.');
  }

  protected insertTable() {
    const raw = prompt(
      'Table: rows and columns (e.g. 3x4, 3 x 4, or 3,4 for 3 rows and 4 columns)',
      '3x3'
    );
    if (raw == null) {
      return;
    }
    const parsed = parseRowsAndColsFromPrompt(raw);
    if (!parsed) {
      alert('Could not read rows and columns. Use e.g. 3x4 or 3,4 (numbers only).');
      return;
    }
    const rows = clampInt(String(parsed.rows), 1, 20);
    const cols = clampInt(String(parsed.cols), 1, 12);
    if (!rows || !cols) return;
    const root = this.editorEl().nativeElement;
    this.focusEditor();
    // Prompts remove focus/selection; defer so the editor can take focus and get a caret.
    queueMicrotask(() => {
      const table = buildRteTableElement({ rows, cols });
      const after = document.createElement('p');
      after.innerHTML = '<br/>';
      const docFrag = document.createDocumentFragment();
      docFrag.appendChild(table);
      docFrag.appendChild(after);
      insertNodeFragmentAtCaret(root, docFrag);
      this.syncFromDom();
    });
  }

  protected tableAddRow() {
    const table = this.selectedTable();
    if (!table) return;
    addTableRow(table);
    this.syncFromDom();
  }

  protected tableRemoveRow() {
    const table = this.selectedTable();
    if (!table) return;
    removeTableRow(table);
    this.syncFromDom();
  }

  protected tableAddColumn() {
    const table = this.selectedTable();
    if (!table) return;
    addTableColumn(table);
    this.syncFromDom();
  }

  protected tableRemoveColumn() {
    const table = this.selectedTable();
    if (!table) return;
    removeTableColumn(table);
    this.syncFromDom();
  }

  protected tableDelete() {
    const table = this.selectedTable();
    if (!table) return;
    deleteTable(table);
    this.selectedTable.set(null);
    this.syncFromDom();
  }

  protected exportHtml() {
    const body = this.state.html();
    const wmUrl = this.state.watermarkDataUrl();
    const wmOpacity = this.state.watermarkOpacity();

    const cssSafeUrl = wmUrl ? wmUrl.replaceAll('"', '%22') : null;
    const exportHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Rich Text Export</title>
    <style>
      :root {
        --rte-fg: #0b1220;
        --rte-bg: #ffffff;
        --rte-border: rgba(11, 18, 32, .12);
        --rte-accent: #2d6bff;
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --rte-fg: #e8eefc;
          --rte-bg: #0b0f17;
          --rte-border: rgba(232, 238, 252, .14);
          --rte-accent: #6ea8ff;
        }
      }
      html, body { height: 100%; }
      body {
        margin: 0;
        background: var(--rte-bg);
        color: var(--rte-fg);
        font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Inter, Helvetica, Arial;
        line-height: 1.45;
      }
      .rte-export {
        max-width: 44rem;
        margin: 24px auto;
        padding: 18px 18px 40px;
        border: 1px solid var(--rte-border);
        border-radius: 12px;
        position: relative;
        overflow: hidden;
        background: color-mix(in srgb, var(--rte-bg) 92%, var(--rte-fg) 2%);
      }
      .rte-export__watermark {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-repeat: no-repeat;
        background-position: center;
        background-size: min(60%, 560px);
        opacity: 0;
      }
      .rte-export__content { position: relative; z-index: 1; }
      .rte-export a { color: var(--rte-accent); text-decoration: underline; text-underline-offset: 2px; }
      .rte-export p, .rte-export h1, .rte-export h2, .rte-export h3, .rte-export ul, .rte-export ol { margin: 0 0 10px; }
      .rte-export ul, .rte-export ol { padding-left: 20px; }
      .rte-export img { max-width: 100%; height: auto; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--rte-border) 70%, transparent); }
      .rte-export table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 10px auto; }
      .rte-export td, .rte-export th { border: 1px solid color-mix(in srgb, var(--rte-border) 70%, transparent); padding: 8px 10px 8px 8px; vertical-align: top; overflow-wrap: anywhere; }
    </style>
  </head>
  <body>
    <div class="rte-export">
      <div class="rte-export__watermark" style="${
        cssSafeUrl
          ? `background-image:url(\\"${cssSafeUrl}\\");opacity:${Number.isFinite(wmOpacity) ? wmOpacity : 0};`
          : ''
      }"></div>
      <div class="rte-export__content">${body}</div>
    </div>
  </body>
</html>`;

    navigator.clipboard.writeText(exportHtml).catch(() => {});
    alert('HTML copied to clipboard.');
  }

  protected syncFromDom() {
    const el = this.editorEl().nativeElement;
    const html = el.innerHTML;
    this.state.setHtml(html);
    this.htmlHistory.record(html);
    this.bindImageLoadOnce(el);
    queueMicrotask(() => {
      refreshRteTableGrips(el);
    });
    this.refreshSelectionState();
  }

  /** After column drag, persist widths without re-entering a full table-grip pass. */
  private recordTableResizeInState() {
    const el = this.editorEl().nativeElement;
    this.state.setHtml(el.innerHTML);
    this.htmlHistory.record(el.innerHTML);
  }

  private refreshSelectionState() {
    const root = this.editorEl().nativeElement;
    if (!isSelectionInside(root)) {
      this.selectedImage.set(null);
      this.selectedTable.set(null);
      this.selectedImageBox.set(null);
      this.fmtBold.set(false);
      this.fmtItalic.set(false);
      this.fmtUnderline.set(false);
      return;
    }

    const img = getSelectedImage(root);
    this.selectedImage.set(img);
    this.selectedTable.set(findClosestRteTable(root));
    this.selectedImageBox.set(img ? this.computeBox(img) : null);
    if (img) {
      this.scheduleImageBoxRaf(img);
    }

    // Formatting state (for ARIA pressed + UI feedback).
    this.fmtBold.set(safeQueryCommandState('bold'));
    this.fmtItalic.set(safeQueryCommandState('italic'));
    this.fmtUnderline.set(safeQueryCommandState('underline'));
  }

  private computeBox(target: HTMLElement) {
    const scrollEl = this.editorScrollEl().nativeElement;
    const scrollRect = scrollEl.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    return {
      top: rect.top - scrollRect.top + scrollEl.scrollTop,
      left: rect.left - scrollRect.left + scrollEl.scrollLeft,
      width: Math.max(rect.width, 1),
      height: Math.max(rect.height, 1)
    };
  }

  private scheduleImageBoxRaf(img: HTMLImageElement) {
    cancelAnimationFrame(this.imageBoxRaf);
    this.imageBoxRaf = requestAnimationFrame(() => {
      this.imageBoxRaf = requestAnimationFrame(() => {
        if (this.selectedImage() !== img) return;
        this.selectedImageBox.set(this.computeBox(img));
      });
    });
  }

  private refreshImageBox() {
    const img = this.selectedImage();
    if (!img) return;
    this.selectedImageBox.set(this.computeBox(img));
  }

  private bindImageLoadOnce(root: HTMLElement) {
    for (const im of Array.from(
      root.querySelectorAll<HTMLImageElement>('img[data-rte-image="true"]')
    )) {
      if (this.imageLoadBound.has(im)) continue;
      this.imageLoadBound.add(im);
      im.addEventListener('load', () => {
        this.refreshImageBox();
      });
      if (im.complete) {
        queueMicrotask(() => this.refreshImageBox());
      }
    }
  }

  protected onEditorMouseDown(e: MouseEvent) {
    const t = e.target as HTMLElement | null;
    if (t?.classList?.contains('rte-col-grip') || t?.closest?.('.rte-col-grip')) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const img = t?.closest?.('img[data-rte-image="true"]') as HTMLImageElement | null;
    if (!img || !this.editorEl().nativeElement.contains(img)) return;
    e.preventDefault();

    const root = this.editorEl().nativeElement;
    const sel = document.getSelection();
    if (!sel) return;
    const r = document.createRange();
    r.selectNode(img);
    sel.removeAllRanges();
    sel.addRange(r);
    root.focus({ preventScroll: true });
    this.isFocused.set(true);
    queueMicrotask(() => this.syncFromDom());
  }

  @HostListener('document:selectionchange')
  onSelectionChange() {
    this.refreshSelectionState();
  }

  @HostListener('keydown', ['$event'])
  onKeyDown(e: KeyboardEvent) {
    const isMod = e.metaKey || e.ctrlKey;
    if (isMod && (e.key === 'z' || e.key === 'Z')) {
      const root = this.editorEl().nativeElement;
      if (!root.contains(e.target as Node)) return;
      e.preventDefault();
      if (e.shiftKey) this.redoEdit();
      else this.undoEdit();
      return;
    }
    if (isMod && (e.key === 'y' || e.key === 'Y')) {
      const root = this.editorEl().nativeElement;
      if (!root.contains(e.target as Node)) return;
      e.preventDefault();
      this.redoEdit();
      return;
    }
    if (isMod && (e.key === 'b' || e.key === 'B')) {
      e.preventDefault();
      this.exec('bold');
    } else if (isMod && (e.key === 'i' || e.key === 'I')) {
      e.preventDefault();
      this.exec('italic');
    } else if (isMod && (e.key === 'u' || e.key === 'U')) {
      e.preventDefault();
      this.exec('underline');
    } else if (isMod && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      this.insertLink();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const img = this.selectedImage();
      if (img) {
        e.preventDefault();
        this.deleteSelectedImage();
      }
    }
  }

  private restoreAutosave() {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<EditorExport>;
      if (typeof parsed.html === 'string') {
        this.state.setHtml(parsed.html);
        queueMicrotask(() => {
          const el = this.editorEl().nativeElement;
          el.innerHTML = parsed.html ?? '';
          this.htmlHistory.reset(el.innerHTML);
          this.syncFromDom();
        });
      }
      if (parsed.watermark && typeof parsed.watermark === 'object') {
        const wm = parsed.watermark as { dataUrl?: unknown; opacity?: unknown };
        if (typeof wm.dataUrl === 'string' || wm.dataUrl === null) {
          this.state.setWatermark(wm.dataUrl ?? null);
        }
        if (typeof wm.opacity === 'number') {
          this.state.setWatermarkOpacity(wm.opacity);
        }
      }
    } catch {
      // ignore
    }
  }
}

interface EditorExport {
  version: 1;
  html: string;
  watermark: { dataUrl: string | null; opacity: number };
  savedAt: string;
}

const AUTOSAVE_KEY = 'rte.autosave.v1';

function safeQueryCommandState(command: string): boolean {
  try {
    return document.queryCommandState(command);
  } catch {
    return false;
  }
}

/** Accepts e.g. "3x4", "3 x 4", "3,4", "3×4". A single number (e.g. "4") is treated as 4×4. */
function parseRowsAndColsFromPrompt(raw: string): { rows: number; cols: number } | null {
  const s = raw.trim();
  if (!s) {
    return null;
  }
  const pair = s.match(/^(\d+)\s*[,x×X]\s*(\d+)$/);
  if (pair) {
    return { rows: parseInt(pair[1], 10), cols: parseInt(pair[2], 10) };
  }
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    if (Number.isFinite(n)) {
      return { rows: n, cols: n };
    }
  }
  return null;
}

function clampInt(raw: string | null, min: number, max: number): number | null {
  const n = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function nudgeFontSizeByExec(cmd: 'increaseFontSize' | 'decreaseFontSize'): boolean {
  try {
    return document.execCommand(cmd, false);
  } catch {
    return false;
  }
}

function nudgeFontSizeBySpan(root: HTMLElement, delta: number) {
  const step = 2;
  const sel = document.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return;
  const base = defaultFontSizePxAtCaret(range);
  const next = Math.max(10, Math.min(64, base + delta * step));

  if (range.collapsed) {
    const n = document.createElement('span');
    n.appendChild(document.createTextNode('\u200b'));
    n.style.fontSize = `${next}px`;
    range.insertNode(n);
    const r = document.createRange();
    r.setStart(n.firstChild as Node, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
    return;
  }
  const span = document.createElement('span');
  span.style.fontSize = `${next}px`;
  try {
    range.surroundContents(span);
  } catch {
    const frag = range.extractContents();
    span.appendChild(frag);
    range.insertNode(span);
  }
  const r2 = document.createRange();
  r2.selectNodeContents(span);
  r2.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r2);
}

function defaultFontSizePxAtCaret(range: Range): number {
  const n = range.startContainer;
  const el = n.nodeType === Node.ELEMENT_NODE ? (n as Element) : n.parentElement;
  if (!el) return 16;
  const p = parseFloat(getComputedStyle(el as Element).fontSize);
  return Number.isFinite(p) ? p : 16;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  });
}

