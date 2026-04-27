import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./layout/app-shell/app-shell.component').then(
        (m) => m.AppShellComponent
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'editor' },
      {
        path: 'editor',
        loadChildren: () =>
          import('./features/editor/editor.routes').then((m) => m.EDITOR_ROUTES)
      }
    ]
  },
  { path: '**', redirectTo: 'editor' }
];
