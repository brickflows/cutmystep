import Uploader from '../Uploader';
import { firstName, Icon, Mark, useApp } from './ui';

/** Start anything: drop a file here, try the sample, or go to the page for a fix, a design or bigger runs. */
export function NewRequest() {
  const { me, profile, openHelp } = useApp();
  const name = firstName(profile, me.email);
  return (
    <div class="page begin">
      <div class="greet">
        <Mark />
        <h1>What are we making{name ? `, ${name}` : ''}?</h1>
      </div>
      <div class="composer-card">
        <Uploader label="Choose a file" prompt="Drop a STEP, DXF or STL here to get a part made. A drawing or photo works too." />
      </div>
      <p class="fine">Your file is checked on your device first. We don't see it until you send it, and nothing is made until you accept a price.</p>
      <ul class="ideas" aria-label="Or start with">
        <li><button data-upload="sample"><span class="ic violet"><Icon name="spark" size={14} /></span>Try it with our sample part</button></li>
        <li><a href="/app/fix"><span class="ic orange"><Icon name="wrench" size={14} /></span>Fix my CAD file</a></li>
        <li><a href="/app/cad"><span class="ic blue"><Icon name="pencil" size={14} /></span>Design it from my sketch or photo</a></li>
        <li><a href="/app/production"><span class="ic green"><Icon name="factory" size={14} /></span>Plan a batch or moulding run</a></li>
        <li><button onClick={openHelp}><span class="ic pink"><Icon name="chat" size={14} /></span>Ask an engineer first</button></li>
      </ul>
    </div>
  );
}
