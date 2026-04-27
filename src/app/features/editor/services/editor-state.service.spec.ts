import { EditorStateService } from './editor-state.service';

describe('EditorStateService', () => {
  it('stores html', () => {
    const s = new EditorStateService();
    s.setHtml('<p>Hello</p>');
    expect(s.html()).toBe('<p>Hello</p>');
  });

  it('defaults watermark opacity to 100%', () => {
    const s = new EditorStateService();
    expect(s.watermarkOpacity()).toBe(1);
  });

  it('clamps watermark opacity between 0 and 1', () => {
    const s = new EditorStateService();
    s.setWatermarkOpacity(2);
    expect(s.watermarkOpacity()).toBe(1);
    s.setWatermarkOpacity(-1);
    expect(s.watermarkOpacity()).toBe(0);
  });

  it('stores watermark data url', () => {
    const s = new EditorStateService();
    s.setWatermark('data:image/png;base64,abc');
    expect(s.watermarkDataUrl()).toContain('data:image/png');
    s.setWatermark(null);
    expect(s.watermarkDataUrl()).toBeNull();
  });
});

