@AGENTS.md

# kaush-site

Kaush's personal website covers his work, experience and links. It's a personal
project, **not Vinskal**. The Linear, worktree, batching and PR rules in `~/.claude/CLAUDE.md`
don't apply here.

## Stack

Next.js 16 (App Router, `src/`), React 19, Tailwind CSS 4, TypeScript, npm.

- `npm run dev`: local server at http://localhost:3000
- `npm run build` and `npm run lint`: run both before calling a change done.

Each route group has its own root layout and CSS: `(horizon)` `/` and `/about/` (one document, no page load
between them, so keep each one's page-wide CSS behind `:has(.acts)` or `:has(.room)`), `(paper)` `/links/`, `/projects/` and `/projects/[slug]/`.
`npm run build && npm run verify:horizon` shoots them to `.verify-shots/`.

## Add a project

1. Run `npm run project:new field-notes "Field Notes"`. The title is optional. The command creates a draft in `src/content/projects/field-notes/index.ts` and refuses to overwrite a folder.
2. Add `import fieldNotes from "./field-notes";` to `src/content/projects/index.ts`. Put `"field-notes": fieldNotes` in `projects` in display order. Preview at `/projects/field-notes/` with `npm run dev` or build a local preview with `SHOW_PROJECT_DRAFTS=1 npm run build`.
3. Fill in the fields. Import full-screen WebPs at twice the display width. Follow Vinskal for the hero, alt text and captioned frames. Give it a stage: add it to `ProjectStage.tsx`, `scripts/shoot-stages.mjs` and `scripts/render-stages.mjs`, and set `stageTone` to what is behind the top right corner. Remove `draft: true` and run `npm run build`. The compiler requires a hero for publication. A normal build omits drafts.

## Where the content comes from

Read these; don't copy them into the repo.

- **Latest resume**: `~/Documents/career/resumes/Rajesh_Kaushal_Resume_09:17:26.pdf` (Sep 2026).
  A longer version is in `Kaushal Rajesh Resume unoptimized 8_2026.docx` in the same folder.
- **LinkedIn exports** (older): `~/Documents/career/resumes/Kaushal Rajesh _ LinkedIn.pdf` and
  `Experience _ Kaushal Rajesh _ LinkedIn.pdf`.
- **Headshot**: `~/Documents/personal/headshot 2026.png` (800×800). Copy it into `public/` once
  he picks it.

The resume carries contact details. This site is public, so ask before putting a phone
number, address or personal email on it.

## Working here

- Committing to `main` is fine. Ask Kaush before creating the GitHub repo, pushing, deploying,
  or buying a domain.
- Design is his call. Use the `frontend-design` skill, propose a direction, and check it with
  him before building it out.
- `~/Documents/mydev/kaush-portfolio` is an older React + Vite template with no content.
  Ignore it.

## Open questions for Kaush

- Which links go on the page (LinkedIn, GitHub, email, Vinskal, others)?
- Domain and hosting (Vercel is the default for Next.js).
