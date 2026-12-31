import { useState } from 'preact/hooks';
import type { Maker, Quote } from '../../lib/makers';
import { best } from '../../lib/todo';
import { money } from './JobCard';
import { Icon, when } from './ui';

/** The prices makers gave for a part, side by side. The team types in each answer, then picks one. */
export function Quotes({ quotes, makers, using, saving, onSave, onRemove, onUse }: {
  quotes: Quote[];
  makers: Maker[];
  /** The maker on the job, and the price agreed with them. */
  using: { maker_id: string | null; maker_cost_ngn: number | null };
  saving: boolean;
  onSave(q: Quote): Promise<boolean>;
  onRemove(q: Quote): void;
  onUse(q: Quote, m: Maker): void;
}) {
  const { cheapest, fastest } = best(quotes);
  const rows = quotes.flatMap((q) => {
    const maker = makers.find((m) => m.id === q.maker_id);
    return maker ? [{ q, maker }] : [];
  }).sort((a, b) => (a.q.price_ngn ?? Infinity) - (b.q.price_ngn ?? Infinity) || a.maker.name.localeCompare(b.maker.name));
  return (
    <div class="quotes">
      <h3>Prices from makers</h3>
      <p class="small">Type in what each one says. Only the team sees these.</p>
      <ul>
        {rows.map(({ q, maker }) => (
          <QuoteRow
            key={q.maker_id} quote={q} maker={maker} saving={saving}
            cheapest={cheapest.has(q.maker_id)} fastest={fastest.has(q.maker_id)}
            chosen={using.maker_id === q.maker_id && !!q.price_ngn && using.maker_cost_ngn === q.price_ngn}
            onSave={onSave} onRemove={() => onRemove(q)} onUse={(next) => onUse(next, maker)}
          />
        ))}
      </ul>
    </div>
  );
}

function QuoteRow({ quote, maker, cheapest, fastest, chosen, saving, onSave, onRemove, onUse }: {
  quote: Quote; maker: Maker; cheapest: boolean; fastest: boolean; chosen: boolean; saving: boolean;
  onSave(q: Quote): Promise<boolean>; onRemove(): void; onUse(q: Quote): void;
}) {
  const [price, setPrice] = useState(quote.price_ngn ? String(quote.price_ngn) : '');
  const [days, setDays] = useState(quote.days ? String(quote.days) : '');
  // The database takes 1 to 365 days, and prices above zero.
  const typedDays = Math.min(365, money(days) ?? 0) || null;
  const next: Quote = { ...quote, price_ngn: money(price) || null, days: typedDays };
  const changed = next.price_ngn !== quote.price_ngn || next.days !== quote.days;
  const id = `q-${maker.id}`;

  async function use() {
    if (changed && !(await onSave(next))) return;
    onUse(next);
  }
  return (
    <li class={chosen ? 'using' : ''}>
      <div class="fit-head">
        <span class="code">{maker.code}</span>
        <div>
          <strong>{maker.name}</strong>
          <span>{quote.price_ngn ? 'Price in' : quote.asked_at ? `Asked ${when(quote.asked_at)}` : 'No price yet'}</span>
        </div>
        {cheapest && <span class="pill ok">Cheapest</span>}
        {fastest && <span class="pill ok">Fastest</span>}
        <button type="button" class="icon-btn sm" disabled={saving} aria-label={`Remove ${maker.name}'s price`} title="Remove" onClick={onRemove}><Icon name="x" size={13} /></button>
      </div>
      <form class="quote-form" onSubmit={(e) => { e.preventDefault(); void onSave(next); }}>
        <label for={`${id}-price`}>Price, ₦<input id={`${id}-price`} inputMode="numeric" placeholder="e.g. 30000" value={price} onInput={(e) => setPrice(e.currentTarget.value)} /></label>
        <label for={`${id}-days`}>Days needed<input id={`${id}-days`} inputMode="numeric" placeholder="e.g. 4" value={days} onInput={(e) => setDays(e.currentTarget.value)} /></label>
        {changed && <button class="btn sm plain" disabled={saving}>Save</button>}
        {chosen && !changed ? <span class="pill ok">Using this</span>
          : next.price_ngn && <button type="button" class="btn sm" disabled={saving} onClick={() => void use()}>Use this price</button>}
      </form>
    </li>
  );
}
