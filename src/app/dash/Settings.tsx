import { useEffect, useState } from 'preact/hooks';
import { isDemo } from '../../lib/demo';
import { naira } from '../../lib/money';
import { fixFee, saveProfile, setFixFee, type Profile } from '../../lib/orders';
import { supabase } from '../../lib/supabase';
import { Icon, useApp } from './ui';

const EMPTY: Profile = { full_name: '', company: '', phone: '', address: '', toured_at: null };

export function Settings() {
  const { me, profile, setProfile, team, teamMode, toast, startTour } = useApp();
  const [form, setForm] = useState<Profile>({ ...EMPTY, ...profile });
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<Profile>) => setForm((f) => ({ ...f, ...part }));

  async function save(e: Event) {
    e.preventDefault();
    setSaving(true);
    const fields = { full_name: form.full_name.trim(), company: form.company.trim(), phone: form.phone.trim(), address: form.address.trim() };
    try {
      await saveProfile(me.id, fields);
      setProfile({ ...form, ...fields });
      toast('Saved.');
    } catch {
      toast("That didn't save. Try again in a minute.");
    }
    setSaving(false);
  }

  return (
    <div class="page">
      <div class="page-head"><div><h1>Settings</h1><p>How we reach you, and where we deliver.</p></div></div>

      <div class="settings-grid">
        <section class="card">
          <header class="card-head"><Icon name="user" /><h2>Your details</h2></header>
          <form class="stack form-grid" onSubmit={save}>
            <div>
              <label for="s-name">Full name</label>
              <input id="s-name" autoComplete="name" maxLength={120} value={form.full_name} onInput={(e) => change({ full_name: e.currentTarget.value })} />
            </div>
            <div>
              <label for="s-company">Company or school <span>Optional</span></label>
              <input id="s-company" autoComplete="organization" maxLength={120} value={form.company} onInput={(e) => change({ company: e.currentTarget.value })} />
            </div>
            <div>
              <label for="s-phone">Phone number <span>So we can call you about a part</span></label>
              <input id="s-phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={40} value={form.phone} onInput={(e) => change({ phone: e.currentTarget.value })} />
            </div>
            <div>
              <label for="s-email">Email <span>You sign in with this</span></label>
              <input id="s-email" value={me.email} disabled />
            </div>
            <div class="wide">
              <label for="s-address">Delivery address</label>
              <textarea id="s-address" rows={3} autoComplete="street-address" maxLength={500} value={form.address} onInput={(e) => change({ address: e.currentTarget.value })} />
            </div>
            <div class="wide"><button class="btn" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </section>

        <div class="stack-gap">
          <section class="card">
            <header class="card-head"><Icon name="gear" /><h2>Account</h2></header>
            <div class="action-list">
              {!teamMode && <button onClick={startTour}><Icon name="play" size={14} /><span><strong>Show me around again</strong><small>The two-minute tour</small></span></button>}
              <a href="/"><Icon name="home" size={14} /><span><strong>Zip Fabrication website</strong><small>Services, questions and more</small></span></a>
              <button onClick={() => (isDemo() ? location.assign('/app?demo=off') : void supabase?.auth.signOut())}><Icon name="out" size={14} /><span><strong>Sign out</strong><small>{me.email}</small></span></button>
            </div>
          </section>
          {team && <FeeSetting />}
        </div>
      </div>
    </div>
  );
}

/** Team only: the fixed price for fixing a customer's model. */
function FeeSetting() {
  const { toast } = useApp();
  const [fee, setFee] = useState<string | null>(null);
  useEffect(() => {
    void fixFee().then((f) => setFee(f ? String(f) : ''));
  }, []);

  async function save(e: Event) {
    e.preventDefault();
    const value = Math.round(Number((fee ?? '').replace(/[^\d.]/g, ''))) || 0;
    try {
      await setFixFee(value);
      toast(value ? `Fixing a model now costs ${naira(value)}. New fix requests are priced at this.` : 'Fix fee removed. Fixes are now priced by hand.');
    } catch {
      toast("That didn't save. Try again.");
    }
  }

  return (
    <section class="card team-panel">
      <header class="card-head"><Icon name="wallet" /><h2>Fix fee</h2><span class="right pill">Team</span></header>
      <form class="stack" onSubmit={save}>
        <label for="s-fee">What fixing a model costs, in naira <span>Empty: price each fix by hand</span></label>
        <input id="s-fee" inputMode="numeric" placeholder="e.g. 15000" value={fee ?? ''} disabled={fee === null} onInput={(e) => setFee(e.currentTarget.value)} />
        <p class="small">New "Let us fix it" requests arrive already priced at this, so customers can pay straight away. The site shows it too.</p>
        <button class="btn">Save the fee</button>
      </form>
    </section>
  );
}
