# Private evaluations ↔ creator discussions

MY DEALS and COMMUNITY remain separate top-level areas. This round supplements the existing evaluation and decision workflow, while retaining the event collaboration loop and refined four-category Community UI.

## UI and sharing

`DealCommunityContext.vue` sits below primary offer/decision controls. It queries a real count of visible Deals & Pricing posts for the current public brand name. The link opens the existing Community route with the same exact-brand filter. A failed request displays an unavailable state, never a fabricated zero. There are no pricing averages, recommendations or scores derived from Community.

“Ask the community” opens the existing composer with Deals & Pricing and the brand prefilled; title and body are blank, with no offer terms. “Share experience with the community” additionally provides editable candidate terms. Each term starts **unchecked**. Only terms the creator checks, and whose edited value is nonempty, are appended to the explicitly published post body. The composer includes the existing optional/multiple roles, title, body, brand, cancel action and explicit Save post, plus a public-content preview. Failure preserves the review draft for retry.

The projection reads only these existing fields: platform, content format, quantity, proposed amount/currency, license media/region/duration, payment terms, revision limit, and competitor restriction. It never copies a whole offer/normalized offer, raw invitation, contact record, private notes, evaluation, reply draft, expected benefit or authentication data. Missing values remain absent; zero quantities/revision limits are preserved. Candidate strings containing recognizable emails, phone-like numbers, URLs, UUIDs or known contact identifiers are omitted conservatively.

The handoff is a detached, one-use, owner-bound copy in memory, with no offer ID. Private terms are not placed in URL parameters, history state, localStorage, sessionStorage or an automatic server draft. Refreshing loses the temporary copy; cancelled/unchecked terms are not sent. Original offers/contacts are never modified by sharing. Save private offer changes before leaving the evaluation.

## Brand identity and relationships

Brand Contacts (`sponsors`) remain owner-scoped. Community uses its existing independent `creator_posts.brand_name`; no private sponsor ID, contact join, new Brand entity, or source-offer relationship is added.

Related discussions match the public brand field after trimming, collapsing whitespace and lowercasing. This same rule serves count and related-feed requests. It excludes hidden/deleted posts, inactive authors and other categories. Counts are not limited to the first page. Normal manually edited brand search retains its existing substring behavior.

Name matching does not resolve aliases, misspellings or different brands with identical names. It is a lightweight reference to member-supplied brand names, not verified brand identity. The existing public brand field is limited to 160 characters; incompatible/private-looking names are not automatically prefilled. Public text still requires creator review: pattern checks are conservative safeguards, not a guarantee of detecting every possible personal detail. Creators can manually type information into a public post.

## Routes and authorization

No route definitions are replaced or added. Existing `/offers/:id` and the decision tab host the secondary section. Navigation reuses:

- `/community?category=pricing&brand=<public name>&brand_exact=1` for related discussions.
- `/community?category=pricing&compose=1&share=1` for a one-use review draft. No offer/contact IDs or private terms appear in this URL.

The existing authenticated POST forum dispatcher adds `/api/forum/brand-context` accepting only a public brand string, and `list` accepts `brand_exact` only with a nonempty brand and pricing category. These use the existing service-only `creator_forum` RPC. Member identity is supplied by the authenticated Worker, active membership is checked by the RPC, and environment-admin forum access remains moderation-only.

Publishing continues through the existing strict post schema; private source IDs, contact IDs and forged authors are rejected. No new private-data API or public-to-private relationship exists. Existing backend owner scoping for contacts, offers, decisions, notes, versions, outcomes and photos remains unchanged.

## Database and rollout

Apply `012_deal_community_context.sql` after migrations 007–011, before deploying. Identical copies are in the project root and `migrations/`. The migration adds immutable `community_brand_key(text)`, an indexed public-name lookup for visible pricing posts, and extends the existing `creator_forum` function for count/exact filtering. It adds no columns/tables, public permissions or data rewrites. Rerunning is supported. `all2.sql` and the generated upgrade bundle include it; building does not execute SQL.

No production migration or deployment has been performed.

## Existing event loop

Inspection found the prior UI refinement had hidden event entry points in Forum while the Round 2 models/components remained intact. Forum reconnects those existing components: event page link, discussion attendance, event-filtered collaboration/experience navigation, reference display, and the existing event picker. They are reused without new attendance/matching models or changes to the event page, comments, creator roles or category/filter architecture.

## Files changed

| Files | Change |
| --- | --- |
| `src/components/DealCommunityContext.vue` | Compact context count, related link, brand-only ask, optional share action |
| `src/community-share.js` | Allowlisted copy, explicit selected-field serialization, one-use memory handoff |
| `src/pages/Case.vue` | Mount secondary context after existing private workflow controls |
| `src/pages/Forum.vue` | Review/cancel/publish the copy; apply contextual exact brand filter; reconnect existing event components |
| `server/forum.js` | Strict schemas for context count/exact filter; reuse authenticated dispatcher |
| `migrations/012_deal_community_context.sql`, root `012_deal_community_context.sql` | Matching migration copies |
| `all2.sql`, `scripts/generate-migration.mjs`, `.gitignore` | Full SQL/upgrade bundle and tracked migration files |
| `mutilang.json` | Chinese/English copy |
| `tests/deal-community.test.js` | Projection, omission, selection, edit/removal, owner-bound handoff and schema checks |
| `tests/deal-community-auth.test.js` | Worker API authorization and two-member private/public boundaries |
| `tests/deal-community-db.mjs` | Real PostgreSQL count/filter/visibility/privacy/rerun checks |
| `tests/deal-community-ui.mjs` | Two-member browser flows A–D, review/cancel/retry, mobile context and composer |
| `tests/event-participation-db.mjs`, `tests/event-participation-ui.mjs` | Event loop regression with latest migration and refined CTA |
| `README.md`, this document | Rollout and architecture notes |

## Verification

- `npm run check`: 195 tests plus frontend/Worker production build. Existing large-JavaScript-bundle warning remains.
- `node tests/deal-community-ui.mjs`: flows A–D with intercepted APIs; real count fixture→brand filter, no-discussion→brand-only ask, edited/selected terms→explicit post, unchanged original offer, second-member public-only display, retry/cancel/refresh clearing, 320/390/768/1440px layouts.
- `node tests/deal-community-db.mjs`: isolated localhost PostgreSQL at port 55441, transaction rolled back. Tests normalized exact brand matching across 25 real fixture posts, paginated list agreement, zero count, hidden/deleted/inactive/category exclusions, no private offer/contact data in another member's response, and migration rerun.
- Worker tests use real request dispatch/authentication logic with intercepted database responses: forged/invalid sessions, owner injection, private source-field rejection, scoped private workspace state and denial of another member's contact writes/offer photos/direct resource retrieval.
- Regression checks: `tests/event-participation-ui.mjs`, `tests/event-participation-db.mjs`, `tests/forum-ui.mjs`, `tests/community-navigation-ui.mjs`, `tests/offer-pipeline-ui.mjs`, `tests/history-loop-ui.mjs`, and `tests/admin-ui.mjs` cover attendance, event links/experiences, comments/filters/roles, authentication, offer extraction/evaluation and negotiation/outcomes.

Tests use isolated fixtures, not production accounts or real community seed content. Live credentials and deployment still require environment-specific verification. No broad brand-identity reconciliation or automated personal-information guarantee is claimed.
