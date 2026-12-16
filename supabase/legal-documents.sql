-- Apply supabase/marketplace-public-contact-privacy.sql as well to align public listing data with these disclosures.

alter table public.website_accounts
  add column if not exists terms_accepted_at timestamptz,
  add column if not exists terms_accepted_version timestamptz,
  add column if not exists privacy_security_accepted_at timestamptz,
  add column if not exists privacy_security_accepted_version timestamptz;

create table if not exists public.legal_document_content (
  id integer primary key check (id = 1),
  english_terms_content text not null,
  swahili_terms_content text not null,
  terms_updated_at timestamptz not null default now(),
  english_privacy_security_content text not null,
  swahili_privacy_security_content text not null,
  privacy_security_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  constraint legal_terms_english_required check (char_length(btrim(english_terms_content)) > 0),
  constraint legal_terms_swahili_required check (char_length(btrim(swahili_terms_content)) > 0),
  constraint legal_privacy_english_required check (char_length(btrim(english_privacy_security_content)) > 0),
  constraint legal_privacy_swahili_required check (char_length(btrim(swahili_privacy_security_content)) > 0),
  constraint legal_terms_english_size check (char_length(english_terms_content) <= 30000),
  constraint legal_terms_swahili_size check (char_length(swahili_terms_content) <= 30000),
  constraint legal_privacy_english_size check (char_length(english_privacy_security_content) <= 30000),
  constraint legal_privacy_swahili_size check (char_length(swahili_privacy_security_content) <= 30000)
);

alter table public.legal_document_content enable row level security;
revoke all on public.legal_document_content from public, anon, authenticated;
grant all on public.legal_document_content to service_role;

insert into public.legal_document_content (
  id,
  english_terms_content,
  swahili_terms_content,
  english_privacy_security_content,
  swahili_privacy_security_content
)
values (
  1,
  $terms_en$# Terms and Conditions

These Terms and Conditions explain the rules for using Mazaomarket, a marketplace website for discovering agricultural produce and connecting buyers and sellers. Read them together with the Privacy and Security page. By creating an account, checking the acceptance box, or using an account or marketplace feature, you agree to these terms. If you do not agree, do not create an account or use account-only features.

## 1. What Mazaomarket does

Mazaomarket provides online tools for users to create accounts, publish eligible produce listings and buyer requests, discover those posts, and connect with other marketplace users. The marketplace's current trading flow is based on direct contact between users. Buyers and sellers discuss and arrange any direct purchase with one another; the website does not provide a new marketplace checkout or private-offer purchase in this flow.

Mazaomarket is not the grower, seller, buyer, transporter, insurer, bank, payment processor, escrow agent, or guarantor for a direct trade between users. A public post, account badge, moderation decision, or contact display does not mean that Mazaomarket has independently verified a user's identity, authority, product ownership, stock, quality, safety, legality, price, or ability to perform.

Some marketplace orders created through an earlier platform checkout may remain visible in user accounts and may still need to be completed or resolved using the instructions and status shown for that order. These older records are not a new direct-contact trade and are not cancelled simply because current marketplace activity uses direct contact.

## 2. Eligibility and authority

You must be legally able to enter into an agreement under the laws that apply to you. Information you provide must be accurate, current, and not misleading. If you register for a company, you confirm that you are authorized to provide its information and act for it on Mazaomarket.

Available account types are Individual Trader, Farmer/Producer, and Company. One account may be used for buying, selling, or both, subject to the applicable account, licence, subscription, and marketplace requirements.

## 3. Account registration and security

Provide the information requested for your account type and keep it current. Personal accounts request a name, sex selection, email, phone number, delivery/location address, and a 20-digit Tanzania NIDA National Identification Number (NIN). Company accounts request the company name, TIN or BRELA registration number, representative name, contact details, and address. The website checks the NIN format; it does not verify the number with NIDA. The Privacy and Security page explains who can access that information.

Choose a password of at least eight characters, keep it confidential, and do not let another person use your account. Your Mazaomarket username is sent to the email address provided. You are responsible for activity carried out through your account unless applicable law says otherwise. Tell Mazaomarket through account support promptly if you suspect unauthorized access, loss of a device, or misuse of your account.

Do not create duplicate, deceptive, or unauthorized accounts, impersonate another person or business, or provide another person's identity information without lawful authority and permission.

## 4. Subscriptions and access

Subscription plans, durations, currencies, prices, payment methods, and instructions are displayed on the website and may change. Follow the instructions shown when you submit a subscription request. The current subscription process asks for a transaction reference and a PDF, JPEG, or PNG payment receipt; an administrator reviews and confirms the payment before the subscription becomes active. A receipt is limited to 4 MB.

An active subscription is required for an approved listing or buyer request to be published on the public market. Direct marketplace contact information is available only to eligible signed-in users with an active subscription; the account that owns the post must also meet the active-subscription requirement. Contact display is limited to approved, active marketplace posts and the market's published opening schedule. A subscription gives access to the stated service for its stated period; it does not guarantee views, responses, a sale, a purchase, or profit.

Subscriptions use calendar-month periods in Tanzania time rather than a fixed 30-day count. The account displays the applicable start and expiry times. A subscription does not renew automatically through the website. A later plan may be scheduled to begin after an existing active plan expires. Any request about a subscription payment or eligibility should be sent through account support.

## 5. Produce listings and buyer requests

Sellers must provide truthful, complete information about the produce they are offering, including the produce name, quantity and unit, applicable variety or grade, price and currency, location, availability, dispatch estimate, and any photos or other details they choose to publish. A seller must not advertise produce they do not have authority to offer or knowingly misstate quantity, quality, origin, price, or availability.

Buyers must describe requested produce, quantity, location, quality or variety requirements, and any stated price or offer accurately. Posts can include information visible to other users and may be reviewed by Mazaomarket before publication. Submission, moderation, or display does not certify the post or guarantee a match.

Seller listings may include a main produce photo and up to two additional photos. A quality certificate may be submitted where the form offers it. Individual Trader and Company accounts must meet the applicable approved trader or business licence requirement before using seller features; Farmer/Producer accounts do not require that seller licence for those features. Account, subscription, market-hours, and post-approval requirements still apply.

Public posts can show the produce or request details, price or buyer-stated offer, location, account type, and supplied images or descriptions. Do not put passwords, NINs, financial account numbers, private addresses, or other sensitive personal information in public post fields or images.

A buyer request asks for the buyer's name, location, email address, and phone number. You can use the details saved to your account or enter different details for that request. The request location and produce requirements may be shown on the public request card; the request's email and phone are not shown on that public card. The separate contact feature uses the account holder's registered name and phone as described below.

You remain responsible for your posts. Remove or update a post promptly when it is inaccurate, no longer available, fulfilled, or no longer wanted. Mazaomarket may review, decline, hide, suspend, or remove posts that appear inaccurate, unsafe, unlawful, abusive, or inconsistent with these terms or marketplace rules.

## 6. Direct contact and trades between users

For an eligible approved post, the website may display the account holder's name (or company name) and registered phone number to other signed-in users with an active subscription while the post and market are eligible for display. The contact display does not disclose the account holder's email address or street delivery address through that contact feature. Public post details such as a stated location remain visible as described above.

Use another user's contact details only to discuss the relevant produce or request. Do not use them for spam, harassment, unsolicited marketing, identity searches, resale, or unrelated contact. Respect any request to stop contacting someone.

Before making a direct trade, independently confirm the other party's identity and authority, the produce and quantity, quality and inspection arrangements, location, total price and currency, transport, delivery date, payment method, receipt, and what happens if either party cannot perform. Agree directly with the other party on payment and delivery arrangements. Mazaomarket does not collect or hold payment for these direct trades, add a marketplace transaction fee to the direct-contact price shown, transfer funds, deliver produce, or decide private trade disputes.

Do not send payment to someone solely because a post or phone number appears on Mazaomarket. Use care with advance payments, changed account details, receipts, and requests to pay through unusual methods. A contact feature is not a guarantee of trust or safe performance.

## 7. Subscriptions, payments, and older orders

Subscription payments are separate from direct trades between buyers and sellers. The website records the subscription request, payment reference, uploaded receipt, and review result. Administrators may request clarification or reject a submission when they cannot confirm it. Use only the payment instructions currently displayed for that subscription.

For older platform orders that remain open, use the order panel's current instructions and deadlines. Do not assume that a direct contact with a user changes an existing order's payment, delivery, dispute, refund, or payout status. Contact support if an existing order appears incorrect or cannot be completed.

## 8. Prohibited conduct

You must not:

- break any law, infringe another person's rights, or offer unlawful, stolen, unsafe, or misrepresented goods;
- submit fraudulent identity, licence, subscription, payment, product, or delivery information;
- post content that is deceptive, threatening, discriminatory, harassing, defamatory, or designed to harm another user;
- misuse, scrape, probe, disrupt, or attempt to bypass account, subscription, moderation, or contact-access controls;
- upload malware, harmful code, or files that you are not permitted to share;
- collect, publish, or use another person's personal information outside the purpose for which it was provided;
- use Mazaomarket to send unsolicited promotions or to arrange activity prohibited by law.

## 9. Your content and permissions

You retain rights you hold in the text, photos, documents, and other content you submit. You give Mazaomarket a non-exclusive, worldwide, royalty-free permission to host, store, reproduce, resize or format, and display that content as needed to operate, moderate, secure, and promote the marketplace features you use. This permission ends when the content is deleted from active use, except for copies retained in backups or records where needed for legitimate operational, legal, or security purposes.

You confirm that you own or have permission to submit and display the content, that it does not violate another person's rights, and that it does not contain personal or confidential information that should not be published. You can ask support about a post or file you cannot remove yourself.

## 10. Reviews, account actions, and availability

Mazaomarket may review accounts, licences, posts, certificates, subscription receipts, and reports to operate the service and enforce these terms. A review or approval is not an independent guarantee of the underlying user, product, document, or trade.

Mazaomarket may restrict access, pause a post, suspend an account, or remove content where reasonably needed for safety, suspected fraud, legal compliance, security, inaccurate information, unpaid or unconfirmed subscription access, or a breach of these terms. Where practical, the user will be given a reason and a way to contact support. Some restrictions may be immediate where delay could create harm or legal risk.

The website, market hours, features, and third-party services may be unavailable, delayed, changed, or discontinued. Mazaomarket does not guarantee continuous or error-free access.

## 11. Responsibility and limitation

You are responsible for your account information, posts, communications, decisions, and direct agreements with other users. To the extent permitted by applicable law, Mazaomarket is not responsible for a user's failure to deliver, pay, disclose a defect, honour a direct agreement, or accurately describe produce, or for loss caused by another user's conduct or an event outside Mazaomarket's reasonable control.

The website is provided as available. Mazaomarket does not promise that posts are accurate, that a user or product is genuine, or that a buyer and seller will agree or complete a trade. Nothing in these terms removes a right, remedy, or responsibility that cannot lawfully be excluded or limited.

## 12. Changes, law, and contact

Mazaomarket may update these terms to reflect changes to the service, operations, or applicable requirements. The current version and its last-updated date are published on this page. Material changes will be brought to users' attention through the website where appropriate. Continued use after an update is subject to applicable law and any acceptance process presented to you.

These terms are governed by the laws applicable in the United Republic of Tanzania, subject to mandatory rights and protections that apply to you. If a provision cannot be enforced, the remaining provisions continue to apply to the extent allowed by law.

For questions about these terms, your account, a post, or a subscription, sign in and use **Help / Contact support**. For a direct trade, first contact the other buyer or seller using the contact details they have chosen to make available.$terms_en$,
  $terms_sw$# Sheria na Masharti

Sheria na Masharti haya yanaeleza kanuni za kutumia Mazaomarket, tovuti ya soko la kutafuta mazao ya kilimo na kuwaunganisha wanunuzi na wauzaji. Yasomwe pamoja na ukurasa wa Faragha na Usalama. Kwa kufungua akaunti, kuweka tiki ya kukubali masharti, au kutumia akaunti au huduma za soko, unakubali masharti haya. Ikiwa hukubaliani nayo, usifungue akaunti wala kutumia huduma zinazohitaji akaunti.

## 1. Mazaomarket hufanya nini

Mazaomarket hutoa zana za mtandaoni zinazowawezesha watumiaji kufungua akaunti, kuchapisha matangazo ya mazao na maombi ya wanunuzi yanayokubalika, kuyatafuta matangazo hayo, na kuwasiliana na watumiaji wengine wa soko. Mfumo wa sasa wa biashara sokoni unategemea mawasiliano ya moja kwa moja. Wanunuzi na wauzaji hujadili na kupanga ununuzi wowote wa moja kwa moja wao wenyewe; tovuti haitoi hatua mpya ya kulipia oda sokoni wala ununuzi kupitia ofa ya faragha katika mfumo huu.

Mazaomarket si mkulima, muuzaji, mnunuzi, msafirishaji, bima, benki, mchakataji wa malipo, mdhamini wa fedha, wala mdhamini wa biashara ya moja kwa moja kati ya watumiaji. Tangazo, beji ya aina ya akaunti, uamuzi wa ukaguzi, au kuonyesha mawasiliano hakumaanishi kwamba Mazaomarket imehakiki kwa kujitegemea utambulisho wa mtumiaji, mamlaka yake, umiliki wa mazao, kiasi cha hisa, ubora, usalama, uhalali, bei, au uwezo wa kutekeleza makubaliano.

Baadhi ya oda za sokoni zilizotengenezwa kupitia mfumo wa zamani wa kulipia zinaweza kuendelea kuonekana kwenye akaunti na huenda zikahitaji kukamilishwa au kutatuliwa kwa kufuata maelekezo na hali inayoonyeshwa kwenye oda husika. Rekodi hizo za zamani si biashara mpya ya mawasiliano ya moja kwa moja, na hazifutwi kwa sababu tu shughuli mpya sokoni zinatumia mawasiliano ya moja kwa moja.

## 2. Ustahiki na mamlaka

Ni lazima uwe na uwezo wa kisheria wa kuingia makubaliano chini ya sheria zinazokuhusu. Taarifa unazowasilisha lazima ziwe sahihi, za sasa na zisizopotosha. Ukifungua akaunti kwa niaba ya kampuni, unathibitisha kuwa umeidhinishwa kutoa taarifa zake na kuiwakilisha kwenye Mazaomarket.

Aina za akaunti zinazopatikana ni Individual Trader, Farmer/Producer na Company. Akaunti moja inaweza kutumika kununua, kuuza au kufanya yote mawili, kwa kuzingatia mahitaji ya akaunti, leseni, usajili na soko yanayotumika.

## 3. Usajili na usalama wa akaunti

Toa taarifa zinazoombwa kwa aina ya akaunti yako na uzisasisha zinapobadilika. Akaunti binafsi huomba jina, chaguo la jinsia, barua pepe, namba ya simu, anwani ya eneo, na Namba ya Utambulisho wa Taifa (NIN) ya NIDA Tanzania yenye tarakimu 20. Akaunti za kampuni huomba jina la kampuni, namba ya TIN au usajili wa BRELA, jina la mwakilishi, mawasiliano na anwani. Tovuti hukagua muundo wa NIN; haihakiki namba hiyo kupitia NIDA. Ukurasa wa Faragha na Usalama unaeleza nani anayeweza kuifikia taarifa hiyo.

Chagua nenosiri lenye angalau herufi/tarakimu nane, lihifadhi kwa siri na usiruhusu mtu mwingine kutumia akaunti yako. Jina lako la mtumiaji la Mazaomarket hutumwa kwenye barua pepe uliyotoa. Unawajibika kwa shughuli zinazofanywa kupitia akaunti yako isipokuwa sheria inayotumika ielekeze vinginevyo. Ijulishe Mazaomarket kupitia sehemu ya msaada wa akaunti mara moja ukishuku kuingia bila ruhusa, kupotea kwa kifaa, au matumizi mabaya ya akaunti.

Usifungue akaunti nyingi, za udanganyifu au zisizoidhinishwa; usijifanye kuwa mtu au biashara nyingine; wala kutoa taarifa za utambulisho wa mtu mwingine bila mamlaka na ruhusa halali.

## 4. Usajili na upatikanaji wa huduma

Mipango ya usajili, muda, sarafu, bei, njia za malipo na maelekezo huonyeshwa kwenye tovuti na vinaweza kubadilika. Fuata maelekezo yanayoonyeshwa unapowasilisha ombi la usajili. Mchakato wa sasa wa usajili huomba kumbukumbu ya muamala na risiti ya malipo ya PDF, JPEG au PNG; msimamizi hukagua na kuthibitisha malipo kabla usajili haujaanza. Risiti isiwe kubwa kuliko MB 4.

Usajili unaoendelea unahitajika ili tangazo lililoidhinishwa au ombi la mnunuzi lichapishwe kwenye soko la umma. Taarifa za mawasiliano ya moja kwa moja sokoni zinapatikana tu kwa watumiaji walioingia kwenye akaunti na wenye usajili unaoendelea; akaunti inayomiliki tangazo pia lazima iwe na usajili unaoendelea. Mawasiliano huonyeshwa tu kwa matangazo yaliyoidhinishwa, yaliyo hai na yanayostahiki kuonyeshwa kulingana na ratiba ya soko. Usajili hutoa huduma iliyotajwa kwa kipindi chake; hauhakikishi kutazamwa, majibu, mauzo, manunuzi au faida.

Usajili huhesabiwa kwa miezi ya kalenda kwa saa za Tanzania badala ya siku 30 zisizobadilika. Akaunti huonyesha muda husika wa kuanza na kuisha. Usajili haujiongezi upya kiotomatiki kupitia tovuti. Mpango unaofuata unaweza kupangwa kuanza baada ya usajili uliopo kuisha. Tuma ombi lolote kuhusu malipo au ustahiki wa usajili kupitia msaada wa akaunti.

## 5. Matangazo ya mazao na maombi ya wanunuzi

Wauzaji lazima watoe taarifa za kweli na kamili kuhusu mazao wanayouza, ikiwemo jina la zao, kiasi na kipimo, aina au daraja linalohusika, bei na sarafu, eneo, upatikanaji, makadirio ya muda wa kupeleka, na picha au maelezo mengine wanayochagua kuchapisha. Muuzaji haruhusiwi kutangaza mazao ambayo hana mamlaka ya kuuza au kupotosha kwa kujua kuhusu kiasi, ubora, asili, bei au upatikanaji.

Wanunuzi lazima waeleze kwa usahihi mazao, kiasi, eneo, mahitaji ya ubora au aina, pamoja na bei au ofa yoyote wanayotaja. Matangazo yanaweza kujumuisha taarifa zitakazoonekana kwa watumiaji wengine na yanaweza kukaguliwa na Mazaomarket kabla ya kuchapishwa. Kuwasilisha, kukagua au kuonyesha tangazo hakuthibitishi maelezo yake wala hakuhakikishi kupatikana kwa bidhaa inayolingana.

Tangazo la muuzaji linaweza kuwa na picha kuu ya mazao na hadi picha mbili za ziada. Cheti cha ubora kinaweza kuwasilishwa pale fomu inapotoa chaguo hilo. Akaunti za Individual Trader na Company lazima zitimize sharti husika la leseni ya mfanyabiashara au biashara iliyoidhinishwa kabla ya kutumia huduma za muuzaji; akaunti za Farmer/Producer hazihitaji leseni hiyo kwa huduma hizo. Mahitaji ya akaunti, usajili, saa za soko na idhini ya tangazo bado yanatumika.

Matangazo ya umma yanaweza kuonyesha maelezo ya zao au ombi, bei au ofa iliyotajwa na mnunuzi, eneo, aina ya akaunti, picha na maelezo yaliyowasilishwa. Usiweke nenosiri, NIN, namba za akaunti za fedha, anwani ya siri, au taarifa nyingine nyeti za mtu kwenye sehemu za tangazo la umma au kwenye picha.

Ombi la mnunuzi huomba jina la mnunuzi, eneo, barua pepe na namba ya simu. Unaweza kutumia taarifa zilizohifadhiwa kwenye akaunti yako au kuingiza taarifa tofauti kwa ombi hilo. Eneo na mahitaji ya mazao ya ombi yanaweza kuonyeshwa kwenye kadi ya ombi la umma; barua pepe na simu iliyowasilishwa kwenye ombi hazionyeshwi kwenye kadi hiyo. Kipengele tofauti cha mawasiliano hutumia jina na simu zilizosajiliwa kwenye akaunti kama ilivyoelezwa hapa chini.

Unabaki kuwajibika kwa matangazo yako. Ondoa au sasisha tangazo mara moja likiwa si sahihi tena, bidhaa haipatikani, ombi limetimizwa au huhitaji tena. Mazaomarket inaweza kukagua, kukataa, kuficha, kusimamisha au kuondoa tangazo linaloonekana si sahihi, si salama, ni kinyume cha sheria, lina unyanyasaji au linakiuka masharti haya au kanuni za soko.

## 6. Mawasiliano ya moja kwa moja na biashara kati ya watumiaji

Kwa tangazo linalostahiki na lililoidhinishwa, tovuti inaweza kuonyesha jina la mwenye akaunti (au jina la kampuni) na namba ya simu iliyosajiliwa kwa watumiaji wengine walioingia kwenye akaunti na wenye usajili unaoendelea, wakati tangazo na soko vinastahiki kuonyeshwa. Kipengele cha mawasiliano hakionyeshi anwani ya barua pepe wala anwani ya mtaa ya mwenye akaunti. Maelezo ya tangazo la umma kama eneo lililotajwa huendelea kuonekana kama ilivyoelezwa hapo juu.

Tumia mawasiliano ya mtumiaji mwingine kujadili zao au ombi husika pekee. Usiyatumie kwa barua taka, unyanyasaji, matangazo yasiyoombwa, kutafuta utambulisho, kuyauza tena, au mawasiliano yasiyohusiana. Heshimu ombi lolote la kuacha kuwasiliana na mtu.

Kabla ya kufanya biashara ya moja kwa moja, hakiki mwenyewe utambulisho na mamlaka ya upande mwingine, mazao na kiasi, ukaguzi na mpangilio wa ubora, eneo, bei ya jumla na sarafu, usafirishaji, tarehe ya kuwasilisha, njia ya malipo, risiti, na hatua zitakazochukuliwa ikiwa upande wowote hautatekeleza. Kubaliana moja kwa moja na upande mwingine kuhusu malipo na uwasilishaji. Mazaomarket haikusanyi wala kuhifadhi malipo ya biashara hizi za moja kwa moja, haiongezi ada ya muamala ya soko kwenye bei ya mawasiliano ya moja kwa moja inayoonyeshwa, haihamishi fedha, haipeleki mazao, wala haiamui migogoro ya biashara binafsi.

Usimtumie mtu malipo kwa sababu tu tangazo au namba ya simu inaonekana Mazaomarket. Kuwa mwangalifu na malipo ya awali, mabadiliko ya maelezo ya akaunti, risiti na maombi ya kutumia njia zisizo za kawaida. Kipengele cha mawasiliano si dhamana ya uaminifu au utendaji salama.

## 7. Usajili, malipo na oda za awali

Malipo ya usajili ni tofauti na biashara za moja kwa moja kati ya wanunuzi na wauzaji. Tovuti huhifadhi ombi la usajili, kumbukumbu ya malipo, risiti iliyopakiwa na matokeo ya ukaguzi. Wasimamizi wanaweza kuomba maelezo zaidi au kukataa ombi ikiwa hawawezi kuthibitisha malipo. Tumia tu maelekezo ya malipo yanayoonyeshwa kwa usajili husika.

Kwa oda za zamani za jukwaa ambazo bado ziko wazi, tumia maelekezo na muda wa mwisho unaoonyeshwa kwenye paneli ya oda. Usidhani kwamba mawasiliano ya moja kwa moja na mtumiaji yanabadilisha hali ya malipo, uwasilishaji, mgogoro, marejesho au malipo ya muuzaji kwenye oda iliyopo. Wasiliana na msaada ikiwa oda ya zamani inaonekana si sahihi au haiwezi kukamilishwa.

## 8. Tabia zisizoruhusiwa

Huruhusiwi:

- kukiuka sheria, haki za mtu mwingine, au kutoa bidhaa zisizo halali, zilizoibwa, zisizo salama au zilizowasilishwa kwa maelezo ya kupotosha;
- kuwasilisha taarifa za utambulisho, leseni, usajili, malipo, bidhaa au uwasilishaji za udanganyifu;
- kuchapisha maudhui ya kupotosha, ya vitisho, ya ubaguzi, ya unyanyasaji, ya kashfa au yaliyokusudiwa kumdhuru mtumiaji mwingine;
- kutumia vibaya, kukusanya kwa wingi, kuchunguza, kuvuruga au kukwepa vidhibiti vya akaunti, usajili, ukaguzi au upatikanaji wa mawasiliano;
- kupakia programu hasidi, msimbo hatari au faili ambazo huna ruhusa ya kushiriki;
- kukusanya, kuchapisha au kutumia taarifa binafsi za mtu mwingine nje ya kusudi alilozitoa;
- kutumia Mazaomarket kutuma matangazo yasiyoombwa au kupanga shughuli iliyopigwa marufuku na sheria.

## 9. Maudhui yako na ruhusa

Unabaki na haki ulizonazo kwenye maandishi, picha, nyaraka na maudhui mengine unayowasilisha. Unaipa Mazaomarket ruhusa isiyo ya kipekee, ya kimataifa na isiyohitaji mrabaha ya kupokea, kuhifadhi, kunakili, kubadilisha ukubwa au umbizo, na kuonyesha maudhui hayo kwa kiwango kinachohitajika kuendesha, kukagua, kulinda na kutangaza huduma za soko unazotumia. Ruhusa hii huisha maudhui yanapoondolewa kwenye matumizi hai, isipokuwa nakala zinazohifadhiwa kwenye chelezo au rekodi pale zinapohitajika kwa shughuli halali, sheria au usalama.

Unathibitisha kuwa unamiliki au una ruhusa ya kuwasilisha na kuonyesha maudhui hayo, hayakiuki haki za mtu mwingine, na hayana taarifa binafsi au za siri ambazo hazipaswi kuchapishwa. Wasiliana na msaada kuhusu tangazo au faili ambalo huwezi kuliondoa mwenyewe.

## 10. Ukaguzi, hatua za akaunti na upatikanaji

Mazaomarket inaweza kukagua akaunti, leseni, matangazo, vyeti, risiti za usajili na taarifa za matatizo ili kuendesha huduma na kutekeleza masharti haya. Ukaguzi au idhini si dhamana huru ya mtumiaji, bidhaa, nyaraka au biashara husika.

Mazaomarket inaweza kuzuia ufikiaji, kusimamisha tangazo, kusimamisha akaunti au kuondoa maudhui pale inapohitajika kwa usalama, udanganyifu unaoshukiwa, uzingatiaji wa sheria, usalama wa taarifa, maelezo yasiyo sahihi, kutothibitishwa kwa usajili au ukiukaji wa masharti haya. Ikiwezekana, mtumiaji atapewa sababu na njia ya kuwasiliana na msaada. Baadhi ya vizuizi vinaweza kutekelezwa mara moja ikiwa kuchelewa kunaweza kusababisha madhara au hatari ya kisheria.

Tovuti, saa za soko, huduma na huduma za kampuni nyingine zinaweza kutopatikana, kuchelewa, kubadilishwa au kusitishwa. Mazaomarket haihakikishi ufikiaji usiokatizwa au usio na hitilafu.

## 11. Wajibu na ukomo wa dhima

Unawajibika kwa taarifa za akaunti yako, matangazo, mawasiliano, maamuzi na makubaliano ya moja kwa moja na watumiaji wengine. Kwa kiwango kinachoruhusiwa na sheria inayotumika, Mazaomarket haiwajibiki kwa mtumiaji kushindwa kupeleka bidhaa, kulipa, kufichua kasoro, kutekeleza makubaliano ya moja kwa moja au kueleza mazao kwa usahihi, wala kwa hasara inayotokana na tabia ya mtumiaji mwingine au tukio lisilo chini ya uwezo wa kawaida wa Mazaomarket.

Tovuti hutolewa kulingana na upatikanaji wake. Mazaomarket haihakikishi kuwa matangazo ni sahihi, mtumiaji au bidhaa ni halisi, au mnunuzi na muuzaji watakubaliana au kukamilisha biashara. Hakuna sehemu ya masharti haya inayoondoa haki, suluhisho au wajibu ambao hauwezi kuondolewa au kupunguzwa kisheria.

## 12. Mabadiliko, sheria na mawasiliano

Mazaomarket inaweza kusasisha masharti haya ili kuakisi mabadiliko ya huduma, shughuli au mahitaji ya kisheria. Toleo la sasa na tarehe ya mwisho ya kusasishwa huchapishwa kwenye ukurasa huu. Pale inapofaa, mabadiliko makubwa yatajulishwa kwa watumiaji kupitia tovuti. Matumizi yanayoendelea baada ya sasisho yatazingatia sheria inayotumika na utaratibu wowote wa kukubali utakaoonyeshwa.

Masharti haya yanasimamiwa na sheria zinazotumika katika Jamhuri ya Muungano wa Tanzania, kwa kuzingatia haki na ulinzi wa lazima unaokuhusu. Ikiwa kipengele hakiwezi kutekelezwa, vipengele vilivyosalia vitaendelea kutumika kwa kiwango kinachoruhusiwa na sheria.

Kwa maswali kuhusu masharti haya, akaunti, tangazo au usajili, ingia na utumie **Help / Contact support**. Kwa biashara ya moja kwa moja, wasiliana kwanza na mnunuzi au muuzaji mwingine kupitia mawasiliano aliyochagua kutoa.$terms_sw$,
  $privacy_en$# Privacy and Security

This Privacy and Security notice describes the personal information Mazaomarket handles, why it is used, when it may be visible to others, and the safeguards and choices available to users. It should be read with the Terms and Conditions. Mazaomarket operates an agricultural produce marketplace and provides account, subscription, public-post, direct-contact, and support features.

## 1. Information we collect

The information collected depends on how you use the website. It can include:

- **Account and identity details:** account type, name, optional middle name, sex selection, email address, phone number, username, password credential, country, region, district, and street or business address. Individual Trader and Farmer/Producer registration requests a 20-digit Tanzania NIDA NIN. Company registration requests the company name, TIN or BRELA registration number, and representative name.
- **Listings and buyer requests:** produce names, quantity and unit, variety, grade, other details, price or buyer-stated offer, currency, location, availability, delivery estimate, and photos or certificates you upload. A buyer request collects a buyer name, location, email address, and phone number. You may prefill these from your account or enter different details for that request.
- **Licence and verification material:** trader or business licence files and related review status or notes. Farmer/Producer accounts do not need a seller licence for the seller features described in the Terms.
- **Subscription information:** selected plan and currency, amount, payment reference, uploaded payment receipt, confirmation or rejection status, review note, and subscription dates.
- **Payout information:** where payout details are saved for an account, provider, method type, account holder name, account number, reference number, and which method is primary. Do not put bank or mobile-money details in public posts.
- **Support communications:** support category, subject, messages, replies, timestamps, unread or status information, and PDF or image attachments you choose to send.
- **Older platform-order records:** for orders created through an earlier platform checkout, information may include buyer contact and delivery details, seller and produce details, payment references and proof, carrier and tracking information, delivery confirmation, dispute or refund details, payout references, and order messages or status history.
- **Basic browser data:** the website uses browser session storage for account session information and browser storage for preferences such as language. Your browser and service providers may also create technical and security logs needed to operate and protect the service.

Mazaomarket does not receive your account password in readable form after it has been stored. Website account passwords are stored as salted password hashes. For personal accounts, the website checks that a submitted NIN has the required 20-digit format; it does not verify the number with NIDA. NIN access is restricted to administrators.

## 2. How we use information

We use information to:

- create, secure, authenticate, maintain, and support accounts;
- send the account username and service-related messages to the email address provided;
- receive and review account, licence, listing, buyer-request, and subscription submissions;
- display eligible public posts and facilitate direct contact between marketplace users;
- administer subscriptions, verify subscription payments, and maintain related records;
- operate support conversations, investigate reports, address misuse, and respond to requests;
- protect the website, users, and services, enforce the Terms, and meet legal obligations;
- maintain and reconcile older platform-order records that remain open or are needed for support, accounting, or dispute handling.

The website's current subscription process records a payment reference and receipt and requires administrative confirmation. Direct trades arranged by users are not paid through a new marketplace checkout in the current marketplace flow. Payment instructions and any third-party payment service used by you are subject to that provider's own privacy terms.

## 3. What other users can see

Approved public listings and buyer requests can be seen by visitors while the market is open. Depending on the post, public information can include produce or request details, quantity, variety or grade, location, price or buyer-stated offer, account type, and images or descriptions submitted by the user. Do not include information in a post that you intend to keep private.

The public buyer-request card shows the request details and its stated location, but not the request's submitted email address or phone number. The submitted buyer name, location, email, and phone are retained with the request. If you choose account details, the saved account values are copied into that request; if you enter different details, those alternatives are stored for that request. The separate gated contact feature displays the registered account name and phone, not the request's manually entered contact fields.

For eligible active posts, the marketplace can display the account holder's name or company name and registered phone number to signed-in users with active subscriptions. This contact display applies only while the post is approved and active, both the viewing account and the account that owns the post have active subscriptions, and the market is open. The contact feature provides the name and phone number; it does not provide the account email address or street delivery address. Contact details shared with another user may be copied, saved, or used outside the website; use care before contacting or responding to another user.

Your profile, submissions, subscription status, licence documents, NIN, payment receipts, support messages, and payout account numbers are not intended to be public marketplace content. Access to these records is limited to the account owner and authorized administrators or staff who need access to perform their assigned work. A staff role does not automatically grant access to every kind of information.

## 4. When information may be shared

Information may be processed or shared:

- with other marketplace users as described above, or when you choose to contact them directly;
- with service providers that help operate the website, database, authentication, file storage, email delivery, security, and technical infrastructure;
- with payment providers or financial institutions when you make a payment outside the website using their instructions or services; those providers handle information under their own terms;
- with administrators or appropriately authorized staff for account support, licence and post review, subscription payment confirmation, safety, and service operations;
- where needed to investigate fraud or security incidents, enforce our terms, protect people or rights, comply with law, or respond to a valid legal request;
- as part of a business transfer or reorganization, subject to applicable privacy requirements.

The application uses Supabase services for database and file-storage operations and a configured Gmail email service to send account emails. Providers may process information in locations where they or their infrastructure operate. We require appropriate handling for the services they provide, but their own terms and privacy notices may also apply.

## 5. Files, payment records, and direct trades

Files are used for the purpose for which you submit them, such as a produce image, licence review, quality information, subscription payment receipt, support request, or an older order record. Only submit files you are authorized to share, and avoid including unrelated personal information.

Mazaomarket records subscription payment references and receipts for administrative review. The current direct-contact trade flow does not collect payment for a buyer's direct purchase of produce. Buyers and sellers arrange payment, delivery, inspection, and any private trade dispute with one another. Once you share details directly with another user or a separate payment provider, Mazaomarket cannot control that recipient's independent handling of the information.

## 6. Retention and deletion

We keep information for as long as reasonably needed to provide the account and marketplace services, manage subscriptions and support, maintain security, address disputes or suspected misuse, and meet applicable legal, accounting, and record-keeping requirements. Different records may need to be kept for different periods. The website does not promise a fixed deletion period for every record.

You may contact support to ask about access, correction, or deletion of your account information. We will assess the request under applicable law and may need to keep some information where it is necessary for an existing subscription, older order, dispute, security investigation, legal obligation, or legitimate record. Removing a post or hiding a support conversation from your view may not remove records that must be retained for those purposes or copies held in backups.

## 7. Your choices and privacy rights

Keep your account and post information accurate. You can edit or remove eligible posts through the account tools where those actions are available. You can choose not to publish optional details, but required account or submission fields may be necessary to create an account or use a feature.

Subject to applicable law, you may request access to, correction of, or deletion of personal information, ask questions about its use, or raise a concern about how it has been handled. Contact support from your account and describe the request. We may need to verify your identity before acting. A request may be limited where information must be retained or where responding would affect another person's rights.

## 8. Security

Mazaomarket uses reasonable technical and organizational safeguards appropriate to the service. These include server-side handling of account operations, salted password hashing, signed and time-limited access for certain private files, role-based access for administrative work, and restricted access to sensitive account information. No website, storage system, email service, or internet transmission can be guaranteed completely secure.

You can help protect your information by using a unique password, keeping it private, signing out on shared devices, using trusted devices and networks, checking contact and payment details independently, and avoiding sensitive information in public posts or messages. Contact support promptly if you believe your account, password, contact details, payment receipt, or uploaded file has been exposed or used without permission.

## 9. Children and other people's information

Do not submit another person's personal information unless you have a lawful reason and permission to do so. If you provide a representative's, employee's, or contact person's information for a company or transaction, tell them that you have shared it and direct them to this notice.

If you believe information about a child has been submitted to the website without appropriate authority, contact support so it can be reviewed. Do not post a child's identity, contact, or location details.

## 10. Changes and contact

We may update this notice when the service, information handling, safeguards, or applicable requirements change. The latest version and its last-updated date appear on this page. Material changes will be brought to users' attention where appropriate.

For a privacy request, a security concern, or a question about this notice, sign in and use **Help / Contact support**. For an immediate account-security concern, include enough information for the support team to identify the affected account, but do not send your password or full payment credentials.$privacy_en$,
  $privacy_sw$# Faragha na Usalama

Taarifa hii ya Faragha na Usalama inaeleza taarifa binafsi ambazo Mazaomarket hushughulikia, sababu za kuzitumia, wakati zinaweza kuonekana kwa wengine, pamoja na hatua za usalama na chaguo zinazopatikana kwa watumiaji. Isomwe pamoja na Sheria na Masharti. Mazaomarket huendesha soko la mazao ya kilimo na kutoa huduma za akaunti, usajili, matangazo ya umma, mawasiliano ya moja kwa moja na msaada.

## 1. Taarifa tunazokusanya

Taarifa zinazokusanywa hutegemea jinsi unavyotumia tovuti. Zinaweza kujumuisha:

- **Taarifa za akaunti na utambulisho:** aina ya akaunti, jina, jina la kati kwa hiari, chaguo la jinsia, barua pepe, namba ya simu, jina la mtumiaji, taarifa ya nenosiri, nchi, mkoa, wilaya na anwani ya mtaa au biashara. Usajili wa Individual Trader na Farmer/Producer huomba NIN ya NIDA Tanzania yenye tarakimu 20. Usajili wa kampuni huomba jina la kampuni, namba ya TIN au usajili wa BRELA, na jina la mwakilishi.
- **Matangazo na maombi ya wanunuzi:** majina ya mazao, kiasi na kipimo, aina, daraja, maelezo mengine, bei au ofa iliyotajwa na mnunuzi, sarafu, eneo, upatikanaji, muda wa kupeleka, na picha au vyeti unavyopakia. Ombi la mnunuzi hukusanya jina la mnunuzi, eneo, barua pepe na namba ya simu. Unaweza kujaza taarifa hizi kutoka kwenye akaunti yako au kuingiza taarifa tofauti kwa ombi hilo.
- **Leseni na nyaraka za uthibitishaji:** faili la leseni ya mfanyabiashara au biashara na hali au maelezo ya ukaguzi. Akaunti za Farmer/Producer hazihitaji leseni ya muuzaji kwa huduma za muuzaji zilizoelezwa kwenye Sheria na Masharti.
- **Taarifa za usajili:** mpango na sarafu iliyochaguliwa, kiasi, kumbukumbu ya malipo, risiti iliyopakiwa, hali ya uthibitisho au kukataa, maelezo ya ukaguzi na tarehe za usajili.
- **Taarifa za kupokea malipo ya muuzaji:** pale taarifa hizo zinapohifadhiwa kwenye akaunti, mtoa huduma, aina ya njia, jina la mwenye akaunti, namba ya akaunti, namba ya kumbukumbu na njia iliyochaguliwa kuwa ya msingi. Usiweke taarifa za benki au fedha kwa simu kwenye matangazo ya umma.
- **Mawasiliano ya msaada:** aina ya ombi, mada, ujumbe, majibu, tarehe na saa, hali au taarifa za kutosomwa, na viambatisho vya PDF au picha unavyochagua kutuma.
- **Rekodi za oda za zamani za jukwaa:** kwa oda zilizotengenezwa kupitia mfumo wa awali wa kulipia, taarifa zinaweza kujumuisha mawasiliano na anwani ya mnunuzi, maelezo ya muuzaji na mazao, kumbukumbu na uthibitisho wa malipo, taarifa za kampuni ya usafirishaji na ufuatiliaji, uthibitisho wa kupokea, maelezo ya mgogoro au marejesho, kumbukumbu za malipo ya muuzaji, ujumbe na historia ya hali ya oda.
- **Taarifa za msingi za kivinjari:** tovuti hutumia hifadhi ya kikao ya kivinjari kwa taarifa za kikao cha akaunti na hifadhi ya kivinjari kwa mapendeleo kama lugha. Kivinjari chako na watoa huduma wanaweza pia kutengeneza kumbukumbu za kiufundi na usalama zinazohitajika kuendesha na kulinda huduma.

Mazaomarket haipokei nenosiri la akaunti katika umbo linalosomeka baada ya kuhifadhiwa. Nenosiri za akaunti za tovuti huhifadhiwa kama thamani za kihashi zenye chumvi ya kipekee. Kwa akaunti binafsi, tovuti hukagua kuwa NIN iliyowasilishwa ina muundo unaohitajika wa tarakimu 20; haihakiki namba hiyo kupitia NIDA. Ufikiaji wa NIN umezuiwa kwa wasimamizi.

## 2. Jinsi tunavyotumia taarifa

Tunatumia taarifa ili:

- kufungua, kulinda, kuthibitisha, kudumisha na kusaidia akaunti;
- kutuma jina la mtumiaji na ujumbe wa huduma kwenye barua pepe iliyotolewa;
- kupokea na kukagua maombi ya akaunti, leseni, matangazo, maombi ya wanunuzi na usajili;
- kuonyesha matangazo ya umma yanayostahiki na kuwezesha mawasiliano ya moja kwa moja kati ya watumiaji wa soko;
- kusimamia usajili, kuthibitisha malipo ya usajili na kutunza rekodi zinazohusiana;
- kuendesha mazungumzo ya msaada, kuchunguza taarifa za matatizo, kushughulikia matumizi mabaya na kujibu maombi;
- kulinda tovuti, watumiaji na huduma, kutekeleza Sheria na Masharti na kutimiza wajibu wa kisheria;
- kudumisha na kulinganisha rekodi za oda za zamani za jukwaa ambazo bado ziko wazi au zinahitajika kwa msaada, uhasibu au kushughulikia migogoro.

Mchakato wa sasa wa usajili kwenye tovuti huhifadhi kumbukumbu ya malipo na risiti na unahitaji uthibitisho wa msimamizi. Biashara za moja kwa moja zinazopangwa na watumiaji hazilipwi kupitia hatua mpya ya kulipia oda sokoni. Maelekezo ya malipo na huduma yoyote ya malipo ya kampuni nyingine unayotumia yako chini ya masharti ya faragha ya mtoa huduma huyo.

## 3. Taarifa ambazo watumiaji wengine wanaweza kuona

Matangazo na maombi ya wanunuzi yaliyoidhinishwa yanaweza kuonekana kwa wageni wakati soko limefunguliwa. Kulingana na tangazo, taarifa za umma zinaweza kujumuisha maelezo ya zao au ombi, kiasi, aina au daraja, eneo, bei au ofa iliyotajwa na mnunuzi, aina ya akaunti, picha na maelezo yaliyowasilishwa na mtumiaji. Usiweke kwenye tangazo taarifa unayotaka ibaki ya siri.

Kadi ya ombi la mnunuzi ya umma huonyesha maelezo ya ombi na eneo lililotajwa, lakini haionyeshi barua pepe au namba ya simu iliyowasilishwa kwenye ombi. Jina, eneo, barua pepe na simu zilizowasilishwa huhifadhiwa pamoja na ombi. Ukichagua kutumia taarifa za akaunti, thamani zilizohifadhiwa kwenye akaunti hunakiliwa kwenye ombi hilo; ukiingiza taarifa tofauti, hizo ndizo huhifadhiwa kwa ombi hilo. Kipengele tofauti cha mawasiliano kinachoonekana kwa walioidhinishwa huonyesha jina na simu ya akaunti iliyosajiliwa, si mawasiliano tofauti yaliyoingizwa kwenye ombi.

Kwa matangazo hai yanayostahiki, soko linaweza kuonyesha jina la mwenye akaunti au kampuni na namba ya simu iliyosajiliwa kwa watumiaji walioingia na wenye usajili unaoendelea. Mawasiliano hayo huonyeshwa tu wakati tangazo limeidhinishwa na liko hai, akaunti inayotazama na akaunti inayomiliki tangazo zote zina usajili unaoendelea, na soko limefunguliwa. Kipengele cha mawasiliano hutoa jina na namba ya simu; hakitoi barua pepe wala anwani ya mtaa ya makazi. Taarifa ya mawasiliano inayoshirikiwa na mtumiaji mwingine inaweza kunakiliwa, kuhifadhiwa au kutumiwa nje ya tovuti; kuwa mwangalifu kabla ya kuwasiliana au kujibu.

Wasifu wako, mawasilisho, hali ya usajili, nyaraka za leseni, NIN, risiti za malipo, ujumbe wa msaada na namba za akaunti za kupokea malipo hazikusudiwi kuwa maudhui ya umma ya soko. Ufikiaji wa rekodi hizi unawekewa mipaka kwa mwenye akaunti na wasimamizi au wafanyakazi walioidhinishwa wanaohitaji kuzifikia ili kutekeleza kazi zao. Ruhusa ya kazi ya mfanyakazi haimpi moja kwa moja ufikiaji wa kila aina ya taarifa.

## 4. Wakati taarifa zinaweza kushirikiwa

Taarifa zinaweza kushughulikiwa au kushirikiwa:

- na watumiaji wengine wa soko kama ilivyoelezwa hapo juu, au unapochagua kuwasiliana nao moja kwa moja;
- na watoa huduma wanaosaidia kuendesha tovuti, hifadhidata, uthibitishaji, hifadhi ya faili, utumaji wa barua pepe, usalama na miundombinu ya kiufundi;
- na watoa huduma za malipo au taasisi za fedha unapolipa nje ya tovuti kwa kutumia maelekezo au huduma zao; watoa huduma hao hushughulikia taarifa chini ya masharti yao;
- na wasimamizi au wafanyakazi walioidhinishwa ipasavyo kwa msaada wa akaunti, ukaguzi wa leseni na matangazo, uthibitisho wa malipo ya usajili, usalama na uendeshaji wa huduma;
- inapohitajika kuchunguza udanganyifu au tukio la usalama, kutekeleza masharti yetu, kulinda watu au haki, kuzingatia sheria au kujibu ombi halali la kisheria;
- wakati wa uhamisho au upangaji upya wa biashara, kwa kuzingatia mahitaji ya faragha yanayotumika.

Programu hutumia huduma za Supabase kwa shughuli za hifadhidata na hifadhi ya faili, na huduma ya Gmail iliyosanidiwa kutuma barua pepe za akaunti. Watoa huduma wanaweza kushughulikia taarifa katika maeneo ambako wao au miundombinu yao hufanya kazi. Tunahitaji ushughulikiaji unaofaa kwa huduma wanazotoa, lakini masharti na taarifa zao za faragha zinaweza pia kutumika.

## 5. Faili, rekodi za malipo na biashara za moja kwa moja

Faili hutumika kwa kusudi ulilowasilisha, kama picha ya zao, ukaguzi wa leseni, taarifa ya ubora, risiti ya malipo ya usajili, ombi la msaada au rekodi ya zamani ya oda. Wasilisha faili unazoruhusiwa kushiriki pekee na epuka kujumuisha taarifa binafsi zisizohusiana.

Mazaomarket huhifadhi kumbukumbu na risiti za malipo ya usajili kwa ukaguzi wa kiutawala. Mfumo wa sasa wa mawasiliano ya moja kwa moja haukusanyi malipo ya mnunuzi kwa ununuzi wa moja kwa moja wa mazao. Wanunuzi na wauzaji hupanga wao wenyewe malipo, uwasilishaji, ukaguzi na migogoro ya biashara binafsi. Ukishashiriki taarifa moja kwa moja na mtumiaji mwingine au mtoa huduma tofauti wa malipo, Mazaomarket haiwezi kudhibiti jinsi mpokeaji huyo anavyoshughulikia taarifa hizo kwa kujitegemea.

## 6. Muda wa kuhifadhi na kufuta

Tunatunza taarifa kwa muda unaohitajika kwa kiwango cha kuridhisha ili kutoa huduma za akaunti na soko, kusimamia usajili na msaada, kudumisha usalama, kushughulikia migogoro au matumizi mabaya yanayoshukiwa, na kutimiza mahitaji ya sheria, uhasibu na utunzaji wa rekodi. Rekodi tofauti zinaweza kuhitaji muda tofauti wa kuhifadhi. Tovuti haiweki ahadi ya muda mmoja maalum wa kufuta kila rekodi.

Unaweza kuwasiliana na msaada kuomba ufikiaji, marekebisho au ufutaji wa taarifa za akaunti yako. Tutatathmini ombi chini ya sheria inayotumika na huenda tukahitaji kuhifadhi taarifa fulani pale zinapohitajika kwa usajili uliopo, oda ya zamani, mgogoro, uchunguzi wa usalama, wajibu wa kisheria au rekodi halali. Kuondoa tangazo au kuficha mazungumzo ya msaada kwako hakumaanishi kuwa rekodi zinazohitajika kwa madhumuni hayo au nakala za chelezo zinaondolewa.

## 7. Chaguo na haki zako za faragha

Hakikisha taarifa za akaunti na matangazo yako ni sahihi. Unaweza kuhariri au kuondoa matangazo yanayostahiki kupitia zana za akaunti pale hatua hizo zinapopatikana. Unaweza kuchagua kutoweka taarifa za hiari, lakini sehemu za lazima za akaunti au wasilisho zinaweza kuhitajika ili kufungua akaunti au kutumia huduma.

Kwa kuzingatia sheria inayotumika, unaweza kuomba kufikia, kusahihisha au kufuta taarifa binafsi, kuuliza kuhusu matumizi yake, au kuwasilisha malalamiko kuhusu jinsi zilivyoshughulikiwa. Wasiliana na msaada kupitia akaunti yako na ueleze ombi. Huenda tukahitaji kuthibitisha utambulisho wako kabla ya kuchukua hatua. Ombi linaweza kuzuiwa pale taarifa zinapohitaji kuhifadhiwa au pale kulijibu kunaweza kuathiri haki za mtu mwingine.

## 8. Usalama

Mazaomarket hutumia hatua za kiufundi na kiutawala zinazofaa kwa huduma. Hatua hizo zinajumuisha kushughulikia shughuli za akaunti upande wa seva, kuhifadhi manenosiri kama thamani za kihashi zenye chumvi ya kipekee, viungo vilivyotiwa saini na vya muda mfupi kwa ufikiaji wa baadhi ya faili binafsi, ruhusa kulingana na majukumu ya kazi za kiutawala, na kuzuia ufikiaji wa taarifa nyeti za akaunti. Hakuna tovuti, mfumo wa hifadhi, huduma ya barua pepe au utumaji wa taarifa kupitia intaneti unaoweza kuhakikishiwa kuwa salama kabisa.

Unaweza kusaidia kulinda taarifa zako kwa kutumia nenosiri la kipekee, kulihifadhi kwa siri, kutoka kwenye akaunti kwenye vifaa vya pamoja, kutumia vifaa na mitandao unayoamini, kukagua kwa kujitegemea maelezo ya mawasiliano na malipo, na kuepuka kuweka taarifa nyeti kwenye matangazo au ujumbe wa umma. Wasiliana na msaada mara moja ikiwa unaamini akaunti, nenosiri, mawasiliano, risiti ya malipo au faili ulilopakia limefichuliwa au kutumiwa bila ruhusa.

## 9. Watoto na taarifa za watu wengine

Usiwasilishe taarifa binafsi za mtu mwingine isipokuwa una sababu halali na ruhusa ya kufanya hivyo. Ukiwasilisha taarifa za mwakilishi, mfanyakazi au mtu wa mawasiliano kwa kampuni au biashara, mjulishe kuwa umeshiriki taarifa hizo na mwelekeze kwenye taarifa hii.

Ikiwa unaamini taarifa kuhusu mtoto ziliwasilishwa kwenye tovuti bila mamlaka inayofaa, wasiliana na msaada ili zikaguliwe. Usichapishe utambulisho, mawasiliano au eneo la mtoto.

## 10. Mabadiliko na mawasiliano

Tunaweza kusasisha taarifa hii huduma, ushughulikiaji wa taarifa, hatua za usalama au mahitaji yanayotumika yanapobadilika. Toleo la karibuni na tarehe ya mwisho ya kusasishwa vinaonekana kwenye ukurasa huu. Mabadiliko makubwa yatajulishwa kwa watumiaji pale inapofaa.

Kwa ombi la faragha, wasiwasi wa usalama au swali kuhusu taarifa hii, ingia kwenye akaunti na utumie **Help / Contact support**. Kwa tatizo la haraka la usalama wa akaunti, toa taarifa za kutosha ili timu ya msaada itambue akaunti iliyoathirika, lakini usitume nenosiri lako au taarifa kamili za malipo.$privacy_sw$
)
on conflict (id) do nothing;

notify pgrst, 'reload schema';
