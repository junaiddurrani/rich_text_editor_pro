import { Injectable, signal } from '@angular/core';

@Injectable()
export class EditorStateService {
  private readonly _html = signal<string>('');
  private readonly _watermarkDataUrl = signal<string | null>(null);
  private readonly _watermarkOpacity = signal<number>(1);

  readonly html = this._html.asReadonly();
  readonly watermarkDataUrl = this._watermarkDataUrl.asReadonly();
  readonly watermarkOpacity = this._watermarkOpacity.asReadonly();

  setHtml(html: string) {
    this._html.set(html);
  }

  setWatermark(dataUrl: string | null) {
    this._watermarkDataUrl.set(dataUrl);
  }

  setWatermarkOpacity(opacity: number) {
    const clamped = Math.max(0, Math.min(1, opacity));
    this._watermarkOpacity.set(clamped);
  }
}

