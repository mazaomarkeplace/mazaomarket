begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Seller contact details are available to signed-in users with an active subscription.', 'Taarifa za mawasiliano za muuzaji zinaonyeshwa kwa watumiaji walioingia kwenye akaunti na akaunti zao zimelipiwa ada ya mwezi/miezi.')
on conflict (lower(btrim(english_phrase)))
do update set swahili_phrase = excluded.swahili_phrase;

commit;
