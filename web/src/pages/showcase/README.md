# Showcase structure

`ShowcaseRoutes.tsx` owns public route composition and the choice between standalone details and list-backed dialogs. `App.tsx` retains the locale/theme bootstrap and React Aria router bridge.

| Directory           | Responsibility                                                                     |
| ------------------- | ---------------------------------------------------------------------------------- |
| `pages/`            | Route-level composition for Home, Template, Category, Tag and Collection pages     |
| `layout/`           | Store shell, header, search, footer, metadata and typed Showcase context           |
| `templates/list/`   | Shared list presentation, cards, skeletons, count, pagination and loading controls |
| `templates/detail/` | Detail media, metadata panel, QR actions, standalone frame and recommendations     |
| `collections/`      | Collection cards, hero, carousel and homepage sections                             |
| `shared/`           | Small feature-level states and topic presentation                                  |
| `hooks/`            | Resource loading, navigation, search, viewport measurement and media/app actions   |
| `lib/`              | Pure feature helpers                                                               |
| `styles/`           | Base styles and ordered imports of owner-specific styles                           |

## Dependency direction

Pages compose feature components and hooks. Components consume the typed `layout/ShowcaseContext`; they do not import the Layout implementation. Resource hooks use `web/src/api/`, which must not depend on page modules. Pure route builders and list policies live in `src/showcase-routes.ts` and `src/showcase-policy.ts` so the browser, SSR and snapshot publisher share them.

Cross-page UI lives in `web/src/components/`: `ShowcasePage` owns page gutters and breadcrumbs, `ShowcaseSectionHeader` owns section headings and View All, and `ShowcaseNotFound` owns the shared page/dialog missing states. Reuse these before adding page-specific markup or CSS.

`TemplateBrowser` adapts route/filter data to `TemplateList`. `RelatedTemplateList` adapts same-category recommendations to that same list. Keep loading, skeletons, Showing copy, row packing and pagination presentation in the shared list; keep route or local page selection in the adapters.

Public template loading is the default. Admin preview injects its authenticated loader through `AdminApplication`, without an import from Showcase into Admin code.

## Preserved contracts

- List clicks open dialogs; direct visits and reloads render standalone details. Language changes preserve the presentation mode.
- Homepage category tabs filter in place; breadcrumb links open `/category/:slug`.
- Category, Tag and Collection pages use 24-item route pagination. Recommendations exclude the current template and display the first batch of at most 25 results without pagination.
- SSR, published snapshots and client initialization share route, cache-key and paging rules. Keep no-JavaScript rendering and real HTTP 404 responses when changing routes.
- Keep the existing cover/video transition behavior, dialog focus restoration and mobile fixed Open in VN action. See `.vscode/docs/AGENT.md` and `.vscode/docs/showcase-static.md` for interaction requirements.
- `styles/index.css` preserves the base/header/footer/list/preview cascade. Verify desktop, tablet and phone layouts when moving selectors between owners.

Template detail URLs use `/template/:slug/:id`. Share links use `/template/:id` and retain explicit locale/market prefixes. The server redirects short links and legacy `/detail/...` URLs to the canonical detail URL; the client resolves short links before rendering standalone details. Snapshot paths and canonical metadata use the same route policy.
