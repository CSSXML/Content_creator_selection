begin;
-- Existing classifications are preserved. At/above the limit, editing and deletion
-- remain available, but no new category may be added for that member.
create or replace function public.enforce_note_category_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='UPDATE' and new.owner_id=old.owner_id then return new;end if;
 -- Serialize concurrent inserts for the same owner before counting their rows.
 perform 1 from public.profiles where id=new.owner_id for update;
 if (select count(*) from public.note_categories where owner_id=new.owner_id)>=2 then
  raise exception using errcode='23514',message='NOTE_CATEGORY_LIMIT';
 end if;
 return new;
end $$;
revoke all on function public.enforce_note_category_limit() from public,anon,authenticated;
drop trigger if exists counter_note_category_limit on public.note_categories;
create trigger counter_note_category_limit before insert or update of owner_id on public.note_categories
for each row execute function public.enforce_note_category_limit();
notify pgrst,'reload schema';
commit;
