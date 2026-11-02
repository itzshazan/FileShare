/**
 * Static copy for the public pages. Replace the objectives and references
 * with the exact text from the project synopsis before submission.
 */

export type FaqCategory = 'general' | 'security' | 'sharing' | 'account'

export interface Faq {
  id: string
  category: FaqCategory
  q: string
  a: string
}

export const FAQ_TABS: { id: FaqCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'security', label: 'Security' },
  { id: 'sharing', label: 'Sharing' },
  { id: 'account', label: 'Account' },
]

export const FAQS: Faq[] = [
  {
    id: 'q-what-is-secureshare',
    category: 'general',
    q: 'What is SecureShare?',
    a: 'SecureShare is a file-sharing web app built as a Network Security project. Every file is encrypted with DES-CBC before it is stored, its keys are wrapped with RSA-2048, every download is checked with HMAC-SHA-256, and every security event is written to an audit log.',
  },
  {
    id: 'q-who-built-it',
    category: 'general',
    q: 'Who built it?',
    a: 'Three B.Tech students at Manav Rachna University: Shazan (crypto & backend), Shivam Ojha (auth, sharing & database) and Shivam (frontend & testing). See the About page for the full team and our faculty mentor.',
  },
  {
    id: 'q-is-it-free',
    category: 'general',
    q: 'Is it free?',
    a: 'Yes. SecureShare is an academic project and free to use. Each account gets 500 MB of encrypted storage and files up to 25 MB each.',
  },
  {
    id: 'q-what-is-hybrid-encryption',
    category: 'security',
    q: 'What is hybrid encryption?',
    a: 'Hybrid encryption combines a fast symmetric cipher with an asymmetric one. Your file is encrypted with a random DES key (symmetric, fast for large data), and that small key is then encrypted ("wrapped") with the server’s RSA-2048 public key. Only the RSA private key, kept outside the database, can unwrap it.',
  },
  {
    id: 'q-is-des-secure',
    category: 'security',
    q: 'Why DES, and is it secure?',
    a: 'DES is required by our course syllabus so we can study a real Feistel cipher end to end. Its 56-bit key is too short for modern threats, so we say so openly. The code uses a pluggable cipher-suite layer, so switching to AES-256-GCM is a single configuration change.',
  },
  {
    id: 'q-can-the-server-read-my-files',
    category: 'security',
    q: 'Can the server read my files?',
    a: 'The storage bucket and database only ever hold ciphertext and wrapped keys. The running FastAPI server can decrypt a file when an authorised user downloads it, because this is server-side encryption, not end-to-end encryption. A stolen database or storage bucket on its own reveals nothing readable.',
  },
  {
    id: 'q-what-if-file-is-edited',
    category: 'security',
    q: 'What happens if someone edits my stored file?',
    a: 'Every download recomputes an HMAC-SHA-256 tag over the IV and ciphertext before anything is decrypted. If even one bit changed, the tags differ, the download is blocked, an INTEGRITY_FAILURE event is logged and the owner is notified.',
  },
  {
    id: 'q-how-are-passwords-stored',
    category: 'security',
    q: 'How are passwords stored?',
    a: 'Passwords are hashed with Argon2id, a memory-hard algorithm that won the Password Hashing Competition. We never store or log the plain password. After 5 failed attempts the account locks for 15 minutes.',
  },
  {
    id: 'q-who-can-i-share-with',
    category: 'sharing',
    q: 'Who can I share with?',
    a: 'Any registered SecureShare user. Enter their email on the file’s Sharing tab, pick a permission and an optional expiry. Only the owner of a file can share it.',
  },
  {
    id: 'q-view-vs-download',
    category: 'sharing',
    q: 'What is the difference between View and Download?',
    a: 'View lets the recipient see the file in their list along with its details and fingerprint. Download also lets them decrypt and save the original file. Downloads are always verified first.',
  },
  {
    id: 'q-expiry-and-revoke',
    category: 'sharing',
    q: 'How do expiry and revoke work?',
    a: 'Every share can have an expiry date and time. After it passes, access is refused and the attempt is logged as ACCESS_EXPIRED. You can also revoke a share at any time from “Shared by me” or the file’s Sharing tab, and the change takes effect immediately.',
  },
  {
    id: 'q-can-recipient-reshare',
    category: 'sharing',
    q: 'Can a recipient re-share?',
    a: 'No. Only the file owner can create shares, so you always know exactly who has access. Recipients can remove a shared file from their own list.',
  },
  {
    id: 'q-locked-out',
    category: 'account',
    q: 'I’m locked out.',
    a: 'After 5 wrong passwords in a row your account locks for 15 minutes to stop brute-force attacks. Wait for the timer shown on the login page, then try again. The lockout is recorded in your activity log.',
  },
  {
    id: 'q-change-password',
    category: 'account',
    q: 'How do I change my password?',
    a: 'Go to Settings → Security, enter your current password and a new one (10+ characters with letters and numbers). You will be signed out everywhere and asked to log in again.',
  },
  {
    id: 'q-delete-account',
    category: 'account',
    q: 'How do I delete my account?',
    a: 'Go to Settings → Danger zone and choose “Delete account”. Your files are crypto-shredded (their wrapped keys are destroyed), and your shares and notifications are deleted. Audit entries are kept, anonymised.',
  },
]

export const HOME_FAQ_IDS = ['q-what-is-hybrid-encryption', 'q-is-des-secure', 'q-can-the-server-read-my-files', 'q-expiry-and-revoke']

export const OBJECTIVES = [
  'Encrypt every uploaded file with DES in CBC mode using a fresh random key and IV.',
  'Protect each file key with RSA-2048 (OAEP) so the database never holds a usable key.',
  'Detect tampering with HMAC-SHA-256 before any decryption takes place.',
  'Store passwords with Argon2id and lock accounts after repeated failures.',
  'Let owners share files with View or Download permission and optional expiry.',
  'Allow instant revocation of any share by the file owner.',
  'Log every security-relevant event in a searchable, exportable audit trail.',
  'Design the cipher layer so DES can be replaced with AES-256 without data migration code.',
]

export const TIMELINE = [
  { title: 'Requirement analysis', text: 'Threat model, user roles and the synopsis.' },
  { title: 'System design', text: 'Architecture, database schema and API contract.' },
  { title: 'Authentication', text: 'Argon2id hashing, JWT sessions and lockout.' },
  { title: 'Encryption', text: 'DES-CBC, HMAC tags and RSA key wrapping.' },
  { title: 'Sharing', text: 'Permissions, expiry and revocation.' },
  { title: 'Audit & alerts', text: 'Event log, notifications and dashboards.' },
  { title: 'Testing', text: 'Crypto unit tests, API tests and the tamper demo.' },
  { title: 'Report', text: 'Benchmarks, documentation and the final viva.' },
]

export const TECH_STACK = [
  { layer: 'Frontend', tech: 'React 19 · TypeScript · Vite · Tailwind CSS', detail: 'React Router, TanStack Query, React Hook Form + Zod' },
  { layer: 'Backend', tech: 'Python · FastAPI', detail: 'Pydantic, SQLAlchemy, slowapi rate limits' },
  { layer: 'Database', tech: 'Supabase PostgreSQL', detail: 'Session pooler, row-level security enabled' },
  { layer: 'Storage', tech: 'Supabase Storage', detail: 'Private bucket holding ciphertext only' },
  { layer: 'Cryptography', tech: 'PyCryptodome · cryptography · argon2-cffi', detail: 'DES-CBC, RSA-OAEP, HMAC-SHA-256, Argon2id' },
  { layer: 'Hosting', tech: 'Vercel · Render', detail: 'TLS everywhere, secrets kept out of the repo' },
]

export const REFERENCES = [
  { text: 'NIST, “Data Encryption Standard (DES),” FIPS PUB 46-3, 1999.', href: 'https://csrc.nist.gov/pubs/fips/46-3/final' },
  { text: 'M. Dworkin, “Recommendation for Block Cipher Modes of Operation,” NIST SP 800-38A, 2001.', href: 'https://doi.org/10.6028/NIST.SP.800-38A' },
  { text: 'R. Rivest, A. Shamir, L. Adleman, “A Method for Obtaining Digital Signatures and Public-Key Cryptosystems,” Commun. ACM, 1978.', href: 'https://doi.org/10.1145/359340.359342' },
  { text: 'W. Diffie, M. Hellman, “New Directions in Cryptography,” IEEE Trans. Inf. Theory, 1976.', href: 'https://doi.org/10.1109/TIT.1976.1055638' },
  { text: 'K. Moriarty et al., “PKCS #1: RSA Cryptography Specifications Version 2.2,” RFC 8017, 2016.', href: 'https://www.rfc-editor.org/rfc/rfc8017' },
  { text: 'H. Krawczyk, M. Bellare, R. Canetti, “HMAC: Keyed-Hashing for Message Authentication,” RFC 2104, 1997.', href: 'https://www.rfc-editor.org/rfc/rfc2104' },
  { text: 'NIST, “Secure Hash Standard (SHS),” FIPS PUB 180-4, 2015.', href: 'https://doi.org/10.6028/NIST.FIPS.180-4' },
  { text: 'M. Bellare, C. Namprempre, “Authenticated Encryption: Relations among Notions and Analysis of the Generic Composition Paradigm,” ASIACRYPT 2000.', href: 'https://doi.org/10.1007/3-540-44448-3_41' },
  { text: 'A. Biryukov et al., “Argon2 Memory-Hard Function for Password Hashing and Proof-of-Work Applications,” RFC 9106, 2021.', href: 'https://www.rfc-editor.org/rfc/rfc9106' },
  { text: 'E. Rescorla, “The Transport Layer Security (TLS) Protocol Version 1.3,” RFC 8446, 2018.', href: 'https://www.rfc-editor.org/rfc/rfc8446' },
  { text: 'E. Barker, A. Roginsky, “Transitioning the Use of Cryptographic Algorithms and Key Lengths,” NIST SP 800-131A Rev. 2, 2019.', href: 'https://doi.org/10.6028/NIST.SP.800-131Ar2' },
  { text: 'OWASP Foundation, “Password Storage Cheat Sheet.”', href: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html' },
  { text: 'W. Stallings, Cryptography and Network Security: Principles and Practice, 8th ed., Pearson, 2023.' },
  { text: 'Supabase, “Storage” and “Connect to your database” documentation.', href: 'https://supabase.com/docs' },
]
