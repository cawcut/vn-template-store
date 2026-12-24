# VN Template Store Development Guide

For published images and AWS deployment, see the [project README](README.md).

Run your own template store for the VN app. You publish V1 (VNT) templates
from VN straight to a server you control, and anyone can browse them on your
store's website and scan a QR code to use a template in VN. No account is
needed to browse.

Everything runs in one Docker container: a small SQLite database and the
uploaded files live in one folder on your machine.

- [What you need](#what-you-need)
- [Quick start](#quick-start)
- [Connect the VN app](#connect-the-vn-app)
- [Configuration](#configuration)
- [Making the store reachable](#making-the-store-reachable)
- [Data, backup and upgrades](#data-backup-and-upgrades)
- [Troubleshooting](#troubleshooting)
- [Development](#development)

## What you need

- A machine that stays on: a NAS, a home server, a VPS or a spare PC.
  Linux, macOS and Windows (WSL 2) all work.
- [Docker](https://docs.docker.com/get-docker/) with the Compose plugin
  (`docker compose version` should print a version).
- About 1 GB of RAM and enough disk for your templates. A VNT file is
  normally under 500 MB.
- An address your phone can reach. Either a domain name pointing at the
  machine (recommended, see
  [Making the store reachable](#making-the-store-reachable)), or the
  machine's LAN IP if you only use the store at home.

## Quick start

1. Get the code.

   ```bash
   git clone https://github.com/cawcut/vn-template-store.git
   cd vn-template-store
   ```

2. Create your settings file.

   ```bash
   cp .env.example .env
   ```

   Open `.env` and set at least these values:

   ```bash
   # How phones reach the store: scheme + host (+ port), no trailing slash.
   PUBLIC_URL=http://192.168.1.10:3000
   # The Store key you will type into VN. Generate one with:
   #   openssl rand -hex 32
   STORE_KEY=paste-the-generated-key-here
   # The name shown on your store's website.
   STORE_NAME=My Templates
   # Your admin account. You must change this password at the first sign-in.
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=a-temporary-password
   # Signs admin sessions. Generate one with:
   #   openssl rand -base64 32
   AUTH_SECRET=paste-the-generated-secret-here
   ```

3. Start the store.

   ```bash
   docker compose up -d --build
   ```

   The first build takes a few minutes. Later starts take seconds.

4. Check that it runs.

   ```bash
   curl http://localhost:3000/healthz
   ```

   It should answer `{"ok":true}`. Open `PUBLIC_URL` in a browser to see the
   store's website.

`STORE_KEY` and `STORE_NAME` are only read on the very first start. After
that they are kept in the database, so changing them in `.env` has no
effect. Change the store name or rotate the Store key on `/admin`. Rotating the key invalidates the old one immediately.

## Connect the VN app

In VN, open **Publish Template** and choose **Upload to: My template store**.

| Field | What to enter |
|---|---|
| Host address | Your `PUBLIC_URL`, e.g. `https://store.example.com` or `http://192.168.1.10:3000` |
| Store key | The `STORE_KEY` from your first start |
| Store name | Any label you like. It is only a note on your phone and is not uploaded |

Tap **Verify**. VN shows your store's name if the address and key are
right. Then publish as usual. The template appears on your store's website
straight away, with no review step.

To use a template, visitors open it on your website and either scan its QR
code with VN or tap **Use Template in VN App** on their phone.

## Manage the store from an AI assistant or a script

On the admin page, open **Settings → API Access** and create an API token.
The token is shown once; the dialog also shows ready-to-copy setup for the
clients below. With no tokens, this access is off. Revoke a token there to
cut it off at once.

Replace `https://store.example.com` with your `PUBLIC_URL` and `vnts_xxx`
with your token.

**AI assistants (MCP).** The assistant can list, edit, list or unlist,
batch edit and delete templates, manage categories and collections, rename
the store, and upload and publish new templates. Deleting cannot be undone.
Publishing uploads files with `curl`, so it needs a client that can run
commands, such as Claude Code or Cursor. Each file goes in a single
request: behind Cloudflare (Option D), files over 100 MB are refused, so
publish those from the VN app or the admin page instead.

Claude Code:

```bash
claude mcp add --transport http vn-store https://store.example.com/mcp --header "Authorization: Bearer vnts_xxx"
```

Cursor (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "vn-store": {
      "url": "https://store.example.com/mcp",
      "headers": { "Authorization": "Bearer vnts_xxx" }
    }
  }
}
```

Claude Desktop, through `mcp-remote` (needs Node on your computer; add
`"--allow-http"` to `args` if your store has no HTTPS):

```json
{
  "mcpServers": {
    "vn-store": {
      "command": "npx",
      "args": ["mcp-remote", "https://store.example.com/mcp", "--header", "Authorization: Bearer ${VN_STORE_TOKEN}"],
      "env": { "VN_STORE_TOKEN": "vnts_xxx" }
    }
  }
}
```

**Scripts (REST API).** Send the token as `Authorization: Bearer vnts_xxx`
to the admin API under `/api/admin`. `https://store.example.com/openapi.json`
describes every route; import it into Postman or another API tool.

Keep tokens secret: anyone holding one can change and delete your
templates. Serve the store over HTTPS whenever it is reachable from the
internet, so tokens never cross the network in plain text. Template titles,
descriptions and tags reach the assistant as text; they come from you and
your VN app, so only publish content you trust.

## Configuration

All settings live in `.env`. After editing it, run
`docker compose up -d` to apply the changes.

| Variable | Default | Meaning |
|---|---|---|
| `PUBLIC_URL` | `http://localhost:3000` | The address phones and visitors use. File links and QR codes are built from it, so it must be reachable from a phone. The default only works on the machine itself |
| `STORE_KEY` | (empty) | First start only: the key the VN app sends. With no key set, every upload is refused |
| `STORE_NAME` | (empty) | First start only: the store name shown on the website and in VN after Verify |
| `ADMIN_EMAIL` | (empty) | First start only: the admin account's email |
| `ADMIN_PASSWORD` | (empty) | First start only: the admin account's initial password, which must be changed at the first sign-in |
| `AUTH_SECRET` | (none, required) | Secret that signs admin sessions. The store refuses to start without it. Changing it signs the admin out |
| `TRUST_PROXY` | `false` | Set to `true` when a reverse proxy (Caddy, nginx, a tunnel) sits in front of the store, so sign-in rate limits see each visitor's address. Leave it `false` when phones reach the store directly |

Open the admin page at your `PUBLIC_URL` (for example
`https://store.example.com/admin`). Signing in from any other address,
such as the machine's LAN IP when `PUBLIC_URL` is a domain, is refused.
| `DATA_PATH` | `./data` | Folder on this machine that holds the database and uploaded files |
| `STORE_PORT` | `3000` | Port on this machine that the store listens on |
| `STORE_BIND` | `0.0.0.0` | Set to `127.0.0.1` to make `STORE_PORT` reachable from this machine only (use this with the HTTPS setups below) |
| `MAX_UPLOAD_MB` | `500` | Largest file the store accepts, in MB |
| `VN_IMPORT_API_URL` | `https://api2.vlognow.me/vnflow/api/v1` | VN's template API, which Workflow template imports read from |
| `API_RATE_LIMIT` | `300` | Requests per minute one address may make with admin API tokens (Settings → API Access), counted separately for the REST API and MCP. The admin page in the browser is not limited |
| `API_DOCS_UI` | `false` | Set to `true` to serve an interactive API reference at `/api-docs`. The OpenAPI document at `/openapi.json` is always served |
| `DOMAIN` | (empty) | Your domain name, without `https://`. Only used by the built-in HTTPS setup |
| `S3_BUCKET` | (empty) | Keep uploaded files in this S3 bucket instead of `DATA_PATH`. Empty keeps them on disk. See [Storing files in S3](#storing-files-in-s3) |
| `S3_REGION` | `us-east-1` when `S3_ENDPOINT` is set | The bucket's region. Required on AWS |
| `S3_ENDPOINT` | (empty) | Leave empty on AWS. The S3 API address of another service (R2, MinIO, NAS) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | (empty) | Access key. Leave both empty on AWS EC2 to use the instance role |
| `S3_PUBLIC_ENDPOINT` | `S3_ENDPOINT` | The S3 address phones use, when it differs from `S3_ENDPOINT` |
| `S3_PUBLIC_BASE_URL` | (empty) | A CDN or public bucket address that file links start with, so downloads skip the store |
| `S3_PROXY` | `false` | Send uploads and downloads through the store, for when phones cannot reach S3 |

## Making the store reachable

Pick one of these. HTTPS is strongly recommended whenever the store can be
reached from the internet: over plain HTTP your Store key crosses the
network unencrypted.

### Option A: home network only (HTTP)

Good for trying things out, or when you only publish and use templates on
your own Wi-Fi.

```bash
PUBLIC_URL=http://192.168.1.10:3000   # this machine's LAN IP
```

Give the machine a fixed IP in your router so the address does not change:
QR codes you have already shared contain this address.

### Option B: built-in HTTPS with Caddy

Use this if you have a domain name and the machine is reachable from the
internet on ports 80 and 443 (for example a VPS, or a home server with port
forwarding). Caddy gets and renews a free Let's Encrypt certificate
automatically.

1. Point your domain's DNS A (or AAAA) record at the machine's public IP.
2. Set these in `.env`:

   ```bash
   DOMAIN=store.example.com
   PUBLIC_URL=https://store.example.com
   STORE_BIND=127.0.0.1
   TRUST_PROXY=true
   COMPOSE_PROFILES=https
   ```

   `COMPOSE_PROFILES=https` makes every `docker compose` command include
   Caddy, so you cannot forget it on a restart.

3. Start the store together with Caddy:

   ```bash
   docker compose up -d --build
   ```

### Option C: your own reverse proxy

If nginx, Traefik or another proxy already serves HTTPS on the machine,
forward your domain to `http://127.0.0.1:3000`, set `STORE_BIND=127.0.0.1`
and `TRUST_PROXY=true`, and set `PUBLIC_URL` to the public `https://` address.

VN uploads every file in 5 MB parts, one request per part, so the proxy
only has to accept request bodies a little over 5 MB, whatever the size of
the template. nginx, for example, refuses anything over 1 MB by default:

```nginx
server {
    server_name store.example.com;
    client_max_body_size 16m;
    proxy_request_buffering off;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Option D: Cloudflare Tunnel

A [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/)
gives the store an HTTPS address without opening ports, which suits a home
NAS. Point the tunnel at `http://localhost:3000` (or `http://store:3000` if
`cloudflared` runs in the same Compose project) and set `PUBLIC_URL` to the
tunnel's `https://` hostname, with `TRUST_PROXY=true`.

Cloudflare limits each request to 100 MB on the Free and Pro plans. That
does not limit template size: VN sends 5 MB parts, so templates up to
`MAX_UPLOAD_MB` upload fine through the tunnel.

## Storing files in S3

Uploaded files (VNT files, previews, covers) can live in an S3 bucket
instead of `DATA_PATH`. The database always stays in `DATA_PATH` on a local
disk. Set `S3_BUCKET` to turn this on; the store checks it can read and
write the bucket at start and refuses to start if it cannot. Use a bucket
for this store only.

The VN app uploads straight to S3 through signed links, so the store does
not carry the upload traffic. The bucket can stay private.

| Where | Settings |
|---|---|
| AWS (EC2 with an instance role) | `S3_BUCKET`, `S3_REGION`; with CloudFront in front, also `S3_PUBLIC_BASE_URL` |
| Cloudflare R2 | `S3_BUCKET`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`; with a custom domain, also `S3_PUBLIC_BASE_URL` |
| MinIO on the same Docker network | As R2, plus `S3_PUBLIC_ENDPOINT` set to an address phones can reach |
| Phones cannot reach S3 | Any of the above plus `S3_PROXY=true` |

Downloads go to `S3_PUBLIC_BASE_URL` when it is set. Otherwise file links
point at `PUBLIC_URL/files/...`, which redirects to a signed S3 link valid
for an hour (or streams the file when `S3_PROXY=true`).

On AWS the instance role needs `s3:PutObject`, `s3:GetObject`,
`s3:DeleteObject`, `s3:AbortMultipartUpload` and
`s3:ListMultipartUploadParts` on `arn:aws:s3:::<bucket>/*`, and
`s3:ListBucket` on the bucket. Add lifecycle rules that abort incomplete
multipart uploads and expire objects under `.uploads/` after a day or two.
With `S3_PROXY=true` on an instance in a private subnet, add an S3 VPC
gateway endpoint so file traffic does not go through a NAT gateway. Uploads use 5 MB parts, the smallest
S3 accepts.

Switching an existing store between disk and S3 does not move the files
already uploaded.

## Data, backup and upgrades

Everything the store knows is in `DATA_PATH` (`./data` by default):
`store.db` (with `store.db-wal` and `store.db-shm`) holds the templates and
settings, and uploaded files are stored next to it (or in the bucket, when
`S3_BUCKET` is set; back that up separately). Nothing is kept inside the
container.

- **Moving the data folder**: stop the store, move the folder, set
  `DATA_PATH` to the new location (an absolute path such as
  `/volume1/vn-template-store` works), then start the store again.
  Use a local disk; network shares (SMB, NFS) are not safe for the database.
- **Backup**: stop the store, copy the whole folder, start it again:

  ```bash
  docker compose stop
  tar czf vn-template-store-$(date +%F).tar.gz data
  docker compose start
  ```

  Copying while the store runs can produce a backup with missing changes.
- **Restore**: stop the store, replace the folder with the backup, start it.
- **Upgrade**: back up first, then:

  ```bash
  git pull
  docker compose up -d --build
  ```

  Database changes are applied automatically on start. Going back to an
  older version after an upgrade is not supported: the older version refuses
  to start on the newer database. Restore your backup instead.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Verify fails in VN | Open `PUBLIC_URL/healthz` in the phone's browser. If it does not load, the address or port is not reachable from the phone (firewall, wrong IP, phone not on the same network). If it loads, the Store key is wrong |
| Verify fails after changing `STORE_KEY` in `.env` | `STORE_KEY` is only read on the first start. Use the original key |
| Large uploads fail, small ones work | The file is over `MAX_UPLOAD_MB`, or a proxy in front of the store refuses request bodies of about 5 MB (see Option C) |
| Templates show but images or videos do not load | `PUBLIC_URL` points at an address the viewer cannot reach, often `localhost` or an old IP. A warning about this is printed in the logs at startup |
| The container keeps restarting | Read the logs: `docker compose logs --tail=100 store` |
| HTTPS certificate is not issued | `DOMAIN` must resolve to this machine and ports 80 and 443 must be reachable from the internet. Check `docker compose logs caddy` |

## Development

- `src/`: the Fastify server (Node 22, TypeScript, better-sqlite3).
  - `vnflow/`: the API the VN app talks to. It mirrors VN's V1
    template API under `/vnflow/api/v1`, so VN only changes its host and
    sends the Store key instead of its user token.
  - `migrations/`: schema migrations, applied at startup. Add a new numbered
    file; never edit one that has shipped.
- `web/`: the website (React, Vite, Tailwind), served by the same server in
  production.
- `test/`: backend tests (node:test via tsx).

```bash
npm ci && (cd web && npm ci)
cp .env.example .env   # set AUTH_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD; set STORE_KEY to test VN uploads
npm run dev            # API on http://localhost:3000
cd web && npm run dev  # website on http://localhost:8888, API proxied to :3000
```

Checks: `npm run typecheck`, `npm test`, and `cd web && npm run build`.

To exercise media optimization outside Docker, use FFmpeg with the `libwebp` and `libx264` encoders. The production Docker image includes both.

Translation catalogs can be checked without sending text to an external
service:

```bash
npm run i18n:audit
npm run i18n:audit -- --locale=zh-CN
npm run i18n:audit -- --strict
npm run i18n:sync
npm run i18n:sync -- --locale=zh-CN
npm run i18n:sync -- --dry-run
```

The audit checks key coverage, blank values, ICU placeholders, rich-text tags,
fixed product terms, identical untranslated text, and known placeholder
phrases. `--locale=<locale>` limits the check to one catalog.

## Local update packages

See the [Docker guide](docs/deploy-docker.md#local-zip-updates) to package a customized build and install it from the admin console.
