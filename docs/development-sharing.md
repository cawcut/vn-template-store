# Development sharing preview

Set your own public store URL in the root `.env` (this file is ignored by Git):

```dotenv
SHARE_PUBLIC_URL=https://store.example.com/jp/
```

Then run:

```sh
npm run dev:share-link
```

This builds the client and SSR bundles and starts a separate local preview on an automatically allocated port. The console prints local and LAN addresses. Use the LAN address on a phone connected to the same network.

Copy Link and all platform sharing actions use your configured public store URL, for example `https://store.example.com/jp/template/<id>`. Explicitly selected locales are retained, for example `/jp/zh-CN/template/126`. The target market prefix is applied once, independently of the local route's market. Admin preview shares use the same development override.

Pages, APIs, photos and videos continue to load from the local preview. This mode does not create a tunnel, change DNS, or deploy local templates. Facebook reads the existing online page, so the same template ID must exist online; online titles and covers may differ from local data. The poster retains its existing VN import QR behavior.

The command reads the usual `.env` without modifying it and uses the existing development data. Analytics are disabled for this preview. Stop with Ctrl+C and restart after frontend edits.

Optional overrides:

```sh
SHARE_LINK_PORT=8890 npm run dev:share-link
```

Each run builds into a separate ignored directory under `web/.dev-share/` and serves that directory, including its matching SSR bundle. The preview directory is removed on exit. Regular `web/dist` and `web/dist-ssr` outputs remain unchanged, so the test override cannot affect normal development or production artifacts. This local HTTP mode does not enable secure-context-only browser APIs on a phone.

## Fixed template link for sharing tests

When local and online templates differ, set this in the root `.env` and restart `npm run dev:share-link`:

```dotenv
SHARE_LINK_OVERRIDE=https://store.example.com/jp/template/9
```

This exact URL takes priority over the share base, local template ID and selected language for Copy Link and all four platform share actions, including Admin preview. Local preview content and the poster's VN import QR still belong to the selected local template. Facebook reads the fixed online template's metadata. Clear the variable to restore per-template share links. Normal development and production builds ignore this variable.

Platform entries are hidden when the actual shared URL points to a local/private host. A public SHARE_LINK_OVERRIDE keeps Facebook, X and Pinterest available for testing from the LAN preview. Telegram is hidden for all URLs.
