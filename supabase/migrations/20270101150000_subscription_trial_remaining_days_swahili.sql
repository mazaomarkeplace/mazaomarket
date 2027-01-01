begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('{{value1}} day remaining', 'Siku {{value1}} imebaki'),
  ('{{value1}} days remaining', 'Siku {{value1}} zimebaki')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
