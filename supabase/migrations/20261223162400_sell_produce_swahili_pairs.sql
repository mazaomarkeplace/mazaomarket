begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Submit a listing.', 'Wasilisha tangazo.'),
  ('Edit your listing.', 'Hariri tangazo lako.'),
  ('Eligible listings publish automatically after your active account subscription is confirmed. Farmer/Producer accounts do not require a business licence.', 'Matangazo yanayostahili huchapishwa kiotomatiki baada ya usajili wa akaunti yako ulio hai kuthibitishwa. Akaunti za Mkulima/Mzalishaji hazihitaji leseni ya biashara.'),
  ('Eligible listings publish automatically. An approved seller licence and active account subscription are still required.', 'Matangazo yanayostahili huchapishwa kiotomatiki. Leseni ya muuzaji iliyoidhinishwa na usajili wa akaunti ulio hai bado zinahitajika.'),
  ('An admin must approve the listing before it appears on the market. Farmer/Producer accounts do not require a business licence.', 'Msimamizi lazima aidhinishe tangazo kabla ya kuonekana sokoni. Akaunti za Mkulima/Mzalishaji hazihitaji leseni ya biashara.'),
  ('An admin must approve the listing before it appears on the market.', 'Msimamizi lazima aidhinishe tangazo kabla ya kuonekana sokoni.'),
  ('e.g. Maize', 'k.m. Mahindi'),
  ('e.g. White maize', 'k.m. Mahindi meupe'),
  ('Add any other useful product information', 'Ongeza maelezo mengine muhimu kuhusu bidhaa'),
  ('Total available stock', 'Jumla ya hisa zinazopatikana'),
  ('Minimum purchase quantity', 'Kiwango cha chini cha kununua'),
  ('Dispatch time (calendar days)', 'Muda wa usafirishaji (siku za kalenda)'),
  ('1 calendar day', 'Siku 1 ya kalenda'),
  ('2 calendar days', 'Siku 2 za kalenda'),
  ('3 calendar days', 'Siku 3 za kalenda'),
  ('How many calendar days you need to prepare and send the order after receiving it.', 'Unahitaji siku ngapi za kalenda kuandaa na kutuma oda baada ya kuipokea.'),
  ('This existing listing uses a discontinued unit. Enter its weight again in kg or t before resubmitting.', 'Tangazo hili lililopo linatumia kipimo ambacho hakitumiki tena. Ingiza uzito wake tena kwa kg au t kabla ya kutuma tena.'),
  ('Your price per kg', 'Bei yako kwa kila kg'),
  ('Your price per ton', 'Bei yako kwa kila tani'),
  ('Choose product photo', 'Chagua picha ya bidhaa'),
  ('Replace product photo', 'Badilisha picha ya bidhaa'),
  ('Add product photo', 'Ongeza picha ya bidhaa'),
  ('Add or replace additional product photos', 'Ongeza au badilisha picha za ziada za bidhaa'),
  ('Replace up to two additional product photos', 'Badilisha hadi picha mbili za ziada za bidhaa'),
  ('Add up to two additional product photos', 'Ongeza hadi picha mbili za ziada za bidhaa'),
  ('Saving additional photos…', 'Inahifadhi picha za ziada…'),
  ('Replace additional photos', 'Badilisha picha za ziada'),
  ('Add more photos', 'Ongeza picha zaidi'),
  ('Remove selected photos', 'Ondoa picha zilizochaguliwa'),
  ('Resubmitting listing…', 'Inawasilisha tena tangazo…'),
  ('Submitting for approval…', 'Inawasilisha kwa uthibitisho…'),
  ('Posting…', 'Inachapisha…')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
