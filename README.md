# Jurnal de cafea

Aplicație web instalabilă (PWA) pentru un jurnal de cafea de specialitate: ce cafele ai, cu ce râșnițe și metode le prepari, și cum a ieșit fiecare preparat.

**Deschide aplicația:** https://fgirtan.github.io/Jurnal-cafea/

## Ce face

- **Cafele.** Prăjitorie, nume, origine, regiune, producător, procesare, varietate, prăjire, data prăjirii, altitudine, note de gust, gramaj. Le adaugi de mână sau dintr-o poză a pungii: câmpurile se completează automat, iar tu le verifici înainte să salvezi.
- **Râșnițe.** Manuale sau electrice, cu numele treptelor (clicuri, trepte) și pasul pentru butoanele +/−.
- **Metode de preparare.** Espresso, V60, AeroPress, French press și Moka sunt adăugate din start, fiecare cu valori de pornire. V60 Switch nu îl are oricine, așa că nu apare singur: îl adaugi din Echipament și primește rețetele lui (imersie, hibrid, cu gheață) și câmpuri proprii: când închizi și când deschizi supapa (de aici, cât a stat la imersie) și temperatura apei la imersie. Poți adăuga și alte metode.
- **Preparate.** Cafea, metodă, râșniță, grad de râșnire, doză, apă, yield, timp de extracție (cu cronometru), temperatură, notă de la 1 la 5, gust (acru ↔ amar) și note. Raportul se calculează singur. La espresso notezi și sita din portafiltru (sitele tale, din lista espressorului), dacă ai folosit WDT și băutura cu lapte.
- **Istoric pe cafea și metodă.** În fișa fiecărei cafele vezi preparatele grupate pe metodă și cea mai bună rețetă. La un preparat nou, aplicația pornește de la ultima rețetă cu aceeași cafea și metodă și îți arată și rețeta cea mai bună.
- **Data viitoare.** La fiecare preparat bifezi ce schimbi data viitoare: mai fin sau mai grosier, doza, apa (sau yield-ul), temperatura, timpul, plus o notă. Echilibrul acru sau amar îți propune direcția râșnirii. La următorul preparat cu aceeași cafea și metodă, planul apare sus și îl aplici dintr-o apăsare; râșnirea se mută cu pasul râșniței, în direcția setată la râșniță (număr mai mare = mai grosier sau mai fin).
- **Rețetele mele.** Când prepari după o rețetă și schimbi ceva, o poți păstra ca rețeta ta (cu râșnița și treapta ta) sau poți actualiza una de-a ta. Le găsești primele la Rețete și în lista din formular; le poți modifica, șterge sau porni ca „Variantă” dintr-o rețetă inclusă.

## Citirea pozei

Sunt două moduri:

1. **Pe telefon, fără cont** (implicit). Textul se recunoaște cu [Tesseract.js](https://github.com/naptha/tesseract.js), direct în browser. Motorul (~6 MB) se descarcă la prima poză și apoi merge offline. Funcționează bine pe etichete cu text simplu și mai slab pe fonturi decorative.
2. **Cu Claude** (opțional). În Setări pui o cheie API de la [platform.claude.com](https://platform.claude.com/settings/keys). Poza e trimisă la Anthropic și câmpurile ies mult mai corect, inclusiv pentru etichete în alte limbi. Costă câțiva cenți pe poză. Cheia rămâne doar în browserul tău, separat pentru fiecare cont.

## Conturi și date

Fiecare om își face un cont cu email și parolă și are jurnalul lui, pe care nu îl vede nimeni altcineva. Datele stau în [Supabase](https://supabase.com) (Postgres). Regulile Row Level Security din `supabase/schema.sql` lasă fiecare cont să citească și să modifice doar rândurile lui.

Pe telefon, aplicația ține o copie a jurnalului în IndexedDB, deci merge și fără internet: modificările se trimit când revine conexiunea. La ieșirea din cont, copia de pe telefon se șterge.

Aplicația se poate folosi și **fără cont**, cu jurnalul doar pe acel telefon. Dacă intri apoi într-un cont, ți se oferă să muți jurnalul în cont. Din Setări poți descărca oricând un backup JSON (cu poze cu tot).

### Configurarea Supabase

1. Creează un proiect pe supabase.com.
2. În *SQL Editor*, rulează `supabase/schema.sql`.
3. În *Authentication → Sign In / Providers → Email*, oprește *Confirm email*, dacă nu ai configurat un server SMTP propriu.
4. În *Authentication → URL Configuration*, pune adresa aplicației la *Site URL* și la *Redirect URLs*.
5. Pune *Project URL* și cheia *publishable* (sau *anon*) în `src/config.ts`, ori în variabilele `VITE_SUPABASE_URL` și `VITE_SUPABASE_KEY` la build. Nu pune niciodată cheia *secret* / *service_role*.

Fără aceste valori, aplicația merge doar local, fără conturi.

## Întreținerea espressorului și alarmele

La metoda Espresso, pagina *Întreținere* (din Echipament) ține data ultimei decalcifieri, a ultimei mentenanțe și a ultimului backflush, cu perioada aleasă de tine. Când e timpul, Jurnalul arată un banner de unde bifezi dintr-o apăsare.

Alarmele care sună cu aplicația închisă sunt notificări Web Push, trimise de funcția Supabase `remind`. Ceasul din Postgres (`pg_cron`) o cheamă la 5 minute; ea trimite alarmele ajunse la termen și le repetă zilnic, la aceeași oră, până le bifezi. Configurarea, o singură dată:

1. În *SQL Editor*, rulează `supabase/alarms.sql` (tabelele pentru telefoane și ceasul).
2. În *Edge Functions → Deploy a new function → Via Editor*, numește funcția `remind`, lipește `supabase/functions/remind/index.ts` și apasă *Deploy*.
3. La funcția `remind`, oprește verificarea JWT (*Verify JWT*): ceasul o cheamă fără cont. Funcția nu dă nimic din jurnal: trimite doar alarmele ajunse la termen și, pentru un cont autentificat, o alarmă de probă.
4. În aplicație: Echipament → Întreținere espressor → *Pornește alarmele pe acest telefon*, apoi *Trimite o alarmă de probă*. Pe iPhone, aplicația trebuie deschisă de pe ecranul principal (iOS 16.4 sau mai nou).

Cheile serverului pentru notificări (VAPID) le generează funcția la primul apel și le ține în tabelul `jc_push_keys`, la care aplicația nu are acces.

## Instalare pe telefon

- **iPhone:** deschide linkul în Safari, apasă butonul de partajare, apoi *Adaugă pe ecranul principal*.
- **Android:** deschide linkul în Chrome, meniul cu trei puncte, apoi *Instalează aplicația*.

## Dezvoltare

```bash
npm install
npm run dev
```

`npm run build` copiază fișierele OCR în `public/ocr`, verifică tipurile și construiește în `dist/`. Fiecare push pe `main` publică automat pe GitHub Pages prin `.github/workflows/deploy.yml`.

Construit cu Preact, Vite, `vite-plugin-pwa`, `idb`, Supabase (`auth-js`, `postgrest-js`), Tesseract.js și SDK-ul Anthropic.
