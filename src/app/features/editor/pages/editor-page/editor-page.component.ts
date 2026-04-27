import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RichTextEditorComponent } from '../../components/rich-text-editor/rich-text-editor.component';

@Component({
  selector: 'app-editor-page',
  standalone: true,
  imports: [RichTextEditorComponent],
  templateUrl: './editor-page.component.html',
  styleUrl: './editor-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EditorPageComponent {}

