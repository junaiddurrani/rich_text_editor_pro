import { EditorHtmlHistoryService } from './editor-html-history.service';

describe('EditorHtmlHistoryService', () => {
  it('records changes and supports undo/redo', () => {
    const h = new EditorHtmlHistoryService();
    h.reset('<p>a</p>');
    expect(h.canUndo()).toBe(false);
    expect(h.canRedo()).toBe(false);

    h.record('<p>b</p>');
    expect(h.canUndo()).toBe(true);

    expect(h.undo()).toBe('<p>a</p>');
    expect(h.canRedo()).toBe(true);

    expect(h.redo()).toBe('<p>b</p>');
    expect(h.canRedo()).toBe(false);
  });

  it('dedupes identical snapshots', () => {
    const h = new EditorHtmlHistoryService();
    h.reset('x');
    h.record('x');
    expect(h.canUndo()).toBe(false);
  });
});
