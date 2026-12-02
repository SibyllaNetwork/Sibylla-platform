# Portal · Invio delle mail con Mailgun (Crea preventivo e servizio comune)

> **Come usare questo documento.** È la scheda per gli sviluppatori (o l'agente AI) del **Portal**
> (`SibyllaApi` + `SibyllaApiProxy`, .NET) e per chi gestisce il DNS su Aruba. È **autosufficiente**:
> - quale servizio si usa e come si configura;
> - quali record DNS aggiungere;
> - cosa fa l'endpoint che la pagina già chiama;
> - come si gestiscono rimbalzi e segnalazioni di spam;
> - come si prova che le mail **non finiscono in spam**.
>
> Il codice di riferimento è al § 10. Ultimo aggiornamento: **2 dicembre 2026**.
>
> **Il servizio scelto è Mailgun, regione UE.** Le schede precedenti su Postmark e Mailchimp Transactional sono
> superate e sono state tolte.
>
> **Il frontend è già pronto.** Con `REACT_APP_API_URL` configurato, Sales › Preventivi › Crea preventivo
> (modale «Invia») e l'editor dei template chiamano `POST /Sibylla/sales/preventivi/Invia` con una mail già conforme:
> HTML, testo semplice e immagini interne. Senza Portal la pagina scarica un file `.eml` (§ 9).

---

## 0. La funzione in breve

Il preventivo di soggiorno è una mail HTML impaginata col template scelto dall'hotel. Il cliente la riceve e sceglie
una proposta: oggi rispondendo alla mail, poi dalla pagina pubblica (§ 7). Seguono la mail di **conferma** e, se il
pagamento non va a buon fine, quella di **pagamento non riuscito**.

Al Portal si chiedono **tre cose**:
1. **inviare** le mail con **Mailgun (regione UE)**, da un dominio configurato in modo che superino SPF, DKIM e
   DMARC;
2. **ricevere da Mailgun** consegne, rimbalzi e segnalazioni di spam, aggiornare il preventivo e avvisare l'hotel
   (§ 8);
3. più avanti, **ospitare la pagina pubblica di accettazione** (§ 7).

```
Crea preventivo ──POST /Sibylla/sales/preventivi/Invia──► Proxy ──► SibyllaApi ──► API Mailgun (api.eu.mailgun.net)
                  (html + testo + immagini interne)                     │                    │
                                                                        │   da preventivi@mail.sibyllanetwork.com
                                                                        │   firmata DKIM, Reply-To = email dell'hotel
                                                                        │                    ▼
                                                                        │             casella del cliente
Mailgun ──webhook firmato (delivered / failed / complained / opened)──► Proxy ──► SibyllaApi
                                                                        └─► stato del preventivo + Centro notifiche
```

**Lo stesso servizio vale per tutte le mail del Portal**: gli ordini ai fornitori del Magazzino
([portal-magazzino-riordino.md](portal-magazzino-riordino.md) § invio) e le notifiche di sistema passano dallo stesso
`IServizioEmail` (§ 10).

### Perché Mailgun

- **Regione UE** (Germania): messaggi, log e dati dei destinatari restano in Europa.
- Servizio nato per le mail transazionali, con API, webhook firmati e liste di soppressione automatiche.
- Le immagini viaggiano **dentro la mail** (`inline`): non serve un endpoint per ospitarle.
- Più domini nello stesso account: in futuro ogni struttura potrà spedire dal **proprio** dominio (§ 2.5).

## Stato (2 dicembre 2026)

| Cosa | Stato |
|---|---|
| Mail generata dal frontend conforme (HTML, testo, immagini interne, intestazioni) | ✅ fatto (§ 9) |
| Pagina collegata a `POST /Sibylla/sales/preventivi/Invia` (si attiva con `REACT_APP_API_URL`) | ✅ fatto (§ 9) |
| Account Mailgun nella regione UE, DPA | 🆕 da fare (§ 1) |
| Record DNS di `mail.sibyllanetwork.com` su Aruba | 🆕 da fare (§ 2) |
| DKIM del dominio principale `sibyllanetwork.com` | ⚠️ non trovato (§ 2.6): da sistemare a parte |
| Endpoint di invio, webhook, servizio `IServizioEmail` | 🆕 da fare (§ 4, § 8, § 10) |
| Pagina pubblica di accettazione | 🆕 fase 2 (§ 7) |

---

## 1. Account Mailgun

1. Su mailgun.com, account aziendale intestato a Sibylla Network, con una **casella condivisa** come proprietario
   (non personale). Attivare l'accesso a due fattori.
2. Scegliere un **piano a pagamento**. Il piano di prova spedisce solo a destinatari autorizzati a mano, quindi non
   va bene per i clienti. I prezzi vanno verificati sul sito al momento della scelta. Ai volumi dei preventivi bastano
   i piani base con IP condivisi; l'IP dedicato serve solo per volumi alti.
3. Mailgun chiede di verificare l'azienda e di descrivere l'uso. Va indicato: *mail transazionali (preventivi,
   conferme di prenotazione, ordini ai fornitori) inviate dagli hotel ai propri clienti su loro richiesta; nessuna
   mail promozionale*.
4. Firmare il **DPA** di Mailgun (Sinch) dal pannello: Account settings → Legal / Data Processing Agreement.
5. **Il dominio va creato nella regione UE.** In *Sending → Domains → Add new domain* scegliere la regione **EU**. La
   regione non si cambia dopo: un dominio creato negli USA va cancellato e ricreato.
6. **Chiavi**, da conservare in Key Vault (§ 4.5) e **mai** nel frontend o nel repository:
   - una **Domain Sending Key** per `mail.sibyllanetwork.com`
     (*Sending → Domain settings → Sending API keys*). Può solo spedire per quel dominio: è quella che usa
     `IServizioEmail`;
   - una **Private API key** dell'account (*API Security*), solo per leggere le liste di soppressione (§ 4.3) e, in
     futuro, per aggiungere i domini delle strutture (§ 2.5). È potente: un solo segreto, con accesso limitato;
   - la **HTTP webhook signing key** (*Sending → Webhooks*): serve a verificare le firme dei webhook (§ 8).
7. Nelle impostazioni del dominio (*Domain settings → Tracking*):
   - **Click tracking: off**. Riscrive i link con un altro dominio e peggiora il punteggio antispam;
   - **Open tracking: on**, se si vuole lo stato «Letto»;
   - **Unsubscribe tracking: off**: non sono mail promozionali;
   - **HTTPS tracking: on**, dopo il CNAME di tracciamento (§ 2.3).

## 2. DNS su Aruba

### 2.1 Perché un sottodominio

Le mail partono da **`mail.sibyllanetwork.com`**, non da `sibyllanetwork.com`. Se un invio va male, la reputazione
colpita è quella del sottodominio. Le caselle aziendali `@sibyllanetwork.com` (Microsoft 365) e i loro MX restano
intatti.

### 2.2 Situazione attuale del dominio (verificata il 2/12/2026)

| Record | Valore | Note |
|---|---|---|
| SPF `sibyllanetwork.com` | `v=spf1 include:_spf.aruba.it include:spf.protection.outlook.com include:musvc.com ~all` | **Non va toccato**: il sottodominio ha il suo SPF (§ 2.3) |
| DMARC `_dmarc.sibyllanetwork.com` | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=…; fo=1;` | Vale anche per il sottodominio. Con `p=quarantine` una mail non allineata va in spam: i record del § 2.3 vanno messi **prima** del primo invio |
| MX `sibyllanetwork.com` | `mx.sibyllanetwork.com` (Aruba) | Non va toccato |

### 2.3 Record da aggiungere

Dopo aver creato il dominio (§ 1.5), il pannello di Mailgun (*Domain settings → DNS records*) mostra i valori esatti.
La forma è questa:

| Tipo | Nome (host su Aruba) | Valore | A cosa serve |
|---|---|---|---|
| TXT | `mail` | `v=spf1 include:mailgun.org ~all` | **SPF** del sottodominio |
| TXT | `<selettore>._domainkey.mail` (es. `mx._domainkey.mail` o `pdk1._domainkey.mail`) | `k=rsa; p=MIIBIjANBg…` (chiave pubblica data da Mailgun) | **DKIM**: firma le mail con `d=mail.sibyllanetwork.com`. Con la "verifica automatica" il pannello può chiedere al suo posto due **CNAME** (`pdk1`/`pdk2`) verso Mailgun: si mette quello che mostra |
| MX (priorità 10) | `mail` | `mxa.eu.mailgun.org` | **Rimbalzi**: Mailgun usa come mittente tecnico `bounce+…@mail.sibyllanetwork.com` e riceve lì le notifiche di mancata consegna. Così anche l'SPF risulta **allineato** al nostro dominio |
| MX (priorità 10) | `mail` | `mxb.eu.mailgun.org` | come sopra |
| CNAME | `email.mail` | `eu.mailgun.org` | **Tracciamento** delle aperture dal nostro dominio, invece che da uno di Mailgun |

Consigliato: un **DMARC dedicato** al sottodominio, con i report verso una casella condivisa (oggi i report del
dominio principale vanno a una casella personale):

| Tipo | Nome | Valore |
|---|---|---|
| TXT | `_dmarc.mail` | `v=DMARC1; p=quarantine; adkim=r; aspf=r; rua=mailto:dmarc@sibyllanetwork.com` |

Gli MX del sottodominio **non** riguardano le caselle aziendali, che restano sugli MX di `sibyllanetwork.com`.

### 2.4 Verifica

In Mailgun, *Domain settings → DNS records → Verify*: tutti i record devono risultare verdi e lo stato del dominio
**Active**. Da terminale:

```bash
dig +short TXT mail.sibyllanetwork.com                       # v=spf1 include:mailgun.org ~all
dig +short TXT <selettore>._domainkey.mail.sibyllanetwork.com   # k=rsa; p=…   (o CNAME se verifica automatica)
dig +short MX mail.sibyllanetwork.com                        # 10 mxa.eu.mailgun.org. / 10 mxb.eu.mailgun.org.
dig +short CNAME email.mail.sibyllanetwork.com               # eu.mailgun.org.
dig +short TXT _dmarc.mail.sibyllanetwork.com
```

### 2.5 Più avanti: il dominio della struttura

La pagina **Gestione dei preventivi › Configura servizio** ha già, per ogni struttura, l'interruttore **«Spedisci dal
tuo dominio»**, con sottodominio, indirizzo del mittente e i record DNS nella forma di Mailgun UE (SPF, DKIM, MX,
tracciamento, DMARC). Il Portal lo rende operativo **nello stesso account**:
1. il Portal crea il dominio della struttura nella regione UE (`POST https://api.eu.mailgun.net/v4/domains`, con la
   Private API key), ad esempio `mail.miohotel.it`;
2. legge i record da pubblicare (`GET /v4/domains/{dominio}`: `sending_dns_records`, `receiving_dns_records`) e li
   mostra nella pagina al posto dei valori indicativi di oggi;
3. l'hotel li pubblica; il Portal verifica (`PUT /v4/domains/{dominio}/verify`) e, a dominio **Active**, spedisce le
   mail di quella struttura con `From: prenotazioni@mail.miohotel.it`, firmate col **suo** DKIM.

**Fino ad allora**, e per ogni struttura senza dominio verificato, vale il mittente di Sibylla del § 3. Il dominio
dell'hotel **non** va mai messo nel `From` se non è verificato in Mailgun: il DMARC dell'hotel fallirebbe.

### 2.6 Da verificare a parte: DKIM del dominio principale

Sui selettori comuni (`selector1`, `selector2`, `default`, `google`, `k1`, `s1`) non risulta nessuna chiave DKIM per
`sibyllanetwork.com`. Con `p=quarantine`, le mail aziendali e l'attuale `noreply@sibyllanetwork.com` si reggono solo
sull'SPF: basta un inoltro perché finiscano in spam. Non riguarda Mailgun, ma va sistemato:
- **Microsoft 365**: Defender → Email authentication → DKIM → `sibyllanetwork.com` → Enable, poi i due CNAME
  `selector1._domainkey` / `selector2._domainkey` su Aruba;
- **Aruba** (se `noreply@` parte da lì): attivare la firma DKIM dal pannello della posta.

## 3. Mittente, destinatario, risposta

| Campo | Valore | Regola |
|---|---|---|
| `from` | `"{Nome struttura} via Sibylla" <preventivi@mail.sibyllanetwork.com>` | Indirizzo **sempre** su un dominio verificato in Mailgun. Il nome dell'hotel va solo nel nome visualizzato. Se in Configura servizio c'è un *Nome del mittente*, si usa quello seguito da «via Sibylla» |
| `h:Reply-To` | campo `replyTo` della richiesta: *Rispondi a* di Configura servizio, altrimenti l'email nel footer del template, altrimenti quella in anagrafica | Il cliente che risponde scrive all'hotel. Niente `noreply@` |
| `to` | `"{Cliente}" <email del preventivo>` | Uno solo. Niente CC verso altri clienti |
| `bcc` | *Copia nascosta all'hotel* di Configura servizio, se c'è | Per archiviare ogni mail inviata. Solo indirizzi dell'hotel |
| `subject` | quello proposto dalla pagina, modificabile dall'utente | Niente tutto maiuscolo, niente `!!!`, niente "GRATIS" |

Nel nome visualizzato vanno tolti `"`, `<`, `>`, `,` e gli a capo.

**Altri mittenti dello stesso servizio** (stesso dominio, già coperto dalla firma):
- `ordini@mail.sibyllanetwork.com`: ordini ai fornitori;
- `notifiche@mail.sibyllanetwork.com`: avvisi di sistema.

## 4. Endpoint di invio

### 4.1 Rotta

`POST /Sibylla/sales/preventivi/Invia` (autenticato, JWT come le altre rotte `/Sibylla/*`). La chiama
`spedisciMail.ts`.

### 4.2 Richiesta (già inviata così dalla pagina)

```json
{
  "idOperazione": "6f1c…",
  "preventivo": { "id": "…", "codice": "PS-2026-0142", "struttura": "Hotel Bellavista", "cliente": "Mario Rossi",
                  "email": "mario.rossi@example.com", "lingua": "it", "validita": "2026-12-15", "proposte": [ … ] },
  "tipo": "preventivo",
  "prova": false,
  "oggetto": "La tua proposta di soggiorno · Hotel Bellavista",
  "html": "<!DOCTYPE html>… <img src=\"cid:img1.3f9a2c1b@mail.sibyllanetwork.com\" …> …",
  "testo": "Gentile Mario Rossi, …",
  "replyTo": "booking@hotelbellavista.it",
  "mittente": { "nome": "Hotel Bellavista via Sibylla", "copiaNascosta": "archivio@hotelbellavista.it",
                "dominio": null, "email": null },
  "immagini": [
    { "cid": "img1.3f9a2c1b@mail.sibyllanetwork.com", "mime": "image/png", "base64": "iVBORw0KGgo…", "nome": "immagine-1.png" }
  ]
}
```

| Campo | Note |
|---|---|
| `idOperazione` | La pagina la riusa finché l'invio non riesce. Se arriva di nuovo, **non** si spedisce una seconda mail: si restituisce l'esito della prima con `duplicato: true` |
| `preventivo` | Istantanea del preventivo (`PreventivoSoggiorno`, `src/store/usePreventiviSoggiornoStore.ts`). Finché i preventivi vivono solo nel browser, il Portal la **salva** qui: servirà alla pagina pubblica (§ 7) |
| `tipo` | `preventivo` · `conferma` · `rifiuto` (pagamento non riuscito) |
| `prova` | `true` = mail di prova dall'editor dei template: si spedisce, ma il preventivo non si salva e non cambia stato |
| `html` | La mail già impaginata e già controllata dalla pagina (`controllaMail`, § 9) |
| `testo` | Versione in testo semplice, già ricavata dalla pagina |
| `replyTo` | Email per le risposte: *Rispondi a* di Configura servizio, altrimenti l'email della struttura (§ 3) |
| `mittente` | Da Configura servizio: `nome` già nella forma «… via Sibylla», `copiaNascosta` (→ `bcc`), e il dominio proprio (`dominio`, `email`) se la struttura l'ha attivato. Il Portal usa `dominio`/`email` **solo** se quel dominio è verificato e attivo in Mailgun (§ 2.5); altrimenti il `from` resta `preventivi@mail.sibyllanetwork.com` |
| `immagini` | Immagini interne già ritagliate e convertite (JPEG/PNG), richiamate nell'HTML con `src="cid:…"` (§ 4.4) |

### 4.3 Controlli prima dell'invio (il Portal non deve diventare un "relay" aperto)

- Il destinatario è **solo** `preventivo.email`: non esiste un campo `to` libero.
- L'utente deve avere accesso alla struttura del preventivo.
- `html`:
  - niente `data:` o `.svg` nelle `src`;
  - ogni `src="cid:…"` deve avere la sua immagine in `immagini`;
  - niente link `#accetta-` o `#paga-` e niente attributi `data-accetta` / `data-paga`.

  Se una regola non è rispettata, la richiesta si rifiuta con «La mail non è pronta per l'invio: ricarica la pagina e
  riprova.».
- `html` sotto i **100 KB**: oltre i 102 KB Gmail taglia la mail. Le immagini non contano in questo limite.
- `immagini`: solo `image/png`, `image/jpeg`, `image/gif`; al massimo 10, 1 MB ciascuna, 5 MB in totale.
- Limite di frequenza: al massimo **30 invii al minuto per struttura** e 3 per lo stesso preventivo in 10 minuti.
- **Indirizzi bloccati.** Mailgun accetta anche le mail verso indirizzi nelle sue liste di soppressione e poi le
  scarta in silenzio (evento `failed`, motivo `suppress-bounce` / `suppress-complaint`). Per dare subito
  all'utente un messaggio chiaro, prima dell'invio il Portal controlla con la Private API key:
  - `GET https://api.eu.mailgun.net/v3/mail.sibyllanetwork.com/bounces/{email}`
  - `GET https://api.eu.mailgun.net/v3/mail.sibyllanetwork.com/complaints/{email}`

  `200` = indirizzo bloccato (messaggio del § 4.6); `404` = libero. L'esito si tiene in cache per 10 minuti.

### 4.4 Chiamata a Mailgun

`POST https://api.eu.mailgun.net/v3/mail.sibyllanetwork.com/messages`
- autenticazione **Basic**: utente `api`, password la **Domain Sending Key**;
- corpo `multipart/form-data`.

| Campo | Valore |
|---|---|
| `from` | `"Hotel Bellavista via Sibylla" <preventivi@mail.sibyllanetwork.com>` |
| `to` | `"Mario Rossi" <mario.rossi@example.com>` |
| `bcc` | copia nascosta dell'hotel, se configurata (§ 3) |
| `subject` | l'oggetto |
| `html` | l'HTML con i `cid` accorciati (vedi sotto) |
| `text` | il testo semplice |
| `h:Reply-To` | email della struttura |
| `inline` | **un campo per immagine**, file binario. Il **nome del file è il Content-ID**: `img1.png`, `img2.jpg`… |
| `o:tag` | `preventivo` / `conferma` / `rifiuto` (gli altri flussi: `ordine`, `notifica`). Pochi tag stabili: niente codici o id |
| `v:preventivo_id`, `v:codice`, `v:tipo` | variabili personalizzate: tornano in tutti i webhook in `user-variables`. Solo identificativi, **mai** email o nomi |
| `o:tracking-clicks` | `no` |
| `o:tracking-opens` | `yes` |
| `o:testmode` | `yes` **solo in Staging** (§ 4.5): Mailgun accetta la mail ma non la consegna |

**Content-ID delle immagini.** Per Mailgun il Content-ID è il nome del file allegato in `inline`. I `cid` della
pagina hanno la forma `img1.3f9a2c1b@mail.sibyllanetwork.com`, corretta per i file `.eml`. Il Portal li rinomina
`img1.png`, `img2.jpg`… sia nei file `inline` sia negli `src="cid:…"` dell'HTML (`AccorciaCid`, § 10). Le immagini
**non** vanno in `attachment`: comparirebbero come allegati da scaricare.

Mailgun aggiunge da solo `Message-Id`, `Date` e la firma DKIM. **Non** aggiungere `List-Unsubscribe`: non è una mail
promozionale.

Risposta `200`:
```json
{ "id": "<20261202144107.1a2b3c4d5e6f@mail.sibyllanetwork.com>", "message": "Queued. Thank you." }
```
`id` è il Message-Id: va salvato col preventivo. Lega i webhook all'invio, insieme a `v:preventivo_id`.

### 4.5 Configurazione per ambiente

| Chiave | Esempio | Dove |
|---|---|---|
| `Email:Mailgun:BaseUrl` | `https://api.eu.mailgun.net/` | `appsettings` (**sempre** l'indirizzo EU) |
| `Email:Mailgun:Dominio` | `mail.sibyllanetwork.com` | `appsettings` |
| `Email:Mailgun:SendingKey` | (segreto) | Key Vault / variabili d'ambiente |
| `Email:Mailgun:ApiKey` | (segreto: Private API key, § 1.6) | Key Vault |
| `Email:Mailgun:WebhookSigningKey` | (segreto) | Key Vault |
| `Email:Mailgun:TestMode` | `true` in Staging, `false` in Produzione | `appsettings` |
| `Email:Mittenti:Preventivi` | `preventivi@mail.sibyllanetwork.com` | `appsettings` |
| `Email:SoloDomini` (Staging) | `sibyllanetwork.com` | Rete di sicurezza: se valorizzata, si spedisce solo a questi domini; gli altri si scartano e si scrive nel log |

### 4.6 Risposta alla pagina

```json
{ "success": true, "messageId": "<20261202144107.1a2b…@mail.sibyllanetwork.com>", "inviatoIl": "2026-12-02T14:41:07Z", "duplicato": false }
```

Errori: `success: false`, e la pagina mostra il `messaggio` così com'è.

| Caso | Messaggio |
|---|---|
| Email del cliente non valida (controllo locale, o `400` di Mailgun su `to`) | «L'email del cliente non è valida: correggila e riprova.» |
| Indirizzo nelle liste `bounces` o `complaints` (§ 4.3) | «Questo indirizzo ha rifiutato una mail precedente o l'ha segnalata come spam: contatta il cliente in un altro modo.» |
| Mail non conforme (§ 4.3) | «La mail non è pronta per l'invio: ricarica la pagina e riprova.» |
| `401` / `403` (chiave errata), `404` (dominio non trovato o in un'altra regione), dominio non attivo | «Mail non inviata: il servizio di posta non è configurato correttamente.» + **errore nel log** |
| `429` di Mailgun o limite di frequenza del Portal | «Troppi invii ravvicinati: riprova tra qualche minuto.» |
| Mailgun non raggiungibile / `5xx` | «Mail non inviata: riprova tra qualche minuto.» (stato del preventivo invariato) |

Nei log applicativi **non** vanno né corpo della mail né indirizzi: solo Message-Id, codice del preventivo ed esito.

## 5. Contenuto della mail: le regole per non finire in spam

La pagina le rispetta già (§ 9); il Portal le **ricontrolla** (§ 4.3).

- **HTML e testo semplice** insieme.
- `<!DOCTYPE html>`, `lang`, UTF-8; tabella a larghezza fissa per Outlook; immagini con `width`/`height` in pixel e
  `alt`.
- Immagini **interne** (`cid:`) o in **https**; mai `data:` e mai SVG.
- Il testo deve contare più delle immagini.
- Niente link accorciati; link solo in https, `mailto:` o `tel:`, verso domini coerenti (il nostro, il sito e i social
  dell'hotel).
- **Nessun allegato**: il preventivo si consulta dalla mail e, in fase 2, dalla pagina pubblica.
- Tracciamento dei click spento (§ 1.7).

## 6. (non serve) Ospitare le immagini

Con Mailgun le immagini viaggiano dentro la mail (§ 4.4): **non** serve un endpoint di caricamento né uno spazio
pubblico per le immagini delle mail.

## 7. Pulsanti della mail e pagina pubblica di accettazione

**Fase 1 (oggi).** Nella mail vera «Accetta la proposta» apre una **risposta all'email della struttura** con
l'oggetto già scritto: «Accetto la proposta A del preventivo PS-2026-0142», nelle 6 lingue. «Riprova il pagamento»
fa lo stesso. Se la struttura non ha un'email, al posto del pulsante c'è la frase «Per accettare la proposta A
rispondi a questa mail». Il Portal non deve fare nulla.

**Fase 2.** Una **pagina pubblica** al posto della risposta via mail:

```
{Indirizzo della pagina pubblica}/p/{token}                    → il preventivo, consultabile e stampabile
{Indirizzo della pagina pubblica}/p/{token}?proposta={id}      → la proposta scelta: extra, termini, pagamento Nexi
```

- *Indirizzo della pagina pubblica* e *Validità dei link* sono già in Configura servizio, per struttura.
- `token`: casuale, almeno 128 bit, uno per preventivo, salvato col preventivo. Scade dopo la validità; dopo la
  scadenza la pagina mostra «Questa proposta è scaduta: contatta {struttura}».
- Nessun login: la pagina mostra solo quel preventivo.
- Scelta, extra, termini e pagamento aggiornano il preventivo come fa oggi l'anteprima (`accettata`, `extraScelti`,
  `terminiAccettati`, `pagamenti`) e avvisano l'hotel nel Centro notifiche.
- Il Portal restituisce il `token` nella risposta di invio; la pagina lo usa per comporre i link al posto delle
  risposte via mail (`mailHtml` in `soggiorno.ts`, funzioni `attrAccetta` / `attrPaga`).

## 8. Webhook di Mailgun

### 8.1 Configurazione

Mailgun → *Sending → Webhooks* (dominio `mail.sibyllanetwork.com`, regione EU), un URL per evento, tutti verso
`POST https://<proxy>/Sibylla/email/mailgun/Webhook`. Eventi: **Delivered**, **Permanent failure**, **Temporary
failure**, **Spam complaints**, **Opened**.

La rotta è **pubblica** nel Proxy (niente JWT): la protegge la firma. Risponde `200` in fretta; con un errore
Mailgun ritenta per alcune ore.

### 8.2 Formato e firma

Corpo JSON:

```json
{
  "signature": { "timestamp": "1764686467", "token": "8a1b…(50 caratteri)", "signature": "3f2a…(hex)" },
  "event-data": {
    "event": "failed",
    "severity": "permanent",
    "reason": "bounce",
    "id": "Ase7i2zsRYeDXztHGENqRA",
    "timestamp": 1764686467.412,
    "recipient": "mario.rossi@example.com",
    "delivery-status": { "code": 550, "message": "5.1.1 User unknown", "description": "" },
    "message": { "headers": { "message-id": "20261202144107.1a2b3c4d5e6f@mail.sibyllanetwork.com" } },
    "tags": [ "preventivo" ],
    "user-variables": { "preventivo_id": "…", "codice": "PS-2026-0142", "tipo": "preventivo" }
  }
}
```

**Verifica obbligatoria**, prima di qualunque effetto. Se uno dei tre controlli fallisce si risponde `403`:
1. `signature.signature` deve essere uguale all'HMAC-SHA256 (hex, minuscolo) di `timestamp + token`, con chiave la
   **HTTP webhook signing key**. Il confronto va fatto a tempo costante;
2. `timestamp` entro **5 minuti** dall'ora del server;
3. `token` mai visto prima: va tenuto 10 minuti in cache, contro le richieste ripetute.

Lo stesso evento può arrivare due volte: l'elaborazione è idempotente su `event-data.id`.

### 8.3 Effetti

Il preventivo si trova con `user-variables.preventivo_id`, e in subordine col Message-Id salvato all'invio.

| Evento (`event` / `severity`) | Effetto sul preventivo | Avviso all'hotel (Centro notifiche) |
|---|---|---|
| `delivered` | `consegnatoIl` = `timestamp` | — |
| `opened` (solo il primo) | `lettoIl` = `timestamp` | — |
| `failed` / `permanent` | stato **Non recapitato**, motivo leggibile da `delivery-status.message` o `reason` | «Il preventivo {codice} per {cliente} non è stato recapitato: l'indirizzo {email} non esiste o rifiuta le mail. Correggi l'email e invia di nuovo.» |
| `failed` / `permanent` con `reason` `suppress-bounce` / `suppress-complaint` | come sopra, motivo «indirizzo bloccato da un rifiuto precedente» | come sopra |
| `failed` / `temporary` | nessun cambio di stato: Mailgun ritenta da solo | — |
| `complained` | stato invariato, `segnalatoSpam: true` | «{cliente} ha segnalato come spam la mail del preventivo {codice}: non inviare altre mail a questo indirizzo.» |

Ogni evento si scrive anche in una tabella di storico degli invii (`email_invii`: `message_id`, `preventivo_id`,
`tipo`, `evento`, `quando`, `dettaglio`), utile all'assistenza.

### 8.4 Liste di soppressione

Mailgun aggiunge da solo gli indirizzi a **Bounces** dopo un rifiuto permanente e a **Complaints** dopo una
segnalazione di spam. Gli invii successivi vengono scartati (§ 4.3). Togliere un indirizzo
(`DELETE /v3/{dominio}/bounces/{email}`, o dal pannello) si fa solo se il cliente lo chiede esplicitamente, e solo
dopo un rimbalzo, **mai** dopo una segnalazione di spam.

## 9. Frontend: cosa fa già

Tutto in `src/modules/sales/preventivi/CreaPreventivo/`:

- **`soggiorno.ts` → `mailHtml(pr, { …, invio: true })`**: la mail da spedire.
  - `<!DOCTYPE html>`, `lang`, UTF-8, meta per Apple Mail e Outlook;
  - testo d'anteprima (preheader) nascosto;
  - tabella a larghezza fissa per Outlook (commenti `<!--[if mso]>`);
  - foto con `width`/`height` in pixel e `alt`;
  - pulsanti come risposta all'hotel (§ 7, fase 1).
- **`mailInvio.ts`**:
  - `preparaMail`: immagini `data:` e SVG ritagliate alla misura in cui compaiono, convertite in JPEG/PNG,
    deduplicate e passate come immagini interne `cid:`;
  - `testoDaHtml`: la versione in testo semplice;
  - `controllaMail`: le regole del § 4.3 e del § 5, verificate sull'HTML finale;
  - senza Portal, il file `.eml` è un messaggio MIME completo: `multipart/alternative` (testo +
    `multipart/related` con HTML e immagini), `Date`, `Message-ID`, `Reply-To`, RFC 2047, quoted-printable.
- **`spedisciMail.ts`**: con `REACT_APP_API_URL` chiama `POST /Sibylla/sales/preventivi/Invia` col corpo del § 4.2.
  - La mail parte solo se `controllaMail` non trova problemi.
  - Lo stato del preventivo diventa «Inviato» solo con `success: true`; altrimenti il `messaggio` compare in un
    avviso e il preventivo resta invariato.
  - La stessa `idOperazione` si riusa finché l'invio non riesce.
  - Senza Portal si scarica il `.eml`.

Verificato su tutti i template pronti, per preventivo, conferma e pagamento non riuscito, con e senza email della
struttura: nessun problema da `controllaMail`, nessun difetto MIME (parser `email` di Python), HTML tra 5 e 22 KB.
Provato anche contro un Portal finto: invio riuscito, invio rifiutato, e mail con i pulsanti dell'anteprima bloccata
prima della chiamata.

**Da fare lato frontend più avanti:**
- link alla pagina pubblica (§ 7, fase 2);
- stati «Consegnato», «Letto» e «Non recapitato», letti dai campi aggiornati dal webhook;
- in Configura servizio, i record DNS veri del dominio della struttura e il loro stato di verifica (§ 2.5).

**Configura servizio** (`src/modules/sales/preventivi/ConfiguraServizio/`, store `useConfigInvioMailStore`, v2) è
allineata al servizio unico:
- niente casella SMTP, niente scelta del servizio, niente chiavi API: le mail partono sempre dal servizio di
  Sibylla;
- per struttura si sceglie nome del mittente, *Rispondi a* e copia nascosta, con l'anteprima di come la mail
  appare al cliente;
- facoltativo il dominio proprio;
- la mail di prova parte dal Portal (o si scarica come `.eml` senza Portal).

## 10. Codice di riferimento (.NET)

Servizio comune, registrato una volta e usato da preventivi, ordini e notifiche.

```csharp
// SibyllaApi/Services/Email/IServizioEmail.cs
public sealed record ImmagineInterna(string Cid, string Mime, string Base64);

public sealed record MailInUscita(
    string MittenteIndirizzo, string MittenteNome,
    string DestinatarioIndirizzo, string? DestinatarioNome,
    string? RispondiA, string? CopiaNascosta,
    string Oggetto, string Html, string Testo,
    string Tag, IReadOnlyDictionary<string, string> Variabili,
    IReadOnlyList<ImmagineInterna>? Immagini = null);

public sealed record EsitoInvio(bool Ok, string? MessageId, string? Codice, string? Errore);

public interface IServizioEmail
{
    Task<EsitoInvio> InviaAsync(MailInUscita mail, CancellationToken ct = default);
    /// true se l'indirizzo è nelle liste bounces/complaints (§ 4.3).
    Task<bool> BloccatoAsync(string email, CancellationToken ct = default);
}
```

```csharp
// SibyllaApi/Services/Email/ServizioEmailMailgun.cs
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

public sealed class ServizioEmailMailgun(HttpClient http, IConfiguration cfg, ILogger<ServizioEmailMailgun> log)
    : IServizioEmail
{
    // http.BaseAddress = https://api.eu.mailgun.net/ ; timeout 20 s (Program.cs)
    string Dominio => cfg["Email:Mailgun:Dominio"]!;

    static string Pulisci(string s) => Regex.Replace(s, "[\"<>,\\r\\n]", " ").Trim();
    static string Indirizzo(string email, string? nome) =>
        string.IsNullOrWhiteSpace(nome) ? email : $"\"{Pulisci(nome)}\" <{email}>";
    static AuthenticationHeaderValue Basic(string chiave) =>
        new("Basic", Convert.ToBase64String(Encoding.ASCII.GetBytes($"api:{chiave}")));

    /// I cid della pagina (img1.3f9a…@mail.sibyllanetwork.com) diventano img1.png, img2.jpg…:
    /// per Mailgun il Content-ID è il nome del file "inline".
    public static (string Html, List<(string Nome, string Mime, byte[] Dati)> File) AccorciaCid(string html, IReadOnlyList<ImmagineInterna>? imgs)
    {
        var file = new List<(string, string, byte[])>();
        if (imgs is null) return (html, file);
        for (var i = 0; i < imgs.Count; i++)
        {
            var ext = imgs[i].Mime switch { "image/jpeg" => "jpg", "image/gif" => "gif", _ => "png" };
            var nome = $"img{i + 1}.{ext}";
            html = html.Replace($"cid:{imgs[i].Cid}", $"cid:{nome}");
            file.Add((nome, imgs[i].Mime, Convert.FromBase64String(imgs[i].Base64)));
        }
        return (html, file);
    }

    public async Task<EsitoInvio> InviaAsync(MailInUscita m, CancellationToken ct = default)
    {
        var soloDomini = cfg["Email:SoloDomini"];
        if (!string.IsNullOrEmpty(soloDomini) &&
            !soloDomini.Split(',').Any(d => m.DestinatarioIndirizzo.EndsWith("@" + d.Trim(), StringComparison.OrdinalIgnoreCase)))
        {
            log.LogInformation("Invio scartato in Staging (tag {Tag})", m.Tag);
            return new EsitoInvio(true, "staging-scartato", null, null);
        }

        var (html, inline) = AccorciaCid(m.Html, m.Immagini);
        using var form = new MultipartFormDataContent
        {
            { new StringContent(Indirizzo(m.MittenteIndirizzo, m.MittenteNome)), "from" },
            { new StringContent(Indirizzo(m.DestinatarioIndirizzo, m.DestinatarioNome)), "to" },
            { new StringContent(m.Oggetto), "subject" },
            { new StringContent(html), "html" },
            { new StringContent(m.Testo), "text" },
            { new StringContent(m.Tag), "o:tag" },
            { new StringContent("no"), "o:tracking-clicks" },
            { new StringContent("yes"), "o:tracking-opens" },
        };
        if (!string.IsNullOrWhiteSpace(m.RispondiA)) form.Add(new StringContent(m.RispondiA!), "h:Reply-To");
        if (!string.IsNullOrWhiteSpace(m.CopiaNascosta)) form.Add(new StringContent(m.CopiaNascosta!), "bcc");
        if (cfg.GetValue<bool>("Email:Mailgun:TestMode")) form.Add(new StringContent("yes"), "o:testmode");
        foreach (var (k, v) in m.Variabili) form.Add(new StringContent(v), $"v:{k}");
        foreach (var (nome, mime, dati) in inline)
        {
            var f = new ByteArrayContent(dati);
            f.Headers.ContentType = new MediaTypeHeaderValue(mime);
            form.Add(f, "inline", nome);
        }

        using var req = new HttpRequestMessage(HttpMethod.Post, $"v3/{Dominio}/messages") { Content = form };
        req.Headers.Authorization = Basic(cfg["Email:Mailgun:SendingKey"]!);

        try
        {
            using var res = await http.SendAsync(req, ct);
            var body = await res.Content.ReadAsStringAsync(ct);
            if (res.IsSuccessStatusCode)
            {
                var id = JsonDocument.Parse(body).RootElement.GetProperty("id").GetString();
                return new EsitoInvio(true, id, null, null);
            }
            var codice = res.StatusCode switch
            {
                HttpStatusCode.BadRequest => "richiesta",
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.NotFound => "configurazione",
                HttpStatusCode.TooManyRequests => "frequenza",
                _ => "servizio",
            };
            if (codice == "configurazione") log.LogError("Mailgun: HTTP {Status}, servizio da configurare (tag {Tag})", (int)res.StatusCode, m.Tag);
            else log.LogWarning("Mailgun: HTTP {Status} (tag {Tag})", (int)res.StatusCode, m.Tag);
            return new EsitoInvio(false, null, codice, null);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning(ex, "Mailgun non raggiungibile (tag {Tag})", m.Tag);
            return new EsitoInvio(false, null, "servizio", "non raggiungibile");
        }
    }

    public async Task<bool> BloccatoAsync(string email, CancellationToken ct = default)
    {
        foreach (var lista in new[] { "bounces", "complaints" })
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, $"v3/{Dominio}/{lista}/{Uri.EscapeDataString(email)}");
            req.Headers.Authorization = Basic(cfg["Email:Mailgun:ApiKey"]!);
            using var res = await http.SendAsync(req, ct);
            if (res.StatusCode == HttpStatusCode.OK) return true;
        }
        return false;
    }
}
```

```csharp
// Program.cs
builder.Services.AddHttpClient<IServizioEmail, ServizioEmailMailgun>(c =>
{
    c.BaseAddress = new Uri(builder.Configuration["Email:Mailgun:BaseUrl"] ?? "https://api.eu.mailgun.net/");
    c.Timeout = TimeSpan.FromSeconds(20);
});
```

Webhook: verifica della firma ed elaborazione.

```csharp
// SibyllaApi/Controllers/MailgunWebhookController.cs (rotta pubblica nel Proxy, § 8.1)
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;

[ApiController]
[Route("Sibylla/email/mailgun/Webhook")]
public sealed class MailgunWebhookController(IConfiguration cfg, IMemoryCache cache, IEventiEmail eventi) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Ricevi([FromBody] JsonElement corpo)
    {
        var sig = corpo.GetProperty("signature");
        var timestamp = sig.GetProperty("timestamp").GetString()!;
        var token = sig.GetProperty("token").GetString()!;
        var firma = sig.GetProperty("signature").GetString()!;

        using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(cfg["Email:Mailgun:WebhookSigningKey"]!));
        var atteso = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(timestamp + token))).ToLowerInvariant();
        var recente = long.TryParse(timestamp, out var ts) && Math.Abs(DateTimeOffset.UtcNow.ToUnixTimeSeconds() - ts) <= 300;
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(atteso), Encoding.ASCII.GetBytes(firma))
            || !recente || cache.TryGetValue($"mg-token:{token}", out _))
            return StatusCode(403);
        cache.Set($"mg-token:{token}", true, TimeSpan.FromMinutes(10));

        var e = corpo.GetProperty("event-data");
        string? Prop(JsonElement el, string nome) => el.TryGetProperty(nome, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
        var uv = e.TryGetProperty("user-variables", out var u) ? u : default;
        var dettaglio = e.TryGetProperty("delivery-status", out var ds) ? Prop(ds, "message") : null;

        // Idempotente su event-data.id: applica gli effetti del § 8.3
        await eventi.RegistraAsync(
            id: Prop(e, "id")!,
            evento: Prop(e, "event")!,
            gravita: Prop(e, "severity"),
            motivo: Prop(e, "reason"),
            quando: DateTimeOffset.FromUnixTimeMilliseconds((long)(e.GetProperty("timestamp").GetDouble() * 1000)),
            preventivoId: uv.ValueKind == JsonValueKind.Object ? Prop(uv, "preventivo_id") : null,
            dettaglio: dettaglio);
        return Ok();
    }
}
```

## 11. Prove e messa in produzione

### 11.1 Casi di prova (Staging, `TestMode` attivo salvo dove indicato)

| # | Caso | Atteso |
|---|---|---|
| 1 | Invio con `o:testmode` | Risposta `200` «Queued», evento visibile nei log di Mailgun, nessuna mail recapitata |
| 2 | Invio vero (`TestMode` spento) a una casella interna | Mail in **Posta in arrivo**; mittente «Hotel … via Sibylla»; «Rispondi» scrive all'hotel; immagini visibili nel corpo e nessun allegato in elenco |
| 3 | Intestazioni della mail ricevuta (Gmail: ⋮ → *Mostra originale*) | `SPF: PASS` (`mail.sibyllanetwork.com`), `DKIM: PASS` con `d=mail.sibyllanetwork.com`, `DMARC: PASS` |
| 4 | mail-tester.com (si invia all'indirizzo che il sito fornisce) | Punteggio **≥ 9/10** |
| 5 | Stessa `idOperazione` due volte | Una sola mail; seconda risposta con `duplicato: true` |
| 6 | `html` con `data:`, `#accetta-` o un `cid:` senza immagine | Rifiutato col messaggio del § 4.3, nessuna chiamata a Mailgun |
| 7 | Indirizzo inesistente su un dominio reale | Webhook `failed`/`permanent` → «Non recapitato» + notifica |
| 8 | Nuovo invio allo stesso indirizzo | Bloccato prima dell'invio (§ 4.3), messaggio del § 4.6 |
| 9 | Chiave errata o dominio nella regione sbagliata | «servizio di posta non configurato», errore nel log, preventivo invariato |
| 10 | Webhook con firma errata, `timestamp` vecchio o `token` ripetuto | `403`, nessun effetto |
| 11 | Lo stesso evento ricevuto due volte | Un solo effetto e una sola notifica |
| 12 | Preventivo con 3 proposte, foto e termini | HTML sotto i 100 KB, non troncato in Gmail |

Da controllare a mano in: Gmail (web e app), Outlook.com e Outlook desktop, Apple Mail/iCloud, Libero, Virgilio.

### 11.2 Prima settimana in Produzione

- **Volumi graduali**: il sottodominio è nuovo. Nei primi giorni solo alcune strutture pilota, poi tutte.
- **Google Postmaster Tools** (postmaster.google.com): aggiungere `mail.sibyllanetwork.com` e controllare reputazione
  e tasso di spam. Deve restare **sotto lo 0,1 %**, e mai oltre lo 0,3 %.
- In Mailgun, controllare ogni giorno *Reporting* e le liste *Bounces*/*Complaints*. Un tasso di rimbalzi alto vuol
  dire email dei clienti inserite male: va corretto nella pagina.

### 11.3 Ordine di rilascio

1. § 1 e § 2: account, DPA, DNS (si possono fare subito, in parallelo).
2. § 4 e § 8 in Staging con `TestMode` e `Email:SoloDomini`; prove 1–12.
3. Produzione con strutture pilota (§ 11.2), poi tutte. Il frontend è già collegato: basta `REACT_APP_API_URL`.
4. Gli altri flussi (ordini, notifiche) su `IServizioEmail`. Gli ordini hanno il PDF allegato: a `MailInUscita` si
   aggiunge `Allegati`, che diventano campi `attachment` (non `inline`).
5. Fase 2: pagina pubblica (§ 7) e dominio della struttura (§ 2.5).
