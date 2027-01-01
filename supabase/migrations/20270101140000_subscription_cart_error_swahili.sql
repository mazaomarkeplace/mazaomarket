begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values (
  'An active subscription is required to add products to your cart or check out.',
  'Unahitaji usajili unaoendelea ili kuongeza bidhaa kwenye kikapu chako au kukamilisha malipo.'
)
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
