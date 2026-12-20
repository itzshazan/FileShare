# SecureShare | Homepage implementation handoff

**For VS Code and Codex** · FileShare · 21 December 2026

Open `C:\Users\LOQ\Downloads\FileShare` in VS Code. This is the Git root. The website calls itself **SecureShare**. The request concerns the public homepage at `/`. Keep the other routes and backend working. The source checkout was on `main` at `ab00fb0c5498d8e5529a6f96f5516ed5c85795ad` when inspected.

**Status** — The original checkout was readable but Windows denied writes in the earlier session. The work below was staged separately. Check the actual worktree before doing anything. No deployment, push or live contact submission has been made.

## Paste this into VS Code Codex

> Open this handoff and inspect the current FileShare repo. Read the seven visual references in order. If you see the companion folder with the homepage draft, compare its frontend files to the checkout first. Integrate the relevant changes, preserving any local edits. Use the design and behavior in this document to finish and verify the public homepage. Keep the existing React, Vite, TypeScript, routing, authentication, API and private pages. Make the folder a real interactive 3D object. Keep HTML controls usable through the animations and the sharing demo entirely local. Test desktop, phones, keyboard, reduced motion, and the contact form against mocks. Run typecheck and the production build. Compare screenshots at all six scroll stops and the FAQ. Resolve issues, then summarize changes, tests, and anything that still needs my input. Do not push or deploy.

## Resume safely

1. Put this file at the repo root. For an offline, code-ready copy, extract the companion ZIP to a sibling directory. Open the smaller Markdown inside the extracted packet for relative image links. In VS Code press **Ctrl+Shift+V** for the visual preview. If Codex cannot read inline images, point it at the numbered files in `references/`.
2. Review `git status --short --branch` and `git diff`. The companion `draft/` is an overlay containing selected frontend files only. Keep the existing backend, unrelated local edits, `.env` files, lockfile changes and installed dependencies. Compare before applying any overlay. Merge the dependency entries if the checkout has moved.
3. Work in the original checkout after integrating. Use the commands below. The existing site uses npm. A clean install requires registry access or a primed cache. Use the repository’s own Node requirements. The prior machine used Node 24.
4. Treat the seven approved images as the design target. The embedded local previews show an implementation in progress. If they differ, prioritize the approved design and usability. The direct links point to the owner's ChatGPT account and may require sign-in. Do not use a screenshot as the live page.

```powershell
Set-Location -LiteralPath 'C:\Users\LOQ\Downloads\FileShare'
git status --short --branch
git rev-parse --short HEAD
Set-Location -LiteralPath .\frontend
npm.cmd install
$env:VITE_USE_MOCK = 'true'
npm.cmd run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173/`. The mock flag above is for local tests only. Stop the dev server or use another terminal for the production build. Keep the production environment unchanged.

```powershell
Set-Location -LiteralPath 'C:\Users\LOQ\Downloads\FileShare\frontend'
Remove-Item Env:VITE_USE_MOCK -ErrorAction SilentlyContinue
npm.cmd run typecheck
npm.cmd run build
```

## Visual direction

A single translucent orange folder carries every chapter. Let the visitor start sharing immediately. The animation explains what happens to the file while the next action remains obvious. Use Lusion for camera movement, Zentry for transitions, Ather for product detail, and Tesla for visual restraint. Keep SecureShare’s own artwork and identity.

| Element | Design |
|---|---|
| Canvas | Warm pearl #F7F4F0, ink #100F0D, orange #FF5900, graphite #0B0A0A for the lock scene |
| Lettering | Tight heavy grotesk headings with orange periods. Neutral body sans. Small monospace labels and chapter counter. Use bundled Figtree and JetBrains Mono or close system faces. |
| Layout | Reference frame is about 1672 × 941. Inset margins roughly 3–5% of width, a single-line header about 9% of height, bottom rail about 8%. Two columns on wide screens. |
| Header | Original shield and wordmark. Features, How it works, About, FAQ, Contact, Log in, Get started. Invert on the lock scene. Active link underlined in orange. |
| Navigation | Features jumps to sharing, How it works to the lock, About to team, Contact to postcard and FAQ to questions. Detail links retain the existing routes. A returning signed-in user gets Open dashboard. |
| Progress | Native scroll drives continuous motion with readable resting intervals. Show 01 / 06 through 06 / 06, a thin orange progress fill and two labeled arrow buttons. Back to top on the final stop. The FAQ is outside this count. |
| Surfaces | Orange fluted acrylic, beveled rims, circular brushed steel keyhole, lightly textured paper, projected contact shadows and a repeated blue arch print. Keep UI text in the DOM. |

## Seven views in order

### 01 · Hero — Share files. Keep control.

Start with the orange folder on the right. Raise the paper, the blue-sky photograph and the waveform card at distinct depths. A soft float and small, damped pointer tilt should preserve text readability. Keep the start button immediately available.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-cb06e75c7cf88191988d894bebcec39d_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![01 · Hero — Share files. Keep control. · working preview](references/01-hero.webp)

Use “Choose who can open your files and when their access expires.” Start sharing opens registration for a guest or the dashboard when signed in. How it works scrolls to chapter two. As the visitor scrolls, sink each document, close the cover and turn the lock.

### 02 · Encryption — Locked on upload.

Move from a full product shot to a macro of the same steel lock. Angle the orange ribs diagonally across the left, dim to near black, switch the header to white, and bring the headline in on the right.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-d6d368cc44208191a5124653cbee6e0d_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![02 · Encryption — Locked on upload. · working preview](references/02-lock.webp)

Use “SecureShare encrypts each file before it goes into storage.” Link See how it works to /how-it-works. Zoom through the keyhole, then reveal daylight with the sharing panel. Avoid claims of end-to-end encryption, absolute security, or compliance.

### 03 · Sharing — You choose who gets in.

Open the folder again and show a real HTML form on top. Use Arch.jpg, 2.4 MB, and sample recipient Aditi Mehra. Start with View only and 7 days. Include Can download, alternative expiry periods, a local Share file success state, Revoke access and reset.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-44cd6673692081918c3dabb83adfab34_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![03 · Sharing — You choose who gets in. · working preview](references/03-sharing.webp)

This is a simulation. Never upload, send a notification, or alter a user account. Keep focus and scroll stable while using a select. Afterward tuck the panel away, rotate the folder into a shallow tray and lift three team badges.

### 04 · About — Behind the folder.

Use the centered line “We’re three students at Manav Rachna University building a simpler way to share files.” Fan three die-cut physical ID badges with illustrated portraits. Left to right, Shazan handles cryptography and backend, Shivam Ojha handles auth, sharing and database, and Shivam handles frontend and testing.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-e98f1afb4c548191958e015bf2ab1e39_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![04 · About — Behind the folder. · working preview](references/04-about.webp)

The illustrations are placeholders, not actual likenesses. Source team data from TEAM. The GitHub and LinkedIn destinations currently point to generic sites. Do not invent individual profiles. Omit inactive links until the real URLs are supplied. Slide the cards back into the folder as the postcard rotates up.

### 05 · Contact — Let’s talk.

Put the arch stamp and “Have a question or feedback? Send us a note.” on the left of the postcard. On the right use labeled Full name, Email, Subject, Message, privacy consent and Send message. Preserve the subject choices and validation from the existing contact route.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-d184ecaa0ebc819192daa0ecb1cf4ae7_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![05 · Contact — Let’s talk. · working preview](references/05-contact.webp)

Only show a success or envelope animation after a confirmed successful API response. Keep input on error. Let the user skip the whole form. To enter the next view, move toward the blue arch photograph until it becomes the environment.

### 06 · Finale — Send your first file.

Keep the left side clear for the headline, “Start free with 500 MB of storage.”, Create free account and Log in. Frame the floating closed folder with the full-bleed sunlit arch on the right. Keep the counter at 06 / 06 and show Back to top.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-41052847196881918bc09970d6881c6d_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![06 · Finale — Send your first file. · working preview](references/06-finale.webp)

The blue photograph should echo the first folder insert, demo thumbnail and stamp. It should feel like one trip into the same photograph. Continue scrolling to the FAQ without trapping the user in the last frame.

### 07 · Common questions and footer

Return to ivory with a small folder, a large two-line heading and five real accordion buttons. Cover storage, recipients, time limits, revocation and reporting a problem. Open the first entry by default.

[Open the approved mockup](https://chatgpt.com/library?file_id=libfile_fde3_f-865ef4e49a2881918dacc8151d6c7b32_9848a9be21ec8191bf87f8866f1bc1fb&account_id=personal)

![07 · Common questions and footer · working preview](references/07-faq.webp)

Finish with a dark footer. Include project attribution, About, Contact, Privacy, Terms and Back to top. The chapter rail ends before this section. Preserve /faq for the longer FAQ and /contact for the full contact page.


