# 05 — Database Architecture

> Engine: SQLite for dev/tests (`aiosqlite`), PostgreSQL for production (`psycopg`). Schema managed
> by Alembic (single initial migration `16469405e1d6`). (VERIFIED)

## Tables (from ORM models + migration)

### `users`
| Column | Type | Notes |
|---|---|---|
| id | int PK | autoincrement |
| login_id | varchar(64) | **unique**, indexed, not null |
| password_hash | varchar(255) | Argon2id string |
| is_active | boolean | default true |
| is_admin | boolean | default false |
| created_at / updated_at | timestamptz | server default now(); updated_at onupdate |
| last_login_at | timestamptz | nullable |

### `sessions`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| user_id | int FK → users.id **ON DELETE CASCADE** | indexed |
| session_token_hash | varchar(128) | **unique**, indexed (SHA-256 of token) |
| created_at | timestamptz | |
| expires_at | timestamptz | fixed expiry |
| last_activity_at | timestamptz | updated on each request |
| revoked_at | timestamptz | nullable (logout / password change) |

### `trades`
| Column | Type | Notes |
|---|---|---|
| id | int PK | |
| user_id | int FK → users.id CASCADE | indexed; every query filters on it |
| symbol | varchar(32) | indexed |
| direction | varchar(8) | BUY/SELL (Pydantic Literal) |
| trade_logic | text | not null, default "" |
| notes | text | nullable |
| entry_price / exit_price | numeric(20,8) | nullable |
| pnl | numeric(20,4) | nullable |
| pnl_currency | varchar(8) | default "USD" |
| commission | numeric(20,4) | nullable — stored, never used in analytics |
| stop_loss_pips / take_profit_pips | numeric(12,4) | nullable — stored only |
| status | varchar(16) | OPEN/CLOSED, indexed |
| outcome | varchar(16) | WIN/LOSS/BREAK_EVEN/OPEN, indexed |
| opened_at / closed_at | timestamptz | closed_at indexed |
| created_at / updated_at | timestamptz | |

### `tags`
`id` PK, `user_id` FK → users.id CASCADE (indexed), `name` varchar(64), `created_at`.
No unique constraint on (user_id, name) → duplicate tag names possible.

### `trade_tag_links` (M2M)
Composite PK (`trade_id`, `tag_id`), both FKs CASCADE.

### `trade_screenshots`
`id` PK, `user_id` FK CASCADE (indexed), `trade_id` FK → trades.id CASCADE (indexed),
`stored_filename` varchar(255) **unique**, `original_filename`, `mime_type` varchar(64),
`file_size` bigint, `width`/`height` int nullable, `created_at`.
Binary content lives on disk (`UPLOAD_DIR/{user_id}/{stored_filename}`), not in the DB.

### `symbol_meta`
`id` PK, `user_id` FK CASCADE, `symbol` varchar(32), `pip_size` numeric(20,8) default 0.0001,
`price_precision` int default 5, `created_at`, **unique(user_id, symbol)**.
No endpoint or UI uses this table. (VERIFIED)

### `audit_logs`
`id` PK, `user_id` FK → users.id **SET NULL**, `action` varchar(64) (indexed),
`resource_type`, `resource_id`, `details` text, `ip_address` varchar(64), `created_at` (indexed).
**Nothing in the application writes to it.** (VERIFIED)

## ER diagram (actual implementation)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has (CASCADE)"
    USERS ||--o{ TRADES : "owns (CASCADE)"
    USERS ||--o{ TAGS : "owns (CASCADE)"
    USERS ||--o{ TRADE_SCREENSHOTS : "owns (CASCADE)"
    USERS ||--o{ SYMBOL_META : "owns (CASCADE)"
    USERS ||--o{ AUDIT_LOGS : "writes (SET NULL)"
    TRADES ||--o{ TRADE_SCREENSHOTS : "has (CASCADE)"
    TRADES }o--o{ TAGS : "trade_tag_links (CASCADE)"

    USERS {
        int id PK
        string login_id UK
        string password_hash
        bool is_active
        bool is_admin
        datetime last_login_at
    }
    SESSIONS {
        int id PK
        int user_id FK
        string session_token_hash UK
        datetime expires_at
        datetime revoked_at
    }
    TRADES {
        int id PK
        int user_id FK
        string symbol
        string direction
        numeric pnl
        numeric commission
        string status
        string outcome
        datetime closed_at
    }
    TRADE_SCREENSHOTS {
        int id PK
        int user_id FK
        int trade_id FK
        string stored_filename UK
        string mime_type
        bigint file_size
    }
    TAGS {
        int id PK
        int user_id FK
        string name
    }
    SYMBOL_META {
        int id PK
        int user_id FK
        string symbol
        numeric pip_size
    }
    AUDIT_LOGS {
        int id PK
        int user_id FK
        string action
    }
```

## Integrity & isolation

- **User isolation**: every trade/tag/screenshot query filters on `user_id` (VERIFIED across routers).
  Screenshot file paths are derived from the authenticated `user.id`, never from client input.
- **Referential integrity**: FKs with explicit CASCADE on user-owned rows. SQLite requires
  `PRAGMA foreign_keys=ON` (not set anywhere) → cascade deletes are **not enforced on SQLite**
  (dev/tests). PostgreSQL enforces them. (VERIFIED by absence of pragma; INFERRED impact)
- **Orphaned file risk**: deleting a screenshot row removes the file; deleting a trade unlinks files;
  but a failed unlink is swallowed (`except Exception: pass`) → possible orphaned files on disk.
- **Schema drift**: `init_db()` (create_all) runs at startup *and* Alembic exists. In production the migration was applied; create_all is a no-op when tables match but can mask drift (create_all never alters existing tables).
- **Migration history**: single revision `16469405e1d6` ("initial"); no further revisions despite later model changes (none observed beyond the initial schema).
- **Backups**: `scripts/backup.sh` + systemd units exist; see 08. Same-instance storage limitation documented.
- **Connection lifecycle**: async engine held for process lifetime; sessions per request via `get_db`.

## Data integrity risks

1. `trades.outcome` is free-ish: enforced only by Pydantic at the API; no DB CHECK constraint → direct DB writes could store arbitrary values.
2. `status`/`outcome` can disagree (e.g., status OPEN with outcome WIN) — no cross-field validation. (VERIFIED: schemas validate each independently)
3. No unique (user_id, name) on tags.
4. `pnl_currency` unvalidated currency code; analytics ignore currency entirely.
5. SQLite dev DB does not enforce FK cascades → test results can differ from production behaviour.
