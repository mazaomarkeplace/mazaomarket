create table if not exists public.user_guide_content (
  id integer primary key check (id = 1),
  english_content text not null,
  swahili_content text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint user_guide_english_required check (char_length(btrim(english_content)) > 0),
  constraint user_guide_swahili_required check (char_length(btrim(swahili_content)) > 0),
  constraint user_guide_english_size check (char_length(english_content) <= 30000),
  constraint user_guide_swahili_size check (char_length(swahili_content) <= 30000)
);

alter table public.user_guide_content enable row level security;
revoke all on public.user_guide_content from public, anon, authenticated;
grant all on public.user_guide_content to service_role;

insert into public.user_guide_content (id, english_content, swahili_content)
values (
  1,
  $english$# English

## 1. Create your account and sign in

One account can be used to buy, sell, or do both.

For Individual Trader and Farmer/Producer accounts, enter your first name, surname, email, phone number, 20-digit Tanzania NIDA NIN, country, region, district, street address, and a password of at least 8 characters. Company accounts collect company details, representative details, contact information, location, and a password. Your username will be emailed to you.

Choose an **Individual Trader**, **Farmer/Producer**, or **Company** account. Individual Trader accounts are for individuals who buy and resell produce and need an approved trader licence. Farmer/Producer accounts are for farmers selling produce they grow and do not need a licence for seller features. Company accounts register company details and need an approved business licence. Personal accounts still require a NIN. All account types use the same username and sign-in process.

Sign in with your **username and password**—not your email address. If you already have an account but have not added your NIN, the site will ask you to add it before you continue. The site checks the NIN’s 20-digit format; it does not verify the number with NIDA. Only administrators can view it.

## 2. Pay for a subscription

Open the subscription section in your account, choose an available plan, and select TSh or USD if USD is offered. Check the payment methods and any additional instructions shown there, then pay the amount displayed.

Submit the transaction reference and a payment receipt in PDF, JPEG, or PNG format. Subscription receipts must be no larger than **4 MB**. Your subscription starts after an administrator confirms the payment. Duration follows calendar months in Tanzania time, not fixed 30-day periods. For example, a one-month plan confirmed at 10:00 on 12 December 2026 expires at 10:00 on 11 January 2027. If you already have an active plan, a new plan may be scheduled to start after it expires.

An active subscription is needed for your approved listing or buyer request to appear on the public market.

## 3. Get approved to sell

Individual Trader accounts need an approved trader licence, while Company accounts need an approved business licence, before listing produce or sending private offers. Farmer/Producer accounts do not require a licence for these seller features. An active account subscription is still required where applicable. Licence files can be PDF, JPEG, or PNG, up to **10 MB**. Wait for the licence review:

- **Pending:** it is being reviewed and cannot be replaced while under review.
- **Rejected:** follow the review note and submit it again.
- **Approved:** you can proceed with seller features.

Licence approval is separate from approval of each produce listing.

## 4. List produce for sale

Submit the produce details, such as its name (for example, maize or beans), weight, unit, optional variety and grade, type (single item or batch), price, and location. The price you enter is the seller’s portion; the site adds its configured fee, and buyers see the total.

A main produce photo is required. You can add up to two more photos. A quality certificate is optional; the listing accepts a PDF or JPEG certificate up to **10 MB**.

Your listing must be approved by an administrator before it appears on the market. It also needs an active subscription to be publicly visible. Check **Your submissions** in your account for its status.

## 5. Respond to and complete a sale

When a buyer orders your produce, open **Orders and Cart → Selling** and respond to the availability request before the deadline shown:

- Choose **Available** if you can supply it.
- Choose **Unavailable** if you cannot. The listing is hidden from the public market.
- If you do not respond before the deadline, the order may be cancelled and the listing released.

After the buyer’s payment is verified, arrange delivery and enter the carrier and tracking details in the order. The buyer can then follow the shipment and confirm receipt.

After delivery is confirmed, Mazaomarket records the payout status. Payouts are not automatic transfers from the app; follow the payout status and receipt shown in your order.

## 6. Buy listed produce

Browse the market, add the produce you want to your cart, and proceed to checkout. Enter your name, phone number, and delivery address. Submitting the cart creates an order; sellers then confirm availability for their items.

Pay only for produce sellers have confirmed as available. An unavailable item—or one whose seller does not respond in time—may be cancelled and released. Check **Orders and Cart → Buying** for the order status and any deadline.

Once an item is ready for payment, follow the payment methods and instructions shown on the site. Submit your transaction reference and proof of payment in PDF, JPEG, or PNG format, up to **10 MB**. The payment must be verified by an administrator before the seller is asked to dispatch.

When your produce arrives, check it before confirming receipt. If there is a problem, report it through the order **before** confirming receipt. After you confirm receipt, you cannot report a delivery issue for that order item.

## 7. Make or respond to a produce request

A buyer can submit a request describing the produce they want, including details such as quantity, variety, grade, location, and requested price. An administrator must approve the request before it appears publicly, and an active subscription is needed for public visibility.

An approved produce trader can send a private offer in response. Review the produce details, total price, and any quality certificate before deciding. The buyer total includes the Mazaomarket fee. Accepting an offer means agreeing to buy at the offered total, but it does not collect payment immediately. Complete checkout with your delivery details within the **30-minute** reservation window, then follow the payment deadline and status shown in your orders.

## 8. Payments and help

Payment methods, account details, fees, and deadlines may change; use the current instructions displayed on the site. The app records payment and payout information, but does not automatically transfer or hold funds.

For account or order help, open the support area from your account.$english$,
  $swahili$# Kiswahili

## 1. Fungua akaunti na uingie

Akaunti moja inaweza kutumika kununua, kuuza, au kufanya yote mawili.

Kwa akaunti za Individual Trader na Farmer/Producer, jaza jina la kwanza, jina la ukoo, barua pepe, namba ya simu, NIN ya Tanzania yenye tarakimu 20, nchi, mkoa, wilaya, anwani ya mtaa, na nenosiri lenye angalau herufi/tarakimu 8. Akaunti za Company hujaza maelezo ya kampuni, mwakilishi, mawasiliano, eneo na nenosiri. Jina lako la mtumiaji litatumwa kwa barua pepe.

Chagua akaunti ya **Individual Trader**, **Farmer/Producer**, au **Company**. Akaunti ya Individual Trader ni kwa mtu anayenunua na kuuza tena mazao na inahitaji leseni ya mfanyabiashara iliyoidhinishwa. Akaunti ya Farmer/Producer ni kwa mkulima anayeuza mazao aliyolima na haihitaji leseni kwa huduma za muuzaji. Akaunti ya Company husajili maelezo ya kampuni na inahitaji leseni ya biashara iliyoidhinishwa. Akaunti binafsi bado zinahitaji NIN. Aina zote za akaunti hutumia jina lilelile la mtumiaji na njia ileile ya kuingia.

Ingia kwa kutumia **jina la mtumiaji na nenosiri**—si anwani ya barua pepe. Ikiwa tayari una akaunti lakini hujaongeza NIN, tovuti itakuomba uiongeze kabla ya kuendelea. Tovuti hukagua tu kama NIN ina tarakimu 20; haihakiki namba hiyo kupitia NIDA. Wasimamizi pekee ndio wanaoweza kuiona.

## 2. Lipa usajili

Fungua sehemu ya usajili kwenye akaunti yako, chagua mpango unaopatikana, kisha chagua TSh au USD ikiwa USD imewezeshwa. Kagua njia za malipo na maelekezo ya ziada yanayoonyeshwa hapo, kisha lipa kiasi kilichoonyeshwa.

Wasilisha kumbukumbu ya muamala na risiti ya malipo katika PDF, JPEG au PNG. Risiti ya usajili isiwe kubwa kuliko **MB 4**. Usajili wako utaanza baada ya msimamizi kuthibitisha malipo. Muda wa usajili huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania, si kwa siku 30 zisizobadilika. Kwa mfano, mpango wa mwezi mmoja ukithibitishwa saa 10:00 tarehe 12 Desemba 2026 utaisha saa 10:00 tarehe 11 Januari 2027. Ikiwa bado una usajili unaoendelea, mpango mpya unaweza kupangwa kuanza baada ya muda huo kuisha.

Usajili unaoendelea unahitajika ili tangazo lako lililoidhinishwa au ombi lako la mnunuzi lionekane kwenye soko la umma.

## 3. Pata idhini ya kuuza

Akaunti za Individual Trader zinahitaji leseni ya mfanyabiashara iliyoidhinishwa, na akaunti za Company zinahitaji leseni ya biashara iliyoidhinishwa, kabla ya kutangaza mazao au kutuma ofa za faragha. Akaunti za Farmer/Producer hazihitaji leseni kwa huduma hizi za muuzaji. Usajili unaoendelea bado unahitajika pale inapohusika. Faili za leseni zinaweza kuwa PDF, JPEG au PNG, hadi **MB 10**. Subiri ukaguzi wa leseni:

- **Inasubiri:** inakaguliwa; huwezi kuibadilisha wakati ukaguzi unaendelea.
- **Imekataliwa:** fuata maelezo ya ukaguzi kisha itume tena.
- **Imeidhinishwa:** unaweza kutumia huduma za muuzaji.

Idhini ya leseni ni tofauti na idhini ya kila tangazo la mazao.

## 4. Tangaza mazao ya kuuza

Wasilisha maelezo ya mazao, kama vile jina la zao (kwa mfano mahindi au maharage), kiasi na kipimo (kilogramu au tani), aina ya mbegu (si lazima), daraja (si lazima), bei na eneo. Bei unayoingiza ni sehemu ya muuzaji; tovuti huongeza ada yake iliyowekwa, na mnunuzi huona jumla ya bei.

Picha kuu ya mazao inahitajika. Unaweza kuongeza hadi picha mbili zaidi. Cheti cha ubora si lazima; kinaweza kuwa PDF au JPEG, hadi **MB 10**.

Msimamizi lazima aidhinishe tangazo lako kabla halijaonekana sokoni. Pia unahitaji usajili unaoendelea ili tangazo lionekane hadharani. Angalia hali yake kwenye sehemu ya **Your submissions** kwenye akaunti yako.

## 5. Jibu na kamilisha mauzo

Mnunuzi akiagiza mazao yako, fungua **Orders and Cart → Selling** na ujibu ombi la kuthibitisha upatikanaji kabla ya muda wa mwisho unaoonyeshwa:

- Chagua **Available** ikiwa unaweza kuyatoa.
- Chagua **Unavailable** ikiwa huwezi. Tangazo hilo litafichwa kwenye soko la umma.
- Usipojibu kwa wakati, oda inaweza kufutwa na tangazo kuachiliwa.

Baada ya malipo ya mnunuzi kuthibitishwa, panga usafirishaji na uweke jina la kampuni ya usafirishaji pamoja na namba ya ufuatiliaji kwenye oda. Mnunuzi ataweza kufuatilia mzigo na kuthibitisha kuupokea.

Baada ya kupokea kuthibitishwa, Mazaomarket huonyesha hali ya malipo ya muuzaji. Malipo ya muuzaji hayatumiwi kiotomatiki na programu; fuatilia hali ya malipo na risiti inayoonyeshwa kwenye oda yako.

## 6. Nunua mazao yaliyotangazwa

Vinjari soko, ongeza mazao unayotaka kwenye kapu, kisha endelea kulipia. Weka jina lako, namba ya simu na anwani ya kupeleka mzigo. Kutuma kapu hutengeneza oda; wauzaji kisha huthibitisha upatikanaji wa bidhaa zao.

Lipa tu bidhaa ambazo wauzaji wamethibitisha kuwa zinapatikana. Bidhaa isiyopatikana—au ambayo muuzaji hajajibu kwa wakati—inaweza kufutwa na kuachiliwa. Angalia **Orders and Cart → Buying** kuona hali ya oda na muda wa mwisho wa kulipa.

Bidhaa inapokuwa tayari kulipiwa, fuata njia na maelekezo ya malipo yanayoonyeshwa kwenye tovuti. Wasilisha kumbukumbu ya muamala na uthibitisho wa malipo katika PDF, JPEG au PNG, hadi **MB 10**. Msimamizi lazima athibitishe malipo kabla muuzaji hajaombwa kutuma bidhaa.

Bidhaa ikifika, ikague kabla ya kuthibitisha kuwa umeipokea. Ikiwa kuna tatizo, liripoti kupitia oda **kabla** ya kuthibitisha kupokea. Baada ya kuthibitisha kupokea, hutaweza kuripoti tatizo la uwasilishaji kwa bidhaa hiyo.

## 7. Tuma au jibu ombi la mazao

Mnunuzi anaweza kutuma ombi linaloeleza mazao anayotafuta, likijumuisha maelezo kama kiasi, aina ya mbegu, daraja, eneo na bei anayopendekeza. Msimamizi lazima aidhinishe ombi kabla halijaonekana hadharani, na usajili unaoendelea unahitajika ili lionekane kwenye soko.

Muuzaji wa mazao aliyeidhinishwa anaweza kutuma ofa ya faragha. Kabla ya kuamua, kagua maelezo ya mazao, jumla ya bei na cheti chochote cha ubora kilichowekwa. Jumla ya mnunuzi inajumuisha ada ya Mazaomarket. Kukubali ofa kunamaanisha kukubali kununua kwa jumla ya bei iliyotolewa, lakini malipo hayakusanywi mara moja. Kamilisha malipo ya oda kwa kuweka maelezo ya anwani ndani ya muda wa **dakika 30** ambao mazao yamehifadhiwa, kisha fuata muda wa mwisho na hali ya malipo inayoonyeshwa kwenye oda zako.

## 8. Malipo na msaada

Njia za malipo, taarifa za akaunti, ada na muda wa mwisho vinaweza kubadilika; tumia maelekezo ya sasa yanayoonyeshwa kwenye tovuti. Programu huhifadhi taarifa za malipo na malipo ya wauzaji, lakini haihamishi wala kuhifadhi fedha kiotomatiki.

Kwa msaada kuhusu akaunti au oda, fungua sehemu ya usaidizi kupitia akaunti yako.$swahili$
)
on conflict (id) do nothing;
