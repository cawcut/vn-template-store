# VN Template Store Admin Guide

Use the admin console to manage your storefront, publish templates from files, and connect the VN app.

## Sign in

- **AWS** — In your CloudFormation stack’s **Outputs** tab, open **AdminUrl** and sign in with **AdminEmail** and the password you entered when creating the stack. If you left **AdminPassword** blank, copy **AdminSecretArn** from **Outputs**. In AWS Secrets Manager, open the secret with that ARN in the same AWS Region and choose **Retrieve secret value** to get your initial password.
- **Docker** — Append `/admin` to the `PUBLIC_URL` you configured and open that address in your browser. Sign in with the email and initial password you set during deployment.

Change the initial password when prompted on your first sign-in. Use your new password for future sign-ins. To change it again, open the account menu at the bottom of the sidebar and select **Account Settings**.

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

Open **Settings → API & MCP**. Under **API Tokens**, choose **Create New**, enter a name, then click **Create**. Copy the full token when it appears. The console shows it only once.

### Connect an MCP client

Use an MCP client to publish templates, update template details, and manage categories and collections.

1. In **Settings → API & MCP**, copy the **MCP Server URL**.
2. In your MCP client, add the server using **Streamable HTTP** and enter your API token as the **Bearer token**. The token confirmation dialog shows setup examples for Claude Code and Cursor.

### Connect a REST API client

Use the REST API to manage templates, categories, and collections from your own scripts or integrations.

Use the **API Base URL** and send `Authorization: Bearer <token>` with each request. Choose **View OpenAPI Document** for the available endpoints and request formats.

To disconnect integrations that use a token, choose **Revoke** next to it under **API Tokens**.

## Check for updates

Open **Settings → Software Updates** and choose **Release Notes** when an update is available. On AWS, choose **Upgrade** and follow the status after the store restarts. Older stacks may open the AWS Console. If an update appears without an upgrade button, check the [AWS upgrade guide](deploy-aws.md#upgrade-the-store).

## Optimize storefront media

Open **Settings → Media Optimization** to set the maximum long edge for list covers (720 px by default) and preview videos (960 px by default). Choose **Balanced** for previews up to 30 fps, **Quality First** for up to 60 fps, or **Keep Original** to skip preview encoding. The store keeps the source proportions and avoids enlarging smaller media.

Settings affect new and replaced template media. The storefront uses the original while optimization runs and keeps it when no smaller result is available. The store retains original uploads and the template packages used by the VN app.

For Docker, follow the [Docker upgrade and rollback guide](deploy-docker.md#upgrade-the-store).
