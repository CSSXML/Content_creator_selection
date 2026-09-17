# Counter Round 2: events → create together → experiences

The Round 1 MY DEALS / COMMUNITY structure and four categories remain. Members use existing event posts, shared posts, comments, profiles and contextual creator roles. No new DM, follower, friend-request, matching, ranking or social-graph feature is introduced. Existing legacy member/friend and private event evaluation features are preserved rather than extended.

## Behavior

- Open an event from Community's event card, or open the event's discussion. Interested and Going are mutually exclusive. Select, switch or remove the status; changes are stored against the authenticated member, never an input member ID.
- Counts come from actual stored intent by active members. Zero responses show an empty state. Attendance intent is not registration or proof of attendance.
- Before selection, the UI explains that a nickname and optional event-specific roles will be visible to signed-in members. Lists contain only opted-in, active members and expose only ID, public nickname and those contextual roles. No email, password/account fields, private cases or follower counts are selected. Lists use alphabetical nickname/ID ordering and pagination, with no ranking.
- Old Interested actions remain real counts but their identities remain private until members explicitly select/save a status under the new disclosure. Migration does not infer Going or populate roles.
- Event actions lead to the existing Community forum filtered to that event and either Create Together or Event Experiences. Compose actions preselect the category and link the event, prefill event name/date/location/format, and leave the creator's description and optional availability/content type to the member. No attendance prerequisite.
- The normal collaboration/experience composer can search and select an existing event, or omit/remove the link. Linked posts show a link to the actual event. Comments remain the way to reply; all existing moderation/ownership controls remain.
- Hidden, deleted, inactive-author or non-event targets cannot receive a new event reference. Previously linked posts remain readable as independent posts; their event link shows an unavailable state if the event is no longer visible.

## Routes and APIs

No Vue route definitions were added or renamed. Existing `/community/events/:eventId`, `/community` and alias `/community/discussions` are reused. Community accepts:

- `?category=create_together&event=<event UUID>` to browse associated collaboration posts.
- `?category=experience&event=<event UUID>` to browse associated experiences.
- Add `&compose=1` to open the existing composer. Successful save removes `compose` so refreshing does not reopen an empty draft.

Existing authenticated POST `/api/forum/*` dispatch gains `attendance` (status `interested`, `going`, or null; optional existing creator roles) and `attendees` (event, status and offset). `list` gains an optional `event_post_id` filter. `create`/`edit` gain optional event reference, availability and content type. Member identity continues to come from authentication. Environment admins retain moderation-only access to the forum RPC.

## Schema and rollout

Run `011_event_participation.sql` after 007–010 and before deploying the app. A matching root copy is provided. Building generates the upgrade bundle but does not execute SQL.

- `creator_interests`: adds `status` (default `interested`), `public_visible` (default false), and contextual `creator_roles` (default empty). The existing `(post_id, member_id)` primary key keeps one response per member/event.
- `creator_posts`: adds nullable self-reference `event_post_id`, optional `availability` (200 chars), and `content_type` (160 chars); adds an event-reference feed index and validation trigger.
- Replaces the existing service-only `creator_forum` RPC to support these fields/actions while retaining existing comments, moderation, ownership and legacy interest behavior. Table RLS and service-only permissions remain.
- No tables for new social systems, no production seed content, no deletions or category rewrites. Reapplication preserves new statuses and links.
- Full `all2.sql` and the generated migration bundle include 011. No production database changes or deployment were performed.

## Changed files

| Files | Purpose |
| --- | --- |
| `src/pages/Forum.vue` | Event entry point, attendance in event discussions, event-filtered feed, linked-post composer/display |
| `src/pages/EventWorkspace.vue` | Attendance and collaboration/experience actions on the existing event page |
| `src/components/EventParticipation.vue` | Status selection/removal, consent copy, real counts and paged public creator lists |
| `src/components/EventConnections.vue` | Reusable event → collaboration/experience navigation |
| `src/components/EventReference.vue` | Resolve/display a linked event with unavailable handling |
| `server/forum.js` | Validate new intent actions, optional post fields and event filter using existing roles |
| `migrations/011_event_participation.sql`, root `011_event_participation.sql` | Identical incremental migration copies |
| `all2.sql`, `scripts/generate-migration.mjs`, `.gitignore` | Full schema/upgrade bundle and migration tracking |
| `mutilang.json` | Chinese/English UI text |
| `tests/event-participation.test.js` | API schemas, optional/multiple roles, invalid input and association categories |
| `tests/event-participation-db.mjs` | Real local PostgreSQL persistence, privacy, permissions, references, rerun |
| `tests/event-participation-ui.mjs` | Two-member browser lifecycle A–F and mobile layout |
| `tests/forum-ui.mjs`, `tests/community-navigation-ui.mjs` | Existing test fixtures/selectors adapted for new optional controls |
| `README.md`, this document | Rollout, compatibility and verification notes |

## Verification

`npm run check` passes 188 tests and builds the frontend/Worker. Vite reports the existing large-bundle warning.

With local Vite running, `node tests/event-participation-ui.mjs` covers A–F: refresh persistence, Interested → Going, removal from lists, event → collaboration reference persistence, another member's comment, and linked/standalone experience creation. Also tests failed-save retry and 320/390/768/1440px overflow. Optional `UI_BASE_URL` selects another local preview port. These browser tests intercept APIs and never create production posts.

`node tests/event-participation-db.mjs` targets only the isolated localhost PostgreSQL fixture at port 55441, without reading environment credentials. It verifies real RPC storage/reads, no duplicate counts, legacy consent, inactive-member exclusion, public-field allowlist, contextual roles, invalid/hidden event rejection, second-member comments and migration reruns. All writes roll back.

Regression browser checks: `tests/forum-ui.mjs`, `tests/community-navigation-ui.mjs`, `tests/community-ui.mjs`, `tests/admin-ui.mjs`, `tests/history-loop-ui.mjs`, `tests/offer-pipeline-ui.mjs`. These retain existing posts/comments/filters, navigation and member/admin behavior, plus My Deals terms, negotiation, decisions and outcomes. Live production deployment and credentials are not tested.
