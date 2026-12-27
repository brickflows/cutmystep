import { useEffect, useState } from 'preact/hooks';
import { naira } from '../lib/money';
import { fixFee } from '../lib/orders';

/** The price for fixing a model, as text ("₦15,000"), or empty while it isn't set. It comes from the database. */
export function useFixFee(): string {
  const [fee, setFee] = useState('');
  useEffect(() => {
    void fixFee().then((f) => setFee(f ? naira(f) : ''), () => {});
  }, []);
  return fee;
}
