/**
 * ============================================================================
 *  DE GROTE KERSTQUIZ — CATEGORIEËN & VRAGENBESTAND
 * ============================================================================
 *
 *  Je kunt vragen direct in de app toevoegen via "Vragen beheren",
 *  óf ze permanent hieronder aanpassen voor GitHub Pages.
 *
 *  ONDERSTEUNDE VRAAGTYPES (`type`):
 *  1. 'multiple_choice' -> options: [4 antwoorden], correctAnswer: 0..3
 *  2. 'true_false'      -> correctAnswer: true | false
 *  3. 'estimation'      -> correctAnswer: getal, unit: 'meter' | 'jaar' | ...
 *  4. 'emoji_riddle'    -> emojis: ['👦','🏠','😱','🎄'], options: [4], correctAnswer: 0..3
 *  5. 'ordering'        -> items: [4 items in de JUISTE volgorde], orderHint: 'Van oud naar nieuw'
 *  6. 'family_vote'     -> stem op een van de spelers in de kamer (meeste stemmen wint!)
 * ============================================================================
 */

export const QUIZ_TITLE = 'De Grote Kerstquiz';

export const BUILTIN_CATEGORIES = [
  { id: 'tradities', name: 'Kersttradities', icon: '🎄' },
  { id: 'films', name: 'Kerstfilms', icon: '🎬' },
  { id: 'muziek', name: 'Kerstmuziek', icon: '🎵' },
  { id: 'natuur', name: 'Winter & Natuur', icon: '🦌' },
  { id: 'eten', name: 'Lekkers op tafel', icon: '🍪' },
  { id: 'familie', name: 'Eigen / Familie', icon: '🏡' },
];

export const QUESTIONS = [
  // === KERSTTRADITIES ===
  {
    id: 'q1',
    type: 'multiple_choice',
    categoryId: 'tradities',
    category: 'Kersttradities',
    question: 'In welk land begon in de 16e eeuw de traditie om een versierde kerstboom in huis te zetten?',
    options: ['Duitsland', 'Zweden', 'Nederland', 'Oostenrijk'],
    correctAnswer: 0,
    timeLimit: 20,
    image: './images/kerstboom-traditie.svg',
    imageAlt: 'Een sfeervol verlicht huis met een versierde kerstboom achter het raam',
    explanation:
      'De moderne kerstboom ontstond in de 16e eeuw in het Duitse Rijnland en de Elzas, eerst versierd met appels, noten en papieren rozen.',
  },
  {
    id: 'q2',
    type: 'ordering',
    categoryId: 'tradities',
    category: 'Kersttradities',
    question: 'Zet deze december-momenten in de juiste volgorde op de kalender!',
    orderHint: 'Van vroeg in december naar laat',
    items: ['Pakjesavond', 'Kortste dag van het jaar', 'Kerstavond', 'Oudjaarsavond'],
    timeLimit: 24,
    explanation:
      '5 december → 21 december (winterzonnewende) → 24 december → 31 december. De gezelligste maand van het jaar!',
  },
  {
    id: 'q3',
    type: 'estimation',
    categoryId: 'tradities',
    category: 'Kersttradities',
    question: 'Hoe hoog (in hele meters) is de Gerbrandytoren in IJsselstein — beter bekend als De Grootste Kerstboom ter Wereld?',
    correctAnswer: 367,
    unit: 'meter',
    tolerance: 90,
    timeLimit: 24,
    explanation:
      'De zendmast is 366,8 meter hoog en wordt sinds 1992 bijna elk jaar met honderden lampen omgetoverd tot de grootste kerstboom ter wereld.',
  },

  // === KERSTFILMS ===
  {
    id: 'q4',
    type: 'emoji_riddle',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'Raad de beroemde kerstfilm aan de hand van de emoji’s! Hoe sneller, hoe meer punten!',
    emojis: ['👦', '🏠', '😱', '🎄'],
    options: ['Elf', 'Home Alone', 'The Polar Express', 'The Grinch'],
    correctAnswer: 1,
    timeLimit: 22,
    explanation:
      'Kevin McCallister blijft alleen thuis terwijl zijn familie naar Parijs vliegt — dé klassieker uit 1990!',
  },
  {
    id: 'q5',
    type: 'ordering',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'Zet deze kerstfilms van OUDSTE naar NIEUWSTE bioscooprelease!',
    orderHint: 'Van oudste naar nieuwste film',
    items: ['Home Alone', 'Love Actually', 'The Polar Express', 'Klaus'],
    timeLimit: 26,
    explanation:
      'Home Alone (1990), Love Actually (2003), The Polar Express (2004) en Netflix-parel Klaus (2019).',
  },
  {
    id: 'q6',
    type: 'estimation',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'In welk jaar verscheen de allereerste "Home Alone"-film met Kevin McCallister in de bioscoop?',
    correctAnswer: 1990,
    unit: 'jaar',
    tolerance: 12,
    timeLimit: 22,
    image: './images/home-alone-huis.svg',
    imageAlt: 'Een besneeuwd rood bakstenen huis vol feestelijke kerstverlichting',
    explanation:
      'Home Alone ging in november 1990 in première en groeide uit tot een van de grootste kerstklassiekers aller tijden.',
  },

  // === KERSTMUZIEK ===
  {
    id: 'q7',
    type: 'emoji_riddle',
    categoryId: 'muziek',
    category: 'Kerstmuziek',
    question: 'Welke wereldberoemde kersthit beelden deze emoji’s uit?',
    emojis: ['💔', '🎁', '📅', '🎄'],
    options: [
      'All I Want for Christmas Is You',
      'Last Christmas',
      'Driving Home for Christmas',
      'Jingle Bell Rock',
    ],
    correctAnswer: 1,
    timeLimit: 22,
    explanation:
      '"Last Christmas, I gave you my heart…" — de tijdloze hit van Wham! uit 1984.',
  },
  {
    id: 'q8',
    type: 'multiple_choice',
    categoryId: 'muziek',
    category: 'Kerstmuziek',
    question: 'Over welk huisdier zingt cabaretier Youp van ’t Hek in zijn beroemde Nederlandse kerstklassieker uit 1978?',
    options: ['Een kalkoen', 'Een kerstkonijn', 'Een gans', 'Een varkentje'],
    correctAnswer: 1,
    timeLimit: 18,
    explanation:
      'Flappie was natuurlijk het geliefde zwarte konijn — een klassieker die elk jaar weer in de Nederlandse Top 2000 staat!',
  },
  {
    id: 'q9',
    type: 'estimation',
    categoryId: 'muziek',
    category: 'Kerstmuziek',
    question: 'Hoeveel seconden duurt de officiële albumversie van "All I Want for Christmas Is You" van Mariah Carey?',
    correctAnswer: 241,
    unit: 'seconden',
    tolerance: 45,
    timeLimit: 24,
    image: './images/kerst-plaat.svg',
    imageAlt: 'Een glanzende gouden kerst-vinylplaat met muzieknoten en sterretjes',
    explanation:
      'Het nummer duurt precies 4 minuten en 1 seconde — oftewel 241 seconden puur kerstplezier!',
  },

  // === WINTER & NATUUR ===
  {
    id: 'q10',
    type: 'true_false',
    categoryId: 'natuur',
    category: 'Winter & Natuur',
    question: 'Alle rendieren van de Kerstman die in december nog een gewei dragen, zijn waarschijnlijk vrouwtjes.',
    correctAnswer: true,
    timeLimit: 16,
    explanation:
      'Waar! Mannetjesrendieren verliezen hun gewei meestal in november of begin december, terwijl vrouwtjes hun gewei de hele winter houden.',
  },
  {
    id: 'q11',
    type: 'multiple_choice',
    categoryId: 'natuur',
    category: 'Winter & Natuur',
    question: 'Hoeveel rendieren trekken de slee van de Kerstman als je Rudolph met de rode neus meetelt?',
    options: ['6 rendieren', '8 rendieren', '9 rendieren', '12 rendieren'],
    correctAnswer: 2,
    timeLimit: 18,
    explanation:
      'Dasher, Dancer, Prancer, Vixen, Comet, Cupid, Donner, Blitzen én Rudolph maken samen precies 9 rendieren!',
  },
  {
    id: 'q12',
    type: 'true_false',
    categoryId: 'natuur',
    category: 'Winter & Natuur',
    question: 'Volgens het KNMI spreek je in Nederland pas van een officiële "witte kerst" als er op zowel Eerste als Tweede Kerstdag sneeuw ligt in De Bilt.',
    correctAnswer: true,
    timeLimit: 18,
    explanation:
      'Waar! Op beide kerstdagen moet er om 09:00 uur ’s ochtends een gesloten sneeuwdek liggen bij het KNMI in De Bilt. Dat gebeurde voor het laatst in 2010!',
  },

  // === LEKKERS OP TAFEL ===
  {
    id: 'q13',
    type: 'multiple_choice',
    categoryId: 'eten',
    category: 'Lekkers op tafel',
    question: 'Hoe heet het traditionele Nederlandse kerstbrood met amandelspijs, rozijnen en poedersuiker?',
    options: ['Panettone', 'Speculaasbrood', 'Kerststol', 'Krentenwegge'],
    correctAnswer: 2,
    timeLimit: 18,
    explanation:
      'De kerststol is in Nederland onmisbaar bij het kerstontbijt of de kerstbrunch — natuurlijk met een flinke laag roomboter.',
  },
  {
    id: 'q14',
    type: 'true_false',
    categoryId: 'eten',
    category: 'Lekkers op tafel',
    question: 'In Japan bestellen miljoenen gezinnen weken van tevoren een emmer gefrituurde kip van KFC voor het kerstdiner.',
    correctAnswer: true,
    timeLimit: 16,
    image: './images/kerstdiner-japan.svg',
    imageAlt: 'Een feestelijke kersttafel met een rode kip-emmer en kerststerren',
    explanation:
      'Helemaal waar! Sinds een slimme reclamecampagne in 1974 ("Kurisumasu ni wa Kentakkii!") is KFC dé kersttraditie in Japan.',
  },

  // === EIGEN / FAMILIE (Stemrondes!) ===
  {
    id: 'q15',
    type: 'family_vote',
    categoryId: 'familie',
    category: 'Eigen / Familie',
    question: 'Wie van de familie staat op kerstavond het langst in de keuken óf bemoeit zich het meest met het gourmetten?',
    timeLimit: 20,
    explanation:
      'De meerderheid beslist! Iedereen die op de meest gekozen persoon stemde pakt de punten.',
  },
  {
    id: 'q16',
    type: 'family_vote',
    categoryId: 'familie',
    category: 'Eigen / Familie',
    question: 'Wie van ons heeft dit jaar stiekem het meest uitgekeken naar het uitpakken van de kerstcadeautjes?',
    timeLimit: 20,
    explanation:
      'Eerlijk zeggen: stiekem schudden aan de pakjes onder de boom hoort er natuurlijk gewoon bij!',
  },
];
