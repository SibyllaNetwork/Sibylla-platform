# 10 · Piano ferie

> Scheda di riproduzione della pagina `hr-piano-ferie`. Segue `_SCHEMA.md`. Componenti condivisi (PageHead, VistaSwitch, Pagination, Tooltip, TruncatedText, ThLabel, Modal, ConfirmDialog, Toast, campi form, Ico) e regole UI: `00-fondamenta.md`. Entità e store condivisi (`RichiestaAssenza`, `DipendenteHr`, `useHrGestioneStore`, saldi, regole del piano §3.11): `01-modello-dati-e-api.md`.
>
> La pagina ha due viste, scelte col selettore **Mese / Anno** nel PageHead:
> - **Mese**: il calendario dipendenti × giorni del mese, con dettaglio, modifica, spostamento, nuova richiesta, approvazione/rifiuto/sollecito/eliminazione e storico. È il componente **`GestioneRichieste` + `RichiesteCalendario`** descritto per intero in **`09-richieste.md`** (§3, §4.5–4.13, §5.3–5.12, §8.2, §8.3). Qui si descrivono solo le **opzioni** con cui la pagina lo usa (limiti del periodo, allerta giorno, segnalazione regole, colonna Residue, sola lettura, paginazione a 10).
> - **Anno**: il componente **`PianoAnnuale`**, specifico di questa pagina e descritto per intero qui (fino a 12 mesi in una schermata, tutto il personale, stato della compilazione e solleciti nell'App Op!).
>
> Aggiornata al codice del 04/12/2026 (piani fino a 12 mesi, vista Anno, solleciti, paginazione).

---

## 1. Scopo e utenti

Pagina dell'**ufficio del personale** (responsabile HR) per organizzare le ferie del personale per **periodo**: un periodo festivo (Natale, Pasqua, estate, Ferragosto…) oppure un **piano annuale** fino a **12 mesi** in cui ogni dipendente indica tutte le sue ferie dell'anno.

- L'HR apre un **piano**: nome, date (al massimo 12 mesi), **termine** entro cui i dipendenti indicano le ferie dall'App Op!, **regole** (giorni consecutivi massimi, presenza minima per reparto, ferie entro i residui con un eventuale saldo negativo concedibile solo dall'HR) e un **avviso ai dipendenti** mostrato nell'App Op!.
- Nel piano contano solo le richieste di **Ferie** che cadono nel periodo.
- **Vista Mese**: calendario del singolo mese limitato ai mesi del piano, giorni fuori periodo velati, giorni in cui un reparto scende sotto la presenza minima segnalati, dipendenti che violano le regole segnalati, colonna finale **Residue**. Sulle richieste l'HR fa tutto ciò che fa in Richieste (dettaglio, approva con autorizzazione del negativo, rifiuta, sposta, inserisce, elimina).
- **Vista Anno**: **tutti** i dipendenti (anche chi non ha ancora indicato nulla), raggruppati per reparto; per ogni mese una striscia dei giorni (approvate / in attesa); giorni pianificati rispetto ai giorni spettanti con una barra; stato **Completo / Incompleto / Da compilare**; **sollecito** nell'App Op! per persona o in blocco («Sollecita i N che mancano»); avviso sui mesi in cui un reparto va sotto la presenza minima.
- A periodo gestito il piano si **chiude e archivia**: resta nello **storico dei piani** con la **fotografia** delle ferie a quella data (sola lettura), anche se poi le richieste cambiano. Si può riaprire.
- Senza piano, il **Calendario generale** mostra tutte le assenze (tutti i tipi): mese per mese (vista Mese) o l'anno solare in corso (vista Anno, solo Ferie).

Le richieste arrivano dai dipendenti e collaboratori tramite App Op!: la pagina è lo strumento dell'ufficio del personale, che le gestisce tutte (modifica/approva/rifiuta/elimina, inserimento già deciso).

## 2. Accesso

- **Id pagina / route**: `hr-piano-ferie` (router: `<PianoFerie navigate={navigate}/>`, unica prop `navigate`).
- **Voce di menu**: `Impresa › Human Resources › Gestione delle presenze › Gestione ferie e permessi › Piano ferie` (`{id:"hr-piano-ferie",label:"Piano ferie",page:"hr-piano-ferie"}`), identica nei menu standard, Tour Operator e Ristoranti. Icona di menu `fa-calendar-days`.
- **Breadcrumb** (topbar): «Human Resources» › «Gestione delle presenze» › «Gestione ferie e permessi» › «Piano ferie».
- **Sottotitolo di menu** (`pageSubtitles.ts`): «Le assenze del personale nel mese, reparto per reparto».
- **Deep link**: nessuno. Piano, vista, reparto e pagina non sono nell'URL.
- **Ci si arriva da**: sidenav; Richieste (pulsante «Piano ferie»); Turni del personale (pulsante che naviga a `hr-piano-ferie`).
- **Si naviga verso**: `home` (Indietro), `hr-richieste-ferie` (pulsante «Richieste»).

## 3. Layout

Root `.pfe`: colonna flex, `align-items: stretch`, `gap: 12px`, `font-size: 13px`, container `pianoferie` (`container-type: inline-size`). Nessuna stat-card in cima: i conteggi stanno nella striscia del piano e nella riga di testa della vista Anno.

**Vista Mese**

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ [‹ Indietro]                                                                         │
│ Piano ferie                           ┌─────────────┬──────────────────┐ [⊕ Nuovo    │ PageHead
│ Natale 2026: le ferie chieste per il  │▣ Mese       │▢ Anno            │  piano ferie]│
│ periodo, reparto per reparto          │ Richieste e…│ 12 mesi, tutto…  │             │
│                                       └─────────────┴──────────────────┘             │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ Piano [Natale 2026 · aperto ▾]  Reparto [Tutti i reparti ▾]  ☑ Anche da approvare    │
│                                         [⟲ Storico piani] [☰ Richieste (N)]  [■xls]  │ toolbar
├─┬──────────────────────────────────────────────────────────────────────┬─────────────┤
│▌│ ☂ Natale 2026   ✔ Aperto   01/12/2026 → 07/01/2027 · termine scaduto  │ [✎][🗄][🗑] │ striscia
│▌│ {tot} richieste: {n} approvate ({g} gg, {d} dipendenti) · {n} da appr…│             │ del piano
│▌│ ⚖ Regole del piano   💬 Avviso ai dipendenti                          │             │
├─┴──────────────────────────────────────────────────────────────────────┴─────────────┤
│ [‹] Dicembre 2026 [›]  {n} richieste nel mese                                        │ calendario
│ ● Ferie ● ROL ● Permesso ● Malattia │ ▭ Approvata ┅ In attesa ▬ Rifiutata ▨ Fuori dal periodo
├──────────────┬──┬──┬ … ┬──┬─────────┤
│ Dipendente   │ 1│ 2│   │31│ Residue │  (giorni con reparto sotto soglia: fondo rosso tenue)
├──────────────┼──┴──┴ … ┴──┼─────────┤
│ Andrea G. ⚠  │ [☂ Ferie ]  │  23 gg  │   … 10 dipendenti per pagina
└──────────────┴─────────────┴─────────┘
                       [‹] [1] [2] [›]                                                  Pagination
```

**Vista Anno** (sotto la stessa toolbar e striscia)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ 12 dipendenti · 8 hanno indicato le ferie · 4 da compilare, 8 incompleti             │ .pfa__head
│                                  ■ Approvate ■ In attesa   [🔔 Sollecita i 12 che mancano]
├────────────────┬────┬────┬────┬ … ┬────┬─────────────┬───────────────┤
│ Dipendente     │Gen │Feb │Mar │   │Dic │ Pianificate │ Stato         │ thead sticky
│                │2027│    │    │   │    │             │               │
├────────────────┼────┼────┼────┼ … ┼────┼─────────────┼───────────────┤
│ 🛎 Front office │    │    │    │   │    │             │               │ riga reparto (⚠ n sui mesi)
│ (AG) Andrea G. │▁▁▁▁│▁▁▁▁│▁▁▁▁│   │▁▁▁▁│     17/26   │ ◐ Incompleto 🔔│
│                │    │    │    │   │    │ ▬▬▬▬▬───── │               │
│ (GC) Giulia C. │▁▁▁▁│    │    │   │    │        0/26 │ ⓘ Da compilare🔔│
└────────────────┴────┴────┴────┴ … ┴────┴─────────────┴───────────────┘
                       [‹] [1] [2] [›]                                                  Pagination
```

Blocchi, dall'alto:
1. **PageHead** con due azioni a destra, in quest'ordine: **VistaSwitch** «Mese / Anno» e pulsante primario «Nuovo piano ferie».
2. **Toolbar** `.pfe__toolbar` (flex, `align-items: flex-end`, `gap: 10px`, wrap; figli `min-width: 0`): Select «Piano» (260px), Select «Reparto» (190px), Checkbox «Anche da approvare» (contenitore alto 34px, centrato verticalmente), gruppo a destra `.pfe__push` (`margin-left: auto`, flex, centrato, `gap: 14px`): «Storico piani», «Richieste», icona Excel 34×34. La toolbar vale per entrambe le viste.
3. **Striscia del piano** `.pfe-piano` (solo se è selezionato un piano, in entrambe le viste): flex, `align-items: center`, `gap: 16px`, `padding: 8px 14px`; a sinistra il blocco info (2 righe), a destra le azioni a icona.
4. **Contenuto**: vista Mese → `GestioneRichieste` (scheda 09) con le opzioni di §5.4 e la paginazione; vista Anno → `PianoAnnuale` (§4.5, §5.5).
5. **Modali**: Nuovo/Modifica piano ferie (md, 480px), Storico piani ferie (xl, 780px), più tutte le modali del calendario (Dettaglio, Modifica/Nuova richiesta, Rifiuta) e le conferme.

## 4. Elementi e testi

### 4.1 PageHead
- Titolo: «Piano ferie».
- Sottotitolo: con un piano selezionato «{nome piano}: le ferie chieste per il periodo, reparto per reparto» (es. «Natale 2026: le ferie chieste per il periodo, reparto per reparto»); con il Calendario generale «Le assenze del personale nel mese, reparto per reparto» (lo stesso testo anche in vista Anno).
- Indietro → `navigate('home')`.
- Azione 1, **VistaSwitch** (componente condiviso, `00-fondamenta.md` §3.12), `ariaLabel="Vista del piano"`, due opzioni:
  1. `value: 'mese'`, label «Mese», icona `fa-solid fa-calendar-days`, hint «Richieste e azioni»;
  2. `value: 'anno'`, label «Anno», icona `fa-solid fa-calendar-range`, hint «12 mesi, tutto il personale».
- Azione 2: `sib-btn sib-btn--primary` con icona `fa-duotone fa-circle-plus` 14px (currentColor) e testo «Nuovo piano ferie».

### 4.2 Toolbar
- SelectField `name="piano"`, label «Piano», classe `.pfe__field.pfe__field--piano`. Opzioni, in quest'ordine:
  1. piani **aperti** ordinati per data di inizio crescente: «{nome} · aperto»;
  2. piani **archiviati** ordinati per data di inizio decrescente: «{nome} · archiviato»;
  3. «Calendario generale (tutte le assenze)» (valore `generale`).
  Con il seed (oggi 04/12/2026): «Natale 2026 · aperto», «Piano annuale 2027 · aperto», «Estate 2026 · archiviato», «Calendario generale (tutte le assenze)».
- SelectField `name="reparto"`, label «Reparto», opzioni «Tutti i reparti» (valore vuoto), «Front office», «F&B», «Housekeeping», «Manutenzione», «Cucina», «Amministrazione».
- CheckboxField `name="con-attesa"`, label «Anche da approvare» (default spuntato), classe `.pfe__check`.
- Pulsante `sib-btn sib-btn--secondary` con `fa-solid fa-clock-rotate-left` e testo «Storico piani».
- Pulsante `sib-btn sib-btn--secondary` con icona `fa-duotone fa-list-check` 13px (currentColor), testo «Richieste» oppure «Richieste ({N})» se N > 0, dove N = richieste in attesa (`Al responsabile` + `Da approvare`) di **qualsiasi tipo e periodo**. Tooltip: «{N} richieste da decidere» se N > 0, altrimenti «Vai alle richieste».
- Pulsante icona `.pfe__icon-btn` (34×34, sfondo primary) con `fa-regular fa-file-xls` 16px bianco, `aria-label="Esporta in Excel"` e Tooltip «Esporta in Excel».

### 4.3 Striscia del piano (`.pfe-piano`, variante `--arch` se archiviato)
Riga 1 (`.pfe-piano__riga`):
- Nome `.pfe-piano__nome`: icona `fa-solid fa-umbrella-beach` (aperto) o `fa-solid fa-box-archive` (archiviato) + nome del piano.
- Stato `.pfe-piano__stato--open|--arch`: icona `fa-solid fa-circle-check` + «Aperto» oppure `fa-solid fa-lock` + «Archiviato» (icona e testo colorati, niente pillola).
- Meta `.pfe-piano__meta`: «gg/mm/aaaa → gg/mm/aaaa» seguito da:
  - se c'è il termine e il piano è archiviato: « · richieste entro il gg/mm/aaaa»;
  - se aperto e il termine non è passato: « · richieste entro il gg/mm/aaaa (oggi)» / «(domani)» / «(tra {n} giorni)»;
  - se aperto e il termine è passato: « · termine scaduto il gg/mm/aaaa»;
  - se archiviato (in coda): « · archiviato il gg/mm/aaaa da {autore}».

Riga 2 (`.pfe-piano__riga--sub`):
- Conteggi `.pfe-piano__conta`: «**{tot}** richiesta|richieste: **{approvate}** approvate ({giorni} gg, {d} dipendente|dipendenti)» + « · {n} da approvare» (in arancio, `.pfe-piano__attesa`) se n > 0 + « · {n} al responsabile» se n > 0 + « · {n} rifiutate» se n > 0. «richiesta» al singolare solo se tot = 1; «dipendente» solo se d = 1; «approvate», «rifiutate» sempre al plurale.
- «Regole del piano» `.pfe-piano__regole` con icona `fa-solid fa-scale-balanced`; Tooltip con le regole in parole separate da « · » (§6.3, `descriviRegole`).
- Solo se il piano ha un avviso: «Avviso ai dipendenti» (stessa classe) con icona `fa-solid fa-comment`; Tooltip con il testo dell'avviso.

Azioni `.pfe-piano__acts` (pulsanti icona `.pfe-piano__ico`, ognuno con Tooltip uguale all'`aria-label`):
- aperto: `fa-solid fa-pen` «Modifica il piano», `fa-solid fa-box-archive` «Chiudi e archivia»;
- archiviato: `fa-solid fa-box-open` «Riapri il piano»;
- sempre, per ultimo: `fa-solid fa-trash` «Elimina piano».

### 4.4 Vista Mese: calendario (opzioni specifiche)
Tutti gli elementi di `09-richieste.md` §4.5–4.8, con queste differenze:
- **Niente pulsante «Oggi»** quando c'è un piano; ‹/› (Tooltip «Mese precedente» / «Mese successivo») disabilitati ai bordi del periodo. Con il Calendario generale il pulsante «Oggi» c'è e ‹/› non hanno limiti.
- Contatore accanto al mese: «1 richiesta nel mese» / «{n} richieste nel mese» (conta le richieste di **tutti** i dipendenti filtrati, non solo della pagina).
- Legenda: «Ferie», «ROL», «Permesso», «Malattia» | «Approvata», «In attesa», «Rifiutata» e, solo con un piano, «Fuori dal periodo».
- Righe: **tutti** i dipendenti del reparto filtrato, anche senza richieste nel mese (nome, sotto il reparto con la sua icona), **10 per pagina**; sotto la griglia il componente **Pagination** (`.rfc__pagination`, centrato) se le pagine sono più di una. Con il seed (12 dipendenti, «Tutti i reparti») le pagine sono 2: 10 + 2.
- Colonna finale (64px) con intestazione «Residue» e Tooltip «Giorni di ferie ancora disponibili nell'anno»; valore per dipendente «{n} gg», in arancio (`.pfe__res--low`) se n ≤ 3.
- Intestazione del giorno con allerta (fondo rosso tenue, numero rosso) e Tooltip:
  - con un piano: «{Reparto}[, {Reparto}…] sotto il {pct}% di presenza»;
  - con il Calendario generale: «{n} assenti: controlla la copertura dei turni».
  Se il giorno è anche festivo il Tooltip unisce i due testi con « · » (es. «Natale · Front office sotto il 50% di presenza»).
- Accanto al nome del dipendente, se viola le regole del piano: `fa-solid fa-triangle-exclamation` arancio (warn) o rosso (ko), Tooltip con i testi delle violazioni uniti da uno spazio, `aria-label="Regole del piano non rispettate"`.

### 4.5 Vista Anno (`PianoAnnuale`, root `.pfa`)
Una card con bordo che contiene: riga di testa, tabella, paginazione.

**Riga di testa `.pfa__head`** (sinistra → destra):
- Riepilogo `.pfa__sum`: «**{N}** dipendenti · **{C}** hanno indicato le ferie» e, solo se almeno un dipendente non è «completo», « · » + testo arancio `.pfa__sum-ko` «{D} da compilare» seguito (solo nei piani annuali, se ci sono incompleti) da «, {I} incompleti». N = dipendenti visibili (filtro reparto, tutte le pagine), C = N − D, D = dipendenti in stato «da-compilare», I = non completi − D. Nessuna forma al singolare («1 dipendenti», «1 incompleti»). Se D = 0 ma ci sono incompleti si legge «0 da compilare, {I} incompleti».
- Legenda `.pfa__legend` (spinta a destra): campione pieno primary + «Approvate»; campione primary-300 + «In attesa».
- Pulsante `sib-btn sib-btn--secondary sib-btn--sm pfa__soll-all` con `fa-solid fa-bell`: «Sollecita chi manca» se da sollecitare = 1, altrimenti «Sollecita i {n} che mancano». Visibile solo se esiste almeno un dipendente non completo **mai sollecitato** per questo piano e il piano **non è archiviato** (con il Calendario generale compare).

**Tabella `.pfa__grid`** (`table-layout: fixed`, larghezza 100%). Colgroup: Dipendente 190px, una colonna per mese (larghezza uguale, si dividono lo spazio), Giorni/Pianificate 104px, Stato 142px.
- Intestazioni: «Dipendente»; per ogni mese l'abbreviazione di 3 lettere («Gen», «Feb», «Mar», «Apr», «Mag», «Giu», «Lug», «Ago», «Set», «Ott», «Nov», «Dic») e sotto, solo sul primo mese della tabella e su ogni Gennaio, l'anno («2027»); il mese corrente è evidenziato (`--now`). Penultima colonna «Pianificate» se il piano è annuale (§6.6), altrimenti «Giorni» (allineata a destra). Ultima «Stato».
- **Riga di reparto `.pfa__group`** (per ogni reparto che ha dipendenti nella pagina): nella prima cella icona del reparto + nome (Front office `fa-bell-concierge`, F&B `fa-martini-glass`, Cucina `fa-kitchen-set`, Housekeeping `fa-broom`, Manutenzione `fa-wrench`, Amministrazione `fa-briefcase`, altrimenti `fa-user`, sempre `fa-solid`). In ogni colonna mese, se nel mese ci sono giorni con il reparto sotto la presenza minima: `fa-solid fa-triangle-exclamation` + numero dei giorni (rosso), Tooltip «{n} giorno|giorni con il reparto sotto il {pct}% di presenza». Le due ultime celle sono vuote.
- **Riga dipendente `.pfa__row`** (`--vuota` se «Da compilare»: nome in grigio):
  - cella nome: avatar tondo con le iniziali (prima lettera di nome + prima di cognome, es. «AG») + «{Nome} {Cognome}» in TruncatedText (ellipsis + tooltip);
  - una cella per mese con la **striscia dei giorni** (una tacca per ogni giorno del mese): piena primary se nel giorno c'è una ferie approvata, primary-300 se in attesa, vuota altrimenti; i giorni fuori dal periodo del piano sono attenuati; il giorno di oggi ha un contorno arancio. Se il dipendente ha ferie che toccano il mese, la striscia ha un Tooltip con «**{Mese} {anno}**» (es. «Luglio 2027») e sotto una riga per richiesta «gg/mm/aaaa → gg/mm/aaaa · {stato}» (date intere della richiesta, stato «Approvata», «Da approvare», «Al responsabile»);
  - cella giorni (destra): nei piani annuali «{giorni}» + «/{spettanti}» in grigio (es. «17/26») e sotto una barra a due livelli (approvati pieni primary, totale con le attese primary-200), Tooltip «{a} gg approvati, {g − a} in attesa, su {spettanti} gg spettanti»; nei piani non annuali «{giorni} gg» oppure «—» se zero;
  - cella stato: icona + testo colorati (niente pillola) — `fa-solid fa-circle-check` «Completo» (annuale) / «Compilato» (non annuale) verde; `fa-solid fa-circle-half-stroke` «Incompleto» arancio; `fa-solid fa-circle-exclamation` «Da compilare» rosso. Se non completo e piano non archiviato, a destra il pulsante campanella:
    - mai sollecitato: `.pfa__soll` con `fa-solid fa-bell` (primary), Tooltip «Sollecita nell'App Op!», `aria-label="Sollecita {Nome} {Cognome}"`;
    - già sollecitato: `.pfa__soll.pfa__soll--done` con `fa-solid fa-bell-on` (verde), Tooltip «Promemoria inviato nell'App Op! il {gg/mm/aaaa}. Clic per inviarlo di nuovo», `aria-label="Sollecita di nuovo {Nome} {Cognome}"`.
- **Paginazione**: 10 dipendenti per pagina (ordinati per reparto nell'ordine di §4.2 e, dentro il reparto, per id); la riga di reparto compare se il reparto ha almeno un dipendente nella pagina. Componente Pagination `.pfa__pagination` centrato sotto la tabella, solo se le pagine sono più di una.

### 4.6 Modale «Nuovo piano ferie» / «Modifica piano ferie» (size `md`)
Root `.pfm`. Campi in ordine:
1. Solo per il nuovo piano: «Modelli rapidi» (etichetta `.pfm__label`) e i chip `.pfm__chip`, in quest'ordine (§6.5):
   - «Piano annuale {anno}» con icona `fa-solid fa-calendar-days`;
   - «12 mesi da {mese in minuscolo} {anno}» con icona `fa-solid fa-calendar-days` (assente quando il mese prossimo è gennaio, cioè a dicembre);
   - «Natale {anno}», «Pasqua {anno}», «Estate {anno}», «Ferragosto {anno}» con icona `fa-solid fa-umbrella-beach`.
   Il 04/12/2026: «Piano annuale 2027», «Natale 2026», «Pasqua 2027», «Estate 2027», «Ferragosto 2027».
2. InputField «Nome del piano» (`pf-nome`, obbligatorio, placeholder «Natale 2026»).
3. DateRangeField «Periodo» (`pf-dal`/`pf-al`, obbligatorio; range picker standard).
4. Nota `.pfm__hint` con `fa-solid fa-circle-info`: «Nel piano contano solo le ferie che i dipendenti chiedono per questo periodo; i giorni che escono dal periodo non vengono registrati.»
5. Se il periodo si sovrappone ad altri piani aperti: `.pfm__hint--warn` con `fa-solid fa-triangle-exclamation`: «Si sovrappone a «{nome}» (gg/mm/aaaa → gg/mm/aaaa)[, «{nome}» (…)]: le stesse ferie compariranno in entrambi.»
6. DatePickerField «Richieste entro il» (`pf-scad`, `max` = data di inizio, larghezza max 260px), hint «Facoltativo: termine mostrato ai dipendenti nell'App Op!».
7. Fieldset «Regole del piano» (`.pfm__regole`, legenda in stile `.pfm__label`):
   - griglia 2 colonne: InputField «Giorni consecutivi massimi» (`pf-consec`, number, min 1, step 1, placeholder «Nessun limite», hint «Giorni di calendario di fila per persona, richieste attaccate comprese») e InputField «Presenza minima (%)» (`pf-presenza`, number, min 0, max 100, step 5, placeholder «Nessun limite», hint «Quota di ogni reparto che deve restare in servizio ogni giorno»);
   - CheckboxField «Le ferie restano entro i giorni residui della persona» (`pf-residui`);
   - solo se spuntata: InputField «Saldo negativo concedibile (giorni)» (`pf-negativo`, number, min 0, step 1, larghezza max 260px), hint «Oltre i residui si va in negativo solo con l'approvazione dell'ufficio del personale; 0 = mai».
8. TextareaField «Avviso ai dipendenti» (`pf-note`, 2 righe), hint «Lo vedono nell'App Op! quando chiedono le ferie del periodo».
9. Azioni: «Annulla» (secondary) e «Crea piano» (nuovo) / «Salva modifiche» (modifica), primary.

Messaggi di validazione (sotto il campo, in ordine di controllo):
- nome vuoto: «Dai un nome al piano, ad esempio "Natale 2026"»;
- periodo incompleto: «Indica il periodo del piano»; fine prima dell'inizio: «La data di fine precede quella di inizio»; **fine oltre 12 mesi**: «Un piano copre al massimo 12 mesi: con questo inizio finisce entro il {gg/mm/aaaa}» (data = `maxFine(dal)`, §6.5);
- termine successivo all'inizio: «Il termine per le richieste deve cadere prima dell'inizio del piano» (uguale all'inizio è ammesso);
- giorni consecutivi non intero o < 1: «Un numero intero di giorni, almeno 1»;
- presenza non intera o fuori 0–100: «Una percentuale da 0 a 100»;
- negativo (solo se entro i residui) non intero o < 0: «Un numero intero di giorni, 0 se mai».

### 4.7 Modale «Storico piani ferie» (size `xl`)
Tabella `.sib-table.pfe-sto__table` (`table-layout: fixed`) dentro `.sib-table-wrap`, colgroup: Piano 16%, Periodo 27%, Stato 12%, Approvate 11%, Giorni 11%, Archiviato 13%, Azioni 10%.
- Intestazioni: «Piano», «Periodo», «Stato» (ThLabel), «Approvate» (destra, Tooltip «Ferie approvate nel piano»), «Giorni» (destra, Tooltip «Giorni lavorativi di ferie approvati»), «Archiviato» (ThLabel), «Azioni» (centro, ThLabel).
- Righe: prima gli aperti (per inizio crescente), poi gli archiviati (per inizio decrescente). Celle: nome (grassetto, TruncatedText), «gg/mm/aaaa → gg/mm/aaaa» (TruncatedText), stato «Aperto» (verde) / «Archiviato» (grigio), n. ferie approvate, «{n} gg», data di archiviazione gg/mm/aaaa oppure «-» grigio.
- Azioni (icone 16px primary, gap 12px): `fa-solid fa-eye` Tooltip «Apri il piano» (`aria-label` «Apri {nome}») → seleziona il piano e chiude la modale; `fa-regular fa-file-xls` Tooltip «Esporta in Excel» (`aria-label` «Esporta {nome}») → export del piano.
- Nessun piano: riga unica (colspan 7) «Nessun piano ferie: creane uno con «Nuovo piano ferie».»
- Piede: «Chiudi» (primary, a destra).

## 5. Stati e interazioni

### 5.1 Stato iniziale
- Piano selezionato: tra i piani **aperti** ordinati per inizio, il primo che non è ancora finito (`al ≥ oggi`), altrimenti il primo aperto; se non ce ne sono, «Calendario generale». Con il seed: «Natale 2026». Se il piano selezionato viene eliminato o non esiste più si torna al Calendario generale.
- Reparto «Tutti i reparti»; «Anche da approvare» spuntato; nessuna modale; pagina 1.
- **Vista**: calcolata a ogni cambio del piano selezionato (anche al primo caricamento e dopo la creazione di un piano, che viene selezionato): **Anno** se c'è un piano e `giorniTra(piano.dal, piano.al) / 30 > 2,5` (cioè più di 75 giorni fra inizio e fine), altrimenti **Mese**. Calendario generale → Mese. Natale (37 giorni) → Mese; Estate (121) e Piano annuale (364) → Anno. L'utente può cambiare vista liberamente con il VistaSwitch; la scelta resta finché non cambia il piano (modificare le date di un piano non la ricalcola).
- Mese iniziale della vista Mese: con un piano, il mese di oggi se è dentro il periodo del piano, altrimenti il **primo mese del piano**; cambiando piano (cioè cambiando `dal`/`al`) si riparte dal suo mese. Con il Calendario generale, il mese di oggi.

### 5.2 Quali richieste entrano nelle viste
Le **rifiutate non compaiono mai** (né nel piano né nel generale, in nessuna vista). Una richiesta è visibile se `stato = Approvata` oppure (checkbox spuntata e stato in attesa: `Al responsabile` o `Da approvare`).
- **Piano aperto**: richieste di **Ferie** che si sovrappongono al periodo (`dal ≤ piano.al && al ≥ piano.dal`), dal vivo, con le loro date intere; nella vista Mese i giorni fuori periodo sono velati, nella vista Anno attenuati e non contati.
- **Piano archiviato**: le righe della **fotografia** (già tagliate ai confini del piano) filtrate per stato, disegnate come Ferie, con le note prese dalla richiesta viva (se esiste ancora) e `createdAt` = data di archiviazione. Vista Mese in **sola lettura** (clic, trascinamento e tasto destro sulle caselle non fanno nulla; sulle caselle vuote compare il menu nativo del browser; sulle barre il menu nativo è soppresso senza azione). Vista Anno senza solleciti.
- **Calendario generale**: tutte le richieste di ogni tipo (Ferie, ROL, Permesso, Malattia). La vista Anno ne usa solo le Ferie dell'anno solare in corso.

### 5.3 Toolbar
- Cambio piano → striscia, sottotitolo, contenuto, export, mese iniziale e **vista** si aggiornano; la vista Anno torna a pagina 1.
- Cambio reparto → contenuto limitato al reparto; l'allerta del giorno (Mese) e del mese (Anno) considera solo i reparti visibili; tutte e due le viste tornano a pagina 1.
- Checkbox → mostra/nasconde le richieste in attesa. Le allerte contano solo le approvate; nella vista Anno togliendo la spunta i giorni in attesa spariscono anche dai conteggi, quindi «giorni», stato e numero dei mancanti si ricalcolano sulle sole approvate.
- «Storico piani» apre la modale §4.7. «Richieste» naviga a `hr-richieste-ferie`.

### 5.4 Vista Mese: opzioni passate al calendario
- `limiti = { dal: piano.dal, al: piano.al }` (solo con un piano): mesi navigabili dal mese di inizio al mese di fine; giorni fuori velati (`.rfc__fuori`).
- `allertaGiorno(iso)`:
  - con un piano: `null` se il giorno è fuori periodo o il piano non ha presenza minima; altrimenti i reparti visibili per cui `assenti approvati del giorno > assentiConsentiti(n. dipendenti del reparto, pct)`; testo «{reparti separati da ", "} sotto il {pct}% di presenza»;
  - con il Calendario generale: `n` = dipendenti visibili assenti quel giorno con richieste approvate; se `n ≥ 3` testo «{n} assenti: controlla la copertura dei turni».
- `segnalaDipendente(id)`: solo con un piano **aperto**; per ogni richiesta di Ferie del dipendente non rifiutata e sovrapposta al periodo, `verificaRegole` (§6.3) **senza** la presenza minima (che sta sui giorni); esiti deduplicati per testo; livello `ko` se almeno uno è ko, altrimenti `warn`.
- `colonnaFinale`: «Residue» = `saldoFerie(dipendente, anno del mese visualizzato).residue` = `ferieAnnue − godute` in giorni, con le ferie approvate attribuite all'anno del loro `dal` (scheda 09 §6.2). Le richieste in attesa non lo scalano. Si calcola sempre su **tutte** le richieste (non sulla fotografia).
- `solaLettura = piano archiviato`.
- `perPagina = 10`: righe = tutti i dipendenti del reparto filtrato, 10 per pagina; pagina 1 a ogni cambio di reparto (cambiando mese o piano la pagina resta, riportata all'ultima esistente se serve).

Interazioni sul calendario (piano aperto o generale): identiche a `09-richieste.md` §5.4–5.12 (dettaglio al clic, modifica col tasto destro su una barra, spostamento per trascinamento con anteprima e conferma, nuova richiesta già decisa dal tasto destro su una casella vuota, approva con autorizzazione del saldo negativo e controllo ROL, rifiuta con motivo, sollecita il responsabile, elimina con conferma). Nella conferma del saldo negativo il piano di riferimento è il primo piano **aperto** che contiene la richiesta (testo «oltre il negativo consentito da «{piano}» ({n} gg)» oppure «entro il limite di «{piano}»»): con il seed, una ferie di Natale a cavallo fra dicembre e gennaio trova prima «Natale» o «Piano annuale» secondo l'ordine dei piani nello store (§6.7).

### 5.5 Vista Anno: interazioni
- **Hover** su una riga: sfondo primary al 3%.
- **Hover** su una striscia di un mese con ferie: Tooltip col dettaglio delle richieste del mese.
- **Hover** sulla cella giorni (piani annuali): Tooltip approvati / in attesa / spettanti.
- **Hover** sull'avviso del reparto: Tooltip «{n} giorni con il reparto sotto il {pct}% di presenza».
- **Clic sulla campanella** di un dipendente (non completo, piano non archiviato) → sollecito di quel dipendente: si registra `solleciti[pianoId][dipendenteId] = adesso (ISO)` (pianoId = id del piano oppure `generale`) e compare il toast successo, titolo «Piano ferie», testo «Promemoria inviato a {Nome} {Cognome} nell'App Op!: indicare le ferie[ di «{piano}»][ entro il {gg/mm/aaaa del termine}].» (es. «Promemoria inviato a Giulia Conti nell'App Op!: indicare le ferie di «Piano annuale 2027» entro il 20/12/2026.»). La campanella diventa `fa-bell-on` verde con il Tooltip della data. Un nuovo clic ripete il sollecito e aggiorna la data. Nessuna conferma.
- **Clic su «Sollecita i {n} che mancano»** → sollecito in blocco di tutti i dipendenti visibili (tutte le pagine, filtro reparto) non completi e **mai sollecitati** per questo piano; toast successo «Piano ferie»: «Promemoria inviato a {n} dipendenti nell'App Op!.» (con n = 1: testo del sollecito singolo). Dopo il clic il pulsante scompare (non resta nessuno da sollecitare per la prima volta).
- **Paginazione**: Pagination standard; pagina 1 a ogni cambio di reparto o di piano.
- Nessuna azione sulle richieste in vista Anno (niente dettaglio, trascinamento o tasto destro): per agire si passa alla vista Mese.
- Oggi il sollecito è solo registrato nello store (mock): non genera ancora notifiche reali nell'App Op! (contratto in §7).

### 5.6 Nuovo piano
1. «Nuovo piano ferie» → modale vuota con le regole di default: giorni consecutivi **10**, presenza minima **50**, entro i residui **sì**, negativo **2**.
2. Clic su un modello rapido → compila nome, periodo e termine (termine vuoto per il «Piano annuale» dell'anno in corso; le regole restano) e azzera gli errori.
3. «Crea piano» → validazioni (§4.6), compreso il limite dei 12 mesi. Campi numerici vuoti = nessun limite. Se «entro i residui» non è spuntata il negativo salvato è 0. Nome e avviso salvati senza spazi iniziali/finali; avviso vuoto = assente.
4. Creato con stato Aperto, `creatoDa` = utente, messo in **testa** all'elenco dello store e **selezionato** subito; la vista si ricalcola (Anno se > 75 giorni). Toast successo «Piano creato»: ««{nome}» è aperto: i dipendenti possono chiedere le ferie del periodo dall'App Op![ entro il gg/mm/aaaa].»

### 5.7 Modifica piano
Icona matita (solo aperto) → modale precompilata (senza modelli rapidi). «Salva modifiche» → stesse validazioni (12 mesi compresi) → toast successo «Piano modificato»: «Piano «{nome}» aggiornato.» L'avviso di sovrapposizione considera gli altri piani aperti escluso quello in modifica.

### 5.8 Chiudi e archivia
Conferma: titolo «Chiudi e archivia», testo «Chiudi «{nome}» e lo salvi nello storico? Resta la fotografia di oggi: **{n} ferie approvate ({g} gg)**.[ Attenzione, una richiesta è ancora da decidere. | Attenzione, {N} richieste sono ancora da decidere.]» (N = da approvare + al responsabile), pulsante «Archivia» (non distruttivo). Confermato → stato Archiviato, data e autore dell'archiviazione, fotografia di tutte le ferie del piano (§6.2). Toast successo «Piano archiviato»: ««{nome}» è nello storico dei piani.» Il piano resta selezionato, ora in sola lettura (vista Mese) e senza solleciti (vista Anno).

### 5.9 Riapri
Conferma: titolo «Riapri il piano», testo «Riapri «{nome}»? Torna a mostrare le ferie dal vivo e la fotografia dell'archiviazione viene sostituita alla prossima chiusura.», pulsante «Riapri» (non distruttivo). Confermato → stato Aperto, fotografia/data/autore dell'archiviazione rimossi. Toast info «Piano riaperto»: ««{nome}» è di nuovo aperto.»

### 5.10 Elimina piano
Conferma: titolo «Elimina piano», testo «Eliminare il piano «{nome}»? Le richieste di ferie dei dipendenti restano in Richieste, si perde solo il piano[ e la sua fotografia nello storico]. L'operazione non si può annullare.», pulsante «Elimina» **rosso**. Confermato → piano rimosso, selezione al Calendario generale (vista Mese). Toast info «Piano eliminato»: «Piano «{nome}» eliminato.» (I solleciti del piano restano oggi orfani nello store; il backend li elimina in cascata.)

### 5.11 Export Excel
Indipendente dalla vista.
- Con un piano: file `piano-ferie_{nome in minuscolo con gli spazi sostituiti da "-"}.xls` (es. `piano-ferie_natale-2026.xls`, `piano-ferie_piano-annuale-2027.xls`), colonne «Dipendente», «Reparto», «Dal», «Al», «Giorni lavorativi», «Stato»; righe = ferie del piano (dal vivo o fotografia, **tutti gli stati, rifiutate comprese, indipendentemente da checkbox e reparto**, tagliate ai confini), ordinate per inizio. Lo stesso export dalla riga dello Storico piani.
- Calendario generale: `calendario-assenze.xls`, colonne «Dipendente», «Reparto», «Tipo», «Dal», «Al», «Stato»; righe = richieste visibili (stati secondo la checkbox) dei dipendenti del reparto filtrato, tutti i mesi, ordinate per inizio.
- Toast «Esportazione completata»: «{N} righe esportate in Excel.»

### 5.12 Stati vuoti, caricamento, errore
- Nessun piano: la select ha solo «Calendario generale (tutte le assenze)», la striscia non compare, lo Storico mostra la riga vuota.
- Piano senza ferie: striscia «0 richieste: 0 approvate (0 gg, 0 dipendenti)»; vista Mese con caselle vuote; vista Anno con tutti i dipendenti «Da compilare», riepilogo «{N} dipendenti · 0 hanno indicato le ferie · {N} da compilare» (senza «incompleti», perché sono zero) e pulsante «Sollecita i {N} che mancano».
- Tutti completi: niente testo arancio nel riepilogo, niente pulsante di sollecito in blocco, niente campanelle.
- Caricamento/errore: oggi non esistono (dati locali); con il backend usare skeleton/spinner e toast di errore standard (fondamenta). Un sollecito fallito → toast errore, la campanella resta non sollecitata.

## 6. Dati e regole di business

### 6.1 Entità `PianoFerie`
| Campo | Tipo | Note |
|---|---|---|
| `id` | string | seed `pf-anno`, `pf-natale`, `pf-estate`; nuovi `pf-<base36 di Date.now()><4 caratteri casuali>` |
| `nome` | string | es. «Natale 2026», «Piano annuale 2027» |
| `dal`, `al` | `aaaa-mm-gg` | periodo; `dal ≤ al ≤ maxFine(dal)` (massimo 12 mesi) |
| `scadenzaRichieste?` | `aaaa-mm-gg` | termine per chiedere dall'App Op!, ≤ `dal` |
| `regole` | `RegolePiano` | §6.3 |
| `note?` | string | avviso ai dipendenti (App Op!) |
| `stato` | `'Aperto' \| 'Archiviato'` | |
| `createdAt`, `creatoDa` | ISO, string | `creatoDa` = nome dell'utenza collegata, altrimenti «Ufficio del personale» |
| `archiviatoAt?`, `archiviatoDa?` | ISO, string | solo se archiviato |
| `archivio?` | `FerieArchiviate[]` | fotografia alla chiusura |

`RegolePiano`: `maxGiorniConsecutivi?: number` (giorni di calendario di fila per persona, richieste attaccate comprese), `presenzaMinimaReparto?: number` (% del reparto che resta in servizio ogni giorno), `entroResidui: boolean`, `negativoMax: number` (giorni oltre il residuo concedibili con l'ok HR; 0 = mai). Default `{ 10, 50, true, 2 }`.

`FerieArchiviate`: `{ richiestaId, dipendenteId, dal, al (tagliate ai confini), stato, giorni (lavorativi lun-sab) }`.

**Solleciti** (nuovo): mappa `solleciti: Record<pianoId | 'generale', Record<dipendenteId, ISO>>` = per ogni piano, l'ultimo promemoria inviato a ogni dipendente. Un nuovo sollecito sovrascrive la data.

`DipendenteHr` usato qui: `id`, `nome`, `cognome`, `reparto`, `ferieAnnue` (giorni spettanti nell'anno, 22 o 26 nel seed).

### 6.2 Ferie del piano e riepilogo
- `giorniLavorativi(dal, al)` = giorni da `dal` ad `al` compresi escluse le **domeniche** (lun-sab).
- `feriePiano(richieste, p)` = richieste di tipo **Ferie** con `r.dal ≤ p.al && r.al ≥ p.dal`, tagliate: `dal = max(r.dal, p.dal)`, `al = min(r.al, p.al)`, `giorni = giorniLavorativi(dal, al)`; tutti gli stati.
- `feriePianoCorrenti` = la fotografia se archiviato, altrimenti `feriePiano` dal vivo.
- Riepilogo (striscia, conferma di archiviazione, storico): `tot` = n. righe; `approvate` = n. Approvate; `giorniOk` = Σ giorni delle Approvate; `daApprovare`, `alResp`, `rifiutate` = conteggi per stato; `dipendenti` = dipendenti distinti con ferie approvate.
- Termine: `traGiorni = giorni di calendario tra oggi e scadenza` (0 «oggi», 1 «domani», n «tra n giorni», negativo → «termine scaduto»).

### 6.3 Regole (condivise con la valutazione di Sibylla in Richieste)
- `assentiConsentiti(n, pct) = pct == null ? n : max(0, n − ceil(n × pct / 100))`. Esempi: reparto di 3 al 50% → 1; reparto di 2 al 50% → 1; reparto di 1 al 50% → **0** (qualsiasi ferie approvata lo manda sotto soglia).
- `pianoDi(r)` = primo piano **Aperto** (nell'ordine dello store) sovrapposto a una richiesta di Ferie.
- `bloccoConsecutivo(r)`: parte dal periodo della richiesta e lo estende finché esistono altre Ferie **non rifiutate** dello stesso dipendente che si sovrappongono o sono **attaccate** (iniziano il giorno dopo la fine o finiscono il giorno prima dell'inizio); `giorni` = giorni di calendario del blocco.
- `saldoDopo(r) = saldoFerie(dip, anno di r.dal).residue − (giàGoduta ? 0 : giorniLavorativi(r))`, con `giàGoduta` = richiesta Approvata e già presente approvata nell'elenco.
- `giorniSottoPresenza(r)`: per ogni giorno della richiesta (limitato al periodo del piano), dipendenti distinti del reparto con richieste **Approvate** (esclusa questa) + il richiedente; se il numero supera `assentiConsentiti` il giorno è sotto soglia.
- `verificaRegole(r, piano)` (in ordine):
  1. se `maxGiorniConsecutivi` e blocco > max → (ko) «{giorni} giorni consecutivi (gg/mm/aaaa → gg/mm/aaaa): il piano «{nome}» ne consente al massimo {max}.»
  2. se `presenzaMinimaReparto` e ci sono giorni sotto soglia → (ko) «{reparto} sotto il {pct}% di presenza il gg/mm/aaaa.» (un giorno) oppure «{reparto} sotto il {pct}% di presenza in {n} giorni (dal gg/mm/aaaa).»
  3. se `entroResidui` e `saldoDopo < 0`: se `−saldoDopo > negativoMax` → (ko) «Saldo a {saldo} gg: oltre il negativo consentito dal piano (massimo {negativoMax} gg).» oppure, con negativoMax 0, «Saldo a {saldo} gg: oltre il negativo consentito dal piano (nessuno).»; altrimenti (warn) «Saldo a {saldo} gg: il negativo è consentito solo con l'autorizzazione dell'ufficio del personale.»
- `descriviRegole` (Tooltip «Regole del piano»): «max {n} giorni consecutivi» (se impostato), «presenza minima {pct}% per reparto» (se impostata), e una fra «entro i residui (negativo fino a {n} gg con ok HR)» (entro i residui con negativo > 0), «entro i giorni residui» (negativo 0), «anche oltre i residui» (non entro i residui); unite da « · ».

### 6.4 Allerte e soglie
- Vista Mese, piano: giorno in periodo, reparto visibile con `assenti approvati > assentiConsentiti`.
- Vista Mese, generale: soglia fissa `SOGLIA_ASSENTI = 3` assenti approvati fra i dipendenti visibili.
- Vista Anno (solo con un piano che ha `presenzaMinimaReparto`): per ogni reparto visibile e ogni mese, `n` = giorni di calendario del mese **dentro il periodo** in cui il numero di dipendenti del reparto (tutto il reparto, non solo la pagina) con ferie **approvata** quel giorno supera `assentiConsentiti(n. dipendenti del reparto, pct)`. Lo stato del giorno di un dipendente è quello della **prima** sua ferie visibile che copre il giorno. Se `n > 0` compare l'avviso. Calendario generale: nessun avviso.
- Residue ≤ 3 gg → arancio.

### 6.5 Durata massima e modelli rapidi
- `maxFine(dal)` = `dal` + 1 anno − 1 giorno (es. 01/01/2027 → 31/12/2027; 15/03/2027 → 14/03/2028). Errore se `al > maxFine(dal)`.
- Modelli (`oggi` = data corrente, `y` = anno corrente):
  - **Piano annuale**: `ya = y + 1` da ottobre in poi (mese ≥ 10), altrimenti `ya = y`; nome «Piano annuale {ya}», `{ya}-01-01` → `{ya}-12-31`, termine `{y}-12-20` se `ya > y`, altrimenti nessun termine.
  - **12 mesi dal mese prossimo**: `d` = 1° del mese successivo a oggi; se `d` è gennaio il modello **non compare** (coinciderebbe con il piano annuale); nome «12 mesi da {mese italiano minuscolo} {anno di d}» (es. «12 mesi da aprile 2027»), dal = `d`, al = ultimo giorno dell'11° mese dopo `d` (es. 01/04/2027 → 31/03/2028), termine = ultimo giorno del mese corrente.
  - Feste: si prende l'anno corrente se il periodo non è ancora finito (`al ≥ oggi`), altrimenti l'anno successivo; nome «{Festa} {anno}».
    - Natale: `{y}-12-01` → `{y+1}-01-07`, termine `{y}-11-20`.
    - Pasqua: da Pasqua −7 giorni a Pasqua +2, termine Pasqua −30 (Pasqua con l'algoritmo gregoriano anonimo).
    - Estate: `{y}-06-01` → `{y}-09-30`, termine `{y}-04-30`.
    - Ferragosto: `{y}-08-01` → `{y}-08-31`, termine `{y}-06-30`.

### 6.6 Vista Anno: calcoli
- **Mesi**: con un piano, dal mese di `piano.dal` al mese di `piano.al`, **al massimo 12** colonne; senza piano, gennaio–dicembre dell'anno in corso. Limiti `dal`/`al` = quelli del piano oppure 1° gennaio / 31 dicembre dell'anno in corso. (Un piano di 12 mesi che inizia a metà mese tocca 13 mesi di calendario: si vedono i primi 12, ma i conteggi usano tutto il periodo.)
- **Piano annuale** ⇔ `numero di mesi ≥ 10` (il Calendario generale lo è sempre).
- Per ogni dipendente, sulle **ferie visibili** (§5.2, quindi senza rifiutate e, a checkbox tolta, senza attese) che si sovrappongono a `[dal, al]`, tagliate ai limiti:
  - `giorni` = Σ `giorniLavorativi` dei tratti tagliati;
  - `approvati` = la stessa somma sulle sole Approvate;
  - `spettanti` = `ferieAnnue` del dipendente se piano annuale, altrimenti nessuno;
  - **stato**: `giorni = 0` → **da-compilare** («Da compilare»); piano annuale e `giorni < spettanti` → **parziale** («Incompleto»); altrimenti **completo** («Completo» nei piani annuali, «Compilato» negli altri).
  - barra: approvati = `min(100, approvati / spettanti × 100)%`, totale = `min(100, giorni / spettanti × 100)%`.
- `mancanti` = dipendenti visibili non completi; `daSollecitare` = mancanti senza sollecito registrato per questo piano; `compilati` = visibili − da-compilare.
- Sollecito visibile solo se piano non archiviato (anche nel Calendario generale, chiave `generale`).

### 6.7 Dati demo (seed)
«Anno delle feste» `an` = anno corrente da febbraio, l'anno precedente a gennaio. Ordine nello store: `pf-anno`, `pf-natale`, `pf-estate`.
- «Piano annuale {an+1}» (`pf-anno`): Aperto, `{an+1}-01-01` → `{an+1}-12-31`, termine `{an}-12-20`, regole `{ maxGiorniConsecutivi: 15, presenzaMinimaReparto: 50, entroResidui: true, negativoMax: 0 }`, avviso «Indicate entro il 20 dicembre le ferie di tutto il {an+1}: almeno due settimane fra giugno e settembre, il resto a scelta.», creato `{an}-11-25T09:00:00` da «Ufficio del personale».
- «Natale {an}» (`pf-natale`): Aperto, `{an}-12-01` → `{an+1}-01-07`, termine `{an}-11-20`, regole `{ 7, 50, true, 2 }`, avviso «Chiedete le ferie di Natale e Capodanno entro il 20 novembre: oltre quella data valutiamo solo i casi urgenti.», creato `{an}-10-15T09:00:00` da «Ufficio del personale». Lo alimentano le 10 ferie di Natale del seed delle richieste (ra-24…ra-33, scheda 09 / 01 §seed) più le ferie «relative a oggi» che cadono nel periodo.
- «Estate {an}» (`pf-estate`): Archiviato, `{an}-06-01` → `{an}-09-30`, termine `{an}-04-30`, regole `{ 15, 50, true, 0 }`, avviso «Due settimane a testa a rotazione, una in luglio o agosto e una a scelta.», creato `{an}-03-02T09:00:00`, archiviato `{an}-10-01T10:00:00` da «Ufficio del personale». Fotografia di 13 righe (`ra-est-1…13`, dipendente dal→al mm-gg): 1 07-06→07-17, 2 08-10→08-21, 3 08-17→08-28, 4 07-20→07-31, 5 08-03→08-14, 6 06-22→07-03, 7 08-24→09-04, 8 09-07→09-18, 9 08-10→08-14 **Rifiutata**, 9 08-31→09-11, 10 07-27→08-07, 11 06-15→06-26, 12 08-17→08-21; tutte le altre Approvate.
- **Richieste dell'anno prossimo** (seed di `useHrGestioneStore`, accodate dopo quelle di Natale: **ra-34…ra-45**), tutte `tipo: 'Ferie'`, date `{an+1}-mm-gg`, `createdAt = <oggi + creata>T11:<(id × 13) % 60>:00`; alimentano «Piano annuale {an+1}» (metà del personale ha già indicato le ferie):

| id | Dip. | Dal | Al | Stato | Creata | Note |
|---|---|---|---|---|---|---|
| ra-34 | 1 Andrea Grimaudo | 07-06 | 07-19 | Da approvare | −2 | «Due settimane al mare» |
| ra-35 | 1 Andrea Grimaudo | 10-12 | 10-16 | Da approvare | −2 | |
| ra-36 | 3 Marco Esposito | 08-17 | 08-30 | Approvata | −6 | |
| ra-37 | 3 Marco Esposito | 04-06 | 04-10 | Approvata | −6 | «Pasquetta in famiglia» |
| ra-38 | 5 Davide Marini | 06-15 | 06-28 | Al responsabile | −1 | |
| ra-39 | 6 Sergio Benvenuti | 09-07 | 09-18 | Approvata | −5 | |
| ra-40 | 6 Sergio Benvenuti | 02-16 | 02-20 | Approvata | −5 | «Settimana bianca» |
| ra-41 | 6 Sergio Benvenuti | 11-02 | 11-06 | Da approvare | −5 | |
| ra-42 | 9 Luca Hambelli | 08-03 | 08-21 | Da approvare | −3 | «Viaggio di nozze» |
| ra-43 | 10 Elena Bianchi | 05-11 | 05-15 | Approvata | −7 | |
| ra-44 | 10 Elena Bianchi | 07-27 | 08-07 | Approvata | −7 | |
| ra-45 | 12 Paolo Greco | 06-01 | 06-12 | Da approvare | −1 | |

  Dopo la generazione si applica l'iter del responsabile come per le altre richieste (01 §seed): con un responsabile di reparto, le Approvate/Da approvare risultano «Approvata dal responsabile» alle 17:30 della data di creazione; «Al responsabile» resta in attesa del responsabile.
- **Risultato atteso in vista Anno del «Piano annuale 2027»** (oggi 04/12/2026, «Anche da approvare» spuntato, tutti i reparti): nessuno completo; 8 incompleti, 4 da compilare (Giulia Conti 2, Sara Romano 4, Manuel Fantoni 7, Chiara Ferri 11). Riepilogo «12 dipendenti · 8 hanno indicato le ferie · 4 da compilare, 8 incompleti», pulsante «Sollecita i 12 che mancano». Giorni/spettanti: Grimaudo 17/26 (0 approvati), Esposito 17/26 (17), Marini 12/26 (0), Benvenuti 24/26 (16; comprende 1–4 gennaio della ferie di Natale ra-25), Pettinari 3/22 (0; 1–4 gennaio di ra-29 «Al responsabile»), Hambelli 17/26 (0), Bianchi 16/26 (16), Greco 15/26 (4; «Settimana bianca» 2–6 gennaio ra-31). Nessun mese con avviso di reparto; approvando ra-42 di Luca Hambelli (Amministrazione, 1 persona, 0 assenti consentiti) compare in **Ago** l'avviso «19 giorni con il reparto sotto il 50% di presenza».
- **Persistenza attuale** (mock frontend): `zustand` persist in `localStorage`, chiave **`sibylla.hr-piani-ferie`**, **versione 4** (stato persistito: `piani` e `solleciti`; alla migrazione da una versione precedente si rigenera il seed dei piani e i solleciti ripartono vuoti). Le richieste stanno in **`sibylla.hr-gestione` v10** (la v10 aggiunge ra-34…ra-45; migrazione = rigenera tutto il seed HR). Vista, piano selezionato, reparto, checkbox e pagine **non** sono persistiti.

## 7. Backend da realizzare

Oggi mock frontend. Contratto proposto:

| Metodo | Percorso | Uso |
|---|---|---|
| GET | `/Sibylla/hr/piani-ferie` | elenco piani (con riepilogo calcolato) |
| GET | `/Sibylla/hr/piani-ferie/{id}/ferie` | ferie del piano: dal vivo se aperto, fotografia se archiviato |
| POST | `/Sibylla/hr/piani-ferie` | crea (validazione 12 mesi) |
| PUT | `/Sibylla/hr/piani-ferie/{id}` | modifica (solo se Aperto; validazione 12 mesi) |
| POST | `/Sibylla/hr/piani-ferie/{id}/archivia` | chiude e salva la fotografia |
| POST | `/Sibylla/hr/piani-ferie/{id}/riapri` | riapre e cancella la fotografia |
| DELETE | `/Sibylla/hr/piani-ferie/{id}` | elimina il piano (non le richieste) e i suoi solleciti |
| GET | `/Sibylla/hr/piani-ferie/{id}/compilazione?reparto=&conAttesa=true` | vista Anno: righe per dipendente (anche senza ferie). `{id}` = `generale` per l'anno solare in corso |
| GET | `/Sibylla/hr/piani-ferie/{id}/solleciti` | mappa `dipendenteId → ultimo sollecito` |
| POST | `/Sibylla/hr/piani-ferie/{id}/solleciti` | invia il promemoria nell'App Op! ai dipendenti indicati |
| GET | `/Sibylla/hr/piani-ferie/{id}/allerte?mese=2026-12` | facoltativo (vista Mese): `{ giorni: { "2026-12-24": ["Front office"] }, dipendenti: { "6": { livello: "ko", testi: [...] } } }` |

Esempi:

```http
POST /Sibylla/hr/piani-ferie
{ "nome": "Piano annuale 2027", "dal": "2027-01-01", "al": "2027-12-31", "scadenzaRichieste": "2026-12-20",
  "regole": { "maxGiorniConsecutivi": 15, "presenzaMinimaReparto": 50, "entroResidui": true, "negativoMax": 0 },
  "note": "Indicate entro il 20 dicembre le ferie di tutto il 2027: …" }
→ 201 { "id": "pf-…", "stato": "Aperto", "createdAt": "…", "creatoDa": "Ufficio del personale", … }
→ 400 { "errore": "validazione", "campi": { "periodo": "Un piano copre al massimo 12 mesi: con questo inizio finisce entro il 31/12/2027" } }
→ 400 { "errore": "validazione", "campi": { "scad": "Il termine per le richieste deve cadere prima dell'inizio del piano" } }
```

```http
GET /Sibylla/hr/piani-ferie/pf-anno/compilazione?conAttesa=true
→ 200 {
  "mesi": ["2027-01", "2027-02", …, "2027-12"], "annuale": true, "dal": "2027-01-01", "al": "2027-12-31",
  "riepilogo": { "dipendenti": 12, "compilati": 8, "daCompilare": 4, "incompleti": 8, "daSollecitare": 12 },
  "allerte": { "Amministrazione": { "2027-08": 19 } },
  "righe": [
    { "dipendenteId": 1, "reparto": "Front office", "giorni": 17, "approvati": 0, "spettanti": 26, "stato": "parziale",
      "sollecitatoAt": null,
      "ferie": [ { "richiestaId": "ra-34", "dal": "2027-07-06", "al": "2027-07-19", "stato": "Da approvare" } ] },
    { "dipendenteId": 2, "reparto": "Front office", "giorni": 0, "approvati": 0, "spettanti": 26, "stato": "da-compilare",
      "sollecitatoAt": "2026-12-04T10:12:00Z", "ferie": [] }
  ] }
```

```http
POST /Sibylla/hr/piani-ferie/pf-anno/solleciti
{ "dipendenteIds": [2, 4, 7, 11] }
→ 200 { "inviati": { "2": "2026-12-04T10:12:00Z", "4": "2026-12-04T10:12:00Z", "7": "…", "11": "…" } }
→ 409 { "errore": "piano_archiviato" }
```

```http
POST /Sibylla/hr/piani-ferie/pf-natale/archivia
→ 200 { "id": "pf-natale", "stato": "Archiviato", "archiviatoAt": "…", "archiviatoDa": "…",
        "archivio": [ { "richiestaId": "ra-24", "dipendenteId": 2, "dal": "2026-12-22", "al": "2026-12-27", "stato": "Approvata", "giorni": 5 } ] }
→ 409 { "errore": "gia_archiviato" }
```

- Validazioni lato server uguali a §4.6, compreso `al ≤ maxFine(dal)`; regole numeriche `null` = nessun limite; `negativoMax` forzato a 0 se `entroResidui` è falso.
- `archivia` è **transazionale**: stato + fotografia (copia immutabile delle ferie del piano, tagliate, tutti gli stati) nello stesso commit; la fotografia non cambia più se le richieste cambiano. `riapri` la elimina.
- `compilazione` applica esattamente §6.6 (mesi max 12, `annuale = mesi ≥ 10`, stati, giorni lavorativi lun-sab, rifiutate escluse, attese incluse solo con `conAttesa=true`) e §6.4 per le allerte; con un piano archiviato lavora sulla fotografia.
- `solleciti`: per ogni dipendente invia una **notifica App Op!** («Indica le ferie di «{piano}» entro il {termine}», con link alla richiesta ferie del periodo) e salva/aggiorna `(pianoId, dipendenteId, at, autore)`; ripetere il sollecito aggiorna `at`. 409 se il piano è archiviato. Per `generale` il messaggio non cita il piano.
- Le richieste sul calendario usano gli endpoint di `09-richieste.md` §7; il server applica le regole del piano nella valutazione e nel controllo del negativo (422 `SALDO_NEGATIVO_DA_AUTORIZZARE` con `piano`, `oltre`).
- **App Op!**: alla creazione/modifica di un piano aperto, i dipendenti vedono il piano nella richiesta ferie con termine e avviso (`GET /Sibylla/hr/app/piani-ferie-aperti`); facoltativa una notifica App Op! «nuovo piano ferie» a tutto il personale e un promemoria automatico prima del termine. Chiusura/eliminazione: il piano sparisce dall'App Op!.

## 8. Stile

Token (chiaro → scuro `[data-theme="dark"]`): `--color-primary` #204769 → #6F9BCB; `--color-primary-50` #f2f5f6 → #232C3A; `--color-primary-200` #ccd5dd → #8B95A3; `--color-primary-300` #b3c1cc → #6B7686; `--color-success` #007035 → #34D399; `--color-warning` #F57D03 → #F5A623; `--color-warning-light` #FFF3E0 → #2A2012; `--color-error` #FF616E → #FF6B78; `--color-bg` #F8FCFF → #12151B; `--color-surface` #FFFFFF → #1A1E26; `--color-border` #CFD4DA → #2B313D; `--color-text-active` #4A4D53 → #E6E8EC; `--color-text-inactive` #6E7175 → #9AA2AE; `--radius-md` 6px; `--font-heading` 'Poppins'; `--font-body` 'Open Sans'. Motion: `$motion-fast` 150ms, `$motion-ease` `cubic-bezier(0.4, 0, 0.2, 1)`.

Il calendario della vista Mese usa `RichiesteCalendario.sass` (scheda 09 §8.2), le modali delle richieste `RichiesteFerie.sass` (§8.1), lo storico `StoricoHr.sass` (§8.3). Gli stili della modale «Dettaglio richiesta» non dipendono dal root della pagina. Paginazione del calendario: `.rfc__pagination` `justify-content: center`, `margin-top: 12px`.

### 8.1 Pagina (`PianoFerie.sass`)
- `.pfe`: flex colonna, `align-items: stretch`, `gap: 12px`, `font-size: 13px`, `container-type: inline-size`, `container-name: pianoferie`.
- `.pfe__toolbar`: flex, `align-items: flex-end`, `gap: 10px`, wrap, figli `min-width: 0`.
- `.pfe__field`: `width: 190px`, colonna, `gap: 6px`. `.pfe__field--piano`: `width: 260px`.
- `.pfe__check`: `height: 34px`, flex, `align-items: center`.
- `.pfe__push`: `margin-left: auto`, flex, centrato, `gap: 14px`.
- `.pfe__icon-btn`: 34×34, `border: 0`, `border-radius: 8px`, sfondo `--color-primary`, `color: #fff`, centrato, pointer; hover `filter: brightness(.92)`.
- `.pfe__res--low`: colore `--color-warning`. (Il valore normale della colonna Residue eredita `.rfc__fin`: 600, text-active, `padding: 0 8px`, `border-left: 2px solid --color-border`.)
- **Striscia** `.pfe-piano`: flex, centrato, `gap: 16px`, `padding: 8px 14px`, `border: 1px solid --color-border`, `border-left: 3px solid --color-primary`, `border-radius: --radius-md`, sfondo `--color-surface`. `--arch`: bordo sinistro `--color-text-inactive`, sfondo `--color-bg`.
  - `__info`: `flex: 1 1 auto`, `min-width: 0`, colonna, `gap: 3px`, 12px, text-active.
  - `__riga`: flex, wrap, centrato, `gap: 4px 14px`, `min-width: 0`; `--sub` 12px.
  - `__nome`: inline-flex, centrato, `gap: 8px`, `--font-heading` 14px 700, primary.
  - `__stato`: inline-flex, centrato, `gap: 5px`, 12px, 600; `--open` success; `--arch` text-inactive.
  - `__meta`: text-inactive. `__attesa`: warning, 600.
  - `__regole`: text-inactive, `cursor: help`; icona `margin-right: 5px`, primary.
  - `__acts`: `flex: 0 0 auto`, flex, centrato, `gap: 8px`.
  - `__ico`: 30×30, inline-flex centrato, `border: 0`, `border-radius: 6px`, nessuno sfondo, colore primary, `font-size: 15px`, pointer; hover sfondo `--color-primary-50`.
- **Storico** `.pfe-sto`: colonna, `gap: 14px`, `padding: 4px 2px`. `.pfe-sto .pfe-sto__table`: `table-fit` (fixed, 100%, celle nowrap/overflow hidden/middle). Colonne `__col-nome` 16%, `__col-per` 27%, `__col-stato` 12%, `__col-n` 11% (due colonne), `__col-chiuso` 13%, `__col-az` 10%. `__r` destra, `__c` centro (con antenato `.pfe-sto`). `__strong` 600 text-active. `__stato` 600; `--open` success, `--arch` text-inactive. `__dash` text-inactive. `__acts` inline-flex `gap: 12px`. `__act`: `padding: 0`, senza bordo/sfondo, primary, 16px, pointer. `__empty`: centro, text-inactive, `padding: 28px 0 !important`. `__foot`: flex, fine, `gap: 8px`, `padding-top: 4px`.
- Nel file ci sono altre classi (`.pfe__nav*`, `.pfe__mese`, `.pfe__legend*`, `.pfe__sw*`, `.pfe__table*`, `.pfe__bar*`, `.pfe__dom`, `.pfe__today`, `.pfe__group`, `.pfe__tot*`, `.pfe__fuori`, `.pfe__regola*`, `.pfe__nome*`, `.pfe__res` base, `.pfe-piano__note`, `.pfe-piano__del`, `.pfe__wrap`) residue della vecchia griglia: il JSX attuale **non le usa** e non vanno riprodotte.

### 8.2 Vista Anno (`PianoAnnuale.sass`)
- `.pfa`: flex colonna, `border: 1px solid --color-border`, `border-radius: 12px`, sfondo `--color-surface`, `overflow: hidden`, animazione `pfa-in 0.35s $motion-ease both`.
- `.pfa__head`: flex, wrap, centrato, `gap: 10px 20px`, `padding: 12px 14px`, `border-bottom: 1px solid --color-border`, colore text-active; `strong` primary.
- `.pfa__sum-ko`: warning, 600.
- `.pfa__legend`: inline-flex, centrato, `gap: 14px`, `margin-left: auto`, 12px, text-inactive; voci inline-flex `gap: 6px`.
- `.pfa__sw`: 12×10px, `border-radius: 2px`; `--ok` primary; `--attesa` primary-300.
- `.pfa__soll-all`: `sib-btn--sm` (altezza 28px, padding orizzontale 12px, 11px) secondary; icona `margin-right: 6px`.
- `.pfa__grid`: `width: 100%`, `border-collapse: separate`, `border-spacing: 0`, `table-layout: fixed`; `th, td` `border-bottom: 1px solid --color-border`.
- Colonne: `.pfa__c-dip` 190px, `.pfa__c-gg` 104px, `.pfa__c-st` 142px; colonne mese senza larghezza (si dividono il resto).
- `.pfa thead th`: `position: sticky`, `top: 0`, `z-index: 1`, `padding: 8px 4px`, sfondo surface, `--font-heading` 12px 600, text-inactive, sinistra. `.pfa__dip-h`: `padding-left: 14px`.
- `.pfa__mese-h`: centrato, i due span `display: block`; `--now`: colore primary + `box-shadow: inset 0 -2px 0 --color-primary`. `.pfa__anno`: `--font-body` 10px 400.
- `.pfa__r`: destra, `padding-right: 12px`.
- `.pfa__group th, td`: `padding: 6px 4px`, sfondo `--color-bg`, centrato; `th` `padding-left: 14px`, sinistra. `.pfa__group-name`: flex, centrato, `gap: 8px`, `--font-heading` 13px 700, primary.
- `.pfa__allerta`: inline-flex, centrato, `gap: 4px`, `--color-error`, 11px 700.
- `.pfa__row`: animazione `pfa-in 0.3s $motion-ease both`, `animation-delay: calc(var(--i) × 30ms)` con `--i` = indice della riga nel suo reparto sulla pagina; hover su `th, td`: sfondo `color-mix(in srgb, --color-primary 3%, transparent)`; `--vuota .pfa__nome` text-inactive.
- `.pfa__dip`: flex, centrato, `gap: 8px`, `padding: 6px 8px 6px 14px`, 400, sinistra.
- `.pfa__avatar`: 26×26, cerchio (`border-radius: 50%`), grid centrato, sfondo `color-mix(in srgb, --color-primary 12%, transparent)`, primary, `--font-heading` 10px 700, `flex: 0 0 auto`.
- `.pfa__nome`: `min-width: 0`, 600, text-active.
- `.pfa__mese`: `padding: 4px 3px`, `border-left: 1px solid color-mix(in srgb, --color-border 60%, transparent)`; figlio span `width: 100%`.
- `.pfa__strip`: flex, `width: 100%`, `height: 16px`, `border-radius: 4px`, sfondo `--color-bg`, `overflow: hidden`.
- `.pfa__d`: `flex: 1 1 0`, `min-width: 0`, `margin-right: -0.5px`; `--ok` primary + animazione `pfa-grow 0.4s $motion-ease both`; `--attesa` primary-300 (pieno, non tratteggiato); `--fuori` `opacity: 0.25`; `--oggi` `box-shadow: inset 0 0 0 1.5px --color-warning`.
- `.pfa__tip`: flex colonna, `gap: 2px` (contenuto del Tooltip scuro standard).
- `.pfa__gg`: flex colonna, `align-items: flex-end`, `gap: 4px`, `width: 100%`. `.pfa__gg-n`: `--font-heading` 700, text-active, `font-variant-numeric: tabular-nums`; `em` normale, 400, text-inactive.
- `.pfa__bar`: relative, `width: 100%`, `height: 5px`, `border-radius: 3px`, sfondo `--color-bg`, `overflow: hidden`. `.pfa__bar-ok`, `.pfa__bar-at`: absolute `inset: 0 auto 0 0`, `width: var(--p)`, `border-radius: 3px`, `transform-origin: left`, animazione `pfa-bar 0.6s $motion-ease both`; `-at` primary-200; `-ok` primary, `z-index: 1`.
- `.pfa__stato-cell`: flex, centrato, `justify-content: space-between`, `gap: 6px`, `padding-right: 8px`.
- `.pfa__stato`: inline-flex, centrato, `gap: 6px`, 12px 600, nowrap; `--completo` success, `--parziale` warning, `--da-compilare` error.
- `.pfa__soll`: 26×26, grid centrato, `border: 0`, trasparente, primary, 15px, pointer, `transition: transform 150ms`; hover `transform: rotate(-12deg)`; `--done` success.
- `.pfa__pagination`: `justify-content: center`, `margin-top: 12px`.
- Keyframes: `pfa-in` da `opacity: 0; transform: translateY(6px)`; `pfa-bar` da `transform: scaleX(0)`; `pfa-grow` da `transform: scaleY(0)`.

### 8.3 Modale piano (`ModalePiano.sass`)
- `.pfm`: colonna, `gap: 14px`, `padding: 4px 2px`. `.pfm__grid`: grid `1fr 1fr`, `gap: 12px`. `.pfm__actions`: flex, fine, `gap: 8px`, `padding-top: 4px`.
- `.pfm__regole` (fieldset): `margin: 0`, `padding: 12px 14px`, `border: 1px solid --color-border`, `border-radius: --radius-md`, colonna, `gap: 12px`; `legend` `padding: 0 6px`.
- `.pfm__scad`, `.pfm__neg`: `max-width: 260px`.
- `.pfm__modelli`: colonna, `gap: 6px`. `.pfm__label`: `--font-heading` 12px 600, primary (stesso stile delle label dei form).
- `.pfm__chips`: flex wrap, `gap: 8px`. `.pfm__chip`: `height: 30px`, `padding: 0 12px`, `border: 1px solid --color-border`, `border-radius: 999px`, sfondo surface, 12px, primary, pointer, inline-flex centrato, `gap: 6px`; hover sfondo primary-50.
- `.pfm__hint`: `margin: 0`, flex, `gap: 8px`, `padding: 8px 12px`, `border-radius: --radius-md`, sfondo primary-50, 12px, text-active; icona `margin-top: 2px` primary. `--warn`: sfondo warning-light, icona warning.

### 8.4 Tema scuro
Nessuna regola dedicata in `_skin-dark.sass`: tutto passa dai token (valori in apertura di §8). Il VistaSwitch segue `00-fondamenta.md` §3.12.

## 9. Responsività

- Container `pianoferie` `≤ 1360px`: Select «Piano» a **220px** (le altre regole della query riguardano classi non usate).
- Container `pianoferie` `≤ 1250px` (vista Anno): colonna Dipendente **150px**, avatar nascosto, colonna Stato **120px**.
- Vista Mese: container `rfc` `≤ 1180px` → colonna Dipendente 136px (168px sopra), matrice 10px, barre compatte, stato sulle barre nascosto (scheda 09 §9). La colonna Residue resta 64px.
- Toolbar, striscia del piano e riga di testa della vista Anno vanno a capo (wrap) se lo spazio non basta; le azioni della striscia restano a destra (`flex: 0 0 auto`).
- Nessuno scroll orizzontale: matrici `table-layout: fixed` a `width: 100%` (nella vista Anno le colonne mese si stringono e le tacche dei giorni diventano più sottili; con 12 mesi su laptop 1366px con sidebar aperta ogni mese resta largo qualche decina di px e la striscia resta leggibile); tabella Storico con colonne in % e celle con ellipsis + Tooltip (TruncatedText); nomi in vista Anno con TruncatedText.
- 1920px: layout standard, colonne mese più larghe.
- Modali: md 480px, xl 780px, `max-height: calc(100vh − 32px)` con scroll interno.

## 10. Effetti e animazioni

- VistaSwitch: evidenziatore che scorre con `transform .32s cubic-bezier(.34, 1.36, .64, 1)` (fondamenta §3.12).
- Vista Anno: ingresso della card `pfa-in` 0,35s; righe dipendente `pfa-in` 0,3s scaglionate di 30ms per riga; tacche approvate `pfa-grow` 0,4s (crescono in altezza); barre giorni `pfa-bar` 0,6s (crescono da sinistra); campanella ruota di −12° all'hover (150ms); hover riga sfondo primary 3% (senza transizione). Tutto con easing `cubic-bezier(0.4, 0, 0.2, 1)`. Le animazioni ripartono quando la tabella si rimonta (cambio vista/piano/pagina).
- Pulsanti icona della striscia e chip dei modelli: cambio di sfondo all'hover (senza transizione). Pulsante Excel: hover `brightness(.92)`.
- Vista Mese: effetti della scheda 09 §10 (sollevamento barre 150ms, trascinamento, menu); in sola lettura le barre non hanno cursore «grab».
- Nessuno skeleton/spinner. `prefers-reduced-motion: reduce`: `.pfa` e discendenti `animation: none !important`, VistaSwitch senza transizioni, regola globale per il resto.

## 11. Accessibilità

- VistaSwitch: `role="radiogroup"` con `aria-label="Vista del piano"`, opzioni `role="radio"` con `aria-checked`, focus visibile (outline 2px primary).
- Pulsanti a sola icona con `aria-label` e Tooltip («Modifica il piano», «Chiudi e archivia», «Riapri il piano», «Elimina piano», «Esporta in Excel», «Apri {nome}», «Esporta {nome}», «Sollecita {Nome} {Cognome}», «Sollecita di nuovo {Nome} {Cognome}»).
- Icone decorative con `aria-hidden="true"`.
- Fieldset con `legend` «Regole del piano» nella modale.
- Icona di violazione delle regole con `aria-label="Regole del piano non rispettate"`.
- Vista Anno: tabella con `th` per intestazioni, nome reparto e nome dipendente (`th` di riga); le strisce dei giorni sono puramente visive (il dettaglio è nel Tooltip e nella cella giorni/stato, che riportano il dato in testo).
- Vista Mese: ruoli, tastiera e focus della scheda 09 §11; in sola lettura Invio/Spazio sulla barra non aprono nulla.
- Pagination: pulsanti nativi navigabili con Tab.
- Modali chiudibili con Esc; nella ConfirmDialog il pulsante di conferma ha il focus.

## 12. Criteri di accettazione

1. Con il seed e oggi 04/12/2026 la pagina si apre su «Natale 2026 · aperto», sottotitolo «Natale 2026: le ferie chieste per il periodo, reparto per reparto», vista **Mese** attiva nel VistaSwitch, calendario su **Dicembre 2026** senza pulsante «Oggi».
2. La select «Piano» elenca nell'ordine «Natale 2026 · aperto», «Piano annuale 2027 · aperto», «Estate 2026 · archiviato», «Calendario generale (tutte le assenze)».
3. Scegliendo «Piano annuale 2027» la vista passa da sola ad **Anno**, con 12 colonne «Gen»…«Dic», l'anno «2027» sotto «Gen», intestazione «Pianificate»; scegliendo di nuovo «Natale 2026» torna **Mese**; «Estate 2026» apre in Anno con 4 colonne (Giu–Set) e intestazione «Giorni».
4. In vista Anno del Piano annuale 2027 compaiono **tutti** i 12 dipendenti raggruppati per reparto (anche chi non ha ferie), 10 nella prima pagina e 2 nella seconda; la paginazione è centrata e torna a pagina 1 cambiando reparto o piano.
5. Il riepilogo legge «12 dipendenti · 8 hanno indicato le ferie · 4 da compilare, 8 incompleti»; Giulia Conti, Sara Romano, Manuel Fantoni e Chiara Ferri sono «Da compilare» (rosso, nome grigio); Andrea Grimaudo mostra «17/26» con la barra degli approvati vuota e il Tooltip «0 gg approvati, 17 in attesa, su 26 gg spettanti», stato «Incompleto» arancio.
6. Le tacche della striscia sono piene primary per le approvate e primary-300 per le attese; il Tooltip di Luglio di Grimaudo mostra «Luglio 2027» e «06/07/2027 → 19/07/2027 · Da approvare»; togliendo «Anche da approvare» le tacche in attesa spariscono e Grimaudo diventa «Da compilare».
7. Clic sulla campanella di Giulia Conti → toast «Piano ferie»: «Promemoria inviato a Giulia Conti nell'App Op!: indicare le ferie di «Piano annuale 2027» entro il 20/12/2026.»; la campanella diventa verde `fa-bell-on` con Tooltip «Promemoria inviato nell'App Op! il 04/12/2026. Clic per inviarlo di nuovo» e il pulsante in testa diventa «Sollecita i 11 che mancano».
8. «Sollecita i 12 che mancano» → toast «Promemoria inviato a 12 dipendenti nell'App Op!.», il pulsante sparisce e tutte le campanelle diventano verdi; ricaricando la pagina i solleciti restano (persistiti).
9. In un piano archiviato («Estate 2026») la vista Anno non ha né campanelle né pulsante di sollecito; tutti i dipendenti risultano «Compilato».
10. Approvando la ferie «Viaggio di nozze» di Luca Hambelli (03–21/08/2027), nella riga del reparto Amministrazione sotto «Ago» compare l'avviso rosso con «19» e Tooltip «19 giorni con il reparto sotto il 50% di presenza».
11. «Nuovo piano ferie» il 04/12/2026 mostra i modelli «Piano annuale 2027» (icona calendario), «Natale 2026», «Pasqua 2027», «Estate 2027», «Ferragosto 2027» (ombrellone) e le regole 10 / 50 / spuntata / 2; nel mese di marzo compare anche «12 mesi da aprile {anno}» (01/04 → 31/03 dell'anno dopo).
12. Un periodo dal 15/03/2027 al 15/03/2028 dà l'errore «Un piano copre al massimo 12 mesi: con questo inizio finisce entro il 14/03/2028»; un termine dopo l'inizio dà «Il termine per le richieste deve cadere prima dell'inizio del piano».
13. Creando un piano di 12 mesi compare il toast «Piano creato», il piano diventa quello selezionato e la vista passa ad Anno; un piano di un mese apre in Mese.
14. In vista Mese il calendario mostra tutti i dipendenti 10 per pagina con la Pagination centrata; il contatore «{n} richieste nel mese» conta anche quelli delle altre pagine; ‹ è disabilitato sul primo mese del piano e › sull'ultimo; i giorni fuori dal periodo sono velati e la legenda mostra «Fuori dal periodo».
15. La striscia del Natale mostra ombrellone, «Aperto» verde con spunta, periodo, «termine scaduto il 20/11/2026» e i conteggi; il Tooltip di «Regole del piano» è «max 7 giorni consecutivi · presenza minima 50% per reparto · entro i residui (negativo fino a 2 gg con ok HR)»; quello del Piano annuale «max 15 giorni consecutivi · presenza minima 50% per reparto · entro i giorni residui».
16. Un giorno in cui un reparto ha più assenti approvati di quelli consentiti ha, in vista Mese, l'intestazione rossa e il Tooltip «{Reparto} sotto il 50% di presenza»; un dipendente con ferie oltre i giorni consecutivi del piano ha l'icona rossa accanto al nome.
17. «Chiudi e archivia» chiede conferma con i numeri della fotografia; dopo, la striscia è grigia con «Archiviato» e lucchetto, la vista Mese è in sola lettura e la vista Anno senza solleciti; «Riapri il piano» riporta tutto dal vivo.
18. «Elimina piano» chiede conferma con pulsante rosso; dopo, la select torna a «Calendario generale (tutte le assenze)», la vista è Mese e il toast è «Piano eliminato».
19. Nel Calendario generale, vista Anno: 12 mesi dell'anno solare in corso, intestazione «Pianificate», campanelle sui dipendenti non completi, nessun avviso di reparto; vista Mese con pulsante «Oggi» e Tooltip «{n} assenti: controlla la copertura dei turni» sui giorni con almeno 3 assenti approvati.
20. L'export Excel di «Piano annuale 2027» scarica `piano-ferie_piano-annuale-2027.xls` con tutte le ferie del piano (rifiutate comprese) qualunque sia la vista; il toast è «Esportazione completata».
21. Su container ≤ 1360px la select Piano è larga 220px; su container ≤ 1250px la vista Anno nasconde gli avatar e riduce le colonne a 150/120px; a nessuna larghezza (fino a 1366px con sidebar aperta) compare lo scroll orizzontale.
22. Con `prefers-reduced-motion: reduce` la vista Anno appare senza animazioni di ingresso, tacche e barre.

## 13. File sorgente

- `src/modules/hr/PianoFerie/PianoFerie.tsx`, `PianoFerie.sass`
- `src/modules/hr/PianoFerie/PianoAnnuale.tsx`, `PianoAnnuale.sass`
- `src/modules/hr/PianoFerie/ModalePiano.tsx`, `ModalePiano.sass`
- `src/modules/hr/PianoFerie/regolePiano.ts`
- `src/modules/hr/RichiesteFerie/GestioneRichieste.tsx`, `RichiesteCalendario.tsx`, `RichiesteCalendario.sass`, `RichiesteFerie.tsx`, `RichiesteFerie.sass`
- `src/modules/hr/_storico/StoricoHr.tsx`, `StoricoHr.sass`
- `src/modules/hr/_hrGestione.sass`, `src/modules/hr/hrExport.ts`, `src/modules/hr/_presenze/presenze.model.ts`
- `src/store/usePianiFerieStore.ts`, `src/store/useHrGestioneStore.ts`, `src/store/useConfirmStore.ts`
- `src/core/components/VistaSwitch.tsx`, `VistaSwitch.sass`, `Pagination.tsx`, `ConfirmDialog.tsx`, `Modal.tsx`, `Tooltip.tsx`, `TruncatedText.tsx`, `ThLabel.tsx`, `PageHead.tsx`, `src/core/icons/Ico.tsx`
- `src/styles/_themes.sass`, `_colors.sass`, `_spacing.sass`, `_mixins.sass`, `_components.sass`, `src/tailwind.css` (`.sib-btn--sm`)
- `src/navigation/menu.ts`, `menuTourOperator.ts`, `menuRistoranti.ts`, `pageSubtitles.ts`, `src/core/icons/MenuIco.tsx`, `src/router/PageContent.tsx`
