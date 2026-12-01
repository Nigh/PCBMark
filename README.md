# BoardMark

A lightweight, offline-first PCB annotation editor for pinout diagrams and hardware documentation. Import a board image, drag a region, choose an annotation, and export a transparent PNG. Everything stays in your browser.

**[Open BoardMark](https://nigh.github.io/BoardMark/)** · [Source on GitHub](https://github.com/Nigh/BoardMark)

![BoardMark editor with a PCB image and text annotation](./docs/screenshot.png)

## Features

- PNG, JPEG, and WebP import, drag/drop, and clipboard paste
- Selection-first Text, Pinout, Group, Callout, and Number annotations
- SVG-based board and annotation canvas, undo/redo, autosave, portable `.boardmark` files
- Transparent PNG export with document bounds and negative-space annotations
- Xianii dark/light themes and installable offline PWA

## Quick start

```sh
pnpm install
pnpm exec playwright install chromium
pnpm dev
```

Drag a rectangle on the canvas to open the annotation menu. Group and Pinout ask for a direction; edit labels and pin definitions in the inspector. For sequential numbers, create a Number, enter a starting value, press Enter, then click to place more. Press Escape to finish.

## Shortcuts

- Ctrl/Cmd+O: open image
- Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y: undo/redo
- F: fit board to view
- Shift+drag: start a selection over an existing annotation
- Esc: cancel the current menu or placement
- Ctrl/Cmd+V: paste an image

## Development

```sh
pnpm check
pnpm test
pnpm test:e2e
pnpm build
pnpm preview
```

The GitHub Actions workflow checks, tests, builds, and deploys `main` to GitHub Pages. Enable Pages with **GitHub Actions** as the build source in repository settings. Vite uses the `/BoardMark/` repository subpath in Actions builds.

## Privacy

Board images and projects are stored locally in IndexedDB. No account, backend, telemetry, or remote image upload is used. Export a `.boardmark` file to keep a portable copy.

## License

MIT
