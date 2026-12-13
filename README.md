# Jurnal de cafea

Aplicație web instalabilă (PWA) pentru un jurnal de cafea de specialitate: ce cafele ai, cu ce râșnițe și metode le prepari, și cum a ieșit fiecare preparat.

**Deschide aplicația:** https://fgirtan.github.io/Jurnal-cafea/

## Ce face

- **Cafele.** Prăjitorie, nume, origine, regiune, producător, procesare, varietate, prăjire, data prăjirii, altitudine, note de gust, gramaj. Le adaugi de mână sau dintr-o poză a pungii: câmpurile se completează automat, iar tu le verifici înainte să salvezi.
- **Râșnițe.** Manuale sau electrice, cu numele treptelor (clicuri, trepte) și pasul pentru butoanele +/−.
- **Metode de preparare.** Espresso, V60, AeroPress, French press și Moka sunt adăugate din start, fiecare cu valori de pornire. Poți adăuga altele.
- **Preparate.** Cafea, metodă, râșniță, grad de râșnire, doză, apă, yield, timp de extracție (cu cronometru), temperatură, notă de la 1 la 5, gust (acru ↔ amar) și note. Raportul se calculează singur.
- **Istoric pe cafea și metodă.** În fișa fiecărei cafele vezi preparatele grupate pe metodă și cea mai bună rețetă. La un preparat nou, aplicația pornește de la ultima rețetă cu aceeași cafea și metodă și îți arată și rețeta cea mai bună.

## Citirea pozei

Sunt două moduri:

1. **Pe telefon, fără cont** (implicit). Textul se recunoaște cu [Tesseract.js](https://github.com/naptha/tesseract.js), direct în browser. Motorul (~6 MB) se descarcă la prima poză și apoi merge offline. Funcționează bine pe etichete cu text simplu și mai slab pe fonturi decorative.
2. **Cu Claude** (opțional). În Setări pui o cheie API de la [platform.claude.com](https://platform.claude.com/settings/keys). Poza e trimisă la Anthropic și câmpurile ies mult mai corect, inclusiv pentru etichete în alte limbi. Costă câțiva cenți pe poză. Cheia rămâne doar în browserul tău.

## Datele

Totul se păstrează local, în IndexedDB-ul browserului de pe telefon. Nu există server sau cont. Din Setări poți descărca un backup JSON (cu poze cu tot) și îl poți restaura pe alt dispozitiv.

## Instalare pe telefon

- **iPhone:** deschide linkul în Safari, apasă butonul de partajare, apoi *Adaugă pe ecranul principal*.
- **Android:** deschide linkul în Chrome, meniul cu trei puncte, apoi *Instalează aplicația*.

## Dezvoltare

```bash
npm install
npm run dev
```

`npm run build` copiază fișierele OCR în `public/ocr`, verifică tipurile și construiește în `dist/`. Fiecare push pe `main` publică automat pe GitHub Pages prin `.github/workflows/deploy.yml`.

Construit cu Preact, Vite, `vite-plugin-pwa`, `idb`, Tesseract.js și SDK-ul Anthropic.
