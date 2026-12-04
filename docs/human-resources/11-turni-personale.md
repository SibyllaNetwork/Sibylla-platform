# 11 · Turni del personale (`turni-personale`)

> Scheda di riproduzione della pagina **Turni del personale** di Human Resources. Segue `_SCHEMA.md`.
>
> **Versione documentata**: codice su disco al commit `7c16ee38` del 04/12/2026 («Turni del personale: chi crea i turni sceglie la struttura in «Struttura del turno»…»), preceduto da `0eef63b2` (Regole del personale con «Crea regola») e `1ba33f2b` (mattina in verde acqua). La pagina è stata **rifatta il 04/12/2026**: questa scheda sostituisce integralmente quella del 05/11/2026 (elenco personale trascinabile + 7 righe giorno), che non esiste più.
>
> Componenti condivisi (PageHead, VistaSwitch, SelectField, InputField, RadioGroup, ToggleSwitch, Tooltip, TruncatedText, Modal, ConfirmDialog/useConfirmStore, Pagination, toast, `.sib-btn`, `.sib-table`), token, tipografia e motion: vedi `00-fondamenta.md`. Entità trasversali (dipendenti, reparti, richieste di assenza, preferenze notifiche) e convenzioni API: vedi `01-modello-dati-e-api.md` (il blocco del dominio Turni lì va aggiornato con il delta consegnato insieme a questa scheda). Qui c'è tutto ciò che è specifico della pagina.

---

## 1. Scopo e utenti

Pianificazione dei **turni di servizio** del personale su un calendario **persona × giorno**, per reparto.

- **Utenti**: l'ufficio del personale (responsabile/reparto HR) e i responsabili di reparto. I dipendenti non usano la pagina: ricevono il turno pubblicato nel Centro notifiche e nell'App Op!.
- **Ogni turno è una fascia**: **Mattina** (M), **Pomeriggio** (P) o **Notte** (N). Ogni reparto ha i propri orari per ciascuna fascia e può non prevederne alcune (es. la Notte esiste solo al Front office).
- **Ogni turno si svolge in una struttura** (hotel del cliente): quella scelta in «Struttura del turno» quando lo si disegna, altrimenti la struttura abituale della persona.
- Tre ampiezze del calendario: **Settimana** (dettaglio con orari e struttura), **Mese** (tutti i giorni, solo lettere), **Trimestre** (tre mesi a calendario con la sola copertura delle fasce).
- **Pennello**: si sceglie la fascia e si «dipinge» cliccando o trascinando sulle caselle; il pennello **Riposo** (gomma) toglie il turno.
- **Controlli dal vivo**: assenze dalle Richieste (ferie, ROL, permessi, malattia), **11 ore di riposo** tra due turni consecutivi, **copertura** di ogni fascia sul fabbisogno del giorno (derivato dall'occupazione prevista), **Regole del personale** (obblighi bloccanti e preferenze segnalate), giorni di contratto.
- **Suggerimento di Sibylla**: propone le persone in servizio e la fascia di ciascuno per tutte le settimane del periodo visualizzato.
- **Invio**: si pianifica per settimana/mese/trimestre ma il turno arriva ai dipendenti **una settimana alla volta**; giorno e ora dell'invio automatico si impostano in «Imposta invio»; ogni settimana si può inviare anche a mano.
- Le **timbrature** vengono confrontate col turno pianificato (fascia, orario del reparto, struttura): vedi §6.12 e la scheda `07-timbrature.md`.

## 2. Accesso

- **Id pagina / route**: `turni-personale` (router: `if (page === 'turni-personale') return <TurniPersonale navigate={navigate}/>`). La pagina riceve solo `navigate(pageId)`. Nessun deep link con parametro.
- **Sidenav**: Impresa › Human Resources › Gestione delle presenze › **Turni del personale** (`{id:"turni-personale",label:"Turni del personale",page:"turni-personale"}`), identica nelle sidenav dedicate Tour Operator e Ristoranti. Icona di menu `fa-calendar-clock`. Colore del modulo Human Resources `#9B59B6`.
- **Breadcrumb** standard della shell (vedi `00-fondamenta.md` §2.3): «Human Resources» › «Gestione delle presenze» › «Turni del personale».
- **Sottotitolo di menu** (`pageSubtitles`, usato da menu e ricerca): «Pianificazione e visualizzazione dei turni di lavoro». Il PageHead mostra un sottotitolo diverso (§4.1).
- **Ci si arriva da**:
  - sidenav;
  - Home (Timone), riquadro Human Resources: voce «Turni del personale» (icona `list-check`);
  - Profile analysis: pulsante che naviga a `turni-personale`;
  - Centro notifiche, notifica «Suggerimento turni del personale»: pulsanti «Apri Turni del personale» e «Applica suggerimento». Prima di navigare impostano `focusLunedi` nello store: la pagina si apre in vista **Settimana** sulla settimana della notifica e poi azzera il focus (§5.1);
  - Centro notifiche, notifiche di discrepanza timbratura/turno: pulsante «Apri Turni del personale» (senza focus).
- **Da qui si naviga verso**: «Piano ferie» (`hr-piano-ferie`) col pulsante nell'header. Il pulsante Indietro del PageHead usa il comportamento di default (pagina precedente).

## 3. Layout

Root `.tpe`: colonna flex, `gap: 14px`, `font-size: 13px`, container `turni` (`container-type: inline-size; container-name: turni`). Nessuna riga di stat-card in cima: i totali stanno nel piede del calendario.

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ [‹ Indietro]              Turni del personale              [Settimana|Mese|Trimestre] │ PageHead
│  Mattina, pomeriggio e notte per reparto: pianifica …                  [☂ Piano ferie]│
├──────────────────────────────────────────────────────────────────────────────────────┤
│ Struttura▾(220) Reparto▾(180)  Settimana                ⚖ Regole del personale (6)    │ .tpe__bar
│                                [<] 30 nov – 6 dic 2026 [>] [Oggi]  ✨ Suggerimento     │
│                                                          Sibylla  [✈ Invia settimana] │
├────────────────────────────────────────────┬─────────────────────────────────────────┤
│ [☀ Mattina  M][⛅ Pomeriggio P][☾ Notte N][⌫ Riposo]│ La giornata per reparto  ⚙ Orari per reparto │ .tpe-fasce
│ Struttura del turno▾(240)  🏨 I turni che disegni…│ 🛎 Front office  ▕▇▇▇M▇▇▇▇P▇▇▇N▇▏          │ (grid 1.1fr | 1fr)
│ 🖌 Scegli la fascia e clicca o trascina …    │ 🍸 F&B          ▕  ▇▇M▇▇  ▇▇P▇▇ ▏          │
│ ⚖ Regole attive                              │ …                                        │
│ 🔒 Chiara Ferri lavora solo di mattina  ♥ …  │       0     6     12     18    24        │
│ + Crea regola   ☑ Gestisci regole            │                                          │
├────────────────────────────────────────────┴─────────────────────────────────────────┤
│ (✈) Invio automatico ogni giovedì alle 17:00: il prossimo, … invia la settimana …     │ .tpe-invio
│                                                       ✎ Bozza   [📅 Imposta invio]    │
├──────────────────────────────────────────────────────────────────────────────────────┤
│                 │      Settimana ✓ Inviata  ✈ 🗑                         │            │ riga settimane
│ Personale       │ LUN   MAR   MER   GIO   VEN   SAB   DOM               │  Giorni    │ riga giorni (sticky)
│                 │ 30 nov 1 dic …                ▬ occupazione           │            │
│▌🛎 Front office  │ [1/2][1/1][0/1] … copertura per fascia                │            │ riga reparto
│▌M 07–15 P 15–23 N 23–07                                                 │            │
│▌(AG) Andrea Grimaudo ⚖1 │[☀ Mattina 07–15 · Hotel X]  [Ferie] …       │   5/5      │ riga persona
│▌     Full time · Hotel X│                                               │            │
│ …                                                                                     │
│                       [‹ 1 2 ›]  (paginazione, 10 persone)                            │
├──────────────────────────────────────────────────────────────────────────────────────┤
│ 54 turni nel periodo ☀ Mattina 30 ⛅ Pomeriggio 18 ☾ Notte 6 │ ⚠ 3 fasce sotto il …    │ .tpe-cal__foot
│ ✓ Riposi di almeno 11 h │ ✓ Regole del personale rispettate │ FER Assenza ROL Da …   │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

Blocchi dall'alto:

1. **PageHead** (props `title`, `subtitle`, `actions`; `back` di default). Azioni: VistaSwitch (con `margin-right: 4px`, regola `.tpe .vsw`) + pulsante «Piano ferie».
2. **Barra filtri/azioni** `.tpe__bar`: flex, `align-items: flex-end`, `gap: 12px`, `flex-wrap: wrap`. Contiene: SelectField «Struttura» (`width: 220px`), SelectField «Reparto» (`width: 180px`), blocco periodo `.tpe__period` (colonna, `gap: 4px`: label + riga di navigazione alta `34px`, `gap: 6px`), spaziatore `.tpe__spacer` (`flex: 1`), tre pulsanti a destra.
3. **Pannello fasce** `section.tpe-fasce`: grid `minmax(0, 1.1fr) minmax(0, 1fr)`, `gap: 14px`, `padding: 14px`, bordo 1px `--color-border`, radius `12px`, sfondo `linear-gradient(115deg, color-mix(in srgb, var(--color-primary) 5%, $white), $white 55%)`.
   - A sinistra `.tpe-fasce__brushes`: grid `repeat(4, minmax(0, 1fr))`, `gap: 8px`, `align-content: start`. Riga 1: 4 pennelli. Poi, a tutta larghezza (`grid-column: 1 / -1`): blocco «Struttura del turno» (flex, `align-items: flex-end`, `gap: 12px`; select `width: 240px`), suggerimento d'uso, pannello «Regole attive» (grid 2 colonne `repeat(2, minmax(0, 1fr))`, `gap: 6px 14px`, `padding-top: 10px`, `border-top: 1px dashed`).
   - A destra `.tpe-day` «La giornata per reparto»: colonna `gap: 6px`; testa (titolo + link «Orari per reparto», `justify-content: space-between`); righe `gap: 4px`, ciascuna grid `120px minmax(0, 1fr)`, `gap: 10px` (reparto | nastro 24 h); ultima riga scala «0 6 12 18 24».
4. **Barra invio** `.tpe-invio`: flex, `align-items: center`, `gap: 12px`, `padding: 10px 14px`, radius `10px`, bordo 1px + bordo sinistro 3px.
5. **Calendario** `.tpe-cal` (bordo 1px, radius `12px`, sfondo `$white`, `overflow: clip`): griglia `table.tpe-grid__table` (viste Settimana e Mese) **oppure** `.tpe-q` (vista Trimestre); poi Pagination (solo Settimana/Mese, se > 1 pagina); poi piede `.tpe-cal__foot` (flex wrap, `gap: 8px 20px`, `padding: 10px 14px`, bordo superiore 1px).
6. **Modali**: «Suggerimento di Sibylla» (`lg`), «Orari dei turni per reparto» (`xl`), «Invio del turno al personale» (`md`), «Regole del personale» (`xl`); conferme col ConfirmDialog condiviso.

### 3.1 Griglia (Settimana / Mese)

`table-layout: fixed`, `width: 100%`, `border-collapse: separate; border-spacing: 0`. Colgroup: `col.tpe-grid__c-dip` (**220px**; in Mese **190px**), una `col` per giorno (larghezza residua divisa in parti uguali), `col.tpe-grid__c-tot` (**64px**; in Mese **46px**).

`thead` **sticky** (`position: sticky; top: 0; z-index: 3`, sfondo `$white`, `box-shadow: 0 1px 0 $border`): resta in alto scorrendo la pagina. Per questo il contenitore `.tpe-cal` usa `overflow: clip` e non `hidden` (che creerebbe un contenitore di scroll).

Righe di `thead`:
1. `tr.tpe-grid__weeks`: cella vuota sopra «Personale», poi una `th.tpe-grid__week` per ogni settimana del periodo con `colSpan` = giorni di quella settimana dentro il periodo, poi cella vuota. Contenuto `.tpe-grid__week-in` alto **30px**, centrato, `gap: 8px`, `border-bottom: 2px solid var(--color-primary-100)` (`#e6eaee`). Separatore sinistro 1px tra settimane (non sulla prima).
2. `tr.tpe-grid__days`: «Personale», un `th` per giorno, «Giorni» (Settimana) o «Ore» (Mese).

`tbody`: per ogni reparto visibile con almeno una persona nella pagina corrente: una **riga reparto** `tr.tpe-grid__group` e poi una **riga persona** `tr.tpe-grid__row` per ciascuno dei suoi dipendenti presenti nella pagina.

### 3.2 Trimestre

`.tpe-q`: grid `repeat(3, minmax(0, 1fr))`, `gap: 18px`, `padding: 16px`. Una `section.tpe-q__mese` per mese: titolo, riga dei giorni della settimana, una riga per settimana. Righe: grid `22px repeat(7, minmax(0, 1fr))`, `gap: 4px` (prima colonna = stato della settimana, poi 7 caselle-giorno alte **48px**).

## 4. Elementi e testi

### 4.1 PageHead

- Titolo: «Turni del personale».
- Sottotitolo: «Mattina, pomeriggio e notte per reparto: pianifica sul calendario, l'invio al personale è settimanale».
- Azioni:
  - **VistaSwitch** `ariaLabel="Ampiezza del calendario"`, opzioni (valore · etichetta · icona · hint):
    - `settimana` · «Settimana» · `fa-calendar-week` · «Dettaglio con orari»
    - `mese` · «Mese» · `fa-calendar-days` · «Tutti i giorni»
    - `trimestre` · «Trimestre» · `fa-calendar-range` · «Copertura a colpo d’occhio» (apostrofo tipografico ’)
  - `button.sib-btn.sib-btn--secondary` con `fa-solid fa-umbrella-beach` + «Piano ferie».

### 4.2 Barra filtri e azioni (`.tpe__bar`)

| Controllo | Tipo / classe | Testo |
|---|---|---|
| Struttura | SelectField `name="struttura"`, `tpe__field tpe__field--struttura` | label «Struttura»; opzioni = strutture del cliente corrente (`value = label = nome`); default = struttura selezionata in alto (sidenav/topbar), che la segue quando cambia |
| Reparto | SelectField `name="reparto"`, `tpe__field` | label «Reparto»; «Tutti i reparti» (`''`), «Front office», «F&B», «Housekeeping», «Manutenzione», «Cucina», «Amministrazione» |
| Label periodo | `span.tpe__period-label` | «Settimana» / «Mese» / «Trimestre» secondo la vista |
| Precedente | `button.tpe__nav-btn` 30×30, `fa-solid fa-chevron-left` | aria-label e Tooltip «Periodo precedente» |
| Etichetta | `span.tpe__period-txt` (min-width 190px) | Settimana: «30 nov – 6 dic 2026» o «7 – 13 dic 2026» (`etichettaSettimana`, en dash con spazi, mesi brevi `gen feb mar apr mag giu lug ago set ott nov dic`). Mese: «Dicembre 2026». Trimestre: «Ottobre – Dicembre 2026» |
| Successivo | `button.tpe__nav-btn`, `fa-solid fa-chevron-right` | aria-label e Tooltip «Periodo successivo» |
| Oggi | `sib-btn sib-btn--ghost tpe__today` (alto 30px) | «Oggi»; visibile **solo** se oggi non è tra i giorni del periodo mostrato |
| Regole | `sib-btn sib-btn--secondary`, `fa-solid fa-scale-balanced` | «Regole del personale ({n})», n = regole con `attiva = true` (tutte le persone) |
| Suggerimento | `sib-btn sib-btn--secondary`, `fa-solid fa-wand-magic-sparkles` | «Suggerimento Sibylla» |
| Invio | `sib-btn sib-btn--primary`, `fa-solid fa-paper-plane` | Settimana: «Invia settimana», oppure «Invia di nuovo» se la settimana è «Da reinviare». Mese/Trimestre: «Invia bozze» + « ({n})» se n > 0, n = settimane del periodo in stato Bozza o Da reinviare |

Le icone dei pulsanti della barra hanno `margin-right: 6px`.

### 4.3 Pennelli (`.tpe-fasce__brushes`, `role="radiogroup"`, `aria-label="Pennello"`)

Tre pulsanti fascia (`role="radio"`, `aria-checked`) `button.tpe-brush.tpe-brush--{M|P|N}` (+ `--on` se selezionato, `--off` se nessun reparto visibile prevede quella fascia):

| Fascia | Icona (`.tpe-brush__ico`) | Nome (`.tpe-brush__nome`) | Tasto in alto a destra (`.tpe-brush__key`) |
|---|---|---|---|
| M | `fa-solid fa-sun` | «Mattina» | «M» |
| P | `fa-solid fa-cloud-sun` | «Pomeriggio» | «P» |
| N | `fa-solid fa-moon` | «Notte» | «N» |

Seconda riga `.tpe-brush__ore` (calcolata sui reparti visibili col filtro Reparto):
- nessun reparto la prevede → «Non prevista»;
- i reparti che la prevedono hanno orari diversi → «Orari per reparto ({n})», n = reparti che la prevedono;
- altrimenti l'orario comune «07:00 – 15:00» (en dash con spazi).

Quarto pulsante `tpe-brush tpe-brush--gomma`: icona `fa-solid fa-eraser`, nome «Riposo», seconda riga «Toglie il turno», senza tasto.

Il «tasto» M/P/N è solo un'etichetta visiva: **non** esistono scorciatoie da tastiera.

### 4.4 Struttura del turno, suggerimento d'uso, regole attive

- SelectField `name="sede-pennello"`, label «Struttura del turno», classe `tpe-fasce__sede-sel`, opzioni = strutture del cliente; default = struttura della barra (e la segue quando questa cambia).
- Accanto (`.tpe-fasce__sede-txt`): `fa-solid fa-hotel` + «I turni che disegni vanno in questa struttura; ripassa un turno con la stessa fascia per spostarlo qui.»
- `p.tpe-fasce__hint`: `fa-solid fa-paintbrush` + «Scegli la fascia e clicca o trascina sulle caselle; ripassando sulla stessa fascia la togli.»
- Pannello `.tpe-fasce__regole`:
  - titolo `fa-solid fa-scale-balanced` + «Regole attive»;
  - fino a **4** regole attive (ordine dello store) delle persone dei reparti visibili, su 2 colonne: icona `fa-solid fa-lock` (obbligo, colore primary) o `fa-solid fa-heart` (preferenza, colore warning) + frase della regola col nome (TruncatedText, es. «Chiara Ferri lavora solo di mattina»);
  - azioni (link-pulsanti `.tpe-fasce__regole-all`): `fa-solid fa-plus` «Crea regola» (apre la modale Regole già in modalità «Crea regola») e `fa-solid fa-list-check` «Gestisci regole» (apre la modale Regole).
  - Se non ci sono regole attive compaiono solo titolo e azioni (nessun testo di stato vuoto).

### 4.5 La giornata per reparto (`.tpe-day`)

- Titolo «La giornata per reparto»; a destra link-pulsante `fa-solid fa-sliders` «Orari per reparto» (apre la modale Orari).
- Una riga per reparto visibile: icona del reparto + nome (TruncatedText) e **nastro 24 h** (`Ribbon`).
- Icone reparto (`repartoIcon`): Front office `fa-bell-concierge`, F&B `fa-martini-glass`, Cucina `fa-kitchen-set`, Housekeeping `fa-broom`, Manutenzione `fa-wrench`, Amministrazione `fa-briefcase` (fallback `fa-user`).
- **Nastro**: barra alta 16px con griglia oraria (24 tacche) e un segmento colorato per ogni fascia attiva da `inizio` a `fine`; una fascia che scavalca la mezzanotte (fine ≤ inizio) diventa due segmenti: `inizio → 24` e `0 → fine` (il secondo solo se fine > 0). Nel segmento la lettera della fascia, solo se il segmento dura **≥ 3 ore**. Tooltip del segmento: «Mattina 07:00–15:00» (en dash senza spazi).
- Riga scala (`aria-hidden`): «0», «6», «12», «18», «24» posizionati a `h / 24 × 100%`.

### 4.6 Barra invio (`.tpe-invio`, `--off` se invio automatico spento)

- Icona tonda `fa-solid fa-paper-plane`.
- Testo, invio automatico attivo:
  «Invio automatico ogni **{giorno lungo minuscolo} alle {hh:mm}**: il prossimo, {quando}{suffisso}, invia la settimana **{etichetta settimana}**»
  - `{quando}` = «giovedì 10 dic alle 17:00» (giorno lungo minuscolo, giorno del mese, mese breve, « alle », ora).
  - `{suffisso}` con `g = round((prossimo − adesso) / 86 400 000 ms)`: g ≤ 0 → « (oggi)», g = 1 → « (domani)», altrimenti « (tra {g} giorni)».
- Testo, invio automatico spento: «Invio automatico disattivato: le settimane si inviano a mano con **Invia settimana**. Giorno abituale: {giorno lungo minuscolo} alle {hh:mm}.»
- Solo se automatico: badge di stato della settimana che partirà (§4.8).
- Pulsante `.tpe-invio__btn`: `fa-solid fa-calendar-clock` + «Imposta invio».

### 4.7 Intestazioni del calendario

- **Riga settimane** (`th.tpe-grid__week`), per ogni settimana:
  - etichetta (solo se la settimana occupa **≥ 3** colonne nel periodo): in Settimana «Settimana», in Mese l'etichetta senza anno («30 nov – 6 dic», «7 – 13 dic»);
  - badge di stato (§4.8), in forma breve (solo icona) se la settimana occupa **< 5** colonne;
  - se lo stato non è Vuota né Inviata: pulsante `.tpe-grid__week-act` `fa-solid fa-paper-plane`, aria-label «Invia la settimana», Tooltip «Invia ora questa settimana» (Bozza) o «Modificata dopo l’invio: invia di nuovo» (Da reinviare);
  - se lo stato non è Vuota e la settimana occupa **≥ 4** colonne: pulsante `fa-solid fa-trash-can`, aria-label e Tooltip «Svuota la settimana».
- **Riga giorni**: `th.tpe-grid__dip-h` «Personale»; per ogni giorno:
  - giorno della settimana `.tpe-grid__wd`: Settimana «LUN»…«DOM»; Mese solo l'iniziale («L», «M», «M», «G», «V», «S», «D»);
  - data `.tpe-grid__dn`: Settimana «30 nov»; Mese il numero «30»;
  - barretta occupazione `.tpe-grid__occ` (larghezza 70%, alta 3px) riempita fino a `occ%`, colore per livello: basso (< 65) success, medio (65–84) warning, alto (≥ 85) error;
  - Tooltip: «{Giorno lungo} {g mese}{ · festività} · occupazione {occ}%», es. «Martedì 8 dic · Immacolata · occupazione 64%»;
  - classi: weekend (sabato/domenica) `tpe-grid__we`, oggi `tpe-grid__today` (data in primary + linea inferiore 2px primary), festività nazionale `tpe-grid__fest` (data in rosso error). Festività: Capodanno, Epifania, Pasqua, Lunedì dell'Angelo, Festa della Liberazione, Festa dei lavoratori, Festa della Repubblica, Ferragosto, Ognissanti, Immacolata, Natale, Santo Stefano.
  - ultima colonna `th.tpe-grid__tot-h`: «Giorni» (Settimana) o «Ore» (Mese).

### 4.8 Stato della settimana (`BadgeStato`, `.tpe-st--{stato}`)

| Stato | Icona | Testo | Tooltip | Colore |
|---|---|---|---|---|
| `pubblicata` | `fa-solid fa-circle-check` | «Inviata» | «Inviata il {gg/mm hh:mm}» (es. «Inviata il 03/12 17:00»), oppure «Inviata» | `--color-success` `#007035` |
| `da-ripubblicare` | `fa-solid fa-rotate` | «Da reinviare» | «Modificata dopo l’invio» | `--color-warning` `#F57D03` |
| `bozza` | `fa-solid fa-pen-to-square` | «Bozza» | «Non ancora inviata al personale» | `--color-primary` `#204769` |
| `vuota` | `fa-solid fa-circle-dashed` | «Vuota» | «Nessun turno» | `--color-text-inactive` `#6E7175`, peso 400 |

In forma breve (`breve`) il testo è nascosto e resta l'icona con il tooltip.

### 4.9 Riga reparto (`tr.tpe-grid__group.tpe-rep--{indice}`)

- `th scope="rowgroup"`: icona del reparto + nome (`.tpe-grid__group-name`, colore del reparto) e, sotto, gli orari delle sole fasce attive come etichette `tpe-f tpe-f--{F}`: «M 07–15», «P 15–23», «N 23–07». Formato `hh`: a `inizio` e `fine` si toglie la prima occorrenza di «:00» («07:00» → «07», «06:30» resta «06:30», «24:00» → «24»), separati da en dash senza spazi.
- Per ogni giorno una cella con la **copertura** (`Copertura`): una tacca per ogni fascia attiva del reparto.
  - Settimana: tacca alta 16px con testo «{coperti}/{fabbisogno}».
  - Mese (`tpe-cov--mini`): tacca alta 6px senza testo.
  - Tacca sotto il fabbisogno (`coperti < fabbisogno`): `--sotto` (contorno rosso 1.5px, testo rosso; in Mese piena rossa). Fabbisogno 0: `--zero` (opacità 0.35).
  - Tooltip: «Mattina 1/2 · Pomeriggio 1/1 · Notte 0/1».
- Ultima cella vuota.

### 4.10 Riga persona (`tr.tpe-grid__row.tpe-rep--{indice}`, `--esclusa` se esclusa dalla struttura)

Colonna persona `th scope="row" .tpe-grid__dip`:
- avatar tondo 28px con le iniziali (nome + cognome);
- nome «{Nome} {Cognome}» (TruncatedText, peso 600);
- seconda riga (TruncatedText, 11px; nascosta in Mese): «{tipo contratto} · {struttura abituale}» (es. «Full time su 6 giorni · Hotel Siracusa»; se il cliente non ha strutture «Struttura non indicata»). Se una regola **obbligo** esclude la persona dalla struttura della barra: «Non lavora in questa struttura» (in rosso) e la riga è tratteggiata (§8);
- se la persona ha regole attive: pulsante `.tpe-grid__rules` `fa-solid fa-scale-balanced` + numero di regole attive, aria-label «Regole di {Nome} {Cognome}», Tooltip con una riga per regola: «● {frase senza nome}» (obbligo) o «○ {frase senza nome}» (preferenza). Clic → modale Regole filtrata su quella persona.

Caselle giorno `td.tpe-cell` (alte **44px**; Mese **32px**). Contenuto:
- **turno** → chip `.tpe-chip.tpe-chip--{F}`:
  - Settimana: icona fascia in alto a sinistra, nome «Mattina» (`.tpe-chip__l`) e sotto «07–15 · Hotel Siracusa» (`.tpe-chip__h`, orario formato `hh` + « · » + struttura del turno);
  - Mese: solo la lettera «M»; se il turno è in una struttura diversa da quella della barra, icona `fa-solid fa-hotel` (`.tpe-chip__sede`, aria-label «Turno a {struttura}») in basso a destra;
  - turno in un'altra struttura (`--altrove`): sfondo a righe diagonali;
  - riposo sotto le 11 h o regola obbligo infranta (`--warn`): contorno interno rosso; solo preferenze infrante (`--pref`): contorno arancio; in entrambi i casi icona in alto a destra `fa-solid fa-scale-unbalanced` (se ci sono regole infrante) oppure `fa-solid fa-triangle-exclamation` (solo riposo corto);
  - assenza in attesa nello stesso giorno (`--attesa`): outline tratteggiato arancio;
  - Tooltip: «{Fascia} {inizio}–{fine} · {struttura}» + eventuali « · solo {ore} h di riposo dal turno precedente», « · {tipo minuscolo} da approvare», « · Regola: {frase}» / « · Preferenza: {frase}» per ogni regola infranta. Es.: «Notte 23:00–07:00 · Hotel Siracusa · Regola: Andrea Grimaudo fa al massimo 2 notti di fila».
- **assenza senza turno** → `.tpe-abs`: Settimana il tipo («Ferie», «ROL», «Permesso», «Malattia»); Mese la sigla («FER», «ROL», «PER», «MAL»). In attesa: corsivo arancio (`--attesa`). Tooltip «Ferie» o «Ferie (da approvare)».
- **niente** → casella vuota. Con un pennello fascia selezionato e casella non bloccata, l'hover mostra l'anteprima tratteggiata con la lettera della fascia (§8).
- Casella **bloccata** (assenza che blocca il turno, §6.5): sfondo a righe grigie, cursore `not-allowed`.

Colonna totale `td.tpe-grid__tot`:
- Settimana: «{turni}/{giorni contratto}» (es. «5/5»), rosso (`--over`) se i turni superano i giorni del contratto; Tooltip «{n} turni su {g} giorni previsti dal contratto · {ore} h».
- Mese: ore totali del periodo (somma delle durate delle fasce); Tooltip «{n} turni nel mese».

### 4.11 Trimestre (`.tpe-q`)

- Titolo mese «Dicembre **2026**» (anno in `span`, peso 500, grigio).
- Riga giorni: cella vuota + «Lun», «Mar», «Mer», «Gio», «Ven», «Sab», «Dom».
- Per ogni settimana che tocca il mese: badge di stato breve (solo icona, §4.8) + 7 caselle. I giorni fuori dal mese sono spazi vuoti alti 48px.
- Casella giorno `button.tpe-q__day`: numero del giorno e, in basso, una barretta per fascia (alta 4px) per le sole fasce con fabbisogno > 0 o coperti > 0, sommati sui reparti visibili, riempita al `min(100, coperti / fabbisogno × 100)%` (100% se fabbisogno 0). Classi: oggi `--today`, weekend `--we`, almeno una fascia sotto e non vuoto `--sotto` (bordo rossastro), nessun coperto `--vuoto` (numero grigio).
- Tooltip: «**{Giorno lungo} {g mese}**», una riga per fascia «Mattina: {c} su {n}», e in corsivo «Clic: apri la settimana».

### 4.12 Piede del calendario (`.tpe-cal__foot`)

- «**{n}** turni nel periodo» + per fascia `tpe-f` con icona: «Mattina {n}», «Pomeriggio {n}», «Notte {n}».
- Copertura: `fa-solid fa-triangle-exclamation` «{n} fasce sotto il fabbisogno» (rosso) oppure `fa-solid fa-circle-check` «Fasce pianificate coperte» (verde).
- Riposi: `fa-solid fa-bed` «{n} riposi sotto le 11 h» (arancio) oppure `fa-solid fa-circle-check` «Riposi di almeno 11 h» (verde).
- Regole: `fa-solid fa-scale-unbalanced` «{n} turni contro le regole del personale» (arancio) oppure `fa-solid fa-scale-balanced` «Regole del personale rispettate» (verde).
- Legenda (a destra, `margin-left: auto`, 12px grigio): riquadretto tratteggiato «FER» + «Assenza», riquadretto «ROL» corsivo arancio + «Da approvare», `fa-solid fa-hotel` + «In un'altra struttura».

### 4.13 Modale «Suggerimento di Sibylla» (`size="lg"`)

- Paragrafo: «Turni proposti per la settimana **{etichetta}**» (una settimana) oppure «Turni proposti per **{n} settimane**», seguito da «, calcolati su occupazione prevista ({occ}% in media), contratti, ferie, permessi e malattie. Le persone in servizio sono distribuite su mattina, pomeriggio e notte secondo gli orari del reparto, rispettando le 11 ore di riposo.» (`occ` = media arrotondata delle occupazioni medie settimanali).
- Elenco settimane (max-height 300px, scroll verticale), una riga per settimana (grid `150px minmax(0, 1fr) 70px 100px`): etichetta, barra di avanzamento `min(100, round(turni / fabbisognoTot × 100))%`, «{n} turni», e «completa» (verde) oppure «{n} da coprire» (arancio, n = somma dei mancanti).
- «**{turni}** turni proposti su {fabbisogno} giornate di fabbisogno.»
- Note di Sibylla (elenco puntato): unione senza duplicati delle note di tutte le settimane, al massimo **6** (testi in §6.8).
- Se il periodo ha già turni: `fa-solid fa-circle-info` + «Applicando il suggerimento sostituisci i turni già inseriti nelle settimane del periodo.» (arancio).
- Azioni: «Annulla» (secondario), `fa-solid fa-wand-magic-sparkles` «Applica suggerimento» (primario).

### 4.14 Modale «Orari dei turni per reparto» (`size="xl"`)

- Paragrafo: «Ogni reparto ha la sua mattina, il suo pomeriggio e la sua notte. Spegni le fasce che il reparto non prevede: non si potranno assegnare.»
- Tabella `.sib-table.tpe-ora__table` (`table-layout: fixed`; colgroup 130px · auto · auto · auto · 110px). Intestazioni: «Reparto», «Mattina» / «Pomeriggio» / «Notte» (con icona e colore della fascia), «Giornata».
- Una riga per ciascuno dei 6 reparti (sempre tutti, ignorando il filtro): icona + nome; per ogni fascia: ToggleSwitch, durata «{ore} h» o «Non prevista», due SelectField (aria-label «{Reparto} {Fascia} inizio» / «… fine») con opzioni ogni 30 minuti da «00:00» a «23:30» più «24:00» (disabilitati se la fascia è spenta); nell'ultima colonna il nastro 24 h aggiornato dal vivo.
- Nota: `fa-solid fa-circle-info` + «I turni già assegnati mantengono la fascia e prendono i nuovi orari; le settimane già inviate andranno reinviate per far arrivare gli orari aggiornati.»
- Azioni: «Annulla», «Salva orari».

### 4.15 Modale «Invio del turno al personale» (`size="md"`)

- Paragrafo: «Il turno si pianifica per settimana, mese o trimestre, ma arriva ai dipendenti **una settimana alla volta**, nel Centro notifiche e nell'App Op!.»
- Label «Giorno di invio» e 7 pulsanti (`role="radiogroup"` aria-label «Giorno di invio», ogni pulsante `role="radio"`): «Lun», «Mar», «Mer», «Gio», «Ven», «Sab», «Dom» (sabato e domenica con sfondo `--color-bg`).
- Riga (grid `140px minmax(0, 1fr)`): SelectField «Ora» (da «06:00» a «21:30» ogni 30 minuti) e SelectField «Settimana inviata»: «La settimana successiva» (`1`), «Fra due settimane» (`2`).
- ToggleSwitch «Invio automatico», descrizione «Se spento, le settimane si inviano solo a mano».
- ToggleSwitch «Promemoria il giorno prima», descrizione «Avviso all'ufficio del personale se la settimana è ancora in bozza».
- Anteprima (`fa-solid fa-paper-plane`): «Prossimo invio: **{quando}**, con il turno della settimana **{etichetta}**.» (se spento: «Giorno abituale: …»); se promemoria attivo si aggiunge « Promemoria {giorno precedente minuscolo} se è ancora in bozza.».
- Azioni: «Annulla», «Salva».

### 4.16 Modale «Regole del personale» (`size="xl"`)

Paragrafo: «Vincoli per persona che entrano nella costruzione dei turni: il pennello non li lascia infrangere se sono **obblighi**, Sibylla li rispetta nei suggerimenti e segnala le **preferenze** non rispettate.»

**Costruttore** `.tpe-reg__builder` (bordo primary + anello di focus in modifica):
- Selettore di modalità (`role="tablist"`, aria-label «Nuova regola»), due tab: `fa-solid fa-list` «Dal catalogo» e `fa-solid fa-sliders` «Crea regola». Accanto il suggerimento: «Scegli una delle regole pronte e completala.» (catalogo) oppure «Componi tu la regola: scegli l'effetto e almeno una condizione tra fasce, giorni e strutture.» (su misura). Durante una modifica il tab dell'altra modalità è disabilitato.
- Riga (grid `1.2fr 1.2fr 1fr`, `align-items: end`):
  - SelectField «Chi»: «{Nome} {Cognome} · {Reparto}» per i 12 dipendenti;
  - catalogo: SelectField «Regola» con le 9 regole pronte (tabella sotto); su misura: InputField «Nome della regola (facoltativo)», placeholder «Es. Weekend di Pasqua, Turno corto…»;
  - RadioGroup «Tipo»: «Obbligo» / «Preferenza».
- Catalogo (`TIPI_REGOLA`):

| `tipo` | Etichetta | Icona | Valore richiesto | Default al cambio tipo |
|---|---|---|---|---|
| `solo-fasce` | «Lavora solo in certe fasce» | `fa-clock` | pulsanti fascia (multi) | `['M']` |
| `mai-fasce` | «Non lavora in certe fasce» | `fa-clock-rotate-left` | pulsanti fascia | `['N']` |
| `mai-strutture` | «Non lavora in certe strutture» | `fa-hotel` | pulsanti struttura | `[]` |
| `solo-strutture` | «Lavora solo in certe strutture» | `fa-building-circle-check` | pulsanti struttura | `[]` |
| `giorni-liberi` | «Giorni in cui non lavora» | `fa-calendar-xmark` | pulsanti «Lunedì»…«Domenica» | `[6]` (domenica) |
| `max-turni-settimana` | «Massimo di turni a settimana» | `fa-gauge` | SelectField «Turni a settimana, al massimo» 1–7 | `5` |
| `max-notti-consecutive` | «Massimo di notti di fila» | `fa-moon` | SelectField «Notti di fila, al massimo» 1–7 | `2` |
| `non-con` | «Non nello stesso turno di…» | `fa-people-arrows` | SelectField «Collega» (tutti tranne «Chi») | primo collega diverso |
| `sempre-con` | «Sempre nello stesso turno di…» | `fa-people-pulling` | SelectField «Collega» | primo collega diverso |
| `personalizzata` | «Regola su misura» | `fa-sliders` | (solo da «Crea regola») | — |

  Pulsanti fascia: icona della fascia + nome, colore della fascia quando attivi; pulsanti struttura: `fa-solid fa-hotel` + nome; pulsanti giorno larghi min 92px.
- **Crea regola** (su misura, `.tpe-reg__custom`), righe etichetta (80px) + valore:
  - «Effetto»: RadioGroup «Non lavora quando…» (`non-lavora`, default) / «Lavora solo quando…» (`lavora-solo`);
  - «Fasce»: pulsanti Mattina/Pomeriggio/Notte (multi);
  - «Giorni»: pulsanti Lunedì…Domenica (multi);
  - «Strutture»: pulsanti con le strutture del cliente (multi);
  - nota: `fa-solid fa-circle-info` «Le condizioni lasciate vuote valgono per tutte le fasce, i giorni o le strutture; quelle scelte devono valere insieme.»
- InputField «Motivo (facoltativo)», placeholder «Es. accordo di conciliazione, distanza da casa…».
- Anteprima: icona del tipo (sfondo primary 12% se obbligo, warning 14% se preferenza), frase in Poppins 15px 600 primary: eventuale nome della regola su misura (separato da un filetto verticale), poi la frase (§6.6) oppure in corsivo grigio «Completa la regola…» / «Scegli almeno una condizione…», poi l'etichetta «obbligo» o «preferenza». In modifica: «Annulla modifica» (secondario). Pulsante primario `fa-solid fa-plus` «Aggiungi regola» oppure `fa-solid fa-check` «Salva regola».

**Elenco**:
- Testa: «**{n}** regole · {m} attive» e SelectField (aria-label «Filtra per persona»): «Tutto il personale» + i 12 dipendenti.
- Una scheda per persona (senza filtro: solo chi ha almeno una regola; con filtro: quella persona anche senza regole): avatar con iniziali, **Nome Cognome**, icona e nome del reparto a destra. Senza regole: «Nessuna regola: Sibylla la considera disponibile su tutte le fasce e le strutture.»
- Riga regola: icona del tipo (26px), frase senza nome (per le su misura con nome: «{nome} · {frase}») + motivo in piccolo (TruncatedText), etichetta forza `fa-solid fa-lock` «Obbligo» / `fa-solid fa-heart` «Preferenza», ToggleSwitch attiva/disattiva, `fa-solid fa-pen` (Tooltip «Modifica», aria-label «Modifica regola»), `fa-solid fa-trash` (Tooltip «Elimina», aria-label «Elimina regola»). Disattivata: opacità 0.5. In modifica: sfondo `--color-primary-50`.
- Piede: «Chiudi» (primario).

## 5. Stati e interazioni

### 5.1 Stato iniziale

- Vista = quella salvata nello store (`vista`, default `settimana`), periodo che contiene **oggi**; se `focusLunedi` è valorizzato (arrivo da notifica) il periodo diventa quella settimana, la vista passa a Settimana e il focus si azzera.
- Struttura = struttura selezionata in alto; Reparto = «Tutti i reparti»; pennello = **Mattina**; Struttura del turno = struttura della barra; pagina 1.
- Nessun caricamento né errore: dati locali (store persistito). Col backend: skeleton sulla griglia durante il fetch e toast d'errore «Turni del personale» in caso di fallimento (proposto).

### 5.2 Filtri e periodo

- **Struttura**: cambia la struttura di riferimento della pagina: righe escluse, chip «in un'altra struttura», valutazione delle regole di struttura nelle caselle, suggerimento. Reimposta anche «Struttura del turno».
- **Reparto**: limita righe, nastri, pennelli, «Regole attive», riepilogo e Trimestre ai reparti scelti; riporta la paginazione a pagina 1.
- **Frecce**: Settimana ±7 giorni; Mese ±1 mese; Trimestre ±3 mesi (il riferimento diventa il 1° del mese). L'etichetta riparte con l'animazione `tpe-slide`.
- **VistaSwitch**: cambia vista mantenendo la data di riferimento (Mese = mese che la contiene; Trimestre = trimestre solare che la contiene: gen–mar, apr–giu, lug–set, ott–dic). La vista è salvata nello store.
- **Oggi**: riporta il riferimento a oggi.
- **Paginazione**: 10 persone per pagina, nell'ordine reparto (ordine di `REPARTI_HR`) → dipendenti del reparto (ordine per id). Una riga reparto compare solo se ha persone nella pagina; la copertura del reparto resta calcolata su **tutto** il suo personale. Con «Tutti i reparti» e i 12 dipendenti demo: pagina 1 = Front office (3), F&B (2), Housekeeping (2), Manutenzione (2), Cucina (1 di 2); pagina 2 = Cucina (1), Amministrazione (1). Nessuna paginazione in Trimestre.

### 5.3 Pennello (clic e trascinamento)

- **Inizio tratto** (`mousedown` col tasto sinistro su una casella persona): `preventDefault`, al `body` si aggiunge la classe `tpe-painting` (cursore crosshair, niente selezione del testo). Modo del tratto:
  - **togli** se il pennello è Riposo, oppure se la casella ha già la **stessa fascia** del pennello **nella stessa struttura** di «Struttura del turno» (stessa fascia in un'altra struttura = **sposta** nella struttura scelta);
  - altrimenti **dipingi**.
  - La prima casella viene subito elaborata.
- **Trascinamento**: ogni casella in cui si entra col mouse (`mouseenter`) durante il tratto viene elaborata con lo stesso modo.
- **Fine tratto**: `mouseup` ovunque nella finestra.
- **Modo togli**: se la casella ha un turno (qualsiasi fascia) lo toglie (con la struttura).
- **Modo dipingi**, nell'ordine:
  1. assenza che blocca il turno (§6.5) → avviso «{Nome} {Cognome} è in {tipo minuscolo} il {g mese}.» (es. «Sara Romano è in ferie il 9 dic.»), casella invariata;
  2. fascia non prevista dal reparto → avviso «{Reparto} non ha il turno di {fascia minuscola}: attivalo in «Orari per reparto».»;
  3. casella già con la stessa fascia nella struttura del turno → nulla;
  4. regole: valutate con struttura = «Struttura del turno» (o quella della barra se vuota) e contando il turno che si aggiunge nei turni della settimana. Se c'è un **obbligo** infranto → avviso «Regola: {frase}.», casella invariata;
  5. altrimenti assegna la fascia nella struttura del turno (sovrascrive un'eventuale altra fascia);
  6. per ogni **preferenza** infranta → avviso «Preferenza non rispettata: {frase}.»;
  7. riposo sotto le 11 h rispetto al turno del giorno prima → avviso «{Nome} {Cognome}: solo {ore} h di riposo dopo il turno di {fascia di ieri minuscola} del giorno prima.».
- Tutti gli avvisi sono `toast.warning` con titolo «Turni del personale». In un tratto ogni avviso esce **una sola volta** per chiave (assenza per persona+giorno, fascia per reparto, regola per regola+giorno, riposo per persona+giorno).
- Il pennello **non** blocca il superamento dei giorni di contratto: è solo segnalato in rosso nella colonna totale (Settimana).
- Le assenze in attesa non bloccano: il turno si assegna e il chip mostra l'outline tratteggiato.
- Ogni modifica «tocca» la settimana (§6.9): se era stata proposta da Sibylla diventa «modificata»; se era già stata inviata diventa **Da reinviare**.

### 5.4 Suggerimento di Sibylla

- Clic su «Suggerimento Sibylla»: calcola un suggerimento per **ogni settimana** che ha almeno un giorno nel periodo (Settimana 1, Mese 4–6, Trimestre 13–14), con le regole attive e la struttura della barra; apre la modale.
- «Annulla» o chiusura: nulla cambia.
- «Applica suggerimento»: per ogni settimana sostituisce le persone in servizio dei 7 giorni, ricalcola le fasce (§6.8) e marca la settimana `origine: 'sibylla'`, `modificata: false`, `daRipubblicare` = era già stata inviata. Toast di successo «Turni del personale»: «Turni della settimana {etichetta} proposti da Sibylla: rifiniscili col pennello.» (una settimana) oppure «{n} settimane proposte da Sibylla: rifiniscile col pennello.». Nessuna conferma aggiuntiva: l'avviso di sostituzione è dentro la modale.
- Le strutture dei turni (`sedi`) **non** vengono toccate dall'applicazione: i turni proposti valgono nella struttura abituale salvo voci di struttura già presenti per la stessa persona e giorno (comportamento attuale; il backend dovrebbe azzerarle, §7).

### 5.5 Invio

- **Pulsante della barra, vista Settimana** (o pulsante ✈ di una settimana in qualsiasi vista):
  - settimana Vuota → `toast.warning` «La settimana non ha turni da inviare.»;
  - altrimenti conferma: titolo «Invia il turno», testo «Il turno della settimana **{etichetta}** arriva subito ai dipendenti nel Centro notifiche e nell'App Op!, con mattine, pomeriggi e notti di ciascuno.», conferma «Invia ora», non distruttiva;
  - confermato: pubblicazione (§6.10) e toast di successo «Turno {etichetta} inviato a {n} dipendenti.».
  - In stato Inviata il pulsante della barra resta «Invia settimana» e reinvia (con la stessa conferma).
- **Pulsante della barra, viste Mese e Trimestre** («Invia bozze (n)»):
  - nessuna settimana in Bozza o Da reinviare → `toast.info` «Tutte le settimane del periodo sono già state inviate.»;
  - altrimenti conferma: titolo «Invia le settimane in bozza», testo «Invii ai dipendenti la settimana | le {n} settimane **{etichette separate da virgola}**? Ogni settimana arriva come turno a sé.», conferma «Invia»;
  - confermato: una pubblicazione per settimana; toast «{n} settimana inviata | settimane inviate a {max destinatari} dipendenti.».
- **Svuota la settimana** (🗑): conferma distruttiva, titolo «Svuota settimana», testo «Togli tutti i turni della settimana **{etichetta}**?» + (se Inviata o Da reinviare) « È già stata inviata: andrà inviata di nuovo.», conferma «Svuota». Confermato: 7 giorni vuoti, fasce e strutture rimosse, settimana `origine: 'manuale'`, `daRipubblicare` se era stata inviata. Nessun toast.

### 5.6 Imposta invio

Clic su «Imposta invio» → modale con bozza locale; l'anteprima si aggiorna dal vivo. «Salva» → salva `invio`, chiude, toast «Invio impostato: {giorno lungo minuscolo} alle {hh:mm}.». «Annulla»/Esc/backdrop → nessuna modifica. Il frontend **non esegue** l'invio automatico né il promemoria: li mostra soltanto; li deve eseguire il backend (§7).

### 5.7 Orari per reparto

Clic su «Orari per reparto» → modale con copia degli orari. Toggle e select aggiornano bozza, durata e nastro dal vivo. «Salva orari» → salva, chiude, toast «Orari dei turni aggiornati.». Nessuna validazione: inizio = fine vale 24 h; i turni assegnati conservano la fascia. Spegnere una fascia non toglie i turni già assegnati in quella fascia.

### 5.8 Regole del personale

- Aperture: pulsante della barra (nessun filtro, catalogo), «Gestisci regole» (idem), «Crea regola» (modalità su misura), pulsante ⚖ di una riga (filtro e «Chi» preimpostati su quella persona).
- Bozza iniziale: «Chi» = persona del focus o il primo dipendente; catalogo → `solo-fasce` `['M']` obbligo attiva; su misura → `personalizzata`, effetto `non-lavora`, condizioni vuote, obbligo attiva.
- Cambio modalità: la bozza si ricrea mantenendo id, persona, forza, attiva e motivo. Cambio tipo nel catalogo: si azzerano i valori e si mettono i default della tabella §4.16.
- **Aggiungi/Salva regola**: se incompleta (§6.6) → `toast.warning` «Completa la regola prima di salvarla.» (titolo «Regole del personale»); altrimenti salva (nuova in coda o sostituzione per id), toast di successo «Regola aggiunta: {frase con nome}.» oppure «Regola aggiornata.», bozza nuova per la stessa persona e modalità, fine modifica.
- **Modifica** (✎): carica la regola nel costruttore (stessa modalità, l'altra disabilitata).
- **Toggle attiva** nella riga: salva subito, senza toast.
- **Elimina** (🗑): conferma, titolo «Elimina regola», testo «Eliminare la regola «{frase con nome}»? Non entrerà più nella costruzione dei turni.», conferma «Elimina» (distruttiva); confermato → `toast.info` «Regola eliminata.» (titolo «Regole del personale»).
- Le regole agiscono subito su caselle, riepilogo, pennello e suggerimenti.

### 5.9 Trimestre

Clic su un giorno → riferimento = quel giorno e vista Settimana.

### 5.10 Stati vuoti

- Settimana senza turni: badge «Vuota», niente pulsanti ✈/🗑, caselle vuote; le sue fasce **non** contano come scoperte nel riepilogo.
- Nessuna regola attiva: piede «Regole del personale rispettate»; pannello «Regole attive» con solo titolo e azioni.

## 6. Dati e regole di business

Oggi tutto è **simulato nel frontend** (store `zustand` persistito in `localStorage`); il backend deve sostituire seed, occupazione, algoritmo, invio e notifiche con le stesse regole.

### 6.1 Entità (store `useTurniPersonaleStore`)

```ts
type Fascia = 'M' | 'P' | 'N'
type Assegnazioni = Record<string /* aaaa-mm-gg */, number[] /* id dipendenti in servizio */>
interface OrarioFascia { attiva: boolean; inizio: 'hh:mm'; fine: 'hh:mm' }      // fine ≤ inizio = scavalca la mezzanotte
type OrariReparto = Record<Fascia, OrarioFascia>
type OrariFasce = Record<Reparto, OrariReparto>

// Chiave di un turno: "aaaa-mm-gg|idDipendente"
fasce: Record<chiave, Fascia>          // assente con persona in servizio ⇒ 'M'
sedi:  Record<chiave, string>          // struttura scelta all'assegnazione; assente ⇒ struttura abituale

interface InvioTurni { giorno: 0..6 /* 0 = lunedì */; ora: 'hh:mm'; anticipo: 1 | 2; automatico: boolean; promemoria: boolean }

interface SettimanaTurni {             // chiave = lunedì aaaa-mm-gg
  origine: 'manuale' | 'sibylla'
  modificata?: boolean                 // ritoccata a mano dopo il suggerimento
  salvataAt?: ISO
  pubblicataAt?: ISO
  daRipubblicare?: boolean             // modificata dopo l'invio
}

interface PubblicazioneTurno {
  id: 'pt-<base36>-<rand4>'; lunedi; at: ISO
  assegnazioni: Assegnazioni           // fotografia dei 7 giorni
  fasce?: Record<chiave, Fascia>       // fasce dei 7 giorni
  destinatari: number                  // dipendenti distinti nella fotografia
}

interface RegolaTurno {
  id: string                           // 'rg-<base36>'
  dipendenteId: number
  tipo: 'solo-fasce' | 'mai-fasce' | 'mai-strutture' | 'solo-strutture' | 'giorni-liberi'
      | 'max-turni-settimana' | 'max-notti-consecutive' | 'non-con' | 'sempre-con' | 'personalizzata'
  fasce?: Fascia[]; strutture?: string[]; giorni?: number[] /* 0 = lun … 6 = dom */
  numero?: number; collegaId?: number
  titolo?: string                      // solo su misura
  effetto?: 'non-lavora' | 'lavora-solo' // solo su misura
  forza: 'obbligo' | 'preferenza'
  attiva: boolean
  nota?: string
}

type VistaTurni = 'settimana' | 'mese' | 'trimestre'
```

Stato salvato: `assegnazioni`, `fasce`, `sedi`, `orari`, `invio`, `vista`, `regole`, `settimane`, `pubblicazioni` (dalla più recente), `focusLunedi` (stato UI, non serve nel backend).

Turno calcolato di una persona in un giorno (`turnoDi`, usato anche dalle timbrature): `null` se non in servizio, altrimenti `{ fascia, inizio (minuti da mezzanotte), fine (minuti; la notte supera 1440), orario: OrarioFascia del reparto, sede?: string }`. Struttura del turno = `sede ?? sedeAbituale(id, strutture del cliente)`.

### 6.2 Costanti e formule

- `RIPOSO_MINIMO = 11` ore.
- `minuti('hh:mm') = h × 60 + m`.
- `oreFascia(o)`: `a = minuti(inizio)`, `b = minuti(fine)`; se `b ≤ a` → `b += 1440`; ore = `(b − a) / 60`.
- `fineAss(o)` = `b` come sopra (minuti dalla mezzanotte del giorno d'inizio).
- `riposoTra(ieri, oggi) = (1440 + minuti(oggi.inizio) − fineAss(ieri)) / 60` (ore tra la fine del turno di ieri e l'inizio di quello di oggi). Riposo corto se `< 11` (es. Notte FO 23–07 seguita da Mattina 07–15: `(1440 + 420 − 1860) / 60 = 0` h).
- Settimana = lunedì → domenica; `lunediDi(iso)` = lunedì della settimana che contiene la data.
- Ore del totale (Mese) = Σ `oreFascia` delle fasce dei turni della persona nel periodo.

### 6.3 Orari di default (`ORARI_DEFAULT`)

| Reparto | Mattina | Pomeriggio | Notte |
|---|---|---|---|
| Front office | 07:00–15:00 | 15:00–23:00 | 23:00–07:00 |
| F&B | 06:30–14:30 | 16:00–24:00 | 00:00–06:00 **spenta** |
| Housekeeping | 08:00–16:00 | 14:00–22:00 | 22:00–06:00 **spenta** |
| Manutenzione | 07:00–15:00 | 13:00–21:00 | 21:00–07:00 **spenta** |
| Cucina | 06:00–14:00 | 15:00–23:00 | 23:00–06:00 **spenta** |
| Amministrazione | 08:30–14:30 | 13:00–18:00 **spenta** | 22:00–06:00 **spenta** |

### 6.4 Contratti (giorni di servizio a settimana, `CONTRATTI_TURNO`)

| id | Dipendente | Reparto | Contratto | Giorni |
|---|---|---|---|---|
| 1 | Andrea Grimaudo | Front office | Full time | 5 |
| 2 | Giulia Conti | Front office | Full time | 5 |
| 3 | Marco Esposito | Cucina | Full time su 6 giorni | 6 |
| 4 | Sara Romano | Housekeeping | Part time 60% | 3 |
| 5 | Davide Marini | Front office | Part time 80% | 4 |
| 6 | Sergio Benvenuti | Manutenzione | Full time | 5 |
| 7 | Manuel Fantoni | Manutenzione | Part time 40% | 2 |
| 8 | Oscar Pettinari | Housekeeping | Full time | 5 |
| 9 | Luca Hambelli | Amministrazione | Full time | 5 |
| 10 | Elena Bianchi | F&B | Full time su 6 giorni | 6 |
| 11 | Chiara Ferri | F&B | A chiamata (3 giorni) | 3 |
| 12 | Paolo Greco | Cucina | Full time | 5 |

Fallback `{ tipo: 'Full time', giorni: 5 }`.

### 6.5 Occupazione, fabbisogno, assenze

- **Occupazione** (mock deterministico, %): `BASE_OCC = [62, 58, 61, 67, 83, 94, 76]` (lun→dom); `seed = (anno × 372 + meseIndice0 × 31 + giorno) × 9301 + 49297`; `rumore = ((seed mod 233280) / 233280) × 12 − 6`; `occ = clamp(round(BASE_OCC[wd] + rumore), 35, 99)`. Livello: `≥ 85` alto, `≥ 65` medio, altrimenti basso. Il backend la sostituisce con l'occupazione prevista reale della struttura.
- **Fabbisogno del reparto nel giorno** (`fabbisognoReparto`): Front office `occ ≥ 85 ? 3 : occ ≥ 60 ? 2 : 1`; Cucina `occ ≥ 80 ? 2 : 1`; Housekeeping `occ ≥ 85 ? 2 : 1`; Manutenzione `domenica ? 0 : 1`; Amministrazione `sabato/domenica ? 0 : 1`; F&B `occ ≥ 80 ? 2 : 1`.
- **Fabbisogno della fascia** (`fabbisognoFascia(rep, g, f)`): 0 se la fascia è spenta o il fabbisogno del giorno è 0; Notte → 1; Mattina → `max(1, ceil(base / 2))`; Pomeriggio → `max(1, floor(base / 2))`. (Es. base 3 → M 2, P 1, N 1; base 1 → M 1, P 1.)
- **Coperti** di una fascia = persone del reparto in servizio quel giorno con quella fascia.
- **Assenza del giorno** (`assenzaDi`) e **blocco** (`bloccaTurno`): come in `01-modello-dati-e-api.md` §3.13 (approvata, oppure in attesa se in stato «Da approvare»/«Al responsabile»; blocca solo se approvata e non Permesso né ROL < 8 h).

### 6.6 Regole del personale

**Frase** (`descriviRegola`; «{chi} » = «Nome Cognome » oppure vuoto nella versione senza nome; elenchi «a, b e c»; fasce in minuscolo «mattina/pomeriggio/notte»; giorni in minuscolo «lunedì…domenica»):

| tipo | Frase |
|---|---|
| `solo-fasce` | «{chi}lavora solo di {fasce}» |
| `mai-fasce` | «{chi}non lavora di {fasce}» |
| `mai-strutture` | «{chi}non può lavorare a {strutture}» |
| `solo-strutture` | «{chi}lavora solo a {strutture}» |
| `giorni-liberi` | «{chi}non lavora {giorni}» |
| `max-turni-settimana` | «{chi}fa al massimo {n} turni a settimana» |
| `max-notti-consecutive` | «{chi}fa al massimo {n} notte|notti di fila» |
| `non-con` | «{chi}non lavora nello stesso turno di {collega}» |
| `sempre-con` | «{chi}lavora sempre nello stesso turno di {collega}» |
| `personalizzata` | «{chi}non lavora|lavora solo» + le parti presenti tra «di {fasce}», «di {giorni}», «a {strutture}» (es. «Elena Bianchi non lavora di notte di sabato e domenica a Hotel Siracusa») |

**Completa** (salvabile): fasce/strutture/giorni non vuoti per i tipi relativi; `numero` > 0; `collegaId` presente e diverso da `dipendenteId`; su misura: almeno una condizione tra fasce, giorni, strutture.

**Violazione di un turno** (`violazioniRegole(regole, id, giorno, fascia, ctx)`), solo regole attive della persona; `wd` = 0 lun … 6 dom; `ctx.struttura` = struttura del turno valutato:
- `solo-fasce`: fascia ∉ fasce · `mai-fasce`: fascia ∈ fasce;
- `mai-strutture`: struttura nota ∧ ∈ strutture · `solo-strutture`: struttura nota ∧ elenco non vuoto ∧ ∉ strutture;
- `giorni-liberi`: wd ∈ giorni;
- `max-turni-settimana`: turni della persona nella settimana del giorno `> numero`;
- `max-notti-consecutive`: solo se fascia = N; `n` = 1 + notti consecutive prima e dopo; violata se `n > numero`;
- `non-con`: il collega ha la **stessa** fascia quel giorno · `sempre-con`: il collega è in servizio con una fascia **diversa**;
- `personalizzata` (se completa): `non-lavora` → violata se il turno rientra in **tutte** le condizioni non vuote (condizione strutture valutabile solo con struttura nota); `lavora-solo` → violata se il giorno non è tra i giorni scelti, o la fascia non è tra le fasce scelte, o (struttura nota) la struttura non è tra quelle scelte.

Ogni violazione porta la forza della regola: **obbligo** blocca pennello e algoritmo; **preferenza** si rispetta quando si può e altrimenti è segnalata.

**Esclusione da un giorno intero** (`bloccataNelGiorno`, usata dall'algoritmo; di default solo obblighi, con `conPreferenze` anche preferenze): `giorni-liberi` col giorno; `mai-strutture`/`solo-strutture` sulla struttura; su misura `lavora-solo` con giorno escluso o struttura esclusa; su misura `non-lavora` **senza fasce** che rientra in giorno/struttura.

**Esclusione dalla struttura** (`esclusaDallaStruttura`, solo obblighi): `mai-strutture` con la struttura; `solo-strutture` senza la struttura; su misura `lavora-solo` con strutture scelte che non la includono; su misura `non-lavora` con solo la condizione strutture che la include. Riga persona tratteggiata e «Non lavora in questa struttura».

Nella griglia le regole si valutano con la struttura della **barra**; il pennello le valuta con la «Struttura del turno».

### 6.7 Struttura del turno

- `sedi[chiave]` si scrive quando il pennello assegna (struttura del turno, o della barra se vuota) e si cancella quando il turno si toglie o si svuota la settimana.
- **Struttura abituale** (demo): indice `SEDE_DEMO = {4: 1, 7: 1, 10: 2}` nell'elenco delle strutture del cliente (modulo la lunghezza), tutti gli altri l'indice 0. Elenco vuoto → «». Il backend la sostituisce con la struttura di assegnazione del contratto/anagrafica.
- Chip «in un'altra struttura» = struttura del turno ≠ struttura della barra.

### 6.8 Algoritmo di Sibylla

**1) Chi è in servizio** (`suggerisciTurni(lunedi, richieste, regole, struttura)`), per settimana:
```
giorni = 7 giorni dal lunedì; perCarico = giorni per occupazione decrescente
per reparto in REPARTI_HR:
  staff = dipendenti del reparto NON esclusi dalla struttura (obblighi)
  residui[id] = min(contratto.giorni, min dei `numero` delle regole max-turni-settimana attive, 7)
  libero(id,g)     = nessuna assenza (anche in attesa) ∧ ¬bloccataNelGiorno(obblighi)
  preferisce(id,g) = ¬bloccataNelGiorno(con preferenze)
  1° giro, g in perCarico: serve = fabbisognoReparto(rep,g)
     finché serve > 0: candidati = staff con residui > 0, non già in g, liberi;
        ordinati: prima chi preferisce, poi residui decrescenti → assegna il primo; serve--
     se resta serve > 0 → scopertura { iso: g, reparto, mancano: serve }
  2° giro, per d in staff, g in perCarico: stop se residui ≤ 0;
     salta se già in g, non libero, non preferisce, o fabbisognoReparto(rep,g) = 0; altrimenti assegna
assegnazioni di ogni giorno ordinate per id
```
Risultato: `{ lunedi, assegnazioni, occupazioneMedia = round(Σocc/7), picco {iso, occ} (primo massimo), turni = Σ assegnati, fabbisognoTot = Σ fabbisogno(g) su tutti i reparti, assenzeConsiderate [{id, tipo, inAttesa, giorni}], scoperture, note }`.

Note (in quest'ordine):
- «Picco di occupazione {giorno lungo minuscolo} {g mese} ({occ}%): più personale su Front office, Cucina e Housekeeping.»
- per ogni assenza: in attesa «{Nome Cognome}: richiesta di {tipo minuscolo} ancora da approvare ({n} gg), lasciata libera per prudenza.»; approvata «{Nome Cognome} assente per {tipo minuscolo} ({n} gg): turni coperti dai colleghi del reparto.»
- per reparto con scoperture: «{Reparto}: manca 1 turno | mancano {tot} turni ({giorni brevi minuscoli, con « (n)» se mancano più di 1}). Valuta un extra o lo spostamento di un riposo.» (es. «Front office: mancano 3 turni (ven (2), sab).»).

**2) La fascia di ciascuno** (`distribuisciFasce(assegnazioni, giorni, orari, base, regole, struttura)`), giorno per giorno in ordine cronologico e reparto per reparto:
```
ok(id, f, conPreferenze) = riposo dal turno di ieri ≥ 11 h  ∧  nessuna violazione obbligo (o anche preferenza se conPreferenze)
per f in [N, P, M]:
  serve = fabbisognoFascia(rep, g, f)
  finché serve > 0: candidati = persone del reparto in servizio non ancora collocate con ok(id,f);
     ordinati: prima chi ok anche con le preferenze, poi chi ieri faceva la stessa fascia → assegna il primo
chi resta: prima fascia attiva (M, P, N) con ok(.., true), poi con ok(..), poi prima attiva, infine 'M'
```
«Ieri» si legge prima dalle fasce appena calcolate, poi da quelle esistenti (`base`), così la rotazione continua tra settimane.

### 6.9 Stato della settimana

- `statoSett(lunedi)`: se `pubblicataAt` → `daRipubblicare ? 'da-ripubblicare' : 'pubblicata'`; altrimenti nessun turno nei 7 giorni → `'vuota'`, se no `'bozza'`.
- **Tocco** (ogni modifica manuale `imposta`): `modificata = true` se `origine = 'sibylla'`; `daRipubblicare = true` se già pubblicata.
- **Svuota**: `{ origine: 'manuale', pubblicataAt invariato, daRipubblicare: !!pubblicataAt }`.
- **Applica suggerimento**: `{ ...precedente, origine: 'sibylla', modificata: false, daRipubblicare: !!pubblicataAt }`.
- **Pubblica**: `salvataAt = pubblicataAt = adesso`, `daRipubblicare = false`.

### 6.10 Pubblicazione e notifiche

- `pubblica(lunedi)` crea `PubblicazioneTurno` (fotografia dei 7 giorni + fasce di quei giorni, `destinatari` = id distinti) e la mette in testa. **Le strutture dei turni non sono nella fotografia** (oggi): vanno aggiunte nel backend.
- Centro notifiche (generate oggi dal frontend, testi e cadenze in `01-modello-dati-e-api.md` §3.13):
  - **«Suggerimento turni del personale»** all'HR secondo la cadenza di Configura notifiche: dettaglio con Settimana, Occupazione media, Picco, «Turni proposti {n} su {m} necessari», Assenze considerate, note; pulsanti `fa-light fa-calendar-week` «Apri Turni del personale» e `fa-light fa-wand-magic-sparkles` «Applica suggerimento». Se la settimana ha già turni, conferma «Applica suggerimento»: «La settimana **{etichetta}** ha già {n} turni: il suggerimento di Sibylla li sostituisce.» (conferma «Applica»); poi toast «Turno della settimana {etichetta} generato da Sibylla.» e apertura della pagina sulla settimana. (Oggi questo calcolo dalla notifica non passa regole né struttura: il backend deve usare le stesse regole del pulsante della pagina.)
  - **«Turno settimanale pubblicato»** ai dipendenti: «È disponibile il turno della settimana {etichetta}: scaricalo in PDF o visualizzalo online.»; dettaglio con Settimana, «Pubblicato il», «Dipendenti in turno»; pulsanti `fa-light fa-file-pdf` «Scarica PDF» (toast «Download del turno avviato.» / errore «Impossibile generare il PDF del turno.») e `fa-light fa-eye` «Visualizza turno».
- **Visualizza turno** (`TurnoSettimanale`, modale `xl` titolo «Turno della settimana {etichetta}»): `.sib-table` con colgroup 23% / 7 × 10% / 7%, intestazioni «Dipendente», «LUN» + «30 nov»…, «Giorni»; riga per reparto (sfondo `--color-bg`, Poppins 12px 700 primary); per persona e giorno: icona + nome della fascia nel colore della fascia (se la fotografia ha le fasce), altrimenti `fa-solid fa-check` (aria-label «In turno»); assenza approvata → tipo (arancio 12px 600); altrimenti «Riposo» (`--color-text-disabled`); colonna «Giorni» = turni della settimana. Contenitore con bordo, `max-height: 62vh`, scroll verticale, nessuno scroll orizzontale.
- **PDF** (`scaricaTurnoPdf`, jsPDF A4 orizzontale, margini 40pt): titolo «Turno del personale» (helvetica bold 20, `#204769`), a destra «Settimana {etichetta}» (oro `#A2864C`), sotto «{struttura · }Pubblicato il {gg/mm/aaaa} alle {hh:mm}» (`#64748B`), filetto oro 1.2pt; intestazione blu con «Dipendente», «LUN 30 nov»…, «Giorni»; per reparto una fascia `#E8EEF4`; celle «In turno» (blu, bold), tipo dell'assenza approvata (`#B7791F`), «Riposo» (grigio); totale giorni; logo in basso a destra; file `turno_{lunedi}.pdf`. Il PDF oggi **non** riporta fascia né struttura: nel backend va allineato alla vista digitale.

### 6.11 Dati demo (seed, ricreato a ogni migrazione)

- Tre settimane: **precedente**, **corrente**, **successiva**. Per ciascuna `suggerisciTurni` con `REGOLE_SEED` (senza struttura) e `distribuisciFasce` a catena su `ORARI_DEFAULT`. `sedi` vuoto.
- `settimane`: precedente `{ origine: 'sibylla', salvataAt: lunedì−3 g 17:20, pubblicataAt: lunedì−3 g 17:30 }`; corrente `{ origine: 'sibylla', modificata: true, salvataAt: lunedì−4 g 16:50, pubblicataAt: lunedì−4 g 17:00 }`; successiva `{ origine: 'sibylla', salvataAt: lunedì corrente−1 g 11:10 }` (bozza).
- `pubblicazioni`: due, `pt-seed-{lunedi}` per la precedente e la corrente, `at = lunedì−4 g 17:00`, la corrente per prima.
- `invio = { giorno: 3 (giovedì), ora: '17:00', anticipo: 1, automatico: true, promemoria: true }`; `vista = 'settimana'`; `orari = ORARI_DEFAULT`.
- `REGOLE_SEED` (tutte attive):

| id | Persona | Regola | Forza | Motivo |
|---|---|---|---|---|
| rg-1 | Chiara Ferri (11) | lavora solo di mattina | obbligo | «Accordo di conciliazione: figli piccoli» |
| rg-2 | Davide Marini (5) | non può lavorare a Hotel Siracusa | obbligo | «Distanza da casa» |
| rg-3 | Andrea Grimaudo (1) | al massimo 2 notti di fila | obbligo | — |
| rg-4 | Sara Romano (4) | non lavora domenica | preferenza | — |
| rg-5 | Marco Esposito (3) | non nello stesso turno di Paolo Greco (12) | preferenza | «Coprono la stessa postazione» |
| rg-6 | Giulia Conti (2) | non lavora di notte | obbligo | — |

- **Persistenza**: chiave `localStorage` `sibylla.turni-personale`, **versione 3**; la migrazione da versioni precedenti scarta lo stato e rigenera il seed. Altre chiavi coinvolte: preferenze notifiche (`turniPersonale`, `turniCadenza`) e `sibylla.regole-timbratura` (v1) per le timbrature.

### 6.12 Timbrature confrontate col turno

Ogni giornata di timbratura si confronta col turno pianificato qui (`turnoDi` + `strutturaTurno`, solo nelle settimane con turni pianificati): entrata fuori dall'orario della fascia, timbratura in una struttura diversa da quella del turno, timbratura senza turno (riposo, ferie, malattia), turno iniziato senza entrata. Ne nascono il messaggio al dipendente nell'App Op! e la notifica all'ufficio del personale (con pulsante «Apri Turni del personale»). Logica in `src/modules/hr/_presenze/coerenzaTurni.ts` e regole in «Regole di timbratura»: tutto descritto nella scheda `07-timbrature.md`. Conseguenza per questa pagina: **fascia, orari del reparto e struttura del turno sono dati di riferimento** per le presenze e il backend deve esporli (§7).

## 7. Backend da realizzare

Percorsi «proposti», da allineare alle convenzioni di `01-modello-dati-e-api.md` §5 (sostituiscono quelli della vecchia §5.9 basati sulle sole assegnazioni). Tutto per **struttura del cliente** dove indicato; orari, invio e regole oggi sono unici per cliente.

| Metodo | Percorso | Descrizione |
|---|---|---|
| GET | `/Sibylla/hr/turni?dal=&al=&reparto=` | Turni del periodo + stato delle settimane + dati di contesto |
| PATCH | `/Sibylla/hr/turni` | Applica un **tratto di pennello** (lista di operazioni), transazionale |
| POST | `/Sibylla/hr/turni/settimane/{lunedi}/svuota` | Svuota la settimana |
| POST | `/Sibylla/hr/turni/suggerimento` | Calcola i suggerimenti (non salva) |
| POST | `/Sibylla/hr/turni/suggerimento/applica` | Calcola e applica |
| POST | `/Sibylla/hr/turni/settimane/{lunedi}/pubblica` | Pubblica una settimana |
| POST | `/Sibylla/hr/turni/pubblica` | Pubblica più settimane (`{ settimane: [lunedi…] }`) |
| GET | `/Sibylla/hr/turni/pubblicazioni` · `/{id}` · `/{id}/pdf` | Storico, dettaglio, PDF |
| GET/PUT | `/Sibylla/hr/turni/orari` | `OrariFasce` |
| GET/PUT | `/Sibylla/hr/turni/invio` | `InvioTurni` |
| GET/POST | `/Sibylla/hr/turni/regole` | Elenco / crea |
| PUT/DELETE | `/Sibylla/hr/turni/regole/{id}` | Modifica (anche solo `attiva`) / elimina |
| GET | `/Sibylla/hr/turni/dipendenti/{id}/{data}` | Turno del giorno (`TurnoDelGiorno` + `struttura`) per le timbrature |

**GET turni** — risposta:
```json
{
  "dal": "2026-11-30", "al": "2026-12-06",
  "turni": [
    { "data": "2026-11-30", "dipendenteId": 1, "fascia": "M", "struttura": "Hotel Siracusa", "strutturaEsplicita": false }
  ],
  "settimane": { "2026-11-30": { "origine": "sibylla", "modificata": true, "salvataAt": "2026-11-26T16:50:00Z", "pubblicataAt": "2026-11-26T17:00:00Z", "daRipubblicare": false } },
  "occupazione": { "2026-11-30": 62 },
  "fabbisogno": { "2026-11-30": { "Front office": { "M": 1, "P": 1, "N": 1 } } },
  "assenze": { "2026-11-30": { "4": { "tipo": "Ferie", "inAttesa": false, "ore": null } } },
  "struttureAbituali": { "1": "Hotel Siracusa", "4": "Hotel Noto" }
}
```

**PATCH turni** (un tratto) — request:
```json
{ "operazioni": [
  { "data": "2026-12-01", "dipendenteId": 2, "fascia": "P", "struttura": "Hotel Noto" },
  { "data": "2026-12-02", "dipendenteId": 2, "fascia": null }
] }
```
Il server ripete i controlli del §5.3 per ogni operazione con `fascia ≠ null`: 409 `DIPENDENTE_ASSENTE`, 409 `FASCIA_NON_PREVISTA`, 409 `REGOLA_OBBLIGO` (`{ regolaId, testo }`); le operazioni respinte non bloccano le altre. Risposta: `{ "applicate": [...], "respinte": [{ "data", "dipendenteId", "codice", "messaggio" }], "avvisi": [{ "tipo": "preferenza"|"riposo", "messaggio" }], "settimane": { ... } }` con i testi esatti del §5.3. Effetti: tocco della settimana (§6.9).

**POST suggerimento** — request `{ "settimane": ["2026-12-07"], "struttura": "Hotel Siracusa" }` → `SuggerimentoTurni[]` (forma in §6.8). **Applica** con la stessa request: sostituisce i 7 giorni, ricalcola le fasce, **azzera le strutture esplicite** di quei giorni, aggiorna le settimane; risposta come GET turni.

**POST pubblica** — 409 `SETTIMANA_VUOTA` («La settimana non ha turni da inviare.»). Crea `PubblicazioneTurno` **con fasce e strutture** e notifica ogni destinatario (Centro notifiche + App Op!) con «Turno settimanale pubblicato». Risposta `{ "id": "pt-…", "lunedi", "at", "destinatari": 9 }`. Transazionale per settimana.

**PUT invio** — `{ "giorno": 3, "ora": "17:00", "anticipo": 1, "automatico": true, "promemoria": true }`; 422 se `giorno ∉ 0..6`, `anticipo ∉ {1,2}`, ora fuori `06:00–21:30` a passi di 30'.

**Regole** — body `RegolaTurno` senza `id` (POST) o completo (PUT); 422 `REGOLA_INCOMPLETA` («Completa la regola prima di salvarla.») con le condizioni del §6.6.

**Job**:
- **Invio automatico**: se `automatico`, ogni settimana al `giorno`/`ora` pubblica la settimana `lunediDi(adesso) + 7 × anticipo` se non è vuota (anche se è in bozza o da reinviare).
- **Promemoria**: se `promemoria`, il giorno prima alla stessa ora notifica all'ufficio del personale se quella settimana è ancora in bozza (o da reinviare).
- **Suggerimento**: alle 08:00 secondo `turniCadenza` (se `turniPersonale`), suggerimento per la settimana successiva **con regole e struttura** e notifica all'HR.
- Cambio orari: le settimane pubblicate interessate passano a «Da reinviare» (proposto: oggi il frontend lo dice solo nella nota).
- Le presenze/timbrature leggono turno, orari e struttura per il confronto (scheda 07).

## 8. Stile

Token: `$white` = `var(--color-surface)` (`#FFFFFF`), `$border` = `--color-border` (`#CFD4DA`), `$primary` = `--color-primary` (`#204769`), `$text-active` `#4A4D53`, `$text-inactive` `#6E7175`, `--color-bg` `#F8FCFF`, `--color-primary-50` `#f2f5f6`, `--color-primary-100` `#e6eaee`, `--color-primary-300` `#b3c1cc`, `--color-primary-700` `#43617c`, `--color-success` `#007035`, `--color-warning` `#F57D03`, `--color-error` `#FF616E`, `--color-focus-ring` `rgba(92,156,212,.25)`. `$motion-fast` 150ms, `$motion-base` 200ms, `$motion-ease` `cubic-bezier(0.4, 0, 0.2, 1)`.

**Colori delle fasce** (variabile `--f` impostata dalle classi `--M`/`--P`/`--N`): Mattina `--chart-5` `#1E9E95` (verde acqua), Pomeriggio `--chart-2` `#C4661F` (terracotta), Notte `--chart-7` `#5B43A0` (viola).

**Colori dei reparti** (`--rep` da `.tpe-rep--{indice in REPARTI_HR}`), scelti diversi da quelli delle fasce: 0 Front office `--chart-1` `#2E6DA4`; 1 F&B `--chart-3` `#A8407F`; 2 Housekeeping `--chart-8` `#2E7D3A`; 3 Manutenzione `--chart-4` `#A8862F`; 4 Cucina `--chart-6` `#C43D34`; 5 Amministrazione `--color-primary`.

| Classe | Valori |
|---|---|
| `.tpe-f` | inline-flex, `gap: 5px`, colore `var(--f)`, peso 600, nowrap; icona 12px |
| `.tpe__period-label` | Poppins 12px 600 primary |
| `.tpe__nav-btn` | 30×30, bordo 1px, radius 8px, sfondo `$white`, colore primary; hover sfondo `--color-primary-50`; active `scale(0.94)`; transizione background/transform 150ms |
| `.tpe__period-txt` | min-width 190px, Poppins 15px 700 primary, centrato |
| `.tpe-brush` | flex, `gap: 10px`, `padding: 10px 12px`, bordo 1px, radius 10px, sfondo `$white`, `--f` default `$text-inactive` (gomma `$text-active`); `::before` velo `var(--f)` opacità 0 → 0.07 se `--on`; hover bordo `var(--f)` + `translateY(-1px)`; `--on`: bordo `var(--f)`, `box-shadow: 0 0 0 1px var(--f), 0 8px 18px color-mix(in srgb, var(--f) 22%, transparent)`, icona piena `var(--f)` testo bianco `rotate(-8deg) scale(1.05)`; `--off` opacità 0.5. Transizioni: border-color 150ms, box-shadow e transform 200ms ease |
| `.tpe-brush__ico` | 34×34, radius 10px, sfondo `var(--f)` al 14%, colore `var(--f)`, 15px |
| `.tpe-brush__nome` / `__ore` / `__key` | Poppins 13px 700 `$text-active` / 11px `$text-inactive` ellipsis / assoluto top 6px right 8px, Poppins 11px 700 `var(--f)` opacità 0.5 |
| `.tpe-fasce__sede-txt`, `__hint` | 12px `$text-inactive`, icona primary, `gap: 8px` |
| `.tpe-fasce__regole-t` | Poppins 12px 600 primary |
| `.tpe-fasce__regola` | 12px `$text-active`, icona 10px (obbligo primary, preferenza warning) |
| `.tpe-fasce__regole-all`, `.tpe-day__edit` | link-pulsanti: senza bordo/sfondo, primary, Open Sans 12px 600, hover sottolineato |
| `.tpe-day__title` | Poppins 12px 600 primary |
| `.tpe-day__rep` | 12px `$text-active`, icona 11px primary larga 14px |
| `.tpe-rib` | alto 16px, radius 4px, sfondo `repeating-linear-gradient(90deg, var(--color-border) 0 1px, transparent 1px calc(100% / 24)), var(--color-bg)`; segmento assoluto `left: da/24`, `width: (a−da)/24`, radius 4px, sfondo `var(--f)`; lettera bianca Poppins 10px 700 |
| `.tpe-day__scale` | alto 12px, 10px `$text-inactive`, etichette centrate sulla posizione |
| `.tpe-invio` | bordo `1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border))`, bordo sinistro `3px solid var(--color-primary)` (`--off`: `--color-text-inactive`), radius 10px, sfondo `$white`; icona 30×30 tonda sfondo primary 10%; `strong` primary |
| `.tpe-invio__btn` | alto 30px, `padding: 0 12px`, bordo 1px, radius 8px, primary, Open Sans 12px 600; hover bordo primary |
| `.tpe-st` | 11px 600 nowrap, `gap: 5px`, colori §4.8 |
| `.tpe-cal__foot` | colore `$text-active`, `strong` primary; `__alert` 600 (ok success, ko error, warn warning); `__legend` 12px `$text-inactive` |
| `.tpe-grid th, td` | `border-bottom: 1px solid $border` |
| `.tpe-grid__week-act` | 22×22, radius 6px, trasparente, primary 11px; hover `--color-primary-50` |
| `.tpe-grid__days th` | `padding: 6px 2px`, sfondo `$white`, peso 400 |
| `.tpe-grid__dip-h`, `__tot-h` | Poppins 12px 600 `$text-inactive`; «Personale» `padding-left: 14px`, «Giorni/Ore» centrato |
| `.tpe-grid__wd` / `__dn` | 10px 600 `$text-inactive` / Poppins 13px 700 `$text-active` (Mese 12px); oggi primary; festività `--color-error` |
| `.tpe-grid__occ` | 70% × 3px, radius 2px, `linear-gradient(90deg, var(--occ-c) var(--occ), var(--color-border) var(--occ))` |
| `.tpe-grid__we` / `__today` | sfondo `color-mix(in srgb, var(--color-bg) 70%, transparent)` / `color-mix(in srgb, var(--color-primary) 6%, transparent)`; giorno di oggi in testata `box-shadow: inset 0 -2px 0 var(--color-primary)` |
| `.tpe-grid__group th, td` | `padding: 6px 2px` (th `padding-left: 14px`), sfondo `color-mix(in srgb, var(--rep) 13%, $white)`, `border-top: 2px solid var(--rep)`; th `box-shadow: inset 4px 0 0 var(--rep)`; nome Poppins 13px 700 colore `var(--rep)`; orari 10px, `gap: 2px 10px` |
| `.tpe-grid__row` | sfondo `color-mix(in srgb, var(--rep) 4%, $white)`; colonna persona `box-shadow: inset 4px 0 0 var(--rep)`; hover celle `color-mix(in srgb, var(--color-primary) 3%, transparent)` |
| `.tpe-grid__dip` | `padding: 6px 8px 6px 14px`, flex `gap: 10px`; avatar 28px tondo, sfondo primary 12%, primary, Poppins 11px 700; nome 600 `$text-active`; sotto 11px `$text-inactive` |
| `.tpe-grid__rules` | `margin-left: auto`, `padding: 2px 4px`, radius 6px, primary Open Sans 11px 700; hover `--color-primary-50` |
| `.tpe-grid__tot` | centrato, 600 `$text-active`, cifre tabellari; `--over` `--color-error` |
| `.tpe-cell` | alta 44px, `padding: 3px`, cursore crosshair, `user-select: none`; hover anteprima `--hover-{F}:hover::after`: contenuto la lettera, `inset: 4px`, bordo `1.5px dashed` colore fascia, radius 7px, Poppins 11px 700 colore fascia, opacità 0.7 |
| `.tpe-cell--abs` | cursore not-allowed, `repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--color-text-inactive) 12%, transparent) 5px 6px)` |
| `.tpe-chip` | flex colonna centrata, radius 7px, `border-left: 3px solid var(--f)`, sfondo `color-mix(in srgb, var(--f) 15%, $white)`, testo `color-mix(in srgb, var(--f) 80%, #000)`, `line-height: 1.15`; icona assoluta top 4px left 6px 10px opacità 0.8; `__l` Poppins 11px 700; `__h` 10px ellipsis opacità 0.85 `padding: 0 4px` |
| `.tpe-chip--N` | sfondo `color-mix(in srgb, var(--f) 80%, #000)`, testo bianco |
| `.tpe-chip--altrove` | `repeating-linear-gradient(135deg, color-mix(in srgb, var(--f) 15%, $white) 0 5px, $white 5px 9px)`; Notte: `color-mix(var(--f) 80%, #000) 0 5px, color-mix(var(--f) 60%, #000) 5px 9px`; icona hotel in basso a destra (bottom 3px right 4px, 9px) |
| `.tpe-chip--warn` / `--pref` / `--attesa` | `box-shadow: inset 0 0 0 1.5px var(--color-error)` / idem con `--color-warning` (prevale su warn, dichiarata dopo; icona warning) / `outline: 1.5px dashed var(--color-warning); outline-offset: -2px`; icona `__warn` in alto a destra (top 3px right 4px) rossa 10px |
| `.tpe-abs` | centrato, `$text-inactive` 11px 600 (Mese 9px); `--attesa` warning corsivo; `--leg` inline, `padding: 0 4px`, bordo 1px dashed, radius 4px |
| `.tpe-cov__f` | flex 1, max 34px, alto 16px, radius 4px, sfondo `var(--f)` 22%, testo `color-mix(var(--f) 75%, #000)` 10px 700; `--sotto` trasparente con `inset 0 0 0 1.5px var(--color-error)`, testo error; `--zero` opacità 0.35; `--mini` alto 6px radius 2px, sotto pieno error |
| `.tpe-grid__row--esclusa` | nome e avatar opacità 0.5; sottotitolo error; celle not-allowed con `repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--color-error) 8%, transparent) 5px 6px)`; niente anteprima hover |
| `.tpe-grid--mese` | chip senza bordo sinistro, radius 4px; celle 32px `padding: 2px 1px`; sottotitolo persona nascosto |
| `.tpe-q__title` | Poppins 15px 700 primary, anno 500 `$text-inactive`, `margin: 0 0 8px` |
| `.tpe-q__wd` | 10px 600 `$text-inactive` centrato |
| `.tpe-q__day` | alto 48px, `padding: 5px 5px 6px`, bordo 1px, radius 8px, `$white`; hover `translateY(-2px)`, bordo primary, `$shadow-md`; `--we` `--color-bg`; `--today` bordo primary + `inset 0 0 0 1px`; `--sotto` bordo `color-mix(in srgb, var(--color-error) 55%, var(--color-border))`; numero Poppins 12px 700 |
| `.tpe-q__bar` | alta 4px, radius 2px, sfondo `var(--f)` 18%, riempimento `var(--f)` largo `--p` |
| `.tpe-sug__track` | alta 8px, radius 4px, sfondo `--color-bg`; riempimento `linear-gradient(90deg, var(--color-primary-300), var(--color-primary))` |
| `.tpe-sug__actions` | flex a destra, `gap: 10px`, `margin-top: 4px` (usata da tutte le modali della pagina) |
| `.tpe-ora__sel .sib-select` | `padding-left: 8px; padding-right: 20px; background-position: right 4px center; font-size: 12px` (due classi per battere `.sib-select`) |
| `.tpe-inv__day` | alto 40px, bordo 1px, radius 8px, Poppins 13px 600; `--on` sfondo e bordo primary, testo bianco, `translateY(-2px)` |
| `.tpe-inv__preview` | `padding: 10px 12px`, radius 8px, sfondo `--color-bg`, `strong` primary |
| `.tpe-reg__builder` | `padding: 14px`, bordo 1px, radius 12px, gradiente come `.tpe-fasce` (fino al 60%); `--edit` bordo primary + `0 0 0 3px var(--color-focus-ring)` |
| `.tpe-reg__mode-btn` | alto 30px, `padding: 0 12px`, bordo 1px, radius 8px, Open Sans 13px 600; `--on` sfondo primary testo bianco; disabled opacità 0.45 |
| `.tpe-reg__opt` | alto 34px, `padding: 0 14px`, bordo 1px, radius 8px, 13px; `--on` sfondo/bordo `var(--f)` (primary per giorni/strutture, colore fascia per le fasce), testo bianco, `translateY(-1px)` |
| `.tpe-reg__ico` | 32×32 (in elenco 26×26), radius 9px; obbligo sfondo primary 12%; preferenza warning 14% |
| `.tpe-reg__forza` | Open Sans 12px 600; obbligo primary, preferenza warning |
| `.tpe-reg__list` | max-height 360px, scroll verticale; scheda persona `padding: 10px 12px`, bordo 1px, radius 10px; righe separate da filetto tratteggiato |
| `body.tpe-painting` | `cursor: crosshair; user-select: none` |

**Tema scuro**: nessuna regola dedicata; i token cambiano da soli (vedi `00-fondamenta.md` §2.8). Restano fissi il bianco del testo sui segmenti/chip Notte e i mix con `#000` dei testi dei chip.

## 9. Responsività

Container query sul root (`container-name: turni`):

- **≤ 1180px**: `.tpe-fasce` a una colonna (pennelli sopra, giornata sotto); colonna persona 180px (Mese 150px, avatar nascosto in Mese); riga orario/struttura del chip nascosta (`.tpe-chip__h`); `gap` del Trimestre 12px. Questa soglia scatta sul laptop 1366 con sidebar aperta.
- **≤ 900px**: costruttore regole, elenco regole e condizioni a una colonna; pennelli 2 × 2; Trimestre a una colonna.

Vincoli: **nessuno scroll orizzontale** nel calendario (`table-layout: fixed`, `width: 100%`, giorni in parti uguali, testi con ellipsis/TruncatedText e tooltip); in Mese (fino a 31 colonne) restano solo lettere e sigle. A 1920px la griglia si allarga e mostra le righe orario/struttura dei chip. La barra filtri va a capo (`flex-wrap`). La modale Orari usa `.sib-table` a colonne fisse.

## 10. Effetti e animazioni

- `tpe-in` (opacity 0 + `translateY(8px)` → 0): calendario 0.35s; righe del nastro 0.35s con ritardo `i × 40ms`; regole attive 0.3s con ritardo `i × 50ms`; mesi del Trimestre 0.4s con ritardo `i × 80ms`; settimane del suggerimento 0.3s ritardo `i × 35ms`; schede persona delle regole 0.3s ritardo `i × 30ms`. Easing `$motion-ease`, `both`.
- `tpe-slide` (opacity 0 + `translateX(10px)`): etichetta del periodo 0.3s (ripartenza a ogni cambio), pannello «Crea regola» e frase di anteprima 0.25s (ripartenza a ogni modifica della bozza).
- `tpe-grow` (`scaleX(0)` da sinistra): segmenti del nastro 0.5s, barre del Trimestre e del suggerimento 0.6s.
- `tpe-pop` (opacity 0 + `scale(0.7)`): chip del turno 0.25s, ripartenza quando cambia la fascia.
- `tpe-fly`: icona della barra invio, 3.2s infinito (fermo a 0, a 88% `translate(3px, -3px)`); ferma con invio automatico spento.
- Il calendario si rimonta a ogni cambio di vista (rianimazione d'ingresso).
- Hover: pennelli (`translateY(-1px)`), giorni del Trimestre (`translateY(-2px)` + ombra), giorni dell'invio, pulsanti di modalità e opzioni delle regole.
- `prefers-reduced-motion: reduce`: `animation: none !important; transition: none !important` su tutti i discendenti di `.tpe` (anche `::before`).

## 11. Accessibilità

- Pennelli: `role="radiogroup"` aria-label «Pennello», pulsanti `role="radio"` con `aria-checked`. Giorno di invio: `role="radiogroup"` «Giorno di invio». VistaSwitch: radiogroup «Ampiezza del calendario». Modalità regole: `role="tablist"` «Nuova regola» con `role="tab"`/`aria-selected`.
- Opzioni a pulsante delle regole (fasce, giorni, strutture): `aria-pressed`.
- Pannello fasce: `section` con aria-label «Turni di mattina, pomeriggio e notte».
- `th scope="rowgroup"` per i reparti, `th scope="row"` per le persone.
- aria-label: «Periodo precedente», «Periodo successivo», «Invia la settimana», «Svuota la settimana», «Regole di {Nome Cognome}», «Turno a {struttura}», «In turno», «Modifica regola», «Elimina regola», «Filtra per persona», «{Reparto} {Fascia} inizio/fine». Icone decorative `aria-hidden="true"`; la scala delle ore è `aria-hidden`.
- Tastiera: tutti i pulsanti sono `button` (Tab/Invio/Spazio); le modali si chiudono con Esc. Il **pennello sulle caselle è solo mouse** (non ci sono scorciatoie M/P/N né pittura da tastiera): limite noto.

## 12. Criteri di accettazione

1. Il PageHead mostra «Turni del personale» e il sottotitolo esatto del §4.1; a destra il VistaSwitch Settimana/Mese/Trimestre con gli hint e «Piano ferie», che apre `hr-piano-ferie`.
2. In vista Settimana la griglia ha 7 colonne giorno con «LUN»…«DOM» e «30 nov», la barretta dell'occupazione colorata per livello, e la colonna «Giorni»; in Mese tutte le colonne del mese con l'iniziale del giorno e la colonna «Ore»; in Trimestre tre mesi a calendario senza paginazione.
3. Le frecce spostano di una settimana, un mese o un trimestre; «Oggi» compare solo se oggi non è nel periodo; l'etichetta segue i formati «7 – 13 dic 2026», «Dicembre 2026», «Ottobre – Dicembre 2026».
4. Con pennello Mattina, clic su una casella vuota di Andrea Grimaudo crea il chip «Mattina» «07–15 · {struttura}» nel colore `#1E9E95`; ricliccandolo (stessa struttura) il chip sparisce; trascinando su più caselle le dipinge tutte; il pennello «Riposo» le toglie.
5. Cambiata «Struttura del turno», ripassando un turno con la stessa fascia lo sposta nella nuova struttura: il chip mostra il nuovo hotel e, se diverso da quello della barra, è tratteggiato (in Mese con l'icona hotel).
6. Dipingere su un dipendente in ferie approvate mostra un solo toast «{Nome} è in ferie il {g mese}.» per persona e giorno nello stesso tratto e non crea il turno; un permesso o un ROL di meno di 8 ore non blocca.
7. Il pennello Notte su un dipendente di Housekeeping dà «Housekeeping non ha il turno di notte: attivalo in «Orari per reparto».»; il pennello Notte risulta «Non prevista» se il filtro Reparto mostra solo reparti senza notte.
8. Con le regole demo, dipingere la Notte su Giulia Conti mostra «Regola: Giulia Conti non lavora di notte.» e non crea il turno; dipingere Sara Romano di domenica crea il turno con il toast «Preferenza non rispettata: Sara Romano non lavora domenica.» e il chip col contorno arancio e l'icona `fa-scale-unbalanced`.
9. Una Mattina dopo una Notte del Front office mostra «… solo 0 h di riposo dopo il turno di notte del giorno prima.», il chip col contorno rosso e il piede «1 riposi sotto le 11 h».
10. La riga reparto mostra «M 07–15 P 15–23 N 23–07» per il Front office e una tacca «coperti/fabbisogno» per fascia; una fascia sotto il fabbisogno ha il contorno rosso; le settimane vuote non contano nelle «fasce sotto il fabbisogno».
11. La colonna «Giorni» mostra «turni/giorni contratto» e diventa rossa quando si supera il contratto (es. «4/3» per Sara Romano).
12. «Suggerimento Sibylla» in vista Mese apre la modale con una riga per ogni settimana del mese, il totale «{n} turni proposti su {m} giornate di fabbisogno», al massimo 6 note, e l'avviso di sostituzione se il mese ha già turni; «Applica suggerimento» compila tutte le settimane, assegna le fasce rispettando 11 h di riposo e gli obblighi (nessuna notte a Giulia Conti, solo mattine a Chiara Ferri) e mostra «{n} settimane proposte da Sibylla: rifiniscile col pennello.».
13. Modificare una settimana «Inviata» la porta a «Da reinviare» (icona `fa-rotate`, arancio) e il pulsante della barra diventa «Invia di nuovo»; inviando, la conferma «Invia il turno» / «Invia ora» porta a «Inviata» con tooltip «Inviata il gg/mm hh:mm» e il toast «Turno {etichetta} inviato a {n} dipendenti.».
14. Inviare una settimana vuota dà «La settimana non ha turni da inviare.»; in vista Mese senza bozze «Invia bozze» dà «Tutte le settimane del periodo sono già state inviate.».
15. «Svuota la settimana» chiede conferma distruttiva «Svuota settimana» (con «È già stata inviata: andrà inviata di nuovo.» se inviata) e poi lascia la settimana «Vuota» o «Da reinviare».
16. «Imposta invio»: scelto Venerdì 18:00, «Fra due settimane», l'anteprima e poi la barra mostrano il venerdì successivo alle 18:00 e la settimana di due settimane dopo; con «Invio automatico» spento la barra dice «Invio automatico disattivato: …» e il bordo sinistro diventa grigio; salvando compare «Invio impostato: venerdì alle 18:00.».
17. «Orari per reparto»: spenta la Mattina di Manutenzione, la riga reparto e il nastro non la mostrano più e il pennello Mattina su Manutenzione viene rifiutato; la durata mostra «8 h» o «Non prevista»; salvando compare «Orari dei turni aggiornati.».
18. «Crea regola» con effetto «Non lavora quando…», giorni Sabato e Domenica e nome «Weekend libero» per Elena Bianchi mostra in anteprima «Weekend libero», un filetto verticale, «Elena Bianchi non lavora di sabato e domenica» e l'etichetta «obbligo»; salvata, impedisce col pennello i turni di sabato e domenica e Sibylla non la mette in servizio in quei giorni; senza condizioni il salvataggio dà «Completa la regola prima di salvarla.».
19. Una regola obbligo «Non lavora in certe strutture» sulla struttura della barra rende la riga della persona tratteggiata con «Non lavora in questa struttura» e la esclude dai suggerimenti per quella struttura.
20. L'elimina regola chiede «Elimina regola» con il testo esatto e poi mostra «Regola eliminata.»; il toggle attiva/disattiva aggiorna subito il contatore «Regole del personale ({n})».
21. Con «Tutti i reparti» la griglia mostra 10 persone e la paginazione centrata con 2 pagine; cambiando reparto si torna a pagina 1; l'intestazione dei giorni resta visibile scorrendo la pagina.
22. A 1366px con sidebar aperta (container ≤ 1180px) il pannello fasce va su una colonna, la colonna persona è larga 180px, la riga orario dei chip è nascosta e non compare alcuno scroll orizzontale; in Mese non c'è scroll orizzontale neanche con 31 giorni.
23. Con `prefers-reduced-motion` nessuna animazione d'ingresso, di pop o di volo è visibile.
24. Il dipendente riceve «Turno settimanale pubblicato»; «Visualizza turno» mostra per ogni giorno la fascia con icona e colore (Mattina/Pomeriggio/Notte), il tipo d'assenza o «Riposo»; «Scarica PDF» scarica `turno_{lunedi}.pdf`.
25. Arrivando da «Apri Turni del personale» di una notifica di suggerimento la pagina si apre in vista Settimana sulla settimana della notifica.
26. Una timbratura in un hotel diverso dalla struttura del turno pianificato genera la discrepanza «Altra struttura» descritta nella scheda 07.

## 13. File sorgente

- `src/modules/hr/TurniPersonale/TurniPersonale.tsx`
- `src/modules/hr/TurniPersonale/TurniPersonale.sass`
- `src/modules/hr/TurniPersonale/TurnoSettimanale.tsx`
- `src/modules/hr/TurniPersonale/TurnoSettimanale.sass`
- `src/modules/hr/TurniPersonale/turnoPdf.ts`
- `src/store/useTurniPersonaleStore.ts`
- `src/store/useHrGestioneStore.ts` (dipendenti, reparti, `nomeDipendente`)
- `src/store/useNotifPrefsStore.ts` (`turniPersonale`, `turniCadenza`)
- `src/store/useRegoleTimbraturaStore.ts`
- `src/modules/hr/_presenze/presenze.model.ts` (`repartoIcon`, `festivitaNazionale`, `MESI_LUNGHI`)
- `src/modules/hr/_presenze/coerenzaTurni.ts` (solo riferimento, vedi scheda 07)
- `src/modules/notifiche/CentroNotifiche/CentroNotifiche.tsx` (notifiche suggerimento e turno pubblicato, modale «Visualizza turno»)
- `src/hooks/useStrutturaCorrente.ts` (`useStrutturaPagina`)
- `src/navigation/menu.ts`, `menuTourOperator.ts`, `menuRistoranti.ts`, `pageSubtitles.ts`, `src/core/icons/MenuIco.tsx`, `src/router/PageContent.tsx`, `src/modules/home/Timone/Timone.tsx`, `src/modules/hr/ProfileAnalysis/ProfileAnalysis.tsx`
- `src/styles/_themes.sass` (valori dei token)
