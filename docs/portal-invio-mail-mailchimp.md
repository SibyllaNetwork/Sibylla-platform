# Portal · Invio delle mail con Mailchimp Transactional (variante)

> **Come usare questo documento.** È la **variante Mailchimp** della scheda
> [portal-invio-mail-postmark.md](portal-invio-mail-postmark.md): stessa funzione, stesso endpoint verso la pagina,
> stesse regole su mittente, contenuto e controlli. Cambiano il servizio, i record DNS, la chiamata di invio e i
> webhook. Le parti comuni **non sono ripetute**: qui c'è il rimando al paragrafo della scheda Postmark. Si implementa
> **una sola** delle due varianti. Ultimo aggiornamento: **2 dicembre 2026**.
>
> **Mailchimp Transactional** (ex Mandrill) è un prodotto distinto dal Mailchimp delle newsletter: API e pannello
> sono su `mandrillapp.com`. Il Mailchimp "Marketing" (campagne a liste) **non** va usato per i preventivi.

---

## 0. In breve: cosa cambia rispetto a Postmark

| Tema | Postmark | Mailchimp Transactional |
|---|---|---|
| Account | Server Produzione + Staging | Piano Mailchimp a pagamento + componente Transactional; chiave API di produzione + **chiave di prova** per lo Staging |
| DNS | DKIM (TXT) + Return-Path (CNAME) | Verifica dominio (TXT) + DKIM (2 CNAME) + SPF; dominio di tracciamento facoltativo (§ 2) |
| Immagini della mail | caricate sul server e linkate in https (Postmark § 6) | **viaggiano dentro la mail** come immagini interne (`images`): l'endpoint di caricamento **non serve** (§ 4) |
| Invio | `POST api.postmarkapp.com/email` | `POST mandrillapp.com/api/1.0/messages/send` (§ 3) |
| Esito | `ErrorCode` | uno **stato per destinatario** (`sent`/`queued`/`rejected`/`invalid`) + `reject_reason` (§ 3.4) |
| Webhook | Basic auth | firma **`X-Mandrill-Signature`** (HMAC-SHA1), eventi in `mandrill_events` (§ 5) |
| Indirizzi bloccati | Suppressions | **Rejection list** (§ 5.3) |
| Dati | USA, DPA con clausole UE | USA (Intuit), DPA di Intuit Mailchimp con clausole UE: stesso punto privacy |

**Invariato** (scheda Postmark): mittente e `Reply-To` (§ 3), rotta `POST /Sibylla/sales/preventivi/Invia` con
richiesta, controlli anti-relay, idempotenza e messaggi d'errore (§ 4.1–4.3, § 4.6), regole del contenuto (§ 5),
pagina pubblica di accettazione (§ 7), effetti degli eventi sul preventivo e notifiche (§ 8.2), servizio comune
`IServizioEmail` (§ 10), prove (§ 11).

## Stato (2 dicembre 2026)

| Cosa | Stato |
|---|---|
| Mail generata dal frontend conforme (HTML, testo, immagini interne, intestazioni) | ✅ fatto (`mailInvio.ts`, scheda Postmark § 9) |
| Account Mailchimp + Transactional, DPA | 🆕 da fare (§ 1) |
| DNS di `mail.sibyllanetwork.com` per Mandrill | 🆕 da fare (§ 2) |
| `ServizioEmailMandrill`, endpoint, webhook | 🆕 da fare (§ 3–6) |

---

## 1. Account

1. Su mailchimp.com, account aziendale intestato a Sibylla Network, proprietario una casella condivisa. Serve un
   **piano a pagamento** (Standard o superiore): Transactional non si attiva sul piano gratuito.
2. **Transactional → attivare** e acquistare il primo blocco di invii. Si paga a blocchi: i prezzi vanno verificati
   sul sito al momento dell'acquisto.
3. Firmare il **DPA** di Intuit Mailchimp (Account → Settings → Data processing). I dati sono negli USA, con le
   clausole contrattuali standard UE. Va fatto vedere al consulente privacy, come per Postmark.
4. Su `mandrillapp.com` → **Settings → SMTP & API Info**:
   - una **API key di produzione**, `Sibylla Portal · Produzione`;
   - una **Test API key**, per lo Staging. Le chiamate rispondono come quelle vere ma **non spediscono nulla**, e i
     messaggi compaiono in *Outbound → Test mode*.
5. **Settings → Sending Defaults**:
   - *Track clicks*: **off**. Riscriverebbe i link con un dominio di Mandrill e peggiora il punteggio antispam;
   - *Track opens*: on, se si vuole lo stato «Letto»;
   - *Auto-generate plain-text*: **off**, perché il testo lo manda il Portal;
   - *Inline CSS*: off, perché gli stili sono già in linea.
6. Facoltativo: un **sottoaccount** (*Subaccounts*) per i preventivi, ad esempio `preventivi`, separato da ordini e
   notifiche. Volumi e reputazione si leggono separati, e un problema su un flusso non ferma gli altri. Si indica
   con `subaccount` nella chiamata (§ 3.2).

## 2. DNS su Aruba

Mandrill → **Settings → Sending Domains → Add** `mail.sibyllanetwork.com`. Il pannello mostra i valori esatti; la
forma è questa:

| Tipo | Nome (host) | Valore | A cosa serve |
|---|---|---|---|
| TXT | `mail` | `mandrill_verify.XXXXXXXXXXXX` (dato dal pannello) | **Verifica** che il dominio è nostro. In alternativa si verifica con una mail a una casella del dominio |
| CNAME | `mte1._domainkey.mail` | `dkim1.mandrillapp.com` | **DKIM**, prima chiave |
| CNAME | `mte2._domainkey.mail` | `dkim2.mandrillapp.com` | **DKIM**, seconda chiave (rotazione) |
| TXT | `mail` | `v=spf1 include:spf.mandrillapp.com ~all` | **SPF** del sottodominio. Se il sottodominio avesse già un SPF, si aggiunge l'`include` a quello esistente: mai due record SPF |

Il DMARC c'è già su `sibyllanetwork.com` (`p=quarantine`) e vale anche per il sottodominio.

**Attenzione all'allineamento.** Mandrill usa un proprio indirizzo per i rimbalzi, quindi l'SPF risulta
allineato al **suo** dominio, non al nostro. Il DMARC passa grazie al **DKIM**, firmato con
`d=mail.sibyllanetwork.com`. Per questo i due CNAME `mte1`/`mte2` sono **obbligatori prima del primo invio**: senza,
le mail falliscono il DMARC e con `p=quarantine` vanno in spam. Mandrill le segnala con `reject_reason: "unsigned"`
o le invia firmate col proprio dominio.

**Facoltativo ma consigliato: dominio di tracciamento.** Senza, il pixel delle aperture punta a un dominio di
Mandrill.

| Tipo | Nome | Valore |
|---|---|---|
| CNAME | `track.mail` | `mandrillapp.com` |

Poi in *Settings → Tracking & Return-Path Domains*: `track.mail.sibyllanetwork.com`.

Verifica: in *Sending Domains* le colonne **Verified domain**, **DKIM** e **SPF** devono essere verdi. Da terminale:

```bash
dig +short TXT mail.sibyllanetwork.com                      # mandrill_verify… e v=spf1 include:spf.mandrillapp.com
dig +short CNAME mte1._domainkey.mail.sibyllanetwork.com    # → dkim1.mandrillapp.com.
dig +short CNAME mte2._domainkey.mail.sibyllanetwork.com    # → dkim2.mandrillapp.com.
```

Resta valido il punto del DKIM sul dominio principale (scheda Postmark § 2.4).

## 3. Chiamata di invio

### 3.1 Dalla pagina al Portal

La rotta e la richiesta sono quelle della scheda Postmark (§ 4.1–4.2), con **un campo in più**: le immagini interne
prodotte da `preparaMail` (`src/modules/sales/preventivi/CreaPreventivo/mailInvio.ts`).

```json
{
  "idOperazione": "6f1c…", "preventivo": { … }, "tipo": "preventivo",
  "oggetto": "La tua proposta di soggiorno · Hotel Bellavista",
  "html": "<!DOCTYPE html>… <img src=\"cid:img1.3f9a2c1b@mail.sibyllanetwork.com\" …> …",
  "testo": "Gentile Mario Rossi, …",
  "replyTo": "booking@hotelbellavista.it",
  "immagini": [
    { "cid": "img1.3f9a2c1b@mail.sibyllanetwork.com", "mime": "image/png", "base64": "iVBORw0KGgo…", "nome": "immagine-1.png" }
  ]
}
```

Con Mailchimp **non serve** l'endpoint di caricamento immagini (Postmark § 6) e il controllo del Portal sulle immagini
cambia così:
- ammesse `src="cid:…"`, solo se il `cid` è in `immagini`, oltre agli `https://`;
- `data:` e SVG restano rifiutati;
- al massimo 10 immagini, 1 MB ciascuna, 5 MB in totale. Le immagini contano nel peso del messaggio ma **non** nei
  100 KB dell'HTML (il taglio di Gmail riguarda solo l'HTML).

### 3.2 Messaggio per Mandrill

`POST https://mandrillapp.com/api/1.0/messages/send` (JSON; la chiave va **nel corpo**, campo `key`):

```json
{
  "key": "<API key>",
  "message": {
    "subject": "La tua proposta di soggiorno · Hotel Bellavista",
    "from_email": "preventivi@mail.sibyllanetwork.com",
    "from_name": "Hotel Bellavista via Sibylla",
    "to": [ { "email": "mario.rossi@example.com", "name": "Mario Rossi", "type": "to" } ],
    "headers": { "Reply-To": "booking@hotelbellavista.it" },
    "html": "<!DOCTYPE html>… <img src=\"cid:img1\" …> …",
    "text": "Gentile Mario Rossi, …",
    "images": [ { "type": "image/png", "name": "img1", "content": "iVBORw0KGgo…" } ],
    "track_opens": true,
    "track_clicks": false,
    "auto_text": false,
    "auto_html": false,
    "inline_css": false,
    "url_strip_qs": false,
    "preserve_recipients": false,
    "view_content_link": false,
    "tags": [ "preventivo" ],
    "subaccount": "preventivi",
    "metadata": { "preventivo_id": "…", "codice": "PS-2026-0142", "tipo": "preventivo" }
  },
  "async": false
}
```

Note:
- **Nomi delle immagini**: per Mandrill `name` **è** il Content-ID. I `cid` della pagina hanno la forma
  `img1.3f9a2c1b@mail.sibyllanetwork.com` (corretta per i file `.eml`). Il Portal li accorcia in `img1`, `img2`, …
  sia in `images[].name` sia negli `src="cid:…"` dell'HTML (§ 6, `AccorciaCid`).
- `view_content_link: false`: niente link al contenuto della mail nel pannello Mandrill. Il contenuto ha dati
  personali, e chi gestisce il pannello vede solo metadati.
- `metadata`: solo identificativi, **mai** email o nomi. Tornano in tutti i webhook (§ 5) e si possono cercare nel
  pannello.
- `tags`: `preventivo`, `conferma`, `rifiuto` (e per gli altri flussi `ordine`, `notifica`). Mandrill consiglia
  pochi tag stabili: non vanno messi codici o id nei tag.
- Niente `List-Unsubscribe` (vedi Postmark § 4.4).

### 3.3 Configurazione per ambiente

| Chiave | Esempio | Dove |
|---|---|---|
| `Email:Mandrill:ApiKey` | (segreto: chiave **di prova** in Staging, vera in Produzione) | Key Vault / variabili d'ambiente |
| `Email:Mandrill:Subaccount` | `preventivi` (vuoto = nessuno) | `appsettings` |
| `Email:Mandrill:WebhookKey` | (segreto, dal pannello Webhooks) | Key Vault |
| `Email:Mandrill:WebhookUrl` | `https://<proxy>/Sibylla/email/mandrill/Webhook` | `appsettings`: **identico, carattere per carattere**, a quello registrato in Mandrill, perché entra nella firma |
| `Email:Mittenti:Preventivi` | `preventivi@mail.sibyllanetwork.com` | `appsettings` |
| `Email:SoloDomini` (Staging) | `sibyllanetwork.com` | come in Postmark § 4.5 (con la chiave di prova serve comunque come rete di sicurezza) |

### 3.4 Esito

Risposta `200`: un elemento per destinatario.

```json
[ { "email": "mario.rossi@example.com", "status": "sent", "_id": "abc123…", "reject_reason": null } ]
```

| `status` | Significato | Cosa fa il Portal |
|---|---|---|
| `sent` | consegnato al server del destinatario | `success: true`, `messageId` = `_id` |
| `queued` / `scheduled` | accodato, partirà a breve | `success: true` (l'esito vero arriva dal webhook) |
| `rejected` | non inviato, motivo in `reject_reason` | vedi tabella sotto |
| `invalid` | indirizzo non valido | «L'email del cliente non è valida: correggila e riprova.» |

| `reject_reason` | Messaggio alla pagina (`success: false`) |
|---|---|
| `hard-bounce`, `spam`, `unsub` | «Questo indirizzo ha rifiutato una mail precedente o l'ha segnalata come spam: contatta il cliente in un altro modo.» |
| `soft-bounce` | «La casella del cliente non accetta mail in questo momento: riprova più tardi.» |
| `invalid-sender`, `unsigned` | «Mail non inviata: il servizio di posta non è configurato correttamente.» + **errore nel log**: il dominio non è verificato o manca il DKIM (§ 2) |
| `test-mode-limit` | come sopra; nel log: «chiave di prova usata in Produzione o limite di prova superato» |
| `custom`, `rule`, altro | «Mail non inviata: riprova tra qualche minuto.» |

Errore della chiamata (HTTP 500, corpo `{ "status": "error", "code": …, "name": "…", "message": "…" }`):
- `Invalid_Key`, `PaymentRequired` (crediti finiti), `Unknown_Subaccount`, `ValidationError` → «Mail non inviata:
  il servizio di posta non è configurato correttamente.» + errore nel log col solo `name`;
- rete o timeout → «Mail non inviata: riprova tra qualche minuto.».

`PaymentRequired` blocca **tutti** gli invii: va previsto un avviso all'amministrazione quando i crediti scendono
(Mandrill → *Settings → Billing*, avviso sul saldo basso).

## 4. Immagini

Le immagini arrivano dalla pagina già pronte. `preparaMail` le ha:
- ritagliate alla misura in cui compaiono (Outlook non ritaglia);
- convertite: foto in JPEG, illustrazioni e loghi in PNG;
- deduplicate: la stessa illustrazione usata due volte è **una** sola immagine con due riferimenti.

Il Portal:
1. controlla tipo (`image/png`, `image/jpeg`, `image/gif`) e dimensioni (§ 3.1);
2. accorcia i `cid` (§ 3.2);
3. le passa in `message.images`.

**Non** vanno messe in `attachments`: comparirebbero come allegati da scaricare, e gli allegati pesano sul punteggio
antispam.

Le foto d'esempio con indirizzo `https://` (Unsplash) restano link esterni: sono ammesse.

## 5. Webhook

### 5.1 Configurazione

Mandrill → **Settings → Webhooks → Add a webhook**:
- URL: il valore di `Email:Mandrill:WebhookUrl`. La rotta `POST /Sibylla/email/mandrill/Webhook` è **pubblica** nel
  Proxy (niente JWT): la protegge la firma.
- Eventi: **Message Is Sent** (`send`), **Message Is Bounced** (`hard_bounce`), **Message Is Soft-Bounced**
  (`soft_bounce`), **Message Is Marked As Spam** (`spam`), **Message Is Rejected** (`reject`), **Message Is Opened**
  (`open`). Facoltativo: **Message Is Delayed** (`deferral`).
- Se si usano i sottoaccount: un webhook per sottoaccount, o uno solo senza filtro.

Quando si salva il webhook, Mandrill fa una richiesta **`HEAD`** all'URL: la rotta deve rispondere `200` anche a `HEAD`.

Dopo il salvataggio il pannello mostra la **chiave del webhook**: va in `Email:Mandrill:WebhookKey`.

### 5.2 Formato e firma

Mandrill invia `application/x-www-form-urlencoded` con un solo campo, `mandrill_events`: un **array JSON** di eventi,
anche più d'uno per chiamata.

**Firma** (`X-Mandrill-Signature`): base64 dell'HMAC-SHA1, con chiave `WebhookKey`, della stringa
`URL del webhook` + per ogni campo POST **in ordine alfabetico di nome**: `nome` + `valore`. Con il solo
`mandrill_events` la stringa è `WebhookUrl + "mandrill_events" + <valore grezzo, già decodificato dal form>`. Se non
coincide → `403`, nessun effetto. Il confronto va fatto a tempo costante.

Ogni evento:

```json
{
  "event": "hard_bounce",
  "ts": 1764672000,
  "_id": "abc123…",
  "msg": {
    "_id": "abc123…", "email": "mario.rossi@example.com", "state": "bounced",
    "bounce_description": "bad_mailbox", "diag": "smtp;550 5.1.1 User unknown",
    "metadata": { "preventivo_id": "…", "codice": "PS-2026-0142", "tipo": "preventivo" },
    "tags": [ "preventivo" ], "subaccount": "preventivi"
  }
}
```

Risposta sempre `200` in fretta: con un errore Mandrill ritenta per ore, raddoppiando gli intervalli. Lo stesso
evento può arrivare **due volte**: l'elaborazione va resa idempotente su `_id` + `event` (+ `ts` per `open`).

### 5.3 Effetti

Sono quelli della scheda Postmark § 8.2. Corrispondenza degli eventi:

| Evento Mandrill | Equivale a (Postmark § 8.2) |
|---|---|
| `send` | `Delivery` (Mandrill lo manda quando il server del destinatario accetta: `consegnatoIl` = `ts`) |
| `open` (solo il primo) | `Open` |
| `hard_bounce` | `Bounce` permanente → «Non recapitato» + notifica |
| `soft_bounce`, `deferral` | `Bounce` temporaneo → nessun cambio (Mandrill ritenta). Se `soft_bounce` si ripete, Mandrill lo trasforma da solo in rifiuto |
| `spam` | `SpamComplaint` → `segnalatoSpam` + notifica |
| `reject` | invio rifiutato in partenza (indirizzo nella Rejection list): «Non recapitato» con motivo |

**Rejection list.** Mandrill aggiunge da solo gli indirizzi dopo `hard_bounce`, `spam` o `unsub`; gli invii
successivi tornano `rejected`. Togliere un indirizzo (*Outbound → Rejection Blacklist*, o API
`rejects/delete`) si fa solo su richiesta esplicita del cliente e **mai** dopo una segnalazione di spam (come
Postmark § 8.3).

## 6. Codice di riferimento (.NET)

Implementa lo stesso `IServizioEmail` della scheda Postmark (§ 10), con le immagini interne in più.

```csharp
// SibyllaApi/Services/Email/IServizioEmail.cs: rispetto alla scheda Postmark, MailInUscita riceve le immagini
public sealed record ImmagineInterna(string Cid, string Mime, string Base64);

public sealed record MailInUscita(
    string MittenteIndirizzo, string MittenteNome,
    string DestinatarioIndirizzo, string? DestinatarioNome,
    string? RispondiA, string Oggetto, string Html, string Testo,
    string Tag, IReadOnlyDictionary<string, string> Metadata,
    IReadOnlyList<ImmagineInterna>? Immagini = null);
```

```csharp
// SibyllaApi/Services/Email/ServizioEmailMandrill.cs
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;

public sealed class ServizioEmailMandrill(HttpClient http, IConfiguration cfg, ILogger<ServizioEmailMandrill> log)
    : IServizioEmail
{
    // http.BaseAddress = https://mandrillapp.com/api/1.0/ ; timeout 20 s

    static string Pulisci(string s) => Regex.Replace(s, "[\"<>,\\r\\n]", " ").Trim();

    /// I cid della pagina (img1.3f9a…@mail.sibyllanetwork.com) diventano img1, img2… in HTML e immagini.
    public static (string Html, List<object> Images) AccorciaCid(string html, IReadOnlyList<ImmagineInterna>? imgs)
    {
        var lista = new List<object>();
        if (imgs is null) return (html, lista);
        for (var i = 0; i < imgs.Count; i++)
        {
            var nome = $"img{i + 1}";
            html = html.Replace($"cid:{imgs[i].Cid}", $"cid:{nome}");
            lista.Add(new { type = imgs[i].Mime, name = nome, content = imgs[i].Base64 });
        }
        return (html, lista);
    }

    public async Task<EsitoInvio> InviaAsync(MailInUscita m, CancellationToken ct = default)
    {
        var soloDomini = cfg["Email:SoloDomini"];
        if (!string.IsNullOrEmpty(soloDomini) &&
            !soloDomini.Split(',').Any(d => m.DestinatarioIndirizzo.EndsWith("@" + d.Trim(), StringComparison.OrdinalIgnoreCase)))
            return new EsitoInvio(true, "staging-scartato", null, null);

        var (html, images) = AccorciaCid(m.Html, m.Immagini);
        var subaccount = cfg["Email:Mandrill:Subaccount"];
        var headers = new Dictionary<string, string>();
        if (!string.IsNullOrWhiteSpace(m.RispondiA)) headers["Reply-To"] = m.RispondiA!;

        var corpo = new
        {
            key = cfg["Email:Mandrill:ApiKey"],
            message = new
            {
                subject = m.Oggetto,
                from_email = m.MittenteIndirizzo,
                from_name = Pulisci(m.MittenteNome),
                to = new[] { new { email = m.DestinatarioIndirizzo, name = Pulisci(m.DestinatarioNome ?? ""), type = "to" } },
                headers,
                html,
                text = m.Testo,
                images,
                track_opens = true,
                track_clicks = false,
                auto_text = false,
                auto_html = false,
                inline_css = false,
                url_strip_qs = false,
                preserve_recipients = false,
                view_content_link = false,
                tags = new[] { m.Tag },
                subaccount = string.IsNullOrWhiteSpace(subaccount) ? null : subaccount,
                metadata = m.Metadata,
            },
            async = false,
        };

        try
        {
            using var res = await http.PostAsJsonAsync("messages/send", corpo,
                new JsonSerializerOptions { DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull }, ct);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>(cancellationToken: ct);

            if (!res.IsSuccessStatusCode)
            {
                var nome = body.TryGetProperty("name", out var n) ? n.GetString() : "?";
                log.LogError("Mandrill: errore {Nome} (tag {Tag})", nome, m.Tag);
                return new EsitoInvio(false, null, null, nome);
            }

            var r = body[0];
            var stato = r.GetProperty("status").GetString();
            var id = r.TryGetProperty("_id", out var i) ? i.GetString() : null;
            if (stato is "sent" or "queued" or "scheduled") return new EsitoInvio(true, id, null, null);

            var motivo = r.TryGetProperty("reject_reason", out var rr) && rr.ValueKind == JsonValueKind.String ? rr.GetString() : stato;
            if (motivo is "invalid-sender" or "unsigned" or "test-mode-limit")
                log.LogError("Mandrill: configurazione da sistemare ({Motivo}, tag {Tag})", motivo, m.Tag);
            else
                log.LogWarning("Mandrill: invio rifiutato ({Motivo}, tag {Tag})", motivo, m.Tag);
            return new EsitoInvio(false, id, null, motivo);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            log.LogWarning(ex, "Mandrill non raggiungibile (tag {Tag})", m.Tag);
            return new EsitoInvio(false, null, null, "non raggiungibile");
        }
    }
}
```

```csharp
// Program.cs
builder.Services.AddHttpClient<IServizioEmail, ServizioEmailMandrill>(c =>
{
    c.BaseAddress = new Uri("https://mandrillapp.com/api/1.0/");
    c.Timeout = TimeSpan.FromSeconds(20);
});
```

Webhook: verifica della firma ed elaborazione.

```csharp
// SibyllaApi/Controllers/EmailWebhookController.cs (rotta pubblica nel Proxy, § 5.1)
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

[ApiController]
[Route("Sibylla/email/mandrill/Webhook")]
public sealed class MandrillWebhookController(IConfiguration cfg, IEventiEmail eventi) : ControllerBase
{
    [HttpHead]
    public IActionResult Verifica() => Ok();   // Mandrill controlla l'URL al salvataggio

    [HttpPost]
    [Consumes("application/x-www-form-urlencoded")]
    public async Task<IActionResult> Ricevi()
    {
        var form = await Request.ReadFormAsync();

        // URL + campi in ordine alfabetico (nome + valore)
        var sb = new StringBuilder(cfg["Email:Mandrill:WebhookUrl"]);
        foreach (var k in form.Keys.OrderBy(k => k, StringComparer.Ordinal))
            sb.Append(k).Append(form[k].ToString());

        using var hmac = new HMACSHA1(Encoding.UTF8.GetBytes(cfg["Email:Mandrill:WebhookKey"]!));
        var atteso = Convert.ToBase64String(hmac.ComputeHash(Encoding.UTF8.GetBytes(sb.ToString())));
        var ricevuto = Request.Headers["X-Mandrill-Signature"].ToString();
        if (!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(atteso), Encoding.ASCII.GetBytes(ricevuto)))
            return StatusCode(403);

        using var doc = JsonDocument.Parse(form["mandrill_events"].ToString());
        foreach (var e in doc.RootElement.EnumerateArray())
        {
            var tipo = e.GetProperty("event").GetString()!;
            var msg = e.GetProperty("msg");
            var id = msg.GetProperty("_id").GetString()!;
            var ts = DateTimeOffset.FromUnixTimeSeconds(e.GetProperty("ts").GetInt64());
            string? preventivoId = msg.TryGetProperty("metadata", out var md) && md.TryGetProperty("preventivo_id", out var p) ? p.GetString() : null;
            var dettaglio = msg.TryGetProperty("bounce_description", out var bd) ? bd.GetString() : null;
            // Idempotente su (id, tipo, ts): applica gli effetti della scheda Postmark § 8.2 secondo la tabella § 5.3
            await eventi.RegistraAsync(id, tipo, ts, preventivoId, dettaglio);
        }
        return Ok();
    }
}
```

## 7. Prove

Valgono i casi della scheda Postmark § 11.1 (punteggio mail-tester ≥ 9/10, controlli, idempotenza, 100 KB…), con
queste differenze:

| # | Caso | Atteso |
|---|---|---|
| M1 | Invio con la **chiave di prova** | Risposta `sent`, messaggio visibile in *Outbound → Test mode*, nessuna mail recapitata |
| M2 | Intestazioni della mail ricevuta (chiave vera, casella interna) | `DKIM: PASS` con **`d=mail.sibyllanetwork.com`** (non `mandrillapp.com`), `DMARC: PASS` |
| M3 | Mail con 3 immagini interne | Immagini visibili **nel corpo** in Gmail, Outlook e Apple Mail; nessun allegato in elenco |
| M4 | La stessa illustrazione usata in due camere | Una sola immagine in `images`, due riferimenti `cid:` nell'HTML |
| M5 | Dominio senza DKIM (Staging con dominio non verificato) | `rejected` / `unsigned` → messaggio «servizio non configurato» + errore nel log |
| M6 | Webhook con firma sbagliata | `403`, nessun effetto |
| M7 | Webhook `HEAD` | `200` |
| M8 | Lo stesso evento ricevuto due volte | Un solo effetto e una sola notifica |
| M9 | Indirizzo inesistente | `hard_bounce` → «Non recapitato» + notifica; nuovo invio → `rejected` / `hard-bounce` |
| M10 | Crediti esauriti (`PaymentRequired`) | Messaggio «servizio non configurato», errore nel log, avviso all'amministrazione |

### Messa in produzione

Ordine come in Postmark § 11.3, **saltando** l'endpoint delle immagini:

1. account, DPA, DNS;
2. servizio e webhook in Staging con la chiave di prova;
3. pagina pubblica di accettazione (Postmark § 7) e collegamento del frontend (Postmark § 9);
4. Produzione con strutture pilota, controllando ogni giorno *Outbound → Activity* e la reputazione in Mandrill
   (*Reputation*);
5. gli altri flussi (ordini, notifiche) su `IServizioEmail`.
