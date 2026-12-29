# Run with Docker Compose

The store is a single container, `ghcr.io/cawcut/vn-template-store`, for `amd64` and `arm64`. Its database and uploaded files live in one folder on your machine.

## Requirements

- A machine that stays on, with [Docker](https://docs.docker.com/get-docker/) and the Compose plugin (`docker compose version` prints a version).
- About 1 GB of RAM, and enough disk for your templates.
- A store URL that opens in your phone's browser. Use the host's LAN IP for local access or a public HTTPS URL for internet access.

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

3. Create `.env` next to `compose.yml` and replace the example values before starting the store.
   - Set `PUBLIC_URL` to the address visitors will use. For a local setup, replace `192.168.1.10` with the Docker host's LAN IP and use the host port from `compose.yml`. For an internet-facing store, use its public URL and follow [HTTPS](#https). Leave off the trailing slash.
   - Set `ADMIN_EMAIL` to your email address and `ADMIN_PASSWORD` to a unique initial password. Keep the single quotes around the password so Compose treats characters such as `$` literally. You'll change the password at first sign-in.
   - Run `openssl rand -base64 32` and paste the output into `AUTH_SECRET`.

   ```bash
   PUBLIC_URL=http://192.168.1.10:3000
   # The store name shown on the website and in VN. Used on the first start only.
   STORE_NAME=My Templates
   ADMIN_EMAIL=you@example.com
   ADMIN_PASSWORD='a-temporary-password'
   AUTH_SECRET=paste-the-generated-secret-here
   ```

4. Start it:

   ```bash
   docker compose up -d
   ```

5. Check `/healthz` using the address and port that actually reach the store from where you run the command. Replace the example with your configured host address and port, or use your public HTTPS URL if the store is only available through a proxy.

   ```bash
   curl http://localhost:3000/healthz
   ```

   The response includes `"ok": true`, the running version, and `"storage": "local"`.

6. Open `PUBLIC_URL` for the storefront. If you plan to connect the VN app, check this address from your phone's browser too. To sign in, append `/admin` to the same address and follow the [Admin sign-in guide](admin.md#sign-in).

## Upgrade the store

Run these steps from the directory containing `compose.yml`. The store is briefly unavailable while you back up the data and restart it.

1. Open **Admin → Settings → Software Updates → Release Notes**. Record the current version from `/healthz` and tag the running image locally so a later pull of `latest` cannot overwrite your rollback reference. Keep the `rollback_image` value with your backup.

   ```bash
   store_container=$(docker compose ps -q store)
   old_image=$(docker inspect --format '{{.Image}}' "$store_container")
   rollback_image="vn-template-store-rollback:$(date +%Y%m%d-%H%M%S)"
   docker image tag "$old_image" "$rollback_image" && printf '%s\n' "$rollback_image"
   ```

2. If you pin a version in `compose.yml`, update it to the target tag. If you use `latest`, keep that tag. Pull the image while the existing store is still running.

   ```bash
   docker compose pull store
   ```

3. Stop the store and back up its data directory. Replace `./data` with the host path mounted at `/app/data` if you changed it. If your uploads are in object storage, back them up separately.

   ```bash
   docker compose stop store && cp -a ./data "./data-backup-$(date +%Y%m%d-%H%M%S)"
   ```

4. After the backup succeeds, start the store with the new image. Once the container has started, request `/healthz` using the address and port configured for your deployment. Replace the example address with the host and port you use to reach the store, or your public HTTPS address if the store is only accessible through a proxy. Confirm that the response returns HTTP `200`, `"ok": true`, and the target version.

   ```bash
   docker compose up -d store
   curl -fsS -w '\nHTTP %{http_code}\n' http://localhost:3000/healthz
   ```

   If the store does not become healthy, check `docker compose logs --tail=100 store` before deciding whether to roll back.

5. Open the storefront at `PUBLIC_URL` in a browser and check an existing template's detail page. If either page briefly returns HTTP `503`, wait a short time and retry. If the pages still fail to load, check `docker compose logs --tail=100 store` before deciding whether to roll back.

### Roll back a failed upgrade

1. Stop the store before moving data and restoring the pre-upgrade backup. The command chain stops at the first failure. Continue to the next step only after it succeeds. Replace `./data-backup-YYYYMMDD-HHMMSS` with the actual backup directory and adjust `./data` if you use a different mount. Changes made after the backup stay in the retained directory.

   ```bash
   docker compose stop store &&
     mv ./data "./data-failed-$(date +%Y%m%d-%H%M%S)" &&
     cp -a ./data-backup-YYYYMMDD-HHMMSS ./data
   ```

2. Restore the matching object-storage backup if external files changed during the failed upgrade. In `compose.yml`, set `store.image` to the exact local `vn-template-store-rollback:…` tag recorded above. Keep the existing data mount, then start the store without pulling another image. Run the health check using the reachable address and port for this deployment, or its public HTTPS URL.

   ```bash
   docker compose up -d --pull never store
   curl -fsS http://localhost:3000/healthz
   ```

3. Confirm the previous version is healthy. If applicable, use your HTTPS address for the check. Open the storefront to verify that the restored templates are available.

## Local ZIP updates

A Docker self-hosted store can optionally install a customized Docker image from **Admin → Settings → Software Updates**. Set up the local update runner on the Docker host once. The runner installs verified packages, checks the new container and restores the previous image and data if installation fails. AWS CloudFormation stores use their [AWS update workflow](deploy-aws.md#upgrade-the-store).

### Set up the runner once

Use Docker with Compose and Python 3.12 or newer. Check out the source on the Docker host and create a dedicated store directory with a `.env` file. Use the same settings described in [Start the store](#start-the-store).

Use an initial image that supports local ZIP updates. To use a locally built image, run these commands from the source checkout:

```bash
docker build -t vn-template-store-local:initial .
python3 scripts/local-update.py serve --directory /path/to/store --port 3000 \
  --image vn-template-store-local:initial
```

Keep the runner running on the Docker host. It binds the store to `127.0.0.1` on the chosen port. If other devices need access, point your HTTPS proxy at that port and allow requests large enough for a ZIP of up to 1 GiB plus multipart overhead. The runner preserves the selected image across restarts. The store data, staged uploads and rollback backups are kept in the dedicated directory.

### Build and install a package

From the customized source checkout, commit the changes you want to package and run:

```bash
python3 scripts/local-update.py package --platform linux/amd64
```

Use `linux/arm64` for an ARM Docker host. The command builds the current Git commit and writes a ZIP with the Docker image and its metadata. Only install packages from a source you trust. The runner checks the package's checksum, image and CPU architecture.

1. In **Software Updates**, select the ZIP and click **Upload Update Package**.
2. Review the displayed version, commit and platform, then click **Install Update**.
3. Wait for **You're up to date.**, then open the storefront and an existing template detail. The store may be briefly unavailable during the container swap. Backups are retained under the store directory.

## Settings

After editing `.env`, run `docker compose up -d` to apply the changes. `STORE_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` set the initial store name and admin credentials. On an existing store, use **Settings → General** to change its name and **Account Settings** to change your password. The sign-in email is read-only in Admin.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PUBLIC_URL` | `http://localhost:3000` | The address phones and visitors use. File links and QR codes are built from it, so it must be reachable from a phone. Give the machine a fixed IP: shared QR codes contain this address |
| `AUTH_SECRET` | none, required | Signs admin sessions. The store refuses to start without it. Changing it signs the admin out |
| `STORE_NAME` | empty | First start only: the store's name |
| `DEPLOYMENT_TYPE` | `unknown` | Use `docker_compose` for Compose or `docker` for a standalone container. The Admin update check uses this to identify the installation method. |
| `SITE_LANGUAGE` | `en` | First start only: default storefront language. Use `en`, `pt-BR`, `es-ES`, `fr-FR`, `ko`, `hi`, `ja`, `zh-CN`, or `zh-TW`. |
| `GTM_CONTAINER_ID` | unset | Optional Google Tag Manager container ID (`GTM-…`) for the public storefront. Leave unset or use `disabled` to turn it off. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | empty | Used to create the admin account. Change the initial password at first sign-in. |
| `TRUST_PROXY` | `false` | Set to `true` when a reverse proxy or tunnel sits in front of the store |
| `MAX_UPLOAD_MB` | `500` | Largest file the store accepts, in MB |

`"3000:3000"` publishes the port on every network interface of the machine: phones on your network can reach the store, and so can the internet when the machine has a public IP (then follow [HTTPS](#https)). To only try the store on this computer, use `"127.0.0.1:3000:3000"` with `PUBLIC_URL=http://localhost:3000`. Phones cannot reach it that way, so publishing from VN and scanning QR codes only work after you switch to an address phones can reach.

To use another host port, such as 8080, change the left side of the mapping to `"8080:3000"`. When phones reach the store directly, also change the port in `PUBLIC_URL` (`http://192.168.1.10:8080`), because file links and QR codes are built from it, and check it with `curl http://localhost:8080/healthz`. Behind a reverse proxy, `PUBLIC_URL` is the proxy's public address and stays the same.

To keep the data elsewhere, change `./data` to an absolute path on a local disk; network shares (SMB, NFS) are not safe for the database.

## Recover administrator access

To reset the existing administrator password and repeat the initial-password flow, run:

```bash
docker compose exec store npm run admin:reset-password
```

For a standalone container, use `docker exec -it <container-name> npm run admin:reset-password`. Check the displayed account and database, type `RESET`, and enter a temporary password twice. All browser sessions are signed out; store content is preserved. See [administrator password recovery](admin.md#reset-a-forgotten-administrator-password) for the complete behavior and requirements. No additional configuration is needed with the supplied data volume.

## HTTPS

Use HTTPS whenever the store is reachable from the internet. Set `PUBLIC_URL` to the public `https://` address and `TRUST_PROXY=true`. Configure your proxy or [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) according to where it runs.

### Proxy on the host

Keep the store's host port bound to loopback with `"127.0.0.1:3000:3000"`. Set the proxy's upstream to `http://127.0.0.1:3000`, or use the host port you configured.

### Proxy in Docker

Put the proxy and `store` on the same [Docker network](https://docs.docker.com/compose/how-tos/networking/). Compose already gives services in the same project a shared network. Set the proxy's upstream to `http://store:3000` and remove the `ports` mapping from `store` so requests go through the proxy. Inside a proxy container, `localhost` points to that container itself.

In your existing `compose.yml`, add `caddy` under the same top-level `services:` key as `store`. Add `caddy_data` and `caddy_config` under the existing top-level `volumes:` key, or create that key if needed. Point your domain at the host, allow inbound TCP `80` and `443`, and save the Caddyfile alongside the Compose file.

```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy_data:/data
      - caddy_config:/config
volumes:
  caddy_data:
  caddy_config:
```

```caddyfile
templates.example.com {
    reverse_proxy store:3000
}
```

VN uploads files in 5 MB parts, so the proxy must accept request bodies a little over 5 MB. nginx refuses anything over 1 MB by default; set `client_max_body_size 16m;`.
