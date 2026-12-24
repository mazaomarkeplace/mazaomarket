begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values ('Password', 'Nenosiri')
on conflict (lower(btrim(english_phrase)))
do update set swahili_phrase = excluded.swahili_phrase;

commit;
