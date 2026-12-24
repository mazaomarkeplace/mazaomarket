begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('ACCOUNT', 'AKAUNTI'),
  ('Close dialog', 'Funga kidirisha'),
  ('Sign out?', 'Unataka kutoka?'),
  ('Are you sure you want to sign out?', 'Una uhakika unataka kutoka?'),
  ('Cancel', 'Ghairi'),
  ('Sign out', 'Toka'),
  ('Signing out…', 'Inatoka…')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
