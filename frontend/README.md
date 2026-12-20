# SecureShare: Frontend

React 19 + TypeScript + Vite + Tailwind CSS v4 frontend for SecureShare, built from
`../SecureShare_Website_full_Specification.md` and `../SecureShare_All_Pages_Layout.md`.

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build into dist/
```

## API

Start [FastAPI](../backend/README.md) on port 8000 alongside the frontend.
Vite proxies requests under `/api` to `http://127.0.0.1:8000`.
Account and file operations use the API through `src/api/endpoints.ts`.
The **Continue with Google** button appears when `GET /api/auth/providers` reports that Google sign-in is configured.

## Design

The colours and type follow getharvest.com: warm beige surfaces (`#FBF5F0`, `#F3EBE4`),
ink text (`#1D1E1C`), one orange accent (`#FA5D00`), pill buttons and 20 px cards.
Headings use **Besley**, Harvest's serif. Harvest's UI font (Muoto) is proprietary,
so **Figtree** stands in for it. Hashes and keys use **JetBrains Mono**. All tokens
live in `src/index.css`, and dark mode overrides the same CSS variables.

## Structure

```
src/
  api/         axios client and typed endpoints
  auth/        AuthContext, route guards, session timer
  components/
    ui/        Button, Field, Modal, Tabs, Dropdown, Badge, Accordion, …
    nav/       Navbar, Footer, Sidebar/Topbar (AppNav), PageHeader
    files/     Upload panel/modal, rename/delete/share/integrity modals
    marketing/ Hero visual, bento grid, steps, security model, bit-flip demo
  layouts/     PublicLayout, AuthLayout, AppLayout
  pages/       public/, auth/, app/
  lib/         formatting, constants, page copy (content.ts), CSV helpers
```

## Placeholders to replace

- `public/docs/synopsis.pdf`: replace with the real synopsis.
- Faculty mentor name and designation in `src/pages/public/AboutPage.tsx`.
- Team GitHub/LinkedIn/email links in `src/lib/constants.ts` (`TEAM`).
- `VITE_GITHUB_URL` and `VITE_CONTACT_EMAIL` in `.env`.
- Objectives and references in `src/lib/content.ts` (copy them from the synopsis).
