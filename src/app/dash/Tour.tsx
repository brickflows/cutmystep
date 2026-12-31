import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** The tour points at these menu items, in this order. */
const MARKS = [
  { key: 'new', title: 'Start here', text: 'Upload a STEP, DXF or STL to get a part made. Or send a sketch, a photo or an idea and we design it.' },
  // The rest are in the menu on the left.
  { key: 'orders', title: 'Follow every order', text: 'Prices, payments and progress for everything you send us. Open an order to pay, download files or message us.' },
  { key: 'files', title: 'Your files', text: 'Everything you uploaded, and the files we send back to you: fixed models, drawings and designs.' },
  { key: 'settings', title: 'Tell us where to reach you', text: 'Add your phone number and delivery address, so we can call you about a part and get it to you.' },
  { key: 'help', title: 'Stuck? Ask us', text: 'Book a call with an engineer, or message us. You can also start this tour again from here.' },
];

/** First visit: what Zip Fabrication is, then a quick look around the menu. */
export function Tour({ name, onDone }: { name: string; onDone: () => void }) {
  const [slide, setSlide] = useState(0);
  const [mark, setMark] = useState(-1);
  const [box, setBox] = useState<DOMRect | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // Follow the item being pointed at, also when the window changes size.
  useLayoutEffect(() => {
    if (mark < 0) return;
    const place = () => {
      const el = document.querySelector(`[data-tour="${MARKS[mark]!.key}"]`);
      const rect = el?.getBoundingClientRect();
      if (!rect || !rect.width) return next();
      el!.scrollIntoView({ block: 'nearest' });
      setBox(el!.getBoundingClientRect());
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [mark]);

  function showAround() {
    dialog.current?.close();
    // On phones the menu is folded away, so the tour stops at the welcome.
    if (matchMedia('(max-width: 900px)').matches) return onDone();
    setMark(0);
  }
  function next() {
    setMark((m) => {
      if (m + 1 >= MARKS.length) {
        onDone();
        return -1;
      }
      return m + 1;
    });
  }

  if (mark >= 0 && box) {
    const m = MARKS[mark]!;
    // Beside the item when there's room (the menu), otherwise below it (the top bar).
    const width = 340; // as wide as .coach in app.css
    const beside = box.right + 18 + width < innerWidth - 12;
    const place = beside
      ? { left: box.right + 18, top: Math.min(Math.max(box.top - 8, 12), innerHeight - 250) }
      : { left: Math.max(12, Math.min(box.right - width, innerWidth - width - 12)), top: box.bottom + 14 };
    return (
      <>
        <div class="coach-ring" style={{ left: box.left - 4, top: box.top - 4, width: box.width + 8, height: box.height + 8 }} />
        <div class="coach" role="dialog" aria-modal="true" aria-labelledby="coach-title" style={place}>
          <small>{mark + 1} of {MARKS.length}</small>
          <h3 id="coach-title">{m.title}</h3>
          <p>{m.text}</p>
          <div class="foot">
            <button class="link" onClick={onDone}>Skip</button>
            <div>
              {mark > 0 && <button class="btn plain" onClick={() => setMark(mark - 1)}>Back</button>}
              <button class="btn" onClick={next} autoFocus>{mark + 1 === MARKS.length ? 'Done' : 'Next'}</button>
            </div>
          </div>
        </div>
      </>
    );
  }
  if (mark >= 0) return null;

  return (
    <dialog class="welcome" ref={dialog} aria-labelledby="welcome-title" onCancel={(e) => { e.preventDefault(); onDone(); }}>
      <div class="top">
        <p class="kicker">{slide === 0 ? 'Welcome to Zip Fabrication' : 'What you can do here'}</p>
        <h2 id="welcome-title">{slide === 0 ? `${name ? `Hi ${name}. ` : ''}Let's make something.` : 'Four ways to start'}</h2>
        <p>{slide === 0 ? 'We take you from a CAD file, a sketch or an idea to a finished part in your hands.' : 'You can do all of them from this dashboard.'}</p>
        <span class="top-caption">Heavy-lift drone, drawn by our team</span>
      </div>
      <div class="body">
        {slide === 0 ? (
          <ol class="how">
            <li><b>1</b><div><strong>Send us your file or idea</strong><p>A STEP, DXF or STL, or a sketch, a photo or a few lines about what you need.</p></div></li>
            <li><b>2</b><div><strong>We check it and send a price</strong><p>Our engineers catch the mistakes before anything is cut. You see the price here.</p></div></li>
            <li><b>3</b><div><strong>Pay, and we make it</strong><p>Card, bank transfer or USSD. Our fabricators in Lagos make your part, and we deliver it anywhere in Nigeria.</p></div></li>
            <li><b>4</b><div><strong>We check it before it reaches you</strong><p>Follow every step under Orders, and message us any time.</p></div></li>
          </ol>
        ) : (
          <div class="grid4">
            <div><strong>Make a part</strong><p>Laser cutting, bending, welding and 3D printing, from your file.</p></div>
            <div><strong>Fix my CAD file</strong><p>Our engineers correct your model so it makes first time.</p></div>
            <div><strong>Design it for me</strong><p>No CAD? We turn your sketch or idea into a proper model.</p></div>
            <div><strong>Moulding &amp; batches</strong><p>Injection moulding, batch runs and more. Talk to an engineer.</p></div>
          </div>
        )}
        <div class="foot">
          <div class="dots" aria-hidden="true"><i class={slide === 0 ? 'on' : ''} /><i class={slide === 1 ? 'on' : ''} /></div>
          <div>
            {slide === 0 ? (
              <>
                <button class="btn plain" onClick={onDone}>Skip</button>
                <button class="btn" onClick={() => setSlide(1)} autoFocus>Next</button>
              </>
            ) : (
              <>
                <button class="btn plain" onClick={() => setSlide(0)}>Back</button>
                <button class="btn" onClick={showAround} autoFocus>Show me around</button>
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
