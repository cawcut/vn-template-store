# Publish Templates

Publish directly from the VN app, or [upload a template file from Admin](admin.md#upload-and-publish-a-template).

## Publish from the VN app

Your phone must be able to reach the store address. Use HTTPS for an internet-facing store.

1. Get the [Host Address and Store key from Admin](admin.md#connect-the-vn-app).

2. In VN, open **Publish Template**, set **Upload to** to **My template store**, and tap **Set Up**. In **Enter Your Store Details**, fill in the following fields.
   - **Host address**: the **Host Address** shown in Settings, exactly as shown: `http://` or `https://`, the IP or domain, and the port, with nothing after it.
   - **Store key**: the key you copied.
   - **Store name (optional)**: any label you like. It only names the store on your phone and is not uploaded.

   Tap **Verify**. VN shows your store's name when the address and key are right.

3. Publish as usual. The template appears on your storefront straight away, with no review step.

## Troubleshoot Verify

If Verify fails, read the message VN shows, then check:

- **Host address** matches Settings exactly. A missing port, `https://` instead of `http://`, or anything after the address makes Verify fail.
- **The phone can reach the store.** Open the Host address in the phone's browser: your storefront should load. If it does not, the phone cannot reach the store (a firewall, a wrong IP, or the phone is not on the same network).
- **Store key** must match the current key for the store. See [Connect the VN app](admin.md#connect-the-vn-app) to generate or replace it.

## Upload and publish from Admin

[Follow the Admin upload guide](admin.md#upload-and-publish-a-template).

## Open a template in VN

Open the published template on the storefront. On a phone, tap **Use Template in VN**. On a computer, scan the template’s QR code with the VN app.
