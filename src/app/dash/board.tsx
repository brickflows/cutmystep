/** Orders as cards on a board, or as rows in a table. The Orders page and the team view both use these. */
import { useState } from 'preact/hooks';
import { naira } from '../../lib/money';
import { KIND, pay, steps, title, type Order } from '../../lib/orders';
import { problems, summarize } from '../../lib/scan/summary';
import { Badge, Icon, KIND_ICON, KindTag, progress, short, Ticks, useApp, type IconName } from './ui';

/** What a card says under its title: our note, the customer's note, the scan, or what happens next. */
export function blurb(o: Order) {
  const findings = o.report.findings ?? [];
  if (o.team_note) return o.team_note;
  if (o.note) return o.note;
  if (findings.length) return `${problems(findings.length)} found: ${summarize(findings).join(', ')}`;
  return steps(o.kind).find((s) => s.status === o.status)?.hint ?? 'Cancelled.';
}

const pieces = (o: Order) => o.kind === 'make' || o.kind === 'talk';

/** Opens Paystack for an order, and says what happened if it didn't open. */
export function usePay() {
  const { toast, reloadOrders } = useApp();
  const [paying, setPaying] = useState('');
  async function payNow(o: Order) {
    setPaying(o.id);
    const result = await pay(o.id).catch(() => 'failed' as const);
    if (result === 'opened') return;
    setPaying('');
    if (result === 'changed') {
      toast('That price has changed. Here is the latest.');
      reloadOrders();
    } else toast(result === 'closed' ? "Online payment isn't open yet. We'll contact you about paying." : "The payment page didn't open. Try again.");
  }
  return { paying, payNow };
}

/** The ready-by date, while it's still to come. */
const due = (o: Order) => (o.due_date && o.status !== 'done' && o.status !== 'cancelled' ? short(`${o.due_date.slice(0, 10)}T12:00:00`) : '');

export function OrderCard({ order, who, maker, onPay, paying }: { order: Order; who?: string; maker?: string; onPay?: (o: Order) => void; paying?: string }) {
  const p = progress(order);
  return (
    <article class="ocard">
      <h3>
        <span class="ic" aria-hidden="true"><Icon name={KIND_ICON[order.kind]} size={13} /></span>
        <a href={`/app/order?id=${order.id}`}>{title(order)}</a>
      </h3>
      {who && <span class="who">{who}</span>}
      <p>{blurb(order)}</p>
      {order.status !== 'cancelled' && <span class="ocard-progress"><Ticks value={p} count={30} /><b>{Math.round(p * 100)}%</b></span>}
      <span class="ocard-tags"><KindTag kind={order.kind} /><Badge order={order} />{maker && <span class="pill mk" title="Maker">{maker}</span>}</span>
      {onPay && order.status === 'priced' && !!order.amount_ngn && (
        <button class="btn sm blue pay" disabled={!!paying} onClick={() => onPay(order)}>
          {paying === order.id ? 'Opening Paystack…' : `Pay ${naira(order.amount_ngn)}`}
        </button>
      )}
      <span class="ocard-foot">
        <span title="Sent"><Icon name="calendar" size={12} />{short(order.created_at)}</span>
        {due(order) && <span class="due" title="Ready by"><Icon name="clock" size={12} />{due(order)}</span>}
        {pieces(order) && <span><Icon name="layers" size={12} />{order.quantity} pcs</span>}
        {!!order.amount_ngn && <span class="amt">{naira(order.amount_ngn)}</span>}
      </span>
    </article>
  );
}

export interface Column { key: string; label: string; icon: IconName; match(o: Order): boolean; empty: string }

export function Board({ columns, orders, who, maker, add, onPay, paying }: {
  columns: Column[];
  orders: Order[];
  who?: (o: Order) => string;
  /** The team view: the code of the maker on each order. */
  maker?: (o: Order) => string | undefined;
  /** Show a "New request" link on each column. */
  add?: boolean;
  onPay?: (o: Order) => void;
  paying?: string;
}) {
  return (
    <div class={`board${columns.length > 3 ? ' tight' : ''}`} style={{ '--cols': columns.length }}>
      {columns.map((c) => {
        const list = orders.filter(c.match);
        return (
          <section class="col" key={c.key} aria-labelledby={`col-${c.key}`}>
            <header>
              <Icon name={c.icon} size={15} />
              <h2 id={`col-${c.key}`}>{c.label}</h2>
              <span class="count">{list.length}</span>
              {add && <a class="icon-btn sm" href="/app/new" aria-label="New request" title="New request"><Icon name="plus" size={14} /></a>}
            </header>
            {list.length ? list.map((o) => <OrderCard key={o.id} order={o} who={who?.(o)} maker={maker?.(o)} onPay={onPay} paying={paying} />) : <p class="col-empty">{c.empty}</p>}
            {add && <a class="col-add" href="/app/new"><Icon name="plus" size={13} />New request</a>}
          </section>
        );
      })}
    </div>
  );
}

export function OrderTable({ orders, who, maker }: { orders: Order[]; who?: (o: Order) => string; maker?: (o: Order) => string | undefined }) {
  return (
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Name</th>
            {who && <th>Customer</th>}
            {maker && <th class="hide-sm">Maker</th>}
            <th class="hide-sm">Type</th>
            <th>Status</th>
            <th class="hide-sm">Progress</th>
            <th class="num">Price</th>
            <th class="hide-sm">Sent</th>
            <th><span class="sr">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td>
                <a class="cell-name" href={`/app/order?id=${o.id}`}>
                  <span class="ic" aria-hidden="true"><Icon name={KIND_ICON[o.kind]} size={13} /></span><span>{title(o)}</span>
                </a>
              </td>
              {who && <td class="muted">{who(o)}</td>}
              {maker && <td class="hide-sm">{maker(o) ? <span class="pill mk">{maker(o)}</span> : <span class="muted">–</span>}</td>}
              <td class="hide-sm"><span class="pill">{KIND[o.kind]}</span></td>
              <td><Badge order={o} /></td>
              <td class="hide-sm">{o.status === 'cancelled' ? <span class="muted">–</span> : <Ticks value={progress(o)} count={18} />}</td>
              <td class="num">{o.amount_ngn ? naira(o.amount_ngn) : <span class="muted">–</span>}</td>
              <td class="hide-sm muted">{short(o.created_at)}</td>
              <td class="go"><a class="icon-btn sm" href={`/app/order?id=${o.id}`} aria-label={`Open ${title(o)}`}><Icon name="right" size={14} /></a></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
