import type { ComponentChildren } from 'preact';
import Brief from '../Brief';
import Fix from '../Fix';
import Talk from '../Talk';
import { Icon, type IconName } from './ui';

interface Props {
  kicker: string;
  title: string;
  lede: string;
  art: 'camera' | 'fan' | 'blaster';
  icon: IconName;
  steps: [string, string][];
  children: ComponentChildren;
}

/** A service inside the dashboard: a banner, the form, and how it works beside it. Same forms as the public pages. */
function Service({ kicker, title, lede, art, icon, steps, children }: Props) {
  return (
    <div class="page">
      <section class="hero slim">
        <div class="hero-text">
          <p class="kicker">{kicker}</p>
          <h1>{title}</h1>
          <p>{lede}</p>
        </div>
        <div class={`hero-art art-${art}`} aria-hidden="true" />
      </section>
      <div class="svc-grid">
        <div class="svc-form">{children}</div>
        <aside class="card how-card">
          <header class="card-head"><Icon name={icon} /><h2>How it works</h2></header>
          <ol class="steps-list">
            {steps.map(([a, b], i) => (
              <li key={a}><b>{i + 1}</b><div><strong>{a}</strong><p>{b}</p></div></li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}

export function FixPage() {
  return (
    <Service
      kicker="Fix a CAD file" title="Let our engineers fix it" art="camera" icon="wrench"
      lede="Holes too close to bends, flanges too short, sizes that don't line up. Send the file and get it back right, ready to make."
      steps={[
        ['Pay once', 'One fixed price for the file. No quote to wait for.'],
        ['We fix it', 'An engineer goes through the model and corrects every problem.'],
        ['You approve it', 'The fixed file, with a note on each change, arrives in Files. Happy? We make it.'],
      ]}
    >
      <Fix />
    </Service>
  );
}

export function CadPage() {
  return (
    <Service
      kicker="CAD design" title="No CAD? We'll draw it." art="fan" icon="pencil"
      lede="A sketch, a photo of an old part, or just an idea with rough sizes. Our engineers model it and hand you files any workshop can make from."
      steps={[
        ['Send the brief', "What it is, what it's for, and what you need back."],
        ['Get a price', 'It comes here, free to ask. You only pay if you accept it.'],
        ['We model it', 'Checked against real fabrication rules, so it makes first time.'],
        ['Your files', 'STEP, PDF drawings, DXF: whatever you asked for, in Files.'],
      ]}
    >
      <Brief />
    </Service>
  );
}

export function ProductionPage() {
  return (
    <Service
      kicker="Moulding & batches" title="Moulding and batch runs" art="blaster" icon="factory"
      lede="Making hundreds or thousands, or need a process beyond cutting and printing? Tell an engineer what you want made."
      steps={[
        ['Send the details', 'What it is, how many you need and by when.'],
        ['We plan it with you', 'The right process, the material, and any tooling it needs.'],
        ['You get a price', 'Here, with what it includes. Nothing starts until you accept it.'],
        ['We make it', 'Follow every step here, and message us any time.'],
      ]}
    >
      <Talk />
    </Service>
  );
}
