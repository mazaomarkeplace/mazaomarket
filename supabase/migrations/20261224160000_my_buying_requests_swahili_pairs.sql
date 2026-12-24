begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('My buying requests', 'Mahitaji yangu ya manunuzi'),
  ('Your approved requests on the market. Sellers with matching produce can send you offers.', 'Mahitaji yako ya manunuzi yaliyoidhinishwa yako sokoni. Wauzaji wenye mazao yanayolingana na mahitaji yako wanaweza kukutumia ofa.'),
  ('Search your buying requests', 'Tafuta mahitaji yako ya manunuzi'),
  ('Search produce or location', 'Tafuta zao au eneo'),
  (U&'Loading your buying requests\2026', U&'Inapakia mahitaji yako ya manunuzi\2026'),
  ('Temporarily unavailable', 'Haipatikani kwa sasa'),
  ('Looking to buy', 'Natazamia kununua'),
  ('Produce: {{value1}}', 'Zao: {{value1}}'),
  ('Quantity:', 'Kiasi:'),
  ('Offer:', 'Ofa:'),
  ('Other details:', 'Maelezo mengine:'),
  ('A seller has already started a private offer for this request.', 'Muuzaji tayari ameanzisha ofa binafsi kwa ombi hili.'),
  ('Save changes', 'Hifadhi mabadiliko'),
  ('Close editor', 'Funga sehemu ya kuhariri'),
  ('Edit request', 'Hariri ombi'),
  ('Delete permanently', 'Futa kabisa'),
  ('You have no approved buying requests.', 'Huna mahitaji ya manunuzi yaliyoidhinishwa.'),
  ('No requests match your search.', 'Hakuna mahitaji ya manunuzi yanayolingana na utafutaji wako.'),
  (U&'Showing {{value1}}\2013{{value2}} of {{value3}} requests', U&'Inaonyesha mahitaji ya manunuzi {{value1}}\2013{{value2}} kati ya {{value3}}'),
  ('This request cannot be changed while it is involved in a purchase.', 'Ombi hili haliwezi kubadilishwa linapohusika na ununuzi.'),
  ('This post cannot be changed while it is involved in a purchase.', 'Chapisho hili haliwezi kubadilishwa linapohusika na ununuzi.'),
  ('USD is disabled. Select TSh to update this request.', 'USD haipatikani. Chagua TSh ili kusasisha ombi hili.'),
  ('Buyer request updated.', 'Ombi la manunuzi limesasishwa.'),
  ('Sign in as the account that owns this request to edit it.', 'Ingia katika akaunti inayomiliki ombi hili ili kulihariri.'),
  ('The buyer request could not be updated.', 'Ombi la manunuzi halikuweza kusasishwa.'),
  ('Buyer request updated, but marketplace listings could not be refreshed.', 'Ombi la manunuzi limesasishwa, lakini matangazo ya sokoni hayakuweza kuonyeshwa upya.'),
  ('Could not load your approved market items.', 'Haikuweza kupakia maombi yako yaliyoidhinishwa sokoni.'),
  ('The selected post type is invalid.', 'Aina ya chapisho lililochaguliwa si sahihi.'),
  ('Enter valid buyer request details.', 'Weka taarifa sahihi za tangazo la manunuzi.'),
  ('Only an approved market request can be changed.', 'Tangazo la manunuzi lililoidhinishwa pekee ndilo linaloweza kubadilishwa.'),
  ('Enter an offer within the supported range.', 'Weka ofa iliyo ndani ya kiwango kinachoruhusiwa.')
on conflict (lower(btrim(english_phrase))) do update
set swahili_phrase = excluded.swahili_phrase;

commit;
