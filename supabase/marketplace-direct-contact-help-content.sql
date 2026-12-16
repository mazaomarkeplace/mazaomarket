-- Run after user-guide-content.sql and user-guide-faq-content.sql to update the saved public documents.
begin;

alter table public.user_guide_content
  add column if not exists english_faq_content text not null default ''
    check (char_length(english_faq_content) <= 30000),
  add column if not exists swahili_faq_content text not null default ''
    check (char_length(swahili_faq_content) <= 30000);

do $verify_guide_row$
begin
  if not exists (select 1 from public.user_guide_content where id = 1) then
    raise exception 'User guide content row is missing. Run supabase/user-guide-content.sql first.';
  end if;
end;
$verify_guide_row$;

update public.user_guide_content
set english_content = $guide_en$# English

## 1. Create your account and sign in

One account can be used to buy, sell, or do both. Sign in with your username and password.

For Individual Trader and Farmer/Producer accounts, enter your first name, surname, email, phone number, 20-digit Tanzania NIDA NIN, country, region, district, street address, and a password of at least 8 characters. Company accounts collect company details, representative details, contact information, location, and a password. Your username will be emailed to you.

Individual Trader accounts are for people who buy and resell produce and need an approved trader licence. Farmer/Producer accounts are for farmers selling produce they grow and do not need a licence for seller features. Company accounts register company details and need an approved business licence. Personal accounts still require a NIN. All account types use the same username and sign-in process.

Sign in with your username and password—not your email address. If you already have an account but have not added your NIN, the site will ask you to add it before you continue. The site checks the NIN's 20-digit format; it does not verify the number with NIDA. Only administrators can view it.

## 2. Get an active subscription

Open the subscription section in your account, choose an available plan, and select TSh or USD if USD is offered. Check the payment methods and any additional instructions shown there, then pay the amount displayed.

Submit the transaction reference and a payment receipt in PDF, JPEG, or PNG format. Subscription receipts must be no larger than 4 MB. Your subscription starts after an administrator confirms the payment. Duration follows calendar months in Tanzania time, not fixed 30-day periods. For example, a one-month plan confirmed at 10:00 on 12 December expires at 10:00 on 11 January. If you already have an active plan, a new plan may be scheduled to start after it expires. Subscriptions do not renew automatically.

An active subscription is required for your approved listing or buyer request to appear on the public market. To see the other party's contact details, you must also be signed in with an active subscription, the other party's account must be active and subscribed, the post must be approved and active, and the market must be open.

## 3. List produce or post a buyer request

Individual Trader accounts need an approved trader licence, while Company accounts need an approved business licence, before listing produce. Farmer/Producer accounts do not require a licence for seller features. Licence files can be PDF, JPEG, or PNG, up to 10 MB. Wait for the licence review: pending means it is being reviewed; rejected means follow the review note and submit it again; approved means you can proceed with seller features. Licence approval is separate from approval of each produce listing.

To list produce, provide its name, quantity and unit, any variety or grade, price per unit, currency, location, and the required main photo. Add any other relevant details. The price shown is the seller's asking price per unit; confirm the final trade amount and any other costs directly with the seller.

To post a buyer request, describe the produce and quantity you need, any variety, grade or other details, your total offer, currency, and location. The request form also asks for a buyer name, location, email, and phone. If your saved account details are available, choose **Use my account details** to prefill the form or **Enter different details** to provide different ones.

Posts are reviewed before appearing unless automatic publishing applies. An active subscription is required for public visibility. Listings and requests appear only while the market is open and while the post and its owner account meet the site's eligibility requirements.

## 4. Contact a seller or buyer

Browse the approved listing cards. Choose **More details** on a listing to view its information and, if you are eligible, the seller's registered name and phone number. On an approved buyer request, eligible subscribers can see the buyer's registered name and phone number on the card. Use those details to call or message the other party directly.

Contact details are not public to everyone. They are available only when you are signed in with an active subscription and the post owner's account also has an active subscription; the post must be approved and active, and the market must be open. The contact feature shares the registered account name (or company name) and phone number only. It does not share the account email or street address. Public cards may show a general location such as district, region, or country.

The buyer name, email, phone, and location entered on a request are not shown on its public card. The contact feature uses the request owner's registered account name and phone, even if different contact details were entered manually on the request. Keep your registered account contact details current if you want eligible subscribers to reach you.

## 5. Agree and complete a direct trade

The price on a seller listing is the seller's displayed asking price per unit. A buyer request shows the buyer's total offer. Contact the other party to confirm the exact quantity, unit, price and currency, product condition, transport or delivery arrangements, timing, and payment method before making a commitment.

New produce trades are arranged directly between the buyer and seller. The site does not provide a cart or checkout for these trades, send a private offer for checkout, collect or hold the trade payment, arrange delivery, or create an in-app order and shipment record for the agreement. Subscription payments remain a separate process shown in your account.

Before paying, independently confirm the other party, the product, the agreed total, and delivery arrangements. Keep your own written agreement and payment records. Do not send passwords, one-time codes, or other account security details to another user.

## 6. Check older orders and get help

Orders or private offers created before the current direct-contact process may still appear in **Orders and Cart**. Open the relevant Buying or Selling section and follow the status and instructions shown there. A new direct agreement made by phone or message will not appear as an in-app order.

For account, subscription, or website problems, sign in and open the support area from your account. Direct trades are not in-app orders, so use the contact details and records you agreed with the other party for the trade itself.$guide_en$,
    swahili_content = $guide_sw$# Kiswahili

## 1. Fungua akaunti na uingie

Akaunti moja inaweza kutumika kununua, kuuza, au kufanya yote mawili. Ingia kwa kutumia jina lako la mtumiaji na nenosiri.

Kwa akaunti za Individual Trader na Farmer/Producer, jaza jina la kwanza, jina la ukoo, barua pepe, namba ya simu, NIN ya Tanzania yenye tarakimu 20, nchi, mkoa, wilaya, anwani ya mtaa na nenosiri lenye angalau herufi/tarakimu 8. Akaunti za Company hujaza maelezo ya kampuni, mwakilishi, mawasiliano, eneo na nenosiri. Jina lako la mtumiaji litatumwa kwa barua pepe.

Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao aliyolima na haihitaji leseni kwa huduma za muuzaji. Akaunti ya Company husajili maelezo ya kampuni na inahitaji leseni ya biashara iliyoidhinishwa. Akaunti binafsi bado zinahitaji NIN. Aina zote za akaunti hutumia jina lilelile la mtumiaji na njia ileile ya kuingia.

Ingia kwa kutumia jina la mtumiaji na nenosiri—si anwani ya barua pepe. Ikiwa tayari una akaunti lakini hujaongeza NIN, tovuti itakuomba uiongeze kabla ya kuendelea. Tovuti hukagua tu kama NIN ina tarakimu 20; haihakiki namba hiyo kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

## 2. Pata usajili unaoendelea

Fungua sehemu ya usajili kwenye akaunti yako, chagua mpango unaopatikana, kisha chagua TSh au USD ikiwa USD imewezeshwa. Kagua njia za malipo na maelekezo ya ziada yanayoonyeshwa hapo, kisha lipa kiasi kilichoonyeshwa.

Wasilisha kumbukumbu ya muamala na risiti ya malipo katika PDF, JPEG au PNG. Risiti ya usajili isiwe kubwa kuliko MB 4. Usajili wako utaanza baada ya msimamizi kuthibitisha malipo. Muda wa usajili huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, si kwa siku 30 zisizobadilika. Kwa mfano, mpango wa mwezi mmoja ukithibitishwa saa 10:00 tarehe 12 Desemba utaisha saa 10:00 tarehe 11 Januari. Ikiwa bado una usajili unaoendelea, mpango mpya unaweza kupangwa kuanza baada ya muda huo kuisha. Usajili haujiongezi wenyewe.

Usajili unaoendelea unahitajika ili tangazo au ombi lako lililoidhinishwa lionekane kwenye soko la umma. Ili kuona mawasiliano ya upande mwingine, lazima pia uwe umeingia kwenye akaunti yenye usajili unaoendelea; akaunti ya mwenye tangazo au ombi iwe hai na yenye usajili unaoendelea; chapisho liwe limeidhinishwa na hai; na soko liwe limefunguliwa.

## 3. Tangaza mazao au tuma ombi la mnunuzi

Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, kabla ya kutangaza mazao. Akaunti za Farmer/Producer hazihitaji leseni kwa huduma za muuzaji. Faili za leseni zinaweza kuwa PDF, JPEG au PNG, hadi MB 10. Subiri ukaguzi wa leseni: Inasubiri maana yake inakaguliwa; Imekataliwa maana yake fuata maelezo ya ukaguzi kisha itume tena; Imeidhinishwa maana yake unaweza kutumia huduma za muuzaji. Idhini ya leseni ni tofauti na idhini ya kila tangazo la mazao.

Ili kutangaza mazao, weka jina la zao, kiasi na kipimo, aina au daraja kwa hiari, bei kwa kipimo, sarafu, eneo na picha kuu inayohitajika. Ongeza maelezo mengine yanayofaa. Bei inayoonyeshwa ni bei ya muuzaji kwa kila kipimo; thibitisha jumla ya biashara na gharama nyingine zozote moja kwa moja na muuzaji.

Ili kutuma ombi la mnunuzi, eleza mazao na kiasi unachohitaji, aina, daraja au maelezo mengine kwa hiari, jumla ya bei unayotoa, sarafu na eneo. Fomu pia huomba jina la mnunuzi, eneo, barua pepe na namba ya simu. Ikiwa maelezo yako ya akaunti yaliyohifadhiwa yanapatikana, chagua **Use my account details** ili yajazwe kwenye fomu au **Enter different details** ili kuweka maelezo tofauti.

Maombi hukaguliwa kabla ya kuonekana isipokuwa uchapishaji wa moja kwa moja utumike. Usajili unaoendelea unahitajika ili chapisho lionekane hadharani. Matangazo na maombi huonekana wakati soko limefunguliwa pekee, na chapisho pamoja na akaunti ya mmiliki lazima zikidhi masharti ya tovuti.

## 4. Wasiliana na muuzaji au mnunuzi

Vinjari kadi za matangazo zilizoidhinishwa. Chagua **More details** kwenye tangazo ili kuona maelezo yake na, ikiwa unastahili, jina lililosajiliwa na namba ya simu ya muuzaji. Kwenye ombi la mnunuzi lililoidhinishwa, wanachama wanaostahili wanaweza kuona jina lililosajiliwa na namba ya simu ya mnunuzi kwenye kadi. Tumia maelezo hayo kumpigia au kumtumia ujumbe mhusika moja kwa moja.

Mawasiliano hayaonekani kwa kila mtu. Yanapatikana tu ikiwa umeingia kwenye akaunti yenye usajili unaoendelea na akaunti ya mmiliki wa chapisho pia ina usajili unaoendelea; chapisho lazima liwe limeidhinishwa na hai, na soko liwe limefunguliwa. Kipengele hiki hushiriki jina lililosajiliwa (au jina la kampuni) na namba ya simu pekee. Hakishiriki barua pepe ya akaunti wala anwani ya mtaa. Kadi za umma zinaweza kuonyesha eneo la jumla kama wilaya, mkoa au nchi.

Jina, barua pepe, simu na eneo uliloandika kwenye ombi hazionyeshwi kwenye kadi yake ya umma. Kipengele cha mawasiliano hutumia jina na simu vilivyosajiliwa kwenye akaunti ya mmiliki wa ombi, hata kama uliweka mawasiliano tofauti kwenye ombi. Hakikisha mawasiliano ya akaunti yako yamesasishwa ili wanachama wanaostahili waweze kukufikia.

## 5. Kubaliana na kukamilisha biashara ya moja kwa moja

Bei kwenye tangazo la muuzaji ni bei anayoonyesha kwa kila kipimo. Ombi la mnunuzi huonyesha jumla ya bei anayotoa. Wasiliana na mhusika mwingine ili kuthibitisha kiasi halisi, kipimo, bei na sarafu, hali ya bidhaa, usafiri au uwasilishaji, muda na njia ya malipo kabla ya kufanya makubaliano.

Biashara mpya za mazao hupangwa moja kwa moja kati ya mnunuzi na muuzaji. Tovuti haitoi kapu wala kulipia biashara hizi, haitumi ofa ya faragha ya kulipia, haikusanyi wala kuhifadhi malipo ya biashara, haipangi uwasilishaji, na haitengenezi oda au rekodi ya usafirishaji ndani ya programu kwa makubaliano hayo. Malipo ya usajili ni mchakato tofauti unaoonyeshwa kwenye akaunti yako.

Kabla ya kulipa, hakikisha mwenyewe utambulisho wa mhusika mwingine, bidhaa, jumla mliyokubaliana na mipango ya uwasilishaji. Hifadhi makubaliano na kumbukumbu zako za malipo. Usitume nenosiri, msimbo wa matumizi ya mara moja au taarifa nyingine za usalama wa akaunti kwa mtumiaji mwingine.

## 6. Angalia oda za awali na upate msaada

Oda au ofa za faragha zilizoundwa kabla ya utaratibu wa sasa wa mawasiliano ya moja kwa moja zinaweza bado kuonekana kwenye **Orders and Cart**. Fungua sehemu husika ya Buying au Selling na ufuate hali pamoja na maelekezo yanayoonyeshwa. Makubaliano mapya ya moja kwa moja yaliyofanywa kwa simu au ujumbe hayataonekana kama oda ndani ya programu.

Kwa matatizo ya akaunti, usajili au tovuti, ingia kwenye akaunti yako na ufungue sehemu ya msaada. Biashara za moja kwa moja si oda za ndani ya programu; kwa biashara yenyewe tumia mawasiliano na kumbukumbu mlizokubaliana na mhusika mwingine.$guide_sw$,
    english_faq_content = $faq_en$## Accounts and subscriptions
### What is Mazaomarket's current buying and selling process?
Mazaomarket displays approved produce listings and buyer requests so people can find and contact each other directly. A new direct trade does not use a website cart, checkout, private-offer checkout, in-app trade payment, or shipment tracking.

### Can I use one account to buy and sell?
Yes. Any account type can buy, and one account can be used for buying and selling.

### What account types are available?
Individual Trader is for people who buy and resell produce; Company is for businesses; Farmer/Producer is for farmers selling what they grow.

### Do Farmer/Producer accounts need a business licence?
No. Farmer/Producer accounts do not need a seller licence. Individual Trader accounts need an approved trader licence, and Company accounts need an approved business licence, for seller features.

### Why is my Tanzania NIN required?
Personal account setup requires a 20-digit Tanzania NIDA NIN. The site checks its format but does not verify it with NIDA. Only administrators can view it.

### Do I need a subscription?
An active subscription is required for your approved listing or buyer request to appear publicly. To view another user's contact details, you must also be signed in with an active subscription. The post owner's account must be active and subscribed, the post must be approved and active, and the market must be open.

### How are subscriptions approved?
Choose a currently available plan, follow the payment instructions in your account, and submit the requested transaction reference and receipt (PDF, JPEG, or PNG, up to 4 MB). An administrator reviews the subscription payment. Your plan is active after approval, follows calendar months in Tanzania time, and does not renew automatically.

### Where do I find payment instructions?
Use the current instructions shown in your account for a subscription or for an older in-app order. Payment methods, account details, fees, and deadlines can change. Direct trades are arranged and paid for separately between users.

## Listings, requests, and contacts
### What produce can I list?
You can list eligible agricultural produce such as maize, beans, and other grains. Include the quantity, unit, optional variety and grade, price, location, and a main photo.

### How do I list produce?
Submit the produce name, quantity and unit, price per unit, currency, location, required main photo, and any relevant optional details. Individual Trader accounts need an approved trader licence and Company accounts need an approved business licence for seller features. Farmer/Producer accounts do not need a seller licence. The post appears after any required review and while the owner subscription is active and the market is open.

### How do I post a buyer request?
Enter the produce and quantity you need, optional variety, grade or other details, your total offer, currency, location, and the requested buyer contact details. If your saved account details are available, choose **Use my account details** to prefill them or **Enter different details** to enter a different name, location, email, or phone. The request appears after any required review and while your subscription is active and the market is open.

### Who can see my contact details?
The contact feature is available to signed-in users with an active subscription while the market is open. The owner of the relevant approved, active post must also have an active account and subscription. It displays the account owner's registered name (or company name) and phone number only. It does not display the account email or street address. Public cards may show a general location such as district, region, or country.

### Are the contact details I enter on a buyer request public?
No. The request card does not show the buyer's entered name, email, or phone to the public. Eligible subscribers see the request owner's registered account name and phone, not alternative contact details typed into the request. Keep your account contact details current.

### Where do I find seller contact details?
Open a seller listing's **More details** view. If contact sharing is available to you for that post, the registered seller name and phone are shown there. Use them to contact the seller directly.

### Why can't I see contact details?
Check that you are signed in with an active subscription, the market is open, and the listing or request is approved and active. The post owner's account must also be active and subscribed. Contact details are not available for posts without an eligible registered account owner.

## Direct trades and older orders
### How do I buy from a seller or respond to a buyer?
Use the contact details shown to eligible subscribers to call or message the other party. Agree directly on quantity, unit, exact price and currency, product condition, transport or delivery, timing, and payment method. A seller listing shows the seller's asking price per unit; a buyer request shows the buyer's total offer.

### Can I add a listing to a cart, check out, or send a private offer?
Those in-app purchase and private-offer checkout steps are not part of the current direct-contact process. Contact the other party using the eligible contact details instead. A new direct agreement will not create an in-app order.

### Does Mazaomarket collect or hold payment for a direct trade?
No. The site does not collect or hold payment for a new direct trade, arrange its delivery, or provide an in-app order or shipment record for it. Subscription payments are separate and follow the instructions in your account. Independently confirm the other party, product, agreed total, and delivery terms, and keep your own records.

### What about an order or private offer I already had?
Orders and private offers created before the current direct-contact process may still be available in **Orders and Cart**. Open the relevant Buying or Selling section and follow the status and instructions shown. Contact support if you need help with an existing app record.

### What if I have a delivery problem with an older order?
Use the order's instructions to report a delivery problem before confirming receipt. After receipt is confirmed, the app does not allow a delivery issue to be reported for that order item.

### How do I get help?
Sign in and open the support area from your account for account, subscription, or website problems. Direct trades are not in-app orders; use the contact details and records agreed with the other party for the trade itself.$faq_en$,
    swahili_faq_content = $faq_sw$## Akaunti na usajili
### Mazaomarket hutumia utaratibu gani wa sasa wa kununua na kuuza?
Mazaomarket huonyesha matangazo ya mazao na maombi ya wanunuzi yaliyoidhinishwa ili watu waweze kutafuta na kuwasiliana moja kwa moja. Biashara mpya ya moja kwa moja haitumii kapu la tovuti, kulipia oda, kulipia ofa ya faragha, malipo ya biashara ndani ya programu, wala ufuatiliaji wa usafirishaji.

### Je, ninaweza kutumia akaunti moja kununua na kuuza?
Ndiyo. Aina yoyote ya akaunti inaweza kununua, na akaunti moja inaweza kutumika kununua na kuuza.

### Ni aina gani za akaunti zinazopatikana?
Individual Trader ni kwa watu wanaonunua na kuuza tena mazao; Company ni kwa biashara; Farmer/Producer ni kwa wakulima wanaouza mazao wanayolima.

### Je, akaunti za Farmer/Producer zinahitaji leseni ya biashara?
Hapana. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, ili kutumia huduma za muuzaji.

### Kwa nini NIN ya Tanzania inahitajika?
Usajili wa akaunti binafsi unahitaji NIN ya NIDA ya Tanzania yenye tarakimu 20. Tovuti hukagua muundo wake lakini haihakiki kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

### Je, nahitaji usajili?
Usajili unaoendelea unahitajika ili tangazo au ombi lako lililoidhinishwa lionekane hadharani. Ili kuona mawasiliano ya mtumiaji mwingine, lazima pia uwe umeingia kwenye akaunti yenye usajili unaoendelea. Akaunti ya mmiliki wa chapisho lazima iwe hai na yenye usajili, chapisho liwe limeidhinishwa na hai, na soko liwe limefunguliwa.

### Usajili unaidhinishwaje?
Chagua mpango unaopatikana kwa sasa, fuata maelekezo ya malipo kwenye akaunti yako, kisha wasilisha kumbukumbu ya muamala na risiti inayoombwa (PDF, JPEG au PNG, hadi MB 4). Msimamizi hukagua malipo ya usajili. Mpango wako huanza baada ya kuidhinishwa, huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, na haujiongezi wenyewe.

### Nitapata wapi maelekezo ya malipo?
Tumia maelekezo ya sasa kwenye akaunti yako kwa usajili au oda ya awali ndani ya programu. Njia za malipo, taarifa za akaunti, ada na muda wa mwisho vinaweza kubadilika. Biashara za moja kwa moja hupangwa na kulipiwa kando kati ya watumiaji.

## Matangazo, maombi na mawasiliano
### Ninaweza kutangaza mazao gani?
Unaweza kutangaza mazao ya kilimo yanayokubaliwa kama mahindi, maharage na nafaka nyingine. Weka kiasi, kipimo, aina na daraja kwa hiari, bei, eneo na picha kuu.

### Nitatangazaje mazao?
Wasilisha jina la zao, kiasi na kipimo, bei kwa kipimo, sarafu, eneo, picha kuu inayohitajika na maelezo mengine ya hiari yanayofaa. Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa kwa huduma za muuzaji. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Chapisho huonekana baada ya ukaguzi wowote unaohitajika, wakati usajili wa mmiliki unaendelea na soko limefunguliwa.

### Nitatumaje ombi la mnunuzi?
Weka mazao na kiasi unachohitaji, aina, daraja au maelezo mengine kwa hiari, jumla ya bei unayotoa, sarafu, eneo na mawasiliano yanayoombwa ya mnunuzi. Ikiwa maelezo yako ya akaunti yaliyohifadhiwa yanapatikana, chagua **Use my account details** yajazwe kwenye fomu au **Enter different details** kuweka jina, eneo, barua pepe au simu tofauti. Ombi huonekana baada ya ukaguzi wowote unaohitajika, wakati usajili wako unaendelea na soko limefunguliwa.

### Nani anaweza kuona mawasiliano yangu?
Kipengele cha mawasiliano kinapatikana kwa watumiaji walioingia kwenye akaunti yenye usajili unaoendelea, wakati soko limefunguliwa. Mmiliki wa tangazo au ombi husika lililoidhinishwa na hai lazima pia awe na akaunti hai na usajili unaoendelea. Kipengele huonyesha jina lililosajiliwa la mmiliki wa akaunti (au jina la kampuni) na namba ya simu pekee. Hakionyeshi barua pepe ya akaunti wala anwani ya mtaa. Kadi za umma zinaweza kuonyesha eneo la jumla kama wilaya, mkoa au nchi.

### Je, mawasiliano ninayoandika kwenye ombi la mnunuzi yanaonekana hadharani?
Hapana. Kadi ya ombi haionyeshi hadharani jina, barua pepe au simu alizoandika mnunuzi. Wanachama wanaostahili huona jina na simu vilivyosajiliwa kwenye akaunti ya mmiliki wa ombi, si mawasiliano tofauti yaliyoandikwa kwenye ombi. Sasisha mawasiliano ya akaunti yako.

### Nitapata wapi mawasiliano ya muuzaji?
Fungua **More details** kwenye tangazo la muuzaji. Ikiwa una ruhusa ya kuona mawasiliano ya chapisho hilo, utaona jina lililosajiliwa la muuzaji na simu yake. Tumia taarifa hizo kuwasiliana naye moja kwa moja.

### Kwa nini sioni mawasiliano?
Hakikisha umeingia kwenye akaunti yenye usajili unaoendelea, soko limefunguliwa, na tangazo au ombi limeidhinishwa na bado ni hai. Akaunti ya mmiliki wa chapisho pia lazima iwe hai na yenye usajili. Mawasiliano hayapatikani kwa chapisho lisilo na mmiliki wa akaunti aliyesajiliwa anayekidhi masharti.

## Biashara za moja kwa moja na oda za awali
### Nitanunuaje kwa muuzaji au kujibu ombi la mnunuzi?
Tumia mawasiliano yanayoonyeshwa kwa wanachama wanaostahili kumpigia au kumtumia ujumbe mhusika mwingine. Kubalianeni moja kwa moja kuhusu kiasi, kipimo, bei na sarafu halisi, hali ya bidhaa, usafiri au uwasilishaji, muda na njia ya malipo. Tangazo la muuzaji huonyesha bei yake kwa kila kipimo; ombi la mnunuzi huonyesha jumla ya bei anayotoa.

### Je, ninaweza kuongeza bidhaa kapuni, kulipia oda au kutuma ofa ya faragha?
Hatua hizo za kununua ndani ya programu na kulipia ofa ya faragha si sehemu ya utaratibu wa sasa wa mawasiliano ya moja kwa moja. Wasiliana na mhusika mwingine kupitia mawasiliano yanayoonekana kwa wanaostahili. Makubaliano mapya ya moja kwa moja hayatatengeneza oda ndani ya programu.

### Je, Mazaomarket hukusanya au kuhifadhi malipo ya biashara ya moja kwa moja?
Hapana. Tovuti haikusanyi wala kuhifadhi malipo ya biashara mpya ya moja kwa moja, haipangi uwasilishaji wake, wala haitengenezi rekodi ya oda au usafirishaji ndani ya programu. Malipo ya usajili ni tofauti na hufuata maelekezo kwenye akaunti yako. Hakikisha mwenyewe mhusika mwingine, bidhaa, jumla mliyokubaliana na masharti ya uwasilishaji, na hifadhi kumbukumbu zako.

### Vipi kuhusu oda au ofa ya faragha niliyokuwa nayo tayari?
Oda na ofa za faragha zilizoundwa kabla ya utaratibu wa sasa wa mawasiliano ya moja kwa moja zinaweza bado kupatikana kwenye **Orders and Cart**. Fungua sehemu husika ya Buying au Selling na ufuate hali pamoja na maelekezo yanayoonyeshwa. Wasiliana na msaada ukihitaji kusaidiwa kuhusu rekodi iliyopo kwenye programu.

### Nifanye nini nikiwa na tatizo la uwasilishaji wa oda ya awali?
Tumia maelekezo ya oda kuripoti tatizo la uwasilishaji kabla ya kuthibitisha kupokea bidhaa. Baada ya kupokea kuthibitishwa, programu hairuhusu kuripoti tatizo la uwasilishaji kwa bidhaa hiyo ya oda.

### Nitapataje msaada?
Ingia kwenye akaunti yako na ufungue sehemu ya msaada kwa matatizo ya akaunti, usajili au tovuti. Biashara za moja kwa moja si oda za ndani ya programu; kwa biashara yenyewe tumia mawasiliano na kumbukumbu mlizokubaliana na mhusika mwingine.$faq_sw$,
    updated_at = now(),
    updated_by = null
where id = 1;

notify pgrst, 'reload schema';

commit;
