import { useEffect, useRef, useState } from 'preact/hooks';
import type { User } from '@supabase/supabase-js';
import { site } from '../../config';
import { showPhone } from '../../lib/contact';
import { isDemo } from '../../lib/demo';
import { confirmPayment, getProfile, group, isTeam, listOrders, saveProfile, title, type Order, type Profile } from '../../lib/orders';
import { supabase } from '../../lib/supabase';
import { Dashboard } from './Dashboard';
import { Files } from './Files';
import { Makers } from './Makers';
import { NewRequest } from './NewRequest';
import { OrderPage } from './OrderPage';
import { Orders } from './Orders';
import { CadPage, FixPage, ProductionPage } from './Services';
import { Settings } from './Settings';
import { Team } from './Team';
import { Tour } from './Tour';
import { AppContext, firstName, Icon, Mark, Spinner, type AppState, type IconName } from './ui';

export type View = 'dashboard' | 'orders' | 'order' | 'files' | 'new' | 'settings' | 'team' | 'makers' | 'fix' | 'cad' | 'production';

const PAGES: Record<View, () => preact.JSX.Element> = {
  dashboard: Dashboard, orders: Orders, order: OrderPage, files: Files, new: NewRequest, settings: Settings, team: Team, makers: Makers,
  fix: FixPage, cad: CadPage, production: ProductionPage,
};

/** Each page's address and tab title. Moving between them swaps only the page area: the menu stays where it is. */
const ROUTES: Record<View, [path: string, title: string]> = {
  dashboard: ['/app', 'Dashboard'], orders: ['/app/orders', 'Orders'], order: ['/app/order', 'Order'], files: ['/app/files', 'Files'],
  new: ['/app/new', 'New request'], settings: ['/app/settings', 'Settings'], team: ['/app/team', 'All requests'], makers: ['/app/makers', 'Makers'],
  fix: ['/app/fix', 'Fix a CAD file'], cad: ['/app/cad', 'CAD design'], production: ['/app/production', 'Moulding & batches'],
};
/** The dashboard page at an address, or nothing if the address is outside the dashboard. */
const viewAt = (pathname: string) => {
  const path = pathname.replace(/\/+$/, '') || '/';
  return (Object.keys(ROUTES) as View[]).find((v) => ROUTES[v][0] === path);
};
/** Pages only customers see. A team member in the team view is sent to the team's list instead. */
const CUSTOMER_ONLY: View[] = ['dashboard', 'orders', 'files', 'new', 'fix', 'cad', 'production'];
/** Pages only the team sees. Opening one puts a team member in the team view. */
const TEAM_ONLY: View[] = ['team', 'makers'];
const today = () => new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());

/** The signed-in area: the menu, the top bar and the page. The menu shows at once; the page area shows a spinner until it's ready. */
export default function AppShell({ view: start }: { view: View }) {
  const [view, setView] = useState<View>(start);
  const [url, setUrl] = useState(() => location.pathname + location.search);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [team, setTeam] = useState(false);
  // Until we know, show the menu this person saw last time, so it doesn't change under them.
  const [teamMode, setTeamMode] = useState(() => TEAM_ONLY.includes(start)
    || (localStorage.getItem('cms-team') === '1' && (localStorage.getItem('cms-view') ?? (isDemo() ? 'customer' : 'team')) === 'team'));
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [ordersFailed, setOrdersFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [account, setAccount] = useState(false);
  const [toastText, setToastText] = useState('');
  const [touring, setTouring] = useState(false);
  const help = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const accountBox = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement>(null);
  const toastTimer = useRef(0);
  const request = useRef(0);
  const firstUrl = useRef(true);

  const toast = (text: string) => {
    setToastText(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(''), 4500);
  };

  /** Shows the page for the address the browser is now at. */
  function show(next: View) {
    setView(next);
    setUrl(location.pathname + location.search);
    setMenu(false);
    setAccount(false);
    document.title = `${ROUTES[next][1]} | ${site.name}`;
  }

  /** Opens a dashboard page in place, without reloading. Anywhere else loads normally. */
  function go(href: string, replace = false) {
    const to = new URL(href, location.href);
    const next = to.origin === location.origin ? viewAt(to.pathname) : undefined;
    if (!next) return location.assign(href);
    const path = to.pathname + to.search + to.hash;
    if (path === location.pathname + location.search + location.hash) return scrollTo(0, 0);
    history[replace ? 'replaceState' : 'pushState'](null, '', path);
    show(next);
  }

  // Links to dashboard pages open in place; the browser's Back and Forward buttons do the same.
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a?.href || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const to = new URL(a.href);
      if (to.origin !== location.origin || !viewAt(to.pathname)) return;
      e.preventDefault();
      go(a.href);
    };
    const back = () => {
      const next = viewAt(location.pathname);
      if (next) show(next);
      else location.reload();
    };
    // Code outside the dashboard (the shared upload pop-up) asks for a page this way.
    const asked = (e: Event) => go((e as CustomEvent<string>).detail);
    document.addEventListener('click', click);
    addEventListener('popstate', back);
    addEventListener('cms-go', asked);
    return () => {
      document.removeEventListener('click', click);
      removeEventListener('popstate', back);
      removeEventListener('cms-go', asked);
    };
  }, []);

  // Who is signed in. Anyone who isn't goes to the sign-in page, and comes back here after.
  useEffect(() => {
    if (import.meta.env.DEV && isDemo()) return setUser({ id: 'demo', email: 'ada@example.com' } as User);
    if (!supabase) return location.replace('/account');
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) setUser(data.session.user);
      else location.replace(`/account?next=${encodeURIComponent(location.pathname + location.search)}`);
    });
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') location.assign('/');
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      const [p, t] = await Promise.all([getProfile(user.id), isTeam()]);
      localStorage.setItem('cms-team', t ? '1' : '0');
      // The team view is where team members land, unless they switched to the customer view.
      const prefer = localStorage.getItem('cms-view') ?? (isDemo() ? 'customer' : 'team');
      const asTeam = t && (TEAM_ONLY.includes(view) || prefer === 'team');
      if (asTeam && CUSTOMER_ONLY.includes(view)) go('/app/team', true);
      if (!t && TEAM_ONLY.includes(view)) go('/app', true);
      setProfile(p);
      setTeam(t);
      setTeamMode(asTeam);
      setReady(true);
      if (view === 'dashboard' && !asTeam && !p?.toured_at && !localStorage.getItem('cms-toured')) setTouring(true);
      if (new URLSearchParams(location.search).has('tour')) {
        history.replaceState(null, '', location.pathname);
        setTouring(true);
      }
    })();
  }, [user?.id]);

  /**
   * The orders, for the menu's counts and the pages. In the team view, everyone's.
   * Reloading keeps what's on screen until the new list arrives, and leaves it alone if nothing changed.
   */
  const reloadOrders = () => {
    if (!user) return;
    const n = ++request.current;
    const quiet = orders !== null;
    setOrdersFailed(false);
    listOrders(user.id, teamMode).then(
      (next) => n === request.current && setOrders((prev) => (prev && JSON.stringify(prev) === JSON.stringify(next) ? prev : next)),
      () => n === request.current && !quiet && setOrdersFailed(true),
    );
  };
  useEffect(() => {
    if (ready) reloadOrders();
  }, [ready, teamMode]);

  // After moving to another page: back to the top, and the latest orders fetched in the background.
  useEffect(() => {
    if (firstUrl.current) {
      firstUrl.current = false;
      return;
    }
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
    if (ready) reloadOrders();
  }, [url]);

  // The other pages' drawings, fetched once this one is up, so their banners are ready when opened.
  useEffect(() => {
    if (!ready || matchMedia('(max-width: 900px)').matches) return;
    const t = setTimeout(() => ['ship', 'drone', 'camera', 'fan', 'blaster'].forEach((n) => { new Image().src = `/bg/${n}-ink.webp`; }), 2500);
    return () => clearTimeout(t);
  }, [ready]);

  // Back from Paystack: /account sends the reference on to here.
  useEffect(() => {
    if (!user) return;
    const reference = new URLSearchParams(location.search).get('reference');
    if (!reference) return;
    history.replaceState(null, '', location.pathname + (view === 'order' ? `?id=${new URLSearchParams(location.search).get('id')}` : ''));
    toast('Checking your payment…');
    void confirmPayment(reference).then((paid) => {
      const order = sessionStorage.getItem('cms-paying');
      sessionStorage.removeItem('cms-paying');
      if (order && view !== 'order') return go(`/app/order?id=${order}&payment=${paid ? 'ok' : 'pending'}`, true);
      toast(paid ? 'Payment received. Thank you.' : "We haven't received the payment yet. If you were charged, it shows here once Paystack confirms it.");
    }).catch(() => toast("We couldn't check the payment. Refresh in a minute."));
  }, [user?.id]);

  // Ctrl K (⌘K on a Mac) jumps to search.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      if (matchMedia('(max-width: 900px)').matches) setMenu(true);
      search.current?.focus();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  // The account menu closes on a click elsewhere, or Escape.
  useEffect(() => {
    if (!account) return;
    const click = (e: MouseEvent) => !accountBox.current?.contains(e.target as Node) && setAccount(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setAccount(false);
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key);
    };
  }, [account]);

  function finishTour() {
    setTouring(false);
    localStorage.setItem('cms-toured', '1');
    const toured_at = new Date().toISOString();
    setProfile((p) => ({ full_name: '', company: '', phone: '', address: '', ...p, toured_at }));
    if (user) void saveProfile(user.id, { toured_at }).catch(() => {});
  }

  function switchView(toTeam: boolean) {
    localStorage.setItem('cms-view', toTeam ? 'team' : 'customer');
    setOrders(null);
    setTeamMode(toTeam);
    go(toTeam ? '/app/team' : '/app');
  }

  function find(e: Event) {
    e.preventDefault();
    const q = search.current!.value.trim();
    go(`${teamMode ? '/app/team' : '/app/orders'}${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  }

  const openHelp = () => {
    setMenu(false);
    help.current!.showModal();
  };
  const me = user ? { id: user.id, email: user.email || (user.phone ? `+${user.phone}` : '') } : null;
  const state: AppState | null = me && ready ? {
    me, profile, setProfile, team, teamMode, orders, ordersFailed, reloadOrders, toast, openHelp,
    startTour: () => {
      if (view !== 'dashboard') go('/app');
      setTouring(true);
    },
  } : null;
  // The page appears once we know who's signed in and their orders have arrived (or failed to).
  const loading = !state || (orders === null && !ordersFailed);
  const signOut = () => (isDemo() ? location.assign('/app?demo=off') : void supabase!.auth.signOut());
  const name = me ? profile?.full_name.trim() || firstName(profile, me.email) : '';
  const initials = me ? (profile?.full_name.trim() || me.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') : '';
  const Page = PAGES[view];
  const open = orders?.filter((o) => group(o) === 'action' || group(o) === 'active').length ?? 0;
  const due = orders?.filter((o) => (teamMode ? o.status === 'new' : o.status === 'priced')).length ?? 0;
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgent);

  const item = (href: string, icon: IconName, label: string, here: boolean, extra?: { tour?: string; count?: number }) => (
    <a class="item" href={href} aria-current={here ? 'page' : undefined} data-tour={extra?.tour}>
      <Icon name={icon} />{label}{!!extra?.count && <span class="count">{extra.count}</span>}
    </a>
  );
  const crumb = view === 'dashboard' ? <span class="crumb"><Icon name="calendar" size={14} />{today()}</span>
    : view === 'team' ? <span class="crumb"><Icon name="team" size={14} />Team view</span>
    : view === 'order' ? <a class="crumb" href={teamMode ? '/app/team' : '/app/orders'}><Icon name="left" size={14} />{teamMode ? 'All requests' : 'Orders'}</a>
    : <a class="crumb" href={teamMode ? '/app/team' : '/app'}><Icon name="left" size={14} />{teamMode ? 'All requests' : 'Dashboard'}</a>;

  return (
    <AppContext.Provider value={state as AppState}>
      <div class="app">
        <div class={`scrim${menu ? ' open' : ''}`} onClick={() => setMenu(false)} />

        <aside class={`side${menu ? ' open' : ''}`} aria-label="Dashboard menu">
          <div class="brand-row">
            <a class="brand" href={teamMode ? '/app/team' : '/app'}>
              <Mark />
              <span><strong>Zip Fabrication</strong><small>{teamMode ? 'Team view' : 'Customer area'}</small></span>
            </a>
            <button class="icon-btn sm close" aria-label="Close the menu" onClick={() => setMenu(false)}><Icon name="x" size={14} /></button>
          </div>

          <form class="side-search" role="search" onSubmit={find}>
            <Icon name="search" size={14} />
            <input ref={search} type="search" placeholder={teamMode ? 'Search requests' : 'Search orders'} aria-label={teamMode ? 'Search requests' : 'Search orders'} />
            <kbd>{mac ? '⌘K' : 'Ctrl K'}</kbd>
          </form>

          {!teamMode && (
            <a class="item new" href="/app/new" aria-current={view === 'new' ? 'page' : undefined}>
              <span class="plus"><Icon name="plus" size={14} /></span>New request
            </a>
          )}
          <p class="group-label">Main</p>
          {teamMode ? (
            <>
              {item('/app/team', 'team', 'All requests', view === 'team' || view === 'order', { count: due })}
              {item('/app/makers', 'factory', 'Makers', view === 'makers')}
              {item('/app/settings', 'gear', 'Settings', view === 'settings')}
            </>
          ) : (
            <>
              {item('/app', 'home', 'Dashboard', view === 'dashboard')}
              {item('/app/orders', 'box', 'Orders', view === 'orders' || view === 'order', { tour: 'orders', count: open })}
              {item('/app/files', 'folder', 'Files', view === 'files', { tour: 'files' })}
              <p class="group-label">Services</p>
              {item('/app/fix', 'wrench', 'Fix a CAD file', view === 'fix')}
              {item('/app/cad', 'pencil', 'CAD design', view === 'cad')}
              {item('/app/production', 'factory', 'Moulding & batches', view === 'production')}
            </>
          )}

          {!!orders?.length && (
            <details class="recent" open>
              <summary>Recent<Icon name="down" size={14} /></summary>
              <ul>
                {orders.slice(0, 4).map((o) => (
                  <li key={o.id}><a href={`/app/order?id=${o.id}`} title={title(o)}>{title(o)}</a></li>
                ))}
              </ul>
            </details>
          )}

          <div class="spacer" />
          <div class="side-foot">
            <button class="item" data-tour="help" onClick={openHelp}><Icon name="help" />Help</button>
            {!teamMode && item('/app/settings', 'gear', 'Settings', view === 'settings', { tour: 'settings' })}
          </div>

          {me && ready ? (
            <div class="account" ref={accountBox}>
              {account && (
                <div class="account-menu" role="menu">
                  <a class="item" role="menuitem" href="/app/settings"><Icon name="user" />Your details</a>
                  {!teamMode && <button class="item" role="menuitem" onClick={() => { setAccount(false); state!.startTour(); }}><Icon name="play" />Show me around</button>}
                  <a class="item" role="menuitem" href="/"><Icon name="home" />Zip Fabrication website</a>
                  <button class="item" role="menuitem" onClick={signOut}><Icon name="out" />Sign out</button>
                </div>
              )}
              <button class="account-btn" aria-expanded={account} aria-haspopup="menu" onClick={() => setAccount(!account)}>
                <span class="avatar" aria-hidden="true">{initials}</span>
                <span class="who"><strong>{name}</strong><small>{me.email}</small></span>
                <Icon name="down" size={14} />
              </button>
            </div>
          ) : (
            <div class="account" aria-hidden="true">
              <div class="account-btn ghost"><span class="avatar" /><span class="who"><i /><i /></span></div>
            </div>
          )}

          {team && (
            <div class="switch" role="group" aria-label="Switch view">
              <button aria-pressed={!teamMode} onClick={() => teamMode && switchView(false)}><Icon name="user" size={13} />Customer</button>
              <button aria-pressed={teamMode} onClick={() => !teamMode && switchView(true)}><Icon name="team" size={13} />Team</button>
            </div>
          )}
        </aside>

        <div class="app-main">
          <header class="topbar">
            <button class="icon-btn menu-btn" aria-label="Open the menu" aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button>
            {crumb}
            <div class="top-actions">
              <a
                class="icon-btn" href={teamMode ? '/app/team' : '/app/orders?tab=action'}
                aria-label={due ? `${due} ${teamMode ? 'to price' : 'need your action'}` : 'Nothing needs your action'}
                title={due ? `${due} ${teamMode ? 'to price' : 'need your action'}` : 'Nothing needs your action'}
              >
                <Icon name="bell" />{due > 0 && <i class="dot" />}
              </a>
              {!teamMode && <a class="btn" href="/app/new" data-tour="new"><Icon name="plus" size={15} />New</a>}
            </div>
          </header>
          <main id="main" ref={main} tabIndex={-1}>
            {loading ? <Spinner label="Loading your dashboard" /> : <Page key={url} />}
          </main>
        </div>
      </div>

      <dialog class="help" ref={help} aria-labelledby="help-title" onClick={(e) => e.target === help.current && help.current?.close()}>
        <div class="help-head">
          <span class="ic" aria-hidden="true"><Icon name="help" /></span>
          <div><h2 id="help-title">How can we help?</h2><p>Talk to an engineer about a part, a price or anything else.</p></div>
          <button class="icon-btn sm" aria-label="Close" onClick={() => help.current!.close()}><Icon name="x" size={14} /></button>
        </div>
        <ul class="help-list">
          {site.bookingUrl && <li><a href={site.bookingUrl} target="_blank" rel="noopener"><span class="ic"><Icon name="calendar" /></span><span><strong>Book a call</strong><small>A short call with an engineer</small></span><Icon name="arrow" size={14} /></a></li>}
          {site.whatsapp && <li><a href={`https://wa.me/${site.whatsapp}`} target="_blank" rel="noopener"><span class="ic"><Icon name="chat" /></span><span><strong>WhatsApp</strong><small>{showPhone(site.whatsapp)}, messages only</small></span><Icon name="arrow" size={14} /></a></li>}
          {site.phone && <li><a href={`tel:${site.phone}`}><span class="ic"><Icon name="phone" /></span><span><strong>Call us</strong><small>{showPhone(site.phone)}</small></span><Icon name="arrow" size={14} /></a></li>}
          {site.email && <li><a href={`mailto:${site.email}`}><span class="ic"><Icon name="send" /></span><span><strong>Email</strong><small>{site.email}</small></span><Icon name="arrow" size={14} /></a></li>}
          <li><a href={teamMode ? '/app/team' : '/app/orders'} onClick={() => help.current!.close()}><span class="ic"><Icon name="chat" /></span><span><strong>Message us on an order</strong><small>Open any order and write to us there</small></span><Icon name="right" size={14} /></a></li>
          <li><a href="/#faq"><span class="ic"><Icon name="help" /></span><span><strong>Common questions</strong><small>Answers to what people ask most</small></span><Icon name="right" size={14} /></a></li>
          {!teamMode && state && <li><button onClick={() => { help.current!.close(); state.startTour(); }}><span class="ic"><Icon name="play" /></span><span><strong>Show me around again</strong><small>The two-minute tour of this dashboard</small></span><Icon name="right" size={14} /></button></li>}
        </ul>
      </dialog>

      {touring && me && <Tour name={firstName(profile, me.email)} onDone={finishTour} />}
      {toastText && <div class="toast" role="status">{toastText}</div>}
    </AppContext.Provider>
  );
}
