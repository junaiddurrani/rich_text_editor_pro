import { Injectable, signal } from '@angular/core';

const MAX_ENTRIES = 80;

/**
 * Snapshots contenteditable HTML for reliable undo/redo.
 * Native document.execCommand('undo') does not cover insertHTML / programmatic inserts well.
 */
@Injectable()
export class EditorHtmlHistoryService {
  private stack: string[] = [];
  private index = -1;

  readonly canUndo = signal(false);
  readonly canRedo = signal(false);

  reset(initialHtml: string) {
    this.stack = [initialHtml];
    this.index = 0;
    this.refreshSignals();
  }

  /** Call after DOM changes; only pushes when html differs from current snapshot. */
  record(html: string) {
    if (this.index < 0 || this.stack.length === 0) {
      this.reset(html);
      return;
    }
    const current = this.stack[this.index];
    if (current === html) return;

    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(html);
    this.index = this.stack.length - 1;

    while (this.stack.length > MAX_ENTRIES) {
      const drop = this.stack.length - MAX_ENTRIES;
      this.stack.splice(0, drop);
      this.index = Math.max(0, this.index - drop);
    }
    this.refreshSignals();
  }

  undo(): string | null {
    if (this.index <= 0) return null;
    this.index--;
    this.refreshSignals();
    return this.stack[this.index] ?? null;
  }

  redo(): string | null {
    if (this.index >= this.stack.length - 1) return null;
    this.index++;
    this.refreshSignals();
    return this.stack[this.index] ?? null;
  }

  private refreshSignals() {
    this.canUndo.set(this.index > 0);
    this.canRedo.set(this.index < this.stack.length - 1);
  }
}
