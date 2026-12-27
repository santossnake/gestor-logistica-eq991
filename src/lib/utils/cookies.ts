import Cookies from 'js-cookie';

export interface MilitaryProfile {
  nip: string;
  nome: string;
  posto: string;
  email: string;
  trigramaOuCondutor?: string;
  destinoFuncao?: string;
}

export const POSTOS_FORCA_AEREA = [
  'SOL',
  '2CAB',
  '1CAB',
  'CADJ',
  '2FUR',
  'FUR',
  '2SAR',
  '1SAR',
  'SAJ',
  'SCH',
  'SMOR',
  'ASPOF',
  'ALF',
  'TEN',
  'CAP',
  'MAJ',
  'TCOR',
  'COR',
  'BGEN',
  'MGEN',
  'TGEN',
  'GEN'
];

export const UNIDADES_FORCA_AEREA = [
  'BA2 - Ota (Unidade Base)',
  'BA1 - Sintra (Granja do Marquês)',
  'BA4 - Lajes (Terceira, Açores)',
  'BA5 - Monte Real',
  'BA6 - Montijo',
  'BA11 - Beja',
  'AT1 - Lisboa (Figo Maduro)',
  'AM1 - Porto Santo',
  'Outra Unidade Militar...'
];

const MILITARY_PROFILE_COOKIE_KEY = 'eq991_military_profile';
const ADMIN_AUTH_KEY = 'eq991_admin_auth';
const ADMIN_TRIGRAMA_KEY = 'eq991_user_trigrama';
const ADMIN_NAME_KEY = 'eq991_user_nome';

export const getStoredMilitaryProfile = (): MilitaryProfile => {
  if (typeof window === 'undefined') {
    return { nip: '', nome: '', posto: '', email: '', trigramaOuCondutor: '', destinoFuncao: '' };
  }

  try {
    const storedCookie = Cookies.get(MILITARY_PROFILE_COOKIE_KEY);
    if (storedCookie) {
      return JSON.parse(storedCookie);
    }
    const storedLocal = localStorage.getItem(MILITARY_PROFILE_COOKIE_KEY);
    if (storedLocal) {
      return JSON.parse(storedLocal);
    }
  } catch (err) {
    console.error('Erro ao ler perfil do militar:', err);
  }

  return { nip: '', nome: '', posto: '', email: '', trigramaOuCondutor: '', destinoFuncao: '' };
};

export const saveMilitaryProfile = (profile: MilitaryProfile): void => {
  if (typeof window === 'undefined') return;

  try {
    const dataStr = JSON.stringify(profile);
    Cookies.set(MILITARY_PROFILE_COOKIE_KEY, dataStr, { expires: 30, path: '/' });
    localStorage.setItem(MILITARY_PROFILE_COOKIE_KEY, dataStr);
  } catch (err) {
    console.error('Erro ao gravar perfil do militar:', err);
  }
};

export function getAdminSession(): { isAuthenticated: boolean; trigrama: string; nome: string } {
  if (typeof window === 'undefined') {
    return { isAuthenticated: false, trigrama: '', nome: '' };
  }
  const isAuthenticated = localStorage.getItem(ADMIN_AUTH_KEY) === 'true';
  const trigrama = localStorage.getItem(ADMIN_TRIGRAMA_KEY) || '';
  const nome = localStorage.getItem(ADMIN_NAME_KEY) || '';
  return { isAuthenticated, trigrama, nome };
}

export function setAdminSession(trigrama: string, nome?: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ADMIN_AUTH_KEY, 'true');
  localStorage.setItem(ADMIN_TRIGRAMA_KEY, trigrama.toUpperCase());
  if (nome) localStorage.setItem(ADMIN_NAME_KEY, nome);
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(ADMIN_AUTH_KEY);
  localStorage.removeItem(ADMIN_TRIGRAMA_KEY);
  localStorage.removeItem(ADMIN_NAME_KEY);
}

export function isReservationOverlapping(
  start1: string | Date,
  end1: string | Date,
  start2: string | Date,
  end2: string | Date
): boolean {
  const s1 = new Date(start1).getTime();
  const e1 = new Date(end1).getTime();
  const s2 = new Date(start2).getTime();
  const e2 = new Date(end2).getTime();

  return s1 < e2 && e1 > s2;
}
