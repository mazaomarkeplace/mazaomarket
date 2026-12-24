begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  (U&'Loading subscription options\2026', U&'Inapakia machaguo ya ada\2026'),
  ('Could not load subscription information', 'Haikuweza kupakia tarifa za ada'),
  ('Payment methods and instructions', 'Njia za malipo na maelekezo'),
  ('No payment methods have been added yet. Please check back later.', 'Bado hakuna njia za malipo zilizoongezwa. Tafadhali angalia tena baadaye.'),
  ('Additional instructions', 'Maelekezo ya ziada'),
  (U&'Subscription active \00B7 {{value1}} month', U&'Malipo ya hai ya ada \00B7 Mwezi {{value1}}'),
  (U&'Subscription active \00B7 {{value1}} months', U&'Malipo hai ya ada \00B7 Miezi {{value1}}'),
  (U&'Started {{value1}} Tanzania time \00B7 Expires {{value2}} Tanzania time', U&'Ilianza {{value1}} kwa saa za Afrika Mashariki \00B7 Inaisha {{value2}} kwa saa za Afrika Mashariki'),
  ('Paid {{value1}}', 'Imelipwa {{value1}}'),
  (U&'Next subscription scheduled \00B7 {{value1}} month', U&'Malipo ya ada yanayofuata yamepangwa \00B7 Mwezi {{value1}}'),
  (U&'Next subscription scheduled \00B7 {{value1}} months', U&'Malipo ya ada yanayofuata yamepangwa \00B7 Miezi {{value1}}'),
  (U&'Starts {{value1}} Tanzania time \00B7 Expires {{value2}} Tanzania time', U&'Inaanza: {{value1}} kwa saa za Afrika Mashariki \00B7 Inaisha: {{value2}} kwa saa za Afrika Mashariki'),
  ('Your current subscription remains active until its expiry. Paid {{value1}}.', 'Malipo yako ada ya sasa yataendelea kutumika hadi muda wake utakapoisha. Imelipwa {{value1}}.'),
  ('Payment awaiting admin confirmation', 'Malipo ya ada yanasubiri uthibitisho wa msimamizi'),
  (U&'{{value1}} month \00B7 {{value2}} \00B7 Requested {{value3}} Tanzania time', U&'Mwezi {{value1}} \00B7 {{value2}} \00B7 Imeombwa {{value3}} kwa saa za Afrika Mashariki'),
  (U&'{{value1}} months \00B7 {{value2}} \00B7 Requested {{value3}} Tanzania time', U&'Miezi {{value1}} \00B7 {{value2}} \00B7 Imeombwa {{value3}} kwa saa za Afrika Mashariki'),
  ('Payment reference number: {{value1}}', 'Namba ya kumbukumbu ya malipo: {{value1}}'),
  ('Your subscription period starts after the admin confirms the payment.', 'Muda wa ada uliyolipia utaanza kuhesabika baada ya msimamizi kuthibitisha malipo.'),
  ('Your subscription has expired', 'Muda wa ada uliyolipia umeisha'),
  (U&'Subscription request rejected \2014 you are not subscribed', U&'Ombi la malipo ya ada limekataliwa \2014 akaunti yako haijalipiwa ada'),
  ('It expired {{value1}} Tanzania time.', 'Muda wake uliisha {{value1}} kwa saa za Afrika Mashariki.'),
  (U&'Admin\2019s reason: {{value1}}', 'Sababu ya msimamizi: {{value1}}'),
  ('The rejection ends that payment request. Submit a corrected request with a new payment reference and receipt.', 'Kukataa kunafunga ombi hili la malipo. Wasilisha ombi jipya lililosahihishwa lenye namba ya kumbukumbu ya malipo na risiti.'),
  ('Current plan', 'Mpango wa sasa'),
  ('Scheduled plan', 'Mpango uliopangwa'),
  ('Awaiting confirmation', 'Inasubiri uthibitisho'),
  ('Already subscribed', 'Tayari imelipiwa ada'),
  ('Already scheduled', 'Tayari umepangiwa kuanza'),
  ('Choose plan', 'Chagua mpango'),
  ('Choose USD', 'Chagua USD'),
  ('After paying {{value1}}, enter the transaction reference and attach the receipt.', 'Baada ya kulipa {{value1}}, ingiza namba ya kumbukumbu ya muamala na uambatishe risiti.'),
  ('Payment reference number', 'Namba ya kumbukumbu ya malipo'),
  ('Payment receipt (PDF, JPEG, or PNG)', 'Risiti ya malipo (PDF, JPEG au PNG)'),
  ('Maximum file size: 4 MB.', 'Ukubwa wa juu wa faili: MB 4.'),
  ('Submit for confirmation', 'Wasilisha kwa uthibitisho'),
  ('No subscription plans are available yet. Please check again later.', 'Bado hakuna mipango ya malipo ya ada inayopatikana. Tafadhali angalia tena baadaye.')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
