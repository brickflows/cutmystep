import { useEffect, useState } from 'preact/hooks';
import { fileLink, KIND, listDelivered, title, type Order } from '../../lib/orders';
import type { Kind } from '../../lib/request';
import { Empty, ext, Icon, progress, short, Ticks, useApp, type IconName } from './ui';

interface Item { key: string; name: string; path: string; date?: string; from: 'us' | 'you'; order: Order }
type Filter = 'all' | 'us' | 'you' | Kind;

const GROUPS: { value: Filter; label: string; icon: IconName }[] = [
  { value: 'all', label: 'All files', icon: 'folder' },
  { value: 'us', label: 'From us', icon: 'download' },
  { value: 'you', label: 'Your uploads', icon: 'upload' },
  { value: 'make', label: 'Parts', icon: 'box' },
  { value: 'fix', label: 'CAD fixes', icon: 'wrench' },
  { value: 'cad', label: 'CAD designs', icon: 'pencil' },
  { value: 'talk', label: 'Enquiries', icon: 'factory' },
];

const matches = (f: Filter, i: Item) => f === 'all' || (f === 'us' || f === 'you' ? i.from === f : i.order.kind === f);

/** Everything the customer uploaded, and everything we sent back. */
export function Files() {
  const { orders, ordersFailed, toast } = useApp();
  const [back, setBack] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!orders) return;
    const open = orders.filter((o) => o.status !== 'cancelled' && o.status !== 'new').slice(0, 40);
    void Promise.all(open.map(async (o) => (await listDelivered(o)).map((f): Item => ({ key: f.path, name: f.name, path: f.path, date: f.created_at, from: 'us', order: o }))))
      .then((found) => setBack(found.flat().sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))), () => setBack([]));
  }, [orders]);

  async function download(i: Item) {
    try {
      location.assign(await fileLink(i.path, i.name));
    } catch {
      toast("That file didn't open. Try again.");
    }
  }

  const uploads: Item[] = (orders ?? []).filter((o) => o.file_path && o.file_name)
    .map((o) => ({ key: o.id, name: o.file_name!, path: o.file_path!, date: o.created_at, from: 'you', order: o }));
  const all = [...(back ?? []), ...uploads].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const words = q.trim().toLowerCase();
  const shown = all.filter((i) => matches(filter, i)).filter((i) => !words || `${i.name} ${title(i.order)}`.toLowerCase().includes(words));
  const latest = back?.[0];
  const loading = orders === null && !ordersFailed;

  return (
    <div class="page">
      <section class="hero">
        <div class="hero-text">
          <p class="kicker">{back?.length ? 'From our team' : 'Your files'}</p>
          <h1>{back?.length ? `${back.length} ${back.length === 1 ? 'file' : 'files'} ready for you` : 'Every file, in one place'}</h1>
          <p>
            {latest ? <>Fixed models, drawings and designs we've sent you. The latest is <b>{latest.name}</b>, for {title(latest.order)}.</>
              : 'Everything you upload is kept here, private to your account. Fixed models and designs we send back appear here too.'}
          </p>
          <div class="hero-actions">
            {latest ? <button class="btn" onClick={() => download(latest)}><Icon name="download" size={15} />Download the latest</button>
              : <a class="btn" href="/app/new"><Icon name="upload" size={15} />Upload a file</a>}
            <button class="btn plain" onClick={() => setFilter(latest ? 'us' : 'you')}>{latest ? 'Show only ours' : 'Show my uploads'}</button>
          </div>
        </div>
        <div class="hero-art art-drone" aria-hidden="true" />
      </section>

      {ordersFailed && <p class="error" role="alert">Your files didn't load. Refresh to try again.</p>}

      <div class="dash-main">
          <div class="files-tools">
            {/* Which files to show. Groups with nothing in them are left out. */}
            <div class="groups-list" role="group" aria-label="Show">
              {GROUPS.map((g) => {
                const n = all.filter((i) => matches(g.value, i)).length;
                if (!n && g.value !== 'all' && filter !== g.value) return null;
                return (
                  <button key={g.value} aria-pressed={filter === g.value} onClick={() => setFilter(g.value)}>
                    <Icon name={g.icon} size={14} />{g.label}<small>{n}</small>
                  </button>
                );
              })}
            </div>
            <label class="search-box">
              <Icon name="search" size={14} />
              <input type="search" placeholder="Search by file or order" aria-label="Search files" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
            </label>
          </div>

          {all.length > 0 && (
            <div class="fcards">
              {all.slice(0, 3).map((i) => (
                <article class="fcard" key={i.key}>
                  <div class="fthumb">
                    <span class={`doc${i.from === 'us' ? ' us' : ''}`} aria-hidden="true">{ext(i.name)}</span>
                    {i.from === 'us' && <span class="chip">From us</span>}
                  </div>
                  <div class="fbody">
                    <span class="fprog"><small>Order</small><Ticks value={progress(i.order)} count={22} /><small>{Math.round(progress(i.order) * 100)}%</small></span>
                    <strong title={i.name}>{i.name}</strong>
                    <span class="fmeta">
                      <small>{i.from === 'us' ? `For ${title(i.order)}` : KIND[i.order.kind]}{i.date ? ` · ${short(i.date)}` : ''}</small>
                      <button class="icon-btn sm" aria-label={`Download ${i.name}`} title="Download" onClick={() => download(i)}><Icon name="download" size={13} /></button>
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}

          <section>
            <h2 class="sec"><Icon name="clock" />{filter === 'all' ? 'All files' : GROUPS.find((g) => g.value === filter)!.label}</h2>
            <div class="card flush">
              {loading && <p class="pad" role="status">Loading…</p>}
              {!loading && !all.length && (
                <Empty title="No files yet">
                  <p>Upload a STEP, DXF, STL, drawing or photo and it's kept here.</p>
                  <a class="btn" href="/app/new"><Icon name="upload" size={15} />Upload a file</a>
                </Empty>
              )}
              {!!all.length && !shown.length && <Empty title="Nothing matches"><p>Try another filter, or clear the search.</p></Empty>}
              {!!shown.length && (
                <div class="table-wrap">
                  <table class="table">
                    <thead><tr><th>Name</th><th>From</th><th class="hide-sm">Order</th><th class="hide-sm">Date</th><th><span class="sr">Download</span></th></tr></thead>
                    <tbody>
                      {shown.map((i) => (
                        <tr key={i.key}>
                          <td><span class="cell-name"><span class={`doc sm${i.from === 'us' ? ' us' : ''}`} aria-hidden="true">{ext(i.name)}</span><span>{i.name}</span></span></td>
                          <td>{i.from === 'us' ? <span class="badge active">Us</span> : <span class="muted">You</span>}</td>
                          <td class="hide-sm"><a class="sub-link" href={`/app/order?id=${i.order.id}`}>{title(i.order)}</a></td>
                          <td class="hide-sm muted">{i.date ? short(i.date) : '–'}</td>
                          <td class="go"><button class="icon-btn sm" aria-label={`Download ${i.name}`} title="Download" onClick={() => download(i)}><Icon name="download" size={13} /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
      </div>
    </div>
  );
}
