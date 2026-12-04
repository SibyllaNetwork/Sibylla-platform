# 07 · Timbrature

> Scheda di riproduzione della pagina `hr-timbrature`. Segue `_SCHEMA.md`. Aggiornata al 04/12/2026: sostituisce integralmente la versione del 05/11/2026 (che descriveva QR, kiosk, app dipendenti e una tabella paginata: quelle parti oggi vivono nella pagina «Qr Code & kiosk», `hr-qr-kiosk`, e **non** sono più qui).
>
> Componenti condivisi (PageHead, Modal, Tooltip, ToggleSwitch, SelectField, InputField, DatePickerField, ConfirmDialog/`useConfirmStore`, toast, `.sib-btn`, `exportXls`) e regole UI generali: vedi `00-fondamenta.md`. Entità e store trasversali (anagrafica `DIPENDENTI_HR`, richieste di assenza, giornata di presenza, registro presenze): vedi `01-modello-dati-e-api.md` (§2.8, §3.8 bis, §3.9). Il **modello delle presenze** (segmenti, derivazione delle timbrature dai segmenti, ricalcolo della presenza dalle timbrature, timbrature anomale, postazioni) e la matrice condivisa `.rpm` sono descritti in `06-registro-presenze.md`: questa pagina legge e scrive **le stesse timbrature**. La pianificazione dei turni (assegnazioni, fasce, struttura del turno) è in `11-turni-personale.md`; qui sotto è riportato tutto ciò che di quel modello serve al confronto timbrature ↔ turni.

---

## 1. Scopo e utenti

Pagina dell'**ufficio del personale** (responsabile/reparto HR della struttura) per consultare e correggere lo **storico delle entrate e uscite** del personale, mese per mese, con lo stesso stile a griglia della vista dettagliata del Registro presenze: un riquadro per dipendente, i giorni del mese in colonna, per riga ogni coppia entrata/uscita e le ore lavorate.

Dal 04/12/2026 **ogni giornata si confronta col turno pianificato** in «Turni del personale»:

- sopra le timbrature c'è la riga **«Turno»** con la fascia del giorno (M/P/N colorate) o «–» per il riposo;
- le timbrature che **non coincidono** col turno sono **rosse e sottolineate a onda**, con il motivo nel tooltip;
- il toggle **«Solo chi non coincide col turno (n)»** filtra i dipendenti;
- nella modale di inserimento/modifica c'è la **Struttura** in cui è stata timbrata e un **controllo dal vivo** che avvisa se la timbratura non torna col turno;
- l'export Excel ha le colonne **Struttura**, **Turno**, **Non coincide**;
- la modale **«Regole di timbratura»** imposta quali discrepanze controllare, le tolleranze e chi riceve il messaggio.

Quattro tipi di discrepanza: **orario** (entrata fuori dalla fascia del turno, es. timbra la mattina ma è di turno il pomeriggio), **struttura** (timbra in un hotel diverso da quello del turno), **senza-turno** (timbra in un giorno di riposo, ferie o malattia), **mancata** (il turno è iniziato e non c'è nessuna entrata). Per ogni discrepanza parte un messaggio **sempre** all'ufficio del personale (campanella per oggi, Centro notifiche per gli ultimi 7 giorni, con pannello di dettaglio) e, se attivo nelle regole, **al dipendente nell'App Op!** (con l'orario e la struttura in cui è previsto il suo turno).

I dipendenti non usano questa pagina: timbrano dal kiosk della struttura o dall'App Op!. Ogni modifica ricalcola la presenza della giornata nel Registro presenze (06) e nei Cedolini (08).

## 2. Accesso

- **Id pagina / route**: `hr-timbrature` (router `src/router/PageContent.tsx`: `if (page === 'hr-timbrature') return <Timbrature navigate={navigate}/>`). La pagina riceve solo `navigate(pageId)`.
- **Voce di menu** (identica in `menu.ts`, `menuTourOperator.ts`, `menuRistoranti.ts`): `Impresa › Human Resources › Gestione delle presenze › Timbrature` (`{id:"hr-timbrature",label:"Timbrature",page:"hr-timbrature"}`), seconda voce del gruppo dopo «Registro presenze» e prima di «Qr Code & kiosk». Icona di menu `fa-fingerprint` (`MenuIco.tsx`). Colore modulo Human Resources `#9B59B6`.
- **Breadcrumb** (topbar, «Impresa» omesso): «Human Resources» › «Gestione delle presenze» › «Timbrature».
- **Sottotitolo di menu** (`pageSubtitles.ts`): «Storico delle entrate e uscite del personale, giorno per giorno» (uguale a quello del PageHead).
- **Deep link**: nessuno (nessun parametro `hr-timbrature:<x>`); la pagina apre sempre il mese corrente.
- **Ci si arriva da**: sidenav; campanella (notifiche «Avviso di ritardo» e timbrature che non coincidono, link «Apri Timbrature»); Centro notifiche (pulsante «Apri Timbrature» nel dettaglio di una timbratura che non coincide).
- **Si naviga verso**: `home` (Indietro del PageHead), `hr-qr-kiosk` (pulsante «Qr Code & kiosk»).
- **Kiosk**: `src/modules/hr/Timbrature/Kiosk.tsx` è nella cartella di questa pagina ma **non è usato qui**: lo montano la pagina «Qr Code & kiosk» (overlay) e l'entry point per l'indirizzo autonomo `/kiosk?p=<postazione>`. Il QR del kiosk codifica `https://app.sibyllaop.it/timbra?p=<postazione>&k=<token>` (token che cambia ogni 60 s); oggi **non contiene la struttura**: vedi §7 per il contratto proposto.

## 3. Layout

Root `.tmb`: colonna flex, `gap: 14px`. Nessuna stat-card in cima.

```
┌────────────────────────────────────────────────────────────────────────────────────────────┐
│ [‹ Indietro]        Timbrature          [⏲ Regole di timbratura] [▦ Qr Code & kiosk] [+ Nuova timbratura] │ PageHead
│        Storico delle entrate e uscite del personale, giorno per giorno                     │
├────────────────────────────────────────────────────────────────────────────────────────────┤
│ Reparto        Cerca                                                                      │ toolbar
│ [Tutti ▾ 190] [Cerca dip. 220]  (●) Solo chi non coincide col turno (5)   [‹ Dicembre 2026 ›] Oggi [xls] │
├────────────────────────────────────────────────────────────────────────────────────────────┤
│ ● Entrata  ● Uscita  ▲ Timbratura mancante  MPN Turno del giorno  ⓘ Non coincide col turno   ✎ Inserita o corretta dall'HR │ legenda
├────────────────────────────────────────────────────────────────────────────────────────────┤
│ (AG) Andrea Grimaudo   🛎 Front office                                                       │ riquadro
│ ┌────────┬───┬───┬───┬───┬ … ┬────┬───────┐                                                 │
│ │Giorno  │ 1 │ 2 │ 3 │ 4 │ … │ 31 │Totale │  thead (sfondo --color-bg)                       │
│ │G. sett.│ L │ M │ M │ G │ … │  G │       │                                                 │
│ │Turno   │ M │ M │ P!│ M │ … │    │       │  fascia colorata, «–» riposo, ! = non coincide   │
│ │Entrata │07:02│06:58│07:03̰│…│    │       │  verde; rossa+onda se non coincide               │
│ │Uscita  │15:04│15:01│ ▲ │…  │    │       │  rossa; ▲ = mancante                              │
│ │Ore     │8:02│8:03│   │…  │    │ 120:15│  sfondo --color-bg, grassetto                    │
│ └────────┴───┴───┴───┴───┴ … ┴────┴───────┘                                                 │
│ 38 Timbrature  152h 30m Lavorate  12 Dall'App Op!  1 Giorno con …   Clic su un orario … │ footer
└────────────────────────────────────────────────────────────────────────────────────────────┘
  … un riquadro per ogni dipendente filtrato …
```

- **Toolbar** `.tmb__toolbar`: `container: tmb-toolbar / inline-size`; `display:flex; flex-wrap:wrap; align-items:flex-end; gap:10px`; ogni figlio `min-width:0`. Ordine: Reparto (190px), Cerca (220px), toggle (`align-self:center; margin-top:18px`), gruppo `.tmb__tools` (`flex:none; display:flex; align-items:center; gap:8px; margin-left:auto`) con periodo, «Oggi», export.
- **Matrice** `.rpm` (classi condivise con il Registro presenze, `RegistroMensile.sass`): `container: rpm / inline-size`; colonna flex `gap:14px`; prima la legenda, poi un `section.rpm__card` per dipendente, oppure lo stato vuoto.
- **Riquadro** `.rpm__card`: bordo 1px `--color-border` (#CFD4DA), radius `--radius-md` (6px), sfondo `--color-surface` (#FFFFFF), `overflow:hidden`. Header `.rpm__head` (flex, `gap:10px`, padding `10px 14px`), tabella `table.rpm__grid.tmb__grid`, footer `.rpm__foot`.
- **Tabella**: `width:100%; table-layout:fixed; border-collapse:collapse; font-size:11px`. Colgroup: etichetta `.rpm__c-label` 92px, una colonna per giorno (28–31, larghezza automatica uguale), totale `.rpm__c-tot` 48px. Nessuno scroll orizzontale.
- **Righe** (dall'alto): `thead` «Giorno» (numeri) e «G. sett.» (`.rpm__r-gsett`); `tbody` «Turno» (`.tmb__r-turno`), poi per ogni coppia k = 0…righeCoppie−1 una riga entrata e una uscita, infine «Ore» (`.tmb__r-ore`).
- **Modali**: «Nuova timbratura» / «Modifica timbratura» (`Modal size="md"`), «Regole di timbratura» (`Modal size="md"`), ConfirmDialog di eliminazione.

## 4. Elementi e testi

### 4.1 PageHead

- Titolo «Timbrature»; sottotitolo «Storico delle entrate e uscite del personale, giorno per giorno»; `onBack` → `navigate('home')`.
- Azioni `.tmb__head-actions` (flex, `gap:10px`; icone dei bottoni `margin-right:7px`), in quest'ordine:
  - `sib-btn sib-btn--secondary` `fa-solid fa-user-clock` «Regole di timbratura» → apre la modale §4.8;
  - `sib-btn sib-btn--secondary` `fa-solid fa-qrcode` «Qr Code & kiosk» → `navigate('hr-qr-kiosk')`;
  - `sib-btn sib-btn--primary` `fa-solid fa-plus` «Nuova timbratura» → modale §4.7 vuota.

### 4.2 Toolbar

- `SelectField` name `reparto`, label «Reparto», classe `.tmb__f-rep`; opzioni «Tutti i reparti» (valore `''`), poi `REPARTI_HR` in quest'ordine: «Front office», «F&B», «Housekeeping», «Manutenzione», «Cucina», «Amministrazione».
- `InputField` name `ricerca`, label «Cerca», placeholder «Cerca dipendente», classe `.tmb__f-cerca`.
- `ToggleSwitch` (form) classe `.tmb__f-disc`, label «Solo chi non coincide col turno ({n})». `n` = **numero di giornate** (non di persone) con una discrepanza nel mese visualizzato, sommato sui dipendenti filtrati da reparto e ricerca (calcolato prima del toggle, quindi non cambia attivandolo).
- Periodo `.tmb__periodo`: pulsante `fa-solid fa-chevron-left` (Tooltip e aria «Mese precedente»), etichetta «{Mese} {anno}» (es. «Dicembre 2026», nomi `MESI_LUNGHI` con iniziale maiuscola), pulsante `fa-solid fa-chevron-right` (Tooltip e aria «Mese successivo»).
- `sib-btn sib-btn--ghost tmb__oggi` «Oggi».
- Pulsante icona `.tmb__icon-btn` `fa-regular fa-file-xls` (Tooltip e aria «Timbrature del mese in Excel»), disabilitato se non ci sono dipendenti visibili.

### 4.3 Legenda (`.rpm__legend`, `aria-label="Legenda"`)

Voci in ordine, ciascuna `.rpm__leg` (simbolo + testo):

1. pallino verde `.tmb__leg-dot--in` + «Entrata»;
2. pallino rosso `.tmb__leg-dot--out` + «Uscita»;
3. `fa-solid fa-triangle-exclamation` (classe `tmb__warn`) + «Timbratura mancante» — nella legenda l'icona risulta **blu** `--color-primary` 10px, perché la regola `.rpm__leg i { color: $primary }` (specificità 0,1,1) prevale su `.tmb__warn` (0,1,0); nelle celle è arancio;
4. le tre lettere `M` `P` `N` colorate per fascia (`.tmb__leg-fasce`, inline-flex gap 3px) + «Turno del giorno»;
5. `fa-solid fa-circle-exclamation` rossa (`.tmb__ko`) + «Non coincide col turno»;
6. in fondo a destra (`.rpm__legend-end`, `margin-left:auto`): `fa-solid fa-pen` + «Inserita o corretta dall'HR».

### 4.4 Riquadro del dipendente

- Header: avatar con iniziali (`.rpm__avatar.rpm__avatar--ini`, prima lettera di nome + prima di cognome), nome «{nome} {cognome}» (`.rpm__nome`), reparto con icona (`.rpm__reparto`, icona `fa-solid <repartoIcon>`: Front office `fa-bell-concierge`, F&B `fa-martini-glass`, Cucina `fa-kitchen-set`, Housekeeping `fa-broom`, Manutenzione `fa-wrench`, Amministrazione `fa-briefcase`, altrimenti `fa-user`).
- **Riga «Giorno»** (`th scope="row"` «Giorno»): numero del giorno; se festività nazionale il numero è in `span.rpm__fest` (rosso `--color-error`) dentro un Tooltip col nome della festa (es. «Immacolata», «Natale», «Santo Stefano»). Ultima colonna «Totale» (`.rpm__tot-col`).
- **Riga «G. sett.»**: lettere `GSETT` = «D», «L», «M», «M», «G», «V», «S» (0 = domenica).
- Classi di colonna su ogni cella del giorno: `rpm__we` se sabato, domenica o festività; `rpm__oggi` se è oggi.
- **Riga «Turno»** (`tr.tmb__r-turno`, celle `tmb__cell--ro`): vedi §4.5.
- **Righe timbrature**: etichetta `th` = «Entrata» / «Uscita» se in tutto il mese nessun giorno ha più di una coppia; altrimenti «1ª entrata», «1ª uscita», «2ª entrata», … (`ORDINALI = ['1ª','2ª','3ª','4ª','5ª','6ª']`, oltre «{k+1}ª»). Tra una coppia e la successiva (righe «uscita» tranne l'ultima) bordo inferiore tratteggiato (`tr.tmb__r-sep`).
  - Cella con timbratura: `button.tmb__time` con l'ora «HH:MM», classe `rpm__in` (verde) per le entrate o `rpm__out` (rosso) per le uscite; se la timbratura è quella che **non coincide** col turno, in più `tmb__time--ko` (rosso, sottolineatura a onda). Se la giornata è stata inserita o corretta dall'HR, ogni orario di quel giorno ha in alto a destra il bollino `fa-solid fa-pen rpm__mod`. Tooltip (contenuto ricco, §4.6).
  - Cella senza timbratura ma con la coppia iniziata (manca l'altra metà): `fa-solid fa-triangle-exclamation tmb__warn` (arancio `--color-warning` #F57D03, 10px), aria-label «{entrata|uscita} mancante», Tooltip «Entrata mancante: doppio clic per aggiungerla» / «Uscita mancante: doppio clic per aggiungerla». Eccezione: oggi l'uscita mancante **non** si segnala (il dipendente è ancora dentro).
  - Cella vuota: niente.
  - Giorni futuri: classe `tmb__cell--fut`, sempre vuoti (le timbrature future non esistono).
- **Riga «Ore»** (`tr.tmb__r-ore`, celle `tmb__cell--ro`): minuti lavorati del giorno in formato compatto `H:MM` (es. «8:02»), vuoto se 0; nella colonna Totale la somma del mese nello stesso formato (es. «120:15»).
- **Footer** `.rpm__foot`: a sinistra `.rpm__tot` con, in quest'ordine (le voci condizionali compaiono solo se > 0):
  - «**{n}** Timbratura» / «**{n}** Timbrature» (sempre; numero in `.rpm__tot-ord`, `--chart-1`);
  - «**{fmtOre(ore)}** Lavorate» (sempre; `fmtOre` = «8h» o «8h 05m»);
  - «**{n}** Dall'App Op!» (`.rpm__tot-per`, `--chart-4`): timbrature con postazione «App Op!»;
  - «**{n}** Giorno con timbratura mancante» / «**{n}** Giorni con timbrature mancanti» (`.rpm__tot-ano`, `--chart-2`): giorni, escluso oggi, con almeno una coppia incompleta;
  - «**{n}** Giorno che non coincide col turno» / «**{n}** Giorni che non coincidono col turno» (`.tmb__tot-ko`, rosso `--color-error`);
  - `fa-solid fa-pen` + «{n} giorno modificato» / «{n} giorni modificati» (`.rpm__tot-mod`, blu): giorni con timbrature corrette a mano e almeno una coppia.
  - A destra `.rpm__hint`: «Clic su un orario per modificarlo · doppio clic su una casella vuota per aggiungere».
- **Stato vuoto** (nessun dipendente dopo i filtri): `.rpm__empty` «Nessun dipendente per i filtri selezionati.»

### 4.5 Cella «Turno» (`CellaTurno`)

- Settimana **non pianificata** (nessuna assegnazione in tutta la settimana lun–dom che contiene il giorno): cella vuota, nessun tooltip.
- Settimana pianificata:
  - con turno: lettera della fascia `b.tmb__f.tmb__f--{M|P|N}` («M», «P», «N»);
  - senza turno (riposo): `span.tmb__f-rip` «–» (trattino lungo `–`, grigio);
  - se la giornata ha una discrepanza: classe `tmb__turno--ko` (la lettera, non il trattino, prende la sottolineatura a onda rossa) e, dopo, l'icona `fa-solid fa-circle-exclamation tmb__ko` (rossa 10px).
- `aria-label` dello span: «Turno: {testo}» + «. {titolo della discrepanza}» se c'è.
- Tooltip (contenuto ricco `.rpm__tip`): prima riga in grassetto «Turno: {testo}», dove `{testo}` = «{Mattina|Pomeriggio|Notte} {inizio}–{fine}» (+ « · {struttura del turno}» solo se le strutture del cliente sono più di una) oppure «Riposo»; se c'è una discrepanza seconda riga `.tmb__tip-ko` «{titolo}: {testoHr}».
- Si mostra anche nei giorni futuri delle settimane pianificate (senza discrepanze: nel futuro non se ne calcolano).

### 4.6 Tooltip di un orario (`CellaTooltip`, `.rpm__tip`)

Righe:
1. grassetto: «{Entrata|Uscita} delle {HH:MM} · {g} {mese breve} {anno}» (mese breve = prime 3 lettere minuscole: «gen», «feb», … «dic»), es. «Entrata delle 07:02 · 4 dic 2026»;
2. «Postazione: {postazione}»;
3. «Struttura: {struttura}» — solo se le strutture del cliente sono più di una (struttura risolta come in §6.4);
4. la nota della timbratura, se c'è;
5. solo sulla timbratura che non coincide: `.tmb__tip-ko` «{titolo}: {testoHr}».

### 4.7 Modale «Nuova timbratura» / «Modifica timbratura» (`Modal size="md"`, contenitore `.tmb-form`)

Titolo «Nuova timbratura» oppure «Modifica timbratura» (quando si apre da un orario esistente). Campi in ordine:

1. `SelectField` name `dipendente`, label «Dipendente», `required`, placeholder «Scegli il dipendente», opzioni = tutti i dipendenti (ordine per id) con etichetta «{cognome} {nome} · {reparto}» (es. «Grimaudo Andrea · Front office»), valore = id.
2. Griglia `.tmb-form__grid` (3 colonne):
   - `DatePickerField` name `data`, label «Data»;
   - `DatePickerField` name `ora`, label «Ora», `type="time"`;
   - `SelectField` name `tipo`, label «Tipo», opzioni «Entrata» (`entrata`), «Uscita» (`uscita`).
3. Riga `.tmb-form__pair` (2 colonne) **solo se il cliente ha più di una struttura**; altrimenti il contenitore non ha classe e c'è solo la Postazione a tutta larghezza:
   - `SelectField` name `postazione`, label «Postazione», opzioni `POSTAZIONI` = «kiosk ingresso personale», «App Op!», «principale», «inserita dall'HR» (+ il valore corrente se diverso, in fondo);
   - `SelectField` name `struttura`, label «Struttura», opzioni = strutture del cliente (+ il valore corrente se non in elenco).
4. **Controllo dal vivo** `.tmb-form__check` (`role="status"`), solo quando la timbratura così compilata è proprio quella che genera la discrepanza della giornata (§5.6): icona `fa-solid fa-circle-exclamation`, poi «**{titolo}.** {testoHr}» e sotto, in `em`, «Al salvataggio parte il messaggio all'ufficio del personale e al dipendente nell'App Op!.» — la parte « e al dipendente nell'App Op!» solo se la regola «Anche il dipendente, nell'App Op!» è attiva (altrimenti «Al salvataggio parte il messaggio all'ufficio del personale.»).
5. `InputField` name `note`, label «Note (opzionale)», placeholder «Es. recupero, timbratura dimenticata…».
6. Se la data è dopo oggi: `p.tmb__hint.tmb__hint--warn` (rosso) «La data è nel futuro: la timbratura comparirà nello storico da quel giorno.»
7. Azioni `.tmb-form__actions` (a destra):
   - solo in modifica, a sinistra: `sib-btn sib-btn--ghost tmb-form__del` `fa-solid fa-trash` «Elimina» (testo rosso);
   - `sib-btn sib-btn--secondary` «Annulla»;
   - `sib-btn sib-btn--primary` «Aggiungi timbratura» (nuova) / «Salva modifiche» (modifica), disabilitato se mancano dipendente, data o ora.

### 4.8 Modale «Regole di timbratura» (`Modal size="md"`, contenitore `.tmb-reg`)

- Testo d'apertura `.tmb-reg__lead`: «Ogni timbratura si confronta col turno del giorno in «Turni del personale». Quando non coincide parte un messaggio all'ufficio del personale e, se vuoi, anche al dipendente.»
- Elenco `.tmb-reg__list` (riquadro con bordo), quattro voci `.tmb-reg__item`; ciascuna: icona a sinistra (`fa-solid <icona> tmb-reg__ico`), poi `ToggleSwitch` con label e description, poi eventuali campi numerici (`.tmb-reg__nums`):

| Chiave | Icona | Label | Description | Campi |
| --- | --- | --- | --- | --- |
| `orario` | `fa-clock` | «Fuori dall'orario del turno» | «L'entrata cade fuori dalla fascia del turno: per esempio timbra la mattina ma è di turno il pomeriggio.» | `InputField type="number"` name `anticipo` label «Anticipo accettato (min)» (`anticipoMax`); `InputField type="number"` name `ritardo` label «Fuori orario dopo (min)» (`ritardoMax`), hint «Prima è un ritardo, non un altro turno». Entrambi `min=0 max=600`, disabilitati se il toggle è spento. |
| `struttura` | `fa-hotel` | «In un'altra struttura» | «Timbra in una struttura diversa da quella in cui è previsto il turno.» | — |
| `senzaTurno` | `fa-bed` | «Senza turno» | «Timbra in un giorno di riposo, di ferie o di malattia.» | — |
| `mancata` | `fa-user-clock` | «Entrata mancante» | «Il turno è iniziato e non c'è nessuna entrata.» | `InputField type="number"` name `mancata` label «Segnala dopo (min)» (`mancataDopo`), `min=0 max=600`, disabilitato se il toggle è spento. |

- Voce spenta: classe `tmb-reg__item--off` (icona grigia).
- Blocco destinatari `.tmb-reg__dest`: titolo «Chi riceve il messaggio»; riga fissa `fa-solid fa-lock` + «Ufficio del personale: sempre, nel Centro notifiche e nella campanella»; `ToggleSwitch` label «Anche il dipendente, nell'App Op!», description «Con l'orario e la struttura in cui è previsto il suo turno» (`avvisaDipendente`).
- Azioni `.tmb-form__actions`: a sinistra `sib-btn sib-btn--ghost tmb-reg__reset` `fa-solid fa-rotate-left` «Valori consigliati»; poi `sib-btn sib-btn--secondary` «Annulla» e `sib-btn sib-btn--primary` «Salva regole».

### 4.9 Notifiche all'ufficio del personale (fuori dalla pagina)

**Campanella** (`NotifMenu`, discrepanze di **oggi**): per ciascuna una voce con titolo = `titolo` della discrepanza, testo = testo HR (§6.8, variante breve), riferimento «Ufficio del personale · {reparto}», data «Oggi {HH:MM}» (minuto dell'evento), link «Apri Timbrature» (→ `hr-timbrature`). Severità `error` (rossa) se i tipi includono `struttura` o `mancata`, altrimenti `warning`. Sono le prime della lista (prima di «Avviso di ritardo», dei turni e delle altre).

**Centro notifiche** (discrepanze di oggi e dei 6 giorni precedenti): titolo, testo, riferimento come sopra; data «{GGG} {dd} {MMM}» maiuscolo (es. «VEN 04 DIC»), ora «HH:MM»; gruppo «oggi» / «mese corrente» / «precedenti»; badge di severità «Errore» o «Avviso». Quelle di oggi arrivano non lette, quelle dei giorni passati già lette. Selezionandone una, il pannello di dettaglio (`DettaglioTimbratura`) mostra:

- paragrafo `.notifiche__detail-lead` con il `testoHr` (senza la coda sull'App Op!);
- lista `dl.notifiche__detail-list`, righe `dt`/`dd`:
  - «Dipendente»: «{nome} {cognome} · {reparto}»;
  - «Giorno»: data estesa `it-IT` (`weekday: long, day: numeric, month: long`), es. «venerdì 4 dicembre»;
  - «Discrepanza»: etichette dei tipi unite da « · » («Fuori orario», «Altra struttura», «Senza turno», «Entrata mancante»);
  - «Turno previsto»: «{Fascia} {inizio}–{fine}» + « · {struttura del turno}» se nota, oppure «Nessuno ({motivo})» (motivo di default «riposo»);
  - «Timbratura»: «Entrata {HH:MM}» + « ({fascia in minuscolo})» se la fascia dell'orario è diversa da quella del turno + « · {struttura della timbratura}» + « · {postazione}», oppure «Nessuna entrata»;
- se `avvisaDipendente` è attivo: `blockquote.notifiche__detail-msg` con intestazione `fa-solid fa-mobile-screen` «Inviato a {nome} nell'App Op!» e sotto il `testoDipendente`;
- azioni `.notifiche__detail-actions`: `sib-btn sib-btn--secondary` `fa-light fa-calendar-week` «Apri Turni del personale» (→ `turni-personale`), `sib-btn sib-btn--primary` `fa-light fa-fingerprint` «Apri Timbrature» (→ `hr-timbrature`).

Collegata: la notifica **«Avviso di ritardo»** (dipendente che segnala il ritardo dall'App Op!) porta anch'essa a questa pagina; è descritta in §6.10.

## 5. Stati e interazioni

### 5.1 Stato iniziale

- Mese e anno correnti; reparto «Tutti i reparti»; ricerca vuota; toggle spento; nessuna modale aperta.
- Tutti i 12 dipendenti, in ordine di id (nessun ordinamento alfabetico), un riquadro ciascuno. Nessuna paginazione.
- Le discrepanze si ricalcolano **ogni minuto** (orologio interno aggiornato ogni 60 s): una «mancata» compare da sola quando scade la tolleranza.

### 5.2 Filtri

- **Reparto**: uguaglianza esatta col reparto del dipendente.
- **Cerca**: «{nome} {cognome}» in minuscolo contiene il testo cercato (spazi ai lati tolti, case-insensitive).
- **Toggle «Solo chi non coincide col turno»**: tiene i dipendenti filtrati che hanno almeno una giornata con discrepanza nel mese visualizzato. Il numero tra parentesi resta quello dei giorni (§4.2).
- I filtri si combinano in AND; nessun filtro è persistito.

### 5.3 Navigazione del mese

- «‹» / «›» spostano di un mese (con cambio d'anno); «Oggi» torna al mese corrente.
- Il mese mostra sempre tutti i giorni; quelli dopo oggi sono vuoti (`tmb__cell--fut`) salvo la riga Turno.

### 5.4 Clic su un orario → «Modifica timbratura»

Apre la modale precompilata: dipendente, data del giorno, ora, tipo, postazione, struttura risolta (§6.4), note.

### 5.5 Doppio clic su una casella vuota → «Nuova timbratura»

Solo su un giorno non futuro e su una cella entrata/uscita **senza** timbratura (anche le celle col triangolo «mancante»). Apre la modale con: dipendente della riga, data del giorno, tipo = quello della riga (entrata/uscita), ora = **adesso** (HH:MM) se il giorno è oggi, altrimenti «09:00» per l'entrata e «18:00» per l'uscita; postazione «inserita dall'HR»; struttura = struttura del turno di quel giorno, o in mancanza quella abituale (§6.4); note vuote.

Il pulsante «Nuova timbratura» dell'header apre la stessa modale con dipendente vuoto, data oggi, ora adesso, tipo «Entrata», postazione «inserita dall'HR», struttura = la prima del cliente.

Nota di comportamento: cambiando dipendente o data **nella** modale la struttura proposta **non** si ricalcola (resta quella iniziale).

### 5.6 Controllo dal vivo nella modale

A ogni modifica del form, se dipendente, data e ora sono compilati, il dipendente esiste e la settimana della data è pianificata:
1. si costruisce la timbratura del form (`min` dall'ora, verso, postazione, struttura scelta);
2. si prendono le timbrature della giornata (escludendo quella in modifica se è lo stesso giorno dello stesso dipendente), ciascuna con la struttura risolta;
3. si calcola la discrepanza della giornata (§6.5) col turno del giorno, l'assenza **approvata** del giorno e le regole, **senza** il taglio al minuto corrente (`adesso = 1440`);
4. il riquadro compare solo se la discrepanza esiste **e** la sua timbratura colpevole è proprio quella del form. Di conseguenza: un'uscita non lo fa mai comparire (il controllo guarda solo le entrate), la «mancata» non compare mai, una data futura non lo fa comparire.

### 5.7 Salvataggio

- Nuova: id `t<Date.now()>`. Modifica: stesso id.
- Se in modifica sono cambiati dipendente o giorno, la timbratura viene tolta dalla giornata d'origine.
- Nella giornata di destinazione: sostituita (stesso giorno) o aggiunta in coda. La lista salvata è **l'intera giornata** (le timbrature generate di quel giorno diventano anch'esse correzioni manuali: tutti gli orari del giorno prendono il bollino «modificato» e la presenza si ricalcola dalle timbrature).
- Note: spazi tolti, vuote → assenti. Struttura: salvata se valorizzata.
- Toast, in quest'ordine:
  1. solo se il controllo dal vivo era attivo: `toast.warning('{titolo}: messaggio inviato all'ufficio del personale e a {nome} nell'App Op!.', 'Timbrature')` (senza « e a {nome} nell'App Op!» se la regola per il dipendente è spenta);
  2. `toast.success('{Entrata|Uscita} delle {HH:MM} di {nome} {cognome} registrata.', 'Timbratura aggiunta')` oppure `'… aggiornata.'`, titolo `'Timbratura modificata'`.
- La modale si chiude. La griglia, il Registro presenze, i Cedolini, la campanella e il Centro notifiche si aggiornano subito (le discrepanze sono ricalcolate dalle timbrature).

### 5.8 Eliminazione

«Elimina» (solo in modifica) → ConfirmDialog: titolo «Elimina timbratura», messaggio «Eliminare l'{entrata|uscita} delle {HH:MM} del {gg/mm/aaaa} di {nome} {cognome}? La presenza della giornata verrà ricalcolata.», pulsante «Elimina» (danger). Confermato: la timbratura esce dalla giornata, toast `success('Timbratura eliminata.', 'Eliminata')`, modale chiusa. Annullato: nulla.

### 5.9 Regole di timbratura

- La modale parte dalle regole salvate (copia locale, montata a ogni apertura).
- Toggle e campi modificano solo la copia. I numeri si limitano a 0…600 (`max(0, min(600, Number(v) || 0))`; campo svuotato → 0).
- «Valori consigliati» riporta la copia ai default (§6.2) **senza salvare**.
- «Annulla», ✕ o Esc chiudono senza salvare.
- «Salva regole»: salva, chiude, `toast.success('Regole di timbratura aggiornate.', 'Timbrature')`. Effetto immediato su griglia, contatore del toggle, campanella, Centro notifiche e controllo dal vivo.

### 5.10 Export Excel

Clic sull'icona xls (abilitata se c'è almeno un dipendente visibile): file `timbrature_{aaaa}-{mm}.xls` con `exportXls` (§3.18.4 di `00-fondamenta.md`, toast «{n} righe esportate in Excel.» / «Esportazione completata»). Righe: per ogni dipendente **visibile** (filtri e toggle compresi), per ogni giorno del mese, per ogni coppia, prima l'entrata poi l'uscita (se presenti). Colonne:

| Colonna | Valore |
| --- | --- |
| Dipendente | «{nome} {cognome}» |
| Reparto | reparto |
| Tipo | «Entrata» / «Uscita» |
| Data | «gg/mm/aaaa» |
| Ora | «HH:MM» |
| Postazione | postazione |
| Struttura | struttura risolta (§6.4), anche con una sola struttura |
| Turno | «{Fascia} {inizio}–{fine} · {struttura del turno}» se c'è turno; «Riposo» se la settimana è pianificata e non c'è turno; vuoto se la settimana non è pianificata |
| Non coincide | solo sulla riga della timbratura colpevole: etichette dei tipi unite da «, » (es. «Fuori orario, Altra struttura»); altrimenti vuoto |
| Note | nota o vuoto |

### 5.11 Stati vuoti, caricamento, errore

- Nessun dipendente dopo i filtri: «Nessun dipendente per i filtri selezionati.» (export disabilitato).
- Mese senza settimane pianificate: riga Turno vuota, nessuna timbratura segnata, contatore del toggle «(0)».
- Nessun caricamento né errore: dati calcolati in memoria (mock). Con il backend: skeleton dei riquadri durante il caricamento e toast d'errore `toast.error` sul salvataggio fallito, lasciando la modale aperta.

## 6. Dati e regole di business

### 6.1 Entità

**Timbratura** (estesa):

| Campo | Tipo | Obbl. | Significato |
| --- | --- | --- | --- |
| `id` | string | sì | Generate `"{dipId}|{iso}-e{i}"` / `-u{i}`; nuove `t<timestamp>`. |
| `min` | number | sì | Minuto del giorno 0…1439. |
| `verso` | `'entrata' \| 'uscita'` | sì | |
| `postazione` | string | sì | «kiosk ingresso personale», «App Op!», «principale», «inserita dall'HR». |
| `note` | string | no | |
| `struttura` | string | no | **Nuovo**. Struttura in cui è stata timbrata (kiosk o QR della struttura, oppure scelta dall'HR). Assente = vale la regola di §6.4. |
| `fuoriSede` | boolean | no | **Solo demo**: timbratura generata in una struttura diversa da quella del turno. Non serve al backend. |

**RegoleTimbratura** (un documento per cliente/struttura):

| Campo | Tipo | Default | Significato |
| --- | --- | --- | --- |
| `orario` | boolean | `true` | Controlla l'entrata fuori dall'orario del turno. |
| `anticipoMax` | number (min, 0…600) | `60` | Anticipo sull'inizio del turno ancora accettato. |
| `ritardoMax` | number (min, 0…600) | `120` | Oltre questi minuti dopo l'inizio la prima entrata è «fuori orario» (prima è un semplice ritardo). |
| `struttura` | boolean | `true` | Controlla la struttura della timbratura. |
| `senzaTurno` | boolean | `true` | Controlla le timbrature nei giorni senza turno. |
| `mancata` | boolean | `true` | Controlla il turno iniziato senza entrata. |
| `mancataDopo` | number (min, 0…600) | `60` | Minuti dall'inizio del turno dopo i quali l'entrata mancante si segnala. |
| `avvisaDipendente` | boolean | `true` | Messaggio anche al dipendente nell'App Op! (l'ufficio del personale riceve sempre). |

**Discrepanza** (calcolata; una per persona e giorno):

| Campo | Tipo | Significato |
| --- | --- | --- |
| `id` | string | `"{dipId}|{iso}"`. |
| `dip` | DipendentePresenze | id, nome, cognome, reparto. |
| `iso` | `aaaa-mm-gg` | Giorno. |
| `tipi` | `('orario' \| 'struttura' \| 'senza-turno' \| 'mancata')[]` | Uno solo, oppure `['orario','struttura']` in quest'ordine. |
| `alle` | number | Minuto dell'evento: la timbratura colpevole, o `inizio turno + mancataDopo` per la mancata. Ordina le notifiche e dà l'ora mostrata. |
| `timbratura` | Timbratura? | La timbratura colpevole (sempre un'entrata); assente per la mancata. |
| `turno` | TurnoDelGiorno? | Turno del giorno; assente per senza-turno. |
| `strutturaTurno` | string? | Struttura del turno (solo se c'è turno). |
| `strutturaTimbratura` | string? | Struttura della timbratura colpevole. |
| `fasciaTimbratura` | `'M'\|'P'\|'N'\|null`? | Fascia in cui cade l'orario della timbratura colpevole (§6.6). |
| `motivo` | string? | Solo senza-turno: «giorno di riposo», «ferie», «malattia» o il tipo dell'assenza. |
| `titolo` | string | §6.8. |
| `testoHr` | string | §6.8. |
| `testoDipendente` | string | §6.8. |

Etichette dei tipi (`ETICHETTA_DISCREPANZA`): `orario` «Fuori orario», `struttura` «Altra struttura», `senza-turno` «Senza turno», `mancata` «Entrata mancante».

**Dal modello dei turni** (store `useTurniPersonaleStore`, scheda 11):

```ts
type Fascia = 'M' | 'P' | 'N'
FASCE = ['M', 'P', 'N']
FASCIA_INFO = { M: { nome: 'Mattina', icona: 'fa-sun' }, P: { nome: 'Pomeriggio', icona: 'fa-cloud-sun' }, N: { nome: 'Notte', icona: 'fa-moon' } }
interface OrarioFascia { attiva: boolean; inizio: 'HH:MM'; fine: 'HH:MM' }
type OrariReparto = Record<Fascia, OrarioFascia>
interface TurnoDelGiorno {
  fascia: Fascia
  inizio: number          // minuti dalla mezzanotte
  fine: number            // minuti; se fine ≤ inizio (notte) fine = fine + 1440
  orario: OrarioFascia
  sede?: string           // struttura scelta all'assegnazione
}
// stato: assegnazioni: Record<iso, dipId[]>, fasce: Record<"iso|dipId", Fascia>,
//        orari: Record<Reparto, OrariReparto>, sedi: Record<"iso|dipId", string>
```

`ORARI_DEFAULT` (orari delle fasce per reparto; «off» = fascia non attiva):

| Reparto | M | P | N |
| --- | --- | --- | --- |
| Front office | 07:00–15:00 | 15:00–23:00 | 23:00–07:00 |
| F&B | 06:30–14:30 | 16:00–24:00 | 00:00–06:00 off |
| Housekeeping | 08:00–16:00 | 14:00–22:00 | 22:00–06:00 off |
| Manutenzione | 07:00–15:00 | 13:00–21:00 | 21:00–07:00 off |
| Cucina | 06:00–14:00 | 15:00–23:00 | 23:00–06:00 off |
| Amministrazione | 08:30–14:30 | 13:00–18:00 off | 22:00–06:00 off |

- `turnoDi(st, id, iso)`: `null` se `id` non è in `assegnazioni[iso]`; altrimenti fascia = `fasce["iso|id"] ?? 'M'`, orario = `orari[reparto][fascia] ?? ORARI_DEFAULT[reparto][fascia]`, `inizio = minuti(orario.inizio)`, `fine = minuti(orario.fine)` (+1440 se ≤ inizio), `sede = sedi["iso|id"]`.
- `settimanaPianificata(st, iso)`: vero se almeno un giorno della settimana **lunedì–domenica** che contiene `iso` ha almeno un'assegnazione.
- `sedeAbituale(id, elenco)`: `elenco[(SEDE_DEMO[id] ?? 0) % elenco.length]` con `SEDE_DEMO = { 4: 1, 7: 1, 10: 2 }`; `''` se l'elenco è vuoto. Con il backend: struttura abituale dell'anagrafica.
- `strutturaTurno(t, id, elenco) = t.sede ?? sedeAbituale(id, elenco)`.
- `elenco` = strutture del cliente corrente (`useStrutturaCorrente().elenco`: quelle del cliente assistito, o del profilo caricato, o dell'organizzazione; demo «Hotel Noto», «Hotel Siracusa», «Hotel Catania», «Resort Taormina»). «Più strutture» = `elenco.length > 1`.
- `assenzaDi(richieste, id, iso)`: richiesta del dipendente che copre il giorno in stato «Approvata», «Da approvare» o «Al responsabile» (le approvate prevalgono) → `{ tipo, inAttesa, ore? }`. Per il confronto si usa **solo se approvata** (`!inAttesa`).
- `bloccaTurno(a) = a && !a.inAttesa && a.tipo !== 'Permesso' && !(a.tipo === 'ROL' && a.ore != null && a.ore < 8)`.

### 6.2 Costanti

- `REGOLE_TIMBRATURA_DEFAULT = { orario: true, anticipoMax: 60, ritardoMax: 120, struttura: true, senzaTurno: true, mancata: true, mancataDopo: 60, avvisaDipendente: true }`.
- `GIORNO_MIN = 1440`.
- `POSTAZIONI = ['kiosk ingresso personale', 'App Op!', 'principale', "inserita dall'HR"]`.

### 6.3 Righe della griglia

- **Coppie** (`coppieDi`): timbrature del giorno ordinate per minuto; per ciascuna: se è un'entrata, o non c'è una coppia precedente, o la precedente ha già l'uscita → nuova coppia (`{entrata}` oppure `{uscita}` da sola); altrimenti diventa l'uscita della coppia precedente.
- `righeCoppie = max(1, max numero di coppie in un giorno del mese)` per quel dipendente.
- **Ore lavorate del giorno** = Σ sulle coppie complete di `max(0, uscita.min − entrata.min)`.
- **Mancante**: cella della coppia k senza la timbratura di quel verso, con la coppia esistente; esclusa l'uscita di oggi.
- **Giorni modificati**: giornate con timbrature corrette a mano (`timbrature["dipId|iso"]` salvato) e almeno una coppia.
- **Giorni futuri** (`iso > oggi`): nessuna coppia, nessuna discrepanza.

### 6.4 Struttura di una timbratura

Nella pagina (`strutturaTimbratura`) e nel calcolo (`strutturaDi`), in quest'ordine:
1. se la timbratura ha `struttura` → quella;
2. altrimenti `sede` = struttura del turno del giorno (`strutturaTurno`), o, se quel giorno non c'è turno, la struttura abituale (`sedeAbituale`);
3. se la timbratura è `fuoriSede` (demo) → «altra struttura» = `altre[sede.length % altre.length]` dove `altre` = elenco senza `sede` (se `altre` è vuoto resta `sede`);
4. altrimenti `sede`.

Esempio con l'elenco demo: sede «Hotel Noto» (10 caratteri) → altre = [Hotel Siracusa, Hotel Catania, Resort Taormina], 10 % 3 = 1 → «Hotel Catania».

Proposta nella modale nuova timbratura (`strutturaPrevista`): senza dipendente → `elenco[0]`; con dipendente → struttura del turno del giorno, altrimenti struttura abituale.

### 6.5 Calcolo della discrepanza di una giornata (`verificaGiornata`)

Input: dipendente, giorno `iso`, timbrature del giorno, turno del giorno (`turnoDi`) o `null`, assenza **approvata** o `null`, contesto `{ orari del reparto, elenco strutture, regole, oggiIso, adesso (minuti) }`.

Precondizioni (in `useVerificaTurni`, prima di chiamarla):
- **solo nelle settimane pianificate**: se `settimanaPianificata(iso)` è falso → nessuna discrepanza;
- il giorno futuro → nessuna discrepanza (`iso > oggiIso` → `null`);
- **oggi solo fino al minuto corrente**: le timbrature generate di oggi arrivano già filtrate a `min ≤ adesso` (registro presenze) e la mancata di oggi aspetta che `adesso ≥ scadenza`.

Algoritmo:

```
sedeTurno = turno ? strutturaTurno(turno) : sedeAbituale(dip)
strutturaDi(t) = §6.4
entrate = timbrature con verso 'entrata', ordinate per min crescente
fuori   = (turno == null) || bloccaTurno(assenza)

// A. Nessuna entrata
se entrate è vuoto:
    se fuori || !regole.mancata || !turno            → nessuna discrepanza
    scade = turno.inizio + regole.mancataDopo
    se scade ≥ 1440                                   → nessuna
    se iso == oggi && adesso < scade                  → nessuna (non ancora)
    se ci sono timbrature (solo uscite)               → nessuna
    → MANCATA, alle = scade

prima = entrate[0]           // la PRIMA ENTRATA = l'entrata col minuto più basso del giorno
                             // (le uscite non contano mai; le entrate dopo mezzanotte del turno
                             //  di notte appartengono al giorno dopo e non sono confrontate)

// B. Giorno senza turno (riposo, o ferie/malattia/ROL intero approvati)
se fuori:
    se !regole.senzaTurno                             → nessuna
    motivo = assenza == null ? 'giorno di riposo'
           : assenza.tipo == 'Ferie' ? 'ferie'
           : assenza.tipo == 'Malattia' ? 'malattia'
           : assenza.tipo                              // es. 'ROL'
    → SENZA-TURNO, timbratura = prima, alle = prima.min

// C. Giorno con turno
tipi = []; colpevole = prima
se regole.orario:
    primaFuori = prima.min < turno.inizio − anticipoMax  ||  prima.min > turno.inizio + ritardoMax
    altraFuori = prima entrata successiva (entrate[1..]) con
                 t.min < turno.inizio − anticipoMax  ||  t.min ≥ turno.fine
    se primaFuori || altraFuori: tipi += 'orario'; colpevole = primaFuori ? prima : altraFuori
se regole.struttura && elenco.length > 1:
    sbagliata = prima entrata (in ordine di minuto) con strutturaDi(t) ≠ sedeTurno
    se sbagliata: tipi += 'struttura'; se 'orario' non è in tipi: colpevole = sbagliata
se tipi vuoto                                         → nessuna
→ ORARIO e/o STRUTTURA, timbratura = colpevole, alle = colpevole.min
```

Note:
- **Una sola discrepanza per persona e giorno** (`id = "dipId|iso"`): A, B e C si escludono; in C i due tipi si fondono in una sola discrepanza.
- La finestra di tolleranza vale per la **prima** entrata (anticipo e ritardo); le entrate successive (rientro dalla pausa) sono fuori solo se prima di `inizio − anticipoMax` o da `fine` in poi.
- Le uscite non generano mai discrepanze.
- Con una sola struttura il controllo «struttura» non si fa.

Esempio (Front office, turno M 07:00–15:00, regole di default): entrata 05:59 → fuori orario (prima di 06:00); 06:00 → ok; 09:00 → ok (ritardo); 09:01 → fuori orario; rientro alle 15:00 → fuori orario.

### 6.6 Fascia in cui cade un orario (`fasciaDellOra`)

Per le fasce in ordine M, P, N, la prima che soddisfa la condizione (o `null`):

```
o = orari[reparto][f]; se !o.attiva → salta
a = minuti(o.inizio) − 60          // un'ora d'anticipo sull'inizio
b = minuti(o.fine); se b ≤ minuti(o.inizio): b += 1440
cade se (min ≥ a && min < b) || (min + 1440 ≥ a && min + 1440 < b)
```

Serve solo per i testi («(fascia di mattina)») e per la riga «Timbratura» del dettaglio. Esempio Front office: 14:10 → M (la finestra di P inizia alle 14:00 ma M viene prima); 07:03 → M; 23:30 → N.

### 6.7 La preposizione «presso» (`presso(struttura)`)

Regole in ordine, case-insensitive sull'inizio del nome:
1. inizia con una parola tra `locanda|villa|casa|masseria|tenuta|dimora|residenza|pensione|foresteria|baita|osteria|trattoria|taverna` (parola intera) → «alla {s}»;
2. inizia con vocale o «h» → «all'{s}» (es. «all'Hotel Noto»);
3. inizia con «s» + consonante, «z», «gn», «ps», «x», «y» → «allo {s}»;
4. altrimenti → «al {s}» (es. «al Resort Taormina»).

### 6.8 Testi dei messaggi (identici al codice)

Variabili:
- `{nome}` = «{dip.nome} {dip.cognome}», `{n}` = `dip.nome`, `{rep}` = reparto;
- `{quando}` = «oggi» se è oggi, «ieri» se è ieri, altrimenti «il {g} {mese minuscolo}» (es. «il 2 dicembre»);
- `{era}` = «è» se oggi, altrimenti «era»;
- `{fascia}` = nome della fascia in minuscolo («mattina», «pomeriggio», «notte»);
- `{orario}` = «{orario.inizio}–{orario.fine}» (trattino `–`), es. «07:00–15:00»;
- `{HH:MM}` = minuto della timbratura;
- più strutture = `elenco.length > 1`.

**Mancata** — `dove` = « {presso(sedeTurno)}» se più strutture, altrimenti vuoto.
- titolo: «Turno senza timbratura»
- HR: «{nome} ({rep}) {era} di turno {quando}{dove}, {fascia} {orario}: nessuna entrata timbrata {mancataDopo} minuti dopo l'inizio.»
- dipendente: «Ciao {n}, il tuo turno di {fascia} ({orario}){dove} è iniziato alle {orario.inizio} e non risulta nessuna entrata. Se sei in servizio ricordati di timbrare, altrimenti avvisa l'ufficio del personale.»

**Senza turno** — `doveTimbr` = « {presso(struttura della prima entrata)}» se più strutture.
- titolo: «Timbratura senza turno»
- HR: «{nome} ({rep}) ha timbrato l'entrata alle {HH:MM}{doveTimbr}, ma {quando} non {era} di turno ({motivo}).»
- dipendente: «Ciao {n}, hai timbrato l'entrata alle {HH:MM}{doveTimbr}, ma {quando} non risulti di turno ({motivo}). Se ti hanno chiesto di coprire un turno avvisa l'ufficio del personale.»

**Orario / struttura** — sulla timbratura colpevole:
- `inFascia` = « (fascia di {fascia della timbratura})» se i tipi includono `orario`, la fascia della timbratura esiste ed è diversa da quella del turno; altrimenti vuoto;
- `timbrato` = «l'entrata alle {HH:MM}{inFascia}» + « {presso(struttura della timbratura)}» se più strutture;
- titolo: due tipi «Timbratura fuori orario e in un'altra struttura»; solo orario «Timbratura fuori dall'orario del turno»; solo struttura «Timbratura in un'altra struttura»;
- HR: «{nome} ({rep}) ha timbrato {timbrato}: il turno {delGiorno} » + 
  - solo struttura: «({fascia} {orario}) {era} previsto {presso(sedeTurno)}»
  - solo orario: «{era} di {fascia}, {orario}»
  - due tipi: «{era} di {fascia}, {orario}, {presso(sedeTurno)}»
  
  + «.»
- dipendente: «Ciao {n}, hai timbrato {timbrato}, ma il tuo turno {delGiorno} {previsto}. Se hai cambiato turno con un collega avvisa l'ufficio del personale.», con `previsto`:
  - due tipi: «è di {fascia} ({orario}) {presso(sedeTurno)}»
  - solo orario: «è di {fascia} ({orario})»
  - solo struttura: «({fascia} {orario}) è previsto {presso(sedeTurno)}»

`delGiorno` = «di oggi», «di ieri», altrimenti «del {g} {mese}» (es. «il turno del 2 dicembre»).

Esempi (oggi, 4 strutture, Andrea Grimaudo, Front office, turno mattina 07:00–15:00 all'Hotel Noto):
- struttura: HR «Andrea Grimaudo (Front office) ha timbrato l'entrata alle 07:02 all'Hotel Catania: il turno di oggi (mattina 07:00–15:00) è previsto all'Hotel Noto.» · dipendente «Ciao Andrea, hai timbrato l'entrata alle 07:02 all'Hotel Catania, ma il tuo turno di oggi (mattina 07:00–15:00) è previsto all'Hotel Noto. Se hai cambiato turno con un collega avvisa l'ufficio del personale.»
- orario (turno pomeriggio 15:00–23:00, entrata 07:03): HR «Andrea Grimaudo (Front office) ha timbrato l'entrata alle 07:03 (fascia di mattina) all'Hotel Noto: il turno di oggi è di pomeriggio, 15:00–23:00.» · dipendente «Ciao Andrea, hai timbrato l'entrata alle 07:03 (fascia di mattina) all'Hotel Noto, ma il tuo turno di oggi è di pomeriggio (15:00–23:00). Se hai cambiato turno con un collega avvisa l'ufficio del personale.»

**Testo della notifica all'ufficio del personale** (`testoNotificaHr(x, conMessaggio)`):
- regola `avvisaDipendente` spenta → `testoHr`;
- accesa e `conMessaggio = false` (campanella e lista del Centro notifiche) → «{testoHr} Avvisato anche {n} nell'App Op!.» (con il punto finale dopo «App Op!», come nel codice);
- accesa e `conMessaggio = true` (variante lunga, oggi non usata in pagina) → «{testoHr} Messaggio inviato a {n} nell'App Op!: «{testoDipendente}»».

### 6.9 Raccolta delle discrepanze per le notifiche

- `useDiscrepanzeTurni(giorni)`: per i = 0…giorni−1, giorno = oggi − i; per ogni dipendente la discrepanza del giorno (§6.5, regole correnti, adesso = minuto corrente). Ordine: giorno decrescente, poi `alle` decrescente.
- Campanella: `giorni = 1` (solo oggi). Id locali `6200 + i`. Stato letto solo in memoria (si perde al ricaricamento); «Segna tutte come lette» le segna tutte.
- Centro notifiche: `giorni = 7`. Id locali `920000 + i`. Letta = giorno diverso da oggi.
- Non dipendono da preferenze di notifica (non si possono spegnere): l'ufficio del personale le riceve sempre. Nella sola utenza «F&B stand alone» la campanella mostra solo notifiche di ristorazione.

### 6.10 Avvisi di ritardo (dall'App Op!, collegati)

Il dipendente in ritardo lo segnala dall'app prima dell'inizio del turno. Oggi è un mock (`useAvvisiRitardoOggi`, aggiornato ogni minuto):
- per ogni dipendente: `turno = turnoPrevisto(id, oggi)` (§6.11) e `ritardo = ritardoDi(id, oggi)` = `(id*3 + giorno) % 11 === 0 ? 12 + (id % 4)*6 : 0`; se manca uno dei due → niente;
- escluso se oggi non ha segmenti «presente», nessuna timbratura e l'ora è oltre l'inizio del turno;
- `avvisatoAlle = turno.inizio − 12 − (id % 4)*7`; compare solo se `avvisatoAlle ≤ adesso`;
- motivo = `['Traffico sulla statale','Visita medica','Sciopero dei mezzi','Accompagno i figli a scuola',''][id % 5]`; entrata = prima entrata di oggi se c'è.
- Testo: «{nome} ({rep}) arriverà alle {HH:MM previsto} invece delle {HH:MM turno} (+{minuti}').» + « Motivo: {motivo minuscolo}.» se c'è + « Entrata timbrata alle {HH:MM}.» se ha timbrato.
- Campanella: titolo «Avviso di ritardo», severità warning, riferimento «Responsabile HR · {rep}», data «Oggi {avvisatoAlle}», link «Apri Timbrature». Centro notifiche: stesso titolo e testo, canale «App Op!», gruppo oggi, non letta. Attivabili dalla preferenza `avvisiRitardo` di Configura notifiche.

### 6.11 Giornate di presenza nate dai turni (demo)

Dal 04/12/2026 le presenze generate seguono i turni pianificati:
- `turnoPrevisto(id, data)`: se la settimana è pianificata → il turno assegnato `{ inizio, fine: min(fine, 1440), fascia }` (nessuna assegnazione = riposo, `null`); altrimenti il vecchio mock (domenica riposo; `seed = (id*7 + giorno*3 + mese0) % 14`, pari → 07:00–16:00, dispari → 13:00–22:00).
- `segmentiGiorno(id, data, turno)`: senza turno `[assenza 0–1440 «Riposo»]`; altrimenti `ingresso = max(0, inizio + scarto(s0, 6) + ritardo)`, `uscita = 1440` se il turno arriva a mezzanotte (notte), altrimenti `min(1440, fine + scarto(s0+1, 5) + (seed === 9 ? 75 : 0))`; pausa di un'ora a `inizio + 5h` **solo** se il turno dura almeno 7 ore e non è di notte, altrimenti un unico tratto di presenza. (`s0`, `scarto`: come in `01` §3.8 bis.)
- `turnoDellaFascia(id, f)`: turno con gli orari del reparto per la fascia `f` (null se la fascia non è attiva).
- **Anomalie demo** (`anomaliaDemo(id, iso)`, solo settimane pianificate e giorni ≤ oggi, e solo se non c'è una richiesta approvata quel giorno): `doy` = giorno dell'anno da 0; **oggi** il dipendente `1 + (doy % 12)` ha `struttura` e il dipendente `1 + ((doy + 6) % 12)` ha `orario`; per tutti i giorni `h = (id*37 + doy*11) % 29`: 0 → `orario`, 1 → `struttura`, 2 → `senza-turno`, 3 → `mancata`.
  - `mancata` con turno → giornata `[assenza 0–1440]` senza timbrature;
  - `senza-turno` senza turno → presenza della fascia M del reparto (se attiva);
  - `orario` con turno → presenza nella prima fascia tra M e P diversa da quella del turno (se attiva);
  - `struttura` → le timbrature generate hanno `fuoriSede: true` (solo se la giornata non è corretta a mano).
- Postazione delle timbrature generate (`postazioneDi`): dipendenti 8 e 11 (senza App) «kiosk ingresso personale»; id multipli di 3 «App Op!»; gli altri «kiosk ingresso personale».
- Le timbrature salvate dal Registro presenze (modale «Timbrature del giorno», scheda 06) non hanno il campo `struttura`: valgono con la regola di §6.4.

### 6.12 Dati demo

- 12 dipendenti (`DIPENDENTI_HR`, `01` §4.1): 1 Andrea Grimaudo, 2 Giulia Conti, 5 Davide Marini (Front office); 3 Marco Esposito, 12 Paolo Greco (Cucina); 4 Sara Romano, 8 Oscar Pettinari (Housekeeping); 6 Sergio Benvenuti, 7 Manuel Fantoni (Manutenzione); 9 Luca Hambelli (Amministrazione); 10 Elena Bianchi, 11 Chiara Ferri (F&B).
- Turni seed (`useTurniPersonaleStore`, al primo avvio o a ogni cambio di versione): settimana **precedente**, **corrente** e **successiva** (lunedì–domenica rispetto a oggi) generate dal suggerimento di Sibylla, fasce distribuite automaticamente, `sedi` vuoto (tutti nella struttura abituale: Sara Romano e Manuel Fantoni in `elenco[1]` «Hotel Siracusa», Elena Bianchi in `elenco[2]` «Hotel Catania», gli altri in «Hotel Noto»). Quindi le discrepanze esistono solo in quelle tre settimane (fino a oggi); nei mesi precedenti la riga Turno è vuota.
- Regole: default.

### 6.13 Persistenza attuale (`localStorage`, zustand `persist`)

| Chiave | Store | Versione | Contenuto |
| --- | --- | --- | --- |
| `sibylla.regole-timbratura` | `useRegoleTimbraturaStore` | 1 (nessuna migrate) | `regole: RegoleTimbratura`. |
| `sibylla.registro-presenze` | `useRegistroPresenzeStore` | 1 | `timbrature: Record<"dipId|iso", Timbratura[]>` (correzioni, ora con `struttura`), `segmenti`, `straordinarioApprovato`, `timbraturaConNomeFino`, `trasmissioni`. |
| `sibylla.turni-personale` | `useTurniPersonaleStore` | 3 (`migrate` rigenera il seed) | `assegnazioni`, `fasce`, `sedi`, `orari`, `settimane`, `pubblicazioni`, regole del personale, ecc. |
| `sibylla.hr-gestione` | `useHrGestioneStore` | 9 | `richieste` (assenze approvate usate nel confronto). |

Lo stato «letta» delle notifiche di timbratura non è persistito. Nessun messaggio è oggi inviato davvero: le notifiche sono **ricalcolate** dal frontend leggendo gli store. Il backend deve sostituire tutto questo (§7).

## 7. Backend da realizzare

Convenzioni come in `01` §5.1 (prefisso `/Sibylla/hr`, JSON, date `aaaa-mm-gg`, minuti interi, errori `{ error: { code, message } }`). Tutti gli endpoint sono per **cliente** (intestatario) e conoscono l'elenco delle sue strutture con un `strutturaId` stabile; nei JSON si restituisce anche il nome per la UI.

### 7.1 Timbratura dal kiosk / App Op! (con struttura)

`POST /Sibylla/hr/timbrature`

```json
{
  "dipendenteId": 1,
  "strutturaId": "str-hotel-catania",
  "postazione": "kiosk ingresso personale",
  "at": "2026-12-04T07:02:14+01:00",
  "qr": { "postazione": "principale", "token": "1Z4K9Q" },
  "conNome": false
}
```

- La **struttura** arriva dal QR del kiosk: il payload del QR va esteso con l'id della struttura (`https://app.sibyllaop.it/timbra?s=<strutturaId>&p=<postazione>&k=<token>`); il token è valido solo nella finestra di 60 s corrente (o la precedente, per tolleranza di rete). Con `conNome: true` (timbratura scrivendo nome e cognome) la struttura è quella scelta nell'app; 403 se oggi > `timbraturaConNomeFino`.
- Il **verso** lo decide il server: `entrata` se l'ultima timbratura del giorno è un'uscita o non ce ne sono, altrimenti `uscita` (stessa regola dell'app: «Sibylla riconosce da sola se è un'entrata o un'uscita»).
- Transazionale: salva la timbratura, ricalcola la giornata (presenza) e la **discrepanza** del giorno (§6.5), e se è nuova o cambiata esegue il fan-out (§7.5).
- Risposta `201`:

```json
{
  "timbratura": { "id": "tb_8812", "min": 422, "verso": "entrata", "postazione": "kiosk ingresso personale", "strutturaId": "str-hotel-catania", "struttura": "Hotel Catania" },
  "discrepanza": {
    "id": "1|2026-12-04", "tipi": ["struttura"], "alle": 422,
    "titolo": "Timbratura in un'altra struttura",
    "testoHr": "Andrea Grimaudo (Front office) ha timbrato l'entrata alle 07:02 all'Hotel Catania: il turno di oggi (mattina 07:00–15:00) è previsto all'Hotel Noto.",
    "testoDipendente": "Ciao Andrea, hai timbrato l'entrata alle 07:02 all'Hotel Catania, ma il tuo turno di oggi (mattina 07:00–15:00) è previsto all'Hotel Noto. Se hai cambiato turno con un collega avvisa l'ufficio del personale."
  }
}
```

  (`discrepanza: null` se coincide.) Errori: 400 (dati mancanti), 401/403 (token QR scaduto o non valido, struttura non del cliente, `conNome` scaduto), 404 (dipendente).

### 7.2 Storico mensile con turno e discrepanze

`GET /Sibylla/hr/timbrature/mese?anno=2026&mese=12&reparto=&q=&soloDiscrepanze=false`

```json
{
  "nDiscrepanze": 5,
  "dipendenti": [{
    "id": 1, "nome": "Andrea", "cognome": "Grimaudo", "reparto": "Front office",
    "giorni": [{
      "iso": "2026-12-04", "festivita": null, "futuro": false, "manuale": false,
      "pianificato": true,
      "turno": { "fascia": "M", "inizio": 420, "fine": 900, "orario": { "inizio": "07:00", "fine": "15:00" }, "strutturaId": "str-hotel-noto", "struttura": "Hotel Noto" },
      "timbrature": [
        { "id": "tb_8812", "min": 422, "verso": "entrata", "postazione": "kiosk ingresso personale", "struttura": "Hotel Catania", "note": null }
      ],
      "lavorati": 0,
      "discrepanza": { "id": "1|2026-12-04", "tipi": ["struttura"], "alle": 422, "timbraturaId": "tb_8812", "titolo": "…", "testoHr": "…", "testoDipendente": "…" }
    }]
  }]
}
```

- `struttura` di ogni timbratura già **risolta** (§6.4, senza `fuoriSede`). `nDiscrepanze` = giorni con discrepanza dei dipendenti filtrati da reparto e `q` (prima di `soloDiscrepanze`). Giorni futuri senza timbrature; `turno` valorizzato anche nel futuro se pianificato.
- Oggi: solo timbrature avvenute e discrepanze maturate fino all'istante della richiesta.

### 7.3 Correzioni dell'ufficio del personale

- `POST /Sibylla/hr/presenze/{dipendenteId}/{data}/timbrature` — body `{ "min": 540, "verso": "entrata", "postazione": "inserita dall'HR", "strutturaId": "str-hotel-noto", "note": "timbratura dimenticata" }` → `201 { timbratura, giornata, discrepanza }`.
- `PUT /Sibylla/hr/presenze/{dipendenteId}/{data}/timbrature/{id}` — stesso body più eventuali `dipendenteId`/`data` di destinazione (spostamento: toglie dall'origine e aggiunge alla destinazione nella stessa transazione) → `200 { timbratura, giornata, discrepanza }`.
- `DELETE /Sibylla/hr/presenze/{dipendenteId}/{data}/timbrature/{id}` → `204`; ricalcola giornata e discrepanza.
- Restano validi gli endpoint di `01` §5.7 (`PUT …/timbrature` con la lista intera, usato dal Registro presenze); il campo `strutturaId` è opzionale.
- Ogni correzione marca la giornata come «modificata dall'HR», salva autore e istante, e se la discrepanza cambia esegue il fan-out (§7.5). Errori: 400 (ora non valida, verso mancante), 404, 409 (timbratura già cambiata da un altro utente, con `If-Match`/versione).

### 7.4 Controllo dal vivo e regole

- `POST /Sibylla/hr/timbrature/verifica` — **nessun effetto collaterale**. Body `{ dipendenteId, data, min, verso, strutturaId, sostituisceId? }` → `200 { "discrepanza": {…} | null }`, restituita solo se la colpevole è la timbratura proposta (§5.6), calcolata con `adesso = 1440`.
- `GET /Sibylla/hr/timbrature/regole` → `RegoleTimbratura`.
- `PUT /Sibylla/hr/timbrature/regole` — body `RegoleTimbratura`; validazione 0 ≤ `anticipoMax`, `ritardoMax`, `mancataDopo` ≤ 600 (400 altrimenti). Le nuove regole valgono per le verifiche successive; le discrepanze già notificate non si ritirano.

### 7.5 Calcolo delle discrepanze lato server e fan-out delle notifiche

- **Calcolo**: lato server con l'algoritmo di §6.5, sulle sole settimane con turni pianificati, sulle assenze approvate e sugli orari delle fasce del reparto; testi generati con i modelli di §6.8 (stesse stringhe).
- **Trigger**: (a) a ogni timbratura o correzione della giornata; (b) un job **ogni minuto** che, per i turni iniziati oggi, controlla la «mancata» quando `adesso ≥ inizio + mancataDopo`; (c) a ogni modifica del turno della giornata (assegnazione, fascia, struttura) per i giorni ≤ oggi.
- **Idempotenza**: una discrepanza per `"{dipendenteId}|{data}"`. Si notifica alla creazione e quando cambiano `tipi` o timbratura colpevole; se una correzione la fa sparire si marca `risolta` (nessun nuovo messaggio).
- **Fan-out**:
  1. **sempre** → inbox dell'ufficio del personale (utenti con il modulo HR della struttura): notifica `{ tipo: "timbratura-turno", sev: "error" se tipi include struttura o mancata altrimenti "warning", titolo, testo: testoNotificaHr(x, false), ref: "Ufficio del personale · {reparto}", data, ora: alle, link: "hr-timbrature", payload: Discrepanza }`, visibile in campanella (giorno corrente) e Centro notifiche (con il pannello di dettaglio);
  2. **se `avvisaDipendente`** → push nell'App Op! del dipendente col `testoDipendente` (deep link al proprio turno).
- `GET /Sibylla/hr/timbrature/discrepanze?dal=2026-11-28&al=2026-12-04` → `Discrepanza[]` ordinate per giorno e `alle` decrescenti (alimenta il Centro notifiche); `PUT /Sibylla/notifiche/{id}/letta` per lo stato letto.
- **Avvisi di ritardo**: `POST /Sibylla/hr/timbrature/avvisi-ritardo` dall'App Op! `{ dipendenteId, previsto: "07:24", motivo }` → notifica «Avviso di ritardo» all'HR (se la preferenza è attiva); l'entrata si aggiunge al testo quando il dipendente timbra.

### 7.6 Export

Generato lato client (`exportXls`); un eventuale `GET /Sibylla/hr/timbrature/mese.xls?anno=&mese=&reparto=&q=&soloDiscrepanze=` deve produrre le stesse colonne di §5.10.

## 8. Stile

Valori dal tema chiaro `classic` (`_themes.sass`). Token usati: `--color-primary` #204769, `--color-primary-50` #f2f5f6, `--color-primary-100` #e6eaee, `--color-border` #CFD4DA, `--color-surface` #FFFFFF, `--color-bg` #F8FCFF, `--color-text-active` #4A4D53, `--color-text-inactive` #6E7175, `--color-success` #007035, `--color-error` #FF616E, `--color-warning` #F57D03, `--chart-1` #2E6DA4, `--chart-2` #C4661F, `--chart-4` #A8862F, `--chart-5` #1E9E95, `--chart-7` #5B43A0. Font titoli `--font-heading` Poppins. `$motion-fast` 150ms.

### 8.1 Pagina (`Timbrature.sass`)

| Selettore | Valori |
| --- | --- |
| `.tmb` | flex column, gap 14px |
| `.tmb__head-actions` | flex, gap 10px; `.sib-btn i` margin-right 7px |
| `.tmb__toolbar` | `container: tmb-toolbar / inline-size`; flex wrap, `align-items:flex-end`, gap 10px; figli `min-width:0` |
| `.tmb__f-rep` / `.tmb__f-cerca` | width 190px / 220px |
| `.tmb__f-disc` | `align-self:center; margin-top:18px` |
| `.tmb__tools` | `flex:none`, flex, center, gap 8px, `margin-left:auto` |
| `.tmb__periodo` | inline-flex, center, height 34px, bordo 1px `--color-border`, radius 8px, sfondo `--color-surface` |
| `.tmb__per-btn` | 32×32, inline-flex centrato, nessun bordo né sfondo, colore `--color-primary`, 12px, pointer; hover sfondo `--color-primary-50` |
| `.tmb__per-label` | min-width 128px, padding 0 6px, centrato, Poppins 13px 700, `--color-primary`, nowrap |
| `.tmb__oggi.sib-btn` | `padding-inline: 8px` |
| `.tmb__icon-btn` | 34×34, inline-flex centrato, bordo 1px `--color-border`, radius 8px, sfondo `--color-surface`, colore `--color-primary`, 16px, pointer; hover (non disabilitato) bordo `--color-primary`; disabilitato opacity .45, `not-allowed` |
| `.tmb__leg-dot` | 8×8, radius 50%; `--in` `--color-success`, `--out` `--color-error` |
| `.tmb__warn` | `--color-warning`, 10px |
| `.tmb__grid.rpm__grid td.tmb__cell` | `cursor: cell` |
| `… td.tmb__cell--fut`, `td.tmb__cell--ro` | `cursor: default` |
| `… tr.tmb__r-sep td/th` | `border-bottom: 1px dashed --color-border` |
| `… tr.tmb__r-ore th/td` | height 24px, sfondo `--color-bg`, 700, `--color-text-active`, `font-variant-numeric: tabular-nums` |
| `.tmb tr.tmb__r-turno th/td` | height 24px, `border-bottom: 1px solid --color-border` |
| `.tmb__turno` | inline-flex, center, gap 2px, `cursor: default`; `--ko .tmb__f` → `text-decoration: underline wavy var(--color-error); text-underline-offset: 3px` |
| `.tmb__f` | Poppins 11px 700 |
| `.tmb__f--M` | `color-mix(in srgb, var(--chart-5) 85%, #000)` ≈ #1A867F |
| `.tmb__f--P` | `color-mix(in srgb, var(--chart-2) 85%, #000)` ≈ #A7571A |
| `.tmb__f--N` | `var(--chart-7)` #5B43A0 |
| `.tmb__f-rip` | `--color-text-inactive` |
| `.tmb__leg-fasce` | inline-flex, gap 3px |
| `.tmb__ko` | `--color-error`, 10px (in legenda forzato rosso da `.tmb .rpm__leg i.tmb__ko`) |
| `.tmb__tot-ko` | `--color-error` |
| `.tmb__tip-ko` | margin-top 3px, 600, colore fisso `#fca5a5` (rosso chiaro leggibile sul tooltip scuro #1E293B) |
| `.tmb__time` | relative, padding 0 1px, nessun bordo, radius 3px, sfondo none, font e size ereditati, 600, pointer; hover sfondo `--color-primary-50`; `.rpm__mod` dentro: top −4px, right −6px |
| `.tmb__time--ko` | colore `--color-error`; `text-decoration: underline wavy var(--color-error); text-underline-offset: 3px` |
| `.tmb__hint` | margin 0, 11.5px, `--color-text-inactive`; `--warn` `--color-error` |
| `.tmb-form` | flex column, gap 14px |
| `.tmb-form__grid` | grid `repeat(3, minmax(0, 1fr))`, gap 12px |
| `.tmb-form__pair` | grid `repeat(2, minmax(0, 1fr))`, gap 12px |
| `.tmb-form__actions` | flex, `justify-content:flex-end`, gap 10px, padding-top 14px, `border-top: 1px solid --color-border` |
| `.tmb-form__del.sib-btn` | `margin-right:auto`, colore `--color-error`; `i` margin-right 6px |
| `.tmb-form__check` | flex, gap 10px, padding 10px 12px, `border-left: 3px solid var(--color-error)`, radius `0 8px 8px 0`, sfondo `--color-bg`, 12.5px, line-height 1.45, `--color-text-active`; `> i` margin-top 2px rosso; `em` block, margin-top 4px, `font-style: normal`, `--color-text-inactive` |
| `.tmb-reg` | flex column, gap 14px |
| `.tmb-reg__lead` | margin 0, 13px, line-height 1.5, `--color-text-inactive` |
| `.tmb-reg__list` | flex column, margin 0, padding 0, `list-style:none`, bordo 1px `--color-border`, radius 10px |
| `.tmb-reg__item` | flex, gap 12px, padding 12px 14px, `transition: opacity 150ms`; tra due voci `border-top: 1px solid --color-border`; `--off .tmb-reg__ico` `--color-text-inactive` |
| `.tmb-reg__ico` | width 18px, margin-top 3px, `--color-primary`, 15px, centrato |
| `.tmb-reg__body` | flex column, `flex:1`, gap 10px, `min-width:0` |
| `.tmb-reg__nums` | grid `repeat(2, minmax(0, 1fr))`, gap 12px, padding-left 48px (allinea i campi al testo del toggle) |
| `.tmb-reg__dest` | flex column, gap 10px |
| `.tmb-reg__dest-t` | Poppins 12px 600 `--color-primary` (come le label dei form) |
| `.tmb-reg__dest-hr` | inline-flex, center, gap 8px, 13px, `--color-text-active`; `i` `--color-text-inactive` 11px |
| `.tmb-reg__reset.sib-btn` | `margin-right:auto`; `i` margin-right 6px |

### 8.2 Matrice condivisa (`RegistroMensile.sass`, classi `.rpm` usate qui)

| Selettore | Valori |
| --- | --- |
| `.rpm` | `container: rpm / inline-size`; flex column, gap 14px |
| `.rpm__legend` | flex wrap, center, gap `6px 16px`, padding `2px 2px 0` |
| `.rpm__leg` | inline-flex, center, gap 7px, 12px, `--color-text-inactive`, nowrap; `i` 10px `--color-primary` |
| `.rpm__legend-end` | inline-flex, center, gap 16px, `margin-left:auto` |
| `.rpm__card` | bordo 1px `--color-border`, radius 6px, sfondo `--color-surface`, `overflow:hidden` |
| `.rpm__head` | flex, center, gap 10px, padding 10px 14px |
| `.rpm__avatar` / `--ini` | 30×30, radius 50%; iniziali: sfondo `--color-primary-100`, colore `--color-primary`, 11px 700, centrate |
| `.rpm__nome` | Poppins 14px 700 `--color-text-active` |
| `.rpm__reparto` | inline-flex, gap 6px, `--color-text-inactive` 12px; `i` `--color-primary` |
| `.rpm__grid` | width 100%, `table-layout: fixed`, `border-collapse: collapse`, 11px |
| `.rpm__grid th, td` | height 22px, padding 0 1px, bordi top e left 1px `--color-border`, centrati, `overflow:hidden`, nowrap |
| `.rpm__grid th[scope=row]` | padding 0 10px, niente bordo sinistro, a sinistra, 11px 600 `--color-text-inactive` |
| `.rpm__grid thead th` | sfondo `--color-bg`, 700, `--color-text-active` |
| `.rpm__grid td` | `cursor: context-menu` (sovrascritto da `.tmb__cell`/`--ro`/`--fut`) |
| `.rpm__c-label` / `.rpm__c-tot` | 92px / 48px |
| `.rpm__tot-col` | `border-left: 2px solid --color-border`, 700 |
| `.rpm__r-gsett th` | 10px 600 `--color-text-inactive` |
| `.rpm__we` | sfondo `color-mix(in srgb, var(--color-bg) 70%, transparent)`; in `thead` testo `--color-text-inactive` |
| `.rpm__oggi` | `box-shadow: inset 0 0 0 1px --color-primary`; in `thead` sfondo `--color-primary`, testo `--color-surface` |
| `.rpm__fest` | `--color-error` |
| `.rpm__in` / `.rpm__out` | `--color-success` / `--color-error`, `tabular-nums` |
| `.rpm__mod` | absolute (top −4px, right −6px dentro `.tmb__time`), 11×11, radius 50%, sfondo `--color-primary`, colore `--color-surface`, icona 6px |
| `.rpm__foot` | flex, center, gap 14px, padding 8px 14px, `border-top` 1px, sfondo `--color-bg` |
| `.rpm__tot` | flex wrap, center, gap `4px 16px`, 12px `--color-text-inactive`; `b` margin-right 3px, 700 |
| `.rpm__tot-ord` / `-per` / `-ano` | `--chart-1` / `--chart-4` / `--chart-2` |
| `.rpm__tot-mod` | inline-flex, gap 5px, `--color-primary`; `i` 10px |
| `.rpm__hint` | `margin-left:auto`, 11px, `--color-text-inactive`, nowrap |
| `.rpm__empty` | padding 40px 16px, bordo 1px, radius 6px, sfondo `--color-surface`, centrato, 13px `--color-text-inactive` |
| `.rpm__tip` | flex column, gap 2px, 11px; `.rpm__tip-t` 700 |

### 8.3 Centro notifiche (dettaglio timbratura, `CentroNotifiche.sass`)

- `.notifiche__detail-msg`: flex column, gap 6px, margin 0, padding 10px 12px, `border-left: 3px solid var(--color-primary)`, radius `0 8px 8px 0`, sfondo `--color-bg`, 13px, line-height 1.5, `--color-text-active`.
- `.notifiche__detail-msg-head`: inline-flex, center, gap 6px, 12px 600 `--color-primary`.
- `.notifiche__detail-actions`: flex, `justify-content:flex-end`, gap 8px, wrap. Lista `dl` e lead: stile comune del pannello di dettaglio del Centro notifiche.

### 8.4 Tema scuro (`[data-theme=dark]`)

Nessuna regola dedicata: cambiano i token. Valori rilevanti: `--color-surface` #1A1E26, `--color-bg` #12151B, `--color-border` #2B313D, `--color-text-active` #E6E8EC, `--color-text-inactive` #9AA2AE, `--color-success` #34D399, `--color-error` #FF6B78, `--color-warning` #F5A623, `--chart-2` #D9722F (P ≈ #B86128), `--chart-5` #1E9E95 (M ≈ #1A867F), `--chart-7` #9585E0 (N). Il tooltip resta #1E293B e `.tmb__tip-ko` resta #fca5a5.

## 9. Responsività

- **Nessuno scroll orizzontale**: la matrice è a `table-layout: fixed` con 28–31 colonne di giorno a larghezza uguale; celle `overflow:hidden; white-space:nowrap`. Deroga consapevole allo standard tabella (è un calendario).
- **Container query `rpm` (max-width: 1180px)** — laptop 1366 px con sidebar aperta: gap colonne legenda 11px, voci legenda gap 6px e 11.5px, `legend-end` gap 12px, colonna etichette 76px, colonna Totale 40px, tabella 10px, `th[scope=row]` padding 0 6px e 10px, l'hint del footer sparisce.
- **Container query `tmb-toolbar` (max-width: 1000px)**: Reparto 150px, Cerca 160px, etichetta del mese min-width 110px; la toolbar resta su una riga finché ci sta, poi va a capo (`flex-wrap`).
- Su 1920 px: colonne dei giorni più larghe, nient'altro cambia.
- Modali `md`: le griglie usano `minmax(0, 1fr)`, i campi si stringono senza traboccare.
- Mai media query sul viewport.

## 10. Effetti e animazioni

- `.tmb-reg__item`: `transition: opacity 150ms` (la voce spenta cambia solo il colore dell'icona, senza animazione).
- ToggleSwitch: transizioni 200ms di colore della traccia e posizione del pomello (`00` §3.15.8).
- Hover senza transizione: `.tmb__per-btn` e `.tmb__time` (sfondo `--color-primary-50`), `.tmb__icon-btn` (bordo primary).
- Tooltip istantanei (nessuna animazione), modale come da `Modal` condiviso, toast come da `00` §3.11.
- Aggiornamento automatico ogni minuto delle discrepanze (nessun effetto visivo).
- Nessuno skeleton o spinner (dati in memoria). `prefers-reduced-motion`: regola globale del design system.

## 11. Accessibilità

- Tabella con `th scope="row"` per le etichette di riga; `thead` per giorni e giorni della settimana.
- Pulsanti icona con `aria-label`: «Mese precedente», «Mese successivo», «Timbrature del mese in Excel».
- Ogni orario è un `button` con `aria-label` «Modifica {entrata|uscita} delle {HH:MM} del {gg/mm/aaaa}»; raggiungibile col Tab, Invio/Spazio apre la modale; il Tooltip compare anche al focus.
- Triangolo mancante: `aria-label` «{entrata|uscita} mancante».
- Cella Turno: `aria-label` «Turno: {testo}» con «. {titolo}» se non coincide.
- Legenda `aria-label="Legenda"`; icone decorative `aria-hidden="true"`.
- Controllo dal vivo nella modale con `role="status"` (letto dagli screen reader quando compare).
- ToggleSwitch con `role="switch"` e `aria-checked`.
- Modali: Esc e clic sul fondo chiudono; ConfirmDialog con Esc = annulla.
- Limite noto: l'aggiunta col **doppio clic** su una casella vuota non ha un equivalente da tastiera; da tastiera si usa «Nuova timbratura» dell'header.

## 12. Criteri di accettazione

1. Il PageHead mostra «Timbrature», il sottotitolo «Storico delle entrate e uscite del personale, giorno per giorno» e, nell'ordine, «Regole di timbratura», «Qr Code & kiosk», «Nuova timbratura»; «Qr Code & kiosk» apre `hr-qr-kiosk`.
2. All'apertura si vede il mese corrente («Dicembre 2026» il 04/12/2026) con un riquadro per ciascuno dei 12 dipendenti; «‹»/«›» cambiano mese e «Oggi» torna al mese corrente.
3. Nelle settimane pianificate la riga «Turno» mostra M, P o N con i colori della fascia (M ≈ #1A867F, P ≈ #A7571A, N #5B43A0) e «–» nei giorni di riposo; nelle settimane non pianificate è vuota e nessuna timbratura è segnata.
4. Il tooltip della cella Turno mostra «Turno: Mattina 07:00–15:00 · Hotel Noto» (con più strutture) o «Turno: Riposo», e in più «{titolo}: {testoHr}» se la giornata non coincide.
5. Un'entrata di Front office alle 09:01 con turno M 07:00–15:00 e regole di default è rossa con sottolineatura a onda, la cella Turno ha l'icona `fa-circle-exclamation` e la lettera sottolineata; alle 09:00 non è segnata.
6. Un'entrata in una struttura diversa da quella del turno (con più strutture) è segnata «Timbratura in un'altra struttura»; con una sola struttura il controllo non si applica.
7. Una persona con un turno iniziato da più di `mancataDopo` minuti e nessuna timbratura ha la discrepanza «Turno senza timbratura» solo nella riga Turno; oggi compare solo dopo `inizio + mancataDopo`, entro un minuto, senza ricaricare.
8. Una timbratura in un giorno di riposo genera «Timbratura senza turno» col motivo «giorno di riposo»; in un giorno di ferie approvate col motivo «ferie».
9. Il toggle mostra il numero di giornate con discrepanza dei dipendenti filtrati e, acceso, nasconde i dipendenti senza discrepanze nel mese; con reparto e ricerca il numero si aggiorna.
10. Doppio clic su una casella vuota di oggi apre «Nuova timbratura» con dipendente, data, tipo della riga e ora attuale; su un giorno passato ora «09:00» (entrata) o «18:00» (uscita); sui giorni futuri non succede nulla.
11. Con più strutture la modale ha «Postazione» e «Struttura» affiancate, la struttura proposta è quella del turno; con una sola struttura c'è solo «Postazione» a tutta larghezza.
12. Scegliendo nella modale una struttura diversa da quella del turno per l'entrata compare il riquadro rosso «Timbratura in un'altra struttura. …» con «Al salvataggio parte il messaggio all'ufficio del personale e al dipendente nell'App Op!.»; salvando compaiono il toast d'avviso «… messaggio inviato all'ufficio del personale e a {nome} nell'App Op!.» e il toast «Timbratura aggiunta».
13. Spegnendo «Anche il dipendente, nell'App Op!» il riquadro dice «Al salvataggio parte il messaggio all'ufficio del personale.», il toast non nomina il dipendente e il dettaglio nel Centro notifiche non mostra il blocco «Inviato a … nell'App Op!».
14. «Elimina» chiede conferma con «Eliminare l'entrata delle 07:02 del 04/12/2026 di Andrea Grimaudo? La presenza della giornata verrà ricalcolata.» e, confermato, mostra «Timbratura eliminata.».
15. La modale «Regole di timbratura» ha le quattro voci con le icone `fa-clock`, `fa-hotel`, `fa-bed`, `fa-user-clock`; spegnendo «Fuori dall'orario del turno» i due campi numerici si disabilitano e l'icona diventa grigia; un valore 900 diventa 600; «Valori consigliati» riporta 60/120/60 senza salvare; «Salva regole» mostra «Regole di timbratura aggiornate.».
16. Spegnendo «Fuori dall'orario del turno» le entrate fuori fascia non sono più segnate in griglia, campanella e Centro notifiche.
17. La campanella mostra in cima le discrepanze di oggi con riferimento «Ufficio del personale · {reparto}», data «Oggi HH:MM», severità `error` per struttura e mancata, `warning` per orario e senza turno, e «Apri Timbrature» porta alla pagina.
18. Il Centro notifiche elenca le discrepanze degli ultimi 7 giorni (quelle passate già lette); il dettaglio mostra Dipendente, Giorno, Discrepanza, Turno previsto, Timbratura, il messaggio inviato al dipendente e i pulsanti «Apri Turni del personale» e «Apri Timbrature».
19. L'export produce `timbrature_2026-12.xls` con le colonne Dipendente, Reparto, Tipo, Data, Ora, Postazione, Struttura, Turno, Non coincide, Note; «Non coincide» è valorizzata solo sulla timbratura colpevole.
20. A 1366 px con sidebar aperta la matrice si compatta (etichette 76px, testo 10px, hint nascosto) senza scroll orizzontale; la toolbar sotto i 1000 px di contenitore stringe Reparto a 150px e Cerca a 160px.
21. Nei testi la struttura è preceduta dalla preposizione corretta: «all'Hotel Noto», «al Resort Taormina», «alla Locanda …», «allo Splendid …».

## 13. File sorgente

- `src/modules/hr/Timbrature/Timbrature.tsx`
- `src/modules/hr/Timbrature/Timbrature.sass`
- `src/modules/hr/Timbrature/Kiosk.tsx` (usato da `hr-qr-kiosk` e `/kiosk`, non da questa pagina)
- `src/modules/hr/_presenze/coerenzaTurni.ts`
- `src/modules/hr/_presenze/presenze.model.ts` (`turnoPrevisto`, `turnoDellaFascia`, `anomaliaDemo`, `segmentiGiorno`, `Timbratura`)
- `src/modules/hr/_presenze/ModaleTimbrature.tsx` (`POSTAZIONI`)
- `src/modules/hr/_presenze/avvisiRitardo.ts`
- `src/modules/hr/_presenze/RegistroMensile.sass`
- `src/modules/hr/hrExport.ts`
- `src/store/useRegoleTimbraturaStore.ts`
- `src/store/useRegistroPresenzeStore.ts`
- `src/store/useTurniPersonaleStore.ts` (`turnoDi`, `settimanaPianificata`, `sedeAbituale`, `strutturaTurno`, `ORARI_DEFAULT`, `FASCIA_INFO`, `assenzaDi`, `bloccaTurno`, `seed`)
- `src/store/useHrGestioneStore.ts` (`REPARTI_HR`, `DIPENDENTI_HR`)
- `src/store/useOrgStore.ts` (strutture demo)
- `src/hooks/useStrutturaCorrente.ts`
- `src/layout/NotifMenu.tsx`
- `src/modules/notifiche/CentroNotifiche/CentroNotifiche.tsx` (`DettaglioTimbratura`) e `CentroNotifiche.sass`
- `src/navigation/menu.ts`, `menuTourOperator.ts`, `menuRistoranti.ts`, `pageSubtitles.ts`, `src/router/PageContent.tsx`, `src/core/icons/MenuIco.tsx`
- `src/styles/_themes.sass`, `src/styles/_colors.sass`, `src/styles/_spacing.sass`
