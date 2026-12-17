# VN Template Store

Run your own template store for the VN app. You publish templates from VN straight to a server you control, and anyone can browse them on your store's website and scan a QR code to use a template in VN.

Choose one way to run the store, then read [Use your store](#use-your-store).

## Contents

- [Deploy on AWS](#deploy-on-aws): one click creates everything in your own AWS account.
  - [Create the stack](#create-the-stack)
  - [Open your store](#open-your-store)
  - [Storage and AWS charges](#storage-and-aws-charges)
  - [Remove the deployment](#remove-the-deployment)
- [Run with Docker](#run-with-docker): on any machine with Docker, such as a NAS, a home server, a VPS or a spare PC.
  - [Requirements](#requirements)
  - [Start the store](#start-the-store)
  - [Settings](#settings)
  - [HTTPS](#https)
- [Use your store](#use-your-store): the storefront, the admin console and publishing from the VN app.
  - [Storefront](#storefront)
  - [Admin console](#admin-console)
  - [Publish from the VN app](#publish-from-the-vn-app)

## Deploy on AWS

The stack runs the store on a single EC2 instance in your own AWS account, with a public IP or a domain you manage.

[![Deploy on AWS][launch-badge]][deploy]

### Create the stack

1. Click **Deploy on AWS** and sign in to the AWS account where you want to deploy. The button opens CloudFormation Quick Create in Oregon (`us-west-2`).
2. Keep the default stack name or choose a unique name for this deployment. Review the parameters below.
3. Review the resources, acknowledge IAM resource creation, and click **Create stack**. Wait for `CREATE_COMPLETE`, then open the stack's **Outputs** tab.

The AWS identity you use needs permission to create and delete the stack's EC2, VPC, IAM, and Secrets Manager resources. If you select S3, it also needs permissions for S3 and CloudFront. The resources are billed to your AWS account.

| Parameter | What to enter |
| --- | --- |
| `AdminEmail` | The email address you will use to sign in to the store's admin console. Defaults to `admin@example.com`. |
| `AdminPassword` | Your initial admin password. Enter 8–128 printable ASCII characters without spaces, or leave it blank to generate a password in AWS Secrets Manager. |
| `DomainName` | Optional hostname such as `templates.example.com`. Enter the hostname only. Leave it blank to use the stack's public IP. |
| `SiteLanguage` | Choose the storefront language for unprefixed URLs such as `/templates`. On a new store, `preserve` (the default) starts in English. The admin console is always in English. |
| `FileStorage` | The default `s3` stores uploads in a private S3 bucket and delivers them through CloudFront. Choose `ebs` to keep uploads on the instance disk. S3 requires an image version with S3 storage support. |
| `ImageTag` | Container image version. Keep the default `0.7.6` for this release. |
| `AmazonLinuxAmi` | Amazon Linux image. Keep the default for this deployment. |

### Open your store

If you set a custom hostname, create the DNS A record shown in **Outputs → DomainDnsRecord** with your DNS provider. The record points the hostname to **PublicIp**. Caddy requests an HTTPS certificate once public DNS points to the instance. The stack can finish creating before the hostname is ready.

1. Open **StoreUrl** for the storefront. **HealthUrl** should return `"ok": true`. If you selected S3, it should also report `"storage": "s3"`.
2. Open **AdminUrl** and sign in with **AdminEmail** and the initial password you entered. If you left the password blank, use **AdminSecretArn** to find it in Secrets Manager, then choose **Retrieve secret value**. The first sign-in requires you to change the password.

The public IP option uses HTTP on port 3000. Use trial data and a password you do not use elsewhere. To publish from the VN app, see [Use your store](#use-your-store).

### Storage and AWS charges

The stack creates a `t3.small` EC2 instance, a 20 GiB encrypted `gp3` EBS disk, an Elastic IP, network and IAM resources, and a Secrets Manager secret. The SQLite database lives on EBS in both modes. With the default `s3` mode, the stack creates a private S3 bucket for uploads and a CloudFront distribution for downloads. S3 storage and requests and CloudFront data transfer are billed by usage. With `ebs`, the instance disk also holds uploaded files. The stack pulls the public image `ghcr.io/cawcut/vn-template-store:0.7.6`.

Choose the storage mode when you create the stack. Keep the existing mode when updating a stack. To change modes, export your store data and plan a migration before creating a new stack. Changing the parameter does not move existing files.

### Upgrade the store

The store keeps the storefront language saved in its database. If you update an existing CloudFormation stack and see the new `SiteLanguage` parameter, leave it at `preserve`. The parameter only sets the language when the store database is first initialized.

Go to **Admin → Settings → Software Updates**. When a new version is available, open **View release notes**, then choose **Upgrade on AWS** and confirm **Start Upgrade**. The upgrade runs in AWS Systems Manager. Keep this page open or return to it in the same browser to check the result after the store restarts.

Stacks provisioned with the CloudFormation deployment role check the release template before changing the store. They automatically apply updates to the store's release IAM policy within its permissions boundary. Review other infrastructure changes in CloudFormation before upgrading. If the stack update succeeds and the container upgrade fails, the runbook restores the previous container and store data. The IAM update remains applied so the release can be retried.

For stacks that still open the AWS Console, sign in to the AWS account that owns the stack, confirm **TargetVersion**, then choose **Execute**. If the field is blank, enter the version shown in Settings. The stack's **UpgradeUrl** also opens the runbook directly.

After the upgrade succeeds, check **HealthUrl**. The runbook uses the published image digest, keeps the current storage mode, and restores the previous data and container if the upgrade fails. The store is briefly unavailable during backup and cutover. Backups are kept on the instance and use disk space.

Existing stacks need a one-time CloudFormation update to install the deployment role, the store's permissions boundary and the updated runbook. Review the change set to keep the existing instance, disk and file bucket. Use the stack's **UpgradeUrl** once to install the first image that supports stack updates. Stacks with a custom CloudFormation service role require administrator review for stack changes.

Upgrades on stacks using the 0.6.8 template and later record the running version in a stack-specific Systems Manager parameter. A replacement EC2 instance uses that version, or **ImageTag** if no version has been recorded. Back up the instance data separately so it can be restored after replacement.

### Remove the deployment

Export any store data you want to keep. In [CloudFormation Stacks in Oregon][stacks], select your stack, choose **Delete**, and wait for `DELETE_COMPLETE`. Standard stack deletion releases the Elastic IP and removes the instance, its disk and store data, the network, IAM resources, the CloudFront distribution, and the initial-password secret. The S3 file bucket (**Outputs → FileBucketName**) is kept so uploaded templates are not lost by accident, and it keeps incurring storage charges: when you no longer need it, empty and delete it in the S3 console. Remove any DNS record you created with your DNS provider.

If deletion returns `DELETE_FAILED`, check **Events** for the resource that blocked deletion, resolve the issue, then retry. Force deletion can leave resources that still incur charges. [AWS stack deletion guide][delete-guide]

[View the CloudFormation template][template]

## Run with Docker

The store is a single container, `ghcr.io/cawcut/vn-template-store`, for `amd64` and `arm64`. Its database and uploaded files live in one folder on your machine.

### Requirements

- A machine that stays on, with [Docker](https://docs.docker.com/get-docker/) and the Compose plugin (`docker compose version` prints a version).
- About 1 GB of RAM, and enough disk for your templates.
- An address that phones can reach: the machine's LAN IP if you only use the store at home, or a domain name with HTTPS if it is reachable from the internet (see [HTTPS](#https)).

### Start the store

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

   It answers with the running version, for example `{"ok":true,"version":"0.7.6","commit":"…","storage":"local"}`.

6. Open `PUBLIC_URL` for the storefront and `PUBLIC_URL/admin` for the admin console. See [Use your store](#use-your-store).

### Settings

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

### HTTPS

Use HTTPS whenever the store is reachable from the internet: over plain HTTP the Store key and admin sign-in cross the network unencrypted. Put a reverse proxy (Caddy, nginx, Traefik) or a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) in front of the store, then:

- set `PUBLIC_URL` to the public `https://` address and `TRUST_PROXY=true`;
- change the port to `"127.0.0.1:3000:3000"` so the store is only reachable through the proxy.

VN uploads files in 5 MB parts, so the proxy must accept request bodies a little over 5 MB. nginx refuses anything over 1 MB by default; set `client_max_body_size 16m;`.

## Use your store

Your store has two parts at the same address: a public storefront for visitors, and an admin console for you. Below, `PUBLIC_URL` stands for your store's address: **StoreUrl** on AWS, or the `PUBLIC_URL` you set for Docker.

### Storefront

`PUBLIC_URL` opens the storefront. Anyone can browse it without an account: search templates by name or tag, filter by category, and open collections at `PUBLIC_URL/collections`. A template's page plays its preview and shows a QR code. Visitors scan the QR code with the VN app, or tap **Use Template in VN** on a phone, to start editing with that template.

### Admin console

`PUBLIC_URL/admin` opens the admin console (**AdminUrl** on AWS). Sign in with the admin email and password; the first sign-in asks you to choose a new password. Sign in at the `PUBLIC_URL` address itself: the console refuses other addresses for the same machine, such as `localhost` when `PUBLIC_URL` is a LAN IP or a domain.

| Page | What you do there |
| --- | --- |
| **Templates** | Add templates by uploading their files, edit titles, descriptions, tags and categories, publish or unpublish, and delete. Select several templates to change them together |
| **Categories** | Create the categories shown on the storefront and set their order |
| **Collections** | Group templates into collections, and feature collections on the storefront |
| **Settings** | Rename the store, create the Store key for the VN app, and create API tokens for AI assistants (MCP) and scripts (REST API) |

To change your password or sign out, open the account menu at the bottom of the sidebar.

### Publish from the VN app

1. In the admin console, open **Settings → VN App Connection** and choose **Generate and replace key**. Copy the new key: it is shown only once. Generating another key later disconnects apps that use the old one.
2. In VN, open **Publish Template** and set **Upload to** to **My template store**. Under **Enter your store details**, fill in:
   - **Host address**: the **Host Address** shown in Settings, exactly as shown: `http://` or `https://`, the IP or domain, and the port, with nothing after it.
   - **Store key**: the key you copied.
   - **Store name (optional)**: any label you like. It only names the store on your phone and is not uploaded.

   Tap **Verify**. VN shows your store's name when the address and key are right.
3. Publish as usual. The template appears on your storefront straight away, with no review step.

If Verify fails, read the message VN shows, then check:

- **Host address** matches Settings exactly. A missing port, `https://` instead of `http://`, or anything after the address makes Verify fail.
- **The phone can reach the store.** Open the Host address in the phone's browser: your storefront should load. If it does not, the phone cannot reach the store (a firewall, a wrong IP, or the phone is not on the same network).
- **Store key**: Settings shows **Not configured** until you generate a key, and replacing the key stops the old one. Generate a new key and paste all of it.

[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2F63ba4cb0b20f58eb9c0e8afe69919cd389a2e33d22aa8ef4ef7eaa5ad84f8af6%2Ftemplate.yaml&stackName=vn-template-store-trial
[launch-badge]: https://s3.amazonaws.com/cloudformation-examples/cloudformation-launch-stack.png
[stacks]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks
[delete-guide]: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-delete-stack.html
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/63ba4cb0b20f58eb9c0e8afe69919cd389a2e33d22aa8ef4ef7eaa5ad84f8af6/template.yaml

<!-- aws-template-release-run: 41 -->
