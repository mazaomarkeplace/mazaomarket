-- Apply after translation-dictionary.sql and the homepage-content settings
-- migrations. This tracks editable phrases without exposing them in broadcasts.
create table if not exists public.translation_phrase_sources (
  source_key text primary key check (char_length(btrim(source_key)) between 1 and 200),
  english_phrase text not null check (char_length(btrim(english_phrase)) between 1 and 1000)
);

alter table public.translation_phrase_sources enable row level security;
revoke all on public.translation_phrase_sources from anon, authenticated;
grant all on public.translation_phrase_sources to service_role;

create or replace function public.broadcast_public_translation_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform realtime.send(
    payload := jsonb_build_object('type', 'translation_catalog_changed'),
    event := 'translation_catalog_changed',
    topic := 'public-translation-catalog',
    private := false
  );
  return null;
end;
$$;

revoke all on function public.broadcast_public_translation_catalog_change()
  from public, anon, authenticated;
grant execute on function public.broadcast_public_translation_catalog_change()
  to service_role;

drop trigger if exists broadcast_homepage_translation_setting_change
  on public.marketplace_settings;
create trigger broadcast_homepage_translation_setting_change
  after update of homepage_announcement, welcome_hero_settings
  on public.marketplace_settings
  for each statement
  execute function public.broadcast_public_translation_catalog_change();

drop trigger if exists broadcast_homepage_headline_translation_change
  on public.homepage_headlines;
create trigger broadcast_homepage_headline_translation_change
  after insert or update or delete
  on public.homepage_headlines
  for each statement
  execute function public.broadcast_public_translation_catalog_change();

drop trigger if exists broadcast_translation_pair_change
  on public.translation_pairs;
create trigger broadcast_translation_pair_change
  after insert or update or delete
  on public.translation_pairs
  for each statement
  execute function public.broadcast_public_translation_catalog_change();
