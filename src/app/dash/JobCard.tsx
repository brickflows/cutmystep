import { useEffect, useState } from 'preact/hooks';
import { readPhone, whatsappLink } from '../../lib/contact';
import { busyMakers, listJobs, makerLink, needOf, saveJob, type Job, type Maker } from '../../lib/makers';
import { rank, type Fit } from '../../lib/match';
import { naira } from '../../lib/money';
import type { Order } from '../../lib/orders';
import { jobMessage } from '../../lib/whatsapp';
import { limits } from './Makers';
import { Icon, useApp, when } from './ui';

/** Whole naira typed in a box, or null when it's empty or not a number. Commas, spaces, kobo and ₦ are fine. */
export const money = (text: string) => {
  const clean = text.replace(/[^\d.]/g, '');
  const n = Math.round(Number(clean));
  return clean && Number.isFinite(n) ? n : null;
};
const typed = (n: number | null) => (n == null ? '' : String(n));
const place = (m: Pick<Maker, 'city' | 'state'>) => [m.city, m.state].filter(Boolean).join(', ');

/**
 * For the team, on a part's order page: who should make it (best first, with the reasons), what we pay them and
 * for delivery, their deadline, and the job sent to them on WhatsApp.
 */
export function JobCard({ order, job: start, makers, onSaved }: { order: Order; job: Job; makers: Maker[]; onSaved(job: Job): void }) {
  const { toast, orders } = useApp();
  const [job, setJob] = useState(start);
  const [cost, setCost] = useState(typed(start.maker_cost_ngn));
  const [delivery, setDelivery] = useState(typed(start.delivery_ngn));
  const [jobs, setJobs] = useState<Job[]>([]);
  const [choosing, setChoosing] = useState(!start.maker_id);
  const [more, setMore] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listJobs().then(setJobs, () => {});
  }, []);

  const need = needOf(order);
  // How busy each maker is, not counting this job.
  const fits = rank(need, makers, busyMakers(jobs.filter((j) => j.request_id !== order.id), orders ?? []));
  const able = fits.filter((f) => f.able);
  const unable = fits.filter((f) => !f.able);
  const maker = makers.find((m) => m.id === job.maker_id) ?? null;
  const dial = maker ? readPhone(maker.phone) : null;
  const current = (): Job => ({ ...job, maker_cost_ngn: money(cost), delivery_ngn: money(delivery) });

  const needs = [
    need.process,
    [need.thickness && `${need.thickness} mm`, need.material].filter(Boolean).join(' '),
    need.size && `${need.size.map((n) => Math.round(n)).join(' × ')} mm`,
    need.state && `going to ${need.state}`,
  ].filter(Boolean);

  async function store(next: Job, said: string) {
    setSaving(true);
    try {
      await saveJob(next);
      setJob(next);
      onSaved(next);
      toast(said);
      return true;
    } catch {
      toast("That didn't save. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function choose(m: Maker) {
    // A new maker hasn't been sent the job yet.
    if (await store({ ...current(), maker_id: m.id, sent_at: m.id === job.maker_id ? job.sent_at : null }, `${m.name} is on this job.`)) setChoosing(false);
  }

  /** The message for the maker, with a link to the customer's file that works for a week. */
  async function message() {
    const link = order.file_path && order.file_name ? await makerLink(order.file_path, order.file_name).catch(() => null) : null;
    return jobMessage(order, maker!, current(), link);
  }

  async function send() {
    // Opened now, while the click still counts, so the browser doesn't block it; filled in once the message is ready.
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    try {
      const url = whatsappLink(dial!, await message());
      if (tab) tab.location.href = url;
      else location.href = url;
      await store({ ...current(), sent_at: new Date().toISOString() }, `WhatsApp is open with the job for ${maker!.name}. Check it and press send.`);
    } catch {
      tab?.close();
      toast("WhatsApp didn't open. Try Copy the message instead.");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(await message());
      toast('Copied. Paste it into WhatsApp, a text message or an email.');
    } catch {
      toast("It didn't copy. Try again.");
    }
  }

  const c = money(cost);
  const d = money(delivery);
  const costs = (c ?? 0) + (d ?? 0);
  const keep = order.amount_ngn ? order.amount_ngn - costs : null;

  return (
    <section class="card job-card" id="maker">
      <header class="card-head"><Icon name="factory" /><h2>Maker</h2><span class="right pill">Only the team sees this</span></header>

      <p class="needs">
        {needs.length ? <><b>This part needs</b> {needs.join(' · ')}</> : "We don't know yet how it's made. Ask the customer, or choose a maker yourself."}
      </p>

      {maker && !choosing && (
        <div class="chosen">
          <span class="code">{maker.code}</span>
          <div>
            <strong>{maker.name}</strong>
            <span>{place(maker)}{maker.contact && ` · Ask for ${maker.contact}`}</span>
            {dial && (
              <span class="reach">
                <a href={`tel:${dial}`}>{maker.phone}</a>
                {maker.whatsapp && <a class="wa" href={whatsappLink(dial)} target="_blank" rel="noopener">WhatsApp</a>}
              </span>
            )}
            <span class={job.sent_at ? 'sent' : 'unsent'}>{job.sent_at ? `Job sent ${when(job.sent_at)}` : 'Job not sent yet'}</span>
          </div>
          <button class="btn sm plain" onClick={() => setChoosing(true)}>Change</button>
        </div>
      )}

      {choosing && (
        !makers.length ? (
          <p class="empty-line">No makers yet. <a href="/app/makers">Add the workshops you work with</a>, and the best ones for each part show here.</p>
        ) : (
          <div class="choose">
            <h3>{able.length ? 'Who can make it, best first' : 'Nobody listed can make this as it is'}</h3>
            {!!able.length && (
              <ol class="fits">
                {(more ? able : able.slice(0, 4)).map((f, i) => (
                  <FitRow key={f.maker.id} fit={f} best={i === 0} chosen={f.maker.id === job.maker_id} saving={saving} onChoose={() => void choose(f.maker)} />
                ))}
              </ol>
            )}
            {able.length > 4 && <button class="more" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${able.length}`}</button>}
            {!!unable.length && (
              <details class="cant" open={!able.length}>
                <summary>Can't make it as listed ({unable.length})</summary>
                <ol class="fits">
                  {unable.map((f) => <FitRow key={f.maker.id} fit={f} best={false} chosen={f.maker.id === job.maker_id} saving={saving} onChoose={() => void choose(f.maker)} />)}
                </ol>
              </details>
            )}
            {maker && <button class="link" onClick={() => setChoosing(false)}>Keep {maker.name}</button>}
          </div>
        )
      )}

      <form class="stack job-form" onSubmit={(e) => { e.preventDefault(); void store(current(), 'Saved.'); }}>
        <div class="form-grid">
          <div>
            <label for="j-cost">What we pay the maker, ₦</label>
            <input id="j-cost" inputMode="numeric" placeholder="e.g. 30000" value={cost} onInput={(e) => setCost(e.currentTarget.value)} />
          </div>
          <div>
            <label for="j-delivery">Delivery, ₦</label>
            <input id="j-delivery" inputMode="numeric" placeholder="5,000 to 50,000, by size" value={delivery} onInput={(e) => setDelivery(e.currentTarget.value)} />
          </div>
          <div>
            <label for="j-due">Maker's deadline</label>
            <input id="j-due" type="date" value={job.maker_due ?? ''} onInput={(e) => setJob({ ...job, maker_due: e.currentTarget.value || null })} />
          </div>
        </div>
        <label for="j-notes">Notes for the maker <span>Go in the WhatsApp message</span></label>
        <textarea id="j-notes" rows={2} maxLength={2000} placeholder="e.g. Deburr all edges. We collect on Friday." value={job.notes} onInput={(e) => setJob({ ...job, notes: e.currentTarget.value })} />
        {(c != null || d != null) && (
          <p class={`sum${keep != null && keep < 0 ? ' loss' : ''}`}>
            Costs {naira(costs)}{c != null && d != null ? ` (maker ${naira(c)}, delivery ${naira(d)})` : ''}.{' '}
            {keep == null ? 'Set the customer’s price in the Team box.'
              : keep < 0 ? `The customer pays ${naira(order.amount_ngn!)}, so we lose ${naira(-keep)}.`
              : `The customer pays ${naira(order.amount_ngn!)}, so we keep ${naira(keep)} (${Math.round((keep / order.amount_ngn!) * 100)}%).`}
          </p>
        )}
        <div class="job-actions">
          <button class="btn plain" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          {maker && dial && maker.whatsapp && (
            <button type="button" class="btn wa-btn" disabled={saving} onClick={() => void send()}>
              <Icon name="send" size={14} />{c ? `Send the job to ${maker.code}` : `Ask ${maker.code} for a price`}
            </button>
          )}
          {maker && <button type="button" class="btn plain" onClick={() => void copy()}>Copy the message</button>}
        </div>
      </form>
    </section>
  );
}

function FitRow({ fit, best, chosen, saving, onChoose }: { fit: Fit<Maker>; best: boolean; chosen: boolean; saving: boolean; onChoose(): void }) {
  const m = fit.maker;
  return (
    <li class={`fit${fit.able ? '' : ' no'}`}>
      <div class="fit-head">
        <span class="code">{m.code}</span>
        <div>
          <strong>{m.name}</strong>
          <span>{[place(m), limits(m)].filter(Boolean).join(' · ')}</span>
        </div>
        {best && <span class="pill ok">Best match</span>}
        <button class="btn sm plain" disabled={saving || chosen} onClick={onChoose}>{chosen ? 'Chosen' : 'Choose'}</button>
      </div>
      <ul class="why">
        {fit.reasons.map((r) => <li key={r.text} class={r.good === true ? 'good' : r.good === false ? 'bad' : ''}>{r.text}</li>)}
      </ul>
    </li>
  );
}
