import { useEffect, useRef, useState } from 'preact/hooks';
import { readPhone, whatsappLink } from '../../lib/contact';
import {
  blankMaker, busyMakers, listJobs, listMakers, MAKER_MATERIALS, MAKER_PROCESSES, saveMaker, type Job, type Maker, type NewMaker,
} from '../../lib/makers';
import { STATES } from '../../lib/states';
import { Empty, Icon, Spinner, useApp } from './ui';

/** The team's list of makers: the workshops we send parts to. */
export function Makers() {
  const { team, orders, toast } = useApp();
  const [makers, setMakers] = useState<Maker[] | null | undefined>(undefined);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [process, setProcess] = useState('');
  const [paused, setPaused] = useState(true);
  const [editing, setEditing] = useState<NewMaker | null>(null);

  async function load() {
    const [m, j] = await Promise.all([listMakers().catch(() => null), listJobs().catch(() => [])]);
    setMakers(m);
    setJobs(j);
  }
  useEffect(() => {
    void load();
  }, []);

  if (!team) return <div class="page"><section class="card"><Empty title="This page is for the Zip Fabrication team" /></section></div>;
  if (makers === undefined) return <Spinner label="Loading the makers" />;

  const busy = busyMakers(jobs, orders ?? []);
  const words = q.trim().toLowerCase();
  const all = makers ?? [];
  const shown = all.filter((m) =>
    (paused || m.active)
    && (!state || m.state === state)
    && (!process || m.processes.includes(process))
    && (!words || [m.code, m.name, m.contact, m.city, m.state, m.machines, m.notes, ...m.materials, ...m.processes].join(' ').toLowerCase().includes(words)));
  const states = [...new Set(all.map((m) => m.state).filter(Boolean))].sort();

  return (
    <div class="page">
      <div class="page-head">
        <div>
          <p class="kicker">Team</p>
          <h1>Makers</h1>
          <p>The workshops that make our parts: where they are, what they can make, and how to reach them.</p>
        </div>
        {makers && (
          <div class="head-actions">
            <label class="search-box">
              <Icon name="search" size={14} />
              <input type="search" placeholder="Search name, code, machine, material" aria-label="Search makers" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
            </label>
            <button class="btn" onClick={() => setEditing(blankMaker())}><Icon name="plus" size={15} />Add a maker</button>
          </div>
        )}
      </div>

      {makers === null ? (
        <section class="card">
          <Empty title="The makers list needs a database update">
            <p>Apply the makers migration in Supabase (supabase/migrations/20261227191811_makers.sql). Until then, nothing can be saved here.</p>
          </Empty>
        </section>
      ) : !all.length ? (
        <section class="card">
          <Empty title="No makers yet">
            <p>Add the workshops you work with: where they are, their machines, what they stock, and their phone number. Then each new part shows who can make it.</p>
            <button class="btn" onClick={() => setEditing(blankMaker())}><Icon name="plus" size={15} />Add a maker</button>
          </Empty>
        </section>
      ) : (
        <>
          <div class="toolbar">
            <label class="select-box">
              <select aria-label="State" value={state} onChange={(e) => setState(e.currentTarget.value)}>
                <option value="">Every state</option>
                {states.map((s) => <option key={s}>{s}</option>)}
              </select>
              <Icon name="down" size={14} />
            </label>
            <label class="select-box">
              <select aria-label="What they do" value={process} onChange={(e) => setProcess(e.currentTarget.value)}>
                <option value="">Everything they do</option>
                {MAKER_PROCESSES.map((p) => <option key={p}>{p}</option>)}
              </select>
              <Icon name="down" size={14} />
            </label>
            <label class="select-box check-box">
              <input type="checkbox" checked={paused} onChange={(e) => setPaused(e.currentTarget.checked)} />
              <span>Show paused</span>
            </label>
            <span class="toolbar-count">{shown.length} of {all.length}</span>
          </div>
          {shown.length ? (
            <div class="makers">
              {shown.map((m) => <MakerCard key={m.id} maker={m} jobs={busy.get(m.id) ?? 0} onEdit={() => setEditing({ ...m })} />)}
            </div>
          ) : (
            <section class="card"><Empty title="Nothing matches"><p>Try another state or process, or clear the search.</p></Empty></section>
          )}
        </>
      )}

      {editing && (
        <MakerForm
          maker={editing}
          taken={all.filter((m) => m.id !== editing.id).map((m) => m.code)}
          onClose={() => setEditing(null)}
          onSaved={(m) => {
            setEditing(null);
            toast(`${m.name} saved.`);
            void load();
          }}
        />
      )}
    </div>
  );
}

export function Stars({ rating }: { rating: number | null }) {
  if (rating == null) return <span class="stars none">Not rated yet</span>;
  return (
    <span class="stars" role="img" aria-label={`Rated ${rating} of 5`}>
      {Array.from({ length: 5 }, (_, i) => <i key={i} class={i < rating ? 'on' : ''}>★</i>)}
    </span>
  );
}

/** "Up to 12 mm · 3000 × 1500 mm bed", or nothing when we don't know. */
export const limits = (m: Pick<Maker, 'max_thickness' | 'bed_length' | 'bed_width'>) =>
  [m.max_thickness != null && `Up to ${m.max_thickness} mm`, m.bed_length && m.bed_width && `${m.bed_length} × ${m.bed_width} mm bed`].filter(Boolean).join(' · ');

function MakerCard({ maker: m, jobs, onEdit }: { maker: Maker; jobs: number; onEdit(): void }) {
  const dial = readPhone(m.phone);
  return (
    <article class={`mcard${m.active ? '' : ' paused'}`}>
      <header>
        <span class="code">{m.code}</span>
        {m.active ? <span class={`pill${jobs ? '' : ' ok'}`}>{jobs ? `${jobs} ${jobs === 1 ? 'job' : 'jobs'} on now` : 'Free now'}</span> : <span class="pill">Paused</span>}
      </header>
      <h3>{m.name}</h3>
      {(m.city || m.state) && <p class="where"><Icon name="pin" size={13} />{[m.city, m.state].filter(Boolean).join(', ')}</p>}
      {m.processes.length > 0 && <p class="does">{m.processes.map((p) => <span key={p} class="pill">{p}</span>)}</p>}
      {m.materials.length > 0 && <p class="small">{m.materials.join(', ')}</p>}
      {limits(m) && <p class="small">{limits(m)}</p>}
      <Stars rating={m.rating} />
      <footer>
        {dial ? (
          <span class="reach">
            <a href={`tel:${dial}`}>{m.phone}</a>
            {m.whatsapp && <a class="wa" href={whatsappLink(dial)} target="_blank" rel="noopener">WhatsApp</a>}
          </span>
        ) : <span class="muted">{m.phone || 'No phone number'}</span>}
        <button class="btn sm plain" onClick={onEdit}>Edit</button>
      </footer>
    </article>
  );
}

const num = (n: number | null) => (n == null ? '' : String(n));
/** A number from a box, or null when it's empty. NaN when it isn't a number. */
const read = (text: string) => (text.trim() ? Number(text.replace(/,/g, '')) : null);

function MakerForm({ maker, taken, onClose, onSaved }: { maker: NewMaker; taken: string[]; onClose(): void; onSaved(m: Maker): void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(maker);
  const [sizes, setSizes] = useState({ thick: num(maker.max_thickness), length: num(maker.bed_length), width: num(maker.bed_width) });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const change = (fields: Partial<NewMaker>) => {
    setForm({ ...form, ...fields });
    setError('');
  };
  const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  /** What's wrong with the form, in words, or nothing. */
  function problem(): string {
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(code)) return 'Give them a short code: 2 to 16 letters, numbers or dashes, like LAG-01.';
    if (taken.includes(code)) return `Another maker already has the code ${code}.`;
    if (!form.name.trim()) return "Add the workshop's name.";
    if (!readPhone(form.phone)) return 'Add a phone number we can reach them on, like 0803 123 4567.';
    if (!form.state) return 'Choose the state they are in.';
    const [thick, length, width] = [read(sizes.thick), read(sizes.length), read(sizes.width)];
    if (thick !== null && !(thick > 0 && thick <= 200)) return 'The thickest sheet should be a number of millimetres, up to 200.';
    if ((length === null) !== (width === null)) return 'Give both sides of the machine bed, or neither.';
    if (length !== null && width !== null && !([length, width].every((n) => Number.isInteger(n) && n >= 1 && n <= 20000))) return 'The machine bed should be whole millimetres, like 3000 by 1500.';
    return '';
  }

  async function save(e: Event) {
    e.preventDefault();
    const wrong = problem();
    if (wrong) return setError(wrong);
    setSaving(true);
    try {
      const saved = await saveMaker({
        ...form,
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        phone: readPhone(form.phone)!,
        max_thickness: read(sizes.thick),
        bed_length: read(sizes.length),
        bed_width: read(sizes.width),
      });
      onSaved(saved);
    } catch (err) {
      setSaving(false);
      setError((err as { code?: string })?.code === '23505' ? 'Another maker already has that code.' : "That didn't save. Check your internet and try again.");
    }
  }

  return (
    <dialog ref={dialog} class="sheet maker-dialog" aria-labelledby="maker-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form class="maker-form" onSubmit={save} noValidate>
        <header class="sheet-head">
          <div><p class="kicker">{form.id ? 'Edit maker' : 'New maker'}</p><h2 id="maker-title">{form.name.trim() || 'A workshop we work with'}</h2></div>
          <button type="button" class="icon-btn sm" aria-label="Close" onClick={onClose}><Icon name="x" size={14} /></button>
        </header>

        <div class="sheet-body stack">
          <div class="form-grid">
            <div>
              <label for="m-code">Code <span>Short, like LAG-01</span></label>
              <input id="m-code" maxLength={16} autoCapitalize="characters" value={form.code} onInput={(e) => change({ code: e.currentTarget.value.toUpperCase() })} />
            </div>
            <div>
              <label for="m-name">Workshop name</label>
              <input id="m-name" maxLength={120} value={form.name} onInput={(e) => change({ name: e.currentTarget.value })} />
            </div>
            <div>
              <label for="m-contact">Who to ask for <span>Optional</span></label>
              <input id="m-contact" maxLength={120} value={form.contact} onInput={(e) => change({ contact: e.currentTarget.value })} />
            </div>
            <div>
              <label for="m-phone">Phone number</label>
              <input id="m-phone" type="tel" inputMode="tel" placeholder="0803 123 4567" maxLength={40} value={form.phone} onInput={(e) => change({ phone: e.currentTarget.value })} />
              <label class="check"><input type="checkbox" checked={form.whatsapp} onChange={(e) => change({ whatsapp: e.currentTarget.checked })} /><span>On WhatsApp</span></label>
            </div>
            <div>
              <label for="m-email">Email <span>Optional</span></label>
              <input id="m-email" type="email" maxLength={200} value={form.email} onInput={(e) => change({ email: e.currentTarget.value.trim() })} />
            </div>
            <div>
              <label for="m-state">State</label>
              <select id="m-state" value={form.state} onChange={(e) => change({ state: e.currentTarget.value })}>
                <option value="">Choose a state</option>
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label for="m-city">Town or area <span>Optional</span></label>
              <input id="m-city" maxLength={80} placeholder="e.g. Ikeja" value={form.city} onInput={(e) => change({ city: e.currentTarget.value })} />
            </div>
            <div>
              <label for="m-address">Address <span>Optional</span></label>
              <input id="m-address" maxLength={500} value={form.address} onInput={(e) => change({ address: e.currentTarget.value })} />
            </div>
          </div>

          <fieldset>
            <legend>What they do</legend>
            <div class="picks">
              {MAKER_PROCESSES.map((p) => (
                <label class="pick" key={p}>
                  <input type="checkbox" checked={form.processes.includes(p)} onChange={() => change({ processes: toggle(form.processes, p) })} />
                  <span>{p}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Materials they have</legend>
            <div class="picks">
              {MAKER_MATERIALS.map((m) => (
                <label class="pick" key={m}>
                  <input type="checkbox" checked={form.materials.includes(m)} onChange={() => change({ materials: toggle(form.materials, m) })} />
                  <span>{m}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div class="form-grid three">
            <div>
              <label for="m-thick">Thickest sheet, mm <span>Optional</span></label>
              <input id="m-thick" inputMode="decimal" placeholder="e.g. 12" value={sizes.thick} onInput={(e) => { setSizes({ ...sizes, thick: e.currentTarget.value }); setError(''); }} />
            </div>
            <div>
              <label for="m-length">Machine bed length, mm</label>
              <input id="m-length" inputMode="numeric" placeholder="e.g. 3000" value={sizes.length} onInput={(e) => { setSizes({ ...sizes, length: e.currentTarget.value }); setError(''); }} />
            </div>
            <div>
              <label for="m-width">Width, mm</label>
              <input id="m-width" inputMode="numeric" placeholder="e.g. 1500" value={sizes.width} onInput={(e) => { setSizes({ ...sizes, width: e.currentTarget.value }); setError(''); }} />
            </div>
          </div>
          <p class="small">The biggest flat part their laser, press brake or printer takes. Parts that don't fit aren't suggested to them.</p>

          <label for="m-machines">Machines <span>One per line</span></label>
          <textarea id="m-machines" rows={3} maxLength={2000} placeholder={'e.g. Fibre laser, 3000 × 1500 mm\nPress brake, 3.1 m'} value={form.machines} onInput={(e) => change({ machines: e.currentTarget.value })} />

          <div class="form-grid">
            <div>
              <label for="m-rating">How good their work is</label>
              <select id="m-rating" value={form.rating ?? ''} onChange={(e) => change({ rating: e.currentTarget.value ? Number(e.currentTarget.value) : null })}>
                <option value="">Not rated yet</option>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} of 5</option>)}
              </select>
            </div>
            <div>
              <p class="field-label">Taking work</p>
              <label class="check"><input type="checkbox" checked={form.active} onChange={(e) => change({ active: e.currentTarget.checked })} /><span>Suggest them for new parts</span></label>
            </div>
          </div>

          <label for="m-notes">Notes <span>Prices, how fast they are, who to ask for</span></label>
          <textarea id="m-notes" rows={3} maxLength={2000} value={form.notes} onInput={(e) => change({ notes: e.currentTarget.value })} />
        </div>

        <footer class="sheet-foot">
          {error ? <p class="error" role="alert">{error}</p> : <span />}
          <div>
            <button type="button" class="btn plain" onClick={onClose}>Cancel</button>
            <button class="btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
