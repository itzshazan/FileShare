# SecureShare — ASCII Wireframes for Every Website Page

These are low-fidelity text wireframes based on `SecureShare_Website_full_Specification.md`. The boxes show approximate placement and the text inside them is the suggested on-screen copy. They are layout blueprints, not final visual designs.

## Shared layout: Public pages

```text
+----------------------------------------------------------------------------------+
| [shield-lock] SecureShare       Features  How It Works  About  FAQ  Contact       |
|                                                        [Log in] [Get started]     |
+----------------------------------------------------------------------------------+
|                                                                                  |
|                              PAGE CONTENT                                        |
|                                                                                  |
+----------------------------------------------------------------------------------+
| SecureShare | Product links | Project links | Account links | Legal & Contact    |
| Share files. Not secrets. | DES-CBC | RSA-2048 | HMAC-SHA-256 | Argon2id | TLS   |
+----------------------------------------------------------------------------------+
| © 2026 SecureShare · Network Security Project, MRU                 Back to top ↑ |
+----------------------------------------------------------------------------------+
```

## 1. Home — `/`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR: Logo | Features | How It Works | About | FAQ | Contact | Log in   |
+----------------------------------------------------------------------------------+
| Network Security Project · 2026                                                  |
| SHARE FILES. NOT SECRETS.                         +----------------------------+ |
| Every file is encrypted with DES-CBC, its key     |        FILE  →  LOCK       | |
| protected with RSA-2048, and every download       |              →  CLOUD      | |
| verified with HMAC-SHA-256.                      +----------------------------+ |
| [Get started free] [See how it works]                                          |
+----------------------------------------------------------------------------------+
| SECURITY TRUST STRIP                                                             |
| [DES-CBC] [RSA-2048] [HMAC-SHA-256] [Argon2id] [TLS everywhere]                 |
+----------------------------------------------------------------------------------+
| FEATURES                                                                         |
| [Encrypted at rest] [Controlled sharing] [Tamper detection]                     |
| [Expiring access]    [Full audit trail]   [Upgradeable crypto]                   |
+----------------------------------------------------------------------------------+
| HOW IT WORKS                                                                      |
| [1 Upload]  →  [2 Encrypt]  →  [3 Share]  →  [4 Verify & download]              |
|                         [Explore the full flow]                                  |
+----------------------------------------------------------------------------------+
| SECURITY MODEL                                                                    |
| +----------------------------------+  +----------------------------------------+ |
| | What an attacker sees            |  | What you see                           | |
| | Random ciphertext, wrapped keys, |  | Your original files                    | |
| | Argon2 password hashes           |  |                                        | |
| +----------------------------------+  +----------------------------------------+ |
+----------------------------------------------------------------------------------+
| USE CASES: [Students] [Faculty] [Small teams]                                    |
+----------------------------------------------------------------------------------+
| TECH STACK: React | TypeScript | FastAPI | Python | Supabase | PostgreSQL       |
+----------------------------------------------------------------------------------+
| MEET THE TEAM: [Member 1] [Member 2] [Member 3] [Meet the team →]                |
+----------------------------------------------------------------------------------+
| FAQ PREVIEW: [What is hybrid encryption? v] [Is DES secure? v]                  |
|              [Can the server read my files? v] [What if a share expires? v]     |
| [View all FAQs]                                                                  |
+----------------------------------------------------------------------------------+
| START SHARING SECURELY IN UNDER A MINUTE. [Create your account] [Contact us]     |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 2. Features — `/features`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| EVERYTHING YOU NEED TO SHARE FILES SAFELY                                        |
| Encryption, controlled access, integrity checks and a complete audit trail.      |
| [Get started]                                                                    |
+----------------------------------------------------------------------------------+
| [Encryption] [Sharing] [Integrity] [Expiry] [Audit] [Accounts] [Upgradeable]    |
+----------------------------------------------------------------------------------+
| ENCRYPTION                                                                        |
| DES-CBC · Random key and IV per file · PKCS#7 padding · Plaintext never stored  |
| [How encryption works →]                                                         |
+----------------------------------------------------------------------------------+
| CONTROLLED SHARING                                                                |
| Share with registered users · View or Download permissions                      |
+----------------------------------------------------------------------------------+
| INTEGRITY CHECK                                                                   |
| HMAC-SHA-256 · SHA-256 fingerprint · Modified files are rejected                |
| [See the integrity check →]                                                      |
+----------------------------------------------------------------------------------+
| EXPIRING ACCESS                                                                   |
| Set an expiry date/time or revoke access immediately                            |
+----------------------------------------------------------------------------------+
| AUDIT TRAIL                                                                        |
| File events, failed logins, denied access and integrity-failure alerts           |
+----------------------------------------------------------------------------------+
| ACCOUNT SECURITY                                                                  |
| Argon2id password hashing · Lockout after failed attempts · 30-minute sessions  |
+----------------------------------------------------------------------------------+
| UPGRADEABLE CRYPTO                                                                |
| Cipher-suite layer designed to allow a future DES → AES-256 change              |
+----------------------------------------------------------------------------------+
| COMPARISON TABLE                                                                   |
| Feature                  | Typical upload site | SecureShare                    |
| Encrypted at rest        |         ...         |       ✓                        |
| Per-file keys            |         ...         |       ✓                        |
| Tamper detection         |         ...         |       ✓                        |
| Expiring shares          |         ...         |       ✓                        |
| Audit log                |         ...         |       ✓                        |
+----------------------------------------------------------------------------------+
| [Create account]                                                                  |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 3. How It Works — `/how-it-works`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| HOW SECURESHARE WORKS                                                             |
| Follow the file from upload through encryption, sharing and verified download.   |
+----------------------------------------------------------------------------------+
| [Upload flow] [Download flow] [Key management] [Integrity check] [DES explained]|
+----------------------------------------------------------------------------------+
| UPLOAD FLOW (default tab)                                                        |
| [Choose file] → [SHA-256 fingerprint] → [Generate DES key + HMAC key + IV]       |
|      → [DES-CBC encrypt] → [HMAC tag] → [RSA wraps keys] → [Store ciphertext]    |
| [Next: Download flow →]                                                         |
+----------------------------------------------------------------------------------+
| SECURITY MODEL                                                                    |
| Threat                  | Protection                                             |
| Stolen database         | Wrapped keys; password hashes                          |
| Stolen storage          | Ciphertext only                                        |
| Network sniffing        | TLS                                                    |
| File tampering           | HMAC verification before decryption                    |
| Brute force              | Argon2id and login lockout                            |
+----------------------------------------------------------------------------------+
| ENCRYPTION | KEY PROTECTION | INTEGRITY | PASSWORDS | TRANSPORT                  |
| Short explanation blocks, each with its own anchor                              |
+----------------------------------------------------------------------------------+
| LIMITATIONS                                                                       |
| DES has a 56-bit key and is used for academic purposes. This is server-side      |
| encryption, not end-to-end encryption. The design can be upgraded to AES-256.   |
| [Try it yourself]                                                                |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

Other tab content:
- **Download flow:** Permission check → RSA unwraps keys → verify HMAC → decrypt → compare SHA-256 → send file. Controls: `[← Prev] [Next →]`.
- **Key management:** Key hierarchy diagram plus a table for each key's size, storage location and lifetime.
- **Integrity check:** `Ciphertext: [hex string] [Flip a bit] [Reset]`; status changes to `HMAC mismatch: download blocked`.
- **DES explained:** 64-bit block, 16 Feistel rounds, 56-bit key, S-boxes and CBC-mode diagram.

## 4. About & Team — `/about`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| ABOUT SECURESHARE                                                                 |
| A Network Security project by three B.Tech students                              |
+----------------------------------------------------------------------------------+
| THE PROJECT                                                                       |
| Problem statement and short introduction from the project synopsis               |
| [Download synopsis (PDF)]                                                        |
+----------------------------------------------------------------------------------+
| PROJECT OBJECTIVES                                                                |
| [1. Objective] [2. Objective] [3. Objective] [4. Objective]                     |
| [5. Objective] [6. Objective] [7. Objective] [8. Objective]                     |
+----------------------------------------------------------------------------------+
| MEET THE TEAM                                                                     |
| +----------------+ +----------------+ +----------------+                         |
| | Photo/Initials | | Photo/Initials | | Photo/Initials |                         |
| | Shazan         | | Shivam Ojha    | | Shivam         |                         |
| | Roll number    | | Roll number    | | Roll number    |                         |
| | Role           | | Role           | | Role           |                         |
| | [GitHub] [in]  | | [GitHub] [in]  | | [GitHub] [in]  |                         |
| +----------------+ +----------------+ +----------------+                         |
+----------------------------------------------------------------------------------+
| FACULTY MENTOR: [Name] [Designation] [Department]                                |
+----------------------------------------------------------------------------------+
| TECHNOLOGY STACK: Frontend | Backend | Database | Storage | Cryptography         |
+----------------------------------------------------------------------------------+
| PROJECT TIMELINE                                                                   |
| Requirements → Design → Auth → Encryption → Sharing → Audit → Testing → Report  |
+----------------------------------------------------------------------------------+
| REFERENCES: [1] ... [14]                                                         |
| [Contact the team]                                                               |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 5. FAQ — `/faq`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| FREQUENTLY ASKED QUESTIONS                                                        |
| [ Search questions ______________________________________________ ]              |
+----------------------------------------------------------------------------------+
| [General] [Security] [Sharing] [Account]                                         |
+----------------------------------------------------------------------------------+
| [What is SecureShare? .............................................. v]          |
| [Who built it? ..................................................... v]          |
| [Is it free? ....................................................... v]          |
| Expanded answer appears here.                                         [Copy link] |
+----------------------------------------------------------------------------------+
| STILL HAVE QUESTIONS?                                                            |
| Contact our team for help. [Contact us]                                          |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 6. Contact — `/contact`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| CONTACT THE TEAM                                                                  |
| Send a question, bug report or project feedback.                                 |
+-------------------------------------------+--------------------------------------+
| CONTACT FORM                              | CONTACT INFORMATION                  |
| Full name * [________________________]    | Email: team email                    |
| Email *      [________________________]   | University address                   |
| Subject *    [General question       v]   | GitHub repository                    |
| Message *                                | Response time: within 2 working days|
| [____________________________________]   |                                      |
| [____________________________________]   |                                      |
| 0 / 2000                                  |                                      |
| [ ] I agree to the Privacy Policy         |                                      |
| [Send message]                            |                                      |
+-------------------------------------------+--------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 7. Privacy Policy — `/privacy`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| PRIVACY POLICY                                     Last updated: [date]           |
+----------------------------+-----------------------------------------------------+
| ON THIS PAGE               | WHAT WE COLLECT                                     |
| • Information collected    | Name, email and account information                |
| • File protection          | HOW FILES ARE PROTECTED                            |
| • Storage                  | Files are encrypted before storage                 |
| • Retention                | WHERE DATA IS STORED                               |
| • Your rights              | Supabase storage and database region              |
| • Contact                  | RETENTION AND DELETION                             |
|                            | YOUR RIGHTS                                         |
|                            | CONTACT                                             |
|                            | [Print]                                             |
+----------------------------+-----------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 8. Terms of Use — `/terms`

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
| TERMS OF USE                                        Last updated: [date]          |
+----------------------------+-----------------------------------------------------+
| ON THIS PAGE               | ACADEMIC PROJECT DISCLAIMER                         |
| • Disclaimer               | ACCEPTABLE USE                                      |
| • Acceptable use           | Do not upload illegal content or malware           |
| • File limits              | FILE SIZE AND USAGE LIMITS                         |
| • No warranty              | NO WARRANTY                                        |
| • Account termination      | ACCOUNT TERMINATION                                |
| • Contact                  | CONTACT                                             |
|                            | [Print]                                             |
+----------------------------+-----------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## 9. Log in — `/login`

```text
+----------------------------------------------------------------------------------+
| [shield-lock] SecureShare                                                        |
+----------------------------------------------------------------------------------+
|                              +--------------------------------------+             |
|                              | WELCOME BACK                        |             |
|                              | [Session / logout / registered note] |             |
|                              |                                      |             |
|                              | Email                                |             |
|                              | [________________________________]   |             |
|                              | Password                             |             |
|                              | [______________________________] [◉] |             |
|                              | [Log in]                             |             |
|                              | Forgot password?                     |             |
|                              | Don't have an account? [Create one] |             |
|                              | [← Back to home]                    |             |
|                              +--------------------------------------+             |
+----------------------------------------------------------------------------------+
| Privacy · Terms                                                                    |
+----------------------------------------------------------------------------------+
```

## 10. Create account — `/register`

```text
+----------------------------------------------------------------------------------+
| [shield-lock] SecureShare                                                        |
+----------------------------------------------------------------------------------+
|                              +--------------------------------------+             |
|                              | CREATE YOUR ACCOUNT                 |             |
|                              | Full name                            |             |
|                              | [________________________________]   |             |
|                              | Email                                |             |
|                              | [________________________________]   |             |
|                              | Password                             |             |
|                              | [______________________________] [◉] |             |
|                              | Strength: [██████------]             |             |
|                              | [✓ 10+ characters] [✓ Letter]        |             |
|                              | [✓ Number] [✓ Not your email]        |             |
|                              | Confirm password                     |             |
|                              | [________________________________]   |             |
|                              | [ ] Agree to Terms and Privacy       |             |
|                              | [Create account]                     |             |
|                              | Already registered? [Log in]        |             |
|                              +--------------------------------------+             |
+----------------------------------------------------------------------------------+
| Privacy · Terms                                                                    |
+----------------------------------------------------------------------------------+
```

## 11. Forgot password — `/forgot-password` (optional)

```text
+----------------------------------------------------------------------------------+
| [SecureShare]                                                                     |
+----------------------------------------------------------------------------------+
|                    +------------------------------------------+                  |
|                    | FORGOT YOUR PASSWORD?                    |                  |
|                    | Enter your email to request a reset link.|                  |
|                    | Email [____________________________]     |                  |
|                    | [Send reset link]                        |                  |
|                    | [← Back to log in]                       |                  |
|                    +------------------------------------------+                  |
+----------------------------------------------------------------------------------+
| Privacy · Terms                                                                    |
+----------------------------------------------------------------------------------+
```

## 12. Reset password — `/reset-password?token=...` (optional)

```text
+----------------------------------------------------------------------------------+
| [SecureShare]                                                                     |
+----------------------------------------------------------------------------------+
|                    +------------------------------------------+                  |
|                    | SET A NEW PASSWORD                       |                  |
|                    | New password [____________________] [◉]  |                  |
|                    | Confirm password [____________________]  |                  |
|                    | [Set new password]                       |                  |
|                    | Error state: link invalid or expired     |                  |
|                    | [Request a new link]                     |                  |
|                    +------------------------------------------+                  |
+----------------------------------------------------------------------------------+
| Privacy · Terms                                                                    |
+----------------------------------------------------------------------------------+
```

## Shared layout: Logged-in application pages

```text
+----------------------------------------------------------------------------------+
| [☰] [SecureShare] [Search files........................] [+ Upload] [Bell 3] [SK v]|
+----------------------+-----------------------------------------------------------+
| SIDEBAR              | Breadcrumb: Dashboard / Current page                     |
| Dashboard            | PAGE TITLE                         [Primary action]       |
| My files              | Subtitle                                                  |
| Shared with me        +-----------------------------------------------------------+
| Shared by me          | TABS (if applicable)                                      |
| Activity log          +-----------------------------------------------------------+
| Notifications (3)     |                                                           |
| Settings              | PAGE CONTENT: tables, cards, forms or timelines            |
| Help                  |                                                           |
|----------------------|                                                           |
| Storage usage         |                                                           |
| 12.4 MB / 500 MB      |                                                           |
| [=========---------]  |                                                           |
| [Log out]             +-----------------------------------------------------------+
|                      | © 2026 SecureShare · Privacy · Terms · Help · v1.0.0      |
+----------------------+-----------------------------------------------------------+
```

## 13. Dashboard — `/app/dashboard`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Dashboard                          [+ Upload file]       |
|                      | Good [morning/afternoon/evening], [Name]                 |
|                      | Last login: [date, time, IP]                              |
|                      +-----------------------------------------------------------+
|                      | ONBOARDING (new accounts only)                           |
|                      | [ ] Upload first file [ ] Share [ ] View encryption      |
|                      | [ ] Check activity log                         [Dismiss] |
|                      +-----------------------------------------------------------+
|                      | [My files: 12] [Storage: 12.4 MB]                         |
|                      | [Shared by me: 4] [Shared with me: 3]                     |
|                      +-----------------------------------------------------------+
|                      | RECENT FILES                          [View all →]        |
|                      | Name          Size       Uploaded       Shares   Actions  |
|                      | report.pdf    20 KB      2 hours ago       1      [↓] [⋮] |
|                      | notes.docx    40 KB      Yesterday         0      [↓] [⋮] |
|                      +-----------------------------------------------------------+
|                      | RECENTLY SHARED WITH YOU               [View all →]      |
|                      | File          Owner          Permission        Expiry      |
|                      +-----------------------------------------------------------+
|                      | SECURITY ALERTS — LAST 7 DAYS                           |
|                      | [Failed logins] [Access denied] [Expired] [Integrity]     |
|                      | [View activity log]                                      |
|                      +-----------------------------------------------------------+
|                      | ACCOUNT SECURITY                                         |
|                      | Password: Argon2id · Session expires in [N] min            |
|                      | [Change password]                                        |
+----------------------+-----------------------------------------------------------+
```

## 14. Files — My files `/app/files/mine`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / My files                         [+ Upload]      |
|                      | [My files (12)] [Shared with me (3)] [Shared by me (4)]  |
|                      +-----------------------------------------------------------+
|                      | [Search files____________] [Type v] [Sort v] [List|Grid]|
|                      | [ ] Download selected    [Delete selected]              |
|                      +-----------------------------------------------------------+
|                      | □ | Name          | Size | Uploaded | Shared with | ⋮    |
|                      | □ | report.pdf    | 20KB | 2h ago   | 2 people    | ⋮    |
|                      | □ | notes.docx    | 40KB | 1d ago   | Private     | ⋮    |
|                      | □ | budget.xlsx   | 80KB | 3d ago   | Private     | ⋮    |
|                      +-----------------------------------------------------------+
|                      | Showing 1–20 of [total]        [← Prev] [1] [2] [Next →]|
+----------------------+-----------------------------------------------------------+
```
Row menu: `[Open] [Download] [Share] [Rename] [Encryption details] [Activity] [Delete]`.
Empty state: `No files yet. Upload your first file and it will be encrypted automatically. [Upload a file]`.

## 15. Files — Shared with me `/app/files/shared-with-me`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / Shared with me                                    |
|                      | [My files] [Shared with me (3)] [Shared by me]            |
|                      +-----------------------------------------------------------+
|                      | [Search shared files____________________]                |
|                      +-----------------------------------------------------------+
|                      | Name        | Owner email | Permission | Expires | Actions|
|                      | report.pdf  | owner@...   | Download   | 2 days  | [Open] |
|                      | notes.docx  | owner@...   | View       | Never   | [Open] |
|                      |             |             |            |         | [Remove]|
|                      +-----------------------------------------------------------+
|                      | [← Prev]                         Page 1 of [n] [Next →]  |
+----------------------+-----------------------------------------------------------+
```
Empty state: `Nothing shared with you yet.`

## 16. Files — Shared by me `/app/files/shared-by-me`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / Shared by me                                      |
|                      | [My files] [Shared with me] [Shared by me (4)]            |
|                      +-----------------------------------------------------------+
|                      | Status: [All] [Active] [Expired] [Revoked]              |
|                      +-----------------------------------------------------------+
|                      | File       | Recipient | Permission | Expires | Status   |
|                      | report.pdf | user@...  | Download   | Nov 3   | Active   |
|                      | notes.docx | user@...  | View       | —       | Revoked  |
|                      | Actions: [Edit] [Revoke] [Re-activate] [Open file]       |
|                      +-----------------------------------------------------------+
|                      | [← Prev]                         Page 1 of [n] [Next →]  |
+----------------------+-----------------------------------------------------------+
```
Empty state: `You haven't shared any files. [Go to My files]`.

## 17. File details — Overview `/app/files/:fileId/overview`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / report.pdf                    [Download] [Share]  |
|                      | report.pdf · PDF · 20 KB · Uploaded by [owner] · [date] |
|                      | Access: [Owner / Can download / View only] · Expiry: ... |
|                      +-----------------------------------------------------------+
|                      | [Overview] [Sharing] [Encryption] [Activity]             |
|                      +-----------------------------------------------------------+
|                      | FILE DETAILS                                             |
|                      | Name           report.pdf                                |
|                      | Type           PDF                                      |
|                      | Size           20 KB                                    |
|                      | Uploaded       [date/time]                              |
|                      | Owner          [email/name]                             |
|                      | Your permission [Owner / Download / View only]          |
|                      | Expiry         [date or Never]                          |
|                      +-----------------------------------------------------------+
|                      | SHA-256 FINGERPRINT                                      |
|                      | [a1b2c3...________________________________] [Copy]       |
|                      | [✓ Integrity is verified on every download]              |
+----------------------+-----------------------------------------------------------+
```
Owner header actions also include `[Rename] [Delete]`. Recipient view has `[Remove from my list]` and no owner-only tabs.

## 18. File details — Sharing `/app/files/:fileId/sharing`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / report.pdf / Sharing                              |
|                      | [Overview] [Sharing] [Encryption] [Activity]             |
|                      +-----------------------------------------------------------+
|                      | SHARE THIS FILE                                            |
|                      | Recipient email [____________________________]            |
|                      | Permission [Can download v]                                |
|                      | Expiry     [Never v]                                      |
|                      | [Share]                                                   |
|                      +-----------------------------------------------------------+
|                      | PEOPLE WITH ACCESS                                        |
|                      | Person/email | Permission v | Expiry | Status | [Revoke] |
|                      | You (owner)  | Owner        | —      | Active | —        |
|                      | user@...     | Download v   | Nov 3  | Active | [Revoke] |
+----------------------+-----------------------------------------------------------+
```

## 19. File details — Encryption `/app/files/:fileId/encryption`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / report.pdf / Encryption                           |
|                      | [Overview] [Sharing] [Encryption] [Activity]             |
|                      +-----------------------------------------------------------+
|                      | CRYPTOGRAPHY DETAILS                                       |
|                      | Cipher suite: DES-CBC-HMAC-SHA256                          |
|                      | IV: [hex value_________________________] [Copy IV]        |
|                      | HMAC tag: [hex value____________________] [Copy tag]      |
|                      | Wrapped key size: 256 B                                    |
|                      | Key ID: [kek-2026-01]                                     |
|                      | Ciphertext size: [value] · Plaintext size: [value]        |
|                      | Storage: Supabase Storage · private bucket                |
|                      | Keys are never shown.                                     |
|                      | [How does this work? →]                                   |
+----------------------+-----------------------------------------------------------+
```

## 20. File details — Activity `/app/files/:fileId/activity`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Files / report.pdf / Activity                 [Export CSV]|
|                      | [Overview] [Sharing] [Encryption] [Activity]             |
|                      +-----------------------------------------------------------+
|                      | FILE ACTIVITY                                             |
|                      | [date/time] FILE_UPLOAD by you                             |
|                      | [date/time] FILE_SHARE with user@...                      |
|                      | [date/time] FILE_DOWNLOAD by user@...                     |
|                      | [date/time] INTEGRITY_FAILURE (if any)                    |
|                      | [Load more]                                               |
+----------------------+-----------------------------------------------------------+
```

## 21. Upload page — `/app/upload`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Upload files                                              |
|                      | Encrypt and upload files securely. Max 25 MB per file.   |
|                      +-----------------------------------------------------------+
|                      | +-------------------------------------------------------+ |
|                      | | DROP FILES HERE                                      | |
|                      | | Drag and drop files, or [Browse files]               | |
|                      | | Supported: PDF, TXT, DOCX, XLSX, PPTX, PNG, JPG, ZIP | |
|                      | +-------------------------------------------------------+ |
|                      | FILE QUEUE                                               |
|                      | File name      Size    Progress        Status    [Remove]|
|                      | report.pdf     20 KB   [██████----]    Waiting   [×]     |
|                      | notes.docx     40 KB   [----------]    Waiting   [×]     |
|                      | [Encrypt & upload]                                        |
|                      | After success: [Share] [View]                             |
|                      | [Done]                                                    |
+----------------------+-----------------------------------------------------------+
```

## 22. Activity log — `/app/activity/:tab`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Activity log                           [Export CSV] [↻]  |
|                      | [All] [Sign-ins] [File activity] [Alerts]                 |
|                      +-----------------------------------------------------------+
|                      | Date range [Last 7 days v] Event type [All v]             |
|                      +-----------------------------------------------------------+
|                      | Time | Event | Actor | File | IP | Device | Details ▸    |
|                      | ...  | LOGIN_SUCCESS | You | — | ... | Chrome | ▸       |
|                      | ...  | FILE_UPLOAD   | You | report.pdf | ... | ▸       |
|                      | ...  | ACCESS_DENIED | User | report.pdf | ... | ▸       |
|                      | [Load more]                                               |
+----------------------+-----------------------------------------------------------+
```

## 23. Notifications — `/app/notifications/:tab`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Notifications                         [Mark all as read] |
|                      | [All] [Unread]                                           |
|                      +-----------------------------------------------------------+
|                      | ● Shivam shared report.pdf with you                       |
|                      |   Permission: Can download · 5 minutes ago               |
|                      | ○ Your file report.pdf was downloaded                    |
|                      |   1 hour ago                                              |
|                      | ● Security alert: account locked                         |
|                      |   Yesterday                                               |
|                      | Each item opens the linked file/activity page             |
+----------------------+-----------------------------------------------------------+
```

## 24. Settings — Profile `/app/settings/profile`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Settings                                                  |
|                      | [Profile] [Security] [Preferences] [Danger zone]          |
|                      +-----------------------------------------------------------+
|                      | PROFILE                                                   |
|                      | Avatar: [SK]                                             |
|                      | Full name [Shazan Khan________________________]          |
|                      | Email     shazan@example.com (read-only)                  |
|                      | Member since [date]                                      |
|                      | [Cancel] [Save changes]                                  |
+----------------------+-----------------------------------------------------------+
```

## 25. Settings — Security `/app/settings/security`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Settings / Security                                       |
|                      | [Profile] [Security] [Preferences] [Danger zone]          |
|                      +-----------------------------------------------------------+
|                      | CHANGE PASSWORD                                           |
|                      | Current password [________________________] [◉]          |
|                      | New password     [________________________] [◉]          |
|                      | Strength: [██████----]                                    |
|                      | Confirm password [________________________]              |
|                      | [Update password]                                        |
|                      +-----------------------------------------------------------+
|                      | Passwords are hashed with Argon2id.                      |
|                      | Last login: [time/IP] · Failed attempts: [n]             |
|                      | Session expires: [time]                                  |
|                      | [View sign-in history] [Log out]                         |
+----------------------+-----------------------------------------------------------+
```

## 26. Settings — Preferences `/app/settings/preferences`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Settings / Preferences                                    |
|                      | [Profile] [Security] [Preferences] [Danger zone]          |
|                      +-----------------------------------------------------------+
|                      | THEME: [Light] [Dark] [System]                            |
|                      | Date format: [Relative v]                                 |
|                      | Default share expiry: [7 days v]                         |
|                      | NOTIFICATIONS                                             |
|                      | File shared with me                         [ ON ]         |
|                      | File downloaded                            [ ON ]         |
|                      | Security alerts                            [ ON ]         |
|                      | Preferences save automatically.                           |
+----------------------+-----------------------------------------------------------+
```

## 27. Settings — Danger zone `/app/settings/danger`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Settings / Danger zone                                    |
|                      | [Profile] [Security] [Preferences] [Danger zone]          |
|                      +-----------------------------------------------------------+
|                      | +-------------------------------------------------------+ |
|                      | | DANGER ZONE                                           | |
|                      | | Delete your account permanently deletes your files,   | |
|                      | | shares and notifications. Audit entries are anonymised.| |
|                      | | [Delete account permanently]                         | |
|                      | +-------------------------------------------------------+ |
+----------------------+-----------------------------------------------------------+
```

## 28. Help — `/app/help`

```text
+----------------------+-----------------------------------------------------------+
| APP SIDEBAR          | Help center                                               |
|                      | [Search help topics________________________________]     |
|                      +-----------------------------------------------------------+
|                      | QUICK GUIDES                                              |
|                      | [Upload a file v] [Share with expiry v]                  |
|                      | [Revoke access v] [Read activity log v]                  |
|                      | [What does "Integrity check failed" mean? v]             |
|                      | Expanded guide shows steps and screenshots.               |
|                      +-----------------------------------------------------------+
|                      | LINKS: [FAQ] [How it works] [Contact support]            |
|                      | KEYBOARD SHORTCUTS: / Search · U Upload · G D Dashboard   |
|                      | ? Keyboard shortcuts                                     |
+----------------------+-----------------------------------------------------------+
```

## 29. Optional Admin — `/app/admin/:tab` (extra scope only)

```text
+----------------------+-----------------------------------------------------------+
| ADMIN SIDEBAR        | Admin console                                             |
| Dashboard            | [Users] [System activity] [Contact messages] [Stats]     |
| Users                +-----------------------------------------------------------+
| System activity      | USERS TAB: Search users | Email | Role | Status | Actions |
| Contact messages     | [user@example.com] [user] [Active] [Lock] [Unlock]       |
| Stats                +-----------------------------------------------------------+
|                      | SYSTEM ACTIVITY: All audit events with filters            |
|                      | CONTACT MESSAGES: Message | Sender | Date | [Handled]    |
|                      | STATS: Total files | Storage | Events per day chart       |
+----------------------+-----------------------------------------------------------+
```

## 30. Not found — `*` / 404

```text
+----------------------------------------------------------------------------------+
| PUBLIC NAVBAR                                                                     |
+----------------------------------------------------------------------------------+
|                                  [404 illustration]                               |
|                                PAGE NOT FOUND                                     |
|                      The page you're looking for doesn't exist.                  |
|                   [Go home] [Go to dashboard] [Contact support]                  |
+----------------------------------------------------------------------------------+
| PUBLIC FOOTER                                                                     |
+----------------------------------------------------------------------------------+
```

## Shared modal wireframes

### Upload modal (from topbar and upload buttons)

```text
+--------------------------------------------------------------+
| UPLOAD FILES                                           [×]   |
| Drag and drop files here, or [Browse files]                  |
|--------------------------------------------------------------|
| report.pdf     20 KB   [████████--] Encrypting       [×]     |
| notes.docx     40 KB   [----------] Waiting          [×]     |
|--------------------------------------------------------------|
| Allowed file types · Max 25 MB per file                      |
| [Cancel]                                    [Encrypt & upload]|
+--------------------------------------------------------------+
| After upload: report.pdf [Encrypted ✓] [Share] [View]        |
|                                                [Done]        |
+--------------------------------------------------------------+
```

### Rename file modal

```text
+-----------------------------------------------+
| RENAME FILE                              [×]  |
| New file name                                  |
| [report-final.pdf__________________________]  |
| [Cancel]                         [Save name]  |
+-----------------------------------------------+
```

### Delete file modal

```text
+--------------------------------------------------+
| DELETE FILE                                  [×] |
| This permanently destroys the file and its keys. |
| Type the file name to confirm:                   |
| [report.pdf___________________________________]  |
| [Cancel]                         [Delete file]   |
+--------------------------------------------------+
```

### Edit share / revoke share modal

```text
+--------------------------------------------------+
| EDIT SHARING                                  [×]|
| Permission [Can download v]                       |
| Expiry     [7 days v]                             |
| [Cancel]                         [Save changes]  |
+--------------------------------------------------+

+--------------------------------------------------+
| REVOKE ACCESS                                  [×]|
| This recipient will no longer be able to access  |
| the shared file.                                  |
| [Cancel]                         [Revoke access] |
+--------------------------------------------------+
```

### Integrity failure modal

```text
+--------------------------------------------------+
| INTEGRITY CHECK FAILED                       [×] |
| The stored file may have been modified.           |
| Download was blocked and the event was logged.    |
| The owner has been notified.                      |
| [Close] [View activity]                           |
+--------------------------------------------------+
```

### Delete account modal

```text
+--------------------------------------------------+
| DELETE ACCOUNT                                [×]|
| This action is permanent. Your files and shares   |
| will be deleted.                                  |
| Type DELETE [______________________________]     |
| Current password [_________________________]     |
| [Cancel]                         [Delete account]|
+--------------------------------------------------+
```

### Session expiring modal

```text
+--------------------------------------------------+
| YOUR SESSION IS ABOUT TO EXPIRE                   |
| Your session will expire in about 2 minutes.      |
| [Log out]                         [Stay signed in]|
+--------------------------------------------------+
```

### Keyboard shortcuts modal

```text
+--------------------------------------------------+
| KEYBOARD SHORTCUTS                           [×] |
| /   Focus file search                             |
| U   Upload file                                   |
| G D Go to dashboard                               |
| G F Go to files                                   |
| ?   Open this shortcuts panel                     |
| [Close]                                           |
+--------------------------------------------------+
```

## Route redirects and global states

```text
Guest opens /app/*       → /login?next=<original-path>
Logged-in opens /login   → /app/dashboard
Logged-in opens /register→ /app/dashboard
/app                     → /app/dashboard
/app/files               → /app/files/mine
/app/files/:fileId       → /app/files/:fileId/overview
Unknown tab              → first valid tab
Recipient opens owner tab→ /app/files/:fileId/overview

+--------------------------------------------------------------+
| OFFLINE: You are offline                                     |
+--------------------------------------------------------------+
| ERROR: Something went wrong. [Retry]                         |
+--------------------------------------------------------------+
| LOADING: [skeleton row] [skeleton row] [skeleton row]         |
+--------------------------------------------------------------+
| EMPTY: No items yet. [Relevant action]                        |
+--------------------------------------------------------------+
```

## Notes for implementation

- Keep the public navbar and footer consistent across public pages.
- Keep the minimal centered layout for authentication pages.
- Keep the topbar, sidebar, breadcrumb, title row and compact footer consistent across `/app/*` pages.
- Use text-first wireframes as the basis for Figma or React component implementation; spacing and exact dimensions can be refined during visual design.
- The source specification includes an optional admin area. The core product has no admin panel unless you choose to implement the extra-scope version.
