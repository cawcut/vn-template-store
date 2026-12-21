<h1 align="center">VN Template Store</h1>

<h3 align="center">Publish templates from VN to a store you host.</h3>

<p align="center">Give your templates a storefront where anyone can browse, preview, and open them in VN.</p>

<p align="center">
  <img src="docs/assets/publish-from-vn-story.webp" alt="Connect the VN app to your store, verify the connection, and publish a template to the storefront." width="100%">
</p>

<p align="center">
  <a href="https://vlognow.me/">VN Website</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#publish-templates-from-the-vn-app">Publish from VN</a> ·
  <a href="docs/admin.md">Admin guide</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/users/cawcut/packages/container/package/vn-template-store"><img alt="Release 0.7.10" src="https://img.shields.io/badge/release-0.7.10-blue.svg?style=flat"></a>
  <a href="docs/deploy-docker.md"><img alt="Docker for amd64 and arm64" src="https://img.shields.io/badge/docker-amd64%20%7C%20arm64-2496ED.svg?style=flat"></a>
  <a href="#deploy"><img alt="AWS CloudFormation" src="https://img.shields.io/badge/AWS-CloudFormation-FF9900.svg?style=flat"></a>
</p>

---

## What is VN Template Store

VN Template Store is a self-hosted website for sharing VN templates. You can upload templates from the VN app or the web admin console, then organize them into categories and collections in the admin console. Visitors can preview templates on the web. On desktop, they can scan the QR code with the VN app on their phone. On mobile, they can tap **Open in VN** to use the template in the app.

## Quick start

1. **Start a store.** [Deploy on AWS][aws-guide] or [run with Docker Compose][docker-guide].
2. **[Sign in to Admin](docs/admin.md#sign-in).** Change the initial password when prompted.
3. **Publish your first template.** Choose either path:
   - [Upload a template file from Admin](#publish-templates-from-admin). Select a `.vnt` video template or a `.flow` photo template, add a cover image, confirm the title, then click **Add**.
   - [Publish from the VN app](#publish-templates-from-the-vn-app). Connect VN with your store's Host Address and Store key, then publish from your phone.

Open your storefront to see the published template.

## Publish Templates from the VN App

Get your [Host Address and Store key from Admin](docs/admin.md#connect-the-vn-app).

![VN App Connection in the admin console, showing the Host Address and Store Key settings.](docs/assets/vn-app-connection.png)

In VN, open **Publish Template**, choose **My template store**, and tap **Set Up**. Enter the address and key, tap **Verify**, then publish.

<p align="center">
  <img src="docs/assets/vn-publish-setup.png" alt="Publish Template with My template store selected and the Set Up button visible." width="42%">
  <img src="docs/assets/vn-store-details.png" alt="Enter Your Store Details with the Host address, Store key, and Verify button." width="42%">
</p>

The published template appears in your store. Visitors can open its preview and scan the QR code with VN.

![Sample Template Store showing featured collections, category filters, and the template grid.](docs/assets/storefront-preview.png)

![A template details panel showing a video preview, template information, and the QR code panel for VN.](docs/assets/template-details-preview.png)

[View the full publishing guide][publish-guide] for troubleshooting.

## Publish Templates from Admin

Already have a template file? See the [Admin guide](docs/admin.md#upload-and-publish-a-template) to upload it, publish it, and manage its visibility.

## Deploy

[![Deploy on AWS][launch-badge]][deploy]

| Option | Where it runs | Setup guide |
| --- | --- | --- |
| **AWS CloudFormation** | In your own AWS account | [AWS setup and maintenance][aws-guide] |
| **Docker Compose** | On a Docker host, such as a cloud VM, VPS, NAS, or local server | [Docker setup and HTTPS][docker-guide] |

[Public Docker image][image] · [CloudFormation template][template]

### Run with Docker

[Follow the Docker Compose guide][docker-guide] to install or upgrade your store.

## FAQ

**Do I need an AWS account?** Only for CloudFormation. Use the [public Docker image][image] on a Docker host you manage.

**Can I try it without buying a domain?** Yes. The AWS stack can use its public IP, and Docker can use a LAN address your phone can reach. Use HTTPS for an internet-facing store. See the [AWS][aws-guide] and [Docker][docker-guide] guides.

**Why does Verify fail in VN?** Open the store address on your phone first, then check that the host address and Store key match the admin console. See [Troubleshoot Verify](docs/publish-from-vn.md#troubleshoot-verify).

## Contributing

[Open an issue][issues] to report a problem or suggest a feature.

[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2Fe7242ba4db560da8b6cfa55da4e24754b4b75a4281763186e23b504502d34a76%2Ftemplate.yaml&stackName=vn-template-store-trial
[launch-badge]: https://s3.amazonaws.com/cloudformation-examples/cloudformation-launch-stack.png
[aws-guide]: docs/deploy-aws.md
[docker-guide]: docs/deploy-docker.md
[publish-guide]: docs/publish-from-vn.md
[image]: https://github.com/users/cawcut/packages/container/package/vn-template-store
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/e7242ba4db560da8b6cfa55da4e24754b4b75a4281763186e23b504502d34a76/template.yaml
[issues]: https://github.com/cawcut/vn-template-store/issues

<!-- aws-template-release-run: 51 -->
