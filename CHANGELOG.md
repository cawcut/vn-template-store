# Changelog

What changed in each release of the VN Template Store, newest first. Read the
**Upgrade notes** of every version between yours and the new one before
upgrading.

Versions follow [Semantic Versioning](https://semver.org/). Until 1.0, a new
minor version (0.2 → 0.3) may change the database: back up before moving to
it, because going back needs that backup. A patch version (0.2.0 → 0.2.1)
normally avoids database changes. Check the upgrade notes for exceptions.

## [0.7.26]

### Changed

- Added the `replace_template_source` MCP tool to replace up to 50 video VNT or photo FLOW sources in one operation. Each template keeps its ID, URL, cover, preview, and other settings. If any input fails validation, the batch makes no changes.

## [0.7.25]

### Changed

- Removed the How to Use link from the storefront footer.

### Fixed

- Show the installed version immediately after a successful AWS upgrade.

## [0.7.24]

### Fixed

- Software Updates refreshes the installed version and update status after a successful AWS upgrade, without requiring a page refresh or navigating away. The page shows “You're up to date.” instead of leaving the previous version or upgrade completion message on screen.

## [0.7.23]

### Changed

- This maintenance release contains no application changes from 0.7.22. It is published to verify the in-app software update experience.

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- AWS stores can upgrade through **Admin → Settings → Software Updates**. Docker deployments can follow the [Docker upgrade and rollback guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.22]

### Changed

- Template cards and detail previews no longer display template usage counts.
- Clarified that collection cover images appear on collection cards on the store homepage and collections page, with updated guidance in all supported languages.

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- AWS stores can upgrade through **Admin → Settings → Software Updates**. Docker deployments can follow the [Docker upgrade and rollback guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.21]

### Fixed

- Software Updates preserves an in-progress AWS upgrade when navigating between settings pages and shows the completed result without offering the same upgrade again.
- Aligned publishing and visibility switches across Admin side panels.

### Changed

- Clarified image upload guidance for templates, collections, categories, and store branding. Image cropping controls are temporarily hidden across upload fields.
- Updated interface translations for sharing, poster images, and Admin controls.
- Clarified platform-specific upgrade instructions and bearer token setup in the [Admin guide](docs/admin.md).

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- AWS stores can upgrade through **Admin → Settings → Software Updates**. Docker deployments can follow the [Docker upgrade and rollback guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.20]

### Added

- Storefront GA4 analytics records page views, searches, template previews, Open in VN actions, downloads, and help and outbound link clicks. Admin and sign-in pages remain untagged.
- Template uploads can be saved as unpublished or published immediately.
- Added setup instructions for Admin MCP and REST API clients, with improved code examples and copy feedback.

### Changed

- Improved template file validation, image upload limits, crop controls, and collection image management.
- Unified Admin confirmation dialogs, inline settings actions, store key setup, and release note headings.
- Simplified storefront navigation and collection layouts.

### Fixed

- Bulk action controls remain above open Admin side panels.

### Upgrade notes

- GA4 analytics is enabled by default using the VN Template Store measurement ID. Set `GA_MEASUREMENT_ID` to your own ID or `disabled` to turn it off. Search terms are included in analytics events; see the [analytics guide](docs/analytics.md) for the event list and configuration.
- When using direct GA4 analytics, set `GTM_CONTAINER_ID=disabled` unless you intentionally need a separate GTM container, to avoid duplicate collection.
- This release adds no database migration or automatic CloudFormation stack update. Existing stores can upgrade through **Admin → Settings → Software Updates**; Docker Compose deployments can follow the [Docker upgrade guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.19]

### Changed

- AWS deployments configure storefront cover size, preview size, and preview quality through CloudFormation. The Admin settings page no longer includes these controls.

### Upgrade notes

- Existing stacks can upgrade the app as usual and use the defaults of 720 px covers, 960 px previews, and Balanced quality. Apply the new CloudFormation template separately if you want to customize those values. Docker deployments also use the defaults. Values previously set in Admin on 0.7.18 for future uploads are replaced by deployment settings or defaults.

## [0.7.18]

### Added

- Admin can configure storefront cover size, preview size, and preview quality under **Settings → Media Optimization**.
- A background job generates smaller WebP list covers and H.264 previews for new or replaced template media. The storefront continues to serve the original when optimization does not yield a smaller file.

### Upgrade notes

- The store applies an additive database migration at startup. Previously published media and template packages are retained, and optimization does not enqueue a backfill.
- FFmpeg is included in the Docker image. The existing AWS upgrade flow can install this release without a CloudFormation change.

## [0.7.17]

### Added

- Template details include a Share action that copies a short link, preserving the storefront's market and language when applicable.
- Mobile storefronts include a navigation menu with localized labels.

### Changed

- Template detail URLs now use `/template/:slug/:id`. Short links at `/template/:id` resolve to the current detail page, and older `/detail/` links redirect to the new path.
- Software Updates shows clearer checking, upgrade progress, and failure states, and displays formatted release notes.
- Improved the Admin API token table, code examples, and copy actions.
- Refined localized header layouts and English interface text. The About link is hidden in the storefront footer.

### Fixed

- Prevented the store logo from briefly disappearing while loading.
- Added localized copy-failure messages for all supported storefront languages.

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- Existing stores can upgrade through **Admin → Settings → Software Updates**. Docker Compose deployments can follow the [Docker upgrade guide](docs/deploy-docker.md#upgrade-the-store).
- Custom gateways that restrict storefront paths must forward `/template/` requests to the store. Existing `/detail/` links remain supported through redirects.

## [0.7.16]

### Added

- Storefronts can load a Google Tag Manager container configured per deployment with `GTM_CONTAINER_ID`. Admin and sign-in pages remain untagged.
- New AWS deployments can select a container ID, use the default VN Template Store container, or disable Google Tag Manager in CloudFormation.

### Upgrade notes

- Existing stores can set `GTM_CONTAINER_ID` in their deployment environment before upgrading. Tracking stays off if the setting is empty or set to `disabled`.
- This release adds no database migration or automatic CloudFormation stack update.

## [0.7.15]

### Changed

- Renaming a template in Admin updates its storefront URL and sitemap entry. Custom URL slugs are available through the Admin API.
- After opening a template from a collection, you can return to that collection from the detail page breadcrumb, including after a refresh or a visit from a legacy collection link.

### Fixed

- The storefront keeps the last known store name when its settings API is temporarily unavailable.

### Upgrade notes

- Existing template URLs stay the same until their slugs change. After a slug changes, use the new URL in shared links.
- This release adds no database migration or automatic CloudFormation stack update.

## [0.7.14]

### Changed

- Docker self-hosted stores can opt in to installing custom image ZIPs from **Admin → Settings → Software Updates**. The local runner verifies the package, replaces the store container and restores the previous image and data if installation fails.
- The Docker deployment guide now covers initial runner setup, packaging a customized build and installing it from Admin.
- AWS CloudFormation deployments continue to use **Upgrade on AWS**. Local ZIP uploads are available only to Docker deployments with the runner enabled.

### Upgrade notes

- Existing Docker stores need to configure the local runner once before the upload option appears. Previously configured runners and ZIP packages remain compatible.
- This release adds no database migration or automatic CloudFormation stack update.

## [0.7.13]

### Added

- Developers can build a local Docker ZIP for QA from the current commit. Stores configured with the QA Compose runner can upload, review and install that package from **Software Updates**.
- The QA runner verifies the package and host architecture, then checks the new container and restores the previous image and data if installation fails.

### Upgrade notes

- Start the QA runner with this release before trying a local package. This release adds no database migration or automatic CloudFormation stack update.

## [0.7.12]

### Added

- Added an About page with store information and license details.
- Added a How to Use page with instructions for opening templates on mobile and desktop, editing, exporting, and frequently asked questions.
- Administrators can find templates by ID in the template list search.

### Changed

- Refined storefront branding, store information, navigation, and shared action buttons.
- Updated template cards, metadata icons, detail previews, and collection layouts to align with the VN portal.
- Fonts are served locally, removing the storefront's dependency on external font requests.

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- Existing stores can upgrade through **Admin → Settings → Software Updates**. Docker Compose deployments can follow the [Docker upgrade guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.11]

### Added

- Published the Template Store source code and development guide so you can build and run the store from source.

### Changed

- Opening a template now takes visitors to a dedicated detail page. The mobile layout keeps the **Open in VN** action within reach, and category pages keep their breadcrumbs on smaller screens.
- Improved storefront empty states and localized not-found pages. Photo templates no longer display a video duration.
- Updated dependencies and refreshed storefront typography.

### Upgrade notes

- This release adds no database migration or automatic CloudFormation stack update.
- AWS deployments that support in-app upgrades can upgrade from **Admin → Settings → Software Updates**. Docker Compose deployments can follow the upgrade steps in the [Docker guide](docs/deploy-docker.md#upgrade-the-store).

## [0.7.10]

### Changed

- The public template list is the storefront homepage. Categories, collections, tags, search, pagination and template details use shorter URLs without the `/templates` prefix.
- Older storefront page links redirect to their corresponding short URLs. Market and language prefixes remain available, and the storefront links and sitemaps use the new paths.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update.
- If you use a shared-domain gateway that redirects the homepage to `/templates`, update the gateway before upgrading the stores. The gateway must forward the homepage and the new public paths to the storefront origin.

## [0.7.9]

### Fixed

- The optional shared Admin gateway supports an unprefixed `/admin` on the shared HTTPS domain. Its session is scoped to the unprefixed API, so regional Admin sessions remain separate.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update. Standard deployments keep their existing Admin configuration.

## [0.7.8]

### Fixed

- Admin pages under market prefixes such as `/jp/admin` use the English Admin catalog for Settings navigation, headings, and other messages resolved outside React components.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update.

## [0.7.7]

### Added

- Regional stores can opt into Admin paths such as `/jp/admin` on a shared domain. Sign-in, sign-out and Admin API requests stay in the selected market, with separate session cookies for each market.
- The shared Admin routes require a per-store gateway token, so the origin can reject direct access to those routes.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update.
- Standard deployments keep their existing Admin URLs and sessions. The shared Admin gateway is opt-in through `ADMIN_PUBLIC_URL` and `ADMIN_ORIGIN_TOKEN`, configured separately from the public deployment template. Operators sign in again when switching to the shared Admin URL.

## [0.7.6]

### Changed

- Graphic VNT files (media type 14) are stored with the `.flow` extension, matching VN. Files uploaded earlier keep their `.vnt` URLs, so app caches stay valid.
- Admin template uploads accept `.flow` files for graphic VNTs, and choosing one switches the upload to Photo. The upload types are now labelled Video and Photo.

### Fixed

- The optional storefront gateway uses CloudFront Functions-compatible JavaScript for its market list, sitemap index, and market redirects.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update. Stores using the shared-domain gateway should update the `showcase-gateway.yaml` stack separately.

## [0.7.5]

### Added

- Independent regional storefronts can share a domain under market paths such as `/jp/templates` and `/kr/templates`. Language switching keeps visitors in the same market.

### Upgrade notes

- Existing stores can upgrade through Admin. This release adds no database migration or automatic CloudFormation stack update.
- The standard deployment keeps the single-store URL structure. The shared domain is opt-in through `SHOWCASE_PUBLIC_URL` and a separate gateway template.

## [0.7.4]

### Fixed

- Selecting the site's default language returns the current storefront page to its unprefixed URL. Explicit language URLs remain available.
- Visitors can change languages from template details without losing the page, query parameters, or anchor.

### Upgrade notes

- Existing stacks can upgrade from Admin without applying a CloudFormation template change. This release adds no database migration.

## [0.7.3]

### Added

- The Software Updates API reports the deployment type and the available update action while retaining the existing version and AWS upgrade fields.
- Docker Compose and standalone Docker installs can identify their deployment type and receive a manual update action when a supported release is available.

### Upgrade notes

- Existing AWS stacks can upgrade from Admin using their current stack settings. This release does not apply a CloudFormation template change or add a database migration.

## [0.7.2]

### Changed

- Choose the default storefront language in CloudFormation at stack creation. Unprefixed storefront URLs use that language, and fixed language URLs such as `/ja/templates`, `/ko/templates` and `/en/templates` remain available.
- The admin console and sign-in page always use English. The language setting has moved out of the admin console.

- Showcase republishes updated content automatically, and the admin lists support more bulk actions.

### Upgrade notes

- Existing storefronts keep the language saved in their database. Keep `SiteLanguage` at `preserve` when adding the parameter to an existing stack.
- This release migrates the Showcase cache metadata for automatic publishing. Back up the store data before upgrading and restore the backup if you need to downgrade.

## [0.7.1]

### Fixed

- The admin and storefront language menus show Korean in the current interface language alongside its native name, making it easier to find and select.

### Upgrade notes

- There are no database migrations or infrastructure changes. Existing site language settings are preserved.

## [0.7.0]

### Added

- Set a site language in **Settings → General**. It applies to the admin interface and unprefixed storefront URLs, including category and template detail pages.
- Use fixed language URLs such as `/ja/templates` and `/en/templates` to share pages in a specific language.

### Fixed

- The admin sidebar updates as soon as the site language is saved.
- Corrected storefront and admin translations and completed localized upgrade prompts.

### Upgrade notes

- Back up the store data before upgrading. A database migration saves the site language and defaults existing stores to English. Restoring the backup is required to downgrade after the migration.
- This release requires no additional infrastructure changes for stacks that already applied the template update introduced in 0.6.8.

## [0.6.9]

### Fixed

- Software Updates shows a progress bar only while an AWS upgrade is in progress. The bar disappears when the upgrade completes or fails.

### Upgrade notes

- There are no database migrations or infrastructure changes from 0.6.8.
- For AWS stacks that have yet to apply the one-time CloudFormation update introduced in 0.6.8, review the new template and schedule an EC2 restart as described in the 0.6.8 upgrade notes.

## [0.6.8]

### Fixed

- AWS upgrades record the installed version in the stack's Parameter Store parameter after the new container passes its health checks. A replacement instance starts with that version, with the stack's ImageTag as the fallback before the first recorded upgrade.

### Upgrade notes

- Existing AWS stacks need a one-time CloudFormation update for the new parameter, IAM permissions, and instance bootstrap. Review the change set and schedule an EC2 restart. There are no database migrations.

## [0.6.7]

### Changed

- Software Updates now shows short AWS upgrade statuses and a progress bar.

### Upgrade notes

- There are no database migrations or infrastructure changes from 0.6.6.

## [0.6.6]

### Changed

- This maintenance release uses the same application code as 0.6.5. It lets administrators verify the in-app AWS upgrade from **Settings → Software Updates**.

### Upgrade notes

- There are no database migrations or infrastructure changes from 0.6.5.
- Choose **Upgrade on AWS**, confirm the upgrade, and follow the progress in Software Updates. After it completes, the page should show 0.6.6 as the current version.

## [0.6.5]

### Added

- AWS upgrades can apply a reviewed CloudFormation change set before switching the storefront image. Software Updates shows the stack and application phases.
- The dedicated deployment role can update the store's release IAM policy within the store permissions boundary.

### Upgrade notes

- There are no database migrations from 0.6.4.
- Existing stacks need a one-time CloudFormation update to install the deployment role, permissions boundary and updated runbook. Review the change set before applying it.
- The automatic path supports in-place changes to the release IAM policy. Other infrastructure changes require AWS administrator review.

## [0.6.4]

### Added

- Administrators can confirm and run an AWS upgrade from Software Updates in the store. The page shows the AWS execution status and resumes tracking in the same browser after the store restarts.

### Also included

- The storefront adds localized pages, and admin media uploads include cropping and preview improvements.

### Upgrade notes

- This release applies database migration `0013-file-gc` for delayed cleanup of unreferenced media. The AWS runbook backs up the database before upgrading. Back up the store before upgrading manually.
- Existing AWS deployments need the stack's in-app upgrade IAM policy and the revised Systems Manager command document. Apply these stack changes before using the AWS Console once to upgrade to 0.6.4. Review the CloudFormation change set to keep the current instance and storage.

## [0.6.3]

### Changed

- This maintenance release uses the same application code as 0.6.2. It lets installations on 0.6.2 verify that Upgrade on AWS opens the runbook with TargetVersion set to 0.6.3.

### Upgrade notes

- There are no database migrations or configuration changes from 0.6.2.
- In Admin → Settings → Software Updates, choose Upgrade on AWS. Confirm the prefilled TargetVersion in AWS Systems Manager, then choose Execute. Once the runbook succeeds, check the stack's HealthUrl for version 0.6.3.

## [0.6.2]

### Changed

- Upgrade on AWS now opens the AWS Systems Manager runbook with TargetVersion filled in from the available release. Review the version in AWS and choose Execute.

### Upgrade notes

- There are no database migrations or configuration changes from 0.6.1. The prefilled link is available after your store is running 0.6.2.

## [0.6.1]

### Changed

- This maintenance release uses the same application code as 0.6.0. It provides a newer release for verifying the update notice and AWS upgrade flow.

### Upgrade notes

- There are no database migrations or configuration changes from 0.6.0.
- On an AWS stack deployed with 0.6.0, open Admin → Settings → Software Updates, select Upgrade on AWS, and enter 0.6.1 as the target version. The upgrade briefly takes the store offline while it backs up data and switches containers.
- Once the AWS runbook succeeds, check the stack's HealthUrl for version 0.6.1 and confirm your store data is still available.

## [0.6.0]

### Added

- Admin Settings shows when a new release is available, with release notes and an Upgrade on AWS link when the store has an AWS upgrade runbook.
- New AWS deployments include a Systems Manager runbook that checks the published image digest, backs up store data, and restores the previous container and data if the upgrade fails.

### Upgrade notes

- This release adds no database migrations. Check the notes for any versions you are skipping.
- AWS stacks created before 0.6.0 need a one-time setup of the Systems Manager upgrade resources. Keep the existing image and storage mode when reviewing the CloudFormation change set.
- The upgrade briefly takes the store offline. Keep enough disk space for a backup of the store data.

## [0.5.0]

0.4.0 was tested as release candidates but never released; its changes,
listed under 0.4.0 below, ship in 0.5.0 as well. Upgrading from 0.3.0, read
both sections.

### Added

- Static Showcase publishing: public pages are rendered to HTML and JSON
  snapshots under `DATA_PATH/showcase/`, refreshed in the background after
  content changes, with `/showcase-status` and `/sitemap.xml`.
- SEO metadata generated from content (title, description, Open Graph,
  breadcrumbs), with a search preview in admin settings.
- Optional cache settings (`SHOWCASE_*`) and `REVALIDATE_SECRET`; see
  `.env.example`.

### Changed

- Public pages now live under `/templates` (collections, tags, categories,
  template previews). Old public paths redirect permanently.
- Admin settings are reorganized into store profile, publishing, VN
  connection and API/MCP pages. SEO and Tags settings are removed; their old
  URLs redirect to General, and earlier SEO overrides are no longer used.
- Public UI text is centralized in English message catalogs.

### Upgrade notes

- **Back up `DATA_PATH` before upgrading.** Migrations 0008–0012 add the
  showcase tables and cache triggers, applied automatically on start. 0.4.x
  and earlier refuse to start on the upgraded database.
- Restart the store after changing `PUBLIC_URL` or the public file address,
  so static pages are regenerated with the new addresses.
- No change to the App API (`/vnflow/api/v1`).

## [0.4.0] (not released)

### Added

- Public collection directory, collection navigation, tag pages and QR-code downloads.
- Admin template cover and preview editing, with shared media upload controls.

### Changed

- Refine admin bulk actions, inline editing, sorting, fixed list headers,
  tooltips, empty states and account-scoped list caching.
- Allow admin VNT uploads without a preview video.

### Fixed

- Preserve homepage scroll when switching categories and improve collection
  layouts, empty-store guidance and pagination focus outlines.

- Align the test TypeScript configuration with imported browser modules.

### Upgrade notes

- No new database migrations or breaking App API changes from 0.3.0.
- Existing data directories remain compatible with 0.3.0.

## [0.3.0]

### Added

- Templates without a VNT file: Video (`creation_type` 1), Music (2) and
  AIKit (5, with an AI zip of media_type 10031 or 10032) templates can be
  published from the App and uploaded in the admin console. Graphic
  templates may leave out the preview video; the cover stands in.
- Categories take a `creation_type`: a category holds templates of that
  type only, or any type when unset. Public and admin template lists, the
  public category list and the MCP `list_templates` tool filter by it.

### Changed

- App API: `POST /vnflow/api/v1/template` now requires `creation_type`.
  A publish request without it is refused.

### Upgrade notes

- **Back up `DATA_PATH` before upgrading.** Migration 0007 rebuilds the
  template table (the VNT file becomes optional, AI zips and template music
  are added). 0.2.x refuses to start on the upgraded database.

## [0.2.0]

### Added

- Banners on the storefront, managed in the admin console, and collection
  management with storefront discovery.
- Admin API tokens, created and revoked in admin settings. A token is sent as
  `Authorization: Bearer` and works for the admin REST API and the MCP server.
  Nothing is exposed until you create a token.
- An MCP server at `/mcp` for managing the store from AI clients (Claude Code,
  Cursor and others): templates, categories and collections.
- An OpenAPI document of the admin and public APIs at `/openapi.json`.
  Swagger UI is off by default; set `API_DOCS_UI=true` to turn it on.
- Batch template edits, up to 50 templates at a time.
- Uploaded files can be kept in S3 or an S3-compatible service (Cloudflare
  R2, MinIO) instead of `DATA_PATH`: set `S3_BUCKET` and the other `S3_*`
  settings described in the README.

### Upgrade notes

- **Back up `DATA_PATH` before upgrading.** This version adds three database
  migrations (banners, API tokens, upload storage), applied automatically
  on start. 0.1.x refuses to start on the upgraded database; going back
  means restoring the backup.
- No change to the App API (`/vnflow/api/v1`).

## [0.1.0]

First release.

### Added

- Publishing templates from the VN App to your own store, verified with the
  Store key (`/vnflow/api/v1`).
- A public showcase with template details, clips, search and categories.
- An admin console with email sign-in: manage templates, categories and store
  settings, and upload templates from the browser.
- Collections (backend API).
- `/healthz` reports the running version and commit.

### Upgrade notes

- None: first release. Database changes in later versions are applied
  automatically on start.
