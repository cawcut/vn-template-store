# VN Template Store

Deploy VN Template Store in your own AWS account to publish and manage templates for the VN app. This deployment runs on a single EC2 instance and works with a public IP or a domain you manage.

[![Deploy on AWS][launch-badge]][deploy]

## Deploy on AWS

1. Click **Deploy on AWS** and sign in to the AWS account where you want to deploy. The button opens CloudFormation Quick Create in Oregon (`us-west-2`).
2. Keep the default stack name or choose a unique name for this deployment. Review the parameters below.
3. Review the resources, acknowledge IAM resource creation, and click **Create stack**. Wait for `CREATE_COMPLETE`, then open the stack's **Outputs** tab.

The AWS identity you use needs permission to create and delete the stack's EC2, VPC, IAM, and Secrets Manager resources. If you select S3, it also needs permissions for S3 and CloudFront. The resources are billed to your AWS account.

| Parameter | What to enter |
| --- | --- |
| `AdminEmail` | The email address you will use to sign in to the store's admin console. Defaults to `admin@example.com`. |
| `AdminPassword` | Your initial admin password. Enter 8–128 printable ASCII characters without spaces, or leave it blank to generate a password in AWS Secrets Manager. |
| `DomainName` | Optional hostname such as `templates.example.com`. Enter the hostname only. Leave it blank to use the stack's public IP. |
| `FileStorage` | The default `s3` stores uploads in a private S3 bucket and delivers them through CloudFront. Choose `ebs` to keep uploads on the instance disk. S3 requires an image version with S3 storage support. |
| `ImageTag` | Container image version. Keep the default `0.2.0` for this release. |
| `AmazonLinuxAmi` | Amazon Linux image. Keep the default for this deployment. |

## Open your store

If you set a custom hostname, create the DNS A record shown in **Outputs → DomainDnsRecord** with your DNS provider. The record points the hostname to **PublicIp**. Caddy requests an HTTPS certificate once public DNS points to the instance. The stack can finish creating before the hostname is ready.

1. Open **StoreUrl** for the storefront. **HealthUrl** should return `"ok": true`. If you selected S3, it should also report `"storage": "s3"`.
2. Open **AdminUrl** and sign in with **AdminEmail** and the initial password you entered. If you left the password blank, use **AdminSecretArn** to find it in Secrets Manager, then choose **Retrieve secret value**. The first sign-in requires you to change the password.

The public IP option uses HTTP on port 3000. Use trial data and a password you do not use elsewhere. To test from the VN app, use **StoreUrl** as the store host.

## Storage and AWS charges

The stack creates a `t3.small` EC2 instance, a 20 GiB encrypted `gp3` EBS disk, an Elastic IP, network and IAM resources, and a Secrets Manager secret. The SQLite database lives on EBS in both modes. With the default `s3` mode, the stack creates a private S3 bucket for uploads and a CloudFront distribution for downloads. S3 storage and requests and CloudFront data transfer are billed by usage. With `ebs`, the instance disk also holds uploaded files. The stack pulls the public image `ghcr.io/cawcut/vn-template-store:0.2.0`.

Choose the storage mode when you create the stack. Keep the existing mode when updating a stack. To change modes, export your store data and plan a migration before creating a new stack. Changing the parameter does not move existing files.

## Remove the deployment

Export any store data you want to keep. In [CloudFormation Stacks in Oregon][stacks], select your stack, choose **Delete**, and wait for `DELETE_COMPLETE`. Standard stack deletion releases the Elastic IP and removes the instance, its disk and store data, the network, IAM resources, the CloudFront distribution, and the initial-password secret. The S3 file bucket (**Outputs → FileBucketName**) is kept so uploaded templates are not lost by accident, and it keeps incurring storage charges: when you no longer need it, empty and delete it in the S3 console. Remove any DNS record you created with your DNS provider.

If deletion returns `DELETE_FAILED`, check **Events** for the resource that blocked deletion, resolve the issue, then retry. Force deletion can leave resources that still incur charges. [AWS stack deletion guide][delete-guide]

[View the CloudFormation template][template]

[deploy]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks/create/review?templateURL=https%3A%2F%2Fvn-template-store-deploy.s3.us-west-2.amazonaws.com%2Freleases%2Fmanaged%2F3db0e3e49633a12e143efdf09cac34b624bef7e5acd1f5016f7c6071215669c0%2Ftemplate.yaml&stackName=vn-template-store-trial
[launch-badge]: https://s3.amazonaws.com/cloudformation-examples/cloudformation-launch-stack.png
[stacks]: https://us-west-2.console.aws.amazon.com/cloudformation/home?region=us-west-2#/stacks
[delete-guide]: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/cfn-console-delete-stack.html
[template]: https://vn-template-store-deploy.s3.us-west-2.amazonaws.com/releases/managed/3db0e3e49633a12e143efdf09cac34b624bef7e5acd1f5016f7c6071215669c0/template.yaml

<!-- aws-template-release-run: 9 -->
