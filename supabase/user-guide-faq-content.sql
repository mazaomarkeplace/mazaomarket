alter table public.user_guide_content
  add column if not exists english_faq_content text not null default ''
    check (char_length(english_faq_content) <= 30000),
  add column if not exists swahili_faq_content text not null default ''
    check (char_length(swahili_faq_content) <= 30000);

update public.user_guide_content
set english_faq_content = $english_faq$## Getting started
### What is Mazaomarket?
Mazaomarket connects buyers and sellers of grains and other agricultural produce. Buyers can browse produce or post a request; sellers can list produce or respond to requests.

### Can I use one account to buy and sell?
Yes. Any account type can buy, and one account can be used for buying and selling.

### What account types are available?
Individual Trader is for people who buy and resell produce; Company is for businesses; Farmer/Producer is for farmers selling what they grow.

### Do Farmer/Producer accounts need a business licence?
No. Farmer/Producer accounts are exempt from the seller-licence requirement. Individual Trader accounts need an approved trader licence, and Company accounts need an approved business licence, for seller features.

### Why is my Tanzania NIN required?
Account setup requires a 20-digit Tanzania NIDA NIN. The site checks its format but does not verify it with NIDA. Only administrators can view it.

## Listings and subscriptions
### What produce can I list?
You can list eligible agricultural produce such as maize, beans, and other grains. Include the quantity, unit, optional variety and grade, price, location, and a main photo.

### Do I need a subscription?
An active subscription is needed for an approved listing or buyer request to appear on the public market. Available plans and prices are shown in your account.

### Why is my listing or request not visible?
It must be approved and have an active subscription. Listings and requests are also shown only while the market is open.

## Buying and orders
### How do I buy listed produce?
Add the produce to your cart and submit an order with your delivery details. The seller must confirm availability before you pay. The total shown includes the marketplace fee.

### How do buyer requests and private offers work?
Post a request describing the produce and quantity you need. An approved produce trader can send a private offer. Review its details and total before accepting; accepting does not pay immediately, and checkout must be completed within the reservation window shown.

### Where can I check an order or payment deadline?
Open Orders and Cart in your account and choose Buying or Selling. Each order shows its current status, next steps, and any response or payment deadline.

### What should I do if there is a delivery problem?
Report the problem through the order before confirming receipt. After you confirm receipt, you cannot report a delivery issue for that order item.

## Payments and help
### Where do I find payment instructions?
Use the current instructions shown on the site for the specific subscription or order. Payment methods, account details, fees, and deadlines can change.

### Does Mazaomarket hold funds or automatically transfer payouts?
No. The app records payment and payout information, but it does not automatically hold funds or transfer seller payouts. Follow the status and instructions shown on the site.

### How do I get help with my account or an order?
Sign in and open the support area from your account to contact the team.$english_faq$
where id = 1 and btrim(english_faq_content) = '';

update public.user_guide_content
set swahili_faq_content = $swahili_faq$## Kuanza kutumia
### Mazaomarket ni nini?
Mazaomarket huwaunganisha wanunuzi na wauzaji wa nafaka na mazao mengine ya kilimo. Wanunuzi wanaweza kuvinjari mazao au kutuma ombi; wauzaji wanaweza kutangaza mazao au kujibu maombi.

### Je, ninaweza kutumia akaunti moja kununua na kuuza?
Ndiyo. Aina yoyote ya akaunti inaweza kununua, na akaunti moja inaweza kutumika kununua na kuuza.

### Ni aina gani za akaunti zinazopatikana?
Individual Trader ni kwa watu wanaonunua na kuuza tena mazao; Company ni kwa biashara; Farmer/Producer ni kwa wakulima wanaouza mazao wanayolima.

### Je, akaunti za Farmer/Producer zinahitaji leseni ya biashara?
Hapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, ili kutumia huduma za muuzaji.

### Kwa nini NIN ya Tanzania inahitajika?
Usajili wa akaunti unahitaji NIN ya NIDA ya Tanzania yenye tarakimu 20. Tovuti hukagua muundo wake lakini haihakiki kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

## Matangazo na usajili
### Ninaweza kutangaza mazao gani?
Unaweza kutangaza mazao ya kilimo yanayokubaliwa kama mahindi, maharage na nafaka nyingine. Weka kiasi, kipimo, aina na daraja kwa hiari, bei, eneo na picha kuu.

### Je, nahitaji usajili?
Usajili unaoendelea unahitajika ili tangazo au ombi la mnunuzi lililoidhinishwa lionekane kwenye soko la umma. Mipango na bei zinaonyeshwa kwenye akaunti yako.

### Kwa nini tangazo au ombi langu halionekani?
Lazima liidhinishwe na liwe na usajili unaoendelea. Matangazo na maombi pia huonekana wakati soko limefunguliwa pekee.

## Ununuzi na oda
### Nitanunuaje mazao yaliyotangazwa?
Ongeza mazao kwenye kapu na utume oda pamoja na maelezo ya uwasilishaji. Muuzaji lazima athibitishe upatikanaji kabla hujalipa. Jumla inayoonyeshwa inajumuisha ada ya soko.

### Maombi ya wanunuzi na ofa za faragha hufanya kazi vipi?
Tuma ombi linaloeleza mazao na kiasi unachohitaji. Mfanyabiashara aliyeidhinishwa anaweza kutuma ofa ya faragha. Kagua maelezo na jumla kabla ya kukubali; kukubali hakulipi mara moja, na hatua ya kulipia lazima ikamilishwe ndani ya muda wa kuhifadhiwa unaoonyeshwa.

### Nitaangalia wapi oda au muda wa mwisho wa malipo?
Fungua Orders and Cart kwenye akaunti yako, kisha uchague Buying au Selling. Kila oda huonyesha hali yake, hatua zinazofuata na muda wowote wa kujibu au kulipa.

### Nifanye nini kukiwa na tatizo la uwasilishaji?
Ripoti tatizo kupitia oda kabla ya kuthibitisha kupokea bidhaa. Baada ya kuthibitisha kupokea, hutaweza kuripoti tatizo la uwasilishaji kwa bidhaa hiyo.

## Malipo na msaada
### Nitapata wapi maelekezo ya malipo?
Tumia maelekezo ya sasa yanayoonyeshwa kwenye tovuti kwa usajili au oda husika. Njia za malipo, taarifa za akaunti, ada na muda wa mwisho vinaweza kubadilika.

### Je, Mazaomarket huhifadhi fedha au kutuma malipo ya wauzaji kiotomatiki?
Hapana. Programu huhifadhi taarifa za malipo na malipo ya wauzaji, lakini haihifadhi fedha wala kutuma malipo ya wauzaji kiotomatiki. Fuata hali na maelekezo yanayoonyeshwa kwenye tovuti.

### Nitapataje msaada kuhusu akaunti au oda?
Ingia kwenye akaunti yako na ufungue sehemu ya msaada ili kuwasiliana na timu.$swahili_faq$
where id = 1 and btrim(swahili_faq_content) = '';

notify pgrst, 'reload schema';
