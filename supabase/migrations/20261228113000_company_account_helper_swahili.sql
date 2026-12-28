begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('For companies engaged in agricultural produce trading.', 'Kwa kampuni zinazojighulisha na biashara ya mazao ya kilimo'),
  ('Use this account to buy, sell, or both. Seller features require an approved business licence.', 'Tumia akaunti hii kununua, kuuza, au kufanya yote mawili. Huduma za muuzaji zinahitaji leseni ya biashara iliyoidhinishwa.')
on conflict (lower(btrim(english_phrase)))
do nothing;

commit;
