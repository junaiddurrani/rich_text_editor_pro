# Rich Text Editor (Angular)

A lightweight, dependency-free rich text editor built in **Angular 17** with a **Gmail-like single toolbar**, **inline images**, **data tables with column resizing**, and an optional **watermark** layer that is also included in exports.

## Features

- **Single compact toolbar** (Gmail-like) with text formatting, alignment, lists, link, undo/redo, image + table insertion, watermark controls, and export.
- **Images**
  - Insert via picker, drag & drop, and paste from clipboard.
  - Select image, align (top/left/right/bottom), delete, resize with handles (optional aspect-ratio lock).
- **Tables**
  - Insert a data table by specifying **rows × columns** in a single prompt.
  - Column resize by dragging the grips in the first row.
  - Add/remove rows and columns; delete table.
- **Watermark**
  - Upload/clear watermark image.
  - Adjust opacity.
  - **Included in Copy HTML and Copy JSON** exports.
- **Export**
  - **Copy HTML**: full standalone HTML document (includes watermark styling when present).
  - **Copy JSON**: includes `{ html, watermark: { dataUrl, opacity }, savedAt }`.

## Tech stack

- Angular 17 (standalone components)
- TypeScript
- SCSS
- Uses the browser’s `document.execCommand(...)` for basic formatting commands

## Getting started

### Prerequisites

- Node.js (recommended: latest LTS)
- npm

### Install

```bash
npm install
```

### Run locally

```bash
npm start
```

Then open the dev server URL printed in your terminal.

### Build

```bash
npm run build
```

### Test

```bash
npm test
```

## Usage notes

- **Font families**: Roboto, Montserrat, and Poppins are loaded via Google Fonts (see `src/index.html`). Calibri and Aptos are system fonts (availability depends on OS).
- **Link insert**: the prompt expects a single line in the form `Text | https://example.com`.
- **Table insert**: accepts `3x4`, `3 x 4`, `3,4`, or `3×4` (a single number like `4` becomes `4x4`).

# RichTextEditor

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 17.3.17.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
