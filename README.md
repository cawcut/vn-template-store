<h1 align="center">Template Store</h1>

<p align="center">Host a storefront for your VN templates.</p>

<p align="center">
  <a href="https://vlognow.me/">VN Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#publish-templates-from-the-vn-app">Publish from VN</a> ·
  <a href="docs/admin.md">Admin guide</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="#faq">FAQ</a>
</p>

<p align="center">
  <a href="https://github.com/users/cawcut/packages/container/package/vn-template-store"><img alt="Release 0.7.10" src="https://img.shields.io/badge/release-0.7.10-blue.svg?style=flat"></a>
  <a href="docs/deploy-docker.md"><img alt="Docker for amd64 and arm64" src="https://img.shields.io/badge/docker-amd64%20%7C%20arm64-2496ED.svg?style=flat"></a>
  <a href="#deploy"><img alt="AWS CloudFormation" src="https://img.shields.io/badge/AWS-CloudFormation-FF9900.svg?style=flat"></a>
</p>

---

<a name="what-is-vn-template-store"></a>

## About Template Store

Template Store is a self-hosted website for sharing VN templates. Store owners can create and manage template categories and collections in the admin console.

Visitors can browse and preview templates. On a phone, tap **Open in VN**. On a computer, use the VN app on your phone to scan the QR code shown on the template page.

[![Storefront demo showing the homepage and a template preview.](docs/assets/storefront-demo.webp)](docs/assets/storefront-demo.mp4)

<a name="quick-start"></a>

## How to Use

<a name="deploy"></a>

### 1. Deploy a Store

Choose from two deployment options. Use **AWS CloudFormation** to deploy in your AWS account or **Docker Compose** to run the store on a machine you manage.

[![Deploy on AWS][launch-badge]][deploy]

| Option | Where it runs | Setup guide |
| --- | --- | --- |
| **AWS CloudFormation** | In your own AWS account | [AWS setup and maintenance][aws-guide] |
| **Docker Compose** | On a Docker host, such as a cloud VM, VPS, NAS, or local server | [Docker setup and HTTPS][docker-guide] |

[Public Docker image][image] · [CloudFormation template][template]

#### Run with Docker

[Follow the Docker Compose guide][docker-guide] to install or upgrade your store.

### 2. Sign in to Admin

[Sign in to the admin console](docs/admin.md#sign-in) with the credentials from your deployment.

- **AWS** — Open **AdminUrl** from the stack’s **Outputs**. Sign in with **AdminEmail** and **AdminPassword**. If you left **AdminPassword** blank, use **AdminSecretArn** from **Outputs** to retrieve the generated password in AWS Secrets Manager.
- **Docker Compose** — Append `/admin` to your `PUBLIC_URL` and open that address in your browser. Sign in with the `ADMIN_EMAIL` and `ADMIN_PASSWORD` you set in `.env`.

Change the initial password when prompted.

<a name="upload-templates"></a>

### 3. Upload Templates

Publish from the VN app or upload a template file from Admin. After publishing, open your storefront to confirm that the template appears.

#### Publish Templates from the VN App

In the VN app, find your project on **Home** and tap **… → Create Template**. Choose what others can replace, tap **Next**, and wait for the export to finish. VN then opens **Publish Template**.

<a name="vn-app-setup"></a>

**Connect your store (first time only)**

1. **In the admin console**
   - Open **Settings → VN App Connection**.
   - Copy the **Host Address**.
   - To generate a **Store Key**, choose **Generate and replace key**, then click **Replace**. Copy the key when it appears. It’s shown only once. If you replace a key, update any VN apps that still use the old one.
   - If someone else will publish templates, share the **Host Address** and **Store Key** privately with that person.
2. **In the VN app**
   - Open **Publish Template**, set **Upload to** to **My template store**, then tap **Set Up**.
   - Paste the **Host address** and **Store key**. Optionally, enter a **Store name**.
   - Tap **Verify** and confirm that your store name appears on **Publish Template**.

**Publish a template**

On **Publish Template**, select **My template store** under **Upload to**, enter a title, then tap **Publish**.

<p align="center">
  <a href="docs/assets/publish-from-vn.mp4"><img src="docs/assets/publish-from-vn-demo.webp" alt="VN publishing demo showing confirmation, upload progress, and the published template." width="360"></a>
</p>

#### Publish Templates from Admin

1. Open **Templates → Add Template** in Admin and choose a **Template Type**.
   - **Video** — [Export a `.vnt` template from the VN app](https://www.vlognow.me/help/templates/share-template/#share-vn-template-file) and upload it under **VNT File**. You can also upload a **Preview Video**.
   - **Photo** — Download a `.flow` template from the Flow app and upload it under **Flow File**.
2. Add the required **Cover Image**, confirm the title, and wait for the uploads to finish. Click **Add** to publish.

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

## License

The documentation in this repository is licensed under the [Apache License 2.0](LICENSE). The Template Store application source code is currently private. VN trademarks and third-party media are subject to their respective terms.

[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2Fe7242ba4db560da8b6cfa55da4e24754b4b75a4281763186e23b504502d34a76%2Ftemplate.yaml&stackName=vn-template-store-trial
[launch-badge]: https://s3.amazonaws.com/cloudformation-examples/cloudformation-launch-stack.png
[aws-guide]: docs/deploy-aws.md
[docker-guide]: docs/deploy-docker.md
[image]: https://github.com/users/cawcut/packages/container/package/vn-template-store
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/e7242ba4db560da8b6cfa55da4e24754b4b75a4281763186e23b504502d34a76/template.yaml

<!-- aws-template-release-run: 51 -->
