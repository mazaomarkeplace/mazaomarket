begin;

update public.user_guide_content
set english_content = replace(
      replace(
        english_content,
        'Individual Trader accounts are for individuals who buy and resell produce; an approved seller licence is required. Farmer/Producer accounts are for farmers selling produce they grow and do not require a business licence. Company accounts register company details.',
        'Individual Trader accounts are for individuals who buy and resell produce and need an approved trader licence. Farmer/Producer accounts are for farmers selling produce they grow and do not need a licence for seller features. Company accounts register company details and need an approved business licence.'
      ),
      'Individual Trader and Company accounts must have an approved produce trader or broker licence before listing produce or sending private offers. Farmer/Producer accounts do not require a business licence for these seller features. An active account subscription is still required where applicable.',
      'Individual Trader accounts need an approved trader licence, while Company accounts need an approved business licence, before listing produce or sending private offers. Farmer/Producer accounts do not require a licence for these seller features. An active account subscription is still required where applicable.'
    ),
    swahili_content = replace(
      replace(
        swahili_content,
        'Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao; leseni ya muuzaji iliyoidhinishwa inahitajika. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao aliyolima na haihitaji leseni ya biashara. Akaunti ya Company husajili maelezo ya kampuni.',
        'Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao aliyolima na haihitaji leseni kwa huduma za muuzaji. Akaunti ya Company husajili maelezo ya kampuni na inahitaji leseni ya biashara iliyoidhinishwa.'
      ),
      'Akaunti za Individual Trader na Company lazima ziwe na leseni iliyoidhinishwa ya mfanyabiashara au dalali wa mazao kabla ya kutangaza mazao au kutuma ofa za faragha. Akaunti za Farmer/Producer hazihitaji leseni ya biashara kwa huduma hizi za muuzaji. Usajili unaoendelea bado unahitajika pale inapohusika.',
      'Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, kabla ya kutangaza mazao au kutuma ofa za faragha. Akaunti za Farmer/Producer hazihitaji leseni kwa huduma hizi za muuzaji. Usajili unaoendelea bado unahitajika pale inapohusika.'
    ),
    english_faq_content = replace(
      replace(
        english_faq_content,
        'No. Farmer/Producer accounts are exempt from the seller-licence requirement. Individual Trader and Company accounts need an approved produce trader or broker licence for seller features.',
        'No. Farmer/Producer accounts are exempt from the seller-licence requirement. Individual Trader accounts need an approved trader licence, and Company accounts need an approved business licence, for seller features.'
      ),
      'Yes. One account can be used for both. Seller features require an approved produce trader or broker licence.',
      'Yes. Any account type can buy, and one account can be used for buying and selling.' || E'\n\n### What account types are available?\nIndividual Trader is for people who buy and resell produce; Company is for businesses; Farmer/Producer is for farmers selling what they grow.\n\n### Do Farmer/Producer accounts need a business licence?\nNo. Farmer/Producer accounts are exempt from the seller-licence requirement. Individual Trader accounts need an approved trader licence, and Company accounts need an approved business licence, for seller features.'
    ),
    swahili_faq_content = replace(
      replace(
        swahili_faq_content,
        'Hapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader na Company zinahitaji leseni iliyoidhinishwa ya mfanyabiashara au dalali wa mazao ili kutumia huduma za muuzaji.',
        'Hapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, ili kutumia huduma za muuzaji.'
      ),
      'Ndiyo. Akaunti moja inaweza kutumika kwa yote mawili. Huduma za muuzaji zinahitaji leseni iliyoidhinishwa ya mfanyabiashara au dalali wa mazao.',
      'Ndiyo. Aina yoyote ya akaunti inaweza kununua, na akaunti moja inaweza kutumika kununua na kuuza.' || E'\n\n### Ni aina gani za akaunti zinazopatikana?\nIndividual Trader ni kwa watu wanaonunua na kuuza tena mazao; Company ni kwa biashara; Farmer/Producer ni kwa wakulima wanaouza mazao wanayolima.\n\n### Je, akaunti za Farmer/Producer zinahitaji leseni ya biashara?\nHapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, ili kutumia huduma za muuzaji.'
    ),
    updated_at = now()
where id = 1
  and (
    english_content like '%produce trader or broker licence%'
    or english_content like '%approved seller licence is required%'
    or swahili_content like '%dalali wa mazao%'
    or swahili_content like '%leseni ya muuzaji iliyoidhinishwa inahitajika%'
    or english_faq_content like '%produce trader or broker licence%'
    or english_faq_content like '%Seller features require an approved produce trader or broker licence%'
    or swahili_faq_content like '%dalali wa mazao%'
    or swahili_faq_content like '%Huduma za muuzaji zinahitaji leseni iliyoidhinishwa ya mfanyabiashara au dalali wa mazao%'
  );

commit;
