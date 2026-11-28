const MALE_FIRST = [
  'Adi', 'Bima', 'Eko', 'Galih', 'Indra', 'Joko', 'Oka', 'Raka', 'Tono', 'Wahyu',
  'Arif', 'Cakra', 'Hendra', 'Jaya', 'Lukman', 'Niko', 'Oscar', 'Rendi', 'Tirta', 'Umar',
  'Wira', 'Yusuf', 'Zaki', 'Bagas', 'Dimas', 'Fajar', 'Gilang', 'Hafiz', 'Ivan', 'Krisna',
];

const FEMALE_FIRST = [
  'Citra', 'Dewi', 'Fitri', 'Hana', 'Kartika', 'Laras', 'Maya', 'Nanda', 'Putri', 'Sari',
  'Umi', 'Vina', 'Yani', 'Zahra', 'Bella', 'Dian', 'Eka', 'Farah', 'Gita', 'Intan',
  'Kirana', 'Mira', 'Prita', 'Sinta', 'Vera', 'Anisa', 'Ayu', 'Bunga', 'Cinta', 'Lestari',
];

const LAST = [
  'Pratama', 'Wijaya', 'Santoso', 'Halim', 'Nugroho', 'Saputra', 'Kurniawan', 'Hartono',
  'Setiawan', 'Anggraini', 'Mahendra', 'Purnama', 'Susanto', 'Wibowo', 'Lestari', 'Ramadhan',
  'Firmansyah', 'Gunawan', 'Hidayat', 'Iskandar', 'Jatmiko', 'Kusuma', 'Mulyadi', 'Nurdin',
];

export function randomFamilyName(rand: () => number): string {
  return LAST[Math.floor(rand() * LAST.length)];
}

export function randomGivenName(rand: () => number, sex: 'male' | 'female'): string {
  const pool = sex === 'female' ? FEMALE_FIRST : MALE_FIRST;
  return pool[Math.floor(rand() * pool.length)];
}

export function randomName(rand: () => number): string {
  const sex = rand() > 0.5 ? 'female' : 'male';
  return `${randomGivenName(rand, sex)} ${randomFamilyName(rand)}`;
}

export function randomCitizenName(rand: () => number, sex: 'male' | 'female', familyName?: string): string {
  return `${randomGivenName(rand, sex)} ${familyName ?? randomFamilyName(rand)}`;
}

export const COMPANY_NAMES = {
  greenfield: ['Ladang Hijau Co.', 'Greenfield Harvest', 'Sawah Makmur'],
  ironvale: ['Vulcan Works', 'Ironvale Foundry', 'Baja Nusantara'],
  porttown: ['Harbor Lines', 'Porttown Traders', 'Samudra Logistik'],
};

export const PLAYER_COMPANY_NAMES = [
  'Nordwind Holdings', 'Cendana Capital', 'Meridian Ventures', 'Aurora Group',
];

export const SHIP_DEST_LABEL: Record<string, string> = {
  greenfield: 'Greenfield',
  ironvale: 'Ironvale',
  porttown: 'Porttown',
};
