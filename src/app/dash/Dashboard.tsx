import { naira } from '../../lib/money';
import { group, KIND, statusLabel, steps, title, type Order } from '../../lib/orders';
import { usePay } from './board';
import { Empty, firstName, Icon, KIND_ICON, progress, short, Ticks, useApp, type IconName } from './ui';

/** Ways to start, each with the drawing from the page it opens. */
const STARTS: { href: string; icon: IconName; name: string; text: string; art: string }[] = [
  { href: '/app/new', icon: 'box', name: 'Make a part', text: 'Laser cutting, bending, welding and 3D printing from your STEP, DXF or STL.', art: 'drone' },
  { href: '/app/fix', icon: 'wrench', name: 'Fix a CAD file', text: 'Our engineers correct your model so it makes first time.', art: 'camera' },
  { href: '/app/cad', icon: 'pencil', name: 'Design from a sketch', text: 'No CAD? Send a sketch, a photo or an idea and we model it.', art: 'fan' },
  { href: '/app/production', icon: 'factory', name: 'Moulding & batches', text: 'Moulding, batch runs, machining and casting.', art: 'blaster' },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function Dashboard() {
  const { me, profile, orders, ordersFailed, reloadOrders, startTour } = useApp();
  const { paying, payNow } = usePay();

  const count = (g: string) => orders?.filter((o) => group(o) === g).length ?? 0;
  const spent = orders?.filter((o) => ['paid', 'making', 'done'].includes(o.status)).reduce((sum, o) => sum + (o.amount_ngn ?? 0), 0) ?? 0;
  const live = (orders ?? [])
    .filter((o) => group(o) === 'action' || group(o) === 'active')
    .sort((a, b) => Number(b.status === 'priced') - Number(a.status === 'priced'));
  const name = firstName(profile, me.email);
  const fresh = orders !== null && orders.length === 0;
  const checks = [
    { done: !!(profile?.toured_at || localStorage.getItem('cms-toured')), icon: 'play' as const, text: 'Take the tour', sub: 'Two minutes around here', action: <button class="btn sm plain" onClick={startTour}>Start</button> },
    { done: !!(profile?.phone && profile?.address), icon: 'pin' as const, text: 'Add your details', sub: 'Phone and delivery address', action: <a class="btn sm plain" href="/app/settings">Add</a> },
    { done: !!orders?.length, icon: 'upload' as const, text: 'Send a request', sub: 'A file, sketch or idea', action: <a class="btn sm plain" href="/app/new">Start</a> },
  ];
  const checked = checks.filter((c) => c.done).length;

  return (
    <div class="page">
      <section class="hero">
        <div class="hero-text">
          <p class="kicker">{fresh ? 'Welcome' : 'Welcome back'}</p>
          <h1>{greeting()}{name && `, ${name}`}</h1>
          <p>{fresh ? "Let's make your first part. Upload a CAD file, send us a sketch, or ask about bigger runs." : 'Prices, payments and progress for every part you send us.'}</p>
          <div class="hero-actions">
            <a class="btn" href="/app/new"><Icon name="plus" size={15} />Upload a part</a>
            <a class="btn plain" href="/app/fix"><Icon name="wrench" size={14} />Fix a CAD file</a>
          </div>
        </div>
        <div class="hero-art art-ship" aria-hidden="true" />
      </section>

      {ordersFailed && <p class="error" role="alert">Your orders didn't load. <button class="link" onClick={reloadOrders}>Try again</button></p>}

      <div class="dash-grid">
        <div class="dash-main">
          <section>
            <h2 class="sec"><Icon name="target" />In progress<a class="sec-link" href="/app/orders">All orders<Icon name="right" size={13} /></a></h2>
            {orders === null && !ordersFailed && <p role="status">Loading…</p>}
            {fresh && (
              <div class="card">
                <Empty title="Nothing here yet">
                  <p>When you send us a file or a brief, it shows here with its price and progress.</p>
                  <a class="btn" href="/app/new"><Icon name="plus" size={15} />Start a request</a>
                </Empty>
              </div>
            )}
            {!!orders?.length && !live.length && (
              <div class="card"><Empty title="Nothing in progress"><p>Finished orders are under <a href="/app/orders?tab=done">Orders</a>.</p></Empty></div>
            )}
            {!!live.length && (
              <div class="targets">
                {live.slice(0, 4).map((o) => <Target key={o.id} order={o} paying={paying} onPay={payNow} />)}
              </div>
            )}
            {live.length > 4 && <a class="more" href="/app/orders">See all {live.length} in progress<Icon name="right" size={13} /></a>}
          </section>
        </div>

        <aside class="dash-side">
          <section>
            <h2 class="sec"><Icon name="layers" />At a glance</h2>
            <div class="quick">
              <a class="tile hot" href="/app/orders?tab=action"><span class="ic"><Icon name="alert" size={14} /></span><strong>{count('action')}</strong><span>Needs your action</span></a>
              <a class="tile" href="/app/orders?tab=active"><span class="ic"><Icon name="clock" size={14} /></span><strong>{count('active')}</strong><span>In progress</span></a>
              <a class="tile" href="/app/orders?tab=done"><span class="ic"><Icon name="done" size={14} /></span><strong>{count('done')}</strong><span>Done</span></a>
              <div class="tile"><span class="ic"><Icon name="wallet" size={14} /></span><strong>{naira(spent)}</strong><span>Paid so far</span></div>
            </div>
          </section>

          {checked < checks.length && (
            <section class="card pillars">
              <header class="card-head"><h2>Getting started</h2><span class="right pill">{checked} of {checks.length}</span></header>
              <div class="meter" aria-hidden="true"><i style={{ width: `${(checked / checks.length) * 100}%` }} /></div>
              <ul>
                {checks.map((c) => (
                  <li key={c.text} class={c.done ? 'ok' : ''}>
                    <span class="ic"><Icon name={c.done ? 'check' : c.icon} size={14} /></span>
                    <div><strong>{c.text}</strong><span>{c.sub}</span></div>
                    {c.done ? <span class="pill ok">Done</span> : c.action}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <section>
        <h2 class="sec"><Icon name="spark" />Start something new</h2>
        <div class="starts">
          {STARTS.map((s) => (
            <a class="start" href={s.href} key={s.name}>
              <span class={`start-art art-${s.art}`}><span class="ic"><Icon name={s.icon} size={14} /></span></span>
              <span class="start-body"><strong>{s.name}<Icon name="arrow" size={13} /></strong><span>{s.text}</span></span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

/** One order in progress: how far along it is, and paying when it's priced. */
function Target({ order, paying, onPay }: { order: Order; paying: string; onPay: (o: Order) => void }) {
  const p = progress(order);
  const path = steps(order.kind);
  const at = path.findIndex((s) => s.status === order.status);
  return (
    <article class="target">
      <div class="target-head">
        <div>
          <h3><a href={`/app/order?id=${order.id}`}>{title(order)}</a></h3>
          <span class="sub">{KIND[order.kind]}{(order.kind === 'make' || order.kind === 'talk') && ` · ${order.quantity} pcs`}</span>
        </div>
        <span class="ic" aria-hidden="true"><Icon name={KIND_ICON[order.kind]} size={14} /></span>
      </div>
      <div class="target-figure"><strong>{Math.round(p * 100)}%</strong><span>{statusLabel(order)}</span></div>
      <Ticks value={p} count={44} tall />
      <div class="target-foot">
        <span>Step {at + 1} of {path.length} · {short(order.created_at)}</span>
        {order.status === 'priced' && order.amount_ngn ? (
          <button class="btn sm blue" disabled={!!paying} onClick={() => onPay(order)}>{paying === order.id ? 'Opening…' : `Pay ${naira(order.amount_ngn)}`}</button>
        ) : (
          <span class="amt">{order.amount_ngn ? naira(order.amount_ngn) : 'Price coming'}</span>
        )}
      </div>
    </article>
  );
}
