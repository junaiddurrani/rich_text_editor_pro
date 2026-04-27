import type { ResizeHandle } from './resizable-overlay.directive';

export interface ComputeImageResizeInput {
  handle: ResizeHandle;
  startWidth: number;
  startHeight: number;
  dx: number;
  dy: number;
  lockAspectRatio: boolean;
  aspectRatio: number;
  minWidth: number;
  minHeight: number;
}

export function computeImageResize(input: ComputeImageResizeInput): { width: number; height: number } {
  const startWidth = safeSize(input.startWidth);
  const startHeight = safeSize(input.startHeight);
  const aspect = input.aspectRatio > 0 ? input.aspectRatio : startWidth / startHeight;

  let width = startWidth;
  let height = startHeight;

  // For images we only change size; position is handled by the DOM flow.
  if (input.handle === 'se') {
    width = startWidth + input.dx;
    height = startHeight + input.dy;
  } else if (input.handle === 'sw') {
    width = startWidth - input.dx;
    height = startHeight + input.dy;
  } else if (input.handle === 'ne') {
    width = startWidth + input.dx;
    height = startHeight - input.dy;
  } else {
    width = startWidth - input.dx;
    height = startHeight - input.dy;
  }

  if (input.lockAspectRatio) {
    // Pick dominant axis to reduce “jitter”.
    if (Math.abs(input.dx) >= Math.abs(input.dy)) {
      width = width;
      height = width / aspect;
    } else {
      height = height;
      width = height * aspect;
    }
  }

  width = Math.max(input.minWidth, width);
  height = Math.max(input.minHeight, height);

  // Clamp to 2 decimals to avoid huge style strings over time.
  return { width: round2(width), height: round2(height) };
}

function safeSize(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

