/**
 * One page for each industry we make parts for, at /industries/<slug>. Every page has the same layout
 * (src/pages/industries/[slug].astro); what's written here is what makes each one worth finding on Google, so
 * keep it specific to that trade: its parts, what its people have to hand when they start, and what goes wrong.
 *
 * Rules: nothing made up. No prices, lead times, customer names, reviews or numbers of jobs until they're real.
 * `made` is true only for trades we've already made parts for.
 *
 * Photos: put them in public/industries/ and list them under `photos`. Until then the page shows none (in
 * `npm run dev` it shows where they go).
 *
 * To add an industry, copy one block, change everything in it, and add its slug to a few `related` lists.
 */

/** The ways we make parts, as tags on each part. */
export type How = 'laser' | 'bend' | 'weld' | 'print' | 'cnc';
export const HOW: Record<How, string> = {
  laser: 'Laser cutting',
  bend: 'Bending',
  weld: 'Welding',
  print: '3D printing',
  cnc: 'CNC machining',
};

export interface Industry {
  slug: string;
  name: string;
  /** One line for the card on /industries. */
  short: string;
  /** The browser tab and Google's blue link: what people in this trade would search for. */
  title: string;
  /** Google's grey text under the link. About 150 characters. */
  description: string;
  /** The big heading, in two parts: the second is set in the italic serif. */
  headline: [string, string];
  lede: string;
  /** We've already made parts for this trade. */
  made: boolean;
  /**
   * How people in this trade usually start. cad: they have a CAD file, so the scanner comes first. send: they have
   * a photo, the broken part, measurements, a drawing or a logo, so a short form comes first. Both are offered.
   */
  start: 'cad' | 'send';
  /** The words on the short form, in this trade's terms. */
  send: { title: string; file: string; hint: string; ask: string; placeholder: string };
  parts: { name: string; text: string; how: How[] }[];
  /** What to have ready: the first step of "How to start". */
  bring: string[];
  materials: string[];
  tips: { title: string; text: string }[];
  faq: [question: string, answer: string][];
  photos: { src: string; alt: string }[];
  related: string[];
}

export const INDUSTRIES: Industry[] = [
  {
    slug: 'automotive',
    name: 'Automotive',
    short: 'Car parts no shop sells anymore: brackets, mounts, fenders, fuel tanks, trims and workshop tools.',
    title: 'Custom and replacement car parts made in Nigeria | CutMySTEP',
    description: 'Discontinued or damaged car parts made from a photo or the old part: brackets, mounts, fenders, fuel tanks and trims. Made in Lagos, delivered across Nigeria.',
    headline: ['Car part no longer sold?', "We'll make it."],
    lede: 'Send a photo of the part, or the broken one itself. We measure it, model it and make it in metal or plastic, whether it’s one part for your car or a batch for your workshop.',
    made: true,
    start: 'send',
    send: {
      title: 'Send us the part',
      file: 'A photo of the part',
      hint: 'Put a ruler or tape beside it if you can',
      ask: 'What is it, and which car is it for?',
      placeholder: 'e.g. Battery bracket for a 2008 Toyota Camry. The old one rusted through. About 200 × 150 mm, two holes for M8 bolts.',
    },
    parts: [
      { name: 'Brackets and mounts', text: 'Battery trays, engine and gearbox brackets, exhaust hangers.', how: ['laser', 'bend'] },
      { name: 'Fenders and body panels', text: 'Fenders, panels and patch pieces for rusted or damaged bodywork. Send photos first and we’ll tell you if it can be made.', how: ['laser', 'bend', 'weld'] },
      { name: 'Fuel tanks', text: 'Steel tanks made to the size and shape of the old one, when the original can’t be found.', how: ['laser', 'bend', 'weld'] },
      { name: 'Doors', text: 'When a door is badly damaged and no replacement exists, we can make one. We talk it through with you first.', how: ['laser', 'bend', 'weld'] },
      { name: 'Discontinued plastic parts', text: 'Clips, covers, knobs, vent pieces and trim no shop has anymore.', how: ['print'] },
      { name: 'Plates and shims', text: 'Skid plates, adapter plates, spacers and shims.', how: ['laser'] },
      { name: 'Plate mounts and badges', text: 'Number plate brackets, custom badges and emblems.', how: ['laser', 'print'] },
      { name: 'Racks and carriers', text: 'Roof racks, ladder racks and carriers for buses and vans.', how: ['weld'] },
      { name: 'Workshop tools and jigs', text: 'Holding fixtures, gauges and stands for your bay.', how: ['laser', 'weld', 'print'] },
    ],
    bring: [
      'A clear photo of the part, from the front and the side',
      'Rough sizes: length, width, thickness and where the holes are',
      'The car’s make, model and year, or the part number if you have it',
    ],
    materials: ['Mild steel', 'Stainless steel', 'Aluminium', 'ABS, PETG or TPU for printed parts'],
    tips: [
      { title: 'Measure the holes, not just the outside', text: 'Hole sizes and the gaps between them decide whether a part bolts on. A photo with a tape beside it helps us get them right.' },
      { title: 'Tell us where it fits', text: 'Parts near the engine or exhaust get hot. Tell us where it goes so we choose a material that copes.' },
      { title: 'What we don’t make', text: 'Brake and suspension parts. They keep you safe on the road, so buy original or certified ones from a trusted dealer.' },
    ],
    faq: [
      ['Can you copy a part from a photo?', 'Often, yes. A clear photo with a ruler beside it and a few measurements is usually enough for brackets and covers. For parts that must fit exactly, sending the old part is better.'],
      ['Can you make fenders, doors or fuel tanks?', 'Often, yes, but we talk first. Send photos and rough sizes, and we’ll tell you honestly whether we can make it well. We make doors when the old one is badly damaged and no replacement can be found.'],
      ['Do you make brake or suspension parts?', 'No. Those parts keep you safe on the road, so they should be original or certified parts from a trusted dealer. We’re happy to make the brackets and mounts around them.'],
      ['Do you make parts for any car?', 'Any make and model. We make the part from your sample or your measurements, so it doesn’t matter if the car is tokunbo or the part is no longer sold.'],
      ['Metal or plastic?', 'Brackets, mounts and anything that carries weight are made in steel or aluminium. Clips, covers and trim are usually 3D printed. We suggest one when we see the part.'],
      ['Can you make batches for my workshop?', 'Yes. One part, or the same part many times. Tell us roughly how many when you send it.'],
    ],
    photos: [],
    related: ['manufacturing', 'agriculture', 'signage'],
  },
  {
    slug: 'student-projects',
    name: 'Student projects',
    short: 'Final-year and school projects: frames, brackets, enclosures and printed parts.',
    title: 'Final-year and student project fabrication in Nigeria | CutMySTEP',
    description: 'Parts for your final-year or school project, laser cut, bent, welded or 3D printed from your CAD file or sketch. Checked first, then made and delivered across Nigeria.',
    headline: ['Your final-year project,', 'made properly.'],
    lede: 'Upload the file from SolidWorks, Fusion 360 or Inventor. Our scanner checks it before anything is cut, then we make the parts, so your project works on presentation day.',
    made: true,
    start: 'cad',
    send: {
      title: 'Send your sketch or drawing',
      file: 'A sketch, drawing or photo',
      hint: 'Hand drawings with sizes are fine',
      ask: 'What’s the project, and which parts do you need?',
      placeholder: 'e.g. A solar water pump test rig. I need a 400 × 300 mm base plate, two L-brackets and a printed impeller housing.',
    },
    parts: [
      { name: 'Frames and stands', text: 'Test rigs, machine frames and project bases.', how: ['weld', 'laser'] },
      { name: 'Brackets and plates', text: 'Motor mounts, bearing plates and sensor brackets.', how: ['laser', 'bend'] },
      { name: 'Enclosures', text: 'Boxes for electronics, control panels and battery packs.', how: ['bend', 'print'] },
      { name: 'Gears, pulleys and housings', text: 'Printed for testing, or cut from plate.', how: ['print', 'laser'] },
      { name: 'Robot and drone parts', text: 'Chassis plates, arms and mounts.', how: ['laser', 'print'] },
      { name: 'Models and prototypes', text: 'Scale models and fit checks for your defence.', how: ['print'] },
    ],
    bring: [
      'Your CAD file: a STEP export from SolidWorks, Fusion 360, Inventor or CATIA',
      'Or a sketch or drawing with the sizes on it',
      'Your deadline, so we can plan around your presentation',
    ],
    materials: ['Mild steel', 'Stainless steel', 'Aluminium', 'PLA, PETG and ABS'],
    tips: [
      { title: 'Export as STEP', text: 'In SolidWorks or Fusion 360, save or export the part as STEP. It keeps the true shape. STL is fine for 3D printing.' },
      { title: 'Keep holes away from bends', text: 'Holes too close to a bend stretch out of shape. Keep them at least twice the sheet thickness away. Our scanner checks this for you.' },
      { title: 'Order early', text: 'Leave time for one round of changes before your presentation. Mistakes found early cost nothing.' },
    ],
    faq: [
      ['I only have a sketch. Can you still help?', 'Yes. Send the sketch with sizes on it. If it needs a proper CAD model first, we’ll tell you and price that too.'],
      ['Can you make just one?', 'Yes. Most student projects are one-offs, and that’s fine.'],
      ['Will the scanner tell me what’s wrong with my design?', 'It tells you how many problems it found and what kind: holes, bends or thickness. Fix them and upload again for free, or let us fix the model for a fixed fee.'],
      ['Can my group share one order?', 'Yes. One person sends it and follows it from their dashboard.'],
    ],
    photos: [],
    related: ['robotics-drones', 'electronics', 'manufacturing'],
  },
  {
    slug: 'manufacturing',
    name: 'Manufacturing and maintenance',
    short: 'Replacement machine parts, guards, jigs, plates and enclosures for factories.',
    title: 'Replacement machine parts and factory fabrication in Nigeria | CutMySTEP',
    description: 'Worn or broken machine parts remade from the old part, a photo or a drawing, plus guards, brackets, jigs and enclosures for factories across Nigeria.',
    headline: ['Machine down?', 'Send us the broken part.'],
    lede: 'We remake worn and broken parts from the old one, a photo or a drawing, and make guards, brackets and jigs for your line. One-off repairs or regular batches.',
    made: true,
    start: 'send',
    send: {
      title: 'Send us the part',
      file: 'A photo or drawing of the part',
      hint: 'The old drawing, or a photo with a tape beside it',
      ask: 'What is it, and which machine is it from?',
      placeholder: 'e.g. Guard cover for a packaging machine conveyor. The original cracked. About 600 × 250 mm in 2 mm steel, four mounting holes.',
    },
    parts: [
      { name: 'Replacement parts', text: 'Brackets, plates, covers and spacers remade from the worn one.', how: ['laser', 'bend'] },
      { name: 'Machine guards', text: 'Covers and guards around belts, chains and moving parts.', how: ['bend', 'weld'] },
      { name: 'Jigs and fixtures', text: 'Holding and drilling jigs that keep every part the same.', how: ['laser', 'weld', 'print'] },
      { name: 'Base and mounting plates', text: 'Motor bases, base plates and adapter plates.', how: ['laser'] },
      { name: 'Enclosures and panels', text: 'Electrical boxes, control panels and covers.', how: ['bend'] },
      { name: 'Stands and trolleys', text: 'Work stands, trolleys and machine frames.', how: ['weld'] },
    ],
    bring: [
      'The old part, a photo of it, or its drawing',
      'The machine’s name and model, if you know it',
      'How many you need, now and later',
    ],
    materials: ['Mild steel', 'Stainless steel', 'Aluminium', 'Galvanised steel'],
    tips: [
      { title: 'Worn parts aren’t the true size', text: 'Worn edges and stretched holes are smaller or bigger than they started. Tell us which faces are worn so we make it to the original size.' },
      { title: 'Keep the file for next time', text: 'Once we’ve modelled a part, its files stay in your dashboard, so ordering the same part again is quick.' },
      { title: 'Round parts are machined', text: 'Shafts, bushes and pulleys are machined, not cut from sheet. Send them anyway: an engineer prices them after a quick conversation.' },
    ],
    faq: [
      ['Can you make a part without a drawing?', 'Yes. Send the old part, or a clear photo with measurements, and we’ll model it.'],
      ['Can you supply the same part regularly?', 'Yes. Tell us how many you use and how often, and we’ll plan batches.'],
      ['Do you do CNC machining?', 'Yes, after a conversation. Machined parts like shafts and bushes are priced by an engineer rather than straight from the upload.'],
      ['Which materials can you use?', 'Mild steel, stainless steel, aluminium and galvanised steel, plus plastics for printed parts. Tell us if the part sees heat, water or chemicals.'],
    ],
    photos: [],
    related: ['agriculture', 'automotive', 'construction'],
  },
  {
    slug: 'interior-design',
    name: 'Interior design',
    short: 'Laser-cut screens, room dividers, wall art, light fittings and brackets.',
    title: 'Laser-cut decorative screens and metal interior pieces in Nigeria | CutMySTEP',
    description: 'Decorative screens, room dividers, wall art, light fittings and brackets, laser cut from your design. For interior designers and homes, delivered across Nigeria.',
    headline: ['Your pattern,', 'cut in metal.'],
    lede: 'Room dividers, wall panels, light fittings and brackets, laser cut from your design or a picture you like, and finished in the colour you choose.',
    made: false,
    start: 'send',
    send: {
      title: 'Send your design',
      file: 'Your design or a picture you like',
      hint: 'A drawing, PDF, DXF or a photo',
      ask: 'What is it, and how big?',
      placeholder: 'e.g. A room divider in 2 panels, each 900 × 2000 mm, with a geometric pattern like the picture. Black finish.',
    },
    parts: [
      { name: 'Decorative screens', text: 'Room dividers and partition panels in your pattern.', how: ['laser'] },
      { name: 'Wall art and feature panels', text: 'Feature walls, wall art and headboards.', how: ['laser'] },
      { name: 'Light fittings', text: 'Pendant shades and lamp bodies that throw patterned light.', how: ['laser', 'bend'] },
      { name: 'Shelf and TV brackets', text: 'Floating shelf brackets, TV and speaker mounts.', how: ['bend'] },
      { name: 'Stair and balcony panels', text: 'Infill panels for indoor stairs and landings.', how: ['laser', 'weld'] },
      { name: 'Furniture bases', text: 'Table bases and frames for tops in wood, glass or stone.', how: ['weld'] },
    ],
    bring: [
      'Your design: a drawing, PDF or DXF, or a picture of a pattern you like',
      'The size of each piece, and how many',
      'The finish: the colour, and whether it stays indoors',
    ],
    materials: ['Mild steel with powder coating', 'Stainless steel', 'Aluminium'],
    tips: [
      { title: 'Thin strips break', text: 'Very fine lines in a pattern can bend or snap. Keep every strip of metal at least as wide as the sheet is thick.' },
      { title: 'Big panels need support', text: 'Large thin panels can flex. We can weld a frame around them, or suggest a thicker sheet.' },
      { title: 'Choose the finish early', text: 'Powder coating gives an even colour that lasts. Tell us the colour when you send the design.' },
    ],
    faq: [
      ['Can you cut a pattern from a picture?', 'Yes. Send the picture and the size, and we’ll draw it up for cutting.'],
      ['Will it come ready to fit?', 'Yes. Tell us how each piece fixes to the wall, floor or frame, and we’ll include the mounting holes.'],
      ['Which colours can I have?', 'Powder coating comes in many colours, including black, white and metallic shades. Tell us the colour you have in mind.'],
      ['Can you cut wood or acrylic?', 'We cut metal as standard. For wood or acrylic, tell us the size and quantity and we’ll confirm whether we can take it on.'],
    ],
    photos: [],
    related: ['exterior-design', 'woodwork', 'signage'],
  },
  {
    slug: 'exterior-design',
    name: 'Exterior design',
    short: 'Gate panels, railings, burglar-proof designs, facade panels and house numbers.',
    title: 'Laser-cut gates, railings and burglar-proof designs in Nigeria | CutMySTEP',
    description: 'Gate panels, railings, burglar-proof designs, facade panels and house numbers, laser cut in your own pattern. Made in Lagos, delivered across Nigeria.',
    headline: ['Gates and railings', 'in your own design.'],
    lede: 'Gate panels, balcony railings, burglar-proof designs and facade panels cut cleanly from steel in the pattern you want, so your building doesn’t look like every other one on the street.',
    made: false,
    start: 'send',
    send: {
      title: 'Send your design',
      file: 'Your design, or a photo of the space',
      hint: 'A drawing, or a photo with the sizes',
      ask: 'What is it, and what are the sizes?',
      placeholder: 'e.g. Two gate panels, each 1800 × 2100 mm, with a pattern like the picture. Galvanised, painted black.',
    },
    parts: [
      { name: 'Gate panels', text: 'Patterned panels for driveway and pedestrian gates.', how: ['laser', 'weld'] },
      { name: 'Railings and balustrades', text: 'Balcony, stair and terrace railing panels.', how: ['laser', 'weld'] },
      { name: 'Burglar-proof designs', text: 'Window and door guards in a pattern, not plain bars.', how: ['laser', 'weld'] },
      { name: 'Facade and fence panels', text: 'Sun screens, fence panels and wall cladding.', how: ['laser'] },
      { name: 'House numbers and name plates', text: 'Cut letters and numbers for gates and walls.', how: ['laser'] },
      { name: 'Planters and outdoor pieces', text: 'Planter boxes, pergola brackets and post caps.', how: ['bend', 'weld'] },
    ],
    bring: [
      'Your design, or a picture of a pattern you like',
      'The opening sizes: the width and height of each gate, window or panel',
      'How it will be finished: painted, powder coated or galvanised',
    ],
    materials: ['Mild steel', 'Galvanised steel', 'Stainless steel', 'Aluminium'],
    tips: [
      { title: 'Plan for rain and sun', text: 'Bare mild steel rusts quickly outdoors. Choose galvanised steel or powder coating for anything outside.' },
      { title: 'Measure the opening three times', text: 'Gates and burglar-proof must fit the opening. Measure at the top, middle and bottom, and give us the smallest size.' },
      { title: 'Keep the pattern strong', text: 'Thin strips weaken a gate or guard. Keep them wide enough that nobody can bend them by hand.' },
    ],
    faq: [
      ['Do you make the whole gate, or just the panels?', 'Both. We cut the panels and can weld them into a frame. Tell us which you need.'],
      ['Can burglar-proof still look good?', 'Yes. A cut pattern can be as strong as plain bars and look far better. Send a picture of a style you like.'],
      ['Which finish lasts longest outdoors?', 'Galvanised steel with paint or powder coating on top lasts longest. Stainless steel needs no coating but costs more.'],
      ['Can you copy a design I’ve seen?', 'Yes, from a clear photo and the sizes you need.'],
    ],
    photos: [],
    related: ['interior-design', 'construction', 'signage'],
  },
  {
    slug: 'construction',
    name: 'Construction and steelwork',
    short: 'Base plates, gusset plates, cleats, stiffeners and brackets cut from your drawing.',
    title: 'Base plates, gusset plates and steel brackets cut to size in Nigeria | CutMySTEP',
    description: 'Base plates, gusset plates, cleats, stiffeners and brackets laser cut from your structural drawing, with every hole in place. Delivered across Nigeria.',
    headline: ['Steel plates cut from your drawing,', 'holes and all.'],
    lede: 'Base plates, gussets, cleats and brackets cut straight from your structural drawing with every hole in place, so your welders spend their time building, not marking out.',
    made: false,
    start: 'send',
    send: {
      title: 'Send your drawing',
      file: 'Your drawing',
      hint: 'PDF, DWG or DXF',
      ask: 'What do you need, and how many of each?',
      placeholder: 'e.g. 24 base plates, 300 × 300 × 10 mm, four 22 mm holes. 48 gusset plates as on sheet S-04.',
    },
    parts: [
      { name: 'Base plates', text: 'Column base plates with the anchor bolt holes in place.', how: ['laser'] },
      { name: 'Gusset plates and cleats', text: 'Connection plates for trusses, beams and bracing.', how: ['laser'] },
      { name: 'Stiffeners and end plates', text: 'Cut to fit your beam and column sizes.', how: ['laser'] },
      { name: 'Brackets and angles', text: 'Support brackets, angle cleats and hangers.', how: ['bend'] },
      { name: 'Stair parts', text: 'Stringer plates, tread supports and landing frames.', how: ['laser', 'weld'] },
      { name: 'Embed and anchor plates', text: 'Plates cast into concrete for fixings later.', how: ['laser', 'weld'] },
    ],
    bring: [
      'Your structural drawing: PDF, DWG or DXF',
      'A list of each plate: size, thickness and how many',
      'The steel grade, if your engineer has specified one',
    ],
    materials: ['Mild steel', 'Galvanised steel', 'Stainless steel'],
    tips: [
      { title: 'Send a cutting list', text: 'A simple list of each plate with its size, thickness and quantity speeds up your price and avoids mistakes.' },
      { title: 'Thick plate? Ask first', text: 'Very thick plate needs a bigger machine. Tell us the thickness and we’ll confirm before you order.' },
      { title: 'Give hole positions from one corner', text: 'Measure every hole from the same corner. Laser-cut holes land where the drawing says, without marking out by hand.' },
    ],
    faq: [
      ['Can you work from a PDF drawing?', 'Yes. We draw the plates up for cutting from your PDF or DWG, and check the sizes with you if anything is unclear.'],
      ['Can you cut large quantities?', 'Yes. Send the full list. Repeated plates are where laser cutting saves the most time.'],
      ['What thickness can you cut?', 'Most plate used in building work. Tell us the thickness and we’ll confirm it before you order.'],
      ['Can you weld the parts too?', 'Yes. We can weld plates, studs and brackets into assemblies. Tell us what needs joining.'],
    ],
    photos: [],
    related: ['exterior-design', 'solar-power', 'plumbing'],
  },
  {
    slug: 'plumbing',
    name: 'Plumbing',
    short: 'Pipe brackets, tank and heater stands, pump bases and access covers.',
    title: 'Custom pipe brackets, tank stands and plumbing supports in Nigeria | CutMySTEP',
    description: 'Pipe brackets and clamps, tank and heater stands, pump bases and access covers, made to your sizes for plumbers and contractors across Nigeria.',
    headline: ['Brackets and supports', 'made to fit your pipes.'],
    lede: 'Pipe brackets, pump bases, tank stands and covers made to your sizes, for the jobs where the shop-bought part doesn’t fit.',
    made: false,
    start: 'send',
    send: {
      title: 'Send us the details',
      file: 'A photo of the job or the part',
      hint: 'A photo with a tape across the pipe helps',
      ask: 'What do you need, and what size is the pipe?',
      placeholder: 'e.g. 10 wall brackets for 2-inch pipe, 150 mm off the wall, galvanised. Photo of the old one attached.',
    },
    parts: [
      { name: 'Pipe brackets and clamps', text: 'Wall and ceiling supports for any pipe size.', how: ['bend'] },
      { name: 'Tank and heater stands', text: 'Stands and wall mounts for water tanks and heaters.', how: ['weld'] },
      { name: 'Pump bases', text: 'Base plates and frames for pumps and motors.', how: ['laser', 'weld'] },
      { name: 'Backing plates', text: 'Plates that spread the load where pipes and fittings fix to a wall.', how: ['laser'] },
      { name: 'Valve and manifold brackets', text: 'Mounts that hold valves and manifolds in place.', how: ['bend'] },
      { name: 'Covers and access panels', text: 'Duct covers, access panels and meter boxes.', how: ['bend'] },
    ],
    bring: [
      'A photo of the job, or the old part',
      'The pipe size, and how far from the wall it sits',
      'How many, and whether it’s indoors or outside',
    ],
    materials: ['Galvanised steel', 'Stainless steel', 'Mild steel'],
    tips: [
      { title: 'Give the pipe’s outside size', text: 'Pipe sizes are named loosely. Measure across the outside of the pipe so the clamp fits.' },
      { title: 'Use galvanised or stainless near water', text: 'Wet areas rust mild steel quickly. Galvanised or stainless steel lasts much longer.' },
      { title: 'Pressure parts need certified fittings', text: 'Anything that holds water under pressure should be a certified fitting. We make the brackets, stands, plates and covers around it.' },
    ],
    faq: [
      ['Can you make brackets for odd pipe sizes?', 'Yes. Give us the outside size of the pipe and we’ll make it fit.'],
      ['Can you make tank stands?', 'Yes, welded steel stands to your height and tank size. Tell us how much the full tank holds so we size the steel properly.'],
      ['Can you copy a bracket I already have?', 'Yes. Send a photo of it with a tape beside it, or the bracket itself.'],
      ['How many can you make?', 'One for a repair, or hundreds for a building. Tell us the quantity when you send it.'],
    ],
    photos: [],
    related: ['construction', 'solar-power', 'manufacturing'],
  },
  {
    slug: 'woodwork',
    name: 'Woodwork and furniture',
    short: 'Metal legs, frames, brackets and handles for furniture makers, plus workshop jigs.',
    title: 'Metal legs, frames and brackets for furniture makers in Nigeria | CutMySTEP',
    description: 'Table legs, frames, brackets and handles for carpenters and furniture makers, made to your sizes, plus jigs and templates for your workshop. Delivered across Nigeria.',
    headline: ['The metal parts', 'your furniture needs.'],
    lede: 'Table legs, bed frames, brackets and handles made to your sizes, plus jigs and templates that speed up your workshop. You do the wood, we do the metal.',
    made: false,
    start: 'send',
    send: {
      title: 'Send your design',
      file: 'A drawing or photo',
      hint: 'A sketch with sizes is fine',
      ask: 'What is it, and what are the sizes?',
      placeholder: 'e.g. 8 hairpin table legs, 710 mm tall, black. And 4 L-brackets, 50 × 50 mm, for a shelf.',
    },
    parts: [
      { name: 'Table and bench legs', text: 'Hairpin, box and trestle legs at the height you need.', how: ['weld', 'bend'] },
      { name: 'Frames and bases', text: 'Bed frames, desk frames and chair bases.', how: ['weld'] },
      { name: 'Brackets and corner plates', text: 'L-brackets, corner braces and shelf supports.', how: ['bend'] },
      { name: 'Handles and pulls', text: 'Cabinet handles and drawer pulls in your own style.', how: ['laser', 'bend', 'print'] },
      { name: 'Jigs and templates', text: 'Routing templates, drilling jigs and dowel guides.', how: ['laser', 'print'] },
      { name: 'Inlays and decorative plates', text: 'Cut metal shapes set into wood.', how: ['laser'] },
    ],
    bring: [
      'A drawing or photo, with the sizes',
      'The finish: raw, painted or powder coated',
      'How many sets you need',
    ],
    materials: ['Mild steel with powder coating', 'Stainless steel', 'Aluminium', 'PLA and PETG for printed jigs'],
    tips: [
      { title: 'Give the finished height', text: 'For legs and frames, tell us the finished height of the furniture and the thickness of the top.' },
      { title: 'Plan the fixings', text: 'Tell us how the metal fixes to the wood, with screws or bolts, so the holes are in the right places.' },
      { title: 'Cutting the wood itself', text: 'We cut metal as standard. For routing or laser cutting wood and MDF, tell us the sheet size and quantity, and we’ll tell you honestly if we can take it on.' },
    ],
    faq: [
      ['Do you cut wood?', 'Metal is what we cut as standard. Send wood jobs with the sheet size and quantity, and we’ll confirm whether we can take them on.'],
      ['Can you make legs in different heights?', 'Yes. Every set is made to your size.'],
      ['Can you copy furniture from a picture?', 'Usually. Send the picture with the main sizes and we’ll work out the rest.'],
      ['Can you make sets for my whole range?', 'Yes. Tell us how many sets of each, and we’ll make them the same every time.'],
    ],
    photos: [],
    related: ['interior-design', 'exterior-design', 'manufacturing'],
  },
  {
    slug: 'solar-power',
    name: 'Solar and power',
    short: 'Panel mounts, battery racks, inverter brackets, enclosures and generator cages.',
    title: 'Solar panel brackets, battery racks and generator cages in Nigeria | CutMySTEP',
    description: 'Solar panel mounts, battery racks, inverter brackets, enclosures and generator cages made to your equipment, for installers and homes across Nigeria.',
    headline: ['Mounts, racks and cages', 'for your power setup.'],
    lede: 'Panel brackets, battery racks, inverter mounts and generator cages made for the exact equipment you install, for when off-the-shelf rails don’t fit the roof or the room.',
    made: false,
    start: 'send',
    send: {
      title: 'Tell us about the setup',
      file: 'A photo of the site or the equipment',
      hint: 'The roof, the room or the generator',
      ask: 'Which equipment, and how many?',
      placeholder: 'e.g. Ground mount for 12 panels, each 2279 × 1134 mm, tilted 10°. Plus a rack for 4 batteries, each 520 × 270 × 220 mm.',
    },
    parts: [
      { name: 'Panel mounting brackets', text: 'Roof hooks, rails, clamps and tilt brackets.', how: ['laser', 'bend'] },
      { name: 'Ground and pole mounts', text: 'Frames for panels on the ground or on a pole.', how: ['weld'] },
      { name: 'Battery racks', text: 'Shelves and cabinets sized to your batteries.', how: ['weld', 'bend'] },
      { name: 'Inverter and charger brackets', text: 'Wall mounts and back plates.', how: ['bend'] },
      { name: 'Generator cages', text: 'Lockable cages and covers against theft and rain.', how: ['weld'] },
      { name: 'Enclosures and cable trays', text: 'Boxes for breakers and controllers, and trays for cables.', how: ['bend'] },
    ],
    bring: [
      'The panel, battery or inverter model, or its sizes',
      'How many, and where it goes: the roof type, a wall or the ground',
      'A photo of the site if you have one',
    ],
    materials: ['Galvanised steel', 'Aluminium', 'Stainless steel', 'Mild steel with powder coating'],
    tips: [
      { title: 'Use the datasheet sizes', text: 'Panels and batteries vary by brand. Send the model or the datasheet so brackets and racks fit exactly.' },
      { title: 'Outdoors means galvanised', text: 'Roof and ground mounts sit in sun and rain for years. Galvanised steel or aluminium won’t rust through.' },
      { title: 'Batteries are heavy', text: 'Tell us what each battery weighs so the rack is strong enough.' },
    ],
    faq: [
      ['Can you make mounts for any panel?', 'Yes. Give us the panel size or model, and the roof type.'],
      ['Can you make generator cages?', 'Yes: welded cages with room for air to flow, and a lock. Give us the generator’s size or model.'],
      ['Do you install?', 'We make the metal parts. Your installer fits them.'],
      ['Can you supply installers regularly?', 'Yes. If you install often, tell us your usual setups and we’ll make repeat orders easy.'],
    ],
    photos: [],
    related: ['construction', 'electronics', 'plumbing'],
  },
  {
    slug: 'signage',
    name: 'Signage and branding',
    short: 'Cut metal letters, logos, name plates, shop signs and sign brackets.',
    title: 'Laser-cut metal signs, letters and logos in Nigeria | CutMySTEP',
    description: 'Metal letters, logos, name plates and shop signs laser cut from your logo file, for businesses, offices, churches and events. Delivered across Nigeria.',
    headline: ['Your logo,', 'cut in steel.'],
    lede: 'Cut-out letters, logos, name plates and sign brackets made from your logo file, for shopfronts, offices, reception walls and gates.',
    made: false,
    start: 'send',
    send: {
      title: 'Send your logo',
      file: 'Your logo or sign design',
      hint: 'PDF, SVG, AI or DXF is best. A clear PNG works too',
      ask: 'Which sign, and how big?',
      placeholder: 'e.g. Our logo for the reception wall, 1200 mm wide, brushed stainless steel, standing off the wall.',
    },
    parts: [
      { name: 'Letters and logos', text: 'Cut-out letters and logos for walls, gates and building fronts.', how: ['laser'] },
      { name: 'Name plates and door signs', text: 'Office, room and house signs.', how: ['laser'] },
      { name: 'Shop signs', text: 'Signboards and frames for shopfronts.', how: ['laser', 'weld'] },
      { name: 'Sign brackets', text: 'Brackets and frames that hold your sign out from the wall.', how: ['bend', 'weld'] },
      { name: 'Parts for lit signs', text: 'Back plates and frames for signs with lights.', how: ['bend'] },
      { name: 'Plaques and desk signs', text: 'Printed or cut logos, desk signs and plaques.', how: ['print', 'laser'] },
    ],
    bring: [
      'Your logo file: PDF, SVG, AI or DXF, or the clearest image you have',
      'The size, and where it goes: a wall, a gate or a desk',
      'The finish: a colour, brushed or polished',
    ],
    materials: ['Stainless steel', 'Mild steel with powder coating', 'Aluminium', 'PLA and PETG for printed pieces'],
    tips: [
      { title: 'Vector files cut best', text: 'A PDF, SVG, AI or DXF logo cuts cleanly. A photo or a small PNG has to be redrawn first.' },
      { title: 'Letters need bridges', text: 'The middle of letters like O, A and B falls out when cut. We add small bridges or a backing plate to keep them.' },
      { title: 'Tiny text won’t cut', text: 'Very small text and thin lines can’t be cut cleanly. Make the smallest letters big enough to read from where people stand.' },
    ],
    faq: [
      ['Can you work from a picture of my logo?', 'Yes. If it isn’t a vector file, we redraw it for cutting first.'],
      ['Do you make lit signs?', 'We make the metal parts: letters, back plates and frames. Your sign maker or electrician adds the lights.'],
      ['Which finishes can I choose?', 'Brushed or polished stainless steel, or powder coating in your brand colour.'],
      ['Can you make the same sign for each branch?', 'Yes. Order as many of the same sign as you need.'],
    ],
    photos: [],
    related: ['interior-design', 'exterior-design', 'automotive'],
  },
  {
    slug: 'agriculture',
    name: 'Agriculture and food processing',
    short: 'Parts for mills, cassava and garri machines, hoppers, sieves and poultry equipment.',
    title: 'Machine parts for farms and food processing in Nigeria | CutMySTEP',
    description: 'Replacement parts for grinding mills, cassava and garri machines, plus hoppers, sieves, guards and poultry equipment, made from the old part or a photo. Delivered across Nigeria.',
    headline: ['Keep your mill', 'and machines running.'],
    lede: 'Replacement parts for grinding mills, cassava and garri machines, hoppers, guards and poultry equipment, remade from the worn part or a photo, in steel or food-safe stainless.',
    made: false,
    start: 'send',
    send: {
      title: 'Send us the part',
      file: 'A photo of the part or the machine',
      hint: 'Put a tape beside it if you can',
      ask: 'What is it, and which machine is it from?',
      placeholder: 'e.g. Hopper for a cassava grater. The old one rusted. Top opening 500 × 500 mm, 400 mm deep. Stainless if possible.',
    },
    parts: [
      { name: 'Hoppers and chutes', text: 'Feed hoppers and chutes for mills, graters and dryers.', how: ['bend', 'weld'] },
      { name: 'Sieves and screens', text: 'Perforated plates and screens with your hole size.', how: ['laser'] },
      { name: 'Guards and covers', text: 'Belt guards and covers that keep hands safe.', how: ['bend'] },
      { name: 'Replacement machine parts', text: 'Plates, brackets and mounts remade from the worn one.', how: ['laser', 'bend'] },
      { name: 'Poultry and livestock equipment', text: 'Feeders, drinkers, trays and cage parts.', how: ['bend', 'weld'] },
      { name: 'Stands and frames', text: 'Machine stands, motor bases and drying racks.', how: ['weld'] },
    ],
    bring: [
      'A photo of the part and the machine it’s on',
      'Rough sizes, or the old part itself',
      'Whether it touches food, so we use stainless steel',
    ],
    materials: ['Stainless steel for anything touching food', 'Mild steel', 'Galvanised steel'],
    tips: [
      { title: 'Food contact means stainless', text: 'Mild steel rusts into food. Anything that touches what people or animals eat should be stainless steel.' },
      { title: 'For sieves, give the hole size and spacing', text: 'Tell us the hole size and the gap between holes, or send a piece of the old screen.' },
      { title: 'Worn parts mislead', text: 'Worn edges are smaller than the original. Tell us which faces are worn so we make it to the original size.' },
    ],
    faq: [
      ['Can you make parts for local machines with no drawings?', 'Yes. Most local machines have none. Send the old part, or a clear photo with measurements.'],
      ['Can you make perforated sieves?', 'Yes, laser cut with your hole size and pattern.'],
      ['Do you build whole machines?', 'We make the parts and frames, and can weld them into assemblies. For a complete machine, talk to an engineer on our moulding and batches page.'],
      ['Which steel lasts best?', 'Stainless steel for anything wet or touching food. Galvanised or painted mild steel for frames and guards.'],
    ],
    photos: [],
    related: ['manufacturing', 'automotive', 'solar-power'],
  },
  {
    slug: 'robotics-drones',
    name: 'Robotics and drones',
    short: 'Drone frames, robot chassis, motor mounts and printed housings from your CAD.',
    title: 'Robot and drone parts: frames, plates and 3D printing in Nigeria | CutMySTEP',
    description: 'Drone frames, robot chassis, motor mounts and printed housings made from your CAD file, for robotics teams, makers and hardware startups across Nigeria.',
    headline: ['Frames, mounts and housings', 'for your robot.'],
    lede: 'Drone arms, robot chassis plates, motor mounts and printed housings made straight from your CAD file, and checked by our scanner before anything is cut.',
    made: false,
    start: 'cad',
    send: {
      title: 'Send your sketch',
      file: 'A sketch or drawing',
      hint: 'Sizes on it help',
      ask: 'What are you building, and which parts do you need?',
      placeholder: 'e.g. Quadcopter frame, 450 mm motor to motor, arms in 3 mm aluminium, printed battery mount.',
    },
    parts: [
      { name: 'Chassis and frame plates', text: 'Robot bases, rover chassis and drone centre plates.', how: ['laser'] },
      { name: 'Arms and links', text: 'Drone arms and robot links.', how: ['laser', 'print'] },
      { name: 'Motor and servo mounts', text: 'Brackets for motors, servos and wheels.', how: ['bend', 'laser'] },
      { name: 'Electronics housings', text: 'Cases for flight controllers, boards and batteries.', how: ['print', 'bend'] },
      { name: 'Grippers and camera mounts', text: 'Gripper fingers, sensor mounts and camera mounts.', how: ['print'] },
      { name: 'Test stands', text: 'Stands and jigs for testing motors and arms.', how: ['weld', 'laser'] },
    ],
    bring: [
      'Your CAD file: STEP for metal parts, STL for printed ones',
      'The material and thickness, if you’ve chosen them',
      'How many sets: one prototype or a small batch',
    ],
    materials: ['Aluminium', 'Stainless steel', 'Mild steel', 'PLA, PETG, ABS and TPU'],
    tips: [
      { title: 'Light frames: choose aluminium', text: 'Aluminium plate weighs about a third as much as steel. For frames that fly or move, it’s usually the right choice.' },
      { title: 'Cut what’s flat, print what’s curved', text: 'Flat plates are stronger and cleaner when laser cut. Curved housings and mounts suit 3D printing.' },
      { title: 'Size holes for your screws', text: 'An M3 screw needs a hole of about 3.2 mm. Our scanner flags holes too small to cut cleanly in your sheet.' },
    ],
    faq: [
      ['Can I mix metal and printed parts?', 'Yes. Upload each part and mention the others in your note, so we make them as one set.'],
      ['Can you make just one prototype?', 'Yes. One set first, then more when you’re happy with it.'],
      ['Which file should I send?', 'STEP for parts to be cut or bent, STL for printed parts. DXF works for flat plates.'],
      ['Is my design kept private?', 'Yes. Only our engineers and the fabricator making it see your file.'],
    ],
    photos: [],
    related: ['student-projects', 'electronics', 'manufacturing'],
  },
  {
    slug: 'electronics',
    name: 'Electronics and enclosures',
    short: 'Sheet metal enclosures, control panels, rack parts and printed cases.',
    title: 'Custom electronics enclosures and metal boxes in Nigeria | CutMySTEP',
    description: 'Custom enclosures, control panels, brackets and 3D printed cases for electronics, made from your CAD file or board size. For hardware startups and installers across Nigeria.',
    headline: ['A proper box', 'for your electronics.'],
    lede: 'Sheet metal enclosures, control panels, rack parts and 3D printed cases made to fit your board, with cut-outs for every port, switch and screen.',
    made: false,
    start: 'cad',
    send: {
      title: 'Send your board size',
      file: 'A drawing or photo of the board',
      hint: 'Or of the product it goes in',
      ask: 'What goes inside, and which cut-outs do you need?',
      placeholder: 'e.g. Box for a 100 × 80 mm board, 40 mm tall, with cut-outs for a USB-C port, two LEDs and a power switch. 10 pieces.',
    },
    parts: [
      { name: 'Sheet metal enclosures', text: 'Folded boxes with lids, vents and mounting holes.', how: ['bend'] },
      { name: 'Control panels and faceplates', text: 'Panels with cut-outs for switches, meters and screens.', how: ['laser'] },
      { name: '3D printed cases', text: 'Prototype cases and small runs of housings.', how: ['print'] },
      { name: 'Board and DIN rail brackets', text: 'Mounts for boards, modules and power supplies.', how: ['bend'] },
      { name: 'Rack and cabinet parts', text: 'Shelves, blanking panels and rack brackets.', how: ['bend'] },
      { name: 'Wall and pole mounts', text: 'Brackets for routers, cameras and sensors.', how: ['bend'] },
    ],
    bring: [
      'Your CAD file, or the board size and where each port sits',
      'What goes on the front: switches, screens, sockets',
      'How many: one prototype or a batch',
    ],
    materials: ['Mild steel with powder coating', 'Aluminium', 'Stainless steel', 'PETG and ABS for printed cases'],
    tips: [
      { title: 'Leave room for cables', text: 'Add space around the board for plugs and wires. A tight box is hard to put together.' },
      { title: 'Keep cut-outs away from folds', text: 'Cut-outs too close to a fold stretch out of shape. Our scanner checks this before anything is cut.' },
      { title: 'Print one, then make the batch', text: 'Print one case to check the fit, then order the batch in sheet metal.' },
    ],
    faq: [
      ['Can you design a box from my board size?', 'Yes. Give us the board size and where the ports are, and we’ll design the box and price it.'],
      ['Can you add vents and cut-outs?', 'Yes: vents, ports, switches, screens and mounting holes.'],
      ['Can you powder coat in our brand colour?', 'Yes. Tell us the colour when you order.'],
      ['Can you make small batches?', 'Yes, from one prototype to a batch for your launch.'],
    ],
    photos: [],
    related: ['robotics-drones', 'solar-power', 'student-projects'],
  },
];

/** Shown on every industry page, after its own questions. */
export const DELIVERY_FAQ: [string, string] = [
  'Do you deliver outside Lagos?',
  'Yes. We make your part in Lagos and deliver it anywhere in Nigeria. Tell us where it’s going, and delivery is included in the price we send you: it depends on the size and weight of the part.',
];

export const industry = (slug: string) => INDUSTRIES.find((i) => i.slug === slug);
