# Counter product structure — Round 1

MY DEALS is the private creator workspace: brand contacts, offers, extracted terms, evaluation, and decisions/negotiation retain their existing pages and APIs. COMMUNITY is the shared creator network. Both areas are reachable through the existing shell on desktop and mobile. Ordinary members have no admin navigation; existing member and environment-admin authentication/authorization remain in place.

## Community taxonomy and reused infrastructure

| Purpose | Stored category | Reused functionality |
| --- | --- | --- |
| Deals & Pricing | `pricing` | Existing posts and comments for compensation, terms, negotiation and brand experiences |
| Events & Opportunities | `event` | Existing event posts and name, format, date, location, organizer and link fields |
| Create Together | `create_together` | Same post/comment composer for attending, shooting or creating together |
| Event Experiences | `experience` | Existing event reflections/experience posts; no duplicate reflections model |

`shared/community-categories.js` supplies UI and API category validation. Stable category identifiers preserve old posts. Search brands/events, category browsing, event-format filters and post/comment role filters remain. Existing CreatorRoles and CreatorRoleBadges components still use the single contextual UGC/KOC/KOL model, including multiple or no roles.

## Routes

- `/community` now opens the shared forum. `/community/discussions` remains a supported alias.
- The previous member/friend page moves to `/community/members`; existing records and functions remain accessible through a secondary link.
- Community forum/member routes validate the session/profile without loading private `/api/state` data.
- `/dashboard`, `/sponsors`, `/offers/new`, `/offers/:id/:mode?`, legacy deal routes, settings and admin routes remain.
- Existing `/community/events/:eventId` links remain compatible. Round 1 does not add deeper event workflows. The main forum no longer promotes the pre-existing Interested control or event-to-deal workflow; underlying records/APIs are retained.

## Database and rollout

Apply `migrations/010_community_structure.sql` after 007, 008 and 009, before deploying the new application. A matching copy exists at the project root for easy access. The migration only extends `creator_posts_category_check` to accept `create_together` and documents the mappings. It does not rewrite categories, insert community content, change authentication/roles, or delete records. It can be rerun. The full `all2.sql` and generated upgrade bundle include it; building does not execute SQL.

## Verification

- `npm run check`: unit tests plus frontend/Worker production build.
- With local Vite running: `node tests/community-navigation-ui.mjs`, `node tests/forum-ui.mjs`, `node tests/community-ui.mjs`, `node tests/admin-ui.mjs`, `node tests/history-loop-ui.mjs`. Browser tests use mock APIs and synthetic test-only data, never production content.
- `node tests/community-structure-db.mjs`: isolated PostgreSQL fixture at `127.0.0.1:55441`; applies/reapplies the migration and compares existing post/comment rows and event/role metadata, tests new-category RPC creation/filtering/comments and ownership/privileges. Transaction rolls back.
- Browser coverage includes member login and admin isolation, environment-admin login/management, four-category creation, legacy forum URL, independent Community loading, posting/retry/edit/comment/report flows, role/metadata filters, existing friend features, private comparison/negotiation/decision/outcome, and 320–1440px layouts.

These checks do not verify live Supabase credentials, deployment or production data. No production migration or deployment was performed.

## Round 2

Decide and validate the connection between community activity and private decisions before exposing more flows. Interested/Going, attendance, matching, sharing from My Deals, Community Context in Evaluation, benchmarks, DMs, followers, AI matching and recommendations were not added in Round 1. Earlier event/friend infrastructure remains for compatibility; decide explicitly how it fits the next round rather than extending it implicitly.
