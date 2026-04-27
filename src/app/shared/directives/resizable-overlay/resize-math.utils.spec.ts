import { computeImageResize } from './resize-math.utils';

describe('computeImageResize', () => {
  it('resizes from se without aspect lock', () => {
    const out = computeImageResize({
      handle: 'se',
      startWidth: 200,
      startHeight: 100,
      dx: 50,
      dy: 25,
      lockAspectRatio: false,
      aspectRatio: 2,
      minWidth: 48,
      minHeight: 48
    });
    expect(out).toEqual({ width: 250, height: 125 });
  });

  it('keeps aspect ratio when locked (dominant dx)', () => {
    const out = computeImageResize({
      handle: 'se',
      startWidth: 200,
      startHeight: 100,
      dx: 60,
      dy: 10,
      lockAspectRatio: true,
      aspectRatio: 2,
      minWidth: 48,
      minHeight: 48
    });
    expect(out.width).toBe(260);
    expect(out.height).toBe(130);
  });

  it('clamps to min sizes', () => {
    const out = computeImageResize({
      handle: 'nw',
      startWidth: 80,
      startHeight: 60,
      dx: 1000,
      dy: 1000,
      lockAspectRatio: false,
      aspectRatio: 1.33,
      minWidth: 48,
      minHeight: 48
    });
    expect(out.width).toBe(48);
    expect(out.height).toBe(48);
  });
});

