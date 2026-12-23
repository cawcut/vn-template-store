# QA package updates

A QA store can install a local Docker image package from **Admin → Settings → Software Updates**. Its host runner processes packages for this isolated Compose store. The public release feed and the standard AWS stack continue to use official releases.

## Set up the QA store once

On a QA Docker host, install Docker with Compose and Python 3.12 or newer. Use a dedicated QA directory and put a store `.env` file there. Follow the [Docker guide](../../docs/deploy-docker.md#start-the-store) for the required variables and set `PUBLIC_URL` to the address QA uses.

From this checkout, start the runner with a public image that supports local updates:

```sh
python3 scripts/qa-update.py serve --directory /path/to/qa-store --port 3000 \
  --image ghcr.io/cawcut/vn-template-store:0.7.13
```

Keep the runner active on the QA host. It creates its own Compose project, binds to the specified loopback port, and stores the database and files under the QA directory. For remote QA users, point an HTTPS proxy at that port and allow ZIP uploads up to 1 GiB. An EC2 host can run this Compose setup as a separate QA deployment. The public CloudFormation stack does not install the QA runner.

## Send a build to QA

Run the packaging script from the checkout you want to test. It builds the current Git commit, so commit local changes before packaging. The commit must include the QA package feature so it still supports local updates after installation. No push or release tag is needed. Use the architecture of the QA host:

```sh
python3 scripts/qa-update.py package --platform linux/amd64
```

Use `linux/arm64` for an ARM host. Send the resulting ZIP to QA. The runner accepts packages produced by trusted team members and checks the image, checksum and architecture.

In **Software Updates**, choose the ZIP and click **Upload Update Package**. Check the version and commit the page shows, then click **Install Update**. The runner backs up QA data, replaces the container and checks the resulting version and commit. It restores the previous image and data if installation fails. The storefront may be briefly unavailable during the swap. The backups are retained under the QA directory.
