# Deployment

Ubuntu LTS. Install PostgreSQL, Nginx, Python venv. Copy app to /opt/trade-journal. Create tradejournal/tradebackup users. Configure env file /etc/trade-journal/trade-journal.env. Run alembic upgrade head. Install systemd units from deployment/systemd. Configure Nginx from deployment/nginx. Enable HTTPS. See scripts.