# Jurnal de cafea

Aplicație web instalabilă (PWA) pentru un jurnal de cafea de specialitate: ce cafele ai, cu ce râșnițe și metode le prepari, și cum a ieșit fiecare preparat.

**Deschide aplicația:** https://fgirtan.github.io/Jurnal-cafea/

## Ce face

- **Cafele.** Prăjitorie, nume, origine, regiune, producător, procesare, varietate, prăjire, data prăjirii, altitudine, note de gust, gramaj. Le adaugi de mână sau dintr-o poză a pungii: câmpurile se completează automat, iar tu le verifici înainte să salvezi.
- **Râșnițe.** Manuale sau electrice, cu numele treptelor (clicuri, trepte) și pasul pentru butoanele +/−. O râșniță cu cadran gradat (o Eureka Mignon îl primește singură: 0–19, cu 3 liniuțe între numere) își alege gradul dintr-o bandă cu gradația butonului: o tragi stânga–dreapta cum rotești butonul, iar după 19,75 vine iar 0.
- **Arhiva.** O râșniță sau o metodă pe care n-o mai folosești o arhivezi în loc s-o ștergi: nu mai apare la preparate noi (un espressor arhivat nu mai are nici alarme), dar preparatele, rețetele și întreținerea ei rămân în jurnal. O readuci oricând din Echipament.
- **Metode de preparare.** Espresso, V60, AeroPress, French press și Moka sunt adăugate din start, fiecare cu valori de pornire. V60 Switch nu îl are oricine, așa că nu apare singur: îl adaugi din Echipament și primește rețetele lui (imersie, hibrid, cu gheață) și câmpuri proprii: când închizi supapa, câtă apă torni cu ea închisă, cât stă la infuzat și temperatura apei la imersie. Poți adăuga și alte metode.
- **Preparate.** Cafea, metodă, râșniță, grad de râșnire, doză, apă, yield, timp de extracție (cu cronometru), temperatură, notă de la 1 la 5, gust (acru ↔ amar) și note. Raportul se calculează singur. Ce ai completat (și cronometrul pornit) se păstrează ca ciornă câteva ore, chiar dacă telefonul închide aplicația între timp. La espresso notezi și sita din portafiltru (sitele tale, din lista espressorului), dacă ai folosit WDT și băutura cu lapte. La V60 și Switch notezi turnările: bloom-ul (apa și cât a durat), apoi fiecare turnare cu apa ei și pauza dinainte; vezi când a început fiecare, până la cât ai turnat și dacă totalul bate cu apa. Data viitoare pornești de la ele, iar o rețetă cu pași ți le completează singură (și le recalculează dacă schimbi apa, până le modifici tu).
- **Istoric pe cafea și metodă.** În fișa fiecărei cafele vezi preparatele grupate pe metodă și cea mai bună rețetă. La un preparat nou, aplicația pornește de la ultima rețetă cu aceeași cafea și metodă și îți arată și rețeta cea mai bună.
- **Data viitoare.** La fiecare preparat bifezi ce schimbi data viitoare: mai fin sau mai grosier, doza, apa (sau yield-ul), temperatura, timpul, plus o notă. Echilibrul acru sau amar îți propune direcția râșnirii. La următorul preparat cu aceeași cafea și metodă, planul apare sus și îl aplici dintr-o apăsare; râșnirea se mută cu pasul râșniței, în direcția setată la râșniță (număr mai mare = mai grosier sau mai fin).
- **Rețetele mele.** Când prepari după o rețetă și schimbi ceva, o poți păstra ca rețeta ta (cu râșnița și treapta ta) sau poți actualiza una de-a ta. Le găsești primele la Rețete și în lista din formular; le poți modifica, șterge sau porni ca „Variantă” dintr-o rețetă inclusă.
- **Cronometru ghidat.** La rețetele de filtru (V60, Switch, AeroPress, French press) cronometrul spune ce urmează: turnarea, cantitatea până la care torni (scalată la apa ta), când închizi și când deschizi supapa la Switch. Fără rețetă, urmează turnările tale notate. Vezi pasul de acum și pe următorul, cu secundele rămase; la fiecare pas telefonul vibrează și, dacă vrei, scoate un sunet, iar ecranul nu se stinge cât merge. Rețetele tale pot avea și ele pași cu timp.
- **Cât a mai rămas în pungă.** Din gramajul pungii și dozele notate, fișa cafelei arată câte grame mai ai și câte preparate mai ies; te anunță când punga se termină. O poți cântări oricând ca să corectezi numărătoarea.
- **Zile de la prăjire.** La fiecare preparat se vede câte zile avea cafeaua de la prăjire, iar fișa cafelei (și lista cafelelor) arată la ce vârstă ți-au plăcut cel mai mult.
- **Graficul de reglare.** În fișa unei cafele, pentru fiecare metodă cu cel puțin trei preparate: râșnirea, timpul și nota, preparat după preparat, cu cel mai bun marcat. Se poate citi și ca tabel.
- **Căutare.** În lista de cafele și în jurnal cauți după prăjitorie, origine, procesare, note de gust, metodă, rețetă sau orice ai scris în note, fără să conteze diacriticele.
- **Trimite o rețetă.** Orice rețetă (inclusă, a ta sau a unui preparat reușit) o trimiți cuiva printr-un link. Cine îl deschide vede rețeta cu pașii ei și o salvează la rețetele lui sau prepară direct după ea, cu sau fără cont.

## Citirea pozei

Sunt două moduri:

1. **Pe telefon, fără cont** (implicit). Textul se recunoaște cu [Tesseract.js](https://github.com/naptha/tesseract.js), direct în browser. Motorul (~6 MB) se descarcă la prima poză și apoi merge offline. Funcționează bine pe etichete cu text simplu și mai slab pe fonturi decorative.
2. **Cu Claude** (opțional). În Setări pui o cheie API de la [platform.claude.com](https://platform.claude.com/settings/keys). Poza e trimisă la Anthropic și câmpurile ies mult mai corect, inclusiv pentru etichete în alte limbi. Costă câțiva cenți pe poză, din creditul cheii tale. Cu cont, cheia o introduci o singură dată: stă criptată în cont, pe server, și merge pe toate telefoanele tale, iar poza trece prin funcția Supabase `label` spre Anthropic. Fără cont, cheia rămâne doar în browser și poza pleacă direct la Anthropic.

### Cheia Claude în cont

Funcția `label` (`supabase/functions/label/index.ts`) păstrează cheia fiecărui cont în tabelul `jc_claude_keys`, criptată cu AES-GCM și legată de cont: în baza de date nu apare în clar, iar un rând copiat la alt cont nu se poate deschide. Aplicația nu are acces la tabel. La salvare, cheia e verificată la Anthropic (fără cost). Configurarea, o singură dată:

1. În *SQL Editor*, rulează `supabase/label.sql`.
2. În *Edge Functions → Secrets*, adaugă `LABEL_SECRET`: 32 de octeți aleatori în base64url (de exemplu `openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`). Dacă îl schimbi, cheile salvate nu se mai pot citi și fiecare și-o introduce din nou.
3. Publică funcția `label` (din editor, ca la `remind`, sau `supabase functions deploy label --no-verify-jwt`) și oprește *Verify JWT*: contul îl verifică funcția.

O cheie salvată înainte pe telefon se mută singură în cont la prima deschidere a Setărilor sau la prima poză.

## Conturi și date

Fiecare om își face un cont cu email și parolă (cel puțin 8 caractere) și are jurnalul lui, pe care nu îl vede niciun alt utilizator. Datele stau în [Supabase](https://supabase.com) (Postgres, în UE). Ca administrator al proiectului Supabase le poți vedea din panoul lui, așa că spune-le asta celor cărora le dai aplicația. Regulile Row Level Security din `supabase/schema.sql` lasă fiecare cont să citească și să modifice doar rândurile lui.

Pe telefon, aplicația ține o copie a jurnalului în IndexedDB, deci merge și fără internet: modificările se trimit când revine conexiunea. La ieșirea din cont, copia de pe telefon se șterge.

Aplicația se poate folosi și **fără cont**, cu jurnalul doar pe acel telefon. Dacă intri apoi într-un cont, ți se oferă să muți jurnalul în cont, cu rețetele tale cu tot. Din Setări poți descărca oricând un backup JSON (cu poze cu tot) și poți trimite linkul aplicației altcuiva.

Pozele pungilor se păstrează la 600 px (WebP, ~40 KB), suficient pentru cât de mari apar în aplicație; cele salvate mai mari se micșorează singure o dată.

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

`npm run build` copiază fișierele OCR în `public/ocr`, verifică tipurile și construiește în `dist/`. Fiecare push pe `main` rulează testele și, dacă trec, publică pe GitHub Pages prin `.github/workflows/deploy.yml`.

Când apare o versiune nouă, telefonul o descarcă în fundal și o pornește doar când nu ești într-un formular (`src/update.ts`), ca să nu pierzi ce completezi.

### Teste

```bash
npm test                  # toate
npm test -- switch valve  # doar cele care conțin „switch” sau „valve” în nume
```

Testele din `tests/` rulează în Chromium cu Playwright, pe aplicația construită pentru un Supabase de probă (`tests/fake-supabase.mjs`, cu autentificare, tabele și reguli pe cont). Acoperă conturile și sincronizarea (inclusiv fără internet), rețetele, cadranul râșniței, V60 Switch, turnările, „Data viitoare”, cronometrul ghidat, punga și vârsta cafelei, graficul de reglare, căutarea, trimiterea rețetelor, ciorna și actualizarea, pozele, arhiva, jurnalul pe pagini și accesibilitatea (axe, în modul luminos și întunecat). Testele pentru funcțiile Supabase le rulează în Deno (`deno` în PATH sau `DENO_BIN`): `remind` cu un serviciu de push de probă, `label` cu un Anthropic de probă (`tests/fake-anthropic.mjs`).

Construit cu Preact, Vite, `vite-plugin-pwa`, `idb`, Supabase (`auth-js`, `postgrest-js`), Tesseract.js și SDK-ul Anthropic.
