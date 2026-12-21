# VN Template Store Admin Guide

Use the admin console to manage your storefront, publish templates from files, and connect the VN app.

## Sign in

- On AWS, open **AdminUrl** from the stack outputs and sign in with **AdminEmail** and the initial password. If you left the initial password blank, open **AdminSecretArn** in AWS Secrets Manager and choose **Retrieve secret value**.
- With Docker, open `PUBLIC_URL/admin` and sign in with the email and initial password set during deployment. Use the same host address configured as `PUBLIC_URL`.

Change the initial password when prompted at first sign-in. To change it later, open the account menu at the bottom of the sidebar.

## Connect the VN app

1. Open **Settings → VN App Connection** and copy the **Host Address**.
2. Choose **Generate and replace key**, then click **Replace** in the confirmation dialog. Copy the new **Store key** when it appears because the console shows it only once. Replacing a key disconnects VN apps that still use the old one.
3. Follow the [VN app publishing guide](publish-from-vn.md#publish-from-the-vn-app) to enter the address and key on your phone.

## Upload and publish a template

Have a template file ready. To export one from VN, open the template preview, tap **Share → Share VNFlow File**, then tap **Share** again and choose where to save the file. [VN template sharing guide](https://www.vlognow.me/help/templates/share-template/#share-a-template-as-a-vn-template-file)

1. Open **Templates → Add Template**.
2. Under **Files**, select your template. **Template Type** starts at **Video** for a `.vnt` file. Selecting a `.flow` file switches it to **Photo** and changes the upload field to **Flow File**.
3. Add a **Cover Image** and confirm or edit the **Title**. Selecting a file fills an empty title with the file name. Description, tags, and category are optional. **Preview Video** is available for video templates.
4. Wait for the uploads to finish and click **Add**. The template is published by default. Open the storefront and check that it appears.

Use the **Publish** switch in the **Templates** list to hide or republish a template. Use the template row’s **Edit** action to change its details.

## Organize and configure the store

- **Categories** control the filters available to storefront visitors. Set a category’s order and visibility from the category list.
- **Collections** group related templates. Turn on **Published** to make a collection visible. The homepage lists published collections with at least one published template and places **Hot** collections first.
- **Settings → General** manages store details such as the name, logo, and description. Use **Settings → API & MCP** to manage tokens for integrations.

## Check for updates

Open **Settings → Software Updates** and choose **View release notes** when an update is available. If your AWS deployment supports in-app upgrades, choose **Upgrade on AWS**, then **Start Upgrade**. Follow the result in Software Updates after the store restarts. Older stacks may open the AWS Console instead. If an update appears without an upgrade button, check the [AWS upgrade guide](deploy-aws.md#upgrade-the-store).

For Docker, follow the [Docker upgrade and rollback guide](deploy-docker.md#upgrade-the-store).
