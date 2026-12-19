/**
 * Club name reconciliation between football-data.co.uk CSVs, clubelo.com and the
 * display names MatchQuant shows. Everything is matched on a normalised form
 * (lower-case, accents and punctuation stripped) after the alias maps below.
 */
export const DIVISIONS = { E0: 'Premier League', SP1: 'La Liga', D1: 'Bundesliga', I1: 'Serie A', F1: 'Ligue 1', N1: 'Eredivisie', P1: 'Primeira Liga' };
export const FEDERATION_OF = { E0: 'ENG', SP1: 'ESP', D1: 'GER', I1: 'ITA', F1: 'FRA', N1: 'NED', P1: 'POR' };

export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');

/** football-data.co.uk name -> display name */
export const CSV_NAMES = {
  'Man City': 'Manchester City', 'Man United': 'Manchester United', "Nott'm Forest": 'Nottingham Forest', Wolves: 'Wolverhampton Wanderers', Tottenham: 'Tottenham Hotspur', 'West Ham': 'West Ham United', Newcastle: 'Newcastle United', Leeds: 'Leeds United',
  'Ath Bilbao': 'Athletic Bilbao', 'Ath Madrid': 'Atletico Madrid', Betis: 'Real Betis', Sociedad: 'Real Sociedad', Celta: 'Celta Vigo', Espanol: 'Espanyol', Alaves: 'Deportivo Alaves', Vallecano: 'Rayo Vallecano', Oviedo: 'Real Oviedo',
  'Ein Frankfurt': 'Eintracht Frankfurt', Leverkusen: 'Bayer Leverkusen', Dortmund: 'Borussia Dortmund', "M'gladbach": 'Borussia Monchengladbach', 'FC Koln': 'FC Koln', Hamburg: 'Hamburger SV', 'St Pauli': 'St. Pauli', Heidenheim: 'Heidenheim', Wolfsburg: 'Wolfsburg',
  Inter: 'Inter Milan', Milan: 'AC Milan', Roma: 'AS Roma', Verona: 'Hellas Verona',
  'Paris SG': 'Paris Saint-Germain', Marseille: 'Olympique Marseille', Lyon: 'Olympique Lyonnais',
  'PSV Eindhoven': 'PSV Eindhoven', 'AZ Alkmaar': 'AZ Alkmaar', Twente: 'FC Twente', Utrecht: 'FC Utrecht', Groningen: 'FC Groningen', 'For Sittard': 'Fortuna Sittard', Heracles: 'Heracles Almelo', Zwolle: 'PEC Zwolle', Volendam: 'FC Volendam', 'Sparta Rotterdam': 'Sparta Rotterdam', Nijmegen: 'NEC Nijmegen', Heerenveen: 'SC Heerenveen', 'NAC Breda': 'NAC Breda',
  'Sp Lisbon': 'Sporting CP', 'Sp Braga': 'SC Braga', Porto: 'FC Porto', Guimaraes: 'Vitoria Guimaraes', Estrela: 'Estrela Amadora', AVS: 'AVS',
};

/** clubelo.com name -> display name (only where it differs from CSV_NAMES' output or the CSV name) */
export const CLUBELO_NAMES = {
  Forest: 'Nottingham Forest', 'Man City': 'Manchester City', 'Man United': 'Manchester United', Tottenham: 'Tottenham Hotspur', Newcastle: 'Newcastle United', Leeds: 'Leeds United', Wolves: 'Wolverhampton Wanderers', 'West Ham': 'West Ham United',
  'Atlético': 'Atletico Madrid', 'Atl�tico': 'Atletico Madrid', Atletico: 'Atletico Madrid', 'Athletic Club': 'Athletic Bilbao', Betis: 'Real Betis', Celta: 'Celta Vigo', Alaves: 'Deportivo Alaves', Santander: 'Racing Santander', Depor: 'Deportivo La Coruna', Oviedo: 'Real Oviedo',
  'Bayern München': 'Bayern Munich', 'Bayern M�nchen': 'Bayern Munich', Dortmund: 'Borussia Dortmund', Leverkusen: 'Bayer Leverkusen', Frankfurt: 'Eintracht Frankfurt', Werder: 'Werder Bremen', 'Köln': 'FC Koln', 'K�ln': 'FC Koln', Gladbach: 'Borussia Monchengladbach', Hamburg: 'Hamburger SV',
  Internazionale: 'Inter Milan', Milan: 'AC Milan', Roma: 'AS Roma', Verona: 'Hellas Verona',
  'Paris SG': 'Paris Saint-Germain', Marseille: 'Olympique Marseille', Lyon: 'Olympique Lyonnais',
  PSV: 'PSV Eindhoven', AZ: 'AZ Alkmaar', Twente: 'FC Twente', Utrecht: 'FC Utrecht', Groningen: 'FC Groningen', Sittard: 'Fortuna Sittard', Heracles: 'Heracles Almelo', Zwolle: 'PEC Zwolle', Volendam: 'FC Volendam', Sparta: 'Sparta Rotterdam', Nijmegen: 'NEC Nijmegen', Heerenveen: 'SC Heerenveen', Breda: 'NAC Breda',
  Sporting: 'Sporting CP', Braga: 'SC Braga', Porto: 'FC Porto', Guimaraes: 'Vitoria Guimaraes', 'AVS Futebol': 'AVS',
};

export const displayFromCsv = (name) => CSV_NAMES[name] || name;
export const displayFromClubElo = (name) => CLUBELO_NAMES[name] || name.replace(/�/g, '');
