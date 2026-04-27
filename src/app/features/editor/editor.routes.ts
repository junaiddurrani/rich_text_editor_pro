import { Routes } from '@angular/router';

export const EDITOR_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/editor-page/editor-page.component').then(
        (m) => m.EditorPageComponent
      )
  }
];

