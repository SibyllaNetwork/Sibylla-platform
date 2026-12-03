// ─── LogPrenotazioneModal ─────────────────────────────────────────────────────
// Log di una prenotazione: timeline per giorno di ogni azione registrata
// (creazione, modifiche con prima → dopo, camere, pagamenti, comunicazioni,
// check-in/out). Ricerca libera, scorciatoie per tipo di azione, filtri camera
// e operatore, toggle «Mostra log precedenti» (preventivo/offerta/opzione).
// Si apre dal menu col tasto destro sulla prenotazione e dal box Info.

import React, { useEffect, useMemo, useState } from 'react';
import { Pren } from '../planner.types';
import { fmtDate, parseDt } from '../planner.data';
import { SearchField, SelectField, ToggleSwitch } from '../../../../core/components/form';
import TruncatedText from '../../../../core/components/TruncatedText';
import Tooltip from '../../../../core/components/Tooltip';
import {
  type LogVoce, type TipoLog, TIPI_LOG, ICONA_LOG, OPERATORE_SISTEMA,
  generaLog, giornoEsteso, ora, iniziali,
} from '../logPrenotazione';
import './LogPrenotazioneModal.sass';

interface Props {
  open   : boolean;
  pren   : Pren | null;
  onClose: () => void;
}

const slug = (t: TipoLog) => t.toLowerCase().replace(/[^a-z]+/g, '-');
const chiaveGiorno = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const Voce: React.FC<{ v: LogVoce; aperta: boolean; onToggle: () => void }> = ({ v, aperta, onToggle }) => {
  const haCorpo = !!(v.dettagli?.length || v.variazioni?.length);
  return (
    <li className={`prlog__item prlog__item--${slug(v.tipo)}${v.precedente ? ' prlog__item--prec' : ''}${aperta ? ' prlog__item--open' : ''}`}>
      <span className="prlog__time">{ora(v.ts)}</span>
      <span className="prlog__node" aria-hidden="true"><i className={`fa-solid ${ICONA_LOG[v.tipo]}`} /></span>

      <div className="prlog__card">
        <button
          type="button"
          className="prlog__card-head"
          onClick={haCorpo ? onToggle : undefined}
          aria-expanded={haCorpo ? aperta : undefined}
          disabled={!haCorpo}
        >
          <span className="prlog__main">
            <span className="prlog__title-row">
              <span className="prlog__kind">{v.tipo}</span>
              <TruncatedText text={v.titolo} className="prlog__title" />
            </span>
            <TruncatedText text={v.sintesi} className="prlog__sintesi" />
          </span>

          <span className="prlog__op">
            {v.operatore === OPERATORE_SISTEMA
              ? <span className="prlog__avatar prlog__avatar--sys"><i className="fa-solid fa-gear" aria-hidden="true" /></span>
              : <span className="prlog__avatar">{iniziali(v.operatore)}</span>}
            <TruncatedText text={v.operatore} className="prlog__op-name" />
          </span>

          {haCorpo && <i className="fa-solid fa-chevron-down prlog__chev" aria-hidden="true" />}
        </button>

        {haCorpo && (
          <div className="prlog__body">
            <div className="prlog__body-in">
              {v.variazioni && (
                <dl className="prlog__diff">
                  {v.variazioni.map(x => (
                    <div key={x.campo} className="prlog__diff-row">
                      <dt>{x.campo}</dt>
                      <dd>
                        {x.prima
                          ? <><span className="prlog__old">{x.prima}</span><i className="fa-solid fa-arrow-right prlog__arrow" aria-hidden="true" /></>
                          : <span className="prlog__new-tag">Nuovo</span>}
                        <span className="prlog__new">{x.dopo}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {v.dettagli && (
                <dl className="prlog__kv">
                  {v.dettagli.map(d => (
                    <div key={d.k} className="prlog__kv-row">
                      <dt>{d.k}</dt>
                      <dd>{d.v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </div>
        )}
      </div>
    </li>
  );
};

const LogPrenotazioneModal: React.FC<Props> = ({ open, pren, onClose }) => {
  const [q, setQ] = useState('');
  const [tipi, setTipi] = useState<TipoLog[]>([]);
  const [camera, setCamera] = useState('');
  const [operatore, setOperatore] = useState('');
  const [precedenti, setPrecedenti] = useState(false);
  const [aperte, setAperte] = useState<Set<string>>(new Set());

  const log = useMemo(() => (pren ? generaLog(pren) : []), [pren]);

  // Reset all'apertura: la voce più recente già espansa.
  useEffect(() => {
    if (!open) return;
    setQ(''); setTipi([]); setCamera(''); setOperatore(''); setPrecedenti(false);
    setAperte(new Set(log.filter(v => !v.precedente).slice(0, 1).map(v => v.id)));
  }, [open, log]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);

  const base = useMemo(() => log.filter(v => precedenti || !v.precedente), [log, precedenti]);

  const righe = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return base.filter(v =>
      (!tipi.length || tipi.includes(v.tipo)) &&
      (!camera || v.camera === camera) &&
      (!operatore || v.operatore === operatore) &&
      (!ql || [v.tipo, v.titolo, v.sintesi, v.operatore, ...(v.dettagli ?? []).map(d => `${d.k} ${d.v}`),
        ...(v.variazioni ?? []).map(x => `${x.campo} ${x.prima ?? ''} ${x.dopo}`)].join(' ').toLowerCase().includes(ql)),
    );
  }, [base, q, tipi, camera, operatore]);

  const giorni = useMemo(() => {
    const m = new Map<string, { data: Date; voci: LogVoce[] }>();
    righe.forEach(v => {
      const k = chiaveGiorno(v.ts);
      if (!m.has(k)) m.set(k, { data: v.ts, voci: [] });
      m.get(k)!.voci.push(v);
    });
    return Array.from(m.values());
  }, [righe]);

  if (!open || !pren) return null;

  const tipiPresenti = TIPI_LOG.filter(t => base.some(v => v.tipo === t));
  const camere = Array.from(new Set(log.map(v => v.camera).filter(Boolean) as string[]));
  const operatori = Array.from(new Set(log.map(v => v.operatore))).sort();
  const filtriAttivi = !!(q || tipi.length || camera || operatore);
  const espandibili = righe.filter(v => v.dettagli?.length || v.variazioni?.length);
  const tutteAperte = espandibili.length > 0 && espandibili.every(v => aperte.has(v.id));

  const toggleTipo = (t: TipoLog) => setTipi(s => (s.includes(t) ? s.filter(x => x !== t) : [...s, t]));
  const toggleVoce = (id: string) => setAperte(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const azzera = () => { setQ(''); setTipi([]); setCamera(''); setOperatore(''); };

  return (
    <div className="prlog__overlay" onClick={onClose}>
      <div className="prlog" role="dialog" aria-modal="true" aria-labelledby="prlog-title" onClick={e => e.stopPropagation()}>
        {/* ── Testata ── */}
        <div className="prlog__head">
          <span className="prlog__head-ico" aria-hidden="true"><i className="fa-solid fa-clock-rotate-left" /></span>
          <div className="prlog__head-txt">
            <h3 id="prlog-title">Log prenotazione <span className="prlog__num">N. {pren.booking}</span></h3>
            <p className="prlog__sub">
              <span><i className="fa-solid fa-user" aria-hidden="true" />{pren.cliente || pren.nominativo}</span>
              <span><i className="fa-solid fa-calendar" aria-hidden="true" />{fmtDate(parseDt(pren.checkIn))} – {fmtDate(parseDt(pren.checkOut))}</span>
              <span><i className="fa-solid fa-door-open" aria-hidden="true" />Camera {pren.numeroCamera}</span>
            </p>
          </div>
          <button type="button" className="prlog__close" aria-label="Chiudi" onClick={onClose}>
            <i className="fa-light fa-xmark" />
          </button>
        </div>

        {/* ── Strumenti ── */}
        <div className="prlog__tools">
          <div className="prlog__toolbar">
            <SearchField
              className="prlog__search"
              value={q}
              placeholder="Cerca nel log…"
              onChange={e => setQ(e.target.value)}
              onClear={() => setQ('')}
            />
            <SelectField
              name="prlog-camera" ariaLabel="Camera" className="prlog__select"
              value={camera} onChange={e => setCamera(e.target.value)}
              options={[{ value: '', label: 'Tutte le camere' }, ...camere.map(c => ({ value: c, label: `Camera ${c}` }))]}
            />
            <SelectField
              name="prlog-operatore" ariaLabel="Operatore" className="prlog__select"
              value={operatore} onChange={e => setOperatore(e.target.value)}
              options={[{ value: '', label: 'Tutti gli operatori' }, ...operatori.map(o => ({ value: o, label: o }))]}
            />
            <ToggleSwitch className="prlog__prec" label="Mostra log precedenti" checked={precedenti} onChange={setPrecedenti} />
          </div>

          <div className="prlog__tipi" role="group" aria-label="Filtra per tipo di azione">
            {tipiPresenti.map(t => {
              const on = tipi.includes(t);
              return (
                <button
                  key={t} type="button" aria-pressed={on}
                  className={`prlog__tipo prlog__tipo--${slug(t)}${on ? ' prlog__tipo--on' : ''}`}
                  onClick={() => toggleTipo(t)}
                >
                  <i className={`fa-solid ${ICONA_LOG[t]}`} aria-hidden="true" />
                  {t}<span className="prlog__tipo-n">{base.filter(v => v.tipo === t).length}</span>
                </button>
              );
            })}
            {filtriAttivi && (
              <button type="button" className="prlog__reset" onClick={azzera}>
                <i className="fa-solid fa-filter-circle-xmark" aria-hidden="true" /> Azzera filtri
              </button>
            )}
          </div>
        </div>

        {/* ── Timeline ── */}
        <div className="prlog__scroll">
          {giorni.length === 0 ? (
            <div className="prlog__empty">
              <i className="fa-light fa-magnifying-glass" aria-hidden="true" />
              <p>Nessuna azione corrisponde ai filtri.</p>
              <button type="button" className="sib-btn sib-btn--secondary" onClick={azzera}>Azzera filtri</button>
            </div>
          ) : giorni.map(g => (
            <section key={chiaveGiorno(g.data)} className="prlog__day">
              <h4 className="prlog__day-head">
                <span>{giornoEsteso(g.data)}</span>
                <span className="prlog__day-n">{g.voci.length} {g.voci.length === 1 ? 'azione' : 'azioni'}</span>
              </h4>
              <ol className="prlog__list">
                {g.voci.map(v => <Voce key={v.id} v={v} aperta={aperte.has(v.id)} onToggle={() => toggleVoce(v.id)} />)}
              </ol>
            </section>
          ))}
        </div>

        {/* ── Piede ── */}
        <div className="prlog__foot">
          <span>
            {filtriAttivi
              ? <><strong>{righe.length}</strong> di {base.length} azioni</>
              : <><strong>{base.length}</strong> azioni registrate</>}
            {precedenti && <span className="prlog__foot-prec"> · precedenti inclusi</span>}
          </span>
          <div className="prlog__foot-act">
            <Tooltip text="Le voci tratteggiate precedono la prenotazione (preventivo, offerta, opzione)">
              <span className="prlog__legenda"><i className="fa-solid fa-circle-info" aria-hidden="true" /> Legenda</span>
            </Tooltip>
            {espandibili.length > 0 && (
              <button
                type="button" className="sib-btn sib-btn--secondary sib-btn--sm"
                onClick={() => setAperte(tutteAperte ? new Set() : new Set(espandibili.map(v => v.id)))}
              >
                <i className={`fa-solid ${tutteAperte ? 'fa-angles-up' : 'fa-angles-down'}`} aria-hidden="true" />
                {tutteAperte ? 'Comprimi tutto' : 'Espandi tutto'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default LogPrenotazioneModal;
