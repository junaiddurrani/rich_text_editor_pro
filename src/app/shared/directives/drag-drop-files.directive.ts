import { Directive, EventEmitter, HostListener, Output } from '@angular/core';

@Directive({
  selector: '[appDragDropFiles]',
  standalone: true
})
export class DragDropFilesDirective {
  @Output() readonly filesDropped = new EventEmitter<File[]>();
  @Output() readonly dragState = new EventEmitter<'enter' | 'leave'>();

  @HostListener('dragenter', ['$event'])
  onDragEnter(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.dragState.emit('enter');
  }

  @HostListener('dragover', ['$event'])
  onDragOver(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
  }

  @HostListener('dragleave', ['$event'])
  onDragLeave(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.dragState.emit('leave');
  }

  @HostListener('drop', ['$event'])
  onDrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.dragState.emit('leave');

    const files = Array.from(e.dataTransfer?.files ?? []);
    this.filesDropped.emit(files);
  }
}

function hasFiles(e: DragEvent): boolean {
  const types = e.dataTransfer?.types;
  return !!types && Array.from(types).includes('Files');
}

