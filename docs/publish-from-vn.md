# Publish Templates

Publish directly from the VN app, or [upload a template file from Admin](admin.md#upload-and-publish-a-template).

## Publish from the VN app

Your phone must be able to reach the store address. Use HTTPS for an internet-facing store.

1. Get the [Host Address and Store key from Admin](admin.md#connect-the-vn-app).

2. In VN, open the **Home** tab, tap **…** next to the project you want to publish, and choose **Create Template**. Select the clips and text others can replace, tap **Next**, and wait for the export to finish. [VN template creation guide](https://www.vlognow.me/help/templates/create-template/#create-a-vn-template)

3. On **Publish Template**, set **Upload to** to **My template store** and tap **Set Up**. In **Enter Your Store Details**, fill in the following fields.
   - **Host address**: copy the full **Host Address** shown in Settings, including `http://` or `https://` and any port shown. For example, keep `:3000` in the AWS storefront URL if it uses a public IP. An address such as `https://templates.example.com` already uses the standard HTTPS port.
   - **Store key**: the key you copied.
   - **Store name (optional)**: any label you like. It only names the store on your phone and is not uploaded.

   Tap **Verify**. VN shows your store's name when the address and key are right.

4. Back on **Publish Template**, enter a title and tap **Publish**. Open your storefront to confirm that the template appears. It goes live without a review step.

## Troubleshoot Verify

If Verify fails, read the message VN shows, then check:

- **Host address** matches Settings. Check the scheme, hostname or IP, and any port shown. Paste just the address.
- **The phone can reach the store.** Open the Host address in the phone's browser: your storefront should load. If it does not, the phone cannot reach the store (a firewall, a wrong IP, or the phone is not on the same network).
- **Store key** must match the current key for the store. See [Connect the VN app](admin.md#connect-the-vn-app) to generate or replace it.

## Upload and publish from Admin

[Follow the Admin upload guide](admin.md#upload-and-publish-a-template).

## Open a template in VN

Open the published template on the storefront. On a phone, tap **Open in VN**. On a computer, scan the template’s QR code with the VN app.
