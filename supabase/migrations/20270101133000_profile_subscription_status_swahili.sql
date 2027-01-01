begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Subscription status', 'Hali ya usajili'),
  ('Loading subscription status…', 'Inapakia hali ya usajili…'),
  ('Could not load subscription status.', 'Haikuweza kupakia hali ya usajili.'),
  ('Free trial · {{value1}} days', 'Jaribio la bure · siku {{value1}}'),
  ('Paid plan scheduled · {{value1}} month', 'Mpango wa kulipia uliopangwa · mwezi {{value1}}'),
  ('Paid plan scheduled · {{value1}} months', 'Mpango wa kulipia uliopangwa · miezi {{value1}}'),
  ('Not subscribed', 'Huna usajili unaoendelea'),
  ('Started', 'Ilianza'),
  ('Starts', 'Inaanza'),
  ('Ends', 'Inaisha')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
