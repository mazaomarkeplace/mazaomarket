begin;

insert into public.translation_pairs (english_phrase, swahili_phrase)
values
  ('Admin access required.', 'Ruhusa ya msimamizi mkuu inahitajika.'),
  ('Administrator', 'Msimamizi'),
  ('Assigned staff access is required.', 'Ruhusa ya wasimamizi inahitajika.'),
  ('Being handled by Another staff member', 'Inashughulikiwa na msimamizi mwingine'),
  ('Being handled by {{value1}}', 'Inashughulikiwa na {{value1}}'),
  ('Checking…', 'Inakagua…'),
  ('Choose a valid staff task and action.', 'Chagua jukumu sahihi la msimamizi na hatua yakuchukua.'),
  ('Choose a valid staff task.', 'Chagua jukumu halali la msimamizi.'),
  ('Choose a valid support status.', 'Chagua hali halali ya msaada.'),
  ('Claim', 'Chukua'),
  ('Claim task', 'Chukua jukumu'),
  ('Claim this support conversation before handling it.', 'Chukua jukumu la mazungumzo haya ya msaada kabla ya kuyashughulikia.'),
  ('Claimed', 'Umeichukua'),
  ('Claiming…', 'Inachukua…'),
  ('Could not load task availability.', 'Haikuwezekana kupakia hali ya upatikanaji wa jukumu.'),
  ('Could not load the support conversation.', 'Haikuwezekana kupakia mazungumzo ya msaada.'),
  ('Could not load the support inbox.', 'Haikuwezekana kupakia kikasha cha msaada.'),
  ('Could not refresh task availability.', 'Haikuwezekana kuonyesha upya hali ya upatikanaji wa jukumu.'),
  ('Could not save the reply.', 'Haikuwezekana kuhifadhi jibu.'),
  ('Could not update task availability.', 'Haikuwezekana kusasisha hali ya upatikanaji wa jukumu.'),
  ('Could not update the support conversation.', 'Haikuwezekana kusasisha mazungumzo ya msaada.'),
  ('Invalid staff task claim.', 'Dai la jukumu si sahihi.'),
  ('Release', 'Achia'),
  ('Release task', 'Achia jukumu'),
  ('Replies must be 5,000 characters or fewer.', 'Majibu lazima yawe na herufi zisizozidi 5,000.'),
  ('Select a conversation or choose one from the inbox.', 'Chagua mazungumzo au uchague moja kutoka kwenye kikasha.'),
  ('Select a conversation or create a new support request.', 'Chagua mazungumzo au uombe ombi jipya la msaada.'),
  ('Select a support conversation.', 'Chagua mazungumzo ya msaada.'),
  ('Staff session expired. Sign in again.', 'Muda wa akaunti ya wasaidizi kua wazi umeisha. Ingia tena.'),
  ('Submit request', 'Wasilisha ombi'),
  ('Support inbox', 'Kikasha cha msaada'),
  ('This task is being handled by another staff member.', 'Jukumu hili linashughulikiwa na msimamizi mwengine.'),
  ('This task is being handled by {{value1}}.', 'Jukumu hili linashughulikiwa na {{value1}}.'),
  ('Try', 'Jaribu'),
  ('Try claim', 'Jaribu kuchukua'),
  ('Try to claim task', 'Jaribu kuchukua jukumu'),
  ('Updating…', 'Inasasisha…'),
  ('User', 'Mtumiaji'),
  ('With Another staff member', 'Na msimamizi mwingine'),
  ('With {{value1}}', 'Na {{value1}}'),
  ('You are handling this task', 'Unashughulikia jukumu hili'),
  ('You', 'Wewe'),
  ('Your support', 'Msaada wako')
on conflict (lower(btrim(english_phrase)))
do update set
  swahili_phrase = excluded.swahili_phrase;

commit;
