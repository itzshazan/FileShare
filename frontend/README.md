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

## Mock backend (no FastAPI needed yet)

`VITE_USE_MOCK=true` (the default in `.env`) plugs an in-browser mock into axios
(`src/api/mock/`). It implements every endpoint from spec §9 (auth, lockout,
files, shares, audit, notifications, contact) and stores its data in
`localStorage` (`ss.mockdb`).

- Demo login: `demo@secureshare.dev` / `SecureShare2026` (the login page has a one-click fill button).
- Other seeded users: `shivam.ojha@secureshare.dev` and `shivam@secureshare.dev`, same password.
- `tamper-demo.zip` is seeded as a tampered file. Downloading it shows the integrity-failure flow.
- To reset the demo data, run `localStorage.removeItem('ss.mockdb')` in the browser console.

## Real backend

The FastAPI backend lives in `../backend` (setup in `../backend/README.md`). Set `VITE_USE_MOCK=false` in `.env`
and start it on port 8000: requests to `/api` are proxied to `http://127.0.0.1:8000` (see `vite.config.ts`).
No page code changes are needed because every page goes through `src/api/endpoints.ts`. After
`python -m scripts.seed_demo` the same demo login works against the real backend.
The **Continue with Google** button appears on the login and register pages only when the backend reports Google sign-in
as configured (`GET /api/auth/providers`); the mock backend never offers it.

## Design

The colours and type follow getharvest.com: warm beige surfaces (`#FBF5F0`, `#F3EBE4`),
ink text (`#1D1E1C`), one orange accent (`#FA5D00`), pill buttons and 20 px cards.
Headings use **Besley**, Harvest's serif. Harvest's UI font (Muoto) is proprietary,
so **Figtree** stands in for it. Hashes and keys use **JetBrains Mono**. All tokens
live in `src/index.css`, and dark mode overrides the same CSS variables.

## Structure

```
src/
  api/         axios client, typed endpoints, mock backend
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
