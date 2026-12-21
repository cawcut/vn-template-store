# Run with Docker Compose

The store is a single container, `ghcr.io/cawcut/vn-template-store`, for `amd64` and `arm64`. Its database and uploaded files live in one folder on your machine.

## Requirements

- A machine that stays on, with [Docker](https://docs.docker.com/get-docker/) and the Compose plugin (`docker compose version` prints a version).
- About 1 GB of RAM, and enough disk for your templates.
- An address that phones can reach: the machine's LAN IP if you only use the store at home, or a domain name with HTTPS if it is reachable from the internet (see [HTTPS](#https)).

## Start the store

1. Create a folder for the store and open it:

   ```bash
   mkdir vn-template-store && cd vn-template-store
   ```

2. Create `compose.yml`:

   ```yaml
   services:
     store:
       image: ghcr.io/cawcut/vn-template-store:latest
       restart: unless-stopped
       env_file: .env
       environment:
         DEPLOYMENT_TYPE: docker_compose
       ports:
         - "3000:3000"
       volumes:
         - ./data:/app/data
   ```

3. Create `.env` with your settings:

   ```bash
   # How phones and visitors reach the store: scheme + host (+ port), no trailing slash.
   PUBLIC_URL=http://192.168.1.10:3000
   # The store name shown on the website and in VN. Used on the first start only.
   STORE_NAME=My Templates
   # Your admin account, created on the first start. You must change the password at the first sign-in.
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD=a-temporary-password
   # Required: signs admin sessions. Generate one with: openssl rand -base64 32
   AUTH_SECRET=paste-the-generated-secret-here
   ```

4. Start it:

   ```bash
   docker compose up -d
   ```

5. Check that it runs (use the host port from `compose.yml`):

   ```bash
   curl http://localhost:3000/healthz
   ```

   The response includes `"ok": true`, the running version, and `"storage": "local"`.

6. Open `PUBLIC_URL` for the storefront and `PUBLIC_URL/admin` for the admin console. See [Publish from the VN app](publish-from-vn.md).

## Upgrade the store

Run these steps from the directory containing `compose.yml`. The store is briefly unavailable while you back up the data and restart it.

1. Review the release notes under **Admin → Settings → Software Updates**. If you pin an image version in `compose.yml`, update the tag to the version you want. If you use `latest`, keep that tag. Pull the image while the existing store is still running.

   ```bash
   docker compose pull store
   ```

2. Stop the store and back up its data directory. Replace `./data` with the host path mounted at `/app/data` if you changed it. If your uploads are in object storage, back them up separately.

   ```bash
   docker compose stop store && cp -a ./data "./data-backup-$(date +%Y%m%d-%H%M%S)"
   ```

3. After the backup succeeds, start the store with the new image and check that the response reports `"ok": true` and the expected version. Use the host port you configured in `compose.yml`.

   ```bash
   docker compose up -d store
   curl -fsS http://localhost:3000/healthz
   ```

   If the health check fails after the store starts, check `docker compose logs --tail=100 store`.

## Settings

`.env` is read on every start; after editing it, run `docker compose up -d` to apply it. `STORE_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` are only used on the very first start; after that, change them on the admin page.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PUBLIC_URL` | `http://localhost:3000` | The address phones and visitors use. File links and QR codes are built from it, so it must be reachable from a phone. Give the machine a fixed IP: shared QR codes contain this address |
| `AUTH_SECRET` | none, required | Signs admin sessions. The store refuses to start without it. Changing it signs the admin out |
| `STORE_NAME` | empty | First start only: the store's name |
| `DEPLOYMENT_TYPE` | `unknown` | Use `docker_compose` for Compose or `docker` for a standalone container. The Admin update check uses this to identify the installation method. |
| `SITE_LANGUAGE` | `en` | First start only: default storefront language. Use `en`, `pt-BR`, `es-ES`, `fr-FR`, `ko`, `hi`, `ja`, `zh-CN`, or `zh-TW`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | empty | First start only: the admin account. The password must be changed at the first sign-in |
| `TRUST_PROXY` | `false` | Set to `true` when a reverse proxy or tunnel sits in front of the store |
| `MAX_UPLOAD_MB` | `500` | Largest file the store accepts, in MB |

`"3000:3000"` publishes the port on every network interface of the machine: phones on your network can reach the store, and so can the internet when the machine has a public IP (then follow [HTTPS](#https)). To only try the store on this computer, use `"127.0.0.1:3000:3000"` with `PUBLIC_URL=http://localhost:3000`. Phones cannot reach it that way, so publishing from VN and scanning QR codes only work after you switch to an address phones can reach.

To use another host port, such as 8080, change the left side of the mapping to `"8080:3000"`. When phones reach the store directly, also change the port in `PUBLIC_URL` (`http://192.168.1.10:8080`), because file links and QR codes are built from it, and check it with `curl http://localhost:8080/healthz`. Behind a reverse proxy, `PUBLIC_URL` is the proxy's public address and stays the same.

To keep the data elsewhere, change `./data` to an absolute path on a local disk; network shares (SMB, NFS) are not safe for the database.

## HTTPS

Use HTTPS whenever the store is reachable from the internet: over plain HTTP the Store key and admin sign-in cross the network unencrypted. Put a reverse proxy (Caddy, nginx, Traefik) or a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) in front of the store, then:

- set `PUBLIC_URL` to the public `https://` address and `TRUST_PROXY=true`;
- change the port to `"127.0.0.1:3000:3000"` so the store is only reachable through the proxy.

VN uploads files in 5 MB parts, so the proxy must accept request bodies a little over 5 MB. nginx refuses anything over 1 MB by default; set `client_max_body_size 16m;`.
