# OTG Mindmap

**OTG Mindmap** is an offline-first, zero-backend browser mind mapping studio built with React, TypeScript, Tailwind CSS, IndexedDB, and PWA caching. Everything runs locally in your browser—no accounts, tracking, or external servers required.

![OTG Mindmap UI](./docs/screenshot.png)

## Key Features

- **Infinite Vector Canvas & Auto-Layouts**
  - Balanced Mind Map, Logic Right, Logic Left, Org Chart, and Fishbone layouts
  - Collision-free subtree spacing (`compact`, `normal`, `spacious`) with optional manual `Move & Pin` offset dragging
  - Zoom-to-cursor, Space+Drag panning, touch pinch-to-zoom, mini-map navigator, and Focus / Zen mode
- **Rich Topics & Visual Annotations**
  - Lightweight inline Markdown (`**bold**`, `*italic*`, `` `code` ``, URLs) and interactive canvas checklists (`- [ ] Task`)
  - Offline inline LaTeX math rendering (`$E = mc^2$`, `$\frac{a}{b}$`, `$\sqrt{x}$`, Greek symbols & operators)
  - Automatic hierarchical numbering (`1.`, `1.1`, `1.1.2`) across canvas nodes and Outline View
  - Floating Quick-Action bar above the active node (`+Child`, colors, `Done`, `Unpin`, `Delete`)
  - Freehand **Pen** & **Highlighter** canvas ink strokes embedded directly in SVG/PNG exports
  - Cross-links, subtree boundaries, curly summary braces, sticky notes, image attachments, and IndexedDB voice memos
- **Productivity & Study Workflows**
  - Real-time synced **Outline View**, **Task Kanban Board**, **Timeline Schedule**, **Notes Drawer**, and **Map Insights**
  - **Active Recall Flashcards** study mode (whole map or single branch, reveal masking, Mastered / Review scoring)
  - Local **Version History Snapshots** with side-by-side diff viewer and **Presentation Walkthrough** mode (`F5`)
- **Client-Side Export, Import & Encrypted Backups**
  - Export to **Vector SVG** (`.svg`), **High-DPI PNG** (`2x`/`3x`), **HTML Report** (`.html`), **Interactive HTML Slide Deck** (`-deck.html`), **Mermaid** (`.mmd`), **Markdown** (`.md`), **OPML** (`.opml`), **Tasks CSV** (`.csv`), **Lossless JSON** (`.mind.json`), and **AES-GCM encrypted workspace backups** (`.otg.enc`)

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Tab` | Add child topic |
| `Enter` | Add sibling topic / commit edit |
| `Shift + Enter` | Insert line break while editing |
| `F2` or `Space` | Edit selected topic inline |
| `Ctrl/Cmd + K` or `F` | Quick Search & Command Palette |
| `Ctrl/Cmd + H` | Batch Find & Replace |
| `Alt + Drag` | Manually pin & offset topic position |
| `F5` | Start Presentation Walkthrough |
| `F11` or `Ctrl/Cmd + \` | Toggle Focus / Zen Mode |
| `?` | Open Keyboard Shortcuts Guide |

## Getting Started Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Build & Test

```bash
# Run unit tests
npx tsx --test src/engine/*.test.ts

# Type-check
npm run lint

# Standard production build
npm run build

# GitHub Pages production build (relative ./ asset paths)
npm run build:gh-pages
```

## Deploying to GitHub Pages

This repository includes an automated GitHub Actions workflow at `.github/workflows/deploy-pages.yml`.

1. Initialize and push this repository to GitHub (on the `main` branch):
   ```bash
   git init -b main
   git add .
   git commit -m "Initial commit: OTG Mindmap"
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. On GitHub, open **Settings -> Pages**.
3. Under **Build and deployment -> Source**, select **GitHub Actions**.
4. The **Deploy to GitHub Pages** workflow will automatically test, build (`GITHUB_PAGES=true`), and publish `./dist` to your `https://<your-username>.github.io/<your-repo>/` URL.

## License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](./LICENSE) file for full terms.
