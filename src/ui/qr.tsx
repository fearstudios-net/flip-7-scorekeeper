import { useMemo } from 'preact/hooks';
import { encode } from 'uqr';

/** A QR code for a link, drawn as one path so it stays sharp at any size. */
export function Qr({ link }: { link: string }) {
  const { size, path } = useMemo(() => {
    const { data, size } = encode(link, { ecc: 'M', border: 2 });
    let path = '';
    data.forEach((row, y) => row.forEach((dark, x) => dark && (path += `M${x} ${y}h1v1h-1z`)));
    return { size, path };
  }, [link]);
  return (
    <svg class="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code that opens this game" shape-rendering="crispEdges">
      <path d={path} />
    </svg>
  );
}
