# Storefront analytics

Production storefront pages send events directly to GA4 using `gtag.js` and
`gtag('event', name, parameters)`. Analytics is enabled by default with
`G-JE0F3EG7EJ`, including deployments made from this public repository. Override
`GA_MEASUREMENT_ID=G-...` in the deployment `.env` to use another destination, or
set `GA_MEASUREMENT_ID=disabled` to turn analytics off. An unset or empty value
uses the default destination. Runtime configuration is injected only into public
storefront HTML and included in the static snapshot version, so changing the ID
regenerates pages without rebuilding the frontend.

Development builds, SSR and admin/login routes do not initialize the Google tag
or send application events. Set `GTM_CONTAINER_ID=disabled` when using direct GA4
to avoid a separately configured GTM container also collecting the same events.
The optional legacy GTM container configuration remains available for other uses.

Events sent directly to the configured GA4 stream:

| Event                   | Trigger                                          | Additional parameters                                                                                        |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `page_view`             | Public path change; detail after successful load | `page_type`, `display_mode`; template fields on detail                                                       |
| `search`                | Settled search results, including zero results   | `search_term` (100 characters maximum), `result_count`                                                       |
| `Template_Preview_Open` | Successfully loaded modal or standalone detail   | `template_id`, `template_name`, `display_mode`, `source_page`, `source_type`, `card_position` when available |
| `Use_Template_Click`    | Activate Open in VN                              | `template_id`, `template_name`                                                                               |
| `Download_Click_Nav`    | Activate VN download or app-store link           | `link_url`, `link_position`, `target_platform`                                                               |
| `Outbound_Link_Click`   | Activate another external HTTP(S) link           | `link_url`, `link_position`, `target_platform`                                                               |

`How_To_Use_Click` records activation of the internal How to Use page or the
VN template-store help link. Parameters: `source_page`, `source_type`,
`link_position` (`about`, `footer`, `template_detail`, or `content`) and `link_url`.
Help links use this dedicated event instead of also counting as outbound clicks.
The current UI has About and footer entries; no new template-detail entry is added.

All events include `page_location` without query/fragment and `locale`.
External link destinations also omit query/fragment. Search terms are intentionally
reported; do not add user account details. Pagination has its own page path;
query-only updates do not generate page views. Searches are deduplicated across
load-more responses and result rerenders; changing filters creates a new search.
Template hover videos do not count as preview opens. App opening success is not
inferred from a click. Share instrumentation is deferred.

## GA4 setup

No per-event GTM triggers, GA4 Event tags, or manual GA4 Create event entries are
required. The destination is configured once and every business event is sent by
`gtag('event', ...)` with an explicit `send_to` measurement ID. Automatic initial
page views are disabled (`send_page_view: false`); application navigation reports
page views explicitly. In the GA4 web stream, disable history-based enhanced page
views and overlapping enhanced search/outbound measurement to avoid duplicates.
Register custom dimensions for parameters you need to use in reports.

Verify receipt in Realtime/DebugView after deployment. Local tests intercept the
Google tag loader and validate queued commands; they do not establish live GA4
receipt. App account details and Measurement Protocol API secrets are unnecessary.

## Local verification

Run `npm run build --prefix web`, then
`npx playwright test --config=playwright.analytics.config.ts --project=chromium`.
The production preview test intercepts Google tag requests and verifies the storefront events
without sending them to Google. It uses disposable seeded data and checks that
login starts without analytics. Use `E2E_API_PORT` and `E2E_WEB_PORT` to select
unused ports. Unit coverage: `node --import tsx --test test/showcase-analytics.test.ts`.
