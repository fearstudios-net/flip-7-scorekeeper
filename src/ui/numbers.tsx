/** A row of figures with their names. Up to five stay on one line, more go four to a line. */
export function Numbers({ list }: { list: readonly [label: string, value: string | number][] }) {
  return (
    <dl class="numbers" style={{ '--columns': list.length > 5 ? 4 : list.length }}>
      {list.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
