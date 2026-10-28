# ZIP design implementation

Source: Counter-Supabase-Deploy3.zip, supplied by the user.

- original.css is the complete ZIP stylesheet scoped to .zip-ui.
- runtime.js retains the ZIP's home, three-step offer studio, reading room,
  pricing defaults, and fictional community templates and interactions.
- integration.css only handles Vue integration, original-project controls,
  and the original ZIP's small-screen overflow.
- public/images/reference contains the supplied ZIP images.

## Route mapping

| ZIP page | Project route |
| --- | --- |
| home | / |
| analyze (all three steps) | /offers/new |
| deals, detail dialog | /dashboard |
| library, guide dialogs | /library |
| settings | /settings |
| community | /community |
| examples, discussion dialogs | /community/examples |
| account (login/reset) | /login, /forgot-password, /set-password |
| account (profile) | /settings/profile |
| moderation | /admin/community |

Original project-only pages remain available through Workspace & account.
The complete pre-existing offer editor is available at /offer-details/new;
saved offers retain their detailed editor at /offers/:id.

## Data boundaries

No ZIP config.js, backend.js, live-community.js, database setup or Supabase
credentials are used by the application. Existing store.js API calls are retained.

- Captcha and invitation-only login remain; no unsupported signup is introduced.
- Existing deal states are preserved, rather than inventing ZIP-only production
  or payment states. Cards use real stored records, not fictional examples.
- Account fields use the existing profile and avatar endpoints (2 MB limit).
- Community categories, visibility and moderation retain the existing semantics.
- Pricing defaults and unsaved drafts are browser-local and namespaced by owner.
  They do not replace stored base-price rules or other account settings.
- Offer saving uses existing sponsor/deal schemas and endpoints only on explicit
  save. Existing scoring and advanced review remain in the full record editor.
- ZIP-only local examples remain explicitly fictional.

## Verification

Vite client build (without migration generation); 23 routes at 1440 and 390 px;
all three offer stages; synthetic offer save; login/captcha; account panel;
community composer/filter; deal dialog; homepage example navigation; moderation.
Browser API calls were intercepted with fixtures; no actual database was used.

