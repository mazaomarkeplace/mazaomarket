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

Individual Trader accounts are for people who buy and resell produce and need an approved trader licence. Farmer/Producer accounts are for farmers selling produce they grow and do not need a licence for seller features. Company accounts register company details and need an approved business licence. Personal accounts still require a NIN. The site checks the NIN's 20-digit format but does not verify it with NIDA. Only administrators can view it.

## 2. Get an active subscription

Open the subscription section in your account, choose an available plan, and select TSh or USD if USD is offered. Check the current payment methods and instructions, then pay the amount shown. Submit the transaction reference and a payment receipt in PDF, JPEG, or PNG format, up to 4 MB. An administrator reviews the subscription payment; your plan becomes active after approval. Duration follows calendar months in Tanzania time, not fixed 30-day periods. If you already have an active plan, a new plan may be scheduled to start after it expires. Subscriptions do not renew automatically.

An active subscription is needed for your approved posts to appear publicly. To view another user's contact details, you must also be signed in with an active subscription. The post owner's account must be active and subscribed, the post must be approved and active, and the market must be open.

## 3. Complete seller eligibility

Individual Trader accounts need an approved trader licence before listing produce. Company accounts need an approved business licence. Farmer/Producer accounts do not need a seller licence. Licence files can be PDF, JPEG, or PNG, up to 10 MB. Check the licence status in your account: pending means it is under review; rejected means follow the review note and submit it again; approved means you can use seller features. Licence approval is separate from approval of each listing.

## 4. Post and manage listings or buyer requests

The direct-contact mode does not stop you from submitting listings or buyer requests. Use the marketplace's **Post a request** or seller listing option while signed in.

For a seller listing, provide the produce name, stock quantity and unit (kg or tons), minimum purchase quantity, your price per unit and currency, location, and a required main photo. Variety, grade, and other details can also be added. You can add up to two extra photos. The listing details show the seller's price per unit, available stock, minimum purchase, general location, and an estimated dispatch time.

For a buyer request, provide the produce and quantity you need, optional variety, grade and other details, your total offer and currency, location, buyer name, email, and phone. If your saved account details are available, choose **Use my account details** to prefill the contact fields. Choose **Enter different details** to enter alternatives. Account-prefilled fields are read-only until you switch to manual details.

Posts wait for administrator review unless automatic publishing is enabled. An active owner subscription is required for public visibility. Check **Your submissions** in your account for post status and any review message. Eligible post management remains available in direct-contact mode, although a listing linked to an existing cart or order, or one that is reserved, may be locked by its status.

## 5. Browse the market and view contacts

Approved, active posts from eligible accounts appear while the market is open. The market schedule uses Tanzania time; posts and contacts are unavailable when the market is closed or manually closed.

On a seller card, review the stock, minimum purchase, seller's price per unit, and general location. Select **More details** on an available listing for more product information and, if you qualify, the seller's registered name and phone. On a buyer-request card, review the requested produce, quantity, location, and total offer. If you qualify, the buyer's registered name and phone appear on the card.

Contact sharing works only when both direct-contact settings are enabled. You must be signed in with an active subscription. The owner of the approved, active post must also have an active account and subscription, and the market must be open. The contact display provides the registered account name (or company name) and phone number only. It does not provide an email address or street address. Seller cards show a general location such as district, region, and country; a buyer-request card shows the location entered with that request.

The buyer name, email, and phone entered on a request are not shown on its public card and do not replace the contact details returned to subscribers. For a buyer request, the contact display uses the owner's registered account name and phone, even when different details were entered manually on the request. Keep your registered account contact details current. Do not include private contact information in a public post's description.

## 6. Agree on a direct trade

The seller card shows the seller's price per unit, not an in-app checkout total. A buyer request shows the buyer's total offer; a per-unit estimate may also appear on the card. These are starting points for discussion, not an accepted order or a reservation. Contacting a seller does not reserve stock.

Contact the other party directly and confirm availability, exact quantity and unit, final price and currency, product condition, delivery location and timing, transport costs, and how and when payment will be made. Keep your own written agreement and payment records. Independently check the other party and product before paying.

The direct agreement is between the buyer and seller. Mazaomarket does not create an order for it, collect or hold its payment, arrange its transport, or track its delivery. A direct agreement made by phone or message will not appear in **Orders and Cart**. Subscription payments remain a separate process shown in your account. Mazaomarket is not a party to or guarantor of a direct trade.

## 7. Existing carts, orders, offers, and support

The current mode pauses adding new products to a cart, checking out a cart, sending new private offers, and accepting a pending private offer. An existing cart is not deleted; you can review or remove its items, but checkout is paused.

Orders already created through the earlier platform process are not automatically cancelled. Open **Orders and Cart** and follow each existing order's displayed status, payment request, deadline, and next steps. Existing orders can still be managed and completed through their existing order flow. An offer accepted before the pause may still have a remaining checkout step; follow its displayed status and deadline. A pending offer cannot be accepted while transactions are paused, though available decline, withdraw, or close actions may remain.

New direct agreements are not platform orders. Use the support area for account, subscription, or website problems; for a direct trade, use the contact details and records agreed with the other party.$guide_en$,
    swahili_content = $guide_sw$# Kiswahili

## 1. Fungua akaunti na uingie

Akaunti moja inaweza kutumika kununua, kuuza, au kufanya yote mawili. Ingia kwa kutumia jina lako la mtumiaji na nenosiri.

Kwa akaunti za Individual Trader na Farmer/Producer, jaza jina la kwanza, jina la ukoo, barua pepe, namba ya simu, NIN ya Tanzania yenye tarakimu 20, nchi, mkoa, wilaya, anwani ya mtaa na nenosiri lenye angalau herufi/tarakimu 8. Akaunti za Company hujaza maelezo ya kampuni, mwakilishi, mawasiliano, eneo na nenosiri. Jina lako la mtumiaji litatumwa kwa barua pepe.

Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao anayolima na haihitaji leseni kwa huduma za muuzaji. Akaunti ya Company husajili maelezo ya kampuni na inahitaji leseni ya biashara iliyoidhinishwa. Akaunti binafsi bado zinahitaji NIN. Tovuti hukagua muundo wa NIN wa tarakimu 20 lakini haihakiki kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

## 2. Pata usajili unaoendelea

Fungua sehemu ya usajili kwenye akaunti yako, chagua mpango unaopatikana, na uchague TSh au USD ikiwa USD imewezeshwa. Kagua njia na maelekezo ya sasa ya malipo, kisha lipa kiasi kinachoonyeshwa. Wasilisha kumbukumbu ya muamala na risiti katika PDF, JPEG au PNG, hadi MB 4. Msimamizi hukagua malipo; mpango wako huanza baada ya kuidhinishwa. Muda huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, si kwa siku 30 zisizobadilika. Ikiwa bado una mpango unaoendelea, mpango mpya unaweza kupangwa kuanza baada yake. Usajili haujiongezi wenyewe.

Usajili unaoendelea unahitajika ili machapisho yako yaliyoidhinishwa yaonekane hadharani. Ili kuona mawasiliano ya mtumiaji mwingine, lazima pia uwe umeingia kwenye akaunti yenye usajili unaoendelea. Akaunti ya mmiliki wa chapisho lazima iwe hai na yenye usajili, chapisho liwe limeidhinishwa na hai, na soko liwe limefunguliwa.

## 3. Kamilisha masharti ya muuzaji

Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa kabla ya kutangaza mazao. Akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji. Faili za leseni zinaweza kuwa PDF, JPEG au PNG, hadi MB 10. Angalia hali ya leseni kwenye akaunti yako: Inasubiri maana yake inakaguliwa; Imekataliwa maana yake fuata maelezo ya ukaguzi na uwasilishe tena; Imeidhinishwa maana yake unaweza kutumia huduma za muuzaji. Idhini ya leseni ni tofauti na idhini ya kila tangazo.

## 4. Tuma na simamia matangazo au maombi ya wanunuzi

Utaratibu wa mawasiliano ya moja kwa moja hauzuii kutuma matangazo au maombi ya wanunuzi. Ukiwa umeingia, tumia chaguo la **Post a request** au chaguo la kutangaza mazao.

Kwa tangazo la muuzaji, weka jina la zao, kiasi cha hisa na kipimo (kg au tani), kiasi cha chini cha ununuzi, bei yako kwa kila kipimo na sarafu, eneo, na picha kuu inayohitajika. Unaweza pia kuweka aina, daraja na maelezo mengine, pamoja na picha mbili za ziada. Maelezo ya tangazo huonyesha bei ya muuzaji kwa kila kipimo, hisa iliyopo, kiwango cha chini cha ununuzi, eneo la jumla na makadirio ya muda wa kupeleka bidhaa.

Kwa ombi la mnunuzi, weka zao na kiasi unachohitaji, aina, daraja na maelezo mengine kwa hiari, jumla ya bei unayotoa na sarafu, eneo, jina la mnunuzi, barua pepe na simu. Ikiwa maelezo yako ya akaunti yaliyohifadhiwa yanapatikana, chagua **Use my account details** ili yajaze sehemu za mawasiliano. Chagua **Enter different details** kuweka maelezo mengine. Sehemu zilizojazwa na akaunti haziwezi kuhaririwa hadi uchague maelezo ya kuingiza mwenyewe.

Machapisho hukaguliwa na msimamizi isipokuwa uchapishaji wa moja kwa moja umewezeshwa. Usajili unaoendelea wa mmiliki unahitajika ili chapisho lionekane hadharani. Angalia hali ya chapisho na ujumbe wa ukaguzi kwenye **Your submissions** katika akaunti yako. Bado unaweza kusimamia machapisho yanayostahili katika utaratibu wa mawasiliano ya moja kwa moja, ingawa tangazo lililounganishwa na kapu au oda iliyopo, au lililowekwa akiba, linaweza kufungwa kulingana na hali yake.

## 5. Vinjari soko na uone mawasiliano

Machapisho yaliyoidhinishwa na hai ya akaunti zinazostahili huonekana wakati soko limefunguliwa. Ratiba ya soko hutumia saa za Tanzania; matangazo na mawasiliano hayapatikani soko likiwa limefungwa au limefungwa kwa uamuzi wa msimamizi.

Kwenye kadi ya muuzaji, angalia hisa, kiasi cha chini cha ununuzi, bei ya muuzaji kwa kila kipimo na eneo la jumla. Chagua **More details** kwenye tangazo linalopatikana ili kuona maelezo zaidi na, ikiwa unastahili, jina lililosajiliwa na simu ya muuzaji. Kwenye kadi ya ombi la mnunuzi, angalia zao, kiasi, eneo na jumla ya bei anayotoa. Ikiwa unastahili, jina lililosajiliwa na simu ya mnunuzi huonekana kwenye kadi.

Mawasiliano hushirikiwa tu wakati mipangilio yote miwili ya mawasiliano ya moja kwa moja imewashwa. Lazima uwe umeingia kwenye akaunti yenye usajili unaoendelea. Mmiliki wa tangazo au ombi lililoidhinishwa na hai lazima pia awe na akaunti hai na usajili unaoendelea, na soko liwe limefunguliwa. Kipengele hiki huonyesha jina lililosajiliwa la akaunti (au jina la kampuni) na namba ya simu pekee. Hakionyeshi barua pepe wala anwani ya mtaa. Kadi za muuzaji huonyesha eneo la jumla kama wilaya, mkoa na nchi; kadi ya ombi la mnunuzi huonyesha eneo lililoandikwa kwenye ombi.

Jina, barua pepe na simu zilizoandikwa kwenye ombi la mnunuzi hazionyeshwi kwenye kadi yake ya umma na hazibadilishi mawasiliano yanayoonyeshwa kwa wanachama. Kwa ombi la mnunuzi, kipengele cha mawasiliano hutumia jina na simu vilivyosajiliwa kwenye akaunti ya mmiliki, hata kama aliandika maelezo tofauti kwenye ombi. Sasisha mawasiliano ya akaunti yako. Usiweke taarifa binafsi za mawasiliano kwenye maelezo ya chapisho la umma.

## 6. Kubaliana kuhusu biashara ya moja kwa moja

Kadi ya muuzaji huonyesha bei yake kwa kila kipimo, si jumla ya kulipia kupitia mfumo. Ombi la mnunuzi huonyesha jumla ya bei anayotoa; makadirio ya bei kwa kipimo yanaweza pia kuonekana. Haya ni maelezo ya kuanzia mazungumzo, si oda iliyokubaliwa wala akiba ya bidhaa. Kuwasiliana na muuzaji hakuweki bidhaa akiba.

Wasiliana moja kwa moja na mhusika mwingine na thibitisheni upatikanaji, kiasi na kipimo halisi, bei ya mwisho na sarafu, hali ya bidhaa, eneo na muda wa uwasilishaji, gharama za usafiri, na namna pamoja na muda wa kulipa. Hifadhi makubaliano na kumbukumbu zako za malipo. Hakiki mwenyewe mhusika mwingine na bidhaa kabla ya kulipa.

Biashara ya moja kwa moja ni makubaliano kati ya mnunuzi na muuzaji. Mazaomarket haitengenezi oda kwa biashara hiyo, haikusanyi wala kuhifadhi malipo yake, haipangi usafiri, wala haifuatilii uwasilishaji. Makubaliano yaliyofanywa kwa simu au ujumbe hayataonekana kwenye **Orders and Cart**. Malipo ya usajili ni mchakato tofauti unaoonyeshwa kwenye akaunti yako. Mazaomarket si mshiriki wala mdhamini wa biashara ya moja kwa moja.

## 7. Kapu, oda, ofa na msaada uliopo

Utaratibu wa sasa unasitisha kuongeza bidhaa mpya kapuni, kulipia kapu, kutuma ofa mpya za faragha, na kukubali ofa ya faragha inayosubiri. Kapu lililokuwepo halifutwi; unaweza kukagua au kuondoa bidhaa zake, lakini kulipia kumesitishwa.

Oda zilizotengenezwa kupitia utaratibu wa awali wa tovuti hazifutwi moja kwa moja. Fungua **Orders and Cart** na ufuate hali, ombi la malipo, muda wa mwisho na hatua zinazofuata zinazoonyeshwa kwa kila oda. Oda zilizopo bado zinaweza kusimamiwa na kukamilishwa kwa utaratibu wake. Ofa iliyokubaliwa kabla ya kusitisha miamala inaweza kuwa na hatua iliyobaki ya kulipia; fuata hali na muda unaoonyeshwa. Ofa inayosubiri haiwezi kukubaliwa wakati miamala imesitishwa, ingawa chaguo la kukataa, kuondoa au kufunga ofa linaweza kubaki.

Makubaliano mapya ya moja kwa moja si oda za tovuti. Tumia sehemu ya msaada kwa matatizo ya akaunti, usajili au tovuti; kwa biashara ya moja kwa moja tumia mawasiliano na kumbukumbu mlizokubaliana na mhusika mwingine.$guide_sw$,
    english_faq_content = $faq_en$## Current marketplace mode
### How do I buy or sell when direct-contact mode is on?
Browse approved posts and contact the other party using the name and phone shown to eligible subscribers. Agree on the trade directly. New cart checkout and new private-offer purchases are paused; a phone or message agreement does not create an in-app order.

### Can I still post a listing or buyer request?
Yes. The mode pauses new platform transactions, not post submission. Posts still need any required review, an active owner subscription for public visibility, an active post, and open market hours. Use **Your submissions** to check status and manage eligible posts.

### What do the two marketplace mode settings do?
The transaction setting pauses adding items to a cart, cart checkout, sending new private offers, and accepting a pending private offer. The contact setting displays eligible account contacts only when transactions are paused. Both settings must be on for direct-contact details to appear.

## Accounts, posts, and subscriptions
### What account types are available, and do I need a seller licence?
Individual Trader accounts are for people who buy and resell produce and need an approved trader licence. Company accounts need an approved business licence. Farmer/Producer accounts do not need a seller licence. Any account type may buy.

### Why is my Tanzania NIN required?
Personal account setup requires a 20-digit Tanzania NIDA NIN. The site checks its format but does not verify it with NIDA. Only administrators can view it.

### Do I need a subscription?
An active subscription is required for your approved, active post to appear publicly. To view another user's contacts, you must also be signed in with an active subscription. The post owner's account must also be active and subscribed, the post must be approved and active, and the market must be open.

### How are subscriptions approved?
Choose a plan shown in your account, follow the current payment instructions, and submit the requested transaction reference and receipt (PDF, JPEG, or PNG, up to 4 MB). An administrator reviews it. Your plan starts after approval, follows calendar months in Tanzania time, and does not renew automatically.

### Why is a post not visible?
The market displays posts only during its Tanzania-time opening hours and when it is not manually closed. A post must be approved (unless automatic publishing applies), active, and owned by an active account with an active subscription.

## Using listings, requests, and contacts
### What information appears on a seller listing?
A listing shows the produce, available stock, minimum purchase, seller's price per unit, general location, and product details. The details view can show an estimated dispatch time. The direct-contact listing price is the seller's amount per unit, not an in-app checkout total.

### What information appears on a buyer request?
A buyer request shows the produce, requested quantity, optional details, location, and total offer. The card may also show an estimated offer per unit. A request is not an accepted order.

### Where do I see seller or buyer contact details?
Open **More details** on an available seller listing to see the seller's registered name and phone if you are eligible. On a buyer-request card, eligible subscribers can see the buyer's registered name and phone.

### Who can see contact details?
You must be signed in with an active subscription. The post owner's account must be active and subscribed, the post must be approved and active, and the market must be open. Both direct-contact settings must be enabled. Only the registered name (or company name) and phone number are shared; email and street address are not.

### Are the contact details on my buyer request public?
No. The public card does not show the buyer name, email, or phone entered on the form. It does show the request location. Eligible subscribers get the request owner's registered account name and phone, even if different contact details were entered on that request.

### Can I use account details or enter different details on a buyer request?
Yes. **Use my account details** prefills your saved name, location, email, and phone. **Enter different details** lets you submit alternatives. The request stores the submitted details, but contact sharing uses the account owner's registered name and phone. Update your account profile if you want subscribers to reach a different number.

### Why can't I see contact details?
Check that both direct-contact settings are on, you are signed in with an active subscription, the market is open, and the post is approved and active. The owner's account must also be active and subscribed, with a registered name and phone.

## Direct trades and older records
### Does contacting someone reserve their produce?
No. A contact or phone call does not reserve stock or create an order. Confirm availability and all terms directly with the other party.

### Can I add a product to a cart, check out, or send a new private offer?
No. These new platform transaction actions are paused in the current mode. Use the available contact details to discuss a direct trade.

### What happens to an existing cart?
Its items are not deleted, and you can review or remove them. Checkout is paused, so an existing cart cannot be submitted as a new order.

### What happens to a pending or accepted private offer?
New offers and acceptance of pending offers are paused; available decline, withdraw, or close actions may remain. An offer accepted before the pause may still have a remaining checkout step. Follow its status and deadline in the existing offer panel.

### What happens to an order created before direct-contact mode?
It is not automatically cancelled. Existing orders and payment requests remain available in **Orders and Cart** and can continue through their existing status and instructions. A new direct agreement does not appear there.

### Does Mazaomarket collect trade payments or arrange delivery?
Not for a new direct agreement. The buyer and seller arrange payment, transport, delivery, and records themselves. Subscription payments are separate and follow the instructions in your account. Mazaomarket is not a party to or guarantor of a direct trade.

### Where do I get help?
Sign in and open the support area for account, subscription, or website problems. For a direct trade, use the contact details and written records agreed with the other party.$faq_en$,
    swahili_faq_content = $faq_sw$## Utaratibu wa sasa wa soko
### Nitanunuaje au kuuzaje mawasiliano ya moja kwa moja yakiwa yamewashwa?
Vinjari machapisho yaliyoidhinishwa na wasiliana na mhusika mwingine kwa kutumia jina na simu zinazoonyeshwa kwa wanachama wanaostahili. Kubalianeni kuhusu biashara moja kwa moja. Kulipia kapu na kununua kupitia ofa mpya ya faragha kumesitishwa; makubaliano ya simu au ujumbe hayatengenezi oda ndani ya programu.

### Je, bado ninaweza kutuma tangazo au ombi la mnunuzi?
Ndiyo. Utaratibu huu husitisha miamala mipya ya tovuti, si kutuma machapisho. Chapisho bado linahitaji ukaguzi wowote unaohitajika, usajili unaoendelea wa mmiliki ili lionekane hadharani, kuwa hai, na soko kuwa limefunguliwa. Angalia hali na simamia machapisho yanayostahili kupitia **Your submissions**.

### Mipangilio miwili ya Marketplace Trading Mode hufanya nini?
Mpangilio wa kusitisha miamala huzuia kuongeza bidhaa kapuni, kulipia kapu, kutuma ofa mpya za faragha na kukubali ofa inayosubiri. Mpangilio wa mawasiliano huonyesha mawasiliano yanayostahili tu wakati miamala imesitishwa. Mipangilio yote miwili lazima iwe imewashwa ili mawasiliano ya moja kwa moja yaonekane.

## Akaunti, machapisho na usajili
### Kuna aina gani za akaunti, na je, nahitaji leseni ya muuzaji?
Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Company inahitaji leseni ya biashara iliyoidhinishwa. Akaunti ya Farmer/Producer haihitaji leseni ya muuzaji. Aina yoyote ya akaunti inaweza kununua.

### Kwa nini NIN ya Tanzania inahitajika?
Usajili wa akaunti binafsi unahitaji NIN ya NIDA ya Tanzania yenye tarakimu 20. Tovuti hukagua muundo wake lakini haihakiki kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

### Je, nahitaji usajili?
Usajili unaoendelea unahitajika ili chapisho lako lililoidhinishwa na hai lionekane hadharani. Ili kuona mawasiliano ya mtumiaji mwingine, lazima pia uwe umeingia kwenye akaunti yenye usajili unaoendelea. Akaunti ya mmiliki wa chapisho lazima pia iwe hai na yenye usajili, chapisho liwe limeidhinishwa na hai, na soko liwe limefunguliwa.

### Usajili unaidhinishwaje?
Chagua mpango unaoonyeshwa kwenye akaunti yako, fuata maelekezo ya sasa ya malipo, kisha wasilisha kumbukumbu ya muamala na risiti (PDF, JPEG au PNG, hadi MB 4). Msimamizi hukagua malipo. Mpango wako huanza baada ya kuidhinishwa, huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, na haujiongezi wenyewe.

### Kwa nini chapisho langu halionekani?
Soko huonyesha machapisho wakati wa saa zake za ufunguzi kwa saa za Tanzania pekee, na wakati halijafungwa kwa uamuzi wa msimamizi. Chapisho lazima liidhinishwe (isipokuwa uchapishaji wa moja kwa moja utumike), liwe hai, na limilikiwe na akaunti hai yenye usajili unaoendelea.

## Kutumia matangazo, maombi na mawasiliano
### Ni taarifa gani huonekana kwenye tangazo la muuzaji?
Tangazo huonyesha zao, hisa iliyopo, kiasi cha chini cha ununuzi, bei ya muuzaji kwa kila kipimo, eneo la jumla na maelezo ya bidhaa. Sehemu ya maelezo inaweza kuonyesha makadirio ya muda wa kupeleka bidhaa. Bei ya tangazo katika utaratibu wa mawasiliano ya moja kwa moja ni kiasi cha muuzaji kwa kila kipimo, si jumla ya kulipia kupitia mfumo.

### Ni taarifa gani huonekana kwenye ombi la mnunuzi?
Ombi huonyesha zao, kiasi kinachohitajika, maelezo ya hiari, eneo na jumla ya bei anayotoa mnunuzi. Kadi inaweza pia kuonyesha makadirio ya bei kwa kila kipimo. Ombi si oda iliyokubaliwa.

### Nitaona wapi mawasiliano ya muuzaji au mnunuzi?
Fungua **More details** kwenye tangazo la muuzaji linalopatikana ili kuona jina lililosajiliwa na simu ya muuzaji ikiwa unastahili. Kwenye kadi ya ombi la mnunuzi, wanachama wanaostahili wanaweza kuona jina lililosajiliwa na simu ya mnunuzi.

### Nani anaweza kuona mawasiliano?
Lazima uwe umeingia kwenye akaunti yenye usajili unaoendelea. Akaunti ya mmiliki wa chapisho lazima iwe hai na yenye usajili, chapisho liwe limeidhinishwa na hai, na soko liwe limefunguliwa. Mipangilio yote miwili ya mawasiliano ya moja kwa moja lazima iwe imewashwa. Jina lililosajiliwa (au jina la kampuni) na simu pekee ndivyo hushirikiwa; barua pepe na anwani ya mtaa hazishirikishwi.

### Je, mawasiliano ya kwenye ombi langu la mnunuzi yanaonekana hadharani?
Hapana. Kadi ya umma haionyeshi jina, barua pepe au simu zilizoandikwa kwenye fomu. Eneo la ombi huonekana. Wanachama wanaostahili hupata jina na simu vilivyosajiliwa kwenye akaunti ya mmiliki, hata kama aliandika mawasiliano tofauti kwenye ombi.

### Je, ninaweza kutumia maelezo ya akaunti au kuandika maelezo tofauti kwenye ombi?
Ndiyo. **Use my account details** hujaza jina, eneo, barua pepe na simu zako zilizohifadhiwa. **Enter different details** hukuwezesha kuwasilisha maelezo mbadala. Ombi huhifadhi maelezo uliyowasilisha, lakini kipengele cha mawasiliano hutumia jina na simu vilivyosajiliwa kwenye akaunti ya mmiliki. Sasisha akaunti yako ikiwa unataka wanachama wapige namba tofauti.

### Kwa nini sioni mawasiliano?
Hakikisha mipangilio yote miwili ya mawasiliano ya moja kwa moja imewashwa, umeingia kwenye akaunti yenye usajili unaoendelea, soko limefunguliwa, na chapisho limeidhinishwa na ni hai. Akaunti ya mmiliki pia lazima iwe hai na yenye usajili, na iwe na jina na simu zilizosajiliwa.

## Biashara za moja kwa moja na rekodi za awali
### Je, kuwasiliana na mtu huweka bidhaa yake akiba?
Hapana. Mawasiliano au simu haiweki hisa akiba wala kutengeneza oda. Thibitisha upatikanaji na masharti yote moja kwa moja na mhusika mwingine.

### Je, ninaweza kuongeza bidhaa kapuni, kulipia au kutuma ofa mpya ya faragha?
Hapana. Vitendo hivyo vipya vya miamala ya tovuti vimesitishwa katika utaratibu wa sasa. Tumia mawasiliano yanayoonekana kwako kujadiliana kuhusu biashara ya moja kwa moja.

### Nini hutokea kwa kapu lililokuwepo?
Bidhaa zake hazifutwi; unaweza kuzikagua au kuziondoa. Kulipia kumesitishwa, hivyo kapu lililokuwepo haliwezi kutumwa kama oda mpya.

### Nini hutokea kwa ofa ya faragha inayosubiri au iliyokubaliwa?
Kutuma ofa mpya na kukubali ofa inayosubiri kumesitishwa; chaguo la kukataa, kuondoa au kufunga ofa linaweza kubaki. Ofa iliyokubaliwa kabla ya kusitisha inaweza kuwa na hatua ya kulipia iliyobaki. Fuata hali na muda unaoonyeshwa kwenye sehemu ya ofa iliyopo.

### Nini hutokea kwa oda iliyotengenezwa kabla ya mawasiliano ya moja kwa moja?
Haifutwi moja kwa moja. Oda zilizopo na maombi ya malipo bado zinapatikana kwenye **Orders and Cart** na zinaweza kuendelea kufuata hali na maelekezo yake. Makubaliano mapya ya moja kwa moja hayaonekani humo.

### Je, Mazaomarket hukusanya malipo ya biashara au kupanga uwasilishaji?
Si kwa makubaliano mapya ya moja kwa moja. Mnunuzi na muuzaji hupanga wenyewe malipo, usafiri, uwasilishaji na kumbukumbu. Malipo ya usajili ni tofauti na hufuata maelekezo kwenye akaunti yako. Mazaomarket si mshiriki wala mdhamini wa biashara hiyo.

### Nitapata wapi msaada?
Ingia na ufungue sehemu ya msaada kwa matatizo ya akaunti, usajili au tovuti. Kwa biashara ya moja kwa moja, tumia mawasiliano na kumbukumbu mlizokubaliana na mhusika mwingine.$faq_sw$,
    updated_at = now(),
    updated_by = null
where id = 1;

notify pgrst, 'reload schema';

commit;
