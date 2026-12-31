/**
 * One page for each way we make parts, at /services/<slug>. People search for the process ("laser cutting Lagos")
 * far more than for their trade, so these pages are written for those searches. All of them share one layout
 * (src/pages/services/[slug].astro).
 *
 * Materials, thicknesses and extras come from src/lib/catalogue.ts when the process is on the upload page, so the
 * two never disagree. The design tips quote the scanner's own limits (src/lib/scan/rules.ts).
 *
 * Same rules as the industry pages: nothing made up. No prices, lead times, machine names or customer names until
 * they're real.
 */
import { PRINT, RULES } from '../lib/scan/rules';
import type { How } from './industries';

export interface Service {
  slug: string;
  /** The tag the industry pages use for this way of making parts. */
  how: How;
  name: string;
  /** One line for the card on /services. */
  short: string;
  title: string;
  description: string;
  headline: [string, string];
  lede: string;
  /** Its name in src/lib/catalogue.ts, when customers can pick it on the upload page. */
  process?: string;
  /** cad: the scanner comes first. send: a short form for a drawing, photo or sketch. */
  start: 'cad' | 'send';
  send: { title: string; file: string; hint: string; ask: string; placeholder: string };
  uses: { name: string; text: string }[];
  /** What to send. */
  files: string;
  /** Materials, for processes that aren't on the upload page. */
  materials?: string[];
  tips: { title: string; text: string }[];
  faq: [question: string, answer: string][];
  related: string[];
}

/** A number of sheet thicknesses, in words: "twice". */
const times = (n: number) => ({ 1: 'once', 2: 'twice' } as Record<number, string>)[n] ?? `${n} times`;

export const SERVICES: Service[] = [
  {
    slug: 'laser-cutting',
    how: 'laser',
    name: 'Laser cutting',
    short: 'Flat metal parts cut straight from your DXF or STEP: plates, brackets, gaskets, signs and panels.',
    title: 'Laser cutting in Lagos, delivered across Nigeria | Zip Fabrication',
    description: 'Upload a DXF or STEP and get steel, stainless or aluminium parts laser cut in Lagos. Free design check before cutting. One part or a batch, delivered across Nigeria.',
    headline: ['Laser cut parts,', 'straight from your file.'],
    lede: 'Upload your DXF or STEP and our scanner checks holes, edges and units in seconds, before any metal is cut. Our fabricators in Lagos cut it, and we deliver it anywhere in Nigeria.',
    process: 'Laser cutting',
    start: 'cad',
    send: {
      title: 'Send a drawing instead',
      file: 'A drawing, sketch or photo',
      hint: 'Every size marked, in mm',
      ask: 'What should we cut?',
      placeholder: 'e.g. 20 mounting plates, 150 × 100 mm, 3 mm mild steel, four 8 mm holes 10 mm from each corner.',
    },
    uses: [
      { name: 'Plates and brackets', text: 'Base plates, mounting plates, gussets, and brackets that are bent afterwards.' },
      { name: 'Signs and lettering', text: 'Letters, logos and house numbers cut from steel or aluminium.' },
      { name: 'Gaskets, shims and spacers', text: 'Flat pieces cut to an exact outline, with every hole where it should be.' },
      { name: 'Panels and covers', text: 'Machine guards, cover plates and control panels with cut-outs for switches and screens.' },
      { name: 'Decorative screens', text: 'Patterned panels for gates, partitions, balconies and light fittings.' },
      { name: 'Robot and drone frames', text: 'Chassis plates, motor mounts and arms for robotics and student projects.' },
    ],
    files: 'A DXF or STEP at full size, in millimetres, is scanned straight away. PDF drawings and photos with sizes are checked by hand.',
    tips: [
      { title: 'Holes at least as wide as the sheet', text: `Make holes and slots at least ${RULES.minHole === 1 ? 'as wide as the sheet is thick' : `${RULES.minHole} times the sheet thickness`}: on 3 mm sheet, no smaller than ${RULES.minHole * 3} mm. Smaller ones come out rough, or not at all.` },
      { title: 'Leave metal round every hole', text: `Keep at least ${RULES.minWeb === 1 ? 'one sheet thickness' : `${RULES.minWeb} sheet thicknesses`} of metal between a hole and an edge, or between two holes. A thinner strip can tear or warp.` },
      { title: 'Draw it at full size, in mm', text: 'A file drawn in inches, or scaled down, gets cut at the wrong size. The scanner flags a part that looks far too small or too big.' },
    ],
    faq: [
      ['What files can I send for laser cutting?', 'A DXF or STEP, at full size in millimetres, is best: the scanner checks it straight away. A PDF drawing or a photo with every size marked works too, and we draw it for you.'],
      ['How thick can you cut?', 'The upload page lists the sheet thicknesses you can pick. For thicker plate, tell us the size and we confirm whether we can cut it, with your price.'],
      ['Do you laser cut wood or acrylic?', 'We cut metal as standard. For wood or acrylic, tell us the sheet size and quantity, and we’ll confirm whether we can take it on.'],
      ['Is there a minimum order?', 'No. We cut one part for a prototype or a repair, or a batch for production.'],
    ],
    related: ['sheet-metal-bending', 'welding-fabrication', 'cnc-machining'],
  },
  {
    slug: 'sheet-metal-bending',
    how: 'bend',
    name: 'Sheet metal bending',
    short: 'Cut, then bent on a press brake: enclosures, trays, guards, chassis and L and U brackets.',
    title: 'Sheet metal bending and fabrication in Lagos | Zip Fabrication',
    description: 'Sheet metal parts cut and bent in Lagos from your STEP file: enclosures, brackets, trays and guards. Bends checked before cutting, delivered across Nigeria.',
    headline: ['Cut, bent and', 'ready to bolt on.'],
    lede: 'Send the STEP of your finished part. The scanner finds every bend and checks flanges and holes near bends, then our fabricators cut it and bend it on a press brake in Lagos.',
    process: 'Cutting and bending',
    start: 'cad',
    send: {
      title: 'Send a sketch instead',
      file: 'A drawing, sketch or photo',
      hint: 'Mark the bends and every size',
      ask: 'What should we make?',
      placeholder: 'e.g. 10 L brackets, 2 mm galvanised steel, 50 mm each side, 40 mm wide, one 8 mm hole in each side.',
    },
    uses: [
      { name: 'Enclosures and boxes', text: 'Electrical boxes, control cabinets and covers for electronics.' },
      { name: 'L and U brackets', text: 'Brackets that hold shelves, panels, pipes, motors and machines.' },
      { name: 'Trays and channels', text: 'Cable trays, drip trays, channels and troughs.' },
      { name: 'Guards and covers', text: 'Belt guards, fan guards and covers over moving parts.' },
      { name: 'Chassis and frames', text: 'Folded chassis for machines, robots and equipment.' },
      { name: 'Kitchen and shop fittings', text: 'Stainless shelves, worktop edges, hoods and display parts.' },
    ],
    files: 'The STEP of the finished, bent part is best: we work out the flat shape. A DXF works too, if your note says where it bends.',
    tips: [
      { title: 'Long enough flanges', text: `A press brake needs something to grip. Make each flange at least ${RULES.minFlange} times the sheet thickness, measured from the outside of the bend: on 2 mm sheet, at least ${RULES.minFlange * 2} mm.` },
      { title: 'Holes away from bends', text: `Keep holes at least ${times(RULES.holeToBend)} the sheet thickness from where a bend starts, or they stretch into ovals.` },
      { title: 'Say if a bend isn’t 90°', text: 'Most bends are right angles. The scanner asks about bends a few degrees off 90°, in case that was a slip of the mouse.' },
    ],
    faq: [
      ['Can you cut and bend from one file?', 'Yes. Send the STEP of the finished part and we work out the flat shape, cut it and bend it.'],
      ['What if I only have a DXF?', 'That works. A DXF is flat, so it can’t show the bends: say in your note where each bend goes, which way, and at what angle.'],
      ['Can you weld the corners of a box?', 'Yes. Add welding when you upload, and we weld the corners where the bent sides meet.'],
      ['Can you powder coat it?', 'Yes. Add powder coating when you upload, and put the colour you want in your note.'],
    ],
    related: ['laser-cutting', 'welding-fabrication', '3d-printing'],
  },
  {
    slug: 'welding-fabrication',
    how: 'weld',
    name: 'Welding and fabrication',
    short: 'Pieces cut and welded into something that carries weight: frames, stands, racks, cages and mounts.',
    title: 'Welding and steel frame fabrication in Lagos | Zip Fabrication',
    description: 'Steel frames, stands, racks and cages cut and welded in Lagos from your sketch or drawing. Powder coating available. Delivered anywhere in Nigeria.',
    headline: ['Frames and stands', 'built to carry the load.'],
    lede: 'A sketch with sizes is enough. We plan the cuts and the welds, our fabricators in Lagos build it, and we deliver it anywhere in Nigeria, painted or powder coated if you like.',
    process: 'Welded frame',
    start: 'send',
    send: {
      title: 'Send your sketch',
      file: 'A sketch, drawing or photo',
      hint: 'Mark every length, and what sits on it',
      ask: 'What should we build?',
      placeholder: 'e.g. A stand for a 1,000 litre tank, 1.5 m tall, 1.2 × 1.2 m top, 50 mm box tube, powder coated black.',
    },
    uses: [
      { name: 'Frames and stands', text: 'Machine stands, tank stands, workbenches and equipment frames.' },
      { name: 'Racks and shelving', text: 'Storage racks, display rails and heavy shelving.' },
      { name: 'Cages and guards', text: 'AC cages, lockable boxes and guards around machines.' },
      { name: 'Mounting frames', text: 'Solar panel mounts, generator frames and brackets for equipment.' },
      { name: 'Gym equipment', text: 'Squat racks, pull-up bars and weight storage.' },
      { name: 'Additions to a frame you have', text: 'Brackets, gussets and extensions made to fit what you already own.' },
    ],
    files: 'A sketch or photo with every length marked is enough. A STEP or a drawing is even better.',
    tips: [
      { title: 'Mark every length', text: 'Height, width, depth and the length of each piece. If you know the tube or angle size, say it; if not, we suggest one.' },
      { title: 'Say what it carries', text: 'A tank, a generator, people? The weight decides how thick the steel and how big the welds need to be.' },
      { title: 'Choose a finish', text: 'Bare mild steel rusts, especially outdoors. Ask for paint or powder coating, or choose stainless or galvanised steel.' },
    ],
    faq: [
      ['Do I need a CAD file for a frame?', 'No. A sketch with every length marked, or a photo of a frame like the one you want, is enough. We draw it before it’s made.'],
      ['Should it be mild steel or stainless?', 'Mild steel is strong and the cheapest, but rusts unless it’s painted or powder coated. Stainless doesn’t rust and costs more. Tell us where it goes and we suggest one.'],
      ['Can you powder coat the frame?', 'Yes. Ask for powder coating and tell us the colour.'],
      ['Can you make several of the same frame?', 'Yes, one or many. Tell us how many with your request, and we price the batch.'],
    ],
    related: ['sheet-metal-bending', 'laser-cutting', 'cnc-machining'],
  },
  {
    slug: '3d-printing',
    how: 'print',
    name: '3D printing',
    short: 'Prototypes, enclosures, jigs and replacement plastic parts, printed before you commit to metal.',
    title: '3D printing service in Lagos, delivered across Nigeria | Zip Fabrication',
    description: 'Upload an STL or STEP and get it 3D printed in PLA, PETG, ABS or TPU. Free check for thin walls and size. Prototypes, cases and spare parts delivered across Nigeria.',
    headline: ['Print it first,', 'before you cut metal.'],
    lede: 'Upload your STL or STEP and the scanner checks its size, thin walls and units in seconds. We print it in Lagos and deliver it anywhere in Nigeria: one prototype or a batch.',
    process: '3D printing',
    start: 'cad',
    send: {
      title: 'Send a photo instead',
      file: 'A photo or sketch',
      hint: 'Put a ruler beside the part if you can',
      ask: 'What should we print?',
      placeholder: 'e.g. A cover for a remote control battery compartment. The old one is lost. About 45 × 30 mm.',
    },
    uses: [
      { name: 'Prototypes', text: 'Check the look, size and fit of a design before you pay for metal or a mould.' },
      { name: 'Electronics enclosures', text: 'Cases for boards, sensors and controllers, with holes for every port.' },
      { name: 'Jigs and fixtures', text: 'Holders and guides that make a workshop job faster and the same every time.' },
      { name: 'Replacement plastic parts', text: 'Clips, knobs, covers and pieces no shop sells anymore.' },
      { name: 'Scale models', text: 'Architectural models and product mock-ups to show a client.' },
      { name: 'Robot and drone parts', text: 'Mounts, brackets and bodies for robotics and student projects.' },
    ],
    files: 'An STL, 3MF or STEP. STL and STEP files are scanned straight away. No model? Send a photo or sketch with sizes.',
    tips: [
      { title: `Walls at least ${PRINT.minWall} mm thick`, text: `Thinner walls can break, or not print at all. The scanner measures the thinnest wall and tells you if it's under ${PRINT.minWall} mm.` },
      { title: 'Mind the size', text: `Most printers take parts up to ${PRINT.bed.join(' × ')} mm. Bigger parts are printed in pieces and joined.` },
      { title: 'Pick the plastic for where it goes', text: 'PLA is fine indoors but softens in hot sun. For outdoor or hot places, choose PETG or ABS; for grips and seals, the flexible TPU.' },
    ],
    faq: [
      ['Which files can you print from?', 'STL, 3MF or STEP. The scanner checks STL and STEP files straight away. A photo or sketch with sizes works too: we model it for you first.'],
      ['How big can you print?', `Up to about ${PRINT.bed.join(' × ')} mm in one piece. Bigger parts are printed in pieces and joined.`],
      ['Is a printed part strong enough to use?', 'For many jobs, yes: covers, cases, clips and jigs. PETG and ABS are tougher than PLA. For parts that carry real load, we suggest metal.'],
      ['Can you print just one?', 'Yes. One prototype, or a batch of the same part.'],
    ],
    related: ['laser-cutting', 'cnc-machining', 'sheet-metal-bending'],
  },
  {
    slug: 'cnc-machining',
    how: 'cnc',
    name: 'CNC machining',
    short: 'Solid parts machined to your drawing: shafts, bushings, blocks and replacement machine parts.',
    title: 'CNC machining in Lagos: custom machined parts | Zip Fabrication',
    description: 'Machined parts made in Lagos from your drawing or the old part: shafts, bushings, blocks and machine spares. Every file checked by an engineer, delivered across Nigeria.',
    headline: ['Machined parts,', 'made to your drawing.'],
    lede: 'Send your STEP and a drawing, or the worn part. An engineer checks tool access, inside corners, tolerances and the material by hand, then sends you a price.',
    start: 'send',
    send: {
      title: 'Send your drawing',
      file: 'A drawing, STEP or photo of the old part',
      hint: 'Mark the sizes and tolerances that matter',
      ask: 'What should we machine?',
      placeholder: 'e.g. 4 bushings, 25 mm outside, 12 mm bore (must fit a 12 mm shaft), 30 mm long, in brass or bronze.',
    },
    uses: [
      { name: 'Shafts, bushings and pins', text: 'Turned to size, with the fits you need.' },
      { name: 'Blocks and plates', text: 'Parts with pockets, threads and holes in exactly the right place.' },
      { name: 'Replacement machine parts', text: 'Worn or broken parts remade from the old one or a drawing.' },
      { name: 'Metal jigs and fixtures', text: 'For jobs a printed jig won’t survive.' },
      { name: 'Pulleys and couplings', text: 'Made to fit the shafts and belts you already have.' },
      { name: 'Prototypes in metal', text: 'When a printed part isn’t strong or accurate enough.' },
    ],
    files: 'A STEP with a PDF drawing that marks tolerances and threads. No drawing? Send the old part’s photos and sizes, and we model it.',
    materials: ['Aluminium', 'Mild steel', 'Stainless steel', 'Plastics'],
    tips: [
      { title: 'Mark the sizes that matter', text: 'Put tolerances only where parts fit together. Tight tolerances everywhere cost more and rarely help.' },
      { title: 'Expect round inside corners', text: 'A cutter is round, so pockets have rounded inside corners. If something must fit into a sharp corner, tell us.' },
      { title: 'Say what it does', text: 'What it fits, what turns it and how hot it gets help us pick the right material.' },
    ],
    faq: [
      ['How do I get a price for CNC machining?', 'Send your STEP and drawing, or photos of the old part. An engineer checks it by hand and sends you a price.'],
      ['What tolerances can you hold?', 'Put the tolerances you need on your drawing. We confirm what can be held with your price, before anything is made.'],
      ['Can you copy a worn part without a drawing?', 'Yes. Send photos of the part with its main sizes, or the part itself. We measure it, model it and make it.'],
      ['Do you machine just one part?', 'Yes. One replacement part, or a batch.'],
    ],
    related: ['3d-printing', 'laser-cutting', 'welding-fabrication'],
  },
];

export const service = (slug: string) => SERVICES.find((s) => s.slug === slug);

/** The service page for each tag on the industry pages. */
export const SERVICE_FOR = Object.fromEntries(SERVICES.map((s) => [s.how, s.slug])) as Record<How, string>;
