import type { Language } from './i18n';

// Musée 2046: forty years of human achievements, one room (and one game level) per decade.
// Rooms 1 and 2 (2006 to 2026) hold real, documented achievements, each with a Wikipedia source;
// rooms 3 and 4 are "memories of the future", fictions labelled as such on the page,
// as in the original Musée 2046 (https://musee-2046.vercel.app).

export const categories = {
  astronomy: { en: 'Astronomy', fr: 'Astronomie', ar: 'علم الفلك' },
  physics: { en: 'Physics', fr: 'Physique', ar: 'الفيزياء' },
  space: { en: 'Space', fr: 'Espace', ar: 'الفضاء' },
  biotech: { en: 'Biotechnology', fr: 'Biotechnologies', ar: 'التقانة الحيوية' },
  ai: { en: 'Artificial intelligence', fr: 'Intelligence artificielle', ar: 'الذكاء الاصطناعي' },
  medicine: { en: 'Medicine', fr: 'Médecine', ar: 'الطب' },
  energy: { en: 'Energy', fr: 'Énergie', ar: 'الطاقة' },
  climate: { en: 'Climate', fr: 'Climat', ar: 'المناخ' },
  nature: { en: 'Nature', fr: 'Nature', ar: 'الطبيعة' },
  society: { en: 'Society', fr: 'Société', ar: 'المجتمع' },
} as const;
export type Category = keyof typeof categories;
/** The neon colour of each category: the year's bricks, its relics and their chips in the game. */
export const categoryColor: Record<Category, string> = {
  astronomy: '#8b9dff', physics: '#b18cff', space: '#3ee6d3', biotech: '#5ef0a8', ai: '#f472d0',
  medicine: '#ff7a8f', energy: '#ffd166', climate: '#4fc3f7', nature: '#a3e65d', society: '#ff9e6b',
};

export type Exhibit = {
  /** Stable across languages: the year and the position in its room. */
  id: string;
  year: number;
  cat: Category;
  tag: string;
  title: string;
  /** The short line under the card. */
  text: string;
  /** The longer story shown when the card is opened. */
  more: string;
  who: string;
  where: string;
  /** A Wikipedia search for the real achievements; none for the fictions. */
  source: string | null;
  room: number;
  fiction: boolean;
};
export type Room = { from: number; to: number; title: string; text: string; fiction: boolean; exhibits: Exhibit[] };

/** The decades, in the order they are played: each one is a level. */
export const DECADES = [[2006, 2016], [2016, 2026], [2026, 2036], [2036, 2046]] as const;

// year, category, title, short text, long text, who, where, Wikipedia search (null for fictions)
type Row = [number, Category, string, string, string, string, string, string | null];

const build = (language: Language, list: [string, string, Row[]][]): Room[] =>
  list.map(([title, text, rows], r) => ({
    from: DECADES[r][0], to: DECADES[r][1], title, text, fiction: r >= 2,
    exhibits: rows.map(([year, cat, t, short, more, who, where, search], i) => ({
      id: `${year}-${r}-${i}`, year, cat, tag: categories[cat][language], title: t, text: short, more, who, where,
      source: search ? `https://${language}.wikipedia.org/w/index.php?search=${encodeURIComponent(search)}` : null,
      room: r, fiction: r >= 2,
    })),
  }));

const fr = build('fr', [
  ['Les premières étincelles', 'De 2006 à 2016, des équipes du monde entier écoutent le cosmos, réécrivent l’ADN et attrapent un frisson de l’espace-temps.', [
    [2007, 'astronomy', 'Le signal oublié', 'Dans des archives de 2001, Duncan Lorimer et son étudiant repèrent un éclair radio venu d’une autre galaxie : le premier sursaut radio rapide.',
      'L’éclair ne dure que quelques millisecondes et dormait depuis six ans dans les données du radiotélescope de Parkes. Publié en 2007, il laisse d’abord les astronomes sceptiques. Depuis, des milliers de sursauts radio rapides ont été détectés, certains se répètent, et leur origine reste l’une des grandes énigmes de l’astrophysique.',
      'Duncan Lorimer et son étudiant David Narkevic', 'Radiotélescope de Parkes, Australie', 'Sursaut radio rapide'],
    [2012, 'physics', 'Le boson de Higgs', 'Au CERN, les expériences ATLAS et CMS observent la particule prédite en 1964, celle qui donne leur masse aux autres.',
      'Annoncée le 4 juillet 2012, la découverte confirme le mécanisme imaginé en 1964 par Peter Higgs, François Englert et Robert Brout. Il a fallu le plus grand accélérateur du monde, le LHC, et des milliers de chercheurs. Englert et Higgs reçoivent le prix Nobel de physique 2013.',
      'Les collaborations ATLAS et CMS du CERN', 'Grand collisionneur de hadrons, près de Genève', 'Boson de Higgs'],
    [2012, 'biotech', 'Les ciseaux CRISPR', 'Emmanuelle Charpentier et Jennifer Doudna font d’une défense bactérienne un outil qui coupe l’ADN avec précision. Nobel de chimie 2020.',
      'Leur article de juin 2012 montre que la protéine Cas9, guidée par un petit ARN, peut couper n’importe quelle séquence d’ADN choisie. L’outil se répand dans tous les laboratoires du monde. Fin 2023, le premier traitement fondé sur CRISPR est autorisé contre la drépanocytose.',
      'Emmanuelle Charpentier et Jennifer Doudna', 'Umeå, Berlin et Berkeley', 'CRISPR-Cas9'],
    [2014, 'space', 'Philae sur une comète', 'Après dix ans de voyage, la sonde européenne Rosetta dépose un robot sur la comète Tchouri.',
      'Le 12 novembre 2014, Philae rebondit deux fois et s’immobilise à l’ombre d’une falaise. Avant que ses batteries ne s’épuisent, il envoie ses mesures. Rosetta accompagne ensuite la comète pendant deux ans, puis se pose à son tour sur elle en 2016.',
      'L’Agence spatiale européenne (ESA)', 'Comète 67P/Tchourioumov-Guérassimenko', 'Philae (atterrisseur)'],
    [2015, 'physics', 'Les ondes gravitationnelles', 'LIGO capte la vibration de l’espace-temps née de la fusion de deux trous noirs, un siècle après la prédiction d’Einstein.',
      'Détectée le 14 septembre 2015 et annoncée en février 2016, l’onde venait de deux trous noirs d’environ 36 et 29 masses solaires, fusionnés à 1,3 milliard d’années-lumière. Les détecteurs mesurent une variation de longueur des milliers de fois plus petite qu’un proton. Nobel de physique 2017 pour Rainer Weiss, Barry Barish et Kip Thorne.',
      'Les collaborations LIGO et Virgo', 'Hanford et Livingston, États-Unis', 'Ondes gravitationnelles'],
    [2015, 'climate', 'L’accord de Paris', 'Presque tous les pays du monde s’engagent à contenir le réchauffement bien en dessous de 2 °C.',
      'Adopté le 12 décembre 2015 lors de la COP21, l’accord vise à limiter le réchauffement nettement en dessous de 2 °C et à poursuivre les efforts pour 1,5 °C. Chaque pays y présente ses propres engagements, à renforcer tous les cinq ans.',
      'Près de 200 pays réunis à la COP21', 'Paris-Le Bourget, France', 'Accord de Paris sur le climat'],
  ]],
  ['L’accélération', 'De 2016 à 2026, les découvertes s’enchaînent : une photo de trou noir, une IA qui plie les protéines, des vaccins prêts en un an.', [
    [2019, 'astronomy', 'Un trou noir photographié', 'Huit radiotélescopes reliés forment une antenne grande comme la Terre et révèlent l’ombre du trou noir de la galaxie M87.',
      'Publiée le 10 avril 2019, l’image montre un anneau de lumière autour de l’ombre d’un trou noir de 6,5 milliards de masses solaires, à 55 millions d’années-lumière. En 2022, la même équipe photographie Sagittarius A*, le trou noir au centre de notre galaxie.',
      'La collaboration Event Horizon Telescope, plus de 200 chercheurs', 'Huit radiotélescopes, du pôle Sud à Hawaï', 'Event Horizon Telescope'],
    [2020, 'ai', 'AlphaFold', 'Une IA prédit la forme des protéines presque aussi bien que l’expérience, un problème ouvert depuis cinquante ans.',
      'Lors du concours CASP14, fin 2020, AlphaFold 2 atteint une précision comparable aux méthodes expérimentales. Sa base de données publie ensuite la structure prédite de plus de 200 millions de protéines, en libre accès. Prix Nobel de chimie 2024 pour Demis Hassabis et John Jumper, avec David Baker.',
      'DeepMind : Demis Hassabis, John Jumper et leur équipe', 'Londres, Royaume-Uni', 'AlphaFold'],
    [2020, 'medicine', 'Les vaccins à ARN messager', 'Fruits de trente ans de travaux de Katalin Karikó et Drew Weissman, ils sont prêts en moins d’un an contre la Covid-19.',
      'Dès 2005, ils montrent comment modifier l’ARN messager pour qu’il ne déclenche pas d’inflammation. En décembre 2020, les premiers vaccins à ARN contre la Covid-19 sont autorisés, moins d’un an après la publication du génome du virus. Prix Nobel de médecine 2023.',
      'Katalin Karikó et Drew Weissman', 'Université de Pennsylvanie, Philadelphie', 'Vaccin à ARN'],
    [2021, 'space', 'Le télescope James-Webb', 'Lancé plié par une Ariane 5, il déploie ses dix-huit miroirs dorés et voit des galaxies nées peu après le Big Bang.',
      'Décollé de Kourou le 25 décembre 2021, il observe dans l’infrarouge grâce à un miroir de 6,5 mètres fait de 18 segments dorés, protégé du Soleil par un pare-soleil de cinq couches grand comme un court de tennis. Ses premières images sont dévoilées en juillet 2022.',
      'NASA, Agence spatiale européenne et Agence spatiale canadienne', 'Kourou, puis à 1,5 million de km de la Terre', 'Télescope spatial James-Webb'],
    [2022, 'energy', 'L’ignition de la fusion', 'En Californie, une réaction de fusion produit plus d’énergie que les lasers ne lui en ont apporté.',
      'Le 5 décembre 2022, 192 lasers apportent 2,05 mégajoules à une minuscule capsule d’hydrogène, qui en libère 3,15. C’est la première fois qu’une réaction de fusion en laboratoire produit plus d’énergie qu’elle n’en reçoit : l’énergie des étoiles, enfin à portée.',
      'Laboratoire national Lawrence Livermore', 'National Ignition Facility, Californie', 'National Ignition Facility'],
    [2022, 'space', 'DART dévie un astéroïde', 'La NASA percute volontairement Dimorphos et raccourcit son orbite : une première dans l’histoire.',
      'Le 26 septembre 2022, la sonde percute Dimorphos, petite lune de l’astéroïde Didymos, à plus de 22 000 km/h. Son orbite raccourcit de 32 minutes : la preuve qu’on peut dévier un astéroïde menaçant, si on le voit venir assez tôt.',
      'NASA et le laboratoire de physique appliquée Johns Hopkins', 'Dimorphos, à 11 millions de km de la Terre', 'Double Asteroid Redirection Test'],
  ]],
  ['Souvenirs du futur', 'De 2026 à 2036, vos souvenirs deviennent flous. Ces réussites sont des fictions, reconstituées de mémoire.', [
    [2028, 'nature', 'L’oreille des ruches', 'Des milliers de micros écoutent les abeilles et repèrent leurs maladies avant qu’elles ne se propagent.',
      'Chaque ruche porte un micro de la taille d’une pièce. Une IA reconnaît dans le bourdonnement les signes d’un parasite ou d’une reine perdue, et prévient l’apiculteur. En cinq ans, les pertes de colonies chutent de moitié.',
      'Un réseau de 40 000 apiculteurs amateurs', 'Europe et Afrique de l’Ouest', null],
    [2029, 'climate', 'Le béton qui respire', 'Un ciment absorbe le CO₂ de l’air en séchant : chaque nouveau bâtiment devient un petit puits de carbone.',
      'Le ciment classique émet près de 8 % du CO₂ mondial. Celui-ci, à base d’argile et de minéraux broyés, en capte davantage en durcissant qu’il n’en a fallu pour le fabriquer.',
      'Une coopérative de chimistes et de maçons', 'Lyon, puis partout', null],
    [2031, 'medicine', 'Le frigo d’argile', 'Une jarre en terre cuite, inventée par une lycéenne, garde les vaccins au frais sans électricité.',
      'Deux pots de terre cuite emboîtés, du sable mouillé entre les deux : l’eau qui s’évapore rafraîchit l’intérieur. Un capteur à trois euros signale la température, et les vaccins atteignent enfin les villages les plus isolés.',
      'Une lycéenne, primée au concours Lépine', 'Paris, puis le Sahel', null],
    [2033, 'space', 'Des pas sur Mars', 'Après sept mois de voyage, un équipage international pose le pied sur la planète rouge.',
      'Quatre astronautes passent trente jours au bord d’un ancien delta martien. Ils rapportent cinquante kilos de roches qui contiennent peut-être les traces d’une vie très ancienne.',
      'Un équipage de quatre agences spatiales', 'Cratère Jezero, Mars', null],
    [2034, 'society', 'La rustine réseau', 'Un boîtier solaire de la taille d’un savon relie tout un village à Internet.',
      'Le boîtier capte un satellite, se recharge au soleil et partage la connexion à un kilomètre à la ronde. Il coûte le prix d’un repas et se répare avec un tournevis.',
      'Des étudiants en informatique', 'Madagascar, puis 30 000 villages', null],
    [2036, 'biotech', 'L’enzyme mange-plastique', 'Née d’une bactérie, elle recycle les plastiques à l’infini, à température ambiante.',
      'Trouvée dans une décharge, une bactérie savait déjà ronger certains plastiques. Améliorée, son enzyme découpe désormais presque tous les plastiques en briques de base, qui redeviennent du plastique neuf.',
      'Un laboratoire public de biochimie', 'Toulouse, France', null],
  ]],
  ['La Terre a tenu bon', 'De 2036 à 2046, l’Humanité apprend à vivre plus intelligemment. Des fictions, elles aussi : à vous de les écrire.', [
    [2038, 'nature', 'Les récifs replantés', 'Des robots sous-marins replantent des coraux résistants à la chaleur sur des milliers de kilomètres.',
      'Les robots repèrent les zones blanchies, y fixent des boutures de corail choisies pour supporter la chaleur, puis reviennent les surveiller chaque mois. Les poissons reviennent les premiers.',
      'Des biologistes marins et des plongeurs bénévoles', 'Grande Barrière, mer Rouge et Caraïbes', null],
    [2039, 'ai', 'Le traducteur des langues rares', 'Libre et entraîné par les locuteurs eux-mêmes, il a sauvé trois mille langues de l’oubli.',
      'Chaque communauté enregistre ses conteurs et corrige elle-même les traductions. Le logiciel, libre, tourne sur un simple téléphone, même sans réseau.',
      'Des milliers de locuteurs bénévoles', 'Sur tous les continents', null],
    [2041, 'energy', 'La fusion sur le réseau', 'La première centrale à fusion alimente une ville entière, sans déchets à vie longue.',
      'Après des décennies d’essais, un réacteur produit de l’électricité en continu. Son combustible, tiré de l’eau de mer et du lithium, pourrait durer des millions d’années.',
      'Un consortium international', 'Sud de la France', null],
    [2043, 'space', 'L’anneau des débris', 'En orbite, un anneau récupère nos vieux satellites et recycle leur métal.',
      'Des milliers de petits remorqueurs attrapent les satellites morts et les ramènent vers une station-usine, qui fond leur métal pour construire les satellites suivants.',
      'Une agence spatiale mondiale', 'Orbite basse, à 800 km d’altitude', null],
    [2045, 'climate', 'La courbe s’inverse', 'Pour la première fois, la quantité de CO₂ dans l’air baisse d’une année sur l’autre.',
      'Énergies propres, forêts replantées, béton qui respire : pour la première fois depuis la révolution industrielle, le CO₂ mesuré au Mauna Loa baisse d’une année sur l’autre.',
      'Huit milliards d’habitants', 'Observatoire du Mauna Loa, Hawaï', null],
    [2046, 'society', 'Le Musée ouvre', 'Le Musée des réussites de l’Humanité ouvre ses portes. Vous êtes déjà dedans.',
      'Une salle par décennie, de 2006 à 2046. Le musée garde la mémoire de ce que l’Humanité a réussi quand elle a travaillé ensemble.',
      'Vous, et tous ceux qui s’en souviennent', 'Partout, et sur musee-2046.vercel.app', null],
  ]],
]);

const en = build('en', [
  ['The first sparks', 'From 2006 to 2016, teams around the world listen to the cosmos, rewrite DNA and catch a shiver of spacetime.', [
    [2007, 'astronomy', 'The forgotten signal', 'In archives recorded in 2001, Duncan Lorimer and his student spot a radio flash from another galaxy: the first fast radio burst.',
      'The flash lasts only a few milliseconds and had slept for six years in the data of the Parkes radio telescope. Published in 2007, it first left astronomers sceptical. Thousands of fast radio bursts have been found since, some of them repeat, and their origin remains one of the great puzzles of astrophysics.',
      'Duncan Lorimer and his student David Narkevic', 'Parkes radio telescope, Australia', 'Fast radio burst'],
    [2012, 'physics', 'The Higgs boson', 'At CERN, the ATLAS and CMS experiments observe the particle predicted in 1964, the one that gives the others their mass.',
      'Announced on 4 July 2012, the discovery confirms the mechanism imagined in 1964 by Peter Higgs, François Englert and Robert Brout. It took the largest accelerator in the world, the LHC, and thousands of researchers. Englert and Higgs received the 2013 Nobel Prize in Physics.',
      'The ATLAS and CMS collaborations at CERN', 'Large Hadron Collider, near Geneva', 'Higgs boson'],
    [2012, 'biotech', 'CRISPR scissors', 'Emmanuelle Charpentier and Jennifer Doudna turn a bacterial defence into a tool that cuts DNA precisely. Nobel Prize in Chemistry 2020.',
      'Their June 2012 paper shows that the Cas9 protein, guided by a short RNA, can cut any chosen DNA sequence. The tool spreads to every lab in the world. In late 2023, the first CRISPR-based treatment is approved, for sickle cell disease.',
      'Emmanuelle Charpentier and Jennifer Doudna', 'Umeå, Berlin and Berkeley', 'CRISPR gene editing'],
    [2014, 'space', 'Philae on a comet', 'After ten years of travel, the European probe Rosetta sets a robot down on comet Churyumov–Gerasimenko.',
      'On 12 November 2014, Philae bounces twice and comes to rest in the shadow of a cliff. Before its batteries run out, it sends back its measurements. Rosetta then follows the comet for two years, and finally lands on it too in 2016.',
      'The European Space Agency (ESA)', 'Comet 67P/Churyumov–Gerasimenko', 'Philae (spacecraft)'],
    [2015, 'physics', 'Gravitational waves', 'LIGO catches the ripple in spacetime from two merging black holes, a century after Einstein predicted it.',
      'Detected on 14 September 2015 and announced in February 2016, the wave came from two black holes of about 36 and 29 solar masses that merged 1.3 billion light-years away. The detectors measure a change in length thousands of times smaller than a proton. 2017 Nobel Prize in Physics for Rainer Weiss, Barry Barish and Kip Thorne.',
      'The LIGO and Virgo collaborations', 'Hanford and Livingston, United States', 'First observation of gravitational waves'],
    [2015, 'climate', 'The Paris Agreement', 'Almost every country in the world commits to keeping warming well below 2 °C.',
      'Adopted on 12 December 2015 at COP21, the agreement aims to hold warming well below 2 °C and to pursue efforts towards 1.5 °C. Each country sets out its own commitments, to be strengthened every five years.',
      'Nearly 200 countries gathered at COP21', 'Paris-Le Bourget, France', 'Paris Agreement'],
  ]],
  ['The acceleration', 'From 2016 to 2026, discoveries come thick and fast: a photo of a black hole, an AI that folds proteins, vaccines ready in a year.', [
    [2019, 'astronomy', 'A black hole, photographed', 'Eight linked radio telescopes form an antenna the size of the Earth and reveal the shadow of the black hole in galaxy M87.',
      'Published on 10 April 2019, the image shows a ring of light around the shadow of a black hole of 6.5 billion solar masses, 55 million light-years away. In 2022, the same team photographs Sagittarius A*, the black hole at the centre of our own galaxy.',
      'The Event Horizon Telescope collaboration, over 200 researchers', 'Eight radio telescopes, from the South Pole to Hawaii', 'Event Horizon Telescope'],
    [2020, 'ai', 'AlphaFold', 'An AI predicts the shape of proteins almost as well as experiments do, a problem open for fifty years.',
      'At the CASP14 competition in late 2020, AlphaFold 2 reaches an accuracy comparable to experimental methods. Its database then publishes the predicted structure of over 200 million proteins, free for all. 2024 Nobel Prize in Chemistry for Demis Hassabis and John Jumper, with David Baker.',
      'DeepMind: Demis Hassabis, John Jumper and their team', 'London, United Kingdom', 'AlphaFold'],
    [2020, 'medicine', 'mRNA vaccines', 'Built on thirty years of work by Katalin Karikó and Drew Weissman, they are ready against Covid-19 in under a year.',
      'As early as 2005, they show how to modify messenger RNA so that it does not trigger inflammation. In December 2020, the first mRNA vaccines against Covid-19 are authorised, less than a year after the virus genome was published. 2023 Nobel Prize in Medicine.',
      'Katalin Karikó and Drew Weissman', 'University of Pennsylvania, Philadelphia', 'mRNA vaccine'],
    [2021, 'space', 'The James Webb telescope', 'Launched folded on an Ariane 5, it unfolds its eighteen golden mirrors and sees galaxies born soon after the Big Bang.',
      'Launched from Kourou on 25 December 2021, it observes in infrared with a 6.5-metre mirror made of 18 golden segments, shaded from the Sun by a five-layer sunshield the size of a tennis court. Its first images are unveiled in July 2022.',
      'NASA, the European Space Agency and the Canadian Space Agency', 'Kourou, then 1.5 million km from Earth', 'James Webb Space Telescope'],
    [2022, 'energy', 'Fusion ignition', 'In California, a fusion reaction releases more energy than the lasers put into it.',
      'On 5 December 2022, 192 lasers deliver 2.05 megajoules to a tiny capsule of hydrogen, which releases 3.15. It is the first time a laboratory fusion reaction gives out more energy than it receives: the power of the stars, finally within reach.',
      'Lawrence Livermore National Laboratory', 'National Ignition Facility, California', 'National Ignition Facility'],
    [2022, 'space', 'DART moves an asteroid', 'NASA deliberately strikes Dimorphos and shortens its orbit: a first in history.',
      'On 26 September 2022, the probe hits Dimorphos, the small moon of asteroid Didymos, at over 22,000 km/h. Its orbit shortens by 32 minutes: proof that a threatening asteroid can be deflected, if we see it coming early enough.',
      'NASA and the Johns Hopkins Applied Physics Laboratory', 'Dimorphos, 11 million km from Earth', 'Double Asteroid Redirection Test'],
  ]],
  ['Memories of the future', 'From 2026 to 2036, your memories grow blurry. These achievements are fictions, rebuilt from memory.', [
    [2028, 'nature', 'Listening to the hives', 'Thousands of microphones listen to bees and catch their diseases before they spread.',
      'Every hive carries a microphone the size of a coin. An AI hears in the buzzing the signs of a parasite or a lost queen, and warns the beekeeper. Within five years, colony losses fall by half.',
      'A network of 40,000 amateur beekeepers', 'Europe and West Africa', null],
    [2029, 'climate', 'Breathing concrete', 'A cement absorbs CO₂ from the air as it sets: every new building becomes a small carbon sink.',
      'Ordinary cement emits close to 8% of the world’s CO₂. This one, made of clay and ground minerals, captures more as it hardens than it took to make.',
      'A cooperative of chemists and masons', 'Lyon, then everywhere', null],
    [2031, 'medicine', 'The clay fridge', 'A terracotta jar, invented by a high-school student, keeps vaccines cool without electricity.',
      'Two nested terracotta pots with wet sand between them: the evaporating water cools the inside. A three-euro sensor reports the temperature, and vaccines finally reach the most remote villages.',
      'A high-school student, prize-winner at the Concours Lépine', 'Paris, then the Sahel', null],
    [2033, 'space', 'Footprints on Mars', 'After seven months of travel, an international crew sets foot on the red planet.',
      'Four astronauts spend thirty days at the edge of an ancient Martian delta. They bring back fifty kilos of rock that may hold traces of very ancient life.',
      'A crew from four space agencies', 'Jezero crater, Mars', null],
    [2034, 'society', 'The network patch', 'A solar box the size of a bar of soap connects a whole village to the Internet.',
      'The box picks up a satellite, recharges in the sun and shares the connection for a kilometre around. It costs the price of a meal and can be fixed with a screwdriver.',
      'Computer science students', 'Madagascar, then 30,000 villages', null],
    [2036, 'biotech', 'The plastic-eating enzyme', 'Born from a bacterium, it recycles plastics endlessly, at room temperature.',
      'Found in a landfill, a bacterium could already nibble at some plastics. Improved, its enzyme now breaks almost every plastic down into basic building blocks that become new plastic again.',
      'A public biochemistry laboratory', 'Toulouse, France', null],
  ]],
  ['The Earth held on', 'From 2036 to 2046, Humanity learns to live more wisely. Fictions too: yours to write.', [
    [2038, 'nature', 'Replanted reefs', 'Underwater robots replant heat-resistant corals across thousands of kilometres.',
      'The robots find bleached areas, fix coral cuttings chosen to withstand the heat, then come back every month to watch over them. The fish return first.',
      'Marine biologists and volunteer divers', 'Great Barrier Reef, Red Sea and Caribbean', null],
    [2039, 'ai', 'The rare-language translator', 'Free and trained by the speakers themselves, it saved three thousand languages from oblivion.',
      'Each community records its storytellers and corrects the translations itself. The free software runs on a simple phone, even without a network.',
      'Thousands of volunteer speakers', 'On every continent', null],
    [2041, 'energy', 'Fusion on the grid', 'The first fusion power plant supplies a whole city, with no long-lived waste.',
      'After decades of trials, a reactor produces electricity continuously. Its fuel, drawn from seawater and lithium, could last for millions of years.',
      'An international consortium', 'Southern France', null],
    [2043, 'space', 'The debris ring', 'In orbit, a ring collects our old satellites and recycles their metal.',
      'Thousands of small tugs catch dead satellites and bring them to a factory station, which melts their metal down to build the next satellites.',
      'A world space agency', 'Low orbit, 800 km up', null],
    [2045, 'climate', 'The curve turns', 'For the first time, the amount of CO₂ in the air falls from one year to the next.',
      'Clean energy, replanted forests, breathing concrete: for the first time since the industrial revolution, the CO₂ measured at Mauna Loa falls from one year to the next.',
      'Eight billion people', 'Mauna Loa Observatory, Hawaii', null],
    [2046, 'society', 'The Museum opens', 'The Museum of Humanity’s Achievements opens its doors. You are already inside.',
      'One room per decade, from 2006 to 2046. The museum keeps the memory of what Humanity achieved when it worked together.',
      'You, and everyone who remembers', 'Everywhere, and at musee-2046.vercel.app', null],
  ]],
]);

const ar = build('ar', [
  ['الشرارات الأولى', 'من 2006 إلى 2016، تُصغي فرق من كل أنحاء العالم إلى الكون، وتعيد كتابة الحمض النووي، وتلتقط رعشة في نسيج الزمكان.', [
    [2007, 'astronomy', 'الإشارة المنسية', 'في أرشيف سُجّل عام 2001، يرصد دنكن لوريمر وطالبه ومضة راديوية آتية من مجرة أخرى: أول انفجار راديوي سريع.',
      'لا تدوم الومضة سوى بضعة أجزاء من الألف من الثانية، وبقيت نائمة ست سنوات في بيانات تلسكوب باركس الراديوي. حين نُشرت عام 2007 قابلها الفلكيون بالتشكيك. ومنذ ذلك الحين رُصدت آلاف الانفجارات الراديوية السريعة، بعضها يتكرر، وما زال أصلها من أكبر ألغاز الفيزياء الفلكية.',
      'دنكن لوريمر وطالبه ديفيد ناركيفيتش', 'تلسكوب باركس الراديوي، أستراليا', 'انفجار راديوي سريع'],
    [2012, 'physics', 'بوزون هيغز', 'في سيرن، ترصد تجربتا ATLAS وCMS الجسيم الذي تنبّأ به العلماء عام 1964، وهو الذي يمنح الجسيمات الأخرى كتلتها.',
      'أُعلن الاكتشاف في 4 يوليو 2012، فأكّد الآلية التي تخيّلها عام 1964 بيتر هيغز وفرانسوا إنغلير وروبير بروت. تطلّب ذلك أكبر مسرّع في العالم، مصادم الهادرونات الكبير، وآلاف الباحثين. نال إنغلير وهيغز جائزة نوبل في الفيزياء عام 2013.',
      'تعاونا ATLAS وCMS في سيرن', 'مصادم الهادرونات الكبير، قرب جنيف', 'بوزون هيغز'],
    [2012, 'biotech', 'مقص كريسبر', 'تحوّل إيمانويل شاربنتييه وجينيفر دودنا آلية دفاع بكتيرية إلى أداة تقطع الحمض النووي بدقة. جائزة نوبل في الكيمياء 2020.',
      'تُظهر ورقتهما المنشورة في يونيو 2012 أن بروتين Cas9، بتوجيه من حمض نووي ريبي قصير، يستطيع قطع أي تسلسل مختار من الحمض النووي. انتشرت الأداة في مختبرات العالم كلها، وفي أواخر 2023 أُجيز أول علاج قائم على كريسبر لمرض فقر الدم المنجلي.',
      'إيمانويل شاربنتييه وجينيفر دودنا', 'أوميو وبرلين وبيركلي', 'كريسبر'],
    [2014, 'space', 'فيلة على مذنّب', 'بعد عشر سنوات من السفر، يُنزل المسبار الأوروبي روزيتا روبوتًا على سطح مذنّب تشوريوموف-غيراسيمنكو.',
      'في 12 نوفمبر 2014 ارتدّ فيلة مرتين ثم استقرّ في ظل جرف. وقبل أن تنفد بطارياته أرسل قياساته. ثم رافقت روزيتا المذنّب سنتين، وهبطت عليه بدورها عام 2016.',
      'وكالة الفضاء الأوروبية', 'المذنّب 67P/تشوريوموف-غيراسيمنكو', 'مسبار روزيتا'],
    [2015, 'physics', 'موجات الجاذبية', 'يلتقط مرصد LIGO اهتزاز الزمكان الناتج عن اندماج ثقبين أسودين، بعد قرن من تنبّؤ أينشتاين.',
      'رُصدت الموجة في 14 سبتمبر 2015 وأُعلن عنها في فبراير 2016، وكان مصدرها ثقبين أسودين كتلتاهما نحو 36 و29 كتلة شمسية اندمجا على بعد 1.3 مليار سنة ضوئية. تقيس الكواشف تغيّرًا في الطول أصغر من البروتون بآلاف المرات. نوبل في الفيزياء 2017 لراينر فايس وباري باريش وكيب ثورن.',
      'تعاونا LIGO وVirgo', 'هانفورد وليفينغستون، الولايات المتحدة', 'موجات الجاذبية'],
    [2015, 'climate', 'اتفاق باريس', 'تلتزم جميع دول العالم تقريبًا بإبقاء الاحترار دون درجتين مئويتين بفارق كبير.',
      'اعتُمد الاتفاق في 12 ديسمبر 2015 خلال مؤتمر COP21، ويهدف إلى إبقاء الاحترار دون درجتين مئويتين بفارق كبير ومواصلة الجهود نحو 1.5 درجة. تقدّم كل دولة التزاماتها الخاصة، على أن تعزّزها كل خمس سنوات.',
      'قرابة 200 دولة اجتمعت في COP21', 'باريس-لو بورجيه، فرنسا', 'اتفاقية باريس'],
  ]],
  ['التسارع', 'من 2016 إلى 2026، تتوالى الاكتشافات: صورة لثقب أسود، وذكاء اصطناعي يطوي البروتينات، ولقاحات جاهزة في عام واحد.', [
    [2019, 'astronomy', 'تصوير ثقب أسود', 'ثمانية تلسكوبات راديوية مترابطة تشكّل هوائيًا بحجم الأرض وتكشف ظلّ الثقب الأسود في مجرة M87.',
      'نُشرت الصورة في 10 أبريل 2019، وتُظهر حلقة من الضوء حول ظل ثقب أسود كتلته 6.5 مليار كتلة شمسية، على بعد 55 مليون سنة ضوئية. وفي 2022 صوّر الفريق نفسه القوس A*، الثقب الأسود في مركز مجرتنا.',
      'تعاون تلسكوب أفق الحدث، أكثر من 200 باحث', 'ثمانية تلسكوبات راديوية، من القطب الجنوبي إلى هاواي', 'تلسكوب أفق الحدث'],
    [2020, 'ai', 'ألفافولد', 'ذكاء اصطناعي يتنبّأ بشكل البروتينات بدقة تقارب التجارب المخبرية، وهي مسألة بقيت مفتوحة خمسين عامًا.',
      'في مسابقة CASP14 أواخر 2020 بلغ ألفافولد 2 دقة تضاهي الطرق التجريبية. ثم نشرت قاعدة بياناته البنية المتوقعة لأكثر من 200 مليون بروتين، متاحة للجميع مجانًا. نوبل في الكيمياء 2024 لديميس هاسابيس وجون جمبر، مع ديفيد بيكر.',
      'ديب مايند: ديميس هاسابيس وجون جمبر وفريقهما', 'لندن، المملكة المتحدة', 'ألفافولد'],
    [2020, 'medicine', 'لقاحات الحمض النووي الريبي المرسال', 'ثمرة ثلاثين عامًا من أبحاث كاتالين كاريكو ودرو وايسمان، أصبحت جاهزة ضد كوفيد-19 في أقل من عام.',
      'منذ 2005 بيّنا كيف يُعدَّل الحمض النووي الريبي المرسال كي لا يثير الالتهاب. وفي ديسمبر 2020 أُجيزت أولى لقاحات الحمض الريبي المرسال ضد كوفيد-19، بعد أقل من عام على نشر جينوم الفيروس. نوبل في الطب 2023.',
      'كاتالين كاريكو ودرو وايسمان', 'جامعة بنسلفانيا، فيلادلفيا', 'لقاح الحمض النووي الريبوزي المرسال'],
    [2021, 'space', 'تلسكوب جيمس ويب', 'أُطلق مطويًا على متن صاروخ أريان 5، ثم فتح مراياه الذهبية الثماني عشرة ليرى مجرات وُلدت بعد الانفجار العظيم بقليل.',
      'انطلق من كورو في 25 ديسمبر 2021، ويرصد بالأشعة تحت الحمراء بمرآة قطرها 6.5 أمتار مؤلفة من 18 قطعة ذهبية، يحميها من الشمس درع من خمس طبقات بحجم ملعب تنس. كُشف عن صوره الأولى في يوليو 2022.',
      'ناسا ووكالة الفضاء الأوروبية ووكالة الفضاء الكندية', 'كورو، ثم على بعد 1.5 مليون كيلومتر من الأرض', 'تلسكوب جيمس ويب الفضائي'],
    [2022, 'energy', 'إشعال الاندماج', 'في كاليفورنيا، يُنتج تفاعل اندماج نووي طاقة أكبر مما منحته إياه أشعة الليزر.',
      'في 5 ديسمبر 2022 منح 192 ليزرًا كبسولة هيدروجين صغيرة 2.05 ميغاجول، فأطلقت 3.15. إنها المرة الأولى التي يُنتج فيها تفاعل اندماج مخبري طاقة أكبر مما يتلقّاه: طاقة النجوم أصبحت أخيرًا في المتناول.',
      'مختبر لورنس ليفرمور الوطني', 'منشأة الإشعال الوطنية، كاليفورنيا', 'منشأة الإشعال الوطنية'],
    [2022, 'space', 'DART تحرف كويكبًا', 'تصطدم ناسا عمدًا بالكويكب ديمورفوس وتقصّر مداره: سابقة في التاريخ.',
      'في 26 سبتمبر 2022 اصطدم المسبار بديمورفوس، القمر الصغير للكويكب ديديموس، بسرعة تفوق 22 ألف كيلومتر في الساعة. فقصُر مداره 32 دقيقة: دليل على أنه يمكن حرف كويكب خطِر إذا رأيناه قادمًا مبكرًا بما يكفي.',
      'ناسا ومختبر جونز هوبكنز للفيزياء التطبيقية', 'ديمورفوس، على بعد 11 مليون كيلومتر من الأرض', 'اختبار إعادة توجيه الكويكب المزدوج'],
  ]],
  ['ذكريات من المستقبل', 'من 2026 إلى 2036، تصبح ذكرياتك ضبابية. هذه الإنجازات من نسج الخيال، أُعيد بناؤها من الذاكرة.', [
    [2028, 'nature', 'الإصغاء إلى الخلايا', 'آلاف الميكروفونات تُصغي إلى النحل وتكتشف أمراضه قبل أن تنتشر.',
      'تحمل كل خلية ميكروفونًا بحجم قطعة نقدية. يتعرّف ذكاء اصطناعي في الطنين على علامات طفيلي أو ملكة مفقودة، وينبّه النحّال. وفي خمس سنوات تنخفض خسائر الطوائف إلى النصف.',
      'شبكة من 40 ألف نحّال هاوٍ', 'أوروبا وغرب أفريقيا', null],
    [2029, 'climate', 'الخرسانة التي تتنفّس', 'إسمنت يمتصّ ثاني أكسيد الكربون من الهواء أثناء جفافه: كل مبنى جديد يصبح بالوعة كربون صغيرة.',
      'يطلق الإسمنت العادي نحو 8٪ من ثاني أكسيد الكربون في العالم. أما هذا، المصنوع من الطين والمعادن المطحونة، فيلتقط أثناء تصلّبه أكثر مما تطلّبه تصنيعه.',
      'تعاونية من الكيميائيين والبنّائين', 'ليون، ثم في كل مكان', null],
    [2031, 'medicine', 'ثلاجة الطين', 'جرّة من الفخار اخترعتها تلميذة ثانوية تحفظ اللقاحات باردة من دون كهرباء.',
      'إناءان من الفخار أحدهما داخل الآخر وبينهما رمل مبلّل: الماء المتبخّر يبرّد الداخل. ومستشعر بثلاثة يوروهات ينبّه إلى الحرارة، فتصل اللقاحات أخيرًا إلى أبعد القرى.',
      'تلميذة ثانوية فازت في مسابقة ليبين', 'باريس، ثم منطقة الساحل', null],
    [2033, 'space', 'خطوات على المريخ', 'بعد سبعة أشهر من السفر، يطأ طاقم دولي أرض الكوكب الأحمر.',
      'يقضي أربعة روّاد فضاء ثلاثين يومًا على حافة دلتا مريخية قديمة، ويعودون بخمسين كيلوغرامًا من الصخور قد تحمل آثار حياة قديمة جدًا.',
      'طاقم من أربع وكالات فضاء', 'فوهة جيزيرو، المريخ', null],
    [2034, 'society', 'رقعة الشبكة', 'علبة تعمل بالطاقة الشمسية بحجم قطعة صابون تربط قرية كاملة بالإنترنت.',
      'تلتقط العلبة إشارة قمر صناعي، وتشحن نفسها من الشمس، وتشارك الاتصال في دائرة قطرها كيلومتر. ثمنها ثمن وجبة، وتُصلَح بمفك براغٍ.',
      'طلاب في علوم الحاسوب', 'مدغشقر، ثم 30 ألف قرية', null],
    [2036, 'biotech', 'الإنزيم آكل البلاستيك', 'إنزيم مستخرج من بكتيريا يعيد تدوير البلاستيك بلا نهاية، في درجة حرارة الغرفة.',
      'وُجدت في مكبّ نفايات بكتيريا تقضم بعض أنواع البلاستيك. وبعد تحسينه، صار إنزيمها يفكّك كل أنواع البلاستيك تقريبًا إلى لبنات أساسية تعود بلاستيكًا جديدًا.',
      'مختبر عام للكيمياء الحيوية', 'تولوز، فرنسا', null],
  ]],
  ['الأرض صمدت', 'من 2036 إلى 2046، تتعلّم البشرية أن تعيش بحكمة أكبر. وهذه أيضًا من نسج الخيال: لك أن تكتبها.', [
    [2038, 'nature', 'الشعاب المزروعة', 'روبوتات تحت الماء تعيد زراعة مرجان مقاوم للحرارة على امتداد آلاف الكيلومترات.',
      'ترصد الروبوتات المناطق المبيضّة، وتثبّت فيها عُقَل مرجان اختيرت لتحمّل الحرارة، ثم تعود كل شهر لمراقبتها. والأسماك أول العائدين.',
      'علماء أحياء بحرية وغوّاصون متطوعون', 'الحاجز المرجاني العظيم والبحر الأحمر والكاريبي', null],
    [2039, 'ai', 'مترجم اللغات النادرة', 'مجاني ومدرَّب على أيدي متحدّثيها أنفسهم، أنقذ ثلاثة آلاف لغة من النسيان.',
      'يسجّل كل مجتمع رواة حكاياته ويصحّح الترجمات بنفسه. والبرنامج حرّ، يعمل على هاتف بسيط، حتى من دون شبكة.',
      'آلاف المتحدّثين المتطوّعين', 'في كل القارات', null],
    [2041, 'energy', 'الاندماج على الشبكة', 'أول محطة طاقة اندماجية تزوّد مدينة كاملة بالكهرباء، من دون نفايات طويلة العمر.',
      'بعد عقود من التجارب، يُنتج مفاعل الكهرباء بلا انقطاع. ووقوده المستخرج من ماء البحر والليثيوم قد يكفي ملايين السنين.',
      'اتحاد دولي', 'جنوب فرنسا', null],
    [2043, 'space', 'حلقة الحطام', 'في المدار، تجمع حلقة أقمارنا الصناعية القديمة وتعيد تدوير معدنها.',
      'آلاف القاطرات الصغيرة تلتقط الأقمار الصناعية الميتة وتحملها إلى محطة-مصنع تصهر معدنها لبناء الأقمار التالية.',
      'وكالة فضاء عالمية', 'مدار منخفض، على ارتفاع 800 كيلومتر', null],
    [2045, 'climate', 'المنحنى ينقلب', 'لأول مرة، تنخفض كمية ثاني أكسيد الكربون في الهواء من عام إلى آخر.',
      'طاقة نظيفة، وغابات أُعيدت زراعتها، وخرسانة تتنفّس: لأول مرة منذ الثورة الصناعية ينخفض ثاني أكسيد الكربون المقيس في ماونا لوا من عام إلى آخر.',
      'ثمانية مليارات إنسان', 'مرصد ماونا لوا، هاواي', null],
    [2046, 'society', 'المتحف يفتح أبوابه', 'متحف إنجازات البشرية يفتح أبوابه. أنت في داخله بالفعل.',
      'قاعة لكل عقد، من 2006 إلى 2046. يحفظ المتحف ذاكرة ما أنجزته البشرية حين عملت معًا.',
      'أنت، وكل من يتذكّر', 'في كل مكان، وعلى musee-2046.vercel.app', null],
  ]],
]);

export const rooms: Record<Language, Room[]> = { en, fr, ar };

export const siteText = {
  en: {
    brand: 'MuséArcade', navRooms: 'The rooms', navEnd: 'What comes next', navReal: 'The real museum',
    heroEyebrow: 'MuséArcade · FROM 2006 TO 2046', heroTitle: 'Forty years of human achievements.',
    heroCopy: 'Explore four museum rooms, then turn their displays into a brick-breaker game. Discover real breakthroughs up to 2026 and imagined achievements beyond.',
    heroCta: 'Play brick breaker', heroLink: 'Visit the rooms', heroArt: '3D model of the museum turning on a glowing pedestal',
    room: 'ROOM', level: 'LEVEL', fiction: 'Memory of the future · fiction',
    endEyebrow: 'BACK TO 2026', endTitle: 'The rest is written tonight.',
    endCopy: 'Each of these achievements began with a slightly crazy idea, a team and many sleepless nights. Your turn.',
    realEyebrow: 'THE REAL MUSEUM', realTitle: 'Visit Museum 2046.',
    realCopy: 'The full visit, in 3D: six rooms, a twenty-year timeline and a tunnel to your memories of the future.', realButton: 'Open the museum',
    footer: 'MuséArcade · From 2006 to 2046 · Everything dated after 2026 is fiction.',
    discover: 'Discover', open: 'Open the achievement', who: 'By', where: 'Where', category: 'Category', decade: 'Room',
    source: 'Read more on Wikipedia', sameCategory: 'Same category', sameYear: 'Same year', close: 'Close', previous: 'Previous', next: 'Next',
    fictionNote: 'This achievement has not happened yet: it is a memory of the future, an invention of the museum.',
  },
  fr: {
    brand: 'MuséArcade', navRooms: 'Les salles', navEnd: 'La suite', navReal: 'Le vrai musée',
    heroEyebrow: 'MuséArcade · DE 2006 À 2046', heroTitle: 'Quarante ans de réussites humaines.',
    heroCopy: 'Explorez quatre salles de musée, puis transformez leurs vitrines en casse-briques. Découvrez des avancées réelles jusqu’en 2026, puis des réussites imaginées.',
    heroCta: 'Jouer au casse-briques', heroLink: 'Visiter les salles', heroArt: 'Maquette 3D du musée qui tourne sur un socle lumineux',
    room: 'SALLE', level: 'NIVEAU', fiction: 'Souvenir du futur · fiction',
    endEyebrow: 'RETOUR EN 2026', endTitle: 'La suite s’écrit cette nuit.',
    endCopy: 'Chacune de ces réussites a commencé par une idée un peu folle, une équipe et beaucoup de nuits blanches. À vous de jouer.',
    realEyebrow: 'LE VRAI MUSÉE', realTitle: 'Visitez le Musée 2046.',
    realCopy: 'La visite complète, en 3D : six salles, une frise de vingt ans et un tunnel vers vos souvenirs du futur.', realButton: 'Ouvrir le musée',
    footer: 'MuséArcade · De 2006 à 2046 · Tout ce qui est daté après 2026 est une fiction.',
    discover: 'Découvrir', open: 'Ouvrir la réalisation', who: 'Par', where: 'Où', category: 'Catégorie', decade: 'Salle',
    source: 'En savoir plus sur Wikipédia', sameCategory: 'Même catégorie', sameYear: 'Même année', close: 'Fermer', previous: 'Précédente', next: 'Suivante',
    fictionNote: 'Cette réalisation n’a pas encore eu lieu : c’est un souvenir du futur, inventé par le musée.',
  },
  ar: {
    brand: 'MuséArcade', navRooms: 'القاعات', navEnd: 'ما بعد ذلك', navReal: 'المتحف الحقيقي',
    heroEyebrow: 'MuséArcade · من 2006 إلى 2046', heroTitle: 'أربعون عامًا من إنجازات البشرية.',
    heroCopy: 'استكشف أربع قاعات في المتحف، ثم حوّل واجهات العرض فيها إلى لعبة تكسير الطوب. اكتشف إنجازات حقيقية حتى عام 2026، ثم إنجازات من وحي الخيال.',
    heroCta: 'العب تكسير الطوب', heroLink: 'زُر القاعات', heroArt: 'مجسّم ثلاثي الأبعاد للمتحف يدور فوق قاعدة مضيئة',
    room: 'القاعة', level: 'المستوى', fiction: 'ذكرى من المستقبل · خيال',
    endEyebrow: 'العودة إلى 2026', endTitle: 'البقية تُكتب الليلة.',
    endCopy: 'بدأ كل إنجاز من هذه الإنجازات بفكرة مجنونة بعض الشيء، وفريق، وليالٍ كثيرة بلا نوم. دورك الآن.',
    realEyebrow: 'المتحف الحقيقي', realTitle: 'زُر متحف 2046.',
    realCopy: 'الزيارة الكاملة بتقنية ثلاثية الأبعاد: ست قاعات، وخط زمني لعشرين عامًا، ونفق نحو ذكرياتك من المستقبل.', realButton: 'افتح المتحف',
    footer: 'MuséArcade · من 2006 إلى 2046 · كل ما يحمل تاريخًا بعد 2026 من نسج الخيال.',
    discover: 'اكتشف', open: 'افتح الإنجاز', who: 'بواسطة', where: 'أين', category: 'الفئة', decade: 'القاعة',
    source: 'اقرأ المزيد على ويكيبيديا', sameCategory: 'من الفئة نفسها', sameYear: 'من العام نفسه', close: 'إغلاق', previous: 'السابق', next: 'التالي',
    fictionNote: 'هذا الإنجاز لم يحدث بعد: إنه ذكرى من المستقبل، من ابتكار المتحف.',
  },
} satisfies Record<Language, Record<string, string>>;
