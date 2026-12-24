begin;

delete from public.translation_pairs
where lower(btrim(english_phrase)) = lower(btrim('{{value1}} cart {{value2}} been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.'));

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('1 cart item has been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.', 'Bidhaa 1 ndani ya kikapu haijashughulikiwa kwa zaidi ya saa 24. Hakiki upya bidhaa zinazopatikana sokoni kwa sasa, na uondoe bidhaa ambazo hazipo sokoni.'),
  ('{{value1}} cart items have been inactive for 24 hours. Refresh available items to confirm current stock, and remove items that are no longer listed.', 'Bidhaa {{value1}} ndani ya kikapu hazijashughulikiwa kwa zaidi ya saa 24. Hakiki upya bidhaa zinazopatikana sokoni kwa sasa, na uondoe bidhaa ambazo hazipo sokoni.')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
