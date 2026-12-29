# Deploy on AWS

Run the store on a single EC2 instance in your AWS account.

## Create the stack

The AWS identity you use needs permission to create and delete the stack's EC2, VPC, IAM, Secrets Manager, and Systems Manager (SSM) resources. The stack uses SSM Parameter Store for the Amazon Linux AMI lookup and installed version, and creates SSM documents for upgrades. If you select S3, it also needs permissions for S3 and CloudFront. The resources are billed to your AWS account.

1. Click [**Deploy on AWS**][deploy] to open CloudFormation Quick Create in Oregon (`us-west-2`). Sign in to the AWS account where you want to deploy.
2. Keep the default stack name or choose a unique name for this deployment. Review the parameters below.
3. Review the resources, acknowledge IAM resource creation, and click **Create stack**. Wait for `CREATE_COMPLETE`, then open the stack's **Outputs** tab.

| Parameter | What to enter |
| --- | --- |
| `AdminEmail` | The email address you will use to sign in to the store's admin console. Defaults to `admin@example.com`. |
| `AdminPassword` | Your initial admin password. Enter 8–128 printable ASCII characters without spaces, or leave it blank to generate a password in AWS Secrets Manager. |
| `DomainName` | Optional lowercase DNS hostname such as `templates.example.com`. Enter the hostname only. Leave it blank to use the stack's public IP. |
| `SiteLanguage` | Choose the storefront language for unprefixed URLs such as `/`. On a new store, `preserve` (the default) starts in English. The admin console is always in English. |
| `GtmContainerId` | Optional container ID for the public storefront. See [Google Tag Manager](#google-tag-manager) for the default and how to turn it off. |
| `MediaCoverMaxEdge` | Maximum long edge of list covers in pixels. Choose 480, 720 (default), or 960. |
| `MediaPreviewMaxEdge` | Maximum long edge of optimized preview videos in pixels. Choose 720, 960 (default), or 1280. |
| `MediaPreviewQuality` | Choose `balanced` (default, up to 30 fps), `high` (up to 60 fps), or `original` (skip preview encoding). |
| `FileStorage` | The default `s3` stores uploads in a private S3 bucket and delivers them through CloudFront. Choose `ebs` to keep uploads on the instance disk. S3 requires an image version with S3 storage support. |
| `ImageTag` | Container image version. Keep the version selected by the deployment link. |
| `AmazonLinuxAmi` | Amazon Linux image. Keep the default for this deployment. |

## Open your store

If you set a custom hostname, create the DNS A record shown in **Outputs → DomainDnsRecord** with your DNS provider. The record points the hostname to **PublicIp**. Caddy requests an HTTPS certificate once public DNS points to the instance. The stack can finish creating before the hostname is ready.

1. Open **StoreUrl** for the storefront. **HealthUrl** should return `"ok": true`. If you selected S3, it should also report `"storage": "s3"`.
2. Open **AdminUrl** and follow the [Admin sign-in guide](admin.md#sign-in).

The public IP option uses HTTP on port 3000. Use trial data and a password you do not use elsewhere. To publish from the VN app, follow the [VN app publishing steps](../README.md#publish-templates-from-the-vn-app).

## Storage and AWS charges

The stack creates a `t3.small` EC2 instance, a 20 GiB encrypted `gp3` EBS disk, an Elastic IP, network and IAM resources, and a Secrets Manager secret. The SQLite database lives on EBS in both modes. With the default `s3` mode, the stack creates a private S3 bucket for uploads and a CloudFront distribution for downloads. S3 storage and requests and CloudFront data transfer are billed by usage. With `ebs`, the instance disk also holds uploaded files. The stack pulls the public image `ghcr.io/cawcut/vn-template-store` at the selected version.

Choose the storage mode when you create the stack. Keep the existing mode when updating a stack. To change modes, export your store data and plan a migration before creating a new stack. Changing the parameter does not move existing files.

## Google Tag Manager

When creating a stack, leave `GtmContainerId` blank to load the VN Template Store container (`GTM-P7H454DM`), enter your own `GTM-…` ID, or enter `disabled` to turn tracking off.

For an existing deployment, set `GTM_CONTAINER_ID` in `/opt/vn-template-store/store.env` before upgrading to a version that supports Google Tag Manager. The upgrade reads that file when it creates the new container. An empty or unset value, or `disabled`, turns tracking off. This setting does not require a stack update.

## Media optimization

Choose the media parameters when creating a stack. Existing stores can upgrade the app with the usual **Upgrade on AWS** flow and use the defaults. To customize them, create a change set using the [current CloudFormation template][template]. Keep the existing storage, image tag, and domain values, then review the change set before executing it. Once the template is installed, future adjustments only require updating these stack parameters.

The running store checks the AWS settings about once a minute. New and replaced media uses the updated values. Previously uploaded media and already queued jobs keep their existing settings.

## Upgrade the store

1. Open **Admin → Settings → Software Updates** and review **Release Notes**. Choose **Upgrade** to start the update. The store is briefly unavailable while the runbook backs up the data and switches containers. You can follow the result in Software Updates after the store restarts. [Admin guide: Check for updates](admin.md#check-for-updates)
2. After the upgrade succeeds, request **HealthUrl** from the stack outputs. Confirm that `/healthz` returns HTTP `200`, `"ok": true`, and the target version.
3. Open **StoreUrl** from the stack outputs in a browser, then open an existing template's detail page. Confirm that the storefront homepage and the template content load.

### Upgrade an older stack

For stacks that open the AWS Console, sign in to the AWS account that owns the stack, confirm **TargetVersion**, then choose **Execute**. If the field is blank, enter the version shown in Settings. The stack's **UpgradeUrl** also opens the runbook directly.

If Admin shows an update without an **Upgrade** button, check the running version in **HealthUrl** against the `minimum_version` in the [release manifest][release-manifest]. If your version meets that requirement, check whether your stack needs a template update.

### Check whether an existing stack needs a template update

Open the existing stack in CloudFormation and check its **Resources** tab. An older stack needs the one-time template update if it lacks any of the resources used by the current upgrade flow, including `StoreDeploymentRole`, `StorePermissionsBoundary`, `StoreInAppUpgradePolicy`, or `StoreUpgradeAutomation`. If it lacks `StoreInstalledVersion`, it also lacks the version record used when EC2 is replaced. The version shown in Software Updates describes the running image. Use the CloudFormation resources to check the deployed template.

1. Create an update change set on the existing stack using the [current CloudFormation template][template]. Keep the existing `FileStorage`, `ImageTag` and domain values. Leave `SiteLanguage` at `preserve` to keep the language saved in the store database. A release can still require administrator review for infrastructure changes after the one-time update.
2. Review **Action** and **Replacement** for `StoreInstance`, its root EBS disk, the network interface and Elastic IP, and, in S3 mode, `FileBucket` and its CloudFront distribution. The root EBS disk is attached to `StoreInstance`, so it may have no separate row. Check the instance's property changes, especially `UserData`, `LaunchTemplate`, and `BlockDeviceMappings`. Treat `Conditional` replacement as a reason to inspect the details before executing. [AWS change set review guide](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets-view.html)
3. [Back up the store](#back-up-the-store) before executing a change set that can replace the instance or storage. Schedule downtime if the EC2 instance will restart. After `UPDATE_COMPLETE`, open **HealthUrl** and verify the current version before retrying **Upgrade**. For an image that still uses the AWS Console flow, run the upgrade through **UpgradeUrl**.

Stacks with a custom CloudFormation service role require administrator review for stack changes.

Upgrades on stacks using the 0.6.8 template and later record the running version in a stack-specific Systems Manager parameter. A replacement EC2 instance uses that version, or **ImageTag** if no version has been recorded. Back up the instance data separately so it can be restored after replacement.

### Automatic CloudFormation changes

On stacks provisioned with the CloudFormation deployment role, the runbook checks the release template only when the [release manifest][release-manifest] includes `stack_template_sha256`. It can automatically apply changes to the `StoreReleasePermissions` policy document within its permissions boundary. Other infrastructure changes require administrator review in CloudFormation before upgrading. When the field is absent, as in release `0.7.10`, the runbook skips the stack update and proceeds with the container upgrade.

### Recover from a failed upgrade

If the container upgrade fails, the runbook attempts to restore the previous container and store data. An IAM policy update that already succeeded remains applied. After the rollback attempt, confirm that **HealthUrl** returns HTTP `200`, `"ok": true`, and the previous version. Then open **StoreUrl** and an existing template's detail page to verify that the store has recovered.

## Back up the store

The SQLite database is at `/opt/vn-template-store/data/store.db` on the instance's root EBS volume in both storage modes. In EBS mode, that volume also holds the uploads.

1. In the stack's **Resources** tab, open **StoreInstance** in EC2. Stop the instance and wait for **Stopped** so the store has finished writing to disk.
2. In the instance's **Storage** tab, open its root volume. Choose **Actions → Create snapshot**, then wait for that snapshot to reach **Completed** before continuing with maintenance or deleting the stack. You can create a volume from the snapshot later to recover the data. Restart the instance if you need the store online before performing maintenance. [AWS EBS snapshot guide](https://docs.aws.amazon.com/ebs/latest/userguide/ebs-creating-snapshot.html)
3. In S3 mode, record **Outputs → FileBucketName** before deleting the stack. Keep that bucket or copy the objects elsewhere before removing it.

## Remove the deployment

[Back up the store](#back-up-the-store) before deleting the stack if you want to retain its data.

### Delete the stack

In [CloudFormation Stacks in Oregon][stacks], select your stack, choose **Delete**, and wait for `DELETE_COMPLETE`. Standard stack deletion releases the Elastic IP and removes the instance, its disk and store data, the network, IAM resources, the CloudFront distribution, and the initial-password secret. The S3 file bucket is retained and continues to incur storage charges. When you no longer need it, empty and delete it in the S3 console. Remove any DNS record you created with your DNS provider.

If deletion returns `DELETE_FAILED`, check **Events** for the resource that blocked deletion, resolve the issue, then retry. Force deletion can leave resources that still incur charges. [AWS stack deletion guide][delete-guide]

[Download the CloudFormation template][template]

[stacks]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks
[delete-guide]: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-delete-stack.html
[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2Fbb2d0d4eef538aa5cf8d7015cb65e371746d6f12739e786f8e1d50adbdcded86%2Ftemplate.yaml&stackName=vn-template-store-trial
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/bb2d0d4eef538aa5cf8d7015cb65e371746d6f12739e786f8e1d50adbdcded86/template.yaml
[release-manifest]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/release.json
