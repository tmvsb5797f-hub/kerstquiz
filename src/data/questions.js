/**
 * ============================================================================
 *  DE GROTE KERSTQUIZ — CATEGORIEËN & VRAGENBESTAND
 * ============================================================================
 *
 *  Je kunt vragen direct in de app toevoegen via "Vragen beheren",
 *  óf ze permanent hieronder aanpassen voor GitHub Pages.
 *
 *  ONDERSTEUNDE VRAAGTYPES (`type`):
 *  1. 'multiple_choice'  -> options: [4 antwoorden], correctAnswer: 0..3
 *  2. 'true_false'       -> correctAnswer: true | false
 *  3. 'estimation'       -> correctAnswer: getal, unit: 'meter' | 'jaar' | ...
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
    type: 'estimation',
    categoryId: 'tradities',
    category: 'Kersttradities',
    question: 'Hoe hoog (in hele meters) is de Gerbrandytoren in IJsselstein — beter bekend als De Grootste Kerstboom ter Wereld?',
    correctAnswer: 367,
    unit: 'meter',
    tolerance: 90,
    timeLimit: 25,
    explanation:
      'De zendmast is 366,8 meter hoog en wordt sinds 1992 bijna elk jaar met honderden lampen omgetoverd tot de grootste kerstboom ter wereld.',
  },
  {
    id: 'q3',
    type: 'true_false',
    categoryId: 'tradities',
    category: 'Kersttradities',
    question: 'In Nederland is Tweede Kerstdag (26 december) een officiële nationale feestdag, maar in de Verenigde Staten meestal een gewone werkdag.',
    correctAnswer: true,
    timeLimit: 16,
    explanation:
      'Waar! In de VS vieren ze vooral Christmas Eve en Christmas Day (25 december); 26 december is daar geen federale feestdag.',
  },

  // === KERSTFILMS ===
  {
    id: 'q4',
    type: 'estimation',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'In welk jaar verscheen de allereerste "Home Alone"-film met Kevin McCallister in de bioscoop?',
    correctAnswer: 1990,
    unit: 'jaar',
    tolerance: 12,
    timeLimit: 24,
    image: './images/home-alone-huis.svg',
    imageAlt: 'Een besneeuwd rood bakstenen huis vol feestelijke kerstverlichting',
    explanation:
      'Home Alone ging in november 1990 in première en groeide uit tot een van de grootste kerstklassiekers aller tijden.',
  },
  {
    id: 'q5',
    type: 'multiple_choice',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'In welke bekende kerstfilm stapt een jongen op kerstavond aan boord van een magische stoomtrein naar de Noordpool?',
    options: ['Elf', 'The Polar Express', 'Klaus', 'The Holiday'],
    correctAnswer: 1,
    timeLimit: 18,
    explanation:
      'In The Polar Express (2004) vertrekt de trein vlak voor middernacht rechtstreeks naar de werkplaats van de Kerstman.',
  },
  {
    id: 'q6',
    type: 'multiple_choice',
    categoryId: 'films',
    category: 'Kerstfilms',
    question: 'Welke groene mopperkont probeert in het dorp Whoville alle kerstcadeaus en versieringen te stelen?',
    options: ['Scrooge', 'De Grinch', 'Jack Skellington', 'Krampus'],
    correctAnswer: 1,
    timeLimit: 18,
    explanation:
      'De Grinch, bedacht door Dr. Seuss in 1957, woont boven Whoville maar ontdekt uiteindelijk toch de echte warmte van Kerstmis.',
  },

  // === KERSTMUZIEK ===
  {
    id: 'q7',
    type: 'multiple_choice',
    categoryId: 'muziek',
    category: 'Kerstmuziek',
    question: 'Welke wereldberoemde kersthit van Mariah Carey kwam oorspronkelijk uit in 1994?',
    options: [
      'Last Christmas',
      'All I Want for Christmas Is You',
      'Driving Home for Christmas',
      'Santa Tell Me',
    ],
    correctAnswer: 1,
    timeLimit: 18,
    explanation:
      'Mariah Carey schreef en nam "All I Want for Christmas Is You" in 1994 op. Sindsdien keert het nummer elk jaar terug bovenaan de hitlijsten.',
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
    timeLimit: 25,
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
];
