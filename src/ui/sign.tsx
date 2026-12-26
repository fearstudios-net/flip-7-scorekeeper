/** A sign like the one on the back of a card: large letters on a slanted band, with a ribbon hanging from it.
    The drawing repeats the letters, so give whatever it is in a name of its own. */
export function Sign({ band, ribbon }: { band: string; ribbon: string }) {
  return (
    <span class="sign" style={{ '--letters': [...band].length }}>
      <span class="sign-band">
        <span class="lettering" data-text={band}>
          {band}
        </span>
      </span>{' '}
      <span class="sign-ribbon">{ribbon}</span>
    </span>
  );
}
