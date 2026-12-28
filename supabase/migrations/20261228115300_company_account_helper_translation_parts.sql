begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('For companies engaged in agricultural produce trading.', 'Kwa kampuni zinazojihusisha na biashara ya mazao ya kilimo.'),
  ('Requires a company name, TIN or BRELA registration number, and representative details.', 'Jina la kampuni, namba ya TIN au ya usajili wa BRELA, na taarifa za mwakilishi zinahitajika.')
on conflict (lower(btrim(english_phrase)))
do update set swahili_phrase = excluded.swahili_phrase;

commit;
