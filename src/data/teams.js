/**
 * Seeded team database.
 * elo: strength rating. attack/defense: goal multipliers (defense < 1 = harder to score against).
 * drawBias: >1 raises the draw probability for that team's matches.
 */
export const LEAGUES = ['Premier League', 'La Liga', 'Bundesliga', 'Ligue 1', 'Serie A', 'Kenyan & African', 'Custom'];

export const INITIAL_TEAMS = [
  // Premier League
  { id: 'ars', name: 'Arsenal', league: 'Premier League', elo: 1940, attack: 1.55, defense: 0.72, drawBias: 0.90 },
  { id: 'mci', name: 'Manchester City', league: 'Premier League', elo: 1910, attack: 1.62, defense: 0.85, drawBias: 0.88 },
  { id: 'bha', name: 'Brighton', league: 'Premier League', elo: 1850, attack: 1.48, defense: 0.76, drawBias: 0.95 },
  { id: 'liv', name: 'Liverpool', league: 'Premier League', elo: 1880, attack: 1.45, defense: 0.80, drawBias: 0.90 },
  { id: 'bre', name: 'Brentford', league: 'Premier League', elo: 1835, attack: 1.50, defense: 0.88, drawBias: 0.94 },
  { id: 'hul', name: 'Hull City', league: 'Premier League', elo: 1760, attack: 1.25, defense: 0.90, drawBias: 1.02 },
  { id: 'lee', name: 'Leeds United', league: 'Premier League', elo: 1765, attack: 1.22, defense: 0.86, drawBias: 1.00 },
  { id: 'che', name: 'Chelsea', league: 'Premier League', elo: 1820, attack: 1.52, defense: 1.05, drawBias: 0.95 },
  { id: 'avl', name: 'Aston Villa', league: 'Premier League', elo: 1810, attack: 1.42, defense: 0.98, drawBias: 0.96 },
  { id: 'new', name: 'Newcastle United', league: 'Premier League', elo: 1825, attack: 1.38, defense: 0.94, drawBias: 0.98 },
  { id: 'bou', name: 'Bournemouth', league: 'Premier League', elo: 1775, attack: 1.30, defense: 1.00, drawBias: 0.97 },
  { id: 'tot', name: 'Tottenham Hotspur', league: 'Premier League', elo: 1790, attack: 1.28, defense: 0.95, drawBias: 0.93 },
  { id: 'eve', name: 'Everton', league: 'Premier League', elo: 1745, attack: 1.15, defense: 0.98, drawBias: 1.06 },
  { id: 'nfo', name: 'Nottingham Forest', league: 'Premier League', elo: 1730, attack: 1.12, defense: 1.02, drawBias: 1.05 },
  { id: 'cov', name: 'Coventry City', league: 'Premier League', elo: 1710, attack: 1.14, defense: 1.18, drawBias: 1.00 },
  { id: 'ful', name: 'Fulham', league: 'Premier League', elo: 1720, attack: 1.10, defense: 1.02, drawBias: 1.04 },
  { id: 'sun', name: 'Sunderland', league: 'Premier League', elo: 1705, attack: 1.05, defense: 1.08, drawBias: 1.04 },
  { id: 'ips', name: 'Ipswich Town', league: 'Premier League', elo: 1695, attack: 1.15, defense: 1.22, drawBias: 1.01 },
  { id: 'mun', name: 'Manchester United', league: 'Premier League', elo: 1740, attack: 1.22, defense: 1.20, drawBias: 1.02 },
  { id: 'cry', name: 'Crystal Palace', league: 'Premier League', elo: 1700, attack: 1.18, defense: 1.28, drawBias: 1.03 },

  // Major European clubs
  { id: 'rma', name: 'Real Madrid', league: 'La Liga', elo: 1938, attack: 1.56, defense: 0.78, drawBias: 0.86 },
  { id: 'bar', name: 'Barcelona', league: 'La Liga', elo: 1905, attack: 1.54, defense: 0.88, drawBias: 0.85 },
  { id: 'atm', name: 'Atletico Madrid', league: 'La Liga', elo: 1840, attack: 1.23, defense: 0.81, drawBias: 1.06 },
  { id: 'bay', name: 'Bayern Munich', league: 'Bundesliga', elo: 1918, attack: 1.59, defense: 0.84, drawBias: 0.84 },
  { id: 'bvb', name: 'Dortmund', league: 'Bundesliga', elo: 1818, attack: 1.34, defense: 1.03, drawBias: 0.94 },
  { id: 'psg', name: 'PSG', league: 'Ligue 1', elo: 1882, attack: 1.49, defense: 0.83, drawBias: 0.88 },
  { id: 'int', name: 'Inter Milan', league: 'Serie A', elo: 1888, attack: 1.43, defense: 0.76, drawBias: 0.94 },
  { id: 'mil', name: 'AC Milan', league: 'Serie A', elo: 1818, attack: 1.27, defense: 0.96, drawBias: 1.00 },
  { id: 'juv', name: 'Juventus', league: 'Serie A', elo: 1812, attack: 1.17, defense: 0.82, drawBias: 1.13 },

  // Kenyan & African clubs
  { id: 'gor', name: 'Gor Mahia', league: 'Kenyan & African', elo: 1630, attack: 1.20, defense: 0.86, drawBias: 1.05 },
  { id: 'afc', name: 'AFC Leopards', league: 'Kenyan & African', elo: 1580, attack: 1.03, defense: 1.01, drawBias: 1.12 },
  { id: 'tus', name: 'Tusker FC', league: 'Kenyan & African', elo: 1595, attack: 1.07, defense: 0.95, drawBias: 1.10 },
  { id: 'ahl', name: 'Al Ahly', league: 'Kenyan & African', elo: 1750, attack: 1.32, defense: 0.79, drawBias: 0.94 },
  { id: 'mam', name: 'Mamelodi Sundowns', league: 'Kenyan & African', elo: 1728, attack: 1.28, defense: 0.82, drawBias: 0.95 },
];

/** Lower-case aliases used by Quick Paste to resolve team names. */
export const TEAM_ALIASES = {
  spurs: 'tot',
  tottenham: 'tot',
  'man city': 'mci',
  'manchester c': 'mci',
  'man utd': 'mun',
  'man united': 'mun',
  'manchester u': 'mun',
  forest: 'nfo',
  'nottm forest': 'nfo',
  'nottingham': 'nfo',
  villa: 'avl',
  newcastle: 'new',
  palace: 'cry',
  'crystal palace': 'cry',
  leeds: 'lee',
  hull: 'hul',
  coventry: 'cov',
  ipswich: 'ips',
  brighton: 'bha',
  'brighton & hove albion': 'bha',
  bournemouth: 'bou',
  'afc bournemouth': 'bou',
  'borussia dortmund': 'bvb',
  dortmund: 'bvb',
  'paris saint germain': 'psg',
  'paris saint-germain': 'psg',
  'paris sg': 'psg',
  paris: 'psg',
  inter: 'int',
  'inter milan': 'int',
  internazionale: 'int',
  milan: 'mil',
  juve: 'juv',
  atletico: 'atm',
  'atletico madrid': 'atm',
  'atlético madrid': 'atm',
  'atlético': 'atm',
  'real madrid': 'rma',
  barca: 'bar',
  'barça': 'bar',
  bayern: 'bay',
  'bayern münchen': 'bay',
  'bayern munchen': 'bay',
  gor: 'gor',
  'gor mahia': 'gor',
  'k\'ogalo': 'gor',
  ingwe: 'afc',
  leopards: 'afc',
  tusker: 'tus',
  sundowns: 'mam',
  'mamelodi': 'mam',
  ahly: 'ahl',
  'al-ahly': 'ahl',
};

/** Default 13-leg sample slate used by the "Load sample" action. */
export const SAMPLE_13_PAIRINGS = [
  ['bre', 'ars'],
  ['liv', 'tot'],
  ['mci', 'che'],
  ['bha', 'avl'],
  ['new', 'mun'],
  ['lee', 'hul'],
  ['rma', 'atm'],
  ['int', 'juv'],
  ['bay', 'bvb'],
  ['psg', 'bar'],
  ['gor', 'afc'],
  ['tus', 'gor'],
  ['ahl', 'mam'],
];

export const DEFAULT_OVERRIDES = Object.freeze({
  homeStrikerOut: false,
  awayStrikerOut: false,
  homeRotation: false,
  awayRotation: false,
  derbyVariance: false,
  heavyPitch: false,
  forcePick: 'AUTO',
});

export const PICK_OPTIONS = ['AUTO', '1', 'X', '2', '1X', 'X2', '12'];

export const TEAM_LIMITS = Object.freeze({
  elo: { min: 1000, max: 2400 },
  attack: { min: 0.5, max: 2.5 },
  defense: { min: 0.5, max: 2.2 },
  drawBias: { min: 0.7, max: 1.35 },
});
