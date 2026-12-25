# Deploying ZenZoo

Every push to `main` is checked, packaged into two Docker images (API and admin), pushed to the
GitHub registry (ghcr.io), and released on the server by `deploy.sh`. The workflow is
`.github/workflows/deploy.yml`.

```
push to main -> check (typecheck, tests) -> build images -> ssh to server -> deploy.sh
                                                              pull -> migrate -> start -> health check
                                                              (unhealthy? start the previous version)
```

The server keeps the last 3 versions (`KEEP` in `deploy.sh`) for rolling back.

## One-time setup

### 1. The server (Lightsail or EC2, Ubuntu)

1. Install Docker (with the compose plugin).
2. Create a user for releases and give it the folder:
   ```sh
   sudo adduser --disabled-password deploy
   sudo usermod -aG docker deploy
   sudo mkdir /opt/zenzoo && sudo chown deploy:deploy /opt/zenzoo
   ```
   Being in the `docker` group is as powerful as root on this server, so guard this key well.
3. Make a key pair **only for deploying** (on your PC; it has no passphrase because Actions must use it,
   so keep it only in GitHub secrets):
   ```sh
   ssh-keygen -t ed25519 -f zenzoo-deploy -C github-actions-deploy -N ""
   ```
   Put `zenzoo-deploy.pub` in `/home/deploy/.ssh/authorized_keys` on the server, then delete the
   private file from your PC after saving it as a secret.
4. Copy `deploy/.env.production.example` to `/opt/zenzoo/.env`, fill it in, and run
   `chmod 600 /opt/zenzoo/.env`. Passwords: `openssl rand -hex 24`. `JWT_SECRET`: `openssl rand -hex 32`.
5. Point two DNS names (for example `admin.` and `api.` under your domain) at the server's address
   **before** the first release, or HTTPS certificates cannot be issued.
6. Firewall: open ports 80 and 443 to everyone. Port 22 is the awkward one: GitHub's runners use
   changing addresses, so a rule "my IP only" blocks releases. Keep it open to everyone with
   password login off (key only), or use a self-hosted runner / private network later.

### 2. GitHub settings (repository → Settings)

Secrets (Settings → Secrets and variables → Actions):

| Name | Value |
|---|---|
| `SSH_HOST` | the server's public address |
| `SSH_USER` | `deploy` |
| `SSH_PRIVATE_KEY` | contents of the private deploy key |

The server's public key is not a secret: it is pinned in `deploy/known_hosts` under the name
`zenzoo-server`. For a new server, replace it with that server's `ssh-keyscan -t ed25519 <address>`
line (address changed to `zenzoo-server`) after checking the fingerprint matches.

Variable (same page, Variables tab):

| Name | Value |
|---|---|
| `API_URL` | `https://api.example.com` (your API address; it is built into the admin app) |

Also create an environment called `production` (Settings → Environments). Optionally add yourself
as a required reviewer to approve each release.

### 3. First release

Push to `main`. The first run also creates the database (the migrations create the `app_role`
login; `deploy.sh` then sets its password from `.env`). Check `https://<API_DOMAIN>/health`.

### The current server

This server was first started by hand from `~/ZenZoo/deploy`, so its containers and data volumes are
named `deploy_...`. Its `/opt/zenzoo/.env` therefore has `COMPOSE_PROJECT_NAME=deploy`.
**Never remove that line:** without it, compose starts a second, empty database.

Until the `API_URL` variable is set in GitHub, a push to `main` runs the checks only.

## Things to know

- **A rollback does not undo database migrations.** Write each migration so the previous
  version still works with it (add first, remove in a later release).
- **Lint errors block a release** (two hook warnings in the admin app remain). The till app
  (`apps/pos`) is left out of lint and the type check because it has a type error in
  `packages/ui-native`. Fix it, then remove `--filter=!@zenzoo/pos` in the workflow.
- **The API runs through `tsx`** because the shared packages ship TypeScript source.
- **Session cookie:** the sign-in cookie in `server/api/src/app.ts` is not marked `secure`.
  Set `secure: true` for production before real users sign in.
- **Backups are not part of this.** Add a nightly `pg_dump` copied off the server, and test a restore.
- **Creating the first account** on the production database is not covered here.
- Manual rollback: `cd /opt/zenzoo && IMAGE_TAG=$(cat .previous_tag) docker compose up -d api admin`.
  Also set `IMAGE_TAG` in `.env` to that version, or the next hand-run command brings the new one back.
