begin;

delete from public.translation_pairs
where lower(btrim(english_phrase)) = lower(btrim(
  'Requires a company name, TIN or BRELA registration number, and representative details.'
));

commit;
