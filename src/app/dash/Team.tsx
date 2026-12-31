import { useEffect, useState } from 'preact/hooks';
import { listJobs, listMakers } from '../../lib/makers';
import { KIND, names, title, type Status } from '../../lib/orders';
import { Board, OrderTable, type Column } from './board';
import { Empty, Icon, Segmented, useApp } from './ui';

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
type Mode = 'board' | 'list';

/** The team's view: every request from every customer. */
export function Team() {
  const { team, orders, ordersFailed, reloadOrders } = useApp();
  const [who, setWho] = useState<Map<string, string>>(new Map());
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('cms-team-view') as Mode) || 'board');
  const [tab, setTab] = useState<Status | 'all'>('all');
  const [q, setQ] = useState(() => new URLSearchParams(location.search).get('q') ?? '');

  // Which maker is on each order, by their code. Empty before the makers migration.
  const [makerOf, setMakerOf] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (orders?.length) void names(orders.map((o) => o.user_id)).then(setWho, () => {});
    void Promise.all([listJobs(), listMakers()]).then(([jobs, makers]) => {
      const code = new Map((makers ?? []).map((m) => [m.id, m.code]));
      setMakerOf(new Map(jobs.flatMap((j) => (j.maker_id && code.has(j.maker_id) ? [[j.request_id, code.get(j.maker_id)!] as const] : []))));
    }, () => {});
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
        <Segmented<Mode> label="View" value={mode} onChange={pickMode} options={[{ value: 'board', label: 'Board', icon: 'board' }, { value: 'list', label: 'List', icon: 'list' }]} />
        {mode === 'list' && <Segmented<Status | 'all'> label="Show" value={tab} onChange={setTab} options={TABS.map((t) => ({ ...t, count: found.filter((o) => t.value === 'all' || o.status === t.value).length }))} />}
      </div>

      {ordersFailed && <p class="error" role="alert">Requests didn't load. <button class="link" onClick={reloadOrders}>Try again</button></p>}
      {!orders && !ordersFailed && <p role="status">Loading…</p>}
      {orders?.length === 0 && <div class="card"><Empty title="No requests yet"><p>New requests from customers land here.</p></Empty></div>}
      {!!orders?.length && !found.length && <div class="card"><Empty title="Nothing matches"><p>Try other words, or clear the search.</p></Empty></div>}

      {!!found.length && mode === 'board' && <Board columns={COLUMNS} orders={found} who={customer} maker={maker} />}
      {!!found.length && mode === 'list' && (
        <section class="card flush">
          {shown.length ? <OrderTable orders={shown} who={customer} maker={maker} /> : <Empty title="Nothing here"><p>No requests in this list.</p></Empty>}
        </section>
      )}
    </div>
  );
}
