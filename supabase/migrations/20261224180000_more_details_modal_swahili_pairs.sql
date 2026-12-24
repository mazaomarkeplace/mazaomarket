begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Product details', 'Taarifa za bidhaa'),
  ('Within {{value1}} calendar day after receiving the order', 'Ndani ya siku {{value1}} baada ya kupokea oda'),
  ('Within {{value1}} calendar days after receiving the order', 'Ndani ya siku {{value1}} baada ya kupokea oda'),
  (U&'Loading contact details\2026', U&'Inapakia mtaarifa za mawasiliano\2026'),
  ('Contact details are unavailable for this listing.', 'Taarifa za mawasiliano hazipatikani kwa tangazo hili.'),
  ('Seller contact details are available to signed-in users with an active subscription.', 'Taarifa ya mawasiliano ya muuzaji yanapatikana kwa watumiaji walioingia kwenye akaunti na wenye usajili unaoendelea.')
on conflict (lower(btrim(english_phrase)))
do update set swahili_phrase = excluded.swahili_phrase;

commit;
