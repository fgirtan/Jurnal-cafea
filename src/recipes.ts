import type { Grinder, Method, MethodType, Recipe } from './types';
import { getState } from './db';
import { fmtNum, formatTime } from './util';
import { valveLabel } from './methods';

/** Rețetele incluse; ale tale au aceeași formă și stau pe metodă (Method.recipes). */
export type BrewRecipe = Recipe;

export const RECIPES: Partial<Record<MethodType, BrewRecipe[]>> = {
  v60: [
    { id: 'v60-hoffmann', name: 'Hoffmann, Ultimate V60', dose: 30, water: 500, temp: 96, tempText: '95–100°C', time: 210, timeText: '~3:30', grind: 'mediu-fin',
      steps: 'Bloom cu 60 g și swirl, 45 s. Până la 300 g la 1:15. Până la 500 g la 1:45. Amestecă ușor o dată în fiecare sens, apoi swirl. Gata pe la 3:30.' },
    { id: 'v60-hoffmann-1', name: 'Hoffmann, o cană', dose: 15, water: 250, temp: 95, tempText: '~95°C', time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: '5 turnări de câte 50 g: bloom la 0:00 cu swirl, apoi pe la 0:45, 1:10, 1:30 și 1:50. Swirl la final. Gata pe la 3:00.' },
    { id: 'v60-kasuya', name: 'Tetsu Kasuya 4:6', dose: 20, water: 300, temp: 92, time: 210, grind: 'grosier',
      steps: '5 turnări de câte 60 g, la 0:00, 0:45, 1:30, 2:10 și 2:40. Scoți filtrul la 3:30. Primele 40% din apă reglează dulce–acru, ultimele 60% intensitatea.' },
    { id: 'v60-kasuya-dulce', name: '4:6, varianta dulce', dose: 20, water: 300, temp: 92, time: 210, grind: 'grosier',
      steps: 'Prima turnare 50 g, a doua 70 g la 0:45. Apoi 3 turnări de câte 60 g, la 1:30, 2:10 și 2:40. Iese mai dulce și mai puțin acru.' },
    { id: 'v60-kasuya-intens', name: '4:6, mai intens', dose: 20, water: 300, temp: 92, time: 225, timeText: '~3:45', grind: 'grosier',
      steps: 'Primele două turnări de câte 60 g, ca la 4:6 clasic. Ultimele 180 g în 4 turnări de 45 g, la 1:30, 2:00, 2:30 și 3:00. Cu 2 turnări de 90 g iese mai ușor.' },
    { id: 'v60-rao', name: 'Bloom mare, o turnare (stil Scott Rao)', dose: 22, water: 360, temp: 96, time: 210, timeText: '~3:30', grind: 'mediu',
      steps: 'Bloom cu 66 g (de 3 ori doza) și amestecă ușor, 45 s. Restul apei într-o singură turnare continuă, până pe la 1:45. Un swirl blând (Rao spin). Gata pe la 3:30.' },
    { id: 'v60-o-turnare', name: 'O singură turnare', dose: 15, water: 250, temp: 94, time: 170, timeText: '2:45–3:00', grind: 'mediu',
      steps: 'Bloom cu 45 g, 40 s. Apoi o turnare lentă, continuă, până la 250 g pe la 1:15. Swirl.' },
    { id: 'v60-5-egale', name: '5 turnări egale', dose: 20, water: 300, temp: 93, time: 210, timeText: '~3:30', grind: 'mediu',
      steps: 'Câte 60 g la fiecare ~30 s, în centru, fără amestecare. Gata pe la 3:30.' },
    { id: 'v60-gheata', name: 'V60 cu gheață (stil japonez)', dose: 30, water: 280, outText: '280 g + 180 g gheață', temp: 95, time: 180, timeText: '~3:00', grind: 'mai fin decât de obicei',
      steps: 'Pune 180 g de gheață în carafă. Bloom cu 60 g, 45 s, apoi până la 280 g pe la 2:00. Amestecă până se topește gheața.' },
    { id: 'v60-naturale', name: 'Pentru cafele naturale și fermentate', dose: 15, water: 250, temp: 91, tempText: '90–92°C', time: 165, timeText: '~2:45', grind: 'puțin mai grosier',
      steps: 'Bloom cu 50 g, 45 s. Apoi două turnări calme, până la 150 g și până la 250 g. Fără swirl la final, ca să nu iasă astringent.' },
    { id: 'v60-inchisa', name: 'Prăjire medie sau închisă', dose: 16, water: 256, temp: 89, tempText: '88–90°C', time: 150, timeText: '~2:30', grind: 'mediu-grosier',
      steps: 'Bloom cu 40 g, 30 s. Apoi 2 turnări, până la 150 g și până la 256 g. Apa mai rece ține amăreala în frâu.' },
    { id: 'v60-foarte-deschisa', name: 'Prăjire foarte deschisă', dose: 15, water: 250, temp: 99, time: 200, timeText: '3:15–3:30', grind: 'mai fin',
      steps: 'Bloom cu 45 g și amestecă, 45 s. Apoi 3 turnări egale până la 250 g. Apa cât mai fierbinte.' },
    { id: 'v60-mare', name: 'Cană mare (2 persoane)', dose: 25, water: 400, temp: 94, time: 225, timeText: '3:30–4:00', grind: 'mediu',
      steps: 'Bloom cu 75 g, 45 s. Până la 200 g la 1:15, până la 400 g la 2:00. Swirl.' },
    { id: 'v60-pulsuri', name: 'Pulsuri mici', dose: 15, water: 250, temp: 94, time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: 'Bloom cu 40 g, 40 s. Apoi turnări de câte 25 g la fiecare 15 s, până la 250 g.' },
    { id: 'v60-concentrat', name: 'Concentrat pentru lapte sau tonic', dose: 20, water: 200, temp: 94, time: 150, timeText: '~2:30', grind: 'mediu-fin',
      steps: 'Bloom cu 40 g, 40 s, apoi 2 turnări până la 200 g. Completezi cu lapte, sau cu tonic și gheață.' },
  ],

  switch: [
    { id: 'sw-kasuya', valve: { close: 75, open: 105, temp: 70 }, name: 'Tetsu Kasuya, hibrid', dose: 20, water: 280, temp: 90, time: 180, timeText: '~3:00', grind: 'mediu',
      steps: 'Supapa deschisă. 60 g la 0:00, încă 60 g la 0:30 (120 g). Între timp răcești apa la 70°C. La 1:15 închizi supapa și torni 160 g (280 g). La 1:45 deschizi supapa. Gata pe la 3:00.' },
    { id: 'sw-hario', valve: { close: 0, open: 120 }, name: 'Imersie simplă (rețeta Hario)', dose: 20, water: 240, temp: 93, time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: 'Supapa închisă. Torni toată apa dintr-o dată, să se ude toată cafeaua. Aștepți 2 minute, apoi deschizi supapa și lași să se scurgă.' },
    { id: 'sw-fukahori', valve: { close: 0, open: 30 }, name: 'Emi Fukahori, campioană mondială', dose: 14, water: 200, temp: 93, time: 140, timeText: '~2:20', grind: 'mediu',
      steps: 'Supapa închisă: bloom cu 50 g, 30 s. Deschizi supapa și torni restul de 150 g dintr-o singură turnare. Gata pe la 2:20.' },
    { id: 'sw-bloom-inchis', valve: { close: 0, open: 45 }, name: 'Bloom cu supapa închisă, apoi ca la V60', dose: 15, water: 250, temp: 94, time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: 'Supapa închisă: bloom cu 45 g și swirl, 45 s. Deschizi supapa. Până la 150 g pe la 1:00, până la 250 g pe la 1:30. Bloom-ul în imersie ude uniform toată cafeaua.' },
    { id: 'sw-perc-imersie', valve: { close: 75, open: 150 }, name: 'Turnare, apoi imersie la final', dose: 15, water: 240, temp: 94, time: 195, timeText: '~3:15', grind: 'mediu',
      steps: 'Supapa deschisă: bloom cu 40 g, 40 s. Până la 140 g pe la 0:55. La 1:15 închizi supapa și torni până la 240 g. La 2:30 deschizi și lași să se scurgă.' },
    { id: 'sw-imersie', valve: { close: 0, open: 180 }, name: 'Imersie completă, 3 minute', dose: 16, water: 256, temp: 95, time: 225, timeText: '~3:45', grind: 'mediu',
      steps: 'Supapa închisă. Toarnă toată apa și amestecă ușor, să nu rămână cafea uscată. La 3:00 faci un swirl și deschizi supapa. Cel mai iertător mod: iese la fel aproape de fiecare dată.' },
    { id: 'sw-deschis', valve: null, name: 'Supapa mereu deschisă (ca un V60)', dose: 15, water: 250, temp: 94, time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: 'Cu supapa deschisă tot timpul, Switch-ul e un V60 obișnuit, deci merge orice rețetă de V60. Bloom cu 50 g, 45 s, apoi până la 150 g și până la 250 g. Swirl la final.' },
    { id: 'sw-mica', valve: { close: 0, open: 90 }, name: 'Doză mică (o ceașcă)', dose: 12, water: 200, temp: 94, time: 165, timeText: '~2:45', grind: 'mediu-fin',
      steps: 'Supapa închisă. Toarnă toată apa și amestecă ușor. La 1:30 deschizi supapa. La doze mici imersia ajută: prin stratul subțire de cafea apa ar trece prea repede.' },
    { id: 'sw-mare', valve: { close: 90, open: 135 }, name: 'Cană mare (2 persoane)', dose: 25, water: 400, temp: 94, time: 225, timeText: '~3:45', grind: 'mediu',
      steps: 'Supapa deschisă: bloom cu 75 g, 45 s, apoi până la 250 g pe la 1:30. Închizi supapa și torni restul de 150 g. După 45 s deschizi. Așa nu se umple conul peste margine.' },
    { id: 'sw-naturale', valve: { close: 60, open: 105 }, name: 'Pentru cafele naturale și fermentate', dose: 15, water: 250, temp: 91, tempText: '90–92°C', time: 165, timeText: '~2:45', grind: 'puțin mai grosier',
      steps: 'Supapa deschisă: bloom cu 50 g, 40 s, apoi până la 150 g. Închizi supapa, torni până la 250 g, aștepți 30 s și deschizi. Fără swirl la final, ca să nu iasă astringent.' },
    { id: 'sw-inchisa', valve: { close: 0, open: 120 }, name: 'Prăjire medie sau închisă', dose: 16, water: 250, temp: 88, tempText: '87–89°C', time: 180, timeText: '~3:00', grind: 'mediu-grosier',
      steps: 'Supapa închisă. Toarnă toată apa și amestecă scurt. La 2:00 deschizi supapa. Apa mai rece și imersia scurtă țin amăreala în frâu.' },
    { id: 'sw-foarte-deschisa', valve: { close: 0, open: 135 }, name: 'Prăjire foarte deschisă', dose: 15, water: 250, temp: 99, time: 210, timeText: '~3:30', grind: 'mai fin',
      steps: 'Supapa închisă: bloom cu 50 g și amestecă, 45 s. Torni până la 250 g. La 2:15 deschizi supapa. Apa cât mai fierbinte; încălzește bine conul și carafa înainte.' },
    { id: 'sw-gheata', valve: { close: 0, open: 90 }, name: 'Switch cu gheață', dose: 20, water: 150, outText: '150 g + 150 g gheață', temp: 95, time: 150, timeText: '~2:30', grind: 'mai fin decât de obicei',
      steps: 'Pune 150 g de gheață în carafă. Supapa închisă: toarnă 150 g și amestecă ușor. La 1:30 deschizi supapa, direct peste gheață. Amestecă până se topește gheața.' },
    { id: 'sw-cold-brew', valve: { close: 0, open: null }, name: 'Cold brew peste noapte', dose: 30, water: 300, temp: null, tempText: 'apă rece', time: null, timeText: '12–16 ore la frigider', grind: 'grosier',
      steps: 'Supapa închisă, cu Switch-ul pe un pahar. Pui cafeaua și apa rece și amesteci să se ude toată. Acoperi și lași la frigider 12–16 ore. Deschizi supapa și lași să se scurgă. Bei așa sau cu puțină apă ori lapte.' },
    { id: 'sw-concentrat', valve: { close: 0, open: 90 }, name: 'Concentrat pentru lapte sau tonic', dose: 20, water: 200, temp: 94, time: 150, timeText: '~2:30', grind: 'mediu-fin',
      steps: 'Supapa închisă. Toarnă toată apa și amestecă. La 1:30 deschizi supapa. Completezi cu lapte spumat, sau cu tonic și gheață.' },
  ],

  aeropress: [
    { id: 'ap-hoffmann', name: 'Hoffmann, Ultimate AeroPress', dose: 11, water: 200, temp: 99, tempText: 'abia luată de pe foc', time: 180, timeText: '~3:00', grind: 'mediu-fin',
      steps: 'Normal, nu inversat. Toarnă toată apa și pune pistonul puțin, să nu picure. La 2:00 ții pistonul și faci swirl. Aștepți 30 s, apoi presezi ușor, ~30 s.' },
    { id: 'ap-stanica', name: 'George Stanica, campion mondial 2024 (România)', dose: 18, water: 200, temp: 92, time: 120, timeText: '~2 min de contact', grind: 'mediu (Comandante 58 clicuri ≈ 870 µm)',
      steps: 'Inversat, cu filtrul clătit. 200 g de apă la 92°C și ~2 minute de contact, apoi întorci și presezi. Doza, râșnirea și poziția sunt de pe pagina oficială a campionatului; apa și timpul, dintr-o sursă secundară.' },
    { id: 'ap-verellen', name: 'Jeff Verellen (de două ori campion mondial)', dose: 17, water: 265, temp: 81, tempText: '83°C, apoi 79°C', grind: 'nespecificat, pornește de la mediu',
      steps: 'Bloom cu 50 g de apă la 83°C. Apoi adaugi încet încă 215 g la 79°C. Apă rece pentru o ceașcă dulce.' },
    { id: 'ap-adler', name: 'Alan Adler, inventatorul', dose: 15, outText: 'apă până la cercul 2', temp: 80, time: 60, timeText: '~1:00', grind: 'fin',
      steps: 'Apă la 80°C până la cercul 2. Amesteci 10 s. Presezi ușor, 20–30 s. Completezi cu apă fierbinte după gust.' },
    { id: 'ap-concentrat', name: 'Concentrat + apă (stil de campionat)', dose: 30, water: 150, outText: '150 g + 100–150 g apă după', temp: 85, time: 120, timeText: '~2:00', grind: 'grosier',
      steps: 'Inversat. Toarnă 150 g și amestecă de 10 ori. La 1:30 întorci și presezi până la șuierat. Diluezi cu 100–150 g de apă fierbinte, după gust.' },
    { id: 'ap-inversat', name: 'Inversat clasic', dose: 15, water: 230, temp: 90, time: 135, timeText: '~2:15', grind: 'mediu',
      steps: 'Bloom cu 30 g, 30 s. Umpli până la 230 g și amesteci. La 1:45 pui capacul cu filtrul, întorci și presezi 30 s.' },
    { id: 'ap-deschisa', name: 'Prăjire deschisă', dose: 15, water: 240, temp: 99, time: 150, timeText: '2:30', grind: 'mediu-fin',
      steps: 'Normal. Toarnă toată apa, amestecă de 3 ori, pune pistonul. La 2:00 presezi încet, ~30 s.' },
    { id: 'ap-inchisa', name: 'Prăjire închisă', dose: 16, water: 220, temp: 82, tempText: '80–85°C', time: 90, timeText: '1:30', grind: 'mediu-grosier',
      steps: 'Toarnă toată apa și amestecă scurt. La 1:00 presezi ușor, ~30 s. Apa mai rece ține amăreala în frâu.' },
    { id: 'ap-gheata', name: 'AeroPress cu gheață', dose: 18, water: 110, outText: '110 g + 100 g gheață', temp: 90, time: 120, timeText: '~2:00', grind: 'mediu-fin',
      steps: 'Pune 100 g de gheață în cană. Toarnă 110 g și amestecă bine. La 1:30 presezi direct peste gheață.' },
    { id: 'ap-espresso', name: '„Tip espresso”, pentru latte', dose: 20, water: 90, temp: 90, time: 60, timeText: '~1:00', grind: 'fin',
      steps: 'Toarnă 90 g și amestecă energic 10 s. La 0:45 presezi ferm. Completezi cu lapte spumat.' },
    { id: 'ap-bypass', name: 'Pentru 2 (cu bypass)', dose: 24, water: 200, outText: '200 g + 200 g în cană', temp: 92, time: 120, timeText: '~2:00', grind: 'mediu',
      steps: 'Toarnă 200 g și amestecă. La 1:30 presezi peste 200 g de apă fierbinte, puse dinainte în cană.' },
    { id: 'ap-filtru-dublu', name: 'Filtru dublu, ceașcă curată', dose: 15, water: 220, temp: 92, time: 120, timeText: '~2:00', grind: 'mediu-fin',
      steps: 'Două filtre de hârtie clătite. Toarnă toată apa, amestecă de 3 ori și pune pistonul. La 1:30 presezi încet.' },
    { id: 'ap-rapida', name: 'Rapidă (1 minut)', dose: 14, water: 200, temp: 95, time: 60, timeText: '~1:00', grind: 'fin',
      steps: 'Toarnă toată apa și amestecă 10 s. Lași 45 s, apoi presezi ~15 s.' },
    { id: 'ap-lunga', name: 'Infuzie lungă, fără agitare', dose: 15, water: 240, temp: 93, time: 240, timeText: '~4:00', grind: 'mediu-grosier',
      steps: 'Toarnă toată apa fără să amesteci și pune pistonul. La 3:30 presezi foarte încet.' },
    { id: 'ap-dulce', name: 'Dulce, la temperatură mică', dose: 18, water: 220, temp: 78, tempText: '75–80°C', time: 150, timeText: '~2:30', grind: 'mediu-fin',
      steps: 'Bloom cu 40 g, 30 s. Umpli până la 220 g și amesteci de 5 ori. La 2:00 presezi încet.' },
  ],

  french: [
    { id: 'fp-hoffmann', name: 'Hoffmann, Ultimate French Press', dose: 30, water: 500, temp: 100, tempText: 'apă proaspăt fiartă', time: 600, timeText: '9–12 min', grind: 'mediu',
      steps: 'Toarnă toată apa. La 4:00 spargi crusta și iei spuma și bucățile de deasupra cu două linguri. Mai aștepți 5–8 minute. Cobori pistonul doar până la suprafață, fără să presezi, și torni încet.' },
    { id: 'fp-clasic', name: 'Clasic, 4 minute', dose: 33, water: 500, temp: 95, tempText: '94–96°C', time: 240, grind: 'grosier',
      steps: 'Toarnă toată apa. La 1:00 amesteci ușor. La 4:00 presezi încet și torni tot.' },
    { id: 'fp-bluebottle', name: 'Blue Bottle, fără presare', dose: 40, water: 600, time: 240, timeText: '~4:00', grind: 'grosier',
      steps: 'Raport 1:15. Toarnă toată apa și amestecă. După ~4 minute cobori pistonul doar până la suprafață, fără să presezi, și torni.' },
    { id: 'fp-intens', name: 'Intens, pentru lapte', dose: 40, water: 480, temp: 95, time: 240, grind: 'grosier',
      steps: 'Raport 1:12. Toarnă toată apa, amestecă la 1:00 și presezi la 4:00.' },
    { id: 'fp-deschisa', name: 'Prăjire deschisă, infuzie lungă', dose: 30, water: 510, temp: 98, time: 360, grind: 'mediu-grosier',
      steps: 'Toarnă toată apa și amestecă. La 6:00 spargi crusta, iei spuma și presezi ușor.' },
    { id: 'fp-inchisa', name: 'Prăjire închisă', dose: 33, water: 500, temp: 90, time: 210, grind: 'grosier',
      steps: 'Toarnă toată apa și amestecă scurt. La 3:30 presezi încet. Apa mai rece și timpul mai scurt țin amăreala în frâu.' },
    { id: 'fp-coldbrew', name: 'Cold brew', dose: 80, water: 800, temp: null, tempText: 'apă rece', time: null, timeText: '12–16 h, în frigider', grind: 'grosier',
      steps: 'Raport 1:10. Amesteci bine, pui capacul fără să presezi și lași 12–16 ore în frigider. Presezi, strecori și diluezi 1:1 cu apă sau lapte.' },
    { id: 'fp-gheata', name: 'French press cu gheață', dose: 35, water: 330, outText: '330 g + 200 g gheață', temp: 96, time: 240, grind: 'mediu',
      steps: 'Toarnă 330 g și amestecă la 1:00. La 4:00 presezi și torni direct peste 200 g de gheață.' },
    { id: 'fp-o-cana', name: 'O cană (press mic)', dose: 20, water: 320, temp: 95, time: 240, grind: 'grosier',
      steps: 'Toarnă toată apa, amestecă la 1:00 și presezi la 4:00.' },
    { id: 'fp-litru', name: '1 litru', dose: 60, water: 1000, temp: 95, time: 270, timeText: '4–5 min', grind: 'grosier',
      steps: 'Toarnă toată apa și amestecă la 1:00. La 4:30 presezi și torni imediat tot într-o carafă, ca să nu continue extracția.' },
    { id: 'fp-bloom', name: 'Cu bloom', dose: 30, water: 500, temp: 95, time: 240, grind: 'grosier',
      steps: 'Bloom cu 60 g, 30 s. Toarnă restul apei și amestecă ușor. La 4:00 presezi încet.' },
    { id: 'fp-hartie', name: 'Filtrat prin hârtie', dose: 30, water: 500, temp: 95, time: 150, grind: 'mediu-fin',
      steps: 'Toarnă toată apa și amestecă. La 2:30 presezi și torni printr-un filtru de hârtie V60. Ceașcă foarte curată.' },
    { id: 'fp-cupping', name: 'Stil cupping (degustare SCA)', dose: 16.5, water: 300, temp: 93, time: 240, timeText: '4:00, apoi răcire', grind: 'mediu',
      steps: 'Toarnă toată apa. La 4:00 spargi crusta și iei spuma. Guști cu lingura după 8–10 minute de la început, fără să presezi.' },
    { id: 'fp-ceai', name: 'Ușoară, „ca un ceai”', dose: 28, water: 500, temp: 96, time: 420, grind: 'mediu-grosier',
      steps: 'Raport 1:18. Toarnă toată apa, fără amestecare. La 7:00 iei spuma și cobori pistonul doar până la suprafață. Pentru cafele spălate, florale.' },
    { id: 'fp-3min', name: 'Medie, 3 minute', dose: 30, water: 480, temp: 93, time: 180, grind: 'mediu-grosier',
      steps: 'Toarnă toată apa și amestecă o dată. La 3:00 presezi încet.' },
  ],

  espresso: [
    { id: 'es-normale', name: 'Clasic (normale)', dose: 18, yield: 36, temp: 93, time: 28, timeText: '25–30 s', grind: 'fin',
      steps: 'Raport 1:2. Punctul de plecare pentru aproape orice cafea.' },
    { id: 'es-ristretto', name: 'Ristretto', dose: 18, yield: 24, outText: '18–27 g', temp: 92, time: 22, timeText: '20–25 s', grind: 'mai fin',
      steps: 'Raport 1:1–1:1,5. Mai dens și mai dulce, cu mai puțină aciditate.' },
    { id: 'es-lungo', name: 'Lungo', dose: 18, yield: 63, outText: '54–72 g', temp: 93, time: 40, timeText: '35–45 s', grind: 'puțin mai grosier',
      steps: 'Raport 1:3–1:4. Mai ușor și mai lung; oprește-l dacă spre final apare amăreala.' },
    { id: 'es-turbo', name: 'Turbo shot', dose: 15, yield: 40, temp: 93, time: 15, timeText: '~15 s', grind: 'mult mai grosier',
      steps: 'Râșnire mult mai grosieră și 6 bar, dacă mașina permite. Extracție rapidă și uniformă, bună pe prăjiri deschise.' },
    { id: 'es-allonge', name: 'Allongé', dose: 16, yield: 80, outText: '75–90 g', temp: 94, time: 50, timeText: '45–60 s', grind: 'grosier pentru espresso',
      steps: 'Raport ~1:5. Pentru prăjiri deschise: dulce, fructat, aproape ca un filtru concentrat.' },
    { id: 'es-blooming', name: 'Blooming espresso (Scott Rao)', dose: 18, yield: 48, outText: '45–50 g', temp: 94, time: 50, timeText: '45–60 s în total', grind: 'fin',
      steps: 'Preinfuzie până apar primele picături. Oprești 20–30 s, apoi presiune completă până la 45–50 g.' },
    { id: 'es-italian', name: 'Espresso italian (standard certificat)', dose: 14, yield: 45, outText: '~45 g (simplu: 7 g → 25 ml)', temp: 89, tempText: '88–90°C', time: 25, grind: 'fin',
      steps: 'Stilul clasic italian: dublu din 14 g, în ~25 s. Pentru un simplu: 7 g și 25 ml în ceașcă.' },
    { id: 'es-modern', name: 'Prăjire deschisă, modern', dose: 18, yield: 45, temp: 95, tempText: '95–96°C', time: 32, timeText: '30–35 s', grind: 'fin',
      steps: 'Raport 1:2,5 și apă fierbinte, ca să extragi destul din boabe dense.' },
    { id: 'es-inchisa', name: 'Prăjire închisă', dose: 18, yield: 34, outText: '32–36 g', temp: 90, tempText: '90–91°C', time: 25, timeText: '~25 s', grind: 'fin',
      steps: 'Apă mai rece și raport mai scurt, ca să nu iasă amar.' },
    { id: 'es-decaf', name: 'Decaf', dose: 18, yield: 36, temp: 91, time: 30, timeText: '28–32 s', grind: 'mai fin',
      steps: 'Decaful extrage mai repede: râșnește mai fin și scade puțin temperatura.' },
    { id: 'es-preinfuzie', name: 'Preinfuzie lungă', dose: 18, yield: 40, temp: 93, time: 38, timeText: '35–40 s', grind: 'fin',
      steps: '8–10 s la presiune mică, apoi 9 bar până la 40 g. Ceașcă mai rotundă.' },
    { id: 'es-lapte', name: 'Pentru cappuccino sau latte', dose: 18, yield: 31, outText: '30–32 g', temp: 93, time: 27, timeText: '25–28 s', grind: 'fin',
      steps: 'Raport ~1:1,7: mai intens, ca să se simtă cafeaua prin lapte.' },
    { id: 'es-20g', name: 'Doză mare (coș de 20 g)', dose: 20, yield: 40, temp: 93, time: 29, timeText: '28–30 s', grind: 'fin',
      steps: 'Raport 1:2 într-un coș mai mare. Mai mult corp.' },
    { id: 'es-simplu', name: 'Simplu (coș simplu)', dose: 9, yield: 19, outText: '18–20 g', temp: 93, time: 25, timeText: '~25 s', grind: 'puțin mai fin',
      steps: 'Coș simplu. Mai greu de reglat decât dublul; râșnește puțin mai fin.' },
    { id: 'es-americano', name: 'Americano', dose: 18, yield: 36, outText: '36 g + 120–150 g apă', temp: 93, time: 28, grind: 'fin',
      steps: 'Un espresso clasic, turnat peste 120–150 g de apă fierbinte. Apa întâi, ca să păstrezi crema.' },
  ],

  moka: [
    { id: 'mk-hoffmann', name: 'Hoffmann, Ultimate Moka', dose: 16, water: 160, outText: '~160 g (raport ~1:10)', temp: 100, tempText: 'apă fiartă în bază', grind: 'puțin mai grosier decât espresso',
      steps: 'Apă fiartă în bază, până sub supapă. Coșul plin și nivelat, netasat. Opțional, un filtru AeroPress umezit peste cafea. Foc mic, capacul deschis. Iei de pe foc când cafeaua se deschide la culoare și răcești baza sub apă rece.' },
    { id: 'mk-clasic', name: 'Clasic italian', dose: 16, water: 150, temp: null, tempText: 'apă rece', time: 300, timeText: '~5 min', grind: 'fin pentru moka',
      steps: 'Apă rece până la supapă, coșul plin, netasat. Foc mic, capacul închis. Iei de pe foc la primul gâlgâit.' },
    { id: 'mk-1', name: 'Moka de 1 cană', dose: 7, water: 60, grind: 'fin pentru moka',
      steps: 'Coșul plin, netasat; apă până sub supapă (~60 g). Foc mic. Iei de pe foc când începe să gâlgâie.' },
    { id: 'mk-3', name: 'Moka de 3 căni', dose: 16, water: 150, time: 240, timeText: '~4 min', grind: 'fin pentru moka',
      steps: 'Coșul plin, netasat; apă până sub supapă (~150 g). Foc mic. Iei de pe foc când începe să gâlgâie.' },
    { id: 'mk-6', name: 'Moka de 6 căni', dose: 30, water: 300, time: 300, timeText: '~5 min', grind: 'fin pentru moka',
      steps: 'Coșul plin, netasat; apă până sub supapă (~300 g). Foc mic spre mediu. Iei de pe foc când începe să gâlgâie.' },
    { id: 'mk-70', name: 'Apă la 70°C (compromis)', dose: 16, water: 150, temp: 70, time: 240, grind: 'fin pentru moka',
      steps: 'Baza nu e atât de fierbinte încât să n-o poți ține, iar cafeaua stă mai puțin pe foc decât cu apă rece. Foc mic.' },
    { id: 'mk-deschisa', name: 'Prăjire deschisă', dose: 16, water: 150, temp: 100, tempText: 'apă fiartă', time: 210, grind: 'mai fin',
      steps: 'Apă fiartă în bază, foc mediu. Prăjirile deschise au nevoie de o extracție mai puternică.' },
    { id: 'mk-inchisa', name: 'Prăjire închisă', dose: 16, water: 150, time: 240, grind: 'mai grosier',
      steps: 'Foc foarte mic. Iei de pe foc devreme, cât cafeaua curge încă închisă la culoare, ca să nu iasă amară.' },
    { id: 'mk-hartie', name: 'Cu filtru de hârtie', dose: 16, water: 150, temp: 100, tempText: 'apă fiartă', time: 240, grind: 'puțin mai grosier decât espresso',
      steps: 'Ca la Hoffmann, cu un filtru AeroPress umezit sub camera de sus. Ceașcă mai curată, fără zaț.' },
    { id: 'mk-cremina', name: 'Caffè con cremina', dose: 16, water: 150, time: 240, grind: 'fin pentru moka',
      steps: 'Primii ~10 ml îi bați tare cu 2 lingurițe de zahăr până devin o cremă deschisă. Torni restul cafelei peste.' },
    { id: 'mk-americano', name: 'Americano de moka', dose: 16, water: 150, outText: '150 g + 100 ml apă', time: 240, grind: 'fin pentru moka',
      steps: 'O moka de 3 căni, completată cu 100 ml de apă fierbinte.' },
    { id: 'mk-latte', name: 'Latte de moka', dose: 16, water: 150, outText: '150 g + 150 ml lapte', time: 240, grind: 'fin pentru moka',
      steps: 'O moka de 3 căni și 150 ml de lapte spumat.' },
    { id: 'mk-shakerato', name: 'Moka shakerato', dose: 16, water: 150, time: 240, grind: 'fin pentru moka',
      steps: 'O moka de 3 căni, agitată cu gheață (și sirop, dacă vrei), apoi strecurată într-un pahar.' },
    { id: 'mk-intens', name: 'Intens (1:7)', dose: 20, water: 140, time: 240, grind: 'fin pentru moka',
      steps: 'Raport 1:7, foc mic. Pentru o moka cât mai aproape de espresso.' },
    { id: 'mk-cardamom', name: 'Cu cardamom (stil oriental)', dose: 16, water: 150, time: 240, grind: 'fin pentru moka',
      steps: 'Un vârf de cuțit de cardamom măcinat, amestecat cu cafeaua din coș. Restul ca la moka clasică.' },
  ],
};

/** Rețetele incluse pentru un tip de metodă. */
export const recipesFor = (type: MethodType): BrewRecipe[] => RECIPES[type] ?? [];

export const isOwnRecipe = (id: string | null | undefined) => Boolean(id?.startsWith('my-'));

/** Metoda pe care e păstrată una din rețetele tale. */
export function ownerOf(id: string, methods: Method[] = getState().methods): Method | undefined {
  return methods.find((m) => m.recipes?.some((r) => r.id === id));
}

/** Rețetele tale pentru un tip de metodă (de pe toate metodele de tipul ăsta), cele mai noi primele. */
export function ownRecipes(type: MethodType, methods: Method[] = getState().methods): BrewRecipe[] {
  return methods
    .filter((m) => m.type === type)
    .flatMap((m) => m.recipes ?? [])
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/** Întâi ale tale, apoi cele incluse. */
export const allRecipesFor = (type: MethodType, methods?: Method[]) => [...ownRecipes(type, methods), ...recipesFor(type)];

export function findRecipe(id: string | null | undefined, methods?: Method[]): BrewRecipe | undefined {
  if (!id) return undefined;
  if (isOwnRecipe(id)) return ownerOf(id, methods)?.recipes?.find((r) => r.id === id);
  for (const list of Object.values(RECIPES)) {
    const r = list?.find((x) => x.id === id);
    if (r) return r;
  }
  return undefined;
}

export function recipeType(id: string, methods?: Method[]): MethodType | undefined {
  if (isOwnRecipe(id)) return ownerOf(id, methods)?.type;
  return (Object.keys(RECIPES) as MethodType[]).find((t) => RECIPES[t]?.some((r) => r.id === id));
}

/** „Comandante: 24 clicuri”, ca descriere de râșnire într-o rețetă a ta. */
export function grindText(grinder: Grinder | undefined, setting: string): string {
  const s = setting.trim();
  if (!s) return '';
  return grinder ? `${grinder.name}: ${s}${grinder.scale ? ` ${grinder.scale}` : ''}` : s;
}

/** Rândul scurt cu parametrii: doză → apă, temperatură, râșnire, timp. */
export function recipeFacts(r: BrewRecipe): string[] {
  const liquid = r.water ?? r.yield;
  const to = r.outText ?? (liquid != null ? `${fmtNum(liquid)} g` : '');
  const out = to ? `${fmtNum(r.dose)} g → ${to}` : `${fmtNum(r.dose)} g`;
  const temp = r.tempText ?? (r.temp != null ? `${fmtNum(r.temp)}°C` : '');
  const time = r.timeText ?? (r.time != null ? formatTime(r.time) : '');
  return [out, temp, r.grind, time, valveLabel(r.valve)].filter(Boolean);
}
