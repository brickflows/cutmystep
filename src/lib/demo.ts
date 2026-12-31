/**
 * Sample data for looking at the dashboard on your own computer, without signing in: open
 * http://localhost:4321/app?demo (and ?demo=off to stop). It only works in `npm run dev`, never on the live site.
 */
import type { Job, Maker, NewMaker, Quote } from './makers';
import type { StatusEvent, FileItem, Message, Order, Profile } from './orders';

export function isDemo(): boolean {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  const param = new URLSearchParams(location.search).get('demo');
  if (param !== null) sessionStorage.setItem('cms-demo', param === 'off' ? '' : '1');
  return sessionStorage.getItem('cms-demo') === '1';
}

const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
const base = { user_id: 'demo', note: '', brief: {}, team_note: '', report: {}, quantity: 1, amount_ngn: null, file_path: 'demo/x/file' } as const;
const ORDERS: Order[] = [
  { ...base, id: 'd1', kind: 'make', file_name: 'motor-bracket.step', quantity: 4, status: 'priced', amount_ngn: 38500, created_at: ago(1), team_note: '3 mm mild steel, laser cut and bent. Ready 3 working days after payment.', report: { spec: { process: 'Cutting and bending', material: 'Mild steel', thickness: 3, extras: ['Powder coating'], when: 'Within a week' }, size: [212, 110, 47], thickness: 3, contact: { phone: '+2348031234567', whatsapp: true }, state: 'Ogun', industry: 'Automotive' } },
  { ...base, id: 'd2', kind: 'fix', file_name: 'enclosure-lid.step', status: 'making', amount_ngn: 15000, created_at: ago(3), due_date: ago(-3).slice(0, 10), report: { findings: [{ rule: 'hole-near-bend' }, { rule: 'short-flange' }] } },
  { ...base, id: 'd3', kind: 'cad', file_name: null, file_path: null, status: 'new', created_at: ago(0.2), note: 'A wall mount for a 10 inch tablet, 3D printed in PETG.', brief: { use: '3D printing', deliverables: ['STEP model', 'PDF drawing'], deadline: null } },
  { ...base, id: 'd4', kind: 'make', file_name: 'robot-chassis-plate.dxf', quantity: 2, status: 'done', amount_ngn: 22000, created_at: ago(12) },
  { ...base, id: 'd5', kind: 'talk', file_name: null, file_path: null, status: 'new', created_at: ago(6), note: '5,000 moulded bottle caps', brief: { process: 'Plastic injection moulding' } },
  { ...base, id: 'd6', user_id: 'other', kind: 'make', file_name: 'gate-hinge.step', quantity: 10, status: 'paid', amount_ngn: 64000, created_at: ago(2) },
  { ...base, id: 'd7', user_id: 'other', kind: 'make', file_name: 'control-box.step', quantity: 6, status: 'new', created_at: ago(0.5), report: { spec: { process: 'Cutting and bending', material: 'Mild steel', thickness: 2, extras: [], when: 'Within a week' }, size: [300, 200, 90], thickness: 2, contact: { phone: '+2348030000000', whatsapp: true }, state: 'Lagos' } },
  { ...base, id: 'd8', user_id: 'other', kind: 'make', file_name: 'side-panel.dxf', quantity: 3, status: 'making', amount_ngn: 41000, created_at: ago(9), due_date: ago(1).slice(0, 10) },
];
let profile: Profile = { full_name: 'Ada Obi', company: '', phone: '', address: '', toured_at: null };
const sent: Record<string, Message[]> = {
  d1: [
    { id: 1, author: 'demo', from_team: false, body: 'Can the holes be 8 mm instead of 6?', created_at: ago(0.9) },
    { id: 2, author: 'team', from_team: true, body: 'Yes, no change to the price. We updated it on our side.', created_at: ago(0.8) },
  ],
};

// Sample makers, plainly named as samples. Phone numbers are not real. Made only when the demo asks, so none of
// this ends up in the live site's code.
const maker = (m: Partial<Maker> & Pick<Maker, 'id' | 'code' | 'name' | 'state'>): Maker => ({
  contact: '', phone: '', whatsapp: true, email: '', city: '', address: '', processes: [], materials: [], max_thickness: null,
  bed_length: null, bed_width: null, machines: '', rating: null, notes: '', active: true, ...m,
});
let makers: Maker[] | undefined;
let jobs: Record<string, Job> | undefined;
const sampleMakers = (): Maker[] => (makers ??= [
  maker({
    id: 'm1', code: 'LAG-01', name: 'Sample Laser & Bending', contact: 'Workshop manager', phone: '+2348000000001', state: 'Lagos', city: 'Ikeja',
    processes: ['Laser cutting', 'Cutting and bending', 'Powder coating'], materials: ['Mild steel', 'Stainless steel', 'Galvanised steel'],
    max_thickness: 12, bed_length: 3000, bed_width: 1500, machines: 'Fibre laser, 3000 × 1500 mm bed\nPress brake, 3.1 m', rating: 4,
  }),
  maker({
    id: 'm2', code: 'LAG-02', name: 'Sample Print Lab', phone: '+2348000000002', state: 'Lagos', city: 'Yaba',
    processes: ['3D printing'], materials: ['PLA', 'PETG', 'ABS', 'TPU'], bed_length: 300, bed_width: 300, machines: '4 FDM printers, 300 × 300 mm', rating: 5,
  }),
  maker({
    id: 'm3', code: 'OGU-01', name: 'Sample Welding Yard', phone: '+2348000000003', state: 'Ogun', city: 'Abeokuta',
    processes: ['Welded frame', 'Cutting and bending'], materials: ['Mild steel', 'Galvanised steel'], max_thickness: 6, bed_length: 2500, bed_width: 1250,
  }),
  maker({
    id: 'm4', code: 'KAN-01', name: 'Sample Kano Fabrication', phone: '+2348000000004', state: 'Kano', city: 'Kano',
    processes: ['Laser cutting', 'Cutting and bending', 'Welded frame'], materials: ['Mild steel', 'Aluminium'], max_thickness: 2, bed_length: 2440, bed_width: 1220, rating: 3,
  }),
]);
const sampleJobs = (): Record<string, Job> => (jobs ??= {
  d6: { request_id: 'd6', maker_id: 'm1', maker_cost_ngn: 42000, delivery_ngn: 5000, maker_days: 4, maker_due: ago(-2).slice(0, 10), sent_at: null, notes: '' },
  d8: { request_id: 'd8', maker_id: 'm3', maker_cost_ngn: 26000, delivery_ngn: 6000, maker_days: 5, maker_due: ago(2).slice(0, 10), sent_at: ago(7), notes: '' },
});

let quotes: Quote[] | undefined;
const sampleQuotes = (): Quote[] => (quotes ??= [
  { request_id: 'd7', maker_id: 'm1', asked_at: ago(0.4), price_ngn: 34000, days: 3 },
  { request_id: 'd7', maker_id: 'm3', asked_at: ago(0.4), price_ngn: 29500, days: 6 },
]);

export const demo = {
  quotes: (id?: string) => sampleQuotes().filter((q) => !id || q.request_id === id),
  saveQuote(q: Quote) {
    demo.removeQuote(q);
    quotes!.push({ ...q });
  },
  removeQuote(q: Pick<Quote, 'request_id' | 'maker_id'>) {
    quotes = sampleQuotes().filter((x) => x.request_id !== q.request_id || x.maker_id !== q.maker_id);
  },
  makers: () => sampleMakers(),
  saveMaker(m: NewMaker): Maker {
    const saved = { ...m, id: m.id ?? `m${Date.now()}` } as Maker;
    makers = [...sampleMakers().filter((x) => x.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name));
    return saved;
  },
  jobs: () => Object.values(sampleJobs()),
  job: (id: string): Job | undefined => sampleJobs()[id] && { ...sampleJobs()[id]! },
  saveJob(job: Job) {
    sampleJobs()[job.request_id] = { ...job };
  },
  teamUpdate(id: string, status: Order['status'], amount: number | null, note: string) {
    const order = ORDERS.find((o) => o.id === id);
    if (order) Object.assign(order, { status, amount_ngn: amount ?? order.amount_ngn, team_note: note });
  },
  schedule(id: string, due: string | null) {
    const order = ORDERS.find((o) => o.id === id);
    if (order) order.due_date = due;
  },
  postUpdate(id: string, body: string, file?: File) {
    const at = new Date().toISOString();
    (sent[id] ??= []).push({ id: Date.now(), author: 'team', from_team: true, body, created_at: at, file_path: file ? URL.createObjectURL(file) : null, file_name: file?.name ?? null });
  },
  orders: (everyone: boolean) => ORDERS.filter((o) => everyone || o.user_id === 'demo'),
  order: (id: string) => ORDERS.find((o) => o.id === id) ?? null,
  events(order: Order): StatusEvent[] {
    const path = ['new', 'priced', 'paid', 'making', 'done'] as const;
    const reached = order.status === 'cancelled' ? 0 : path.indexOf(order.status);
    return path.slice(0, reached + 1).map((status, i) => ({ id: i, status, at: new Date(Date.parse(order.created_at) + i * 7200000).toISOString() }));
  },
  messages: (id: string) => [...(sent[id] ?? [])],
  send(id: string, body: string) {
    (sent[id] ??= []).push({ id: Date.now(), author: 'demo', from_team: false, body, created_at: new Date().toISOString() });
  },
  delivered: (id: string): FileItem[] => (id === 'd4' ? [{ name: 'robot-chassis-plate-checked.pdf', path: 'demo', created_at: ago(10) }] : []),
  profile: () => profile,
  saveProfile(fields: Partial<Profile>) {
    profile = { ...profile, ...fields };
  },
};
