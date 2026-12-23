export function Order({ name, index, count, move }: {
  name: string; index: number; count: number; move(to: number): void;
}) {
  return <div className="order">
    <button disabled={!index} aria-label={`Move ${name} up`} onClick={() => move(index - 1)}>↑</button>
    <button disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => move(index + 1)}>↓</button>
  </div>;
}

export function moveItem<T>(items: T[], from: number, to: number) {
  const next = items.slice();
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
