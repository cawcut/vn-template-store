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

## Import a Workflow template from CawCut

Workflow templates (creation type 7) are made in CawCut and run on VN's workflow service. The store only lists them: it keeps the title, description, cover, intro images and videos, input definition, and the public workflow ID the VN app runs. Running a Workflow template, and any credits it costs, stays with VN.

1. In CawCut, share the template and save the share card, or copy its link. The QR code on the card holds a `VN://template?uuid=…` link.
2. Open **Templates → Import from CawCut**.
3. Paste the link or the template's uuid and click **Look up**, or drop the share card image: the store reads the QR code in your browser.
4. Check the preview (cover, price, inputs and outputs, AI models, workflow ID), optionally choose a category and tags, and click **Import**.

The store copies the cover, intro files, and input definition from VN, keeps the template's uuid, and adds the template unpublished. Its edit panel opens so you can review it and turn on **Publish**. Importing the same template twice is refused; QR codes from other template stores (they carry a `host=`) are not CawCut links and are refused too.

You can also add a Workflow template by hand: in **Add Template**, choose **Workflow**, enter the **Workflow ID**, add a cover (and optionally a preview video, shown as an intro file), and optionally upload the inputs definition JSON (media type 10033), from which the input counts are read. MCP clients and the REST API use `import_workflow_template` / `POST /api/admin/templates/import` and `create_workflow_template` / `POST /api/admin/templates/workflow`.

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

   | Setting        | Value                                        |
   | -------------- | -------------------------------------------- |
   | Server URL     | Copy the **MCP Server URL** from your store. |
   | Transport      | Streamable HTTP                              |
   | Authentication | Bearer token                                 |
   | Token          | Your saved API token                         |

   If your client asks for a custom request header, use:

   ```http
   Authorization: Bearer <token>
   ```

4. Connect and confirm that the store's tools appear in your MCP client.

Your MCP client must be able to reach the server URL. If you use a LAN address, the client needs access to that network.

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

Open **Settings → Software Updates** and choose **Release Notes** when an update is available. On AWS, choose **Upgrade** and follow the status after the store restarts. Older stacks may open the AWS Console. If an update appears without an upgrade button, check the [AWS upgrade guide](deploy-aws.md#upgrade-the-store).

## Optimize storefront media

The store optimizes list covers up to 720 px and preview videos up to 960 px by default. It keeps the source proportions and avoids enlarging smaller media. AWS deployments can set different values in [CloudFormation](deploy-aws.md#media-optimization).

Settings affect new and replaced template media. The storefront uses the original while optimization runs and keeps it when no smaller result is available. The store retains original uploads and the template packages used by the VN app.

For Docker, follow the [Docker upgrade and rollback guide](deploy-docker.md#upgrade-the-store).
