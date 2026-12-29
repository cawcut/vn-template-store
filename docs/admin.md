# VN Template Store Admin Guide

Use the admin console to manage your storefront, publish templates from files, and connect the VN app.

## Sign in

- **AWS** — In your CloudFormation stack’s **Outputs** tab, open **AdminUrl** and sign in with **AdminEmail** and the password you entered when creating the stack. If you left **AdminPassword** blank, copy **AdminSecretArn** from **Outputs**. In AWS Secrets Manager, open the secret with that ARN in the same AWS Region and choose **Retrieve secret value** to get your initial password.
- **Docker** — Append `/admin` to the `PUBLIC_URL` you configured and open that address in your browser. Sign in with the email and initial password you set during deployment.

Change the initial password when prompted on your first sign-in. Use your new password for future sign-ins. To change it again, open the account menu at the bottom of the sidebar and select **Account Settings**.

## Reset a forgotten administrator password

An operator with terminal access to the running container can reset the existing administrator account:

```bash
docker exec -it <container-name> npm run admin:reset-password
```

For Docker Compose, run this from the deployment directory:

```bash
docker compose exec store npm run admin:reset-password
```

The command displays the database path and existing administrator email. Check both, type `RESET`, and enter a temporary password twice. Password input is hidden. Use at least 8 characters, including uppercase and lowercase letters, numbers, and symbols (maximum 128 characters). Cancel before completion with Ctrl+C; no password changes are made.

A successful reset signs out all browser sessions for that account and requires a password change at the next sign-in. Open the usual Admin URL, sign in with the existing email and temporary password, and choose a different password on **Change Your Initial Password**. The reset preserves templates, collections, files, settings, Store keys, and API tokens; it does not revoke existing integration access.

The command uses the container's existing `DATA_DIR` (`/app/data` in the supplied image). It needs write access to the existing `store.db` and its directory. It does not create a store, run migrations, or read a replacement password from `ADMIN_PASSWORD`; changing deployment credentials alone never resets an existing account. No extra environment variables, ports, or HTTP endpoints are required, and the running store does not need a restart. All deployments sharing that database are affected.

For a source checkout, run `npm run build` first, then `npm run admin:reset-password`. The command reads `.env` when present; existing environment variables take precedence. The command requires an interactive terminal (`-it` for `docker exec`); piped input, password arguments, and noninteractive execution are rejected. The installed image must include this command; older images must be upgraded first.

## Connect the VN app

1. Open **Settings → VN App Connection** and copy the **Host Address**.
2. Generate a **Store Key** and copy it when it appears. The console shows it only once. If you replace an existing key, update any VN apps that still use the old one.
3. Follow [In the VN app](../README.md#enter-store-details-in-vn) to enter the address and key on your phone.

## Upload and publish a template

1. Open **Templates → Add Template**.
2. Choose a **Template Type**, then upload the corresponding file under **Files**.
   - **Video:** Export a `.vnt` template file from the VN app and upload it under **VNT File**. You can also upload a **Preview Video** for visitors to watch on the storefront's template detail page. [How to save a template file from the VN app](https://www.vlognow.me/help/templates/share-template/#share-vn-template-file)
   - **Photo:** Download a `.flow` template file from the Flow app and upload it under **Flow File**.

3. Add a **Cover Image**, which is required for both types, and confirm or edit the **Title**. Selecting a file fills an empty title with the file name. Description, tags, and category are optional.
4. Wait for the uploads to finish and click **Add**. The template is published by default. Open the storefront and check that it appears.

Use the **Publish** switch in the **Templates** list to hide or republish a template. Use the template row’s **Edit** action to change its details.

## Organize and configure the store

- **Categories** control the filters available to storefront visitors. Set a category’s order and visibility from the category list.
- **Collections** group related templates. Turn on **Published** to make a collection visible. The homepage lists published collections with at least one published template and places **Hot** collections first.
- **Settings → General** lets you change the store name and logo.

## Connect a script or assistant

### Connect an MCP client

Use an MCP client to publish templates, update template details, and manage categories and collections.

1. Open **Settings → API & MCP**.
2. Under **API Tokens**, choose **Create New**, enter a name, then choose **Create**. Copy and save the full token. The console shows it only once.
3. In your MCP client, add a server with the following settings.

   | Setting | Value |
   | --- | --- |
   | Server URL | Copy the **MCP Server URL** from your store. |
   | Transport | Streamable HTTP |
   | Authentication method | Bearer token |

   If your client has a **Bearer token** field, enter your saved API token without the `Bearer ` prefix.

   If your client requires custom headers, use:

   | Header name | Header value |
   | --- | --- |
   | `Authorization` | `Bearer <token>` |

   Replace `<token>` with your saved API token.

4. Connect and confirm that the store's tools appear in your MCP client.

Your MCP client must be able to reach the server URL. If you use a LAN address, the client needs access to that network.

To replace existing template source files, use `create_upload`, upload the file, and call `complete_upload` for each new file. Use `vnt` for video templates and `graphic_vnt` for photo templates. Pass the returned IDs to `replace_template_source`, for example `{"items":[{"id":142,"source_file_id":"<completed-file-id>"}]}`. The tool accepts up to 50 distinct template IDs in one batch and makes no changes if any entry fails validation. It returns each previous file ID. The store's normal unused-file retention applies after a source file is replaced.

### Connect a REST API client

Use the REST API to manage templates, categories, and collections from your own scripts or integrations.

1. Open **Settings → API & MCP** and copy the **API Base URL**.
2. Use a saved API token, or choose **Create New** under **API Tokens** to generate one and copy it while it is visible.
3. Append the endpoint path to the base URL. For example, to list templates:

   ```text
   Base URL:    https://templates.example.com/api/admin
   Endpoint:    /templates
   Request URL: https://templates.example.com/api/admin/templates
   ```

4. Include your API token in every request:

   ```http
   Authorization: Bearer <token>
   ```

Choose **View OpenAPI Document** for the supported endpoints, HTTP methods, and request formats.

### Revoke an API token

In **Settings → API & MCP → API Tokens**, choose **Revoke** next to the token, then confirm with **Revoke** in the dialog. MCP clients, scripts, and integrations using that token immediately lose access. To reconnect them, configure them with a new token.

## Check for updates

Open **Settings → Software Updates** and choose **Release Notes** when an update is available.

### AWS

Choose **Upgrade** and check the result after the store restarts. Older stacks may open the AWS Console. If your AWS stack shows an update without an **Upgrade** button, see the [AWS upgrade guide](deploy-aws.md#upgrade-the-store).

### Docker

Follow the [Docker upgrade and rollback guide](deploy-docker.md#upgrade-the-store) to update your installation.

## Optimize storefront media

The store optimizes list covers up to 720 px and preview videos up to 960 px by default. It keeps the source proportions and avoids enlarging smaller media. AWS deployments can set different values in [CloudFormation](deploy-aws.md#media-optimization).

Settings affect new and replaced template media. The storefront uses the original while optimization runs and keeps it when no smaller result is available. The store retains original uploads and the template packages used by the VN app.
