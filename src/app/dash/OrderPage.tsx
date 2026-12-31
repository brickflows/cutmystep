import { useEffect, useRef, useState } from 'preact/hooks';
import { naira } from '../../lib/money';
import {
  cancel, deliver, fileLink, getEvents, getMessages, getOrder, KIND, listDelivered, pay, sendMessage, steps, teamCustomer,
  teamUpdate, title, viewLink, type StatusEvent as History, type FileItem, type Message, type Order, type Profile, type Status,
} from '../../lib/orders';
import { PROCESSES } from '../../lib/catalogue';
import { readPhone, whatsappLink } from '../../lib/contact';
import { getJob, listMakers, postUpdate, schedule, type Job, type Maker } from '../../lib/makers';
import { SCANNABLE } from '../../lib/scan/run';
import { problems, summarize } from '../../lib/scan/summary';
import { countDays } from '../../lib/todo';
import { customerMessage, dueDay } from '../../lib/whatsapp';
import { JobCard, money } from './JobCard';
import { ModelView } from './ModelView';
import { Badge, day, Empty, ext, firstName, Hint, Icon, KIND_ICON, progress, Spinner, useApp, when } from './ui';

/** Parts get made by a maker; CAD fixes and designs are done by our own engineers. */
const physical = (o: Pick<Order, 'kind'>) => o.kind === 'make' || o.kind === 'talk';
/** Whether to show the customer the ready-by date: set, and not finished or cancelled. */
const showDue = (o: Order) => !!o.due_date && o.status !== 'done' && o.status !== 'cancelled';

export function OrderPage() {
  const { me, teamMode, toast } = useApp();
  const params = new URLSearchParams(location.search);
  const id = params.get('id') ?? '';
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [events, setEvents] = useState<History[]>([]);
  const [messages, setMessages] = useState<Message[] | null>([]);
  const [delivered, setDelivered] = useState<FileItem[]>([]);
  // The team's side of a part: who's making it, and the makers to choose from. Null before the makers migration.
  const [job, setJob] = useState<Job | null | undefined>(undefined);
  const [makers, setMakers] = useState<Maker[] | null>(null);
  const [busy, setBusy] = useState('');
  const [viewing, setViewing] = useState('');
  const [notice, setNotice] = useState(() =>
    params.get('payment') === 'ok' ? 'Payment received. Thank you, we are on it.'
      : params.get('payment') === 'pending' ? "We haven't received the payment yet. If you were charged, this page updates once Paystack confirms it." : '');

  async function load() {
    try {
      const o = await getOrder(id);
      setOrder(o);
      if (!o) return;
      const team = teamMode && physical(o);
      const [e, m, d, j, k] = await Promise.all([
        getEvents(o), getMessages(o.id), listDelivered(o), team ? getJob(o.id) : null, team ? listMakers() : null,
      ]);
      setEvents(e);
      setMessages(m);
      setDelivered(d);
      if (team) {
        setJob(j);
        setMakers(k);
      }
    } catch {
      setOrder(null);
    }
  }
  useEffect(() => {
    if (params.has('payment')) history.replaceState(null, '', `?id=${id}`);
    void load();
  }, []);

  async function download(path: string, name: string) {
    try {
      location.assign(await fileLink(path, name));
    } catch {
      toast("That file didn't open. Try again.");
    }
  }

  async function payNow() {
    setBusy('pay');
    const result = await pay(order!.id).catch(() => 'failed' as const);
    if (result === 'opened') return;
    setBusy('');
    if (result === 'changed') { setNotice('That price has changed. Here is the latest.'); void load(); }
    else setNotice(result === 'closed' ? "Online payment isn't open yet. We'll contact you about paying." : "The payment page didn't open. Check your internet and try again.");
  }

  async function cancelIt() {
    if (!confirm('Cancel this request? We will stop working on it.')) return;
    setBusy('cancel');
    try {
      if (await cancel(order!.id)) toast('Request cancelled.');
      else toast("It couldn't be cancelled. It may already be paid: message us instead.");
      await load();
    } catch {
      toast("That didn't work. Try again.");
    }
    setBusy('');
  }

  if (order === undefined) return <Spinner label="Loading the order" />;
  if (!order) {
    return (
      <div class="page">
        <section class="card"><Empty title="We couldn't find that order"><p>It may belong to another account. Check you're signed in with the right email.</p></Empty></section>
      </div>
    );
  }

  const path = steps(order.kind);
  const reached = order.status === 'cancelled' ? -1 : path.findIndex((s) => s.status === order.status);
  const at = (s: Status) => [...events].reverse().find((e) => e.status === s)?.at;
  const findings = order.report.findings ?? [];
  const spec = order.report.spec;
  // The industry or service page it came from ("Automotive", "Laser cutting page"): uploads keep it in the report,
  // photos and drawings in the brief.
  const industry = order.report.industry || order.brief.industry;
  const mine = order.user_id === me.id;
  // The model to turn around in 3D: the one the customer sent, or one we sent back.
  const models = [
    ...(order.file_path && order.file_name && SCANNABLE.test(order.file_name) ? [{ path: order.file_path, name: order.file_name, sent: true }] : []),
    ...delivered.filter((f) => SCANNABLE.test(f.name)).map((f) => ({ path: f.path, name: f.name, sent: false })),
  ];
  const model = models.find((m) => m.path === viewing) ?? models[0];

  return (
    <div class="page">
      <div class="order-head">
        <span class="ic" aria-hidden="true"><Icon name={KIND_ICON[order.kind]} size={20} /></span>
        <div>
          <p class="kicker">{KIND[order.kind]}</p>
          <h1>{title(order)}</h1>
          <p class="meta">Sent {day(order.created_at)}{(order.kind === 'make' || order.kind === 'talk') && ` · ${order.quantity} ${order.quantity === 1 ? 'piece' : 'pieces'}`}</p>
        </div>
        <Badge order={order} />
      </div>

      {notice && <p class="notice" role="status">{notice}</p>}

      <div class="two">
        <div class="stack-gap">
          {model && (
            <section class="card model-card">
              <header class="card-head">
                <Icon name="cube" />
                <div class="model-title">
                  <h2>{model.sent ? (mine ? 'Your model' : 'The model sent') : 'Our file'}</h2>
                  <span>{model.name}</span>
                </div>
                {models.length > 1 && (
                  <div class="seg right" role="group" aria-label="Which model">
                    {models.map((m) => (
                      <button key={m.path} type="button" aria-pressed={m.path === model.path} onClick={() => setViewing(m.path)}>
                        {m.sent ? (mine ? 'Yours' : 'Sent') : 'Ours'}
                      </button>
                    ))}
                  </div>
                )}
              </header>
              <ModelView key={model.path} path={model.path} name={model.name} method={model.sent ? spec?.process : undefined} marks={teamMode && model.sent} />
            </section>
          )}

          <section class="card">
            <header class="card-head"><Icon name="target" /><h2>Progress</h2>{order.status !== 'cancelled' && <span class="right pct">{Math.round(progress(order) * 100)}%</span>}</header>
            {order.status === 'cancelled' ? (
              <p>This request was cancelled{at('cancelled') ? ` on ${day(at('cancelled')!)}` : ''}. Message us if that's a mistake.</p>
            ) : (
              <>
                <ol class="stepper">
                  {path.map((s, i) => {
                    const done = i < reached || (i === reached && s.status === 'done');
                    return (
                      <li key={s.status} class={done ? 'done' : i === reached ? 'now' : 'later'}>
                        <span class="dot" aria-hidden="true">{done && <Icon name="check" size={12} />}</span>
                        <strong>{s.label}<span class="sr">{done ? ' (done)' : i === reached ? ' (now)' : ''}</span></strong>
                        {i <= reached && at(s.status) && <time dateTime={at(s.status)}>{when(at(s.status)!)}</time>}
                      </li>
                    );
                  })}
                </ol>
                {path[reached] && path[reached]!.status !== 'done' && <p class="now-hint"><Icon name="clock" size={14} />{path[reached]!.hint}</p>}
                {showDue(order) && <p class="due-line"><Icon name="calendar" size={14} />Ready by <b>{dueDay(order.due_date!)}</b></p>}
              </>
            )}
          </section>

          {teamMode && physical(order) && (
            job && makers ? <JobCard order={order} job={job} makers={makers} onSaved={setJob} />
              : job !== undefined && (
                <section class="card job-card">
                  <header class="card-head"><Icon name="factory" /><h2>Maker</h2></header>
                  <p>Choosing a maker needs the makers database update (supabase/migrations/20261227191811_makers.sql).</p>
                </section>
              )
          )}

          <section class="card">
            <header class="card-head"><Icon name="file" /><h2>Details</h2></header>
            <dl class="kv">
              <dt>Type</dt><dd>{KIND[order.kind]}</dd>
              {industry && <><dt>Came from</dt><dd>{industry}</dd></>}
              {(order.kind === 'make' || order.kind === 'talk') && <><dt>Quantity</dt><dd>{order.quantity}</dd></>}
              {spec && (
                <>
                  <dt>Made by</dt><dd>{spec.process || 'Our engineers suggest'}</dd>
                  {PROCESSES.some((p) => p.name === spec.process) && <><dt>Material</dt><dd>{[spec.thickness && `${spec.thickness} mm`, spec.material || 'our engineers suggest'].filter(Boolean).join(' ')}</dd></>}
                  {spec.extras.length > 0 && <><dt>Extras</dt><dd>{spec.extras.join(', ')}</dd></>}
                  {spec.when && <><dt>Needed</dt><dd>{spec.when}</dd></>}
                </>
              )}
              {order.brief.process && <><dt>Process</dt><dd>{order.brief.process}</dd></>}
              {order.brief.use && <><dt>Made with</dt><dd>{order.brief.use}</dd></>}
              {!!order.brief.deliverables?.length && <><dt>Files wanted</dt><dd>{order.brief.deliverables.join(', ')}</dd></>}
              {order.brief.deadline && <><dt>Needed by</dt><dd>{day(order.brief.deadline)}</dd></>}
              {findings.length > 0 && <><dt>Our scan</dt><dd>{problems(findings.length)} found: {summarize(findings).join(', ')}</dd></>}
              {order.note && <><dt>Your note</dt><dd>{order.note}</dd></>}
              {(order.brief.state || order.report.state) && <><dt>Deliver to</dt><dd>{order.brief.state || order.report.state}</dd></>}
              {showDue(order) && <><dt>Ready by</dt><dd>{dueDay(order.due_date!)}</dd></>}
              {order.report.contact?.phone && (
                <><dt>We'll call</dt><dd>{order.report.contact.phone}{order.report.contact.whatsapp ? ', updates on WhatsApp' : ''}</dd></>
              )}
            </dl>
          </section>

          <section class="card">
            <header class="card-head"><Icon name="chat" /><h2>Messages</h2></header>
            <Thread order={order} messages={messages} mine={mine} attach={teamMode && !mine} onSent={(m) => setMessages(m)} />
          </section>
        </div>

        <div class="stack-gap">
          <section class="card price-box">
            {order.status === 'priced' && order.amount_ngn ? (
              <>
                <span>Your price</span>
                <span class="amount">{naira(order.amount_ngn)}</span>
                {order.team_note && <p class="quote-note">{order.team_note}</p>}
                {mine && <button class="btn big blue" disabled={!!busy} onClick={payNow}>{busy === 'pay' ? 'Opening Paystack…' : `Pay ${naira(order.amount_ngn)}`}</button>}
                <p class="small">Card, bank transfer or USSD, through Paystack.</p>
              </>
            ) : order.status === 'new' ? (
              <>
                <strong>{order.kind === 'talk' ? "We'll get back to you" : "We're working out your price"}</strong>
                <p>{order.kind === 'talk' ? 'We read every enquiry and reply here, or by phone or email.' : 'You will see it here, with what it includes. You pay nothing until you accept it.'}</p>
              </>
            ) : order.status === 'cancelled' ? (
              <><strong>Cancelled</strong><p>Nothing more to pay.</p></>
            ) : (
              <>
                <span>Paid</span>
                <span class="amount">{order.amount_ngn ? naira(order.amount_ngn) : '–'}</span>
                {order.team_note && <p class="quote-note">{order.team_note}</p>}
                <p>{order.status === 'done' ? 'All done. Thank you for working with us.' : 'Thank you. We will update this page as it moves along.'}</p>
                {showDue(order) && <p class="due-line"><Icon name="calendar" size={14} />Ready by <b>{dueDay(order.due_date!)}</b></p>}
              </>
            )}
            {mine && (order.status === 'new' || order.status === 'priced') && (
              <button class="link" disabled={!!busy} onClick={cancelIt}>{busy === 'cancel' ? 'Cancelling…' : 'Cancel this request'}</button>
            )}
          </section>

          {order.status === 'priced' && mine && <Hint id="pay">Paying starts the work. The money goes through Paystack, and you can see the payment here right away.</Hint>}

          <section class="card">
            <header class="card-head"><Icon name="folder" /><h2>Files</h2></header>
            <div class="files">
              {delivered.map((f) => (
                <div class="file-row" key={f.path}>
                  <span class="doc us" aria-hidden="true">{ext(f.name)}</span>
                  <div><strong>{f.name}</strong><span>From us{f.created_at ? ` · ${when(f.created_at)}` : ''}</span></div>
                  <button class="icon-btn sm dark" aria-label={`Download ${f.name}`} title="Download" onClick={() => download(f.path, f.name)}><Icon name="download" size={13} /></button>
                </div>
              ))}
              {order.file_path && order.file_name && (
                <div class="file-row">
                  <span class="doc" aria-hidden="true">{ext(order.file_name)}</span>
                  <div><strong>{order.file_name}</strong><span>{mine ? 'You sent this' : 'The customer sent this'}</span></div>
                  <button class="icon-btn sm" aria-label={`Download ${order.file_name}`} title="Download" onClick={() => download(order.file_path!, order.file_name!)}><Icon name="download" size={13} /></button>
                </div>
              )}
              {!order.file_path && !delivered.length && <p class="small">No files yet. Files we send you appear here.</p>}
            </div>
          </section>

          {teamMode && <TeamPanel order={order} job={job ?? null} onSaved={load} />}
        </div>
      </div>
    </div>
  );
}

/** The storage bucket takes files up to 50 MB. */
const MAX_UPDATE = 50 * 1024 * 1024;
const VIDEO = /\.(mp4|mov|m4v|webm|3gp|avi|mkv)$/i;
const isVideo = (name: string, type = '') => type.startsWith('video/') || VIDEO.test(name);
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;

/**
 * Messages on an order. The team can add a photo or video of the part being made: the customer sees it here,
 * without asking.
 */
function Thread({ order, messages, mine, attach, onSent }: {
  order: Order; messages: Message[] | null; mine: boolean; attach: boolean; onSent: (m: Message[] | null) => void;
}) {
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    list.current?.scrollTo(0, list.current.scrollHeight);
  }, [messages?.length]);

  if (messages === null) return <p>Messages open soon. Until then, use Help in the menu to reach us.</p>;

  function pick(chosen?: File) {
    setError('');
    if (!chosen) return;
    if (!chosen.type.startsWith('image/') && !isVideo(chosen.name, chosen.type)) return setError('Choose a photo or a video.');
    if (chosen.size > MAX_UPDATE) return setError(`That file is ${mb(chosen.size)}. Files can be up to 50 MB: send a shorter video, or a photo.`);
    setFile(chosen);
  }

  async function send(e: Event) {
    e.preventDefault();
    if (!text.trim() && !file) return;
    setSending(true);
    setError('');
    try {
      if (file) await postUpdate(order, text.trim() || (isVideo(file.name, file.type) ? 'A video of your part being made.' : 'A photo of your part being made.'), file);
      else await sendMessage(order.id, text.trim());
      setText('');
      setFile(null);
      onSent(await getMessages(order.id));
    } catch {
      setError(file ? "It didn't send. Photos and videos need the makers database update; or check your internet and try again." : "It didn't send. Try again.");
    }
    setSending(false);
  }

  return (
    <>
      {messages.length ? (
        <div class="thread" ref={list}>
          {messages.map((m) => {
            const own = mine ? !m.from_team : m.from_team;
            return (
              <div key={m.id} class={`msg${own ? ' mine' : ''}${m.file_path ? ' has-media' : ''}`}>
                {!own && <b>{m.from_team ? 'Zip Fabrication' : 'Customer'}</b>}
                {m.file_path && <Media path={m.file_path} name={m.file_name ?? ''} />}
                <p>{m.body}</p>
                <time dateTime={m.created_at}>{when(m.created_at)}</time>
              </div>
            );
          })}
        </div>
      ) : (
        <p>{mine ? 'Questions about this order? Ask here and an engineer replies.' : attach ? 'No messages yet. Send the customer a photo or video as their part is made.' : 'No messages yet.'}</p>
      )}
      {file && (
        <div class="attached">
          <Icon name="clip" size={14} />
          <span>{file.name}<small>{mb(file.size)}</small></span>
          <button type="button" class="icon-btn sm" aria-label="Remove the file" onClick={() => setFile(null)}><Icon name="x" size={13} /></button>
        </div>
      )}
      <form class="composer" onSubmit={send}>
        {attach && (
          <>
            <button type="button" class="icon-btn sm" aria-label="Add a photo or video" title="Add a photo or video" onClick={() => picker.current!.click()}>
              <Icon name="clip" size={15} />
            </button>
            <input ref={picker} type="file" accept="image/*,video/*" hidden onChange={(e) => { pick(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
          </>
        )}
        <textarea
          rows={1} maxLength={4000} aria-label="Message" value={text} onInput={(e) => setText(e.currentTarget.value)}
          placeholder={file ? 'Say what it shows (optional)' : attach ? 'Write a message, or add a photo or video' : 'Write a message'}
        />
        <button class="btn" disabled={sending || (!text.trim() && !file)}>{sending ? (file ? 'Uploading…' : 'Sending…') : 'Send'}</button>
      </form>
      {error && <p class="error" role="alert">{error}</p>}
    </>
  );
}

/** A photo or video on a message, from a short-lived link. */
function Media({ path, name }: { path: string; name: string }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    viewLink(path).then(setUrl, () => setFailed(true));
  }, [path]);
  const video = isVideo(name || path);
  if (failed) return <p class="media-fail">The {video ? 'video' : 'photo'} didn't load. Refresh to try again.</p>;
  if (!url) return <span class="media wait" aria-label={`Loading the ${video ? 'video' : 'photo'}`} />;
  return video
    ? <video class="media" src={url} controls preload="metadata" playsInline aria-label={name || 'Video of the part'} />
    : <a href={url} target="_blank" rel="noopener"><img class="media" src={url} alt={name ? `Photo: ${name}` : 'Photo of the part'} loading="lazy" /></a>;
}

const STATUSES: [Status, string][] = [['new', 'New (to price)'], ['priced', 'Priced'], ['paid', 'Paid'], ['making', 'In progress'], ['done', 'Done'], ['cancelled', 'Cancelled']];

/**
 * For the team: price it, move it along, give the customer a date, send files back, and reach the customer.
 * With a maker's costs on the job, it shows what we keep, and can work out a price from a markup.
 */
function TeamPanel({ order, job, onSaved }: { order: Order; job: Job | null; onSaved: () => Promise<void> }) {
  const { toast } = useApp();
  const [status, setStatus] = useState<Status>(order.status);
  const [amount, setAmount] = useState(order.amount_ngn ? String(order.amount_ngn) : '');
  const [note, setNote] = useState(order.team_note);
  const [due, setDue] = useState(order.due_date ?? '');
  const [markup, setMarkup] = useState(() => localStorage.getItem('cms-markup') ?? '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [contact, setContact] = useState<{ email: string | null; phone: string | null; profile: Profile | null } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    teamCustomer(order.id).then(setContact, () => setContact(null));
  }, [order.id]);

  async function save(e: Event) {
    e.preventDefault();
    const value = money(amount);
    if (status === 'priced' && !value) return toast('Enter the price in naira first.');
    setSaving(true);
    setSaved(false);
    try {
      await teamUpdate(order.id, status, value, note);
      let said = 'Saved. The customer sees it now.';
      if ((due || null) !== (order.due_date ?? null)) {
        await schedule(order.id, due || null).catch(() => { said = 'Saved, but the ready-by date needs the makers database update.'; });
      }
      toast(said);
      await onSaved();
      setSaved(true);
    } catch {
      toast("That didn't save. Try again.");
    }
    setSaving(false);
  }

  // What the job costs us, and a price from the markup the team uses (remembered on this computer).
  const costs = (job?.maker_cost_ngn ?? 0) + (job?.delivery_ngn ?? 0);
  const price = money(amount);
  const pct = Number(markup);
  const suggested = costs && pct > 0 && pct < 1000 ? Math.ceil((costs * (1 + pct / 100)) / 500) * 500 : null;

  async function upload(file?: File) {
    if (!file) return;
    try {
      await deliver(order, file);
      toast(`${file.name} sent to the customer.`);
      await onSaved();
    } catch {
      toast("That file didn't upload. Try again.");
    }
  }

  // A price on a new request is one to send: the customer can only pay once it's marked Priced.
  function changePrice(text: string) {
    setAmount(text);
    if (order.status === 'new' && (status === 'new' || status === 'priced')) setStatus(money(text) ? 'priced' : 'new');
  }
  const wait = job?.maker_days ? `Ready about ${countDays(job.maker_days)} after payment, plus delivery.` : '';

  const p = contact?.profile;
  // The number given with this order comes first: it may be someone else's, for this delivery.
  const given = order.report.contact;
  const phone = given?.phone || p?.phone || contact?.phone || '';
  const dial = readPhone(phone);
  const whatsapp = dial && given?.whatsapp !== false ? dial : null;
  const update = () => whatsappLink(whatsapp!, customerMessage(order, firstName(p ?? null, ''), location.origin));
  return (
    <section class="card team-panel">
      <header class="card-head"><Icon name="team" /><h2>Team</h2><span class="right pill">Only the team sees this</span></header>
      <form class="stack" onSubmit={save}>
        <label for="t-status">Status</label>
        <select id="t-status" value={status} onChange={(e) => { setStatus(e.currentTarget.value as Status); setSaved(false); }}>
          {STATUSES.map(([s, label]) => <option key={s} value={s}>{label}</option>)}
        </select>
        <label for="t-amount">Price in naira <span>{status === 'priced' ? 'Needed' : 'Optional'}{physical(order) ? ', with delivery' : ''}</span></label>
        <input id="t-amount" inputMode="numeric" placeholder="e.g. 25000" value={amount} onInput={(e) => changePrice(e.currentTarget.value)} />
        {costs > 0 && (
          <div class="price-help">
            <p>
              Costs {naira(costs)}
              {price ? (price >= costs ? `, so we keep ${naira(price - costs)} (${Math.round(((price - costs) / price) * 100)}%)` : `, so we lose ${naira(costs - price)}`) : ''}.
            </p>
            <p class="markup">
              <label for="t-markup">Add</label>
              <input
                id="t-markup" inputMode="numeric" placeholder="%" value={markup}
                onInput={(e) => { setMarkup(e.currentTarget.value); localStorage.setItem('cms-markup', e.currentTarget.value); }}
              />
              <span>% on top{suggested ? `: ${naira(suggested)}` : ''}</span>
              {suggested && suggested !== price && <button type="button" class="link" onClick={() => changePrice(String(suggested))}>Use it</button>}
            </p>
          </div>
        )}
        <label for="t-due">Ready by <span>The customer sees this date</span></label>
        <input id="t-due" type="date" value={due} onInput={(e) => setDue(e.currentTarget.value)} />
        {job?.maker_due && <p class="small">The maker's deadline is {dueDay(job.maker_due)}. Leave time for delivery.</p>}
        <label for="t-note">Note to the customer <span>What the price includes</span></label>
        <textarea id="t-note" rows={3} maxLength={2000} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        {wait && (status === 'new' || status === 'priced') && !note.includes(wait) && (
          <p class="small">The maker needs {countDays(job!.maker_days!)}. <button type="button" class="link" onClick={() => setNote([note.trim(), wait].filter(Boolean).join(' '))}>Add it to the note</button></p>
        )}
        <button class="btn" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        {saved && whatsapp && (
          <p class="told">Saved. <a href={update()} target="_blank" rel="noopener">Tell them on WhatsApp too</a></p>
        )}
      </form>
      <div class="stack" style={{ marginTop: '18px' }}>
        <button class="btn plain" onClick={() => picker.current!.click()}>Send a file to the customer</button>
        <input ref={picker} type="file" hidden onChange={(e) => { void upload(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
      </div>
      <dl class="kv" style={{ marginTop: '18px' }}>
        <dt>Customer</dt><dd>{p?.full_name || '–'}{p?.company ? `, ${p.company}` : ''}</dd>
        <dt>Email</dt><dd>{contact?.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : '–'}</dd>
        <dt>Phone</dt>
        <dd>
          {!phone ? '–' : !dial ? phone : (
            <span class="reach">
              <a href={`tel:${dial}`}>{phone}</a>
              {given?.whatsapp !== false && <a class="wa" href={whatsappLink(dial)} target="_blank" rel="noopener">WhatsApp</a>}
            </span>
          )}
        </dd>
        <dt>Deliver to</dt><dd>{[p?.address, order.brief.state || order.report.state].filter(Boolean).join(', ') || '–'}</dd>
      </dl>
      {whatsapp && (
        <a class="btn wa-btn full" href={update()} target="_blank" rel="noopener">
          <Icon name="send" size={14} />WhatsApp them an update
        </a>
      )}
    </section>
  );
}
