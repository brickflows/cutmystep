import { useEffect, useState } from 'preact/hooks';
import { listJobs, listMakers, listQuotes, type Job, type Quote } from '../../lib/makers';
import { naira } from '../../lib/money';
import { KIND, names, title, type Order, type Status } from '../../lib/orders';
import { nextStep, type Next } from '../../lib/todo';
import { dueDay } from '../../lib/whatsapp';
import { Board, OrderTable, type Column } from './board';
import { Empty, Icon, KIND_ICON, Segmented, short, useApp } from './ui';

const COLUMNS: Column[] = [
  { key: 'new', label: 'To price', icon: 'alert', match: (o) => o.status === 'new', empty: 'Nothing to price.' },
  { key: 'priced', label: 'Waiting for payment', icon: 'wallet', match: (o) => o.status === 'priced', empty: 'No one is waiting to pay.' },
  { key: 'paid', label: 'Paid, to start', icon: 'play', match: (o) => o.status === 'paid', empty: 'Nothing paid and waiting.' },
  { key: 'making', label: 'In progress', icon: 'loop', match: (o) => o.status === 'making', empty: 'Nothing in progress.' },
  { key: 'done', label: 'Done', icon: 'done', match: (o) => o.status === 'done', empty: 'Nothing finished yet.' },
];
const TABS: { value: Status | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'new', label: 'To price' }, { value: 'priced', label: 'Waiting' }, { value: 'paid', label: 'Paid' },
  { value: 'making', label: 'In progress' }, { value: 'done', label: 'Done' }, { value: 'cancelled', label: 'Cancelled' },
];
type Mode = 'todo' | 'board' | 'list';

/** The team's view: every request from every customer. */
export function Team() {
  const { team, orders, ordersFailed, reloadOrders, toast } = useApp();
  const [who, setWho] = useState<Map<string, string>>(new Map());
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('cms-team-view') as Mode) || 'todo');
  const [tab, setTab] = useState<Status | 'all'>('all');
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');

  // Which maker is on each order, by their code. Empty before the makers migration.
  const [makerOf, setMakerOf] = useState<Map<string, string>>(new Map());
  const [jobs, setJobs] = useState<Map<string, Job>>(new Map());
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (orders?.length) void names(orders.map((o) => o.user_id)).then(setWho, () => {});
    void Promise.all([listJobs(), listMakers(), listQuotes()]).then(([jobs, makers, quotes]) => {
      const code = new Map((makers ?? []).map((m) => [m.id, m.code]));
      setMakerOf(new Map(jobs.flatMap((j) => (j.maker_id && code.has(j.maker_id) ? [[j.request_id, code.get(j.maker_id)!] as const] : []))));
      setJobs(new Map(jobs.map((j) => [j.request_id, j])));
      setQuotes(quotes);
    }, () => toast("Makers and prices didn't load. Refresh to try again.")).finally(() => setLoaded(true));
  }, [orders]);

  if (!team) return <div class="page"><section class="card"><Empty title="This page is for the Zip Fabrication team" /></section></div>;

  const pickMode = (m: Mode) => {
    setMode(m);
    localStorage.setItem('cms-team-view', m);
  };
  const customer = (o: { user_id: string }) => who.get(o.user_id) || 'Customer';
  const maker = (o: { id: string }) => makerOf.get(o.id);
  const words = q.trim().toLowerCase();
  const found = (orders ?? []).filter((o) => !words || `${title(o)} ${KIND[o.kind]} ${o.note} ${customer(o)} ${maker(o) ?? ''}`.toLowerCase().includes(words));
  const shown = found.filter((o) => tab === 'all' || o.status === tab);

  return (
    <div class="page">
      <div class="page-head">
        <div><p class="kicker">Team</p><h1>All requests</h1><p>Price new requests, choose a maker, move each one along, and keep customers posted.</p></div>
        <div class="head-actions">
          <label class="search-box">
            <Icon name="search" size={14} />
            <input type="search" placeholder="Search customer, file or note" aria-label="Search requests" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
          </label>
        </div>
      </div>

      <div class="row-between">
        <Segmented<Mode> label="View" value={mode} onChange={pickMode} options={[{ value: 'todo', label: 'To do', icon: 'check' }, { value: 'board', label: 'Board', icon: 'board' }, { value: 'list', label: 'List', icon: 'list' }]} />
        {mode === 'list' && <Segmented<Status | 'all'> label="Show" value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, count: found.filter((o) => t.value === 'all' || o.status === t.value).length }))} />}
      </div>

      {ordersFailed && <p class="error" role="alert">Requests didn't load. <button class="link" onClick={reloadOrders}>Try again</button></p>}
      {!orders && !ordersFailed && <p role="status">Loading…</p>}
      {orders?.length === 0 && <div class="card"><Empty title="No requests yet"><p>New requests from customers land here.</p></Empty></div>}
      {!!orders?.length && !found.length && <div class="card"><Empty title="Nothing matches"><p>Try other words, or clear the search.</p></Empty></div>}

      {!!found.length && mode === 'todo' && (loaded
        ? <Todo orders={found} jobs={jobs} quotes={quotes} who={customer} maker={maker} />
        : <p role="status">Loading…</p>)}
      {!!found.length && mode === 'board' && <Board columns={COLUMNS} orders={found} who={customer} maker={maker} />}
      {!!found.length && mode === 'list' && (
        <section class="card flush">
          {shown.length ? <OrderTable orders={shown} who={customer} maker={maker} /> : <Empty title="Nothing here"><p>No requests in this list.</p></Empty>}
        </section>
      )}
    </div>
  );
}

const TONES: { tone: Next['tone']; label: string }[] = [
  { tone: 'late', label: 'Late' }, { tone: 'now', label: 'Needs you now' }, { tone: 'wait', label: 'Waiting or on its way' },
];

/** Every open order with what it needs next, oldest first. */
function Todo({ orders, jobs, quotes, who, maker }: {
  orders: Order[]; jobs: Map<string, Job>; quotes: Quote[]; who(o: Order): string; maker(o: Order): string | undefined;
}) {
  const open = orders.flatMap((order) => {
    const job = jobs.get(order.id);
    const next = nextStep(order, job, quotes.filter((q) => q.request_id === order.id), maker(order));
    return next ? [{ order, job, next }] : [];
  }).sort((a, b) => a.order.created_at.localeCompare(b.order.created_at));
  if (!open.length) return <div class="card"><Empty title="All caught up"><p>Nothing needs you right now.</p></Empty></div>;
  return (
    <>
      {TONES.map(({ tone, label }) => {
        const list = open.filter((x) => x.next.tone === tone);
        return !!list.length && (
          <section class="card flush todo" key={tone} aria-labelledby={`todo-${tone}`}>
            <h2 id={`todo-${tone}`} class={tone}>{label} <span class="count">{list.length}</span></h2>
            <ul>
              {list.map(({ order: o, job, next }) => (
                <li key={o.id}>
                  <a href={`/app/order?id=${o.id}`}>
                    <span class="ic" aria-hidden="true"><Icon name={KIND_ICON[o.kind]} size={15} /></span>
                    <span class="what">
                      <strong>{title(o)}</strong>
                      <small>{[who(o), part(o), `sent ${short(o.created_at)}`].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span class={`next ${tone}`}>{next.text}</span>
                    <span class="facts">
                      {maker(o) && <span class="pill mk" title="Maker">{maker(o)}</span>}
                      {!!job?.maker_cost_ngn && <span>Costs {naira(job.maker_cost_ngn + (job.delivery_ngn ?? 0))}</span>}
                      {!!o.amount_ngn && <span>Price {naira(o.amount_ngn)}</span>}
                      {o.due_date && <span>Ready by {dueDay(o.due_date)}</span>}
                    </span>
                    <Icon name="right" size={14} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

/** "4 pieces, 3 mm mild steel": what it is, in a few words. */
function part(o: Order) {
  if (o.kind !== 'make') return KIND[o.kind];
  const s = o.report.spec;
  return [`${o.quantity} ${o.quantity === 1 ? 'piece' : 'pieces'}`, [s?.thickness && `${s.thickness} mm`, s?.material].filter(Boolean).join(' '), s?.process].filter(Boolean).join(', ');
}
