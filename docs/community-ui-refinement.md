# Community: Round 1 UI refinement

The four existing categories are the only browsing navigation. The page defaults to Deals & Pricing, and valid category URLs still work. The separate Browse category dropdown and routine feed Refresh button are removed. Post and comment mutations continue to reload their content; filters and pagination fetch from the existing API.

Each category has its own explanation, primary composer action and empty state:

| Category | Action | Filters |
| --- | --- | --- |
| Deals & Pricing | Create a post | Brand, post author role |
| Events & Opportunities | Share an event | Event name, event format |
| Create Together | Find creators | Event name, post author role |
| Event Experiences | Share experience | Event name, event format, post author role |

The action opens the existing composer with that category selected. Filters use a compact inline layout instead of a universal panel. Clear filters appears only when filter values exist and preserves the category. Switching tabs clears search/filter state and guards unsaved posts or comments. Only relevant filters are submitted to the API. The contextual role explanation and existing CreatorRoles/CreatorRoleBadges components are unchanged.

The repository already contained Round 2 work when this refinement was requested. The Community forum no longer surfaces attendance, participant lists, event relationship editing, or navigation into those workflows. Existing backend models, saved associations and separate legacy event routes are left intact; there are no new database changes or data migrations in this task. Normal event metadata and post/comment roles remain editable and visible.

Changed UI: `src/pages/Forum.vue` and Chinese/English copy in `mutilang.json`. Updated browser coverage: `tests/community-navigation-ui.mjs` and `tests/forum-ui.mjs`. No authentication, My Deals, API or schema changes.

Verification: `npm run check`; mocked browser checks for four contextual filter sets and composer defaults, search and clear behavior, category highlighting, member login/admin isolation, posts/retry/edit/delete, comment roles, event metadata, reporting/moderation, and 320–1440px layouts. Existing My Deals history/negotiation and admin browser regressions also pass. Browser fixtures do not write production content; no deployment performed.
