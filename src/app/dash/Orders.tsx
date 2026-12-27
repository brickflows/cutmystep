import { useState } from 'preact/hooks';
import { group, KIND, title, type Group } from '../../lib/orders';
import { Board, OrderTable, usePay, type Column } from './board';
import { Empty, Icon, Segmented, useApp } from './ui';

const COLUMNS: Column[] = [
  { key: 'action', label: 'Needs your action', icon: 'alert', match: (o) => group(o) === 'action', empty: 'Nothing to pay or answer right now.' },
  { key: 'active', label: 'In progress', icon: 'loop', match: (o) => group(o) === 'active', empty: 'Nothing in progress.' },
  { key: 'done', label: 'Done', icon: 'done', match: (o) => group(o) === 'done', empty: 'Finished orders land here.' },
];
const TABS: { value: Group | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'action', label: 'Needs action' }, { value: 'active', label: 'In progress' }, { value: 'done', label: 'Done' }, { value: 'cancelled', label: 'Cancelled' },
];
type Mode = 'board' | 'list';

export function Orders() {
  const { orders, ordersFailed, reloadOrders } = useApp();
  const { paying, payNow } = usePay();
  const params = new URLSearchParams(location.search);
  const [tab, setTab] = useState<Group | 'all'>(() => (params.get('tab') as Group) || 'all');
  const [mode, setMode] = useState<Mode>(() => (params.get('tab') ? 'list' : (localStorage.getItem('cms-orders-view') as Mode) || 'board'));
  const [q, setQ] = useState(() => params.get('q') ?? '');

  const pickMode = (m: Mode) => {
    setMode(m);
    localStorage.setItem('cms-orders-view', m);
  };
  const pickTab = (t: Group | 'all') => {
    setTab(t);
    history.replaceState(null, '', t === 'all' ? location.pathname : `?tab=${t}`);
  };
  const words = q.trim().toLowerCase();
  const found = (orders ?? []).filter((o) => !words || `${title(o)} ${KIND[o.kind]} ${o.note} ${o.team_note}`.toLowerCase().includes(words));
  const shown = found.filter((o) => tab === 'all' || group(o) === tab);
  const cancelled = found.filter((o) => o.status === 'cancelled').length;

  return (
    <div class="page">
      <div class="page-head">
        <div><h1>Orders</h1><p>Everything you've sent us: parts, fixes, designs and enquiries.</p></div>
        <div class="head-actions">
          <label class="search-box">
            <Icon name="search" size={14} />
            <input type="search" placeholder="Search by file or note" aria-label="Search orders" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
          </label>
          <a class="btn" href="/app/new"><Icon name="plus" size={15} />New request</a>
        </div>
      </div>

      <div class="row-between">
        <Segmented<Mode> label="View" value={mode} onChange={pickMode} options={[{ value: 'board', label: 'Board', icon: 'board' }, { value: 'list', label: 'List', icon: 'list' }]} />
        {mode === 'list' && <Segmented label="Show" value={tab} onChange={pickTab} options={TABS.map((t) => ({ ...t, count: found.filter((o) => t.value === 'all' || group(o) === t.value).length }))} />}
      </div>

      {ordersFailed && <p class="error" role="alert">Your orders didn't load. <button class="link" onClick={reloadOrders}>Try again</button></p>}
      {!orders && !ordersFailed && <p role="status">Loading…</p>}
      {orders?.length === 0 && (
        <div class="card">
          <Empty title="No orders yet">
            <p>Upload a CAD file, send a sketch, or ask about moulding and batch runs.</p>
            <a class="btn" href="/app/new"><Icon name="plus" size={15} />Start a request</a>
          </Empty>
        </div>
      )}
      {!!orders?.length && words && !found.length && <div class="card"><Empty title="Nothing matches"><p>Try other words, or clear the search.</p></Empty></div>}

      {!!found.length && mode === 'board' && (
        <>
          <Board columns={COLUMNS} orders={found} add onPay={payNow} paying={paying} />
          {cancelled > 0 && <button class="more" onClick={() => { pickMode('list'); pickTab('cancelled'); }}>{cancelled} cancelled. See them in the list<Icon name="right" size={13} /></button>}
        </>
      )}
      {!!found.length && mode === 'list' && (
        <section class="card flush">
          {shown.length ? <OrderTable orders={shown} /> : <Empty title="Nothing here"><p>No orders in this list.</p></Empty>}
        </section>
      )}
    </div>
  );
}
