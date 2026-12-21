# Database Design

Tables: users, sessions, trades, trade_screenshots, tags, trade_tag_links, symbol_meta, audit_logs. Financial fields use NUMERIC. All user-owned entities have user_id FK with cascade. Indexes on user_id, symbol, status, outcome, closed_at. Alembic manages schema.