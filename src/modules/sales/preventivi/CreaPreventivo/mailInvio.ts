// ─── Mail del preventivo pronta per l'invio ───────────────────────────────────
//  Trasforma l'HTML della mail (mailHtml con `invio: true`) in un messaggio che
//  i filtri antispam e i client di posta accettano senza riserve:
//  • immagini: niente `data:` né SVG (Gmail e Outlook non li mostrano). Ogni
//    immagine si ritaglia alla misura esatta in cui compare (Outlook ignora
//    object-fit), si converte in JPEG/PNG e viaggia come parte "inline" con
//    Content-ID, sia nel file .eml sia nell'invio dal Portal (Mailgun `inline`,
//    docs/portal-invio-mail-mailgun.md § 4.4);
//  • versione in testo semplice accanto all'HTML (multipart/alternative);
//  • intestazioni complete: Date, Message-ID, MIME-Version, Content-Language,
//    oggetto e nomi codificati RFC 2047, corpo in quoted-printable;
//  • `controllaMail`: le regole del § 5 della scheda, verificate sull'HTML finale.

export interface ImmagineInline { cid: string; mime: string; base64: string; nome: string }
export interface MailPronta { html: string; testo: string; immagini: ImmagineInline[]; problemi: string[] }

/** Limite oltre il quale Gmail taglia la mail ("[Messaggio troncato]"). */
export const LIMITE_HTML_BYTE = 100 * 1024

const utf8 = (s: string) => new TextEncoder().encode(s)

function base64(bytes: Uint8Array) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...Array.from(bytes.subarray(i, i + 0x8000)))
  return btoa(bin)
}
const righe76 = (b64: string) => (b64.match(/.{1,76}/g) ?? []).join('\r\n')

/** Quoted-printable (RFC 2045): righe ≤ 76 caratteri, a capo CRLF, UTF-8. */
export function quotedPrintable(testo: string) {
  return testo.replace(/\r?\n/g, '\n').split('\n').map((riga) => {
    const b = utf8(riga)
    let out = ''
    let len = 0
    const push = (tok: string) => {
      if (len + tok.length > 75) { out += '=\r\n'; len = 0 }
      out += tok; len += tok.length
    }
    b.forEach((c, i) => {
      const ultimo = i === b.length - 1
      const stampabile = (c >= 33 && c <= 126 && c !== 61) || ((c === 32 || c === 9) && !ultimo)
      push(stampabile ? String.fromCharCode(c) : '=' + c.toString(16).toUpperCase().padStart(2, '0'))
    })
    return out
  }).join('\r\n')
}

/** Intestazione codificata RFC 2047 (UTF-8, base64), spezzata in parole da ≤ 75 caratteri. */
export function codificaIntestazione(s: string) {
  if (/^[\x20-\x7e]*$/.test(s)) return s
  const parole: string[] = []
  let pezzo = ''
  for (const ch of Array.from(s)) {
    if (utf8(pezzo + ch).length > 36) { parole.push(pezzo); pezzo = '' }
    pezzo += ch
  }
  if (pezzo) parole.push(pezzo)
  return parole.map((p) => `=?UTF-8?B?${base64(utf8(p))}?=`).join('\r\n ')
}

/** Indirizzo con nome visualizzato: "Nome" <email>, nome ripulito e codificato. */
export function indirizzo(email: string, nome?: string) {
  const n = (nome ?? '').replace(/["<>,\r\n]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!n) return email
  return /^[\x20-\x7e]*$/.test(n) ? `"${n}" <${email}>` : `${codificaIntestazione(n)} <${email}>`
}

const dataRfc5322 = (d = new Date()) => d.toUTCString().replace(/GMT$/, '+0000')
const idCasuale = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)

// ─── Immagini ────────────────────────────────────────────────────────────────

function carica(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

/**
 * Disegna l'immagine alla misura in cui compare nella mail (al doppio, per gli
 * schermi retina): `cover` ritaglia come object-fit, `contain` la adatta (loghi).
 */
async function rasterizza(src: string, w: number, h: number, modo: 'cover' | 'contain') {
  const img = await carica(src)
  const iw = img.naturalWidth || w || 600
  const ih = img.naturalHeight || h || 400
  const scala = 2
  let cw: number
  let ch: number
  if (modo === 'cover' && w && h) { cw = w; ch = h } else if (h) { ch = h; cw = Math.round((iw / ih) * h) } else { cw = w || iw; ch = Math.round((ih / iw) * cw) }
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(cw * scala)); cv.height = Math.max(1, Math.round(ch * scala))
  const ctx = cv.getContext('2d')!
  if (modo === 'cover') {
    const k = Math.max(cv.width / iw, cv.height / ih)
    const dw = iw * k
    const dh = ih * k
    ctx.drawImage(img, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh)
  } else {
    ctx.drawImage(img, 0, 0, cv.width, cv.height)
  }
  // Foto in JPEG (leggere); illustrazioni e loghi in PNG (bordi netti, trasparenza).
  const foto = /^data:image\/jpe?g/i.test(src)
  const mime = foto ? 'image/jpeg' : 'image/png'
  const dataUrl = cv.toDataURL(mime, 0.82)
  return { mime, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), w: Math.round(cw), h: Math.round(ch) }
}

// ─── Testo semplice ──────────────────────────────────────────────────────────

const BLOCCHI = new Set(['P', 'DIV', 'TR', 'TABLE', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'UL', 'OL', 'BR'])

/** Versione in testo semplice dell'HTML: righe, celle affiancate, link per esteso. */
export function testoDaHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: string[] = []
  const visita = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) { out.push((n.textContent ?? '').replace(/\s+/g, ' ')); return }
    if (n.nodeType !== Node.ELEMENT_NODE) return
    const el = n as HTMLElement
    if (['STYLE', 'SCRIPT', 'HEAD', 'TITLE', 'IMG'].includes(el.tagName) || el.hasAttribute('data-preheader')) return
    if (el.tagName === 'BR') { out.push('\n'); return }
    if (el.tagName === 'LI') out.push('\n- ')
    else if (BLOCCHI.has(el.tagName)) out.push('\n')
    if (el.tagName === 'TD') out.push('  ')
    if (el.tagName === 'A') {
      const href = el.getAttribute('href') ?? ''
      const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim()
      if (href.startsWith('mailto:')) {
        const [dest, q = ''] = href.slice(7).split('?')
        const oggetto = new URLSearchParams(q).get('subject')
        out.push(txt === dest || !dest ? txt : `${txt}: ${dest}${oggetto ? ` (${oggetto})` : ''}`)
      } else if (href.startsWith('tel:') || !href || href.startsWith('#') || txt === href) out.push(txt)
      else out.push(`${txt} <${href}>`)
      return
    }
    el.childNodes.forEach(visita)
    if (BLOCCHI.has(el.tagName)) out.push('\n')
  }
  visita(doc.body)
  return out.join('')
    .split('\n').map((r) => r.replace(/[ \t ]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim()
}

// ─── Controllo ───────────────────────────────────────────────────────────────

/**
 * Le regole di consegna verificate sull'HTML finale (stesse del § 4.3 / § 5 della
 * scheda per il Portal, docs/portal-invio-mail-mailgun.md). `inline`: le immagini cid: sono ammesse (file .eml).
 */
export function controllaMail(html: string, opz: { inline?: boolean } = {}) {
  const p: string[] = []
  const doc = new DOMParser().parseFromString(html, 'text/html')
  if (!/^<!DOCTYPE html>/i.test(html.trim())) p.push('Manca il DOCTYPE')
  if (!doc.documentElement.getAttribute('lang')) p.push('Manca la lingua (attributo lang)')
  if (!/charset=utf-8|charset="utf-8"/i.test(html)) p.push('Manca la codifica UTF-8')
  if (utf8(html).length > LIMITE_HTML_BYTE) p.push(`HTML oltre ${LIMITE_HTML_BYTE / 1024} KB: Gmail taglia la mail`)
  if (doc.querySelector('script, form, iframe, object, embed, video, audio')) p.push('Elementi non ammessi in una mail (script, form, iframe, media)')
  doc.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') ?? ''
    if (src.startsWith('data:')) p.push('Immagine incorporata (data:) che i client non mostrano')
    else if (/\.svg(\?|$)/i.test(src)) p.push('Immagine SVG che molti client non mostrano')
    else if (src.startsWith('cid:') ? !opz.inline : !src.startsWith('https://')) p.push(`Immagine con indirizzo non valido per l'invio: ${src.slice(0, 40)}`)
    if (!img.hasAttribute('alt')) p.push('Immagine senza testo alternativo (alt)')
    if (!/^\d+$/.test(img.getAttribute('width') ?? '') && !/^\d+$/.test(img.getAttribute('height') ?? '')) p.push('Immagine senza dimensioni in pixel')
  })
  doc.querySelectorAll('a').forEach((a) => {
    const href = (a.getAttribute('href') ?? '').trim()
    if (!href || href.startsWith('#')) p.push(`Pulsante o link che nella mail non porta da nessuna parte: "${(a.textContent ?? '').trim().slice(0, 40)}"`)
    else if (/^javascript:/i.test(href)) p.push('Link javascript: non ammesso')
    else if (/^http:/i.test(href)) p.push(`Link non sicuro (http): ${href.slice(0, 50)}`)
    else if (/^https?:\/\/(bit\.ly|tinyurl\.com|goo\.gl|t\.co|ow\.ly|is\.gd)\//i.test(href)) p.push(`Link accorciato: ${href}`)
    if (a.hasAttribute('data-accetta') || a.hasAttribute('data-paga')) p.push("Pulsante dell'anteprima rimasto nella mail")
  })
  if (testoDaHtml(html).length < 40) p.push('Testo troppo scarso rispetto alle immagini')
  return Array.from(new Set(p))
}

// ─── Preparazione e messaggio MIME ───────────────────────────────────────────

/**
 * HTML pronto per l'invio: immagini ritagliate e convertite, come parti inline
 * (cid:) per il file .eml. Se un'immagine non si può convertire resta fuori
 * (con il suo alt), mai incorporata come data:.
 */
export async function preparaMail(htmlInvio: string): Promise<MailPronta> {
  const doc = new DOMParser().parseFromString(htmlInvio, 'text/html')
  const immagini: ImmagineInline[] = []
  const giaFatte = new Map<string, { parte: ImmagineInline; w: number; h: number }>()
  const dominio = 'mail.sibyllanetwork.com'
  const imgs = Array.from(doc.querySelectorAll('img'))
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i]
    const src = img.getAttribute('src') ?? ''
    if (!src.startsWith('data:') && !/\.svg(\?|$)/i.test(src)) continue
    const w = parseInt(img.getAttribute('width') ?? '', 10) || 0
    const h = parseInt(img.getAttribute('height') ?? '', 10) || 0
    const contain = /object-fit:\s*contain/i.test(img.getAttribute('style') ?? '') || !w
    const chiave = `${src}|${w}|${h}|${contain}`
    try {
      let fatta = giaFatte.get(chiave)
      if (!fatta) {
        const r = await rasterizza(src, w, h, contain ? 'contain' : 'cover')
        const ext = r.mime === 'image/jpeg' ? 'jpg' : 'png'
        const nuova = { cid: `img${i + 1}.${idCasuale().slice(0, 8)}@${dominio}`, mime: r.mime, base64: r.base64, nome: `immagine-${i + 1}.${ext}` }
        fatta = { parte: nuova, w: r.w, h: r.h }
        giaFatte.set(chiave, fatta); immagini.push(nuova)
      }
      const { parte, ...r } = fatta
      img.setAttribute('src', `cid:${parte.cid}`)
      img.setAttribute('width', String(r.w)); img.setAttribute('height', String(r.h))
      // Ritagliata alla misura giusta: si adatta in proporzione, senza object-fit.
      const st = (img.getAttribute('style') ?? '').replace(/height:[^;]*;?/g, '').replace(/object-fit:[^;]*;?/g, '').replace(/max-width:[^;]*;?/g, '')
      img.setAttribute('style', `${st};max-width:${r.w}px;height:auto`.replace(/;;+/g, ';'))
    } catch {
      img.remove()
    }
  }
  const html = `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`
  return { html, testo: testoDaHtml(html), immagini, problemi: controllaMail(html, { inline: true }) }
}

export interface DatiMessaggio {
  a: string; nomeA?: string; oggetto: string
  rispondiA?: string; nomeRispondiA?: string
  lingua?: string
}

/**
 * Messaggio RFC 5322/MIME "non inviato" (X-Unsent): Outlook, Apple Mail e
 * Thunderbird lo aprono come bozza impaginata, pronta da spedire.
 *   multipart/alternative
 *   ├─ text/plain (quoted-printable)
 *   └─ multipart/related
 *      ├─ text/html (quoted-printable)
 *      └─ immagini inline (base64, Content-ID)
 */
export function emlMessaggio(m: MailPronta, d: DatiMessaggio) {
  const b = idCasuale().replace(/-/g, '')
  const alt = `alt_${b}`
  const rel = `rel_${b}`
  const r: string[] = [
    'X-Unsent: 1',
    `Date: ${dataRfc5322()}`,
    `Message-ID: <${idCasuale()}@mail.sibyllanetwork.com>`,
    `To: ${indirizzo(d.a, d.nomeA)}`,
    ...(d.rispondiA ? [`Reply-To: ${indirizzo(d.rispondiA, d.nomeRispondiA)}`] : []),
    `Subject: ${codificaIntestazione(d.oggetto)}`,
    ...(d.lingua ? [`Content-Language: ${d.lingua}`] : []),
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative;\r\n boundary="${alt}"`,
    '',
    `--${alt}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quotedPrintable(m.testo),
    '',
    `--${alt}`,
    `Content-Type: multipart/related; type="text/html";\r\n boundary="${rel}"`,
    '',
    `--${rel}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    quotedPrintable(m.html),
    '',
  ]
  m.immagini.forEach((img) => r.push(
    `--${rel}`,
    `Content-Type: ${img.mime}; name="${img.nome}"`,
    'Content-Transfer-Encoding: base64',
    `Content-ID: <${img.cid}>`,
    `Content-Disposition: inline; filename="${img.nome}"`,
    '',
    righe76(img.base64),
    '',
  ))
  r.push(`--${rel}--`, '', `--${alt}--`, '')
  return r.join('\r\n')
}

/** Compatibilità: messaggio da HTML già pronto (senza immagini da convertire). */
export function emlMail(html: string, to: string, oggetto: string) {
  return emlMessaggio({ html, testo: testoDaHtml(html), immagini: [], problemi: [] }, { a: to, oggetto })
}

/**
 * Scarica la mail come .eml conforme. Restituisce i problemi rimasti (vuoto =
 * mail a posto) perché la pagina possa avvisare.
 */
export async function scaricaEml(htmlInvio: string, to: string, oggetto: string, nome: string, d: Omit<DatiMessaggio, 'a' | 'oggetto'> = {}) {
  const pronta = await preparaMail(htmlInvio)
  const url = URL.createObjectURL(new Blob([emlMessaggio(pronta, { ...d, a: to, oggetto })], { type: 'message/rfc822' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nome.replace(/[^\w.-]+/g, '_')}.eml`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  if (pronta.problemi.length) console.warn('[mail] da sistemare prima dell\'invio:', pronta.problemi)
  return pronta.problemi
}
