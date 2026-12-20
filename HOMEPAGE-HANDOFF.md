# SecureShare homepage handoff

The intended checkout is C:\Users\LOQ\Downloads\FileShare on main at ab00fb0c5498d8e5529a6f96f5516ed5c85795ad. This redesign is limited to the homepage at /. Keep existing API, authentication, detail pages and dashboard intact. No deployment or Git push requested.

## Resume here

1. Check git status and inspect the files that changed before continuing. If this checkout is read-only in Codex, open the FileShare folder as the project in a new thread. A secondary copy of the work and this handoff may be in C:\Users\LOQ\Documents\Codex\2026-12-20\new-chat-16\FileShare.
2. In PowerShell, use Set-Location C:\Users\LOQ\Downloads\FileShare\frontend and run npm.cmd run dev. The existing frontend has its dependencies installed. For a fresh checkout use npm.cmd ci first. Use npm.cmd run typecheck and npm.cmd run build to validate.
3. Read frontend/src/pages/public/HomePage.tsx and frontend/src/layouts/PublicLayout.tsx. Use the existing router, auth state, /register, /login, /app/dashboard, contact API and FAQ content. Keep .env private.
4. Check desktop and small phones, keyboard, reverse scrolling, reduced motion, contact validation, a demo with no real uploads, nav jumps and FAQ. Avoid sending real messages during testing.

## Approved visual sequence

Use the seven SecureShare mockups in this conversation. One continuous scroll with a fixed thin header and six-step progress bar, then the FAQ and footer. Bold tight black grotesk lettering, bright orange punctuation, warm ivory background, silver lock and a ribbed translucent orange folder. Header has Features, How it works, About, FAQ, Contact, Log in, Get started. Keep every action reachable without scrolling through a movie.

1. Share files. Keep control. A floating orange folder holds a white document, blue-sky arch photo and a black waveform card. Primary Start sharing and secondary How it works.
2. Locked on upload. Documents sink, cover closes, lock enlarges on the left against near-black. Transition through the keyhole.
3. You choose who gets in. Arch.jpg demo with recipient, View only or Can download, expiry selector, simulated sharing and revoke. Keep separate from live sharing.
4. Behind the folder. Three illustrated ID cards slide out. Shazan handles cryptography and backend, Shivam Ojha handles auth, sharing and database, Shivam handles frontend and testing. Portraits are placeholders.
5. Let's talk. Postcard contact form with arch stamp, name, email, subject, message, privacy consent and working submission. Show an envelope on success. Users can scroll past.
6. Send your first file. Move into the stamp and reveal a sunlit limestone arch, sea and sky with the floating folder. Free 500 MB and account CTA.
7. Common questions. Expandable FAQ and dark footer with working links. No chapter counter here.

## Progress

Initial inspection complete. Starting implementation. Look for a later progress section below before resuming.

