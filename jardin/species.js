// Les graines du jardin, avec des durées proches de la réalité (en jours).
// stages : [germination, plantule, jeune plante, floraison (ou null), récolte]
// dry    : heures pour qu'une terre pleine d'eau sèche complètement (plante adulte, mi-ombre)
// wet    : humidité idéale du sol [minimum, maximum], en %
// light  : 'sun' (plein soleil), 'half' (mi-ombre) ou 'shade' (ombre)
// pest   : 'puceron', 'limace' ou null
// regrow : après une récolte, la plante repart de ce jour au lieu d'être arrachée
// crop   : ce qu'on récolte [minimum, maximum], au singulier et au pluriel

export const SPECIES = {
  cresson: {
    name: 'Cresson',
    msgs: { 5: 'Le cresson est prêt à couper !' },
    latin: 'Lepidium sativum',
    stages: [1.5, 3, 5, null, 8],
    dry: 26, wet: [45, 95], soggyHarm: 0.2,
    light: 'half', pest: null,
    crop: [1, 1, 'barquette de cresson', 'barquettes de cresson'],
    color: '#7cc04b',
    short: 'Le plus rapide : prêt en une semaine.',
    about: 'Le cresson alénois germe en un ou deux jours et se coupe au bout d’une semaine environ. Il lui faut une terre toujours humide.',
    tips: ['Arrose-le tous les jours : il ne doit jamais sécher.', 'Il supporte même d’avoir les pieds un peu dans l’eau.'],
  },
  radis: {
    name: 'Radis',
    msgs: { 5: 'Les radis sont bien ronds : prêts à récolter !' },
    latin: 'Raphanus sativus',
    stages: [4, 9, 16, null, 25],
    dry: 44, wet: [35, 85],
    light: 'sun', pest: 'limace',
    crop: [4, 6, 'radis', 'radis'],
    color: '#5a9e3a',
    short: 'Rond et rouge en 3 à 4 semaines.',
    about: 'Les radis lèvent en 4 jours environ et se récoltent au bout de 3 à 4 semaines. Ils aiment le soleil et une terre fraîche.',
    tips: ['Une terre trop sèche les rend creux et piquants.', 'Les limaces adorent leurs feuilles : elles sortent la nuit.'],
  },
  laitue: {
    name: 'Laitue',
    msgs: { 5: 'La laitue a formé une belle pomme : prête à récolter !' },
    latin: 'Lactuca sativa',
    stages: [5, 12, 25, null, 50],
    dry: 40, wet: [40, 88],
    light: 'half', pest: 'limace',
    crop: [1, 1, 'laitue', 'laitues'],
    color: '#8fcf5a',
    short: 'Une belle salade en 7 semaines environ.',
    about: 'La laitue germe en moins d’une semaine et forme une pomme au bout de 7 semaines environ. Elle préfère la mi-ombre : le plein soleil la fatigue.',
    tips: ['Garde la terre fraîche, surtout quand il fait chaud.', 'Surveille les limaces, qui viennent la grignoter la nuit.'],
  },
  basilic: {
    name: 'Basilic',
    msgs: { 5: 'Le basilic est assez touffu pour être cueilli !' },
    latin: 'Ocimum basilicum',
    stages: [7, 15, 28, null, 45],
    dry: 60, wet: [25, 75], soggyHarm: 0.7,
    light: 'sun', pest: 'puceron',
    regrow: 35,
    crop: [1, 1, 'bouquet de basilic', 'bouquets de basilic'],
    color: '#3d9b35',
    short: 'Il adore la chaleur et repousse après la cueillette.',
    about: 'Le basilic lève en une semaine environ. Au bout de 6 semaines, on cueille ses feuilles et il repousse. Il adore le plein soleil mais déteste avoir les pieds dans l’eau.',
    tips: ['Laisse la terre sécher un peu entre deux arrosages.', 'Trop d’eau fait pourrir ses racines.'],
  },
  tournesol: {
    name: 'Tournesol',
    msgs: { 4: 'Un bouton floral apparaît au sommet de la tige.', 5: 'La fleur du tournesol est grande ouverte !' },
    latin: 'Helianthus annuus',
    stages: [8, 16, 35, 55, 75],
    dry: 52, wet: [25, 85],
    light: 'sun', pest: 'puceron',
    crop: [1, 1, 'tournesol', 'tournesols'],
    color: '#6b9a3a',
    short: 'Il monte haut et sa fleur suit le soleil.',
    about: 'Le tournesol lève en une semaine et monte vite. Son bouton apparaît vers 8 semaines et sa grande fleur jaune s’ouvre au bout de 2 mois et demi environ. Jeune, sa tête suit le soleil de l’est vers l’ouest.',
    tips: ['Donne-lui le plus de soleil possible.', 'Une fois grand, il boit beaucoup : vérifie la terre chaque jour.'],
    stageNames: { 4: 'Bouton floral', 5: 'En fleur' },
  },
  tomate: {
    name: 'Tomate cerise',
    msgs: { 4: 'Les premières fleurs jaunes s’ouvrent.', 5: 'Les tomates cerises sont rouges : prêtes à cueillir !' },
    latin: 'Solanum lycopersicum',
    stages: [7, 18, 35, 55, 85],
    dry: 42, wet: [35, 85],
    light: 'sun', pest: 'puceron',
    regrow: 72,
    crop: [8, 14, 'tomate cerise', 'tomates cerises'],
    color: '#3b7d2e',
    short: 'La plus longue : près de 3 mois, puis elle redonne.',
    about: 'La tomate cerise lève en une semaine, fleurit vers 8 semaines et donne ses premières tomates rouges au bout de 3 mois environ. Ensuite, elle en redonne tant qu’on s’en occupe.',
    tips: ['Arrose au pied, régulièrement, sans détremper la terre.', 'Un tuteur l’aide à tenir debout quand elle grandit.'],
  },
};

export const SPECIES_IDS = Object.keys(SPECIES);

export const STAGE_NAMES = ['Graine', 'Germination', 'Plantule', 'Jeune plante', 'Floraison', 'Prête à récolter'];

export const PEST_NAMES = {
  puceron: ['puceron', 'pucerons'],
  limace: ['limace', 'limaces'],
};
