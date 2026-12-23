begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Submit a request.', 'Wasilisha ombi.'),
  ('Edit your request.', 'Hariri ombi lako.'),
  ('Eligible requests publish automatically after your active account subscription is confirmed.', 'Maombi yanayostahili huchapishwa kiotomatiki baada ya usajili wako wa akaunti ulio hai kuthibitishwa.'),
  ('An admin must approve the request before it appears on the market.', 'Msimamizi lazima aiidhinishe ombi kabla ya kuonekana sokoni.'),
  ('Farmer/Producer accounts can view buyer requests and send private offers, but cannot post buying requests.', 'Akaunti za Mkulima/Mzalishaji zinaweza kuona maombi ya wanunuzi na kutuma ofa binafsi, lakini haziwezi kuchapisha maombi ya kununua.'),
  ('Unit', 'Kipimo'),
  ('e.g. Beans', 'k.m. Maharage'),
  ('e.g. 25–50', 'k.m. 25–50'),
  ('e.g. Red kidney beans', 'k.m. Maharage mekundu'),
  ('e.g. Grade 1', 'k.m. Daraja la 1'),
  ('Other details (optional)', 'Maelezo mengine (si lazima)'),
  ('e.g. Unprocessed, dried, milled, or other relevant details', 'k.m. Haijasindikwa, imekauka, imesagwa, au maelezo mengine muhimu'),
  ('Total offer price', 'Jumla ya bei iliyotolewa'),
  ('Contact details', 'Maelezo ya mawasiliano'),
  ('Use my account details', 'Tumia maelezo ya akaunti yangu'),
  ('Prefill the form with your saved account information.', 'Jaza kiotomatiki fomu kwa kutumia taarifa za akaunti yako zilizohifadhiwa.'),
  ('Enter different details', 'Weka maelezo tofauti'),
  ('Provide another name, location, email, or phone number.', 'Weka jina, eneo, barua pepe, au nambari ya simu nyingine.'),
  ('These account details are read-only. Choose Enter different details to edit them.', 'Maelezo haya ya akaunti hayabadiliki moja kwa moja. Chagua Weka maelezo tofauti kuyahariri.'),
  ('Buyer name', 'Jina la mnunuzi'),
  ('Location', 'Eneo'),
  ('City, region', 'Jiji, mkoa'),
  ('Email address', 'Anwani ya barua pepe'),
  ('Phone number', 'Nambari ya simu'),
  ('Submit for approval', 'Wasilisha kwa uthibitisho'),
  ('Post on Market', 'Chapisha Sokoni'),
  ('Resubmit for approval', 'Wasilisha tena kwa uthibitisho'),
  ('Submitting request…', 'Inawasilisha ombi…'),
  ('Updating request…', 'Inasasisha ombi…'),
  ('Posting…', 'Inachapisha…'),
  ('Not available for Farmer/Producer accounts', 'Haipatikani kwa akaunti za Mkulima/Mzalishaji')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
