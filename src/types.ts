export type MethodType = 'espresso' | 'v60' | 'switch' | 'aeropress' | 'french' | 'moka' | 'other';
export type GrinderType = 'manual' | 'electric';

export interface Coffee {
  id: string;
  brand: string; // prăjitoria / brandul
  name: string; // numele cafelei de pe pungă
  origin: string; // țara
  region: string;
  producer: string; // fermă, stație de spălare, producător
  process: string;
  varietal: string;
  roastLevel: string;
  roastDate: string; // YYYY-MM-DD
  altitude: string;
  tastingNotes: string;
  weight: string; // grame, așa cum scrie pe pungă
  comments: string;
  photo?: string; // data URL JPEG, micșorat
  finished: boolean;
  bag?: { left: number; at: number } | null; // punga deschisă sau cântărită la `at` (ms), cu `left` grame; fără ea, gramajul de pe pungă
  createdAt: number;
}

/** Cadranul unei râșnițe: numerele de la 0 la count − 1, cu diviziuni între ele, pe o tură completă. */
export interface Dial {
  count: number;
  divisions: number;
}

export interface Grinder {
  id: string;
  name: string;
  type: GrinderType;
  scale: string; // cum se numesc treptele: clicuri, trepte, rotații
  step: number; // pasul butoanelor +/-
  higherIsFiner?: boolean; // la unele râșnițe numărul mai mare înseamnă mai fin (implicit: mai grosier)
  dial?: Dial | null; // cadranul gradat (ca la Eureka Mignon); null = fără, lipsă = după nume
  notes: string;
  archived?: number | null; // în arhivă din (ms): nu mai apare la preparate noi, istoricul rămâne
  createdAt: number;
}

export interface MethodDefaults {
  dose?: number;
  water?: number;
  yield?: number;
  time?: number;
  temp?: number;
}

export type CareKind = 'descale' | 'service' | 'backflush';

/** O operație de întreținere a espressorului, repetată la câteva zile. */
export interface CareTask {
  last: string | null; // YYYY-MM-DD, ultima dată când ai făcut-o
  every: number; // zile între două
  alarm: boolean;
  at: string; // HH:MM, ora la care sună alarma
  dueAt: string | null; // ISO: când sună alarma, calculat pe telefon (în fusul tău orar); îl citește serverul
  history: string[]; // datele de dinainte, cele mai noi primele
}

export type Care = Partial<Record<CareKind, CareTask>>;

export interface Method {
  id: string;
  type: MethodType;
  name: string;
  notes: string;
  defaults: MethodDefaults;
  care?: Care; // doar la espresso: întreținerea espressorului
  baskets?: string[]; // doar la espresso: sitele tale pentru portafiltru, scrise de tine
  recipes?: Recipe[]; // rețetele tale pentru tipul ăsta de metodă
  archived?: number | null; // în arhivă din (ms): nu mai apare la preparate noi, istoricul și rețetele rămân
  createdAt: number;
}

/**
 * O rețetă: una din cele incluse (src/recipes.ts) sau una a ta, păstrată pe metodă.
 * temp/time: un număr îl completează, null golește câmpul, lipsa lui păstrează ce era.
 */
export interface Recipe {
  id: string; // la rețetele tale începe cu „my-”
  name: string;
  dose: number;
  water?: number; // apă (metodele cu apă separată)
  yield?: number; // băutură (espresso)
  temp?: number | null;
  time?: number | null; // secunde
  grind: string; // descrierea râșnirii
  outText?: string;
  tempText?: string;
  timeText?: string;
  steps: string;
  guide?: string; // pașii cu timp pentru cronometru, „0:45 Toarnă până la 100 g”, câte unul pe rând (la cele incluse: src/guide.ts)
  // Doar la rețetele tale:
  grinderId?: string; // râșnița cu care ai făcut-o
  grindSetting?: string; // treapta de pe râșnița aceea
  base?: string; // rețeta de la care ai pornit
  createdAt?: number;
  valve?: Valve | null; // V60 Switch; null = supapa deschisă tot timpul
}

/** Supapa de la V60 Switch: când o închizi și când o deschizi, în secunde de la începutul preparatului. */
export interface Valve {
  close: number | null; // 0 = închisă de la început; null = nenotat (dacă e notată deschiderea, înseamnă tot 0)
  open: number | null;
  temp?: number | null; // °C, apa turnată pentru imersie, dacă e alta decât la început
  water?: number | null; // g turnate cu supapa închisă, în afară de bloom
}

/** Cum ai turnat la V60 și Switch: bloom-ul, apoi fiecare turnare. */
export interface Pours {
  bloom: { water: number | null; time: number | null } | null; // time: cât a durat bloom-ul, până la prima turnare (s)
  pours: Pour[];
}

export interface Pour {
  water: number | null; // g turnate acum
  wait: number | null; // s de la începutul turnării dinainte (la prima: null, contează bloom-ul)
}

/** Ce schimbi data viitoare, față de preparatul ăsta. */
export interface NextTime {
  grind?: number; // -1 mai fin, 1 mai grosier
  dose?: number; // g
  out?: number; // g de apă (la espresso: yield)
  temp?: number; // °C
  time?: number; // secunde
  steep?: number; // secunde în plus sau în minus la imersie (V60 Switch)
  note?: string;
}

export interface Milk {
  drink: string; // Cappuccino, Flat white…
  type: string; // Vacă, Ovăz…
  amount: number | null; // ml
}

export interface Brew {
  id: string;
  date: number;
  coffeeId: string;
  methodId: string;
  grinderId: string;
  grind: string;
  dose: number | null; // g cafea
  water: number | null; // g apă
  yield: number | null; // g băutură
  time: number | null; // secunde
  temp: number | null; // °C
  rating: number; // 0 = fără notă, 1–5
  taste: number | null; // -2 foarte acru … 2 foarte amar
  flavors?: string[]; // dulce, fructat, floral…
  milk?: Milk | null; // doar la espresso
  basket?: string; // doar la espresso: filtrul (sita) din portafiltru
  wdt?: boolean | null; // doar la espresso: ai folosit WDT (null = nenotat)
  valve?: Valve | null; // doar la V60 Switch: când ai închis și deschis supapa
  pours?: Pours | null; // doar la V60 și Switch: bloom-ul și turnările
  recipe?: string | null; // id-ul rețetei de pornire (inclusă sau a ta)
  next?: NextTime | null; // ce ți-ai propus să schimbi data viitoare
  notes: string;
  createdAt: number;
}

export type CoffeeFields = Omit<Coffee, 'id' | 'photo' | 'finished' | 'createdAt' | 'bag'>;

export interface Backup {
  app: 'jurnal-cafea';
  version: 1;
  exportedAt: string;
  coffees: Coffee[];
  grinders: Grinder[];
  methods: Method[];
  brews: Brew[];
}
