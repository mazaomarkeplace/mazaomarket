begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('FAQ', 'Maswali Yanayoulizwa Mara Kwa Mara'),
  ('Call', 'Piga simu'),
  ('Chat on WhatsApp', 'Piga gumzo kwenye WhatsApp'),
  ('Email', 'Barua pepe'),
  ('Selling', 'Mauzo'),
  ('Loading produce…', 'Inapakia mazao…'),
  ('listed', 'yameorodheshwa'),
  ('Buying', 'Ununuzi'),
  ('Loading requests…', 'Inapakia maombi…'),
  ('requests', 'maombi'),
  ('Orders and Cart', 'Maagizo na Kikapu'),
  ('Market open', 'Soko limefunguka'),
  ('Market closed', 'Soko limefungwa'),
  ('Market status unavailable', 'Hali ya soko haipatikani'),
  ('Please try again shortly.', 'Tafadhali jaribu tena baada ya muda mfupi.'),
  ('Tanzania time', 'Saa za Tanzania'),
  ('Today''s hours are unavailable.', 'Saa za leo hazipatikani.'),
  ('No upcoming opening is scheduled.', 'Hakuna muda mwingine wa kufunguliwa uliopangwa.'),
  ('Reopens {{value1}} Tanzania time', 'Linafunguka tena {{value1}} saa za Tanzania')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
