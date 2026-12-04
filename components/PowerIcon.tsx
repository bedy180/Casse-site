/** A power-up's icon: the same 24x24 path the arena prints on its capsules (lib/powers.ts). */
export default function PowerIcon({ d }: { d: string }) {
  return <svg className="cs-picon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
}
