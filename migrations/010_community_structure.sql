begin;
-- Round 1 is taxonomy only. Existing category identifiers and all rows stay intact.
alter table public.creator_posts drop constraint if exists creator_posts_category_check;
alter table public.creator_posts add constraint creator_posts_category_check
 check(category in ('pricing','event','create_together','experience'));
comment on column public.creator_posts.category is 'pricing: Deals & Pricing; event: Events & Opportunities; create_together: Create Together; experience: Event Experiences. Contextual creator roles are separate.';
notify pgrst,'reload schema';
commit;
