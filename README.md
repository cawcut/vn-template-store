# VN Template Store

VN Template Store is a self-hosted storefront for publishing and sharing VN templates.

<a name="what-is-vn-template-store"></a>

Publish templates directly from the VN app or upload template files in the admin console, where you can also manage categories and collections.

Visitors can browse and preview templates. On a phone, tap **Open in VN**. On a computer, use the VN app on your phone to scan the QR code shown on the template page.

![Sample template store homepage showing featured collections and a grid of VN templates.](docs/assets/storefront-template-preview.png)

<p align="center">
  <a href="#deploy">Deploy a Store</a> ·
  <a href="#upload-templates">Publish Templates</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <a href="https://github.com/users/cawcut/packages/container/package/vn-template-store"><img alt="Release 0.7.20" src="https://img.shields.io/badge/release-0.7.20-blue.svg?style=flat"></a>
  <a href="docs/deploy-docker.md"><img alt="Docker for amd64 and arm64" src="https://img.shields.io/badge/docker-amd64%20%7C%20arm64-2496ED.svg?style=flat"></a>
  <a href="#deploy"><img alt="AWS CloudFormation" src="https://img.shields.io/badge/AWS-CloudFormation-FF9900.svg?style=flat"></a>
</p>

<a name="quick-start"></a>

## How to Use

<a name="deploy"></a>

### 1. Deploy a Store

Choose where to host your store, then follow the deployment guide.

- **AWS CloudFormation** — Use this option if you want to host the store in your own AWS account.<br>
  [AWS deployment guide][aws-guide] · [Open in CloudFormation][deploy]
- <a name="run-with-docker"></a>**Docker Compose** — Use this option if you already manage a Docker host, such as a cloud VM, NAS, or local server.<br>
  [Docker deployment guide][docker-guide] · [Public Docker image][image]

### 2. Sign in to Admin

[Sign in to the admin console](docs/admin.md#sign-in) with the credentials from your deployment.

- **AWS** — Open **AdminUrl** from the stack’s **Outputs**. Sign in with **AdminEmail** and **AdminPassword**. If you left **AdminPassword** blank, use **AdminSecretArn** from **Outputs** to retrieve the generated password in AWS Secrets Manager.
- **Docker Compose** — Append `/admin` to your `PUBLIC_URL` and open that address in your browser. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you set in `.env`.

Change the initial password when prompted.

<a name="upload-templates"></a>

### 3. Publish Templates

Choose how to publish your template. After publishing, open your storefront to confirm that it appears.

#### Publish Templates from the VN App

**Create a template**

In the VN app, find your project on **Home** and tap **… → Create Template**. Choose what others can replace, tap **Next**, and wait for the export to finish. VN then opens **Publish Template**.

<a name="vn-app-setup"></a>

**Connect your store (first time only)**

1. **In the admin console**
   - Open **Settings → VN App Connection**.
   - Copy the **Host Address**.
   - Generate a **Store Key** and copy it when it appears. It’s shown only once. If you replace a key, update any VN apps that still use the old one.
   - If someone else will publish templates, share the **Host Address** and **Store Key** privately with that person.
2. <a name="enter-store-details-in-vn"></a>**In the VN app**
   - Open **Publish Template**, set **Upload to** to **My template store**, then tap **Set Up**.
   - Paste the **Host address** and **Store key**. Optionally, enter a **Store name**.
   - Tap **Verify** and confirm that your store name appears on **Publish Template**.

**Publish a template**

On **Publish Template**, select **My template store** under **Upload to**, enter a title, then tap **Publish**.

<p align="center">
  <img src="docs/assets/vn-publish-template.png" alt="VN Publish Template screen with My template store selected and the Publish button visible." width="360">
</p>

<a name="publish-templates-from-admin"></a>

#### Publish Templates from the Admin Console

1. In the admin console, open **Templates → Add Template** and choose a **Template Type**.
2. Under **Files**, upload the file for the selected type.
   - **Video** — Upload a `.vnt` file under **VNT File**. You can also upload a **Preview Video**. [How to save a template file from the VN app](https://www.vlognow.me/help/templates/share-template/#share-vn-template-file)
   - **Photo** — Download a `.flow` template from the Flow app and upload it under **Flow File**.
3. Add a **Cover Image** and confirm the **Title**. When the uploads finish, click **Add** to publish.

#### Import Workflow Templates from CawCut

Open **Templates → Import from CawCut**, then paste the link from a CawCut template's QR code or drop its share card. The store copies the template's details and adds it unpublished, ready to review and publish; the template still runs on VN's workflow service. See the [admin guide](docs/admin.md#import-a-workflow-template-from-cawcut).

## FAQ

<details>
<summary><strong>Do I need an AWS account?</strong></summary>

Only for CloudFormation. Use the [public Docker image][image] on a Docker host you manage.

</details>

<details>
<summary><strong>Can I try it without buying a domain?</strong></summary>

Yes. The AWS stack can use its public IP, and Docker can use a LAN address your phone can reach. Use HTTPS for an internet-facing store. See the [AWS][aws-guide] and [Docker][docker-guide] guides.

</details>

<details>
<summary><strong>Why does Verify fail in VN?</strong></summary>

Open the **Host Address** in your phone’s browser. If the storefront doesn’t load, check the address, port, and network connection. If the storefront loads but **Verify** still fails, check that the address in VN matches the one in Admin and that you’re using the current **Store Key**.

</details>

## Development

See the [development guide](DEVELOPMENT.md) to build and test the store from source.

## License

The source code and documentation are licensed under the [Apache License 2.0](LICENSE). VN trademarks and third-party media are subject to their respective terms.

[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2F131393e22731a4f6e27d12841e7ae04539418d81862c2d820bd7c1823213a344%2Ftemplate.yaml&stackName=vn-template-store-trial
[launch-badge]: https://s3.amazonaws.com/cloudformation-examples/cloudformation-launch-stack.png
[aws-guide]: docs/deploy-aws.md
[docker-guide]: docs/deploy-docker.md
[image]: https://github.com/users/cawcut/packages/container/package/vn-template-store
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/131393e22731a4f6e27d12841e7ae04539418d81862c2d820bd7c1823213a344/template.yaml
