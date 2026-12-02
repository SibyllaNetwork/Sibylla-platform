# Portal · Invio delle mail con Postmark (Crea preventivo e servizio comune)

> **Come usare questo documento.** È la scheda per gli sviluppatori (o l'agente AI) del **Portal**
> (`SibyllaApi` + `SibyllaApiProxy`, .NET) e per chi gestisce il DNS di `sibyllanetwork.com` su Aruba. È
> **autosufficiente**: dice quale servizio usare, quali record DNS aggiungere, cosa deve fare l'endpoint, come gestire
> rimbalzi e segnalazioni di spam e come provare che le mail **non finiscono in spam**. Il codice di riferimento è al § 10.
> Ultimo aggiornamento: **2 dicembre 2026** (§ 9: mail del frontend già conforme).
>
> **Variante con Mailchimp Transactional:** [portal-invio-mail-mailchimp.md](portal-invio-mail-mailchimp.md). Si
> implementa una sola delle due.
>
> **Oggi il frontend non invia nulla**: in Sales › Preventivi › Crea preventivo (soggiorno) il pulsante "Invia" scarica la
> mail come file `.eml`, che l'utente apre nel suo programma di posta e spedisce a mano
> (`src/modules/sales/preventivi/CreaPreventivo/PreventivoSoggiorno.tsx`, funzione `invia`). Quando l'endpoint del § 4
> esiste e la build ha `REACT_APP_API_URL`, la pagina lo chiama; senza Portal resta il file `.eml` (§ 9).

---

## 0. La funzione in breve

Il preventivo di soggiorno è una mail HTML impaginata col template scelto dall'hotel. Il cliente la riceve, sceglie
una delle proposte dai pulsanti, aggiunge gli extra e paga. Seguono la mail di **conferma** e, se il pagamento non va
a buon fine, la mail di **pagamento non riuscito**.

Al Portal si chiedono **tre cose**:

1. **inviare** le mail attraverso **Postmark**, da un sottodominio di Sibylla configurato in modo che superino i
   controlli antispam (SPF, DKIM, DMARC);
2. **ospitare** immagini e pagina di accettazione, perché una mail vera non può contenere le immagini incorporate né
   i pulsanti finti dell'anteprima (§ 6 e § 7);
3. **ricevere da Postmark** i rimbalzi e le segnalazioni di spam, aggiornare il preventivo e avvisare l'hotel (§ 8).

```
Crea preventivo ──POST /Sibylla/sales/preventivi/Invia──► Proxy ──► SibyllaApi ──► API Postmark
                                                                        │              │
                                                                        │   mail da preventivi@mail.sibyllanetwork.com
                                                                        │   firmata DKIM, Reply-To = email dell'hotel
                                                                        │              ▼
                                                                        │        casella del cliente
                                                                        │
Postmark ──webhook (consegna / rimbalzo / spam)──► Proxy ──► SibyllaApi ─┴─► stato del preventivo + Centro notifiche
```

**Lo stesso servizio vale per tutte le mail del Portal.** L'invio degli ordini ai fornitori del Magazzino
([portal-magazzino-riordino.md](portal-magazzino-riordino.md) § invio) e le notifiche di sistema passano dallo stesso
`IServizioEmail` (§ 10): stesso mittente tecnico, stessa firma DKIM, stessa gestione dei rimbalzi.

## Stato (2 dicembre 2026)

| Cosa | Stato |
|---|---|
| Scelta del servizio: **Postmark**, flusso transazionale | ✅ deciso |
| DPA di Postmark (clausole contrattuali standard UE: i dati sono negli USA) | 🆕 da firmare e da far vedere al consulente privacy |
| Account Postmark approvato per l'invio a domini esterni | 🆕 da fare (§ 1) |
| Record DNS su Aruba (DKIM e Return-Path del sottodominio) | 🆕 da fare (§ 2) |
| DKIM del dominio principale `sibyllanetwork.com` | ⚠️ non trovato (§ 2.4): da verificare a parte |
| Endpoint di invio, immagini, pagina di accettazione, webhook | 🆕 da fare (§ 4–8) |
| Mail generata dal frontend conforme (HTML, testo, immagini, intestazioni) | ✅ fatto (§ 9) |
| Collegamento del frontend all'endpoint | 🆕 da fare dopo il Portal (§ 9) |

---

## 1. Account Postmark

1. Creare l'account aziendale su postmarkapp.com, intestato a Sibylla Network, con una casella condivisa (non
   personale) come proprietario.
2. Firmare il **DPA** dal pannello (Account → Data Processing Addendum). Postmark conserva i messaggi negli Stati Uniti:
   il DPA include le clausole contrattuali standard UE.
3. Creare **due Server** (in Postmark un "Server" è un contenitore con la sua chiave API):
   - `Sibylla Platform · Produzione`
   - `Sibylla Platform · Staging`

   Lo Staging usa lo stesso dominio, ma col flusso in **modalità test** o con invii solo verso caselle interne. Così le
   prove non toccano la reputazione e non arrivano mail ai clienti veri.
4. In ogni Server usare il flusso (*Message Stream*) **transazionale** predefinito, `outbound`. **Non** usare il flusso
   *Broadcast*: è per le comunicazioni promozionali, che non passano da qui.
5. Disattivare il **tracciamento dei link** (*Link tracking*: None). Riscrive i link con un dominio di Postmark e questo
   peggiora il punteggio antispam. Il **tracciamento delle aperture** si può lasciare attivo: serve a mostrare
   "Letto" sul preventivo (§ 8).
6. Chiedere l'**approvazione dell'account**. Finché Postmark non lo approva, si può inviare solo a indirizzi del
   proprio dominio. Nella richiesta va spiegato il tipo di mail: *preventivi e conferme di prenotazione inviati dagli
   hotel ai propri clienti su loro richiesta*.
7. La chiave API di ciascun Server (*Server API token*) va nella configurazione del Portal (§ 4.5), **mai** nel
   frontend né nel repository.

## 2. DNS su Aruba

### 2.1 Perché un sottodominio

Le mail partono da **`mail.sibyllanetwork.com`**, non da `sibyllanetwork.com`. Se un invio va male (rimbalzi, una
segnalazione di spam), la reputazione colpita è quella del sottodominio. Le caselle aziendali su
`@sibyllanetwork.com` (Microsoft 365) non ne risentono.

### 2.2 Situazione attuale del dominio (verificata il 2/12/2026)

| Record | Valore | Note |
|---|---|---|
| SPF `sibyllanetwork.com` | `v=spf1 include:_spf.aruba.it include:spf.protection.outlook.com include:musvc.com ~all` | Non va toccato: per il sottodominio l'SPF lo copre il Return-Path (§ 2.3) |
| DMARC `_dmarc.sibyllanetwork.com` | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:…; fo=1;` | Vale anche per il sottodominio. `p=quarantine` significa che una mail non allineata finisce in spam: per questo DKIM e Return-Path vanno configurati **prima** del primo invio |
| MX | `mx.sibyllanetwork.com` (Aruba) | Non va toccato |

### 2.3 Record da aggiungere

In Postmark: **Sender Signatures → Add Domain → `mail.sibyllanetwork.com`**. Il pannello mostra i valori esatti; la
forma è questa:

| Tipo | Nome (host) | Valore | A cosa serve |
|---|---|---|---|
| TXT | `<selettore>pm._domainkey.mail` (es. `20261202xxxxxxpm._domainkey.mail`) | `k=rsa; p=MIGfMA0G…` (chiave pubblica data da Postmark) | **DKIM**: la firma delle mail, allineata al dominio del mittente |
| CNAME | `pm-bounces.mail` | `pm.mtasv.net` | **Return-Path**: i rimbalzi tornano a Postmark e l'SPF risulta allineato a `mail.sibyllanetwork.com` |

Facoltativo ma consigliato: un DMARC dedicato al sottodominio, con i report verso una casella condivisa. Ad esempio
`dmarc@sibyllanetwork.com`, o il report DMARC di Postmark, gratuito, che li legge e manda un riassunto settimanale:

| Tipo | Nome | Valore |
|---|---|---|
| TXT | `_dmarc.mail` | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc@sibyllanetwork.com` |

Dopo l'inserimento, premere **Verify** in Postmark: DKIM e Return-Path devono risultare verdi. Prova da terminale:

```bash
dig +short TXT <selettore>pm._domainkey.mail.sibyllanetwork.com
dig +short CNAME pm-bounces.mail.sibyllanetwork.com      # → pm.mtasv.net.
dig +short TXT _dmarc.mail.sibyllanetwork.com
```

### 2.4 Da verificare a parte: DKIM del dominio principale

Sui selettori comuni (`selector1`, `selector2`, `default`, `google`, `k1`, `s1`) non risulta nessuna chiave DKIM per
`sibyllanetwork.com`. Con `p=quarantine`, le mail aziendali e l'attuale `noreply@sibyllanetwork.com` si reggono solo
sull'SPF: basta un inoltro perché finiscano in spam. Non riguarda Postmark, ma va sistemato:
- **Microsoft 365**: Defender → Email authentication → DKIM → `sibyllanetwork.com` → Enable, poi i due CNAME
  `selector1._domainkey` / `selector2._domainkey` su Aruba;
- **Aruba** (se `noreply@` parte da lì): attivare la firma DKIM dal pannello della posta.

## 3. Mittente, destinatario, risposta

| Campo | Valore | Regola |
|---|---|---|
| `From` | `"{Nome struttura} via Sibylla" <preventivi@mail.sibyllanetwork.com>` | L'indirizzo è **sempre** sul nostro sottodominio. Il nome dell'hotel va **solo** nel nome visualizzato |
| `Reply-To` | email della struttura: footer del template, campo `email` (`footerEffettivo(...)` in `templateSoggiorno.ts`); se vuoto, l'email della struttura in anagrafica | Il cliente che risponde scrive all'hotel. Così non serve `noreply@` |
| `To` | `"{Cliente}" <email del preventivo>` | Uno solo. Niente CC o CCN verso altri clienti |
| `Subject` | quello proposto dalla pagina (modificabile dall'utente) | Niente tutto maiuscolo, niente `!!!`, niente "GRATIS" |

**Mai** il dominio dell'hotel nel `From` (ad esempio `booking@hotelbellavista.it`). Il DMARC del dominio dell'hotel
fallirebbe, perché non abbiamo la sua chiave DKIM, e la mail finirebbe in spam o verrebbe rifiutata.

Nel nome visualizzato vanno tolti i caratteri `"`, `<`, `>`, `,` e gli a capo prima di comporre l'intestazione.

**Altri mittenti dello stesso servizio** (stesso sottodominio, già coperto dalla firma):
- `ordini@mail.sibyllanetwork.com`: ordini ai fornitori;
- `notifiche@mail.sibyllanetwork.com`: avvisi di sistema.

Vanno aggiunti come mittenti nel Server (o coperti dal dominio verificato, che li autorizza tutti).

## 4. Endpoint di invio

### 4.1 Rotta

`POST /Sibylla/sales/preventivi/Invia` (autenticato, JWT come le altre rotte `/Sibylla/*`).

### 4.2 Richiesta

```json
{
  "idOperazione": "6f1c…",
  "preventivo": { "id": "…", "codice": "PS-2026-0142", "struttura": "Hotel Bellavista", "cliente": "Mario Rossi",
                  "email": "mario.rossi@example.com", "lingua": "it", "validita": "2026-12-15", "proposte": [ … ] },
  "tipo": "preventivo",
  "oggetto": "La tua proposta di soggiorno · Hotel Bellavista",
  "html": "<!DOCTYPE html>…",
  "testo": "Gentile Mario Rossi, …",
  "replyTo": "booking@hotelbellavista.it"
}
```

| Campo | Note |
|---|---|
| `idOperazione` | Generato dalla pagina a ogni pressione di "Invia". Se arriva di nuovo (l'utente ripreme dopo un errore di rete), **non** si invia una seconda mail e si restituisce l'esito della prima con `duplicato: true` |
| `preventivo` | L'istantanea del preventivo (`PreventivoSoggiorno` in `src/store/usePreventiviSoggiornoStore.ts`). Finché i preventivi vivono solo nel browser, il Portal la **salva** in questa chiamata: serve alla pagina di accettazione (§ 7) |
| `tipo` | `preventivo` · `conferma` · `rifiuto` (pagamento non riuscito) |
| `html` | La mail già impaginata dalla pagina (`mailHtml` in `soggiorno.ts`), con immagini già caricate (§ 6) e pulsanti già con i link veri (§ 7) |
| `testo` | Versione in testo semplice. Se manca, il Portal la ricava dall'HTML: tag tolti, link scritti per esteso |
| `replyTo` | Vedi § 3 |
| `prova` | `true` = mail di prova dall'editor dei template: si spedisce, ma il preventivo non si salva e non cambia stato |
| `immagini` | Immagini interne già pronte (`{ cid, mime, base64, nome }`), richiamate nell'HTML con `src="cid:…"`. Con Postmark diventano `Attachments` con `ContentID` (oppure si caricano come al § 6); con Mailchimp vanno in `images` (variante, § 3) |

### 4.3 Controlli prima dell'invio (il Portal non deve diventare un "relay" aperto)

- Il destinatario è **solo** `preventivo.email`: non esiste un campo `to` libero.
- L'utente deve avere accesso alla struttura del preventivo.
- `html` non deve contenere `data:` nelle `src` delle immagini, né link `#accetta-` o `#paga-`. Se li contiene, la
  richiesta si rifiuta con «La mail non è pronta per l'invio: ricarica la pagina e riprova.»: vuol dire che la pagina
  non ha fatto i passi dei § 6 e 7.
- `html` sotto i **100 KB**: oltre i 102 KB Gmail taglia la mail e mostra "[Messaggio troncato]", nascondendo i
  pulsanti in fondo.
- Limite di frequenza: al massimo **30 invii al minuto per struttura** e 3 per lo stesso preventivo in 10 minuti.
- Email non valida o in lista di soppressione (§ 8.3): errore chiaro, nessuna chiamata a Postmark.

### 4.4 Chiamata a Postmark

`POST https://api.postmarkapp.com/email`, intestazione `X-Postmark-Server-Token: <chiave del Server>`:

```json
{
  "From": "\"Hotel Bellavista via Sibylla\" <preventivi@mail.sibyllanetwork.com>",
  "To": "\"Mario Rossi\" <mario.rossi@example.com>",
  "ReplyTo": "booking@hotelbellavista.it",
  "Subject": "La tua proposta di soggiorno · Hotel Bellavista",
  "HtmlBody": "<!DOCTYPE html>…",
  "TextBody": "Gentile Mario Rossi, …",
  "MessageStream": "outbound",
  "Tag": "preventivo",
  "TrackOpens": true,
  "TrackLinks": "None",
  "Metadata": { "preventivoId": "…", "codice": "PS-2026-0142", "struttura": "Hotel Bellavista", "tipo": "preventivo" }
}
```

Postmark aggiunge da solo `Message-ID`, `Date` e la firma DKIM. **Non** aggiungere `List-Unsubscribe`: non è una
mail promozionale, e sui messaggi transazionali confonde i filtri.

`Metadata` torna indietro in tutti i webhook: è ciò che lega un rimbalzo al preventivo (§ 8).

### 4.5 Configurazione per ambiente

| Chiave | Esempio | Dove |
|---|---|---|
| `Email:Postmark:ServerToken` | (segreto) | Key Vault / variabili d'ambiente, mai in `appsettings.json` |
| `Email:Postmark:MessageStream` | `outbound` | `appsettings` |
| `Email:Mittenti:Preventivi` | `preventivi@mail.sibyllanetwork.com` | `appsettings` |
| `Email:Webhook:Utente` / `Email:Webhook:Password` | (segreto) | Key Vault: autenticazione Basic del webhook (§ 8) |
| `Email:BaseUrlPubblico` | `https://preventivi.sibyllanetwork.com` | Pagine pubbliche e immagini (§ 6, § 7) |
| `Email:SoloDomini` (solo Staging) | `sibyllanetwork.com` | Se valorizzata, si invia solo a questi domini; gli altri si scartano e si scrive nel log |

### 4.6 Risposta

```json
{ "success": true, "messageId": "b7bc2f4a-…", "inviatoIl": "2026-12-02T10:41:07Z", "duplicato": false }
```

Errori (`success: false`, `messaggio` mostrato così com'è nella pagina):

| Caso | Messaggio |
|---|---|
| Email del cliente non valida (Postmark `ErrorCode` 300) | «L'email del cliente non è valida: correggila e riprova.» |
| Destinatario disattivato da un rimbalzo o una segnalazione di spam (Postmark `ErrorCode` 406) | «Questo indirizzo ha rifiutato una mail precedente o l'ha segnalata come spam: contatta il cliente in un altro modo.» |
| Postmark non raggiungibile / 5xx | «Mail non inviata: riprova tra qualche minuto.» (stato del preventivo invariato) |
| Limite di frequenza | «Troppi invii ravvicinati: riprova tra qualche minuto.» |

Nei log applicativi **non** vanno né corpo della mail né indirizzi: solo `messageId`, codice del preventivo ed esito.

## 5. Contenuto della mail: regole per non finire in spam

Le rispetta già la pagina; il Portal le **controlla** (§ 4.3).

- **HTML e testo semplice** insieme (`HtmlBody` + `TextBody`). Le mail solo HTML hanno un punteggio peggiore.
- Immagini **ospitate in https** sul nostro dominio (§ 6), con `width`, `height` e `alt`. Mai `data:` e mai SVG:
  Gmail e Outlook non mostrano le immagini incorporate, e mostrano gli SVG in pochi client.
- Il testo deve contare più delle immagini: niente mail fatte di sola immagine.
- Niente link accorciati (bit.ly e simili). Tutti i link in https, e su domini coerenti: il nostro dominio, il sito
  dell'hotel, i social dell'hotel.
- Allegati: **nessuno**. Il preventivo si consulta dalla pagina pubblica, che si può stampare in PDF. Gli allegati
  PDF pesano sul punteggio e aumentano il rischio di troncamento.
- Font: il `<link>` a Google Fonts resta. I client che lo ignorano usano il font di riserva già dichiarato.

## 6. Immagini: dal browser a un indirizzo https

Oggi la mail incorpora le immagini nel codice (`src/modules/sales/preventivi/CreaPreventivo/soggiorno.ts`):
- le **illustrazioni** delle tipologie sono SVG in `data:image/svg+xml` (funzione `illustrazione`);
- le **foto** caricate dall'utente sono JPEG in `data:image/jpeg` (funzione `comprimiFoto`);
- il **logo** della struttura nel template è anch'esso un `data:`.

Serve un'azione per caricarle:

`POST /Sibylla/sales/preventivi/Immagini` (autenticato) con `{ "dataUrl": "data:image/jpeg;base64,…" }` → risposta
`{ "url": "https://preventivi.sibyllanetwork.com/img/9f86d081….jpg" }`.

- Il nome è l'**hash SHA-256** del contenuto: la stessa immagine si carica una volta sola e la seconda chiamata
  restituisce lo stesso indirizzo.
- Gli **SVG si convertono in PNG** sul server (larghezza 600 px, `@2x` = 1200 px) prima di salvarli.
- Archivio: Blob Storage del Portal (contenitore pubblico in sola lettura), servito dal dominio
  `preventivi.sibyllanetwork.com` (CNAME verso il blob o il CDN). Le immagini devono restare raggiungibili **finché
  vive il preventivo più un anno**: il cliente può riaprire la mail mesi dopo.
- Formati ammessi: JPEG, PNG, SVG (convertito). Massimo 2 MB per immagine.

## 7. Pulsanti della mail: pagina pubblica di accettazione

Nell'anteprima i pulsanti puntano a `#accetta-{idProposta}` e `#paga-…` e li intercetta la pagina. In una mail vera
devono essere link a una **pagina pubblica**:

```
https://preventivi.sibyllanetwork.com/p/{token}                    → il preventivo, consultabile e stampabile
https://preventivi.sibyllanetwork.com/p/{token}?proposta={id}      → apre direttamente la proposta scelta (extra, termini, pagamento)
```

- `token`: casuale, almeno 128 bit, uno per preventivo, salvato col preventivo. Scade il giorno dopo la `validita` del
  preventivo; dopo la scadenza la pagina mostra «Questa proposta è scaduta: contatta {struttura}» col link
  `mailto:` del `Reply-To`.
- La pagina pubblica **non** richiede login e mostra solo quel preventivo.
- La scelta, gli extra, l'accettazione dei termini e il pagamento aggiornano il preventivo come fa oggi l'anteprima
  (`accettata`, `extraScelti`, `terminiAccettati`, `pagamenti`). L'hotel riceve la notifica nel Centro notifiche.
- Il Portal restituisce il `token` nella risposta di salvataggio. La pagina lo usa per comporre i link quando genera
  `html` (§ 9).

Questa pagina è il lavoro più grosso della scheda. Se serve partire prima, la **fase 1** può inviare la mail con un
solo pulsante, «Rispondi per confermare», che apre `mailto:` verso il `Reply-To`. La pagina di accettazione arriva in
fase 2.

## 8. Webhook di Postmark: consegna, rimbalzi, spam

### 8.1 Rotta

`POST /Sibylla/email/postmark/Webhook`: **pubblica** nel Proxy (niente JWT), protetta con **autenticazione Basic**
(utente e password del § 4.5, impostati nell'URL del webhook in Postmark:
`https://utente:password@<proxy>/Sibylla/email/postmark/Webhook`). Risponde sempre `200` in fretta: Postmark ritenta
se riceve un errore.

In Postmark, nel Server di Produzione: **Webhooks → Add webhook** con gli eventi **Delivery, Bounce, Spam Complaint,
Open**.

### 8.2 Cosa fare per ogni evento

| `RecordType` | Effetto sul preventivo (da `Metadata.preventivoId`) | Avviso all'hotel |
|---|---|---|
| `Delivery` | `consegnatoIl` = `DeliveredAt` | — |
| `Open` (solo la prima) | `lettoIl` = `ReceivedAt` | — |
| `Bounce` con `Type` = `HardBounce`, `BadEmailAddress`, `SpamNotification` o simili permanenti | stato **Non recapitato**, motivo leggibile | Notifica nel Centro notifiche: «Il preventivo {codice} per {cliente} non è stato recapitato: l'indirizzo {email} non esiste o rifiuta le mail. Correggi l'email e invia di nuovo.» |
| `Bounce` temporaneo (`SoftBounce`, `Transient`) | nessun cambio di stato: Postmark ritenta da solo | — |
| `SpamComplaint` | stato invariato, segnato `segnalatoSpam: true` | Notifica: «{cliente} ha segnalato come spam la mail del preventivo {codice}: non inviare altre mail a questo indirizzo.» |

Ogni evento si scrive anche in una tabella di storico degli invii (`email_invii`: `message_id`, `preventivo_id`,
`tipo`, `evento`, `quando`, `dettaglio`), utile all'assistenza.

### 8.3 Lista di soppressione

Postmark **disattiva da solo** gli indirizzi dopo un rimbalzo permanente o una segnalazione di spam. Un nuovo invio
verso di essi fallisce con `ErrorCode` 406 (§ 4.6). Riattivare un indirizzo (dal pannello o dall'API *Suppressions*)
si fa solo se il cliente lo chiede esplicitamente, e solo dopo un rimbalzo, **mai** dopo una segnalazione di spam.

## 9. Frontend: cosa fa già e cosa cambia col Portal

**Già fatto (2 dicembre 2026).** La pagina genera la mail da spedire con `mailHtml(pr, { …, invio: true })`
(`soggiorno.ts`) e la completa con `mailInvio.ts`. Il risultato è conforme alle regole del § 5:
- `<!DOCTYPE html>`, `lang`, UTF-8, meta per Apple/Outlook, testo d'anteprima (preheader) nascosto, tabella a
  larghezza fissa per Outlook (commenti `<!--[if mso]>`), immagini con `width`/`height` in pixel e `alt`;
- pulsanti: niente ancore dell'anteprima. «Accetta la proposta» apre una risposta all'email della struttura, con
  l'oggetto già scritto («Accetto la proposta A del preventivo PS-…», nelle 6 lingue). Se la struttura non ha
  un'email, al posto del pulsante c'è la frase «Per accettare la proposta A rispondi a questa mail»;
- immagini `data:` e SVG ritagliate alla misura in cui compaiono e convertite in JPEG/PNG;
- versione in testo semplice ricavata dall'HTML (`testoDaHtml`);
- `controllaMail(html)`: le regole del § 4.3 e del § 5, verificate sull'HTML finale (la pagina avvisa se qualcosa non va).

Finché non c'è il Portal, il file `.eml` scaricato è un messaggio MIME completo:
- `multipart/alternative` con testo + `multipart/related` (HTML + immagini inline con `Content-ID`);
- `Date`, `Message-ID`, `Reply-To` della struttura, `Content-Language`;
- oggetto e nomi codificati RFC 2047, corpo in quoted-printable, righe sotto i 78 caratteri.

Provato su tutti i template pronti × preventivo/conferma/pagamento non riuscito, con e senza email della struttura:
nessun problema da `controllaMail`, nessun difetto MIME (parser `email` di Python), HTML tra 5 e 22 KB.

**Collegamento al Portal: fatto** (`spedisciMail.ts`). Con `REACT_APP_API_URL` la modale «Invia» e l'editor dei
template chiamano `POST /Sibylla/sales/preventivi/Invia` con il corpo del § 4.2. La mail parte solo se
`controllaMail` non trova problemi. Lo stato diventa «Inviato» solo con `success: true`; altrimenti il `messaggio`
del Portal compare in un avviso e il preventivo resta invariato. La stessa `idOperazione` si riusa finché l'invio non
riesce. Senza Portal resta il file `.eml`. Provato contro un Portal finto: invio riuscito, invio rifiutato e mail
con pulsanti dell'anteprima bloccata prima della chiamata.

Ancora da fare lato frontend, quando arriva la pagina pubblica (§ 7):

A carico del team frontend, quando l'endpoint esiste in Staging:

1. Invio da `PreventivoSoggiorno.tsx` (`scarica` nella modale): con `REACT_APP_API_URL` presente
   - carica le immagini `data:` (§ 6) e le sostituisce con gli indirizzi https al posto dei `cid:`;
   - salva il preventivo e ottiene il `token` (§ 7);
   - genera `mailHtml` coi link veri ai pulsanti (pagina pubblica al posto della risposta via mail);
   - chiama `POST /Sibylla/sales/preventivi/Invia` con `html` e `testo` (`testoDaHtml`).

   Senza Portal resta il file `.eml` di oggi.
2. Stato del preventivo: «Inviato» solo dopo `success: true`. In seguito «Consegnato», «Letto» o «Non recapitato» dai
   campi aggiornati dal webhook.
3. Mail di conferma e di pagamento non riuscito: stesso endpoint con `tipo` = `conferma` / `rifiuto`.
4. Errori: il `messaggio` del Portal in un toast, preventivo invariato.

## 10. Codice di riferimento (.NET)

Servizio comune, registrato una volta e usato da preventivi, ordini e notifiche.

```csharp
// SibyllaApi/Services/Email/IServizioEmail.cs
public sealed record MailInUscita(
    string MittenteIndirizzo, string MittenteNome,
    string DestinatarioIndirizzo, string? DestinatarioNome,
    string? RispondiA, string Oggetto, string Html, string Testo,
    string Tag, IReadOnlyDictionary<string, string> Metadata);

public sealed record EsitoInvio(bool Ok, string? MessageId, int? CodiceErrore, string? Errore);

public interface IServizioEmail
{
    Task<EsitoInvio> InviaAsync(MailInUscita mail, CancellationToken ct = default);
}
```

```csharp
// SibyllaApi/Services/Email/ServizioEmailPostmark.cs
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

public sealed class ServizioEmailPostmark(HttpClient http, IConfiguration cfg, ILogger<ServizioEmailPostmark> log)
    : IServizioEmail
{
    // http.BaseAddress = https://api.postmarkapp.com/ ; timeout 15 s (impostati in Program.cs)

    static string Pulisci(string nome) => Regex.Replace(nome, "[\"<>,\\r\\n]", " ").Trim();
    static string Indirizzo(string email, string? nome) =>
        string.IsNullOrWhiteSpace(nome) ? email : $"\"{Pulisci(nome)}\" <{email}>";

    public async Task<EsitoInvio> InviaAsync(MailInUscita m, CancellationToken ct = default)
    {
        var soloDomini = cfg["Email:SoloDomini"];
        if (!string.IsNullOrEmpty(soloDomini) &&
            !soloDomini.Split(',').Any(d => m.DestinatarioIndirizzo.EndsWith("@" + d.Trim(), StringComparison.OrdinalIgnoreCase)))
        {
            log.LogInformation("Invio scartato in Staging (tag {Tag})", m.Tag);
            return new EsitoInvio(true, "staging-scartato", null, null);
        }

        using var req = new HttpRequestMessage(HttpMethod.Post, "email")
        {
            Content = JsonContent.Create(new
            {
                From = Indirizzo(m.MittenteIndirizzo, m.MittenteNome),
                To = Indirizzo(m.DestinatarioIndirizzo, m.DestinatarioNome),
                ReplyTo = m.RispondiA,
                Subject = m.Oggetto,
                HtmlBody = m.Html,
                TextBody = m.Testo,
                MessageStream = cfg["Email:Postmark:MessageStream"] ?? "outbound",
                Tag = m.Tag,
                TrackOpens = true,
                TrackLinks = "None",
                Metadata = m.Metadata,
            }),
        };
        req.Headers.Add("X-Postmark-Server-Token", cfg["Email:Postmark:ServerToken"]);
        req.Headers.Add("Accept", "application/json");

        try
        {
            using var res = await http.SendAsync(req, ct);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>(cancellationToken: ct);
            var codice = body.TryGetProperty("ErrorCode", out var e) ? e.GetInt32() : -1;
            if (res.IsSuccessStatusCode && codice == 0)
                return new EsitoInvio(true, body.GetProperty("MessageID").GetString(), null, null);

            log.LogWarning("Postmark ha rifiutato l'invio: HTTP {Status}, ErrorCode {Codice} (tag {Tag})",
                (int)res.StatusCode, codice, m.Tag);
            return new EsitoInvio(false, null, codice, body.TryGetProperty("Message", out var msg) ? msg.GetString() : null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning(ex, "Postmark non raggiungibile (tag {Tag})", m.Tag);
            return new EsitoInvio(false, null, null, "non raggiungibile");
        }
    }
}
```

```csharp
// Program.cs
builder.Services.AddHttpClient<IServizioEmail, ServizioEmailPostmark>(c =>
{
    c.BaseAddress = new Uri("https://api.postmarkapp.com/");
    c.Timeout = TimeSpan.FromSeconds(15);
});
```

Testo semplice ricavato dall'HTML, quando la pagina non lo manda:

```csharp
static string HtmlInTesto(string html)
{
    var s = Regex.Replace(html, "<(style|script|head)[^>]*>.*?</\\1>", "", RegexOptions.Singleline | RegexOptions.IgnoreCase);
    s = Regex.Replace(s, "<a [^>]*href=\"([^\"]+)\"[^>]*>(.*?)</a>", "$2 ($1)", RegexOptions.Singleline | RegexOptions.IgnoreCase);
    s = Regex.Replace(s, "<(br|/p|/tr|/h[1-6]|/div)[^>]*>", "\n", RegexOptions.IgnoreCase);
    s = Regex.Replace(s, "<[^>]+>", "");
    s = System.Net.WebUtility.HtmlDecode(s);
    return Regex.Replace(s, "\n\\s*\n\\s*\n+", "\n\n").Trim();
}
```

## 11. Prove e messa in produzione

### 11.1 Casi di prova (Staging)

| # | Caso | Atteso |
|---|---|---|
| 1 | Invio a una casella interna | Mail ricevuta in **Posta in arrivo**; mittente «Hotel … via Sibylla»; «Rispondi» scrive all'hotel |
| 2 | Intestazioni della mail ricevuta (Gmail: ⋮ → *Mostra originale*) | `SPF: PASS`, `DKIM: PASS` con `d=mail.sibyllanetwork.com`, `DMARC: PASS` |
| 3 | mail-tester.com (si invia all'indirizzo che il sito fornisce) | Punteggio **≥ 9/10** |
| 4 | Stessa `idOperazione` due volte | Una sola mail; seconda risposta con `duplicato: true` |
| 5 | `html` con `data:` o `#accetta-` | Rifiutato col messaggio del § 4.3, nessuna chiamata a Postmark |
| 6 | Email inesistente (`qualcosa@sibyllanetwork.com` che non esiste) | Webhook `Bounce` → preventivo «Non recapitato» + notifica |
| 7 | Nuovo invio allo stesso indirizzo | Errore 406 con il messaggio del § 4.6 |
| 8 | Postmark irraggiungibile (token errato o rete bloccata) | «Mail non inviata: riprova…», preventivo invariato, log senza corpo né indirizzi |
| 9 | Webhook senza credenziali Basic | `401`, nessun effetto |
| 10 | HTML del preventivo più ricco (3 proposte, foto, termini) | Sotto i 100 KB, non troncato in Gmail |

Da controllare a mano in: Gmail (web e app), Outlook.com e Outlook desktop, Apple Mail/iCloud, Libero, Virgilio.

### 11.2 Prima settimana in Produzione

- **Volumi graduali**: Postmark ha già una buona reputazione, ma il sottodominio è nuovo. Nei primi giorni solo
  alcune strutture pilota, poi tutte.
- **Google Postmaster Tools** (postmaster.google.com): aggiungere `mail.sibyllanetwork.com` (verifica con un record
  TXT) e controllare reputazione e tasso di spam. Deve restare **sotto lo 0,1 %**, e mai oltre lo 0,3 %.
- In Postmark, controllare ogni giorno rimbalzi e segnalazioni (*Activity*). Un tasso di rimbalzi sopra il 10 % fa
  sospendere l'invio: di solito vuol dire email dei clienti inserite male, da correggere nella pagina.

### 11.3 Ordine di rilascio

1. § 1 e § 2: account, DPA, DNS (si possono fare subito, in parallelo).
2. § 4 e § 8 in Staging, con `Email:SoloDomini`; prove 1–10.
3. § 6 e § 7 (immagini e pagina pubblica), poi il frontend (§ 9).
4. Produzione con strutture pilota (§ 11.2), poi tutte.
5. Ordini ai fornitori e notifiche di sistema passano a `IServizioEmail`. Gli ordini hanno il PDF allegato: a
   `MailInUscita` si aggiunge `Allegati` (nome, contenuto, tipo), che diventa `Attachments` di Postmark
   (`Name`, `Content` in base64, `ContentType`). I preventivi invece restano senza allegati (§ 5).
