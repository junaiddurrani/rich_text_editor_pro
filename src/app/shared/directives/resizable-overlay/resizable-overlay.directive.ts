import {
  Directive,
  EventEmitter,
  HostListener,
  Input,
  OnDestroy,
  Output
} from '@angular/core';
import { computeImageResize } from './resize-math.utils';

export type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

@Directive({
  selector: '[appResizableOverlay]',
  standalone: true,
  exportAs: 'appResizableOverlay'
})
export class ResizableOverlayDirective implements OnDestroy {
  @Output() readonly resizeEnd = new EventEmitter<void>();

  @Input({ required: true }) target: HTMLElement | null = null;
  @Input() lockAspectRatio = true;
  @Input() minWidth = 48;
  @Input() minHeight = 48;

  private activeHandle: ResizeHandle | null = null;
  private startX = 0;
  private startY = 0;
  private startRect: DOMRect | null = null;
  private startAspect = 1;

  ngOnDestroy() {
    this.stopDrag();
  }

  startDrag(handle: ResizeHandle, e: PointerEvent) {
    if (!this.target) return;
    this.activeHandle = handle;
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.startRect = this.target.getBoundingClientRect();
    this.startAspect =
      this.startRect.height > 0 ? this.startRect.width / this.startRect.height : 1;

    (e.target as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
    e.preventDefault();
    e.stopPropagation();
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(e: PointerEvent) {
    if (!this.activeHandle || !this.target || !this.startRect) return;

    const dx = e.clientX - this.startX;
    const dy = e.clientY - this.startY;

    const next = computeImageResize({
      handle: this.activeHandle,
      startWidth: this.startRect.width,
      startHeight: this.startRect.height,
      dx,
      dy,
      lockAspectRatio: this.lockAspectRatio,
      aspectRatio: this.startAspect,
      minWidth: this.minWidth,
      minHeight: this.minHeight
    });

    // Resize via inline styles (safe for contenteditable images).
    this.target.style.width = `${next.width}px`;
    this.target.style.height = `${next.height}px`;
  }

  @HostListener('document:pointerup')
  onPointerUp() {
    if (!this.activeHandle) return;
    const was = this.activeHandle;
    this.stopDrag();
    if (was) this.resizeEnd.emit();
  }

  private stopDrag() {
    this.activeHandle = null;
    this.startRect = null;
  }
}

