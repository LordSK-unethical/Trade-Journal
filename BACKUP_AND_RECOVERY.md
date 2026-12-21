# Backup and Recovery

Backups stored in /var/backups/trade-journal, separate from app. Dedicated backup user. pg_dump custom format + tar.gz screenshots. Optional AES-256 encryption via openssl. Systemd timer daily. Restore via scripts/restore.sh to isolated DB first. Limitation: same-instance backups do not protect against complete volume failure.