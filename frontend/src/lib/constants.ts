export const APP_NAME = import.meta.env.VITE_APP_NAME ?? 'SecureShare'
export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB ?? 25)
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
export const STORAGE_QUOTA_BYTES = 500 * 1024 * 1024
export const GITHUB_URL = import.meta.env.VITE_GITHUB_URL ?? 'https://github.com/'
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL ?? 'secureshare.team@example.com'
export const APP_VERSION = 'v1.0.0'

export const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.docx', '.xlsx', '.pptx', '.png', '.jpg', '.jpeg', '.zip', '.csv']

export const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never' },
  { value: '1h', label: '1 hour' },
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'custom', label: 'Custom date & time' },
] as const

const EXPIRY_MS: Record<string, number> = { '1h': 3_600_000, '1d': 86_400_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 }

/** Turn an expiry choice into an ISO timestamp (or null for "never"). */
export function expiryToIso(choice: string, custom?: string): string | null {
  if (choice === 'never') return null
  if (choice === 'custom') return custom ? new Date(custom).toISOString() : null
  return new Date(Date.now() + (EXPIRY_MS[choice] ?? 0)).toISOString()
}

export const TEAM = [
  {
    name: 'Shazan',
    portrait: '/home/shazan.webp',
    roll: '2K24CSUN01301',
    role: 'Project & frontend lead',
    focus: 'Leads the project and the React frontend',
    initials: 'SZ',
    github: 'https://github.com/',
    linkedin: 'https://www.linkedin.com/',
    email: 'shazan@example.com',
  },
  {
    name: 'Shivam Ojha',
    portrait: '/home/shivam-ojha.png',
    roll: '2K25CSUL01009',
    role: 'Security & Cryptography Lead',
    focus: 'Leads application security and oversees all cryptographic algorithms',
    initials: 'SO',
    github: 'https://github.com/',
    linkedin: 'https://www.linkedin.com/',
    email: 'shivam.ojha@example.com',
  },
  {
    name: 'Shivam',
    portrait: '/home/shivam.png',
    roll: '2K25CSUL01005',
    role: 'Auth & Testing',
    focus: 'Authentication, test planning and testing',
    initials: 'SH',
    github: 'https://github.com/',
    linkedin: 'https://www.linkedin.com/',
    email: 'shivam@example.com',
  },
]
