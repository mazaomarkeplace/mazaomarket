begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Account details', 'Taarifa za akaunti'),
  ('Account name', 'Jina la akaunti'),
  ('Account type', 'Aina ya akaunti'),
  ('Not available', 'Haipatikani'),
  ('Not provided', 'Haijawekwa'),
  ('Sign in to view your account details.', 'Ingia ili kuona taarifa za akaunti yako.')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
