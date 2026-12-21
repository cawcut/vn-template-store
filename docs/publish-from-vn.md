# Publish Templates from VN

Publish a template directly from the VN mobile app to your store. If you already have a template file, you can [upload it from Admin](admin.md#upload-and-publish-a-template).

## Publish from the VN app

### Create a template

1. In VN, open **Home**, tap **…** next to your project, and choose **Create Template**.
2. Select the clips and text that other people can replace, then tap **Next**. Wait for the export to finish. [VN template creation guide](https://www.vlognow.me/help/templates/create-template/#create-a-vn-template)

### Connect your store

You only need to set up the connection once. If VN is already connected to your store, skip to [Publish the template](#publish-the-template).

1. In your store’s admin console, get the [Host Address and Store Key](admin.md#connect-the-vn-app).
2. Open the **Host Address** in your phone’s browser and confirm that the storefront loads. For a local store, connect your phone to a network that can reach it. Use HTTPS for a store that’s accessible over the internet.
3. In VN, on **Publish Template**, set **Upload to** to **My template store**, then tap **Set Up**.
4. In **Enter Your Store Details**, paste the **Host address** exactly as shown in Admin, including `http://` or `https://` and any port shown. Paste your **Store key**. You can leave **Store name** blank or enter a label for the store on your phone.
5. Tap **Verify**. When the connection succeeds, your store name appears on **Publish Template**.

<p>
  <img src="assets/vn-publish-setup.png" alt="Publish Template with My template store selected and the Set Up button visible" width="42%">
  <img src="assets/vn-store-details.png" alt="Enter Your Store Details with the Host address, Store key, and Verify button" width="42%">
</p>

### Publish the template

1. On **Publish Template**, make sure **Upload to** is set to **My template store** and the intended store is shown.
2. Enter a title and tap **Publish**. Open your storefront to confirm that the template appears.

## Troubleshoot Verify

1. Open the **Host address** in your phone’s browser. If the storefront doesn’t load, check the address, port, and network connection first.
2. If the storefront loads but **Verify** fails, compare the address in VN with the one shown in Admin, including the scheme and any port. Then confirm that you pasted the current **Store Key**. If the key was replaced, use the new one. [Connect the VN app in Admin](admin.md#connect-the-vn-app)

## Open a template in VN

Open the template page on your storefront. If you’re browsing on your phone, tap **Open in VN**. If you’re browsing on a computer, use the VN app on your phone to scan the QR code on the page.
