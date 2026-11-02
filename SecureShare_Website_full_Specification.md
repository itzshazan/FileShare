# SecureShare: Complete Website Specification
### Secure File Sharing System Using Hybrid Encryption (DES-CBC · RSA · HMAC-SHA-256 · Argon2id)

**Team:** Shazan (2K24CSUN01301) · Shivam Ojha (2K25CSUL01009) · Shivam (2K25CSUL01005)
**Stack:** React + TypeScript (frontend) · Python + FastAPI (backend) · **Supabase** (PostgreSQL database + Storage for encrypted files)

This file describes the **whole website**: every page, section, tab and button, with the route or API call each one triggers. It also covers the backend API, the Supabase database and storage setup, environment variables, deployment and test checklists. Give it to your team (or an AI coding tool) as the single source of truth.

> The **cryptography code** (DES-CBC, HMAC, RSA key wrap, Argon2id, sharing and audit logic) is in the earlier **`Secure_File_Sharing_Build_Guide.md`**. This spec extends that backend with the extra endpoints a full website needs (§9) and moves storage to Supabase (§10–11).

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Architecture with Supabase](#2-architecture-with-supabase)
3. [Site Map and Complete Route Table](#3-site-map-and-complete-route-table)
4. [Global Layouts: Navbar, Footer, App Shell](#4-global-layouts)
5. [Public Pages (every section and button)](#5-public-pages)
6. [Authentication Pages](#6-authentication-pages)
7. [App Pages (logged-in area, with tabs)](#7-app-pages)
8. [Modals, Toasts and Global UI Behaviour](#8-modals-toasts-and-global-ui-behaviour)
9. [Backend API Specification](#9-backend-api-specification)
10. [Supabase Database (schema + security)](#10-supabase-database)
11. [Supabase Storage (encrypted files)](#11-supabase-storage)
12. [Environment Variables](#12-environment-variables)
13. [Folder Structure](#13-folder-structure)
14. [Design System](#14-design-system)
15. [Deployment (Vercel + Render + Supabase)](#15-deployment)
16. [Security Checklist](#16-security-checklist)
17. [Testing Checklist (every button)](#17-testing-checklist)
18. [Build Order and Team Split](#18-build-order-and-team-split)

---

## 1. Product Overview

**Name:** SecureShare
**Tagline:** *Share files. Not secrets.*
**One-liner:** A web app where every file is encrypted with DES-CBC before storage, its keys are protected with RSA-2048, every download is checked for tampering with HMAC-SHA-256, and every security event is logged.

### User types

| Role | Who | Can do |
|---|---|---|
| Visitor | Not logged in | View public pages, contact form, register, log in |
| User (owner) | Logged in, uploaded a file | Upload, download, rename, delete, share, revoke, see encryption info and activity for own files |
| User (recipient) | Logged in, file shared with them | View/download (by permission) until expiry or revocation, remove the share from their list |

There is **no admin panel** in the base scope. An optional admin area is listed in §7.12.

### Key decisions

| Decision | Choice | Why |
|---|---|---|
| Database | Supabase Postgres | Hosted PostgreSQL, free tier, dashboard + SQL editor |
| File storage | Supabase Storage, **private** bucket | Stores **only ciphertext** |
| Authentication | **Our own FastAPI auth (Argon2id + JWT)**, *not* Supabase Auth | The synopsis requires Argon2id. Supabase Auth manages password hashing itself, so we keep control in FastAPI. |
| Frontend ↔ Supabase | **Never directly**. All traffic goes through FastAPI. | Encryption/decryption happens in the backend. The Supabase secret key must never reach the browser. |
| Frontend libraries | React Router, TanStack Query, React Hook Form + Zod, Tailwind CSS, lucide-react icons, sonner toasts | Standard professional stack |

---

## 2. Architecture with Supabase

```mermaid
flowchart LR
    B["Browser<br/>React SPA (Vercel)"] -- "HTTPS /api/*" --> V["Vercel rewrite"]
    V -- HTTPS --> API["FastAPI (Render)<br/>Auth · Authz · DES-CBC · HMAC · RSA · Audit"]
    API -- "SQL over TLS<br/>Session pooler :5432" --> DB[("Supabase Postgres<br/>users · files · shares · audit_logs<br/>notifications · contact_messages")]
    API -- "HTTPS + secret key" --> ST[("Supabase Storage<br/>private bucket: encrypted-files<br/>ciphertext only")]
    API --- K["RSA private key<br/>(Render Secret File, passphrase-encrypted)"]
```

**Rules**
1. The browser only knows `/api/...`. It never sees Supabase URLs or keys.
2. FastAPI connects to Postgres with the **Session pooler** connection string. Supabase recommends it for persistent servers on IPv4 networks; the direct connection is IPv6 unless you buy the IPv4 add-on. (Supabase docs: *Connect to your database*.)
3. FastAPI calls Storage with a **secret key** (`sb_secret_...`). Supabase is replacing the legacy `anon`/`service_role` keys with publishable (`sb_publishable_xxx`) and secret (`sb_secret_xxx`) keys, and the legacy keys are deprecated by the end of 2026.
4. The RSA private key lives **outside** Supabase. A database leak alone never exposes file keys.

---

## 3. Site Map and Complete Route Table

```mermaid
flowchart TD
    subgraph Public["Public site: Navbar + Footer"]
        H["/"] --- F["/features"] --- HW["/how-it-works"] --- AB["/about"] --- FAQ["/faq"] --- C["/contact"] --- P["/privacy"] --- T["/terms"]
    end
    subgraph Auth["Auth: minimal header"]
        L["/login"] --- R["/register"] --- FP["/forgot-password*"] --- RP["/reset-password*"]
    end
    subgraph App["App: Topbar + Sidebar (protected)"]
        D["/app/dashboard"]
        FL["/app/files/:tab<br/>mine · shared-with-me · shared-by-me"]
        FD["/app/files/:fileId/:tab<br/>overview · sharing · encryption · activity"]
        UP["/app/upload"]
        AC["/app/activity/:tab<br/>all · sign-ins · files · alerts"]
        N["/app/notifications/:tab<br/>all · unread"]
        S["/app/settings/:tab<br/>profile · security · preferences · danger"]
        HP["/app/help"]
    end
    NF["* → 404"]
```
`*` = optional (needs an email service, see §6.3).

### 3.1 Route table

| # | Path | Page | Layout | Access | Page title (`document.title`) |
|---|---|---|---|---|---|
| 1 | `/` | Home | Public | Everyone | SecureShare · Encrypted file sharing |
| 2 | `/features` | Features | Public | Everyone | Features · SecureShare |
| 3 | `/how-it-works` | How It Works (tabs) | Public | Everyone | How It Works · SecureShare |
| 4 | `/about` | About & Team | Public | Everyone | About · SecureShare |
| 5 | `/faq` | FAQ (tabs) | Public | Everyone | FAQ · SecureShare |
| 6 | `/contact` | Contact | Public | Everyone | Contact · SecureShare |
| 7 | `/privacy` | Privacy Policy | Public | Everyone | Privacy Policy · SecureShare |
| 8 | `/terms` | Terms of Use | Public | Everyone | Terms of Use · SecureShare |
| 9 | `/login` | Log in | Auth | Guests only* | Log in · SecureShare |
| 10 | `/register` | Create account | Auth | Guests only* | Create account · SecureShare |
| 11 | `/forgot-password` | Forgot password (optional) | Auth | Guests only* | Reset password · SecureShare |
| 12 | `/reset-password?token=` | Set new password (optional) | Auth | Guests only* | Set new password · SecureShare |
| 13 | `/app` | → redirect to `/app/dashboard` | | Logged in | |
| 14 | `/app/dashboard` | Dashboard | App | Logged in | Dashboard · SecureShare |
| 15 | `/app/files` | → redirect to `/app/files/mine` | | Logged in | |
| 16 | `/app/files/mine` | Files: My files tab | App | Logged in | My files · SecureShare |
| 17 | `/app/files/shared-with-me` | Files: Shared with me tab | App | Logged in | Shared with me · SecureShare |
| 18 | `/app/files/shared-by-me` | Files: Shared by me tab | App | Logged in | Shared by me · SecureShare |
| 19 | `/app/files/:fileId` | → redirect to `/app/files/:fileId/overview` | | Logged in | |
| 20 | `/app/files/:fileId/overview` | File details: Overview | App | Owner or recipient | `<file name>` · SecureShare |
| 21 | `/app/files/:fileId/sharing` | File details: Sharing | App | Owner only | |
| 22 | `/app/files/:fileId/encryption` | File details: Encryption | App | Owner only | |
| 23 | `/app/files/:fileId/activity` | File details: Activity | App | Owner only | |
| 24 | `/app/upload` | Upload page (same as modal) | App | Logged in | Upload · SecureShare |
| 25 | `/app/activity/:tab` | Activity log (all, sign-ins, files, alerts) | App | Logged in | Activity · SecureShare |
| 26 | `/app/notifications/:tab` | Notifications (all, unread) | App | Logged in | Notifications · SecureShare |
| 27 | `/app/settings/:tab` | Settings (profile, security, preferences, danger) | App | Logged in | Settings · SecureShare |
| 28 | `/app/help` | Help center | App | Logged in | Help · SecureShare |
| 29 | `*` | 404 Not Found | Public | Everyone | Page not found · SecureShare |

\* **Guests only:** if a logged-in user opens `/login` or `/register`, redirect to `/app/dashboard`.
**Protected:** if a guest opens any `/app/*` URL, redirect to `/login?next=<original path>`. After login, go to `next`.
**Tab routes:** an unknown tab (e.g. `/app/settings/xyz`) redirects to the first tab. Owner-only tabs opened by a recipient redirect to `/overview`.

### 3.2 React Router skeleton

```tsx
<Routes>
  <Route element={<PublicLayout />}>              {/* Navbar + Footer */}
    <Route index element={<HomePage />} />
    <Route path="features" element={<FeaturesPage />} />
    <Route path="how-it-works" element={<HowItWorksPage />} />
    <Route path="about" element={<AboutPage />} />
    <Route path="faq" element={<FaqPage />} />
    <Route path="contact" element={<ContactPage />} />
    <Route path="privacy" element={<PrivacyPage />} />
    <Route path="terms" element={<TermsPage />} />
    <Route path="*" element={<NotFoundPage />} />
  </Route>

  <Route element={<GuestOnly><AuthLayout /></GuestOnly>}>
    <Route path="login" element={<LoginPage />} />
    <Route path="register" element={<RegisterPage />} />
    <Route path="forgot-password" element={<ForgotPasswordPage />} />
    <Route path="reset-password" element={<ResetPasswordPage />} />
  </Route>

  <Route path="app" element={<RequireAuth><AppLayout /></RequireAuth>}>  {/* Topbar + Sidebar */}
    <Route index element={<Navigate to="dashboard" replace />} />
    <Route path="dashboard" element={<DashboardPage />} />
    <Route path="files" element={<Navigate to="mine" replace />} />
    <Route path="files/:tab" element={<FilesPage />} />          {/* mine | shared-with-me | shared-by-me */}
    <Route path="files/:fileId/:tab?" element={<FileDetailsPage />} />
    <Route path="upload" element={<UploadPage />} />
    <Route path="activity/:tab?" element={<ActivityPage />} />
    <Route path="notifications/:tab?" element={<NotificationsPage />} />
    <Route path="settings/:tab?" element={<SettingsPage />} />
    <Route path="help" element={<HelpPage />} />
  </Route>
</Routes>
```
> **Route clash:** `files/:tab` and `files/:fileId/:tab?` overlap for single-segment paths. Inside `FilesPage`, check whether the param is one of `mine | shared-with-me | shared-by-me`. If not, render `FileDetailsPage`. Alternatively, use the explicit paths `files/mine`, `files/shared-with-me` and `files/shared-by-me` as three separate routes before `files/:fileId/:tab?`, which is simpler.

---

## 4. Global Layouts

### 4.1 Public Navbar (on every public page)

Sticky top bar, white background with a bottom border on scroll. Height 64 px.

| Element | Position | Type | Action / Route |
|---|---|---|---|
| Logo (shield-lock icon + "SecureShare") | Left | Link | `/` |
| Features | Centre | NavLink | `/features` |
| How It Works | Centre | NavLink | `/how-it-works` |
| About | Centre | NavLink | `/about` |
| FAQ | Centre | NavLink | `/faq` |
| Contact | Centre | NavLink | `/contact` |
| **Log in** | Right | Ghost button | `/login` *(guest)* |
| **Get started** | Right | Primary button | `/register` *(guest)* |
| **Go to dashboard** | Right | Primary button | `/app/dashboard` *(logged in; replaces both buttons above)* |
| Hamburger ☰ | Right, < 768 px | Icon button | Opens mobile drawer with all links above. The drawer closes on link click, on Esc, or on tapping outside. |

Active link: bold + 2 px underline in the primary colour (`NavLink` `active` class).

### 4.2 Footer (on every public page; compact version in the app)

**Full footer (public pages):** dark navy background, 4 link columns + brand column, then a bottom bar.

| Column | Items (all are links) |
|---|---|
| **Brand** | Logo → `/` · Tagline "Share files. Not secrets." · Badges: `DES-CBC` `RSA-2048` `HMAC-SHA-256` `Argon2id` `TLS` (static) |
| **Product** | Features → `/features` · How it works → `/how-it-works` · Security model → `/how-it-works#security-model` (hash scroll) · FAQ → `/faq` |
| **Project** | About → `/about` · Team → `/about#team` · Synopsis (PDF) → `/docs/synopsis.pdf` (new tab, from `public/docs/`) · GitHub repository → your repo URL (new tab, `rel="noopener noreferrer"`) |
| **Account** | Log in → `/login` · Create account → `/register` · Dashboard → `/app/dashboard` |
| **Legal & Contact** | Privacy Policy → `/privacy` · Terms of Use → `/terms` · Contact us → `/contact` · Email link `mailto:<team email>` |

**Bottom bar:** `© 2026 SecureShare · Network Security Project, Manav Rachna University, Faridabad` (left) · `Built with React, FastAPI & Supabase` (right) · **Back to top ↑** button → `window.scrollTo({top:0, behavior:'smooth'})`.

**Compact footer (inside the app, under page content):** `© 2026 SecureShare` · Privacy → `/privacy` · Terms → `/terms` · Help → `/app/help` · Version `v1.0.0`.

### 4.3 App Shell (all `/app/*` pages)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Topbar: [☰] Logo   [ 🔍 Search files…        ]   [+ Upload] [🔔3] [Avatar▾] │
├──────────────┬─────────────────────────────────────────────────────────────┤
│ Sidebar      │ Breadcrumb: Files / report.pdf                              │
│  Dashboard   │ Page header: Title · subtitle · page actions                │
│  My files    │ ─ Tabs (when the page has tabs) ─                           │
│  Shared w/ me│                                                             │
│  Shared by me│   Page content                                              │
│  Activity    │                                                             │
│  Notifs (3)  │                                                             │
│  Settings    │                                                             │
│  Help        │                                                             │
│ ──────────── │                                                             │
│ Storage bar  │                                                             │
│ 12 / 500 MB  │                                                             │
│ [Log out]    │ Compact footer                                              │
└──────────────┴─────────────────────────────────────────────────────────────┘
```

#### Topbar

| Element | Action / Route / API |
|---|---|
| ☰ (below 1024 px) | Toggles sidebar drawer |
| Logo | `/app/dashboard` |
| Search box | Enter navigates to `/app/files/mine?q=<text>`. Esc clears the box. Keyboard shortcut `/` focuses it. |
| **+ Upload** (primary) | Opens the **Upload modal** (§8.1). Shortcut `U`. |
| 🔔 Bell + unread badge | Opens a dropdown with the 5 latest notifications (`GET /api/notifications?limit=5`). The badge comes from `GET /api/notifications/unread-count`, polled every 60 s and refreshed on window focus. |
| ↳ Notification item | Marks it read (`POST /api/notifications/{id}/read`), then navigates to its `link` |
| ↳ **Mark all as read** | `POST /api/notifications/read-all` |
| ↳ **View all** | `/app/notifications/all` |
| Avatar (initials) ▾ | Opens the user menu |
| ↳ Name + email (header) | Not clickable |
| ↳ Profile | `/app/settings/profile` |
| ↳ Security | `/app/settings/security` |
| ↳ Activity log | `/app/activity/all` |
| ↳ Help | `/app/help` |
| ↳ Public site | `/` |
| ↳ **Log out** | `POST /api/auth/logout` (logs the event), clear the token and query cache, then go to `/login?reason=logged_out` |

#### Sidebar

| Item | Icon (lucide) | Route | Badge |
|---|---|---|---|
| Dashboard | `LayoutDashboard` | `/app/dashboard` | |
| My files | `Folder` | `/app/files/mine` | count of own files |
| Shared with me | `Inbox` | `/app/files/shared-with-me` | count of active incoming shares |
| Shared by me | `Share2` | `/app/files/shared-by-me` | |
| Activity log | `ShieldCheck` | `/app/activity/all` | red dot if alerts in the last 24 h |
| Notifications | `Bell` | `/app/notifications/all` | unread count |
| Settings | `Settings` | `/app/settings/profile` | |
| Help | `LifeBuoy` | `/app/help` | |
| **Storage usage bar** | | Clicking it goes to `/app/files/mine?sort=size&order=desc` | "12.4 MB of 500 MB" |
| **Log out** | `LogOut` | Same as the avatar menu Log out | |

On mobile the sidebar becomes a slide-in drawer.

---

## 5. Public Pages

Notation used below: **Section** blocks are listed top-to-bottom. "→" means navigate. `API` means a backend call.

### 5.1 Home `/`

| # | Section | Content | Buttons / Links |
|---|---|---|---|
| 1 | **Hero** | Eyebrow badge: "Network Security Project · 2026". H1: **"Share files. Not secrets."** Subtitle: "Every file is encrypted with DES-CBC, its key locked with RSA-2048, and every download verified with HMAC-SHA-256." Right side: an illustration of a file → lock → cloud, or an animated encryption flow. | **Get started free** → `/register` (or **Open dashboard** → `/app/dashboard` when logged in) · **See how it works** → `/how-it-works` |
| 2 | **Trust strip** | 5 small cards: `DES-CBC encryption` · `RSA-2048 key protection` · `HMAC-SHA-256 integrity` · `Argon2id passwords` · `TLS everywhere` | Each card → `/how-it-works#<anchor>` (`#encryption`, `#key-protection`, `#integrity`, `#passwords`, `#transport`) |
| 3 | **Features grid** (6 cards, icon + title + 2 lines) | Encrypted at rest · Controlled sharing · Tamper detection · Expiring access · Full audit trail · Upgradeable crypto | Each card has **Learn more →** → `/features#encryption`, `#sharing`, `#integrity`, `#expiry`, `#audit`, `#upgradeable` |
| 4 | **How it works (4 steps)** | 1 Upload → 2 Encrypt (DES key + IV generated, RSA wraps the key) → 3 Share (pick a user, permission, expiry) → 4 Verify & download (HMAC checked first) | **Explore the full flow** → `/how-it-works` |
| 5 | **Security model highlight** | Two columns: "What an attacker sees" (random ciphertext, wrapped keys, Argon2 hashes) vs "What you see" (your files) | **Read the security model** → `/how-it-works#security-model` |
| 6 | **Use cases** (3 cards) | Students sharing project files · Faculty distributing confidential material · Small teams exchanging documents | No buttons |
| 7 | **Tech stack strip** | Logos/labels: React, TypeScript, FastAPI, Python, Supabase, PostgreSQL | Each → official site (new tab) *(optional)* |
| 8 | **Team preview** | 3 avatars + names + roles | **Meet the team** → `/about#team` |
| 9 | **FAQ preview** | 4 accordion items (What is hybrid encryption? Is DES secure? Can the server read my files? What happens when a share expires?) | Each item expands in place · **View all FAQs** → `/faq` |
| 10 | **Final CTA band** | "Start sharing securely in under a minute." | **Create your account** → `/register` · **Contact us** → `/contact` |
| 11 | Footer | §4.2 | |

### 5.2 Features `/features`

| # | Section (anchor id) | Content | Buttons |
|---|---|---|---|
| 1 | Page hero | H1 "Everything you need to share files safely" + subtitle | **Get started** → `/register` |
| 2 | Sticky in-page nav | Pills: Encryption · Sharing · Integrity · Expiry · Audit · Accounts · Upgradeable | Each pill scrolls to its anchor; the active pill is highlighted while scrolling (IntersectionObserver) |
| 3 | `#encryption` | DES-CBC, a new random key + IV per file, PKCS#7 padding, plaintext never stored | **How encryption works** → `/how-it-works?tab=upload` (opens that tab) |
| 4 | `#sharing` | Share with registered users, *View* vs *Download* permission, only the owner can share | |
| 5 | `#integrity` | Encrypt-then-MAC with HMAC-SHA-256, SHA-256 fingerprint, tampered files are rejected | **See the integrity check** → `/how-it-works?tab=integrity` |
| 6 | `#expiry` | Optional expiry date/time, instant revocation | |
| 7 | `#audit` | 13+ event types, alerts for failed logins, denied access, integrity failures | |
| 8 | `#accounts` | Argon2id, lockout after 5 failed attempts, 30-minute sessions | |
| 9 | `#upgradeable` | Cipher-suite layer, DES → AES-256 in one config change | |
| 10 | **Comparison table** | Rows: Encrypted at rest, Per-file keys, Tamper detection, Expiring shares, Audit log. Columns: *Typical file upload site* ✗/✓ vs *SecureShare* ✓ | |
| 11 | CTA band | | **Create account** → `/register` |

### 5.3 How It Works `/how-it-works` (tabbed page)

Tabs are synced with `?tab=` in the URL so links can open a specific tab.

| Tab (query value) | Content | Buttons |
|---|---|---|
| **Upload flow** (`upload`, default) | Step diagram: file → SHA-256 fingerprint → random DES key (8 B) + HMAC key (32 B) + IV (8 B) → DES-CBC encrypt → HMAC tag over IV‖ciphertext → RSA-OAEP wraps keys → ciphertext to Supabase Storage, metadata to Postgres | **Next: Download flow →** switches tab |
| **Download flow** (`download`) | Permission check → unwrap keys with RSA private key → verify HMAC **before** decrypting → DES-CBC decrypt → compare SHA-256 → send | ← Prev / Next → |
| **Key management** (`keys`) | Key hierarchy diagram, table of every key (size, where stored, lifetime) | ← Prev / Next → |
| **Integrity check** (`integrity`) | Interactive demo: a hex string of "ciphertext". Clicking **Flip a bit** changes one byte, and the status turns red ("HMAC mismatch: download blocked"). Pure frontend animation, no API. | **Flip a bit** · **Reset** |
| **DES explained** (`des`) | 64-bit block, 16 Feistel rounds, 56-bit key, S-boxes, a CBC-mode diagram | ← Prev |

Below the tabs, always visible:

| Section (anchor) | Content |
|---|---|
| `#security-model` | Threat table: stolen database / stolen storage / network sniffing / tampering / brute force, and the mitigation for each |
| `#encryption` `#key-protection` `#integrity` `#passwords` `#transport` | Short explainer blocks (targets for the Home trust strip) |
| `#limitations` | Honest note: DES has a 56-bit key and is used for academic purposes; the design upgrades to AES-256; this is server-side encryption, not end-to-end |
| CTA | **Try it yourself** → `/register` |

### 5.4 About `/about`

| # | Section (anchor) | Content | Buttons |
|---|---|---|---|
| 1 | Hero | "A Network Security project by three B.Tech students" | |
| 2 | `#project` | Problem statement and introduction (from synopsis §2–3), in 2 short paragraphs | **Download synopsis (PDF)** → `/docs/synopsis.pdf` (new tab) |
| 3 | `#objectives` | The 8 objectives from the synopsis as a numbered checklist with icons | |
| 4 | `#team` | 3 cards: photo/initials, name, roll no., role (e.g. "Crypto & backend", "Auth, sharing & database", "Frontend & testing") | Per card: GitHub icon → profile (new tab) · LinkedIn icon → profile (new tab) · Email icon → `mailto:` |
| 5 | `#mentor` | Faculty guide card (name, designation, department) | |
| 6 | `#tech` | Tech stack table (from the synopsis) | |
| 7 | `#timeline` | Vertical timeline: Requirement analysis → Design → Auth → Encryption → Sharing → Audit → Testing → Report | |
| 8 | `#references` | Numbered reference list [1]–[14] from the synopsis | DOI links open in a new tab |
| 9 | CTA | | **Contact the team** → `/contact` |

### 5.5 FAQ `/faq`

| Element | Behaviour |
|---|---|
| Search box | Filters questions client-side as you type; shows "No results. Contact us" with a link to `/contact` |
| **Tabs:** General · Security · Sharing · Account (`?tab=`) | Each tab shows an accordion list |
| Accordion item | Click or Enter toggles; only one open at a time; copy-link icon copies `/faq?tab=security#q-is-des-secure` |
| Bottom card "Still have questions?" | **Contact us** → `/contact` |

Suggested questions:
- **General:** What is SecureShare? · Who built it? · Is it free?
- **Security:** What is hybrid encryption? · Why DES, and is it secure? · Can the server read my files? · What happens if someone edits my stored file? · How are passwords stored?
- **Sharing:** Who can I share with? · What is the difference between View and Download? · How do expiry and revoke work? · Can a recipient re-share?
- **Account:** I'm locked out. · How do I change my password? · How do I delete my account?

### 5.6 Contact `/contact`

| Section | Content |
|---|---|
| Left: form | Full name\* · Email\* · Subject\* (select: General question / Bug report / Project feedback / Other) · Message\* (20–2000 chars, live counter) · ☐ "I agree to the Privacy Policy" (link → `/privacy`, required) · hidden honeypot field `website` (must stay empty) |
| Right: info cards | Email (mailto) · University address · GitHub repo link · Response time "within 2 working days" |

| Button | Action |
|---|---|
| **Send message** | Validate with Zod, then `POST /api/contact`. Shows a spinner while sending. On success: toast "Message sent" and the form resets. On 429: "Too many messages, try later". On 422: field errors. |

### 5.7 Privacy `/privacy` and Terms `/terms`

Layout: left sticky table of contents (anchors), right content, "Last updated: <date>" at the top. A **Print** button calls `window.print()`.

- **Privacy outline:** What we collect (name, email, files *encrypted*, IP + user-agent in audit logs) · How files are protected · Where data is stored (Supabase, region) · Retention (deleted files are crypto-shredded) · Your rights (export the activity log, delete your account) · Contact.
- **Terms outline:** Academic project disclaimer · Acceptable use (no illegal content, no malware) · Size limits · No warranty · Account termination · Contact.

### 5.8 404 `*`

Illustration plus "Page not found". Buttons: **Go home** → `/` · **Go to dashboard** → `/app/dashboard` (only when logged in) · **Contact support** → `/contact`.

---

## 6. Authentication Pages

**AuthLayout:** a centred card on a soft gradient. A minimal header (logo → `/`) and a single footer line (Privacy · Terms).

### 6.1 Log in `/login`

| Field | Rules |
|---|---|
| Email | required, valid email |
| Password | required; eye icon toggles show/hide |

Banners at the top of the card, driven by query params:
- `?reason=expired` → "Your session expired. Please log in again."
- `?reason=logged_out` → "You have been logged out."
- `?registered=1` → "Account created. Please log in." (only if auto-login is off)

| Button / Link | Action |
|---|---|
| **Log in** (primary, full width) | `POST /api/auth/login`. **200:** store the token and go to `next` or `/app/dashboard`. **401:** "Invalid email or password". **423:** "Account locked for 15 minutes" with a countdown. **422:** field errors. Disabled while submitting. |
| Forgot password? | `/forgot-password` (hide if the optional feature is not built) |
| Create an account | `/register` |
| ← Back to home | `/` |

### 6.2 Create account `/register`

| Field | Rules |
|---|---|
| Full name | 2–120 chars |
| Email | valid, unique (409 → "Email already registered") |
| Password | ≥ 10 chars, letters + digits. Show a live **strength meter** and a rules checklist (✓ 10+ chars · ✓ a letter · ✓ a number · ✓ not your email) |
| Confirm password | must match |
| ☐ I agree to the Terms and Privacy Policy | required; the words link to `/terms` and `/privacy` (new tab) |

| Button / Link | Action |
|---|---|
| **Create account** | `POST /api/auth/register`, then automatically `POST /api/auth/login`, then `/app/dashboard` with a welcome toast and the onboarding card shown |
| Already have an account? Log in | `/login` |

### 6.3 Forgot / reset password (optional; needs an email service such as Resend)

| Page | Elements | Action |
|---|---|---|
| `/forgot-password` | Email field · **Send reset link** · ← Back to log in (`/login`) | `POST /api/auth/forgot-password` always shows "If an account exists, a link was sent" (no account enumeration) |
| `/reset-password?token=…` | New password + confirm · **Set new password** | `POST /api/auth/reset-password` → `/login?reason=password_reset`. Invalid or expired token → error card with **Request a new link** → `/forgot-password` |

Backend: store `sha256(token)` in `password_reset_tokens` with a 30-minute expiry, single use. Log `PASSWORD_RESET`.

---

## 7. App Pages

Every app page has: a breadcrumb, a page header (title + subtitle + actions), tabs where listed, and **loading** (skeleton), **empty** (illustration + CTA) and **error** (message + **Retry**) states.

### 7.1 Dashboard `/app/dashboard`

| # | Section | Content | Buttons / Links |
|---|---|---|---|
| 1 | Header | "Good evening, Shazan 👋" (greeting by time of day) · "Last login: 27 Oct 2026, 12:10 from 103.x.x.x" | **+ Upload file** → Upload modal |
| 2 | **Onboarding card** (only for new users with 0 files; dismissible) | Checklist: ☐ Upload your first file ☐ Share it with a teammate ☐ View its encryption details ☐ Check your activity log | Each item links to its action · **Dismiss** (stored in localStorage) |
| 3 | **Stat cards** (4) | My files (count) · Storage used (MB + % bar of quota) · Shared by me (active shares) · Shared with me (active) | Cards → `/app/files/mine`, `/app/files/mine?sort=size&order=desc`, `/app/files/shared-by-me`, `/app/files/shared-with-me` |
| 4 | **Recent files** (latest 5 own files) | Table: name, size, uploaded, shares count | Row click → `/app/files/:id/overview` · Row **Download** icon → download · **View all** → `/app/files/mine` |
| 5 | **Recently shared with you** (latest 5) | Name, owner, permission badge, expiry | Row click → file overview · **View all** → `/app/files/shared-with-me` |
| 6 | **Security alerts (last 7 days)** | Count cards: Failed logins · Access denied on your files · Expired-access attempts · Integrity failures (red if > 0) | Each → `/app/activity/alerts?type=<ACTION>` · **View activity log** → `/app/activity/all` |
| 7 | **Account security** card | ✓ Password hashed with Argon2id · ✓ Session expires in N min · Last password change date | **Change password** → `/app/settings/security` |

Data: `GET /api/dashboard/summary` (one call, §9.4).

### 7.2 Files `/app/files/:tab` (tabbed page)

**Tabs** (each tab is its own URL; the count is shown in a pill):

| Tab | Route | Data |
|---|---|---|
| My files | `/app/files/mine` | `GET /api/files?q=&type=&sort=&order=&page=` |
| Shared with me | `/app/files/shared-with-me` | `GET /api/files/shared-with-me?q=&page=` |
| Shared by me | `/app/files/shared-by-me` | `GET /api/shares/outgoing?status=&page=` |

**Toolbar (all tabs):** Search (debounced 300 ms, synced to `?q=`) · Filter "Type" (All / PDF / Images / Documents / Spreadsheets / Archives / Text; *My files* only) · Sort (Newest, Oldest, Name A–Z, Size; synced to `?sort=&order=`) · View toggle (List / Grid; saved in localStorage) · **+ Upload** (*My files* only) → Upload modal.

#### Tab: My files, table columns and actions

| Column | Notes |
|---|---|
| ☐ (select) | Enables bulk actions: **Download selected** (sequential downloads) and **Delete selected** (confirm modal) |
| Name + file-type icon | Click → `/app/files/:id/overview` |
| Size | Human readable |
| Uploaded | Relative time ("2 h ago"), exact time in a tooltip |
| Shared with | Avatar stack (max 3, "+2") or "Private" |
| Actions ⋮ | Menu below |

**Row menu ⋮ (owner):**

| Item | Action |
|---|---|
| Open | `/app/files/:id/overview` |
| Download | `GET /api/files/:id/download` (blob → save). On 422, show the "Integrity check failed" modal. |
| Share | `/app/files/:id/sharing` |
| Rename | Rename modal → `PATCH /api/files/:id` |
| Encryption details | `/app/files/:id/encryption` |
| Activity | `/app/files/:id/activity` |
| Delete | Confirm modal ("This permanently destroys the file and its keys") → `DELETE /api/files/:id` → toast and list refresh |

**Empty state:** "No files yet. Upload your first file and it will be encrypted automatically." **Upload a file** → Upload modal.

#### Tab: Shared with me

Columns: Name · Owner (email) · Permission badge (`View` / `Download`) · Expires (or "Never"; amber when < 24 h) · Shared on · Actions.

| Row action | Action |
|---|---|
| Open | `/app/files/:id/overview` |
| Download *(only for the `download` permission)* | download API |
| Remove from my list | Confirm → `DELETE /api/shares/:shareId` (allowed for the recipient) → toast |

Empty state: "Nothing shared with you yet." (no button)

#### Tab: Shared by me

Columns: File (link) · Recipient · Permission · Expires · Status badge (`Active` green / `Expired` grey / `Revoked` red) · Shared on · Actions. Filter chips: All · Active · Expired · Revoked (`?status=`).

| Row action | Action |
|---|---|
| Edit | Edit-share modal (permission, expiry) → `PATCH /api/shares/:id` |
| Revoke | Confirm → `DELETE /api/shares/:id` → status becomes Revoked |
| Re-activate *(revoked/expired rows)* | Opens the Edit modal and saves with `revoked=false` and a new expiry |
| Open file | `/app/files/:fileId/sharing` |

Empty state: "You haven't shared any files." **Go to My files** → `/app/files/mine`.

**Pagination (all tabs):** 20 per page, `?page=`, with Prev / Next and page numbers.

### 7.3 File details `/app/files/:fileId/:tab` (tabbed page)

**Header (all tabs):**
- Breadcrumb: `Files` (→ `/app/files/mine`, or `/app/files/shared-with-me` for recipients) / `<file name>`
- File-type icon, name, size, "Uploaded by <owner> · <date>", access badge (`Owner` / `Can download` / `View only`, and "Expires in 2 days" if set)

| Header button | Visible to | Action |
|---|---|---|
| **Download** | Owner, download recipients | download API. While running, the button shows "Decrypting & verifying…". |
| **Share** | Owner | Switches to the Sharing tab |
| Rename | Owner | Rename modal → `PATCH /api/files/:id` |
| Delete | Owner | Confirm modal (type the file name to confirm) → `DELETE` → `/app/files/mine` + toast |
| Remove from my list | Recipient | `DELETE /api/shares/:shareId` → `/app/files/shared-with-me` |

**Tabs:**

| Tab | Route | Visible to | Content | Buttons |
|---|---|---|---|---|
| **Overview** | `…/overview` | Everyone with access | Details list: name, type, size, uploaded, owner, your permission, expiry. **SHA-256 fingerprint** with a copy button. "Integrity: verified on every download" info box. | Copy fingerprint (clipboard + toast) |
| **Sharing** | `…/sharing` | Owner | **Add people** form: recipient email (autocomplete is optional; any registered email works) · Permission select (Can download / View only) · Expiry (Never / 1 hour / 1 day / 7 days / 30 days / Custom date-time) · **Share** → `POST /api/files/:id/shares` (404 → "No registered user with that email"). Below it, the **People with access** list: owner row (fixed) plus each share with permission dropdown (inline `PATCH`), expiry, status and a **Revoke** button. | Share · inline permission change · Edit expiry · Revoke |
| **Encryption** | `…/encryption` | Owner | Cards: Cipher suite (`DES-CBC-HMAC-SHA256`) · IV (hex) · HMAC tag (hex) · Wrapped key size (256 B) · Key ID · Ciphertext size vs plaintext size (padding explained) · Storage location ("Supabase Storage · private bucket"). A "Keys are never shown" note. | Copy IV · Copy tag · **How does this work?** → `/how-it-works?tab=upload` |
| **Activity** | `…/activity` | Owner | Timeline of this file's audit events (upload, shares, downloads by whom, denied, expired, integrity failures), newest first, from `GET /api/files/:id/activity` | **Export CSV** (client side) · **Load more** |

Error states: **404** → "File not found or you don't have access", with **Back to files**. **403 expired** → "Your access to this file expired on <date>. Ask the owner to share it again."

### 7.4 Upload `/app/upload` (page version of the modal)

Same component as the Upload modal (§8.1), rendered full-page. Useful for direct links from the onboarding card.

### 7.5 Activity log `/app/activity/:tab` (tabbed page)

| Tab | Route | Shows |
|---|---|---|
| All | `/app/activity/all` | Every event by you or on your files |
| Sign-ins | `/app/activity/sign-ins` | LOGIN_SUCCESS, LOGIN_FAILED, ACCOUNT_LOCKED, LOGOUT, PASSWORD_CHANGED |
| File activity | `/app/activity/files` | FILE_UPLOAD, FILE_DOWNLOAD, FILE_RENAME, FILE_DELETE, FILE_SHARE, SHARE_UPDATE, SHARE_REVOKE |
| Alerts | `/app/activity/alerts` | LOGIN_FAILED, ACCOUNT_LOCKED, ACCESS_DENIED, ACCESS_EXPIRED, INTEGRITY_FAILURE, FILE_UPLOAD_REJECTED |

**Toolbar:** Date range (Today / 7 days / 30 days / All; `?range=`) · Event type select (`?type=`) · **Export CSV** (downloads the current filtered rows; client side) · **Refresh**.

**Table:** Time · Event (coloured badge: green success / red failure) · Actor (you / other user email) · File (link → file activity tab, if still present) · IP · Device (parsed user-agent, e.g. "Chrome on Windows") · Details (expand ▸ shows the JSON).

Pagination: 50 per page, **Load more**.

### 7.6 Notifications `/app/notifications/:tab`

Tabs: **All** · **Unread**. List items: icon by type, text ("Shivam shared *report.pdf* with you · Can download"), time, unread dot.

| Element | Action |
|---|---|
| Item click | `POST /api/notifications/:id/read`, then navigate to `link` |
| **Mark all as read** | `POST /api/notifications/read-all` |
| ⋮ → Mark as unread | `POST /api/notifications/:id/unread` *(optional)* |

Notification types created by the backend:

| Type | Sent to | When | Link |
|---|---|---|---|
| `SHARE_RECEIVED` | Recipient | A file is shared with them | `/app/files/:id/overview` |
| `SHARE_UPDATED` | Recipient | Permission or expiry changed | `/app/files/:id/overview` |
| `SHARE_REVOKED` | Recipient | Access revoked | `/app/files/shared-with-me` |
| `FILE_DOWNLOADED` | Owner | A recipient downloaded their file | `/app/files/:id/activity` |
| `SECURITY_ALERT` | User | Account locked, or an integrity failure on their file | `/app/activity/alerts` |

### 7.7 Settings `/app/settings/:tab` (tabbed page)

| Tab | Route | Content | Buttons → API |
|---|---|---|---|
| **Profile** | `/app/settings/profile` | Avatar (initials, colour from the name) · Full name (editable) · Email (read-only, "Contact us to change") · Member since | **Save changes** → `PATCH /api/auth/me` (enabled only when the form is dirty) · **Cancel** resets the form |
| **Security** | `/app/settings/security` | **Change password** form: current, new (strength meter), confirm · Info: last login time + IP, failed attempts since last login, session expiry time · "Passwords are hashed with Argon2id" note | **Update password** → `POST /api/auth/change-password` → toast, then auto logout → `/login?reason=password_changed` · **View sign-in history** → `/app/activity/sign-ins` · **Log out** |
| **Preferences** | `/app/settings/preferences` | Theme (Light / Dark / System) · Date format (Relative / Absolute) · Default share expiry (Never / 1 day / 7 days) · Notifications: in-app toggle per type | Saved instantly to localStorage (theme, date format). Default expiry and notification toggles → `PATCH /api/auth/me` (`preferences` JSON) |
| **Danger zone** | `/app/settings/danger` | Red-bordered card: "Delete account permanently deletes all your files (crypto-shredded), shares and notifications. Audit entries are kept anonymised." | **Delete account** → modal (type `DELETE` + current password) → `DELETE /api/auth/me` → `/` + toast "Account deleted" |

### 7.8 Help `/app/help`

| Section | Content / Buttons |
|---|---|
| Search | Filters guide cards |
| Quick guides (cards) | "Upload a file" · "Share with expiry" · "Revoke access" · "Read the activity log" · "What does 'Integrity check failed' mean?". Each opens an inline accordion with steps and screenshots. |
| Links | **FAQ** → `/faq` · **How it works** → `/how-it-works` · **Contact support** → `/contact` |
| Keyboard shortcuts | `/` search · `U` upload · `G D` dashboard · `G F` files · `?` opens a shortcuts modal |

### 7.9 Global error pages inside the app

| Situation | UI |
|---|---|
| Any API 401 | Clear the token → `/login?reason=expired&next=<path>` |
| 403 | Inline card "You don't have permission for this action" |
| 404 | Inline "Not found" card with **Back** |
| 500 / network | Toast "Something went wrong" + **Retry** on the section |
| Offline (`navigator.onLine` false) | Yellow top banner "You are offline" |

### 7.10 Session timeout

The JWT expires after 30 minutes. Decode `exp` on the client. At **2 minutes before** expiry, show a modal: "Your session is about to expire". **Stay signed in** calls `POST /api/auth/refresh` *(optional endpoint)*; **Log out** logs out. When the token expires, log out automatically.

### 7.11 Responsive rules

| Width | Behaviour |
|---|---|
| ≥ 1280 px | Sidebar expanded (240 px) |
| 1024–1279 px | Sidebar collapsed to icons (72 px), labels in tooltips |
| < 1024 px | Sidebar becomes a drawer (☰); tables become cards; tabs scroll horizontally |
| < 640 px | Public navbar uses the hamburger; footer columns stack |

### 7.12 Optional admin area (extra marks)

`/app/admin/:tab`, visible only if `users.role = 'admin'`. Tabs: **Users** (list, lock/unlock) · **System activity** (all audit logs) · **Contact messages** (read/mark handled) · **Stats** (total files, storage, events per day chart). All endpoints live under `/api/admin/*` with a `require_admin` dependency.

---

## 8. Modals, Toasts and Global UI Behaviour

### 8.1 Upload modal (opened by every **Upload** button)

| Element | Behaviour |
|---|---|
| Dropzone | Drag-and-drop or **Browse files**; multiple files allowed (uploaded one by one) |
| Client validation | Allowed extensions (`.pdf .txt .docx .xlsx .pptx .png .jpg .jpeg .zip .csv`), max 25 MB each, not empty. Invalid files are listed with a red reason and skipped. |
| File list | Name · size · progress bar (axios `onUploadProgress`) · status: Waiting → Uploading → *Encrypting* (after 100 % sent, until the response) → ✓ Encrypted / ✗ Error · ✕ remove (before start) |
| **Encrypt & upload** | Starts sequential `POST /api/files` |
| After success | Each row shows **Share** → `/app/files/:id/sharing` and **View** → `/app/files/:id/overview`. Footer **Done** closes the modal and refreshes lists. |
| Close (✕ / Esc) | If uploads are running: "Cancel remaining uploads?" confirm |

### 8.2 Other modals

| Modal | Opened by | Fields | Confirm → API |
|---|---|---|---|
| Rename file | Rename buttons | New name (keeps the extension; validated) | `PATCH /api/files/:id` |
| Delete file | Delete buttons | (Details page: type the file name) | `DELETE /api/files/:id` |
| Edit share | Shared-by-me Edit, Sharing tab | Permission, expiry | `PATCH /api/shares/:id` |
| Revoke share | Revoke buttons | none | `DELETE /api/shares/:id` |
| Integrity failure | Download returns 422 | Explains that the stored file was modified; the event was logged and the owner notified | **View activity** → `/app/files/:id/activity` (owner) · **Close** |
| Delete account | Settings → Danger | Type `DELETE` + password | `DELETE /api/auth/me` |
| Keyboard shortcuts | `?` key | | none |
| Session expiring | Timer | | Stay signed in / Log out |

All modals: focus trap, Esc closes, `aria-modal="true"`, and focus returns to the trigger button.

### 8.3 Toasts (sonner, bottom-right)

| Event | Toast |
|---|---|
| Upload success | ✓ "report.pdf encrypted & uploaded" + **Share** action |
| Share created | ✓ "Shared with shivam@… (Can download, expires in 7 days)" |
| Share revoked | ✓ "Access revoked" + **Undo** (re-activates within 5 s via `PATCH revoked=false`) |
| File deleted | ✓ "File deleted permanently" |
| Copy | ✓ "Copied to clipboard" |
| Password changed | ✓ "Password updated, please log in again" |
| Any API error | ✗ API `detail` text |

### 8.4 Global behaviour

- Scroll to top on route change, except when the hash/anchor changes.
- `document.title` per page (§3.1).
- Every icon-only button has an `aria-label`; tabs use `role="tablist"`, `role="tab"` and arrow-key navigation.
- Skeleton loaders for tables and cards; buttons show a spinner and are disabled while loading.
- Dates are shown in the user's local time zone (Asia/Kolkata for you).
- Public pages: meta description, Open Graph tags and a favicon (`public/favicon.svg`).

---

## 9. Backend API Specification

Base: `/api`. JSON unless stated. Auth: `Authorization: Bearer <JWT>`. Errors: `{"detail": "message"}`.
Legend: ✅ = already in the Build Guide · 🆕 = new for the website.

### 9.1 Endpoint list

| # | Method | Path | Auth | Purpose | Status |
|---|---|---|---|---|---|
| 1 | GET | `/health` | none | Health check (Render uses it) | ✅ |
| 2 | POST | `/auth/register` | none | Create account | ✅ |
| 3 | POST | `/auth/login` | none | Get JWT (lockout after 5 fails) | ✅ (+ set `last_login_at/ip`) |
| 4 | POST | `/auth/logout` | user | Log the `LOGOUT` event (JWT is stateless) | 🆕 |
| 5 | GET | `/auth/me` | user | Current user + preferences + last login | ✅ (extend) |
| 6 | PATCH | `/auth/me` | user | Update `full_name`, `preferences` | 🆕 |
| 7 | POST | `/auth/change-password` | user | `{current_password, new_password}` | 🆕 |
| 8 | DELETE | `/auth/me` | user | `{password, confirm:"DELETE"}`: crypto-shred all files, delete user | 🆕 |
| 9 | POST | `/auth/refresh` | user | New JWT if the current one is still valid *(optional)* | 🆕 |
| 10 | POST | `/auth/forgot-password` / `/auth/reset-password` | none | Optional, needs email | 🆕 |
| 11 | GET | `/dashboard/summary` | user | All dashboard data in one call | 🆕 |
| 12 | POST | `/files` | user | Upload (multipart `file`), encrypt, store | ✅ (storage → Supabase, quota check) |
| 13 | GET | `/files` | user | Own files, `?q=&type=&sort=name\|created_at\|size&order=asc\|desc&page=&page_size=` | ✅ (extend: search/sort/paging) |
| 14 | GET | `/files/shared-with-me` | user | Incoming active shares (`?q=&page=`), includes `share_id` | ✅ (extend) |
| 15 | GET | `/files/{id}` | owner/recipient | File metadata + `share_count` + `my_share_id` | ✅ (extend) |
| 16 | PATCH | `/files/{id}` | owner | Rename `{original_name}` | 🆕 |
| 17 | GET | `/files/{id}/download` | owner / download share | Verify + decrypt + stream | ✅ |
| 18 | GET | `/files/{id}/crypto-info` | owner | Crypto metadata | ✅ |
| 19 | GET | `/files/{id}/activity` | owner | Audit events for this file (`?page=`) | 🆕 |
| 20 | DELETE | `/files/{id}` | owner | Crypto-shred + delete storage object | ✅ |
| 21 | POST | `/files/{id}/shares` | owner | `{recipient_email, permission, expires_at?}` | ✅ (+ notification) |
| 22 | GET | `/files/{id}/shares` | owner | Shares of one file | ✅ |
| 23 | GET | `/shares/outgoing` | user | All shares I created, `?status=active\|expired\|revoked&page=` | 🆕 |
| 24 | PATCH | `/shares/{id}` | owner | `{permission?, expires_at?, revoked?}` | 🆕 |
| 25 | DELETE | `/shares/{id}` | owner **or recipient** | Owner: revoke. Recipient: remove from their list. | ✅ (extend to recipient) |
| 26 | GET | `/audit` | user | `?category=all\|sign-ins\|files\|alerts&type=&range=today\|7d\|30d\|all&page=` | ✅ (extend: categories, actor email, parsed device) |
| 27 | GET | `/notifications` | user | `?unread=true&limit=&page=` | 🆕 |
| 28 | GET | `/notifications/unread-count` | user | `{count}` | 🆕 |
| 29 | POST | `/notifications/{id}/read` · `/notifications/read-all` | user | Mark read | 🆕 |
| 30 | POST | `/contact` | none | Public contact form (rate limited) | 🆕 |

### 9.2 New audit event names

Add to the `Action` class: `LOGOUT`, `PASSWORD_CHANGED`, `ACCOUNT_DELETED`, `FILE_RENAME`, `SHARE_UPDATE`, `SHARE_REMOVED_BY_RECIPIENT`, `CONTACT_MESSAGE`, `PASSWORD_RESET` (optional).

Category mapping for `/audit?category=`:
```python
CATEGORIES = {
    "sign-ins": ["LOGIN_SUCCESS", "LOGIN_FAILED", "ACCOUNT_LOCKED", "LOGOUT", "PASSWORD_CHANGED"],
    "files":    ["FILE_UPLOAD", "FILE_DOWNLOAD", "FILE_RENAME", "FILE_DELETE", "FILE_SHARE",
                 "SHARE_UPDATE", "SHARE_REVOKE", "SHARE_REMOVED_BY_RECIPIENT"],
    "alerts":   ["LOGIN_FAILED", "ACCOUNT_LOCKED", "ACCESS_DENIED", "ACCESS_EXPIRED",
                 "INTEGRITY_FAILURE", "FILE_UPLOAD_REJECTED"],
}
```

### 9.3 Request/response examples (new endpoints)

**`PATCH /api/auth/me`**
```json
// request
{ "full_name": "Shazan Khan", "preferences": { "default_expiry": "7d", "notify_downloads": true } }
// 200
{ "id": 1, "email": "shazan@test.com", "full_name": "Shazan Khan",
  "preferences": { "default_expiry": "7d", "notify_downloads": true },
  "last_login_at": "2026-10-27T06:40:00Z", "last_login_ip": "103.21.4.9", "created_at": "2026-10-01T10:00:00Z" }
```

**`POST /api/auth/change-password`**: `{ "current_password": "...", "new_password": "..." }`
200 `{ "detail": "Password updated" }` · 400 "Current password is incorrect" · 422 weak password. Logs `PASSWORD_CHANGED`. Store `password_changed_at`; reject JWTs whose `iat` is earlier than it (this logs out other sessions).

**`DELETE /api/auth/me`**: `{ "password": "...", "confirm": "DELETE" }`. For every owned file: delete the storage object and clear `wrapped_key`. Delete shares and notifications. Set `audit_logs.user_id = NULL` (FK `ON DELETE SET NULL`). Delete the user. Returns 204.

**`GET /api/dashboard/summary`**
```json
{
  "user": { "full_name": "Shazan", "last_login_at": "...", "last_login_ip": "..." },
  "stats": { "my_files": 12, "storage_used_bytes": 13004800, "storage_quota_bytes": 524288000,
             "shared_by_me_active": 4, "shared_with_me_active": 3, "unread_notifications": 2 },
  "recent_files": [ { "id": "…", "original_name": "report.pdf", "size_bytes": 20480, "created_at": "…", "share_count": 1 } ],
  "recent_shared_with_me": [ { "id": "…", "original_name": "notes.docx", "owner_email": "…", "permission": "download", "expires_at": null } ],
  "alerts_7d": { "LOGIN_FAILED": 2, "ACCESS_DENIED": 0, "ACCESS_EXPIRED": 1, "INTEGRITY_FAILURE": 0 },
  "password_changed_at": "2026-10-01T10:00:00Z"
}
```

**`GET /api/files?q=report&type=pdf&sort=created_at&order=desc&page=1&page_size=20`**
```json
{ "items": [ { "id": "…", "original_name": "report.pdf", "content_type": "application/pdf", "size_bytes": 20480,
               "created_at": "…", "owner_email": "…", "permission": "owner", "share_count": 2,
               "shared_with_preview": ["shivam@…", "ojha@…"] } ],
  "total": 37, "page": 1, "page_size": 20 }
```
> List endpoints now return `{items, total, page, page_size}`. Update the frontend types accordingly.

**`GET /api/shares/outgoing?status=active`**
```json
{ "items": [ { "id": 7, "file_id": "…", "file_name": "report.pdf", "recipient_email": "shivam@…",
               "permission": "download", "expires_at": "2026-11-03T10:00:00Z", "revoked": false,
               "status": "active", "created_at": "…" } ], "total": 4, "page": 1, "page_size": 20 }
```
Status is computed: `revoked` → "revoked"; `expires_at <= now` → "expired"; otherwise "active".

**`PATCH /api/shares/{id}`**: `{ "permission": "view", "expires_at": null, "revoked": false }` (all optional). Owner only. Logs `SHARE_UPDATE` and notifies the recipient with `SHARE_UPDATED`.

**`POST /api/contact`**: `{ "name", "email", "subject", "message", "website": "" }`. If `website` is non-empty (bot), return 201 but store nothing. Rate limit: 5 per IP per hour (`slowapi`, or count rows in `contact_messages` by IP in the last hour). Returns 201 `{ "detail": "Message received" }`.

**Upload quota:** before encrypting, check `sum(size_bytes) of non-deleted files + new size <= STORAGE_QUOTA_MB`. If exceeded, return 413 "Storage quota exceeded".

**Rate limits (recommended, via `slowapi`):** `/auth/login` 10/min per IP · `/auth/register` 5/min per IP · `/contact` 5/hour per IP · uploads 30/hour per user.

### 9.4 Backend module changes (from the Build Guide)

| File | Change |
|---|---|
| `app/database.py` | Supabase engine settings (§10.4) |
| `app/core/storage.py` | **Replace** with the Supabase Storage implementation (§11.3), keeping the same 4 functions |
| `app/models.py` | Add columns/tables from §10.2 (`last_login_*`, `password_changed_at`, `preferences`, `role`, `updated_at`, `notifications`, `contact_messages`) |
| `app/core/notify.py` 🆕 | `notify(db, user_id, type, title, body, link)` helper |
| `app/routers/auth.py` | Add logout, PATCH me, change-password, delete account |
| `app/routers/files.py` | Search/sort/pagination, rename, activity, quota check, notification on download |
| `app/routers/shares.py` | Outgoing list, PATCH, recipient delete, notifications |
| `app/routers/audit.py` | Categories, ranges, actor email, device |
| `app/routers/dashboard.py` 🆕 | Summary endpoint |
| `app/routers/notifications.py` 🆕 | List, count, read, read-all |
| `app/routers/contact.py` 🆕 | Public contact form |
| `app/main.py` | Include new routers; **remove `create_all`** (schema comes from §10 SQL); keep the key check at startup |

---

## 10. Supabase Database

### 10.1 Create the project

1. Go to supabase.com → **New project**. Name `secureshare`, a strong **database password** (save it), region **South Asia (Mumbai) `ap-south-1`** (closest to Faridabad).
2. Wait for provisioning, then open **SQL Editor** → **New query**.
3. Paste and run the full SQL in §10.2.
4. In **Table Editor**, confirm the 6 tables exist and show "RLS enabled".

### 10.2 Full schema SQL (run in the Supabase SQL Editor)

```sql
-- =========================================================
-- SecureShare schema for Supabase Postgres
-- Run once in: Dashboard → SQL Editor → New query → Run
-- =========================================================

-- ---------- users ----------
create table if not exists public.users (
    id                  bigint generated always as identity primary key,
    email               varchar(255) not null unique,
    full_name           varchar(120) not null,
    password_hash       varchar(255) not null,              -- Argon2id encoded hash
    role                varchar(20)  not null default 'user' check (role in ('user','admin')),
    is_active           boolean      not null default true,
    failed_login_count  integer      not null default 0,
    locked_until        timestamptz,
    last_login_at       timestamptz,
    last_login_ip       varchar(45),
    password_changed_at timestamptz  not null default now(),
    preferences         jsonb        not null default '{}'::jsonb,
    created_at          timestamptz  not null default now()
);

-- ---------- files ----------
create table if not exists public.files (
    id                 uuid primary key default gen_random_uuid(),
    owner_id           bigint not null references public.users(id) on delete cascade,
    original_name      varchar(255) not null,
    content_type       varchar(100) not null,
    size_bytes         bigint       not null check (size_bytes > 0),
    storage_path       varchar(200) not null unique,         -- object path inside the Supabase bucket
    cipher_suite       varchar(40)  not null,                -- e.g. DES-CBC-HMAC-SHA256
    iv                 bytea        not null,                -- 8 bytes for DES
    hmac_tag           bytea        not null,                -- 32 bytes
    wrapped_key        bytea        not null,                -- RSA-OAEP(DES key || HMAC key), 256 bytes
    kek_id             varchar(40)  not null,
    sha256_fingerprint char(64)     not null,
    is_deleted         boolean      not null default false,
    created_at         timestamptz  not null default now(),
    updated_at         timestamptz  not null default now()
);
create index if not exists ix_files_owner on public.files(owner_id) where is_deleted = false;
create index if not exists ix_files_name  on public.files using gin (to_tsvector('simple', original_name));

-- ---------- shares ----------
create table if not exists public.shares (
    id           bigint generated always as identity primary key,
    file_id      uuid   not null references public.files(id) on delete cascade,
    owner_id     bigint not null references public.users(id) on delete cascade,
    recipient_id bigint not null references public.users(id) on delete cascade,
    permission   varchar(20) not null check (permission in ('view','download')),
    expires_at   timestamptz,
    revoked      boolean     not null default false,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    constraint uq_share_file_recipient unique (file_id, recipient_id),
    constraint ck_not_self check (owner_id <> recipient_id)
);
create index if not exists ix_shares_recipient on public.shares(recipient_id) where revoked = false;
create index if not exists ix_shares_owner     on public.shares(owner_id);

-- ---------- audit_logs ----------
create table if not exists public.audit_logs (
    id          bigint generated always as identity primary key,
    user_id     bigint references public.users(id) on delete set null,
    action      varchar(40) not null,
    file_id     uuid,                                       -- no FK: keep logs after a file is deleted
    success     boolean     not null default true,
    ip_address  varchar(45),
    user_agent  varchar(255),
    details     jsonb       not null default '{}'::jsonb,
    created_at  timestamptz not null default now()
);
create index if not exists ix_audit_user_time on public.audit_logs(user_id, created_at desc);
create index if not exists ix_audit_file_time on public.audit_logs(file_id, created_at desc);
create index if not exists ix_audit_action    on public.audit_logs(action);

-- ---------- notifications ----------
create table if not exists public.notifications (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users(id) on delete cascade,
    type       varchar(40)  not null,
    title      varchar(160) not null,
    body       varchar(500),
    link       varchar(300),
    is_read    boolean      not null default false,
    created_at timestamptz  not null default now()
);
create index if not exists ix_notif_user_unread on public.notifications(user_id, is_read, created_at desc);

-- ---------- contact_messages ----------
create table if not exists public.contact_messages (
    id         bigint generated always as identity primary key,
    name       varchar(120)  not null,
    email      varchar(255)  not null,
    subject    varchar(60)   not null,
    message    varchar(2000) not null,
    ip_address varchar(45),
    handled    boolean       not null default false,
    created_at timestamptz   not null default now()
);

-- ---------- optional: password_reset_tokens ----------
create table if not exists public.password_reset_tokens (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users(id) on delete cascade,
    token_hash char(64)    not null unique,                 -- sha256 of the emailed token
    expires_at timestamptz not null,
    used_at    timestamptz,
    created_at timestamptz not null default now()
);

-- ---------- keep updated_at fresh ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists trg_files_updated on public.files;
create trigger trg_files_updated before update on public.files
for each row execute function public.set_updated_at();

drop trigger if exists trg_shares_updated on public.shares;
create trigger trg_shares_updated before update on public.shares
for each row execute function public.set_updated_at();

-- =========================================================
-- SECURITY: lock every table away from Supabase's public Data API.
-- Only our FastAPI backend (connecting as the postgres role) may access data.
-- =========================================================
alter table public.users                 enable row level security;
alter table public.files                 enable row level security;
alter table public.shares                enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.notifications         enable row level security;
alter table public.contact_messages      enable row level security;
alter table public.password_reset_tokens enable row level security;
-- No policies are created on purpose: anon/authenticated roles get zero rows.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public.set_updated_at() from anon, authenticated, public;

-- Verify: every row should show rowsecurity = true
select tablename, rowsecurity from pg_tables where schemaname = 'public';
```

**Why the security block matters:** Supabase auto-generates a REST API for the `public` schema. Any table reachable through that API must have Row Level Security enabled. Tables created from the SQL editor (like ours) do **not** get RLS automatically. Once RLS is on, the public anon key can read nothing until you add policies. We add none, because the browser never talks to Supabase directly.

**Extra hardening (recommended):** the app never uses the Data API, so you can disable it: Dashboard → **Project Settings → Data API** → turn it off (or remove `public` from exposed schemas). Supabase allows changing the exposed schema or disabling the Data API completely.

### 10.3 ER diagram

```mermaid
erDiagram
    users ||--o{ files : owns
    users ||--o{ shares : "owner_id"
    users ||--o{ shares : "recipient_id"
    files ||--o{ shares : has
    users ||--o{ audit_logs : "user_id (nullable)"
    users ||--o{ notifications : receives
    users ||--o{ password_reset_tokens : has
    files { uuid id PK
            bigint owner_id FK
            varchar storage_path UK
            bytea iv
            bytea hmac_tag
            bytea wrapped_key
            char sha256_fingerprint }
    shares { bigint id PK
             uuid file_id FK
             bigint recipient_id FK
             varchar permission
             timestamptz expires_at
             boolean revoked }
    notifications { bigint id PK
                    bigint user_id FK
                    varchar type
                    varchar link
                    boolean is_read }
    contact_messages { bigint id PK
                       varchar email
                       varchar subject
                       boolean handled }
```

### 10.4 Connecting FastAPI to Supabase

1. Dashboard → **Connect** (top bar) → **Connection string** → **Session pooler**. Copy the string, which looks like:
   `postgresql://postgres.<PROJECT-REF>:<PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`
2. Add the driver and SSL to it for `.env`:
   ```
   DATABASE_URL=postgresql+psycopg://postgres.<PROJECT-REF>:<URL-ENCODED-PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require
   ```
   - **Username must be `postgres.<PROJECT-REF>`** on the pooler. Plain `postgres` gives `no tenant identifier provided`.
   - URL-encode special characters in the password (`@` → `%40`, `#` → `%23`, `/` → `%2F`). Generate it with `python -c "import urllib.parse;print(urllib.parse.quote('p@ss#1', safe=''))"`.
3. `app/database.py` engine for Supabase:
   ```python
   engine = create_engine(
       settings.database_url,
       pool_pre_ping=True,     # Supabase/pooler may drop idle connections
       pool_size=5,            # free tier has limited connections
       max_overflow=5,
       pool_recycle=1800,
   )
   ```
4. **Do not** use transaction mode (port 6543) for this long-running server. If you ever deploy to serverless instead, use port 6543 with `poolclass=NullPool` and `connect_args={"prepare_threshold": None}` (psycopg 3), because transaction mode does not support prepared statements.
5. Map the model changes: `User.id` → `BigInteger`, `StoredFile.storage_name` → `storage_path`, plus the new columns. With `Mapped[...]` models this is a direct rename. Keep `create_all` **out** of production; the SQL above is the source of truth.

### 10.5 Supabase dashboard tips for the demo

- **Table Editor → files:** shows `iv`, `hmac_tag` and `wrapped_key` as `\x…` bytes, proof that keys are wrapped.
- **Table Editor → users:** `password_hash` starts with `$argon2id$`.
- **SQL Editor:** `select action, count(*) from audit_logs group by 1 order by 2 desc;` gives an event statistics slide.
- **Database → Backups** (paid plans) / `pg_dump` with the session pooler string for your own backups.

---

## 11. Supabase Storage

### 11.1 Create the bucket

Dashboard → **Storage → New bucket**

| Setting | Value |
|---|---|
| Name | `encrypted-files` |
| Public bucket | **OFF** (private) |
| File size limit | `30 MB` (ciphertext is up to 8 bytes bigger than the plaintext) |
| Allowed MIME types | `application/octet-stream` (we always upload ciphertext with this type) |

**Do not add any Storage policies.** The backend uses the secret key, which bypasses RLS. With no policies, the publishable key and browsers cannot list, read or write objects. Private-bucket objects are only reachable via signed URLs or authenticated requests, and we create neither for the browser.

### 11.2 API keys

Dashboard → **Project Settings → API Keys**:
- **Secret key** (`sb_secret_…`): put it in the backend `.env` as `SUPABASE_SECRET_KEY`. **Never** put it in the frontend or in any `VITE_*` variable. Supabase secret keys also return HTTP 401 if used from a browser, matched on the `User-Agent` header.
- **Publishable key**: **not needed** (the frontend never calls Supabase).
- Project URL `https://<PROJECT-REF>.supabase.co` → `SUPABASE_URL`.

### 11.3 `app/core/storage.py` for Supabase (replaces the local-disk version)

```python
"""Encrypted-blob storage in a private Supabase Storage bucket.
Only ciphertext is ever uploaded. Same interface as the local-disk version."""
import secrets
from functools import lru_cache

from supabase import Client, create_client  # pip install supabase

from app.config import get_settings


@lru_cache
def _bucket():
    s = get_settings()
    client: Client = create_client(s.supabase_url, s.supabase_secret_key)
    return client.storage.from_(s.supabase_bucket)


def new_storage_path(owner_id: int) -> str:
    # e.g. "u42/9f1c…e7.enc": random name, grouped per user for easy cleanup
    return f"u{owner_id}/{secrets.token_hex(16)}.enc"


def write_blob(path: str, data: bytes) -> None:
    _bucket().upload(path, data, {"content-type": "application/octet-stream", "upsert": "false"})


def read_blob(path: str) -> bytes:
    return _bucket().download(path)


def delete_blob(path: str) -> None:
    _bucket().remove([path])
```

Notes:
- Add `supabase` to `requirements.txt` and `supabase_url`, `supabase_secret_key` and `supabase_bucket` to `Settings`.
- In `routers/files.py`, rename `storage_name` → `storage_path` and call `new_storage_path(user.id)`.
- **Upload order:** upload the blob first, then insert the DB row. If the DB insert fails, call `delete_blob(path)` in an `except` block so no orphan objects remain.
- **Download error handling:** a missing object raises a storage exception. Catch it together with `IntegrityError` and return 422/404 as before, logging `INTEGRITY_FAILURE` or `FILE_MISSING`.
- `file_options` key names (`"content-type"`, `"upsert"`) follow supabase-py v2. If your installed version differs, check `help(bucket.upload)`.
- For **local development without internet**, keep the old disk version as `storage_local.py` and choose with `STORAGE_BACKEND=local|supabase` in `.env`. Tests should use the local backend.

### 11.4 Tamper demo with Supabase

The Build Guide's `tamper_demo.py` edits a local file. For Supabase: download the object in the dashboard (Storage → encrypted-files → file → Download), flip a byte with a hex editor (or a small script), and re-upload it with the same name, choosing **Replace**. Then download it in the app: "Integrity check failed".

Script version:
```python
data = bytearray(_bucket().download(path)); data[len(data)//2] ^= 1
_bucket().update(path, bytes(data), {"content-type": "application/octet-stream"})
```

---

## 12. Environment Variables

### 12.1 Backend `.env`

```bash
# --- Supabase Postgres (Session pooler) ---
DATABASE_URL=postgresql+psycopg://postgres.<REF>:<URL-ENCODED-PASSWORD>@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?sslmode=require

# --- Supabase Storage ---
STORAGE_BACKEND=supabase            # or "local" for offline dev/tests
SUPABASE_URL=https://<REF>.supabase.co
SUPABASE_SECRET_KEY=sb_secret_xxxxxxxxxxxxxxxxx     # server only, never commit
SUPABASE_BUCKET=encrypted-files

# --- Auth ---
JWT_SECRET=<python -c "import secrets;print(secrets.token_urlsafe(64))">
ACCESS_TOKEN_MINUTES=30
MAX_FAILED_LOGINS=5
LOCKOUT_MINUTES=15

# --- RSA key-encryption key ---
RSA_PRIVATE_KEY_PATH=keys/server_private.pem   # on Render: /etc/secrets/server_private.pem
RSA_PUBLIC_KEY_PATH=keys/server_public.pem     # on Render: /etc/secrets/server_public.pem
RSA_KEY_PASSPHRASE=<long random passphrase>
RSA_KEY_ID=kek-2026-01

# --- Limits ---
MAX_UPLOAD_MB=25
STORAGE_QUOTA_MB=500
ALLOWED_EXTENSIONS=.pdf,.txt,.docx,.xlsx,.pptx,.png,.jpg,.jpeg,.zip,.csv

# --- Web ---
CORS_ORIGINS=https://localhost:5173,https://secureshare.vercel.app
```

### 12.2 Frontend `.env` (only public, non-secret values)

```bash
VITE_APP_NAME=SecureShare
VITE_MAX_UPLOAD_MB=25
VITE_GITHUB_URL=https://github.com/<you>/secureshare
VITE_CONTACT_EMAIL=secureshare.team@example.com
```
> ⚠️ Anything starting with `VITE_` is bundled into public JavaScript. **No keys, no Supabase secrets.**

---

## 13. Folder Structure

```
secureshare/
├── backend/
│   ├── app/
│   │   ├── main.py · config.py · database.py · models.py · schemas.py
│   │   ├── core/      security.py · deps.py · audit.py · notify.py · storage.py (Supabase) · storage_local.py · ratelimit.py
│   │   ├── crypto/    des_cbc.py · suites.py · key_wrap.py · envelope.py         (from the Build Guide)
│   │   └── routers/   auth.py · files.py · shares.py · audit.py · dashboard.py · notifications.py · contact.py
│   ├── sql/schema.sql                       (§10.2)
│   ├── scripts/ generate_rsa_keys.py · tamper_demo.py · benchmark.py
│   ├── tests/   conftest.py · test_crypto.py · test_api.py · test_website_api.py
│   ├── requirements.txt · .env.example · .gitignore · render.yaml
└── frontend/
    ├── public/   favicon.svg · og-image.png · docs/synopsis.pdf · robots.txt
    ├── src/
    │   ├── main.tsx · App.tsx (routes) · index.css (Tailwind)
    │   ├── api/        client.ts (axios + interceptors) · endpoints.ts · types.ts
    │   ├── auth/       AuthContext.tsx · RequireAuth.tsx · GuestOnly.tsx · useSessionTimer.ts
    │   ├── layouts/    PublicLayout.tsx · AuthLayout.tsx · AppLayout.tsx
    │   ├── components/
    │   │   ├── nav/        Navbar.tsx · MobileDrawer.tsx · Footer.tsx · CompactFooter.tsx · Sidebar.tsx · Topbar.tsx · UserMenu.tsx · NotificationBell.tsx
    │   │   ├── ui/         Button · Input · Select · Checkbox · Badge · Card · Tabs · Modal · ConfirmDialog · Dropdown · Table · Pagination · Skeleton · EmptyState · Tooltip · Avatar · ProgressBar · CopyButton · PasswordStrength
    │   │   ├── files/      FileTable.tsx · FileGrid.tsx · FileRowMenu.tsx · UploadModal.tsx · Dropzone.tsx · RenameModal.tsx · ShareForm.tsx · ShareList.tsx · EditShareModal.tsx · IntegrityErrorModal.tsx
    │   │   └── marketing/  Hero · TrustStrip · FeatureGrid · StepsSection · SecurityModel · TeamGrid · FaqAccordion · CtaBand · TechStrip · BitFlipDemo
    │   ├── pages/
    │   │   ├── public/   HomePage · FeaturesPage · HowItWorksPage · AboutPage · FaqPage · ContactPage · PrivacyPage · TermsPage · NotFoundPage
    │   │   ├── auth/     LoginPage · RegisterPage · ForgotPasswordPage · ResetPasswordPage
    │   │   └── app/      DashboardPage · FilesPage · FileDetailsPage · UploadPage · ActivityPage · NotificationsPage · SettingsPage · HelpPage
    │   ├── hooks/      useDocumentTitle.ts · useDebounce.ts · useTabParam.ts · useKeyboardShortcuts.ts
    │   └── lib/        format.ts (bytes, dates) · fileIcons.ts · csv.ts · constants.ts
    ├── index.html · vite.config.ts · tsconfig.json · package.json · vercel.json
```

**Frontend packages:** `react react-dom react-router-dom axios @tanstack/react-query react-hook-form zod @hookform/resolvers lucide-react sonner clsx` and dev: `vite @vitejs/plugin-react typescript tailwindcss @tailwindcss/vite`.

**Backend packages added to the Build Guide's list:** `supabase` · `slowapi` (rate limits) · `user-agents` (device parsing, optional).

---

## 14. Design System

| Token | Value | Use |
|---|---|---|
| Primary | `#2563EB` (blue-600), hover `#1D4ED8` | Primary buttons, links, active tab |
| Navy | `#0F172A` | Footer, app topbar text, headings |
| Success | `#16A34A` | Encrypted ✓, Active, success toasts |
| Warning | `#D97706` | Expiring soon, offline banner |
| Danger | `#DC2626` | Delete, revoke, integrity failure |
| Surface | `#FFFFFF` / background `#F8FAFC` / border `#E2E8F0` | Cards, page background |
| Font | **Inter** (UI), **JetBrains Mono** (IV, tags, hashes) | |
| Radius | 8 px inputs/buttons, 12 px cards, 999 px badges | |
| Shadow | `0 1px 3px rgb(0 0 0 / .08)` cards, `0 10px 30px rgb(0 0 0 / .15)` modals | |
| Spacing | 4-px scale (4, 8, 12, 16, 24, 32, 48, 64) | |
| Breakpoints | 640 / 768 / 1024 / 1280 px | |
| Icons | lucide-react, 18 px in buttons, 20 px in the sidebar | |

**Button variants:** Primary (filled blue) · Secondary (white + border) · Ghost (text only) · Danger (filled red) · Icon (square, needs `aria-label`). Sizes: sm 32 px · md 40 px · lg 48 px. States: hover, focus ring (2 px primary, offset 2), disabled (50 % opacity), loading (spinner, keeps width).

**Tabs component:** underline style. The active tab has a primary-colour 2 px bottom border and bold text. It takes `tabs=[{id,label,count?,hidden?}]` and syncs with either a route param (`/settings/:tab`) or a query param (`?tab=`) via `useTabParam`. Arrow keys move between tabs and Home/End jump to the ends.

**Status badges:** `Owner` (green) · `Can download` (blue) · `View only` (amber) · `Active` (green) · `Expired` (grey) · `Revoked` (red) · `Encrypted` (green with a lock icon).

**Dark mode (Preferences):** Tailwind `dark:` class on `<html>`; surfaces `#0B1220`/`#111827`, borders `#1F2937`.

---

## 15. Deployment

Free-tier friendly: **Vercel** (frontend) + **Render** (FastAPI) + **Supabase** (DB + storage). All three serve HTTPS automatically.

### 15.1 Backend on Render

1. Push the repo to GitHub. On Render: **New → Web Service** → pick the repo, root directory `backend`.
2. Build command `pip install -r requirements.txt`. Start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`.
3. **Environment:** add every variable from §12.1 (`STORAGE_BACKEND=supabase`).
4. **Secret Files:** upload `server_private.pem` and `server_public.pem` (they appear under `/etc/secrets/`). Set `RSA_PRIVATE_KEY_PATH=/etc/secrets/server_private.pem` and `RSA_PUBLIC_KEY_PATH=/etc/secrets/server_public.pem`.
5. Health check path: `/api/health`.
6. Use the **Session pooler** `DATABASE_URL` (works from IPv4 hosts).
7. Behind Render's proxy, use `X-Forwarded-For` for audit IPs (`--proxy-headers`). Read `request.client.host` after the proxy middleware.

> Free Render services sleep when idle, so the first request after a while is slow. Warm the service up before your viva demo.

### 15.2 Frontend on Vercel

1. **New Project** → same repo, root directory `frontend`, framework preset **Vite**.
2. Add `frontend/vercel.json` so `/api` is proxied (same origin, no CORS needed) and React routes work on refresh:
```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://<your-render-service>.onrender.com/api/:path*" },
    { "source": "/((?!api/).*)", "destination": "/index.html" }
  ],
  "headers": [
    { "source": "/(.*)", "headers": [
      { "key": "Strict-Transport-Security", "value": "max-age=31536000; includeSubDomains" },
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "Referrer-Policy", "value": "no-referrer" }
    ]}
  ]
}
```
3. Add the `VITE_*` variables from §12.2, then deploy. Your site is at `https://secureshare.vercel.app`.

### 15.3 Supabase production checklist

- RLS enabled on all tables (§10.2 verify query), and **Security Advisor** shows no errors (Dashboard → Advisors).
- Bucket `encrypted-files` is **private** with no policies.
- Secret key only in Render env vars. Rotate it if it ever leaks (API Keys → create new → delete old).
- Database password is strong and stored only in Render.
- Note that free-plan projects can be paused after inactivity, so open the dashboard before your demo day.

---

## 16. Security Checklist

| # | Item | Where |
|---|---|---|
| 1 | Files encrypted with DES-CBC + random IV, HMAC-SHA-256 verified before decrypt | Build Guide crypto layer |
| 2 | DES + HMAC keys RSA-OAEP wrapped; private key passphrase-encrypted, outside Supabase | Render Secret Files |
| 3 | Only ciphertext in Supabase Storage; bucket private, no policies | §11 |
| 4 | RLS on every table, anon/authenticated revoked (or Data API disabled) | §10.2 |
| 5 | Supabase secret key never in the frontend; no `VITE_` secrets | §12 |
| 6 | Argon2id passwords, lockout, rate limits on login/register/contact | §9.3 |
| 7 | JWT 30 min; invalidated after password change (`iat` < `password_changed_at`) | §9.3 |
| 8 | Owner-only actions checked server-side (never trust hidden buttons) | Routers |
| 9 | 404 for files the user can't access (no ID enumeration) | `authorize()` |
| 10 | Filename sanitisation, extension allow-list, size + quota limits | Upload |
| 11 | HTTPS everywhere + HSTS + security headers | Vercel/Render, §15 |
| 12 | Audit log for every security event, with alerts surfaced on the dashboard | §7.1, §7.5 |
| 13 | Contact form honeypot + rate limit; no account enumeration on forgot-password | §5.6, §6.3 |
| 14 | `.env`, `keys/`, `certs/` in `.gitignore` | repo |

---

## 17. Testing Checklist (every button)

Tick each item during final testing. Use two accounts: **A** (owner) and **B** (recipient), plus a guest browser window.

**Public site**
- [ ] Every navbar link opens the right page; the active link is highlighted; the mobile drawer opens and closes.
- [ ] Home: Get started → /register; See how it works → /how-it-works; all 5 trust cards and 6 "Learn more" links scroll to the correct anchors.
- [ ] How It Works: all 5 tabs switch and update `?tab=`; Prev/Next work; **Flip a bit** turns the demo red; **Reset** restores it.
- [ ] FAQ: search filters; tabs switch; accordion opens one item at a time; copy-link works.
- [ ] Contact: validation errors show; success toast; the 6th message within an hour gives a 429 message; honeypot filled → nothing stored.
- [ ] Footer: every link works, external links open in a new tab, Back to top scrolls up.
- [ ] Unknown URL shows the 404 page with working buttons.

**Auth**
- [ ] Register with a weak password → rules checklist red; mismatch → error; existing email → 409 message.
- [ ] Register success → auto-login → dashboard + welcome toast.
- [ ] Wrong password ×5 → locked message with countdown; `ACCOUNT_LOCKED` in the log.
- [ ] `/app/files/mine` as a guest → redirected to `/login?next=…` → after login, lands back on files.
- [ ] Logged-in user opening `/login` → redirected to the dashboard.

**App: A (owner)**
- [ ] Topbar search → files filtered; Upload button and `U` shortcut open the modal.
- [ ] Upload modal: .exe rejected, a 30 MB file rejected, 3 valid files upload sequentially with progress; Share and View links work.
- [ ] Supabase Storage shows `u<id>/<random>.enc` objects; the content is unreadable.
- [ ] My files: sort, filter, search, grid/list toggle, pagination, bulk download and delete.
- [ ] Row menu: Open, Download, Share, Rename, Encryption details, Activity, Delete all work.
- [ ] File details: all 4 tabs; copy fingerprint, IV and tag; Rename; Delete (type the name to confirm).
- [ ] Sharing tab: share with B (download, 1 hour) → B gets a notification; inline permission change; Revoke + Undo toast.
- [ ] Shared by me: status filters; Edit modal; Revoke; Re-activate.
- [ ] Activity: 4 tabs, date range, type filter, Export CSV opens correctly in Excel.
- [ ] Settings: Profile save (button disabled until changed); password change logs out; Preferences theme switch persists after reload; Danger zone delete account removes files from the bucket.

**App: B (recipient)**
- [ ] Bell shows unread count; clicking a notification opens the file and marks it read; Mark all as read works.
- [ ] Shared with me lists the file; Download works for the `download` permission; the `view` permission hides Download (and the direct API call returns 403).
- [ ] Owner-only tabs (`/sharing`, `/encryption`, `/activity`) redirect B to `/overview`.
- [ ] After expiry or revoke: B sees the expired/not-found message; A's activity shows `ACCESS_EXPIRED` / `ACCESS_DENIED`.
- [ ] Remove from my list works.

**Security**
- [ ] Tamper the object in Supabase (§11.4) → download shows the Integrity failure modal and a `SECURITY_ALERT` notification for A.
- [ ] Calling the Supabase REST URL `https://<REF>.supabase.co/rest/v1/users` with the publishable key returns no rows (RLS works).
- [ ] `curl -I https://secureshare.vercel.app` shows HSTS and the other security headers.
- [ ] Session expiry modal appears near 28 minutes; after 30 minutes any action redirects to login.

---

## 18. Build Order and Team Split

| Week | Shazan: crypto, files, Supabase Storage | Shivam Ojha: auth, sharing, DB, notifications | Shivam: frontend & testing |
|---|---|---|---|
| 1 | Supabase project + bucket; `storage.py`; RSA keys | Run the schema SQL; RLS; update models; `database.py` pooler | Vite + Tailwind setup; design tokens; Navbar, Footer, layouts, routing skeleton (§3.2) |
| 2 | Upload/download on Supabase; quota; rename | Auth: logout, PATCH me, change password, delete account | Public pages: Home, Features, How It Works (tabs), About, FAQ, Contact, Legal, 404 |
| 3 | File activity endpoint; tamper script for Supabase | Shares: outgoing, PATCH, recipient delete; notifications module | Login/Register; AppLayout (topbar, sidebar, bell, user menu); Dashboard |
| 4 | Dashboard summary endpoint; audit categories | Contact endpoint + rate limits; audit device parsing | Files tabs, File details tabs, Upload modal, all modals and toasts |
| 5 | Deploy backend to Render | Security checklist §16; Supabase advisor clean | Activity, Notifications, Settings tabs, Help; responsive + dark mode; deploy to Vercel |
| 6 | Benchmarks + report chapter on crypto | Report chapters on auth/DB | Full §17 checklist, screenshots, PPT, demo rehearsal |

**Definition of done for every page:** matches this spec's sections and buttons, works on mobile, has loading/empty/error states, and every button in §17 is ticked.
