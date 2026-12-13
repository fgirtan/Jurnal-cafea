export type MethodType = 'espresso' | 'v60' | 'aeropress' | 'french' | 'moka' | 'other';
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
  createdAt: number;
}

export interface Grinder {
  id: string;
  name: string;
  type: GrinderType;
  scale: string; // cum se numesc treptele: clicuri, trepte, rotații
  step: number; // pasul butoanelor +/-
  notes: string;
  createdAt: number;
}

export interface MethodDefaults {
  dose?: number;
  water?: number;
  yield?: number;
  time?: number;
  temp?: number;
}

export interface Method {
  id: string;
  type: MethodType;
  name: string;
  notes: string;
  defaults: MethodDefaults;
  createdAt: number;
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
  recipe?: string | null; // id-ul rețetei de pornire (src/recipes.ts)
  notes: string;
  createdAt: number;
}

export type CoffeeFields = Omit<Coffee, 'id' | 'photo' | 'finished' | 'createdAt'>;

export interface Backup {
  app: 'jurnal-cafea';
  version: 1;
  exportedAt: string;
  coffees: Coffee[];
  grinders: Grinder[];
  methods: Method[];
  brews: Brew[];
}
