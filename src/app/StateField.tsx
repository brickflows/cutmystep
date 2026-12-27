import { rememberState as remember } from '../lib/request';
import { STATES } from '../lib/states';

export const stateProblem = (state?: string) => (state ? '' : 'Choose the state we should deliver to.');

/** "Deliver to": the state a part goes to. Delivery is part of the price, and it depends on where. */
export function StateField({ id, value, onChange, labelClass }: { id: string; value?: string; onChange(state: string): void; labelClass?: string }) {
  return (
    <>
      <label class={labelClass} for={id}>Deliver to <span>Delivery is included in your price</span></label>
      <select
        id={id} class="state-select" value={value ?? ''}
        onChange={(e) => { remember(e.currentTarget.value); onChange(e.currentTarget.value); }}
      >
        <option value="">Choose a state</option>
        {STATES.map((s) => <option key={s}>{s}</option>)}
      </select>
    </>
  );
}
