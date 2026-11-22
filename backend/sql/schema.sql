-- =========================================================
-- SecureShare schema for Supabase Postgres  (source of truth: do not use create_all in production)
-- Run once in: Dashboard -> SQL Editor -> New query -> Run
-- Safe to re-run: every statement is idempotent.
--
-- Differences from the first draft in the specification:
--   * users.prev_login_at / users.prev_login_ip  - the sign-in BEFORE the current one, shown as "Last login".
--   * users.supabase_user_id - links an account to a Supabase Auth identity (Google sign-in).
--   * the Supabase-role statements are wrapped in a check, so the script also runs on a plain local Postgres.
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
    prev_login_at       timestamptz,
    prev_login_ip       varchar(45),
    password_changed_at timestamptz  not null default now(),
    supabase_user_id    uuid unique,                        -- auth.users.id for Google sign-in accounts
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
    iv                 bytea        not null,                -- 8 bytes for DES, 12 for AES-GCM
    hmac_tag           bytea        not null,                -- 32 bytes (HMAC-SHA-256) or 16 (GCM tag)
    wrapped_key        bytea        not null,                -- RSA-OAEP(key material), 256 bytes; empty once crypto-shredded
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
    user_id     bigint references public.users(id) on delete set null,   -- set null = anonymised after account deletion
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

-- ---------- password_reset_tokens (optional feature: needs an e-mail service) ----------
create table if not exists public.password_reset_tokens (
    id         bigint generated always as identity primary key,
    user_id    bigint not null references public.users(id) on delete cascade,
    token_hash char(64)    not null unique,                 -- sha256 of the emailed token
    expires_at timestamptz not null,
    used_at    timestamptz,
    created_at timestamptz not null default now()
);

-- ---------- for databases created from an earlier version of this file ----------
alter table public.users add column if not exists prev_login_at timestamptz;
alter table public.users add column if not exists prev_login_ip varchar(45);
alter table public.users add column if not exists supabase_user_id uuid unique;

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

-- Wrapped so the script also runs on a plain Postgres that has no Supabase roles.
do $$
begin
    if exists (select 1 from pg_roles where rolname = 'anon') then
        revoke all on all tables    in schema public from anon;
        revoke all on all sequences in schema public from anon;
        revoke execute on function public.set_updated_at() from anon;
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
        revoke all on all tables    in schema public from authenticated;
        revoke all on all sequences in schema public from authenticated;
        revoke execute on function public.set_updated_at() from authenticated;
    end if;
end $$;
revoke execute on function public.set_updated_at() from public;

-- Verify: every row should show rowsecurity = true
select tablename, rowsecurity from pg_tables where schemaname = 'public' order by tablename;
