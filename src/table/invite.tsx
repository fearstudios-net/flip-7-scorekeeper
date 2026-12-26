import { useState } from 'preact/hooks';
import { linkTo, shareGame, siteName } from '../lib/share.ts';
import { CodeCards } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';
import { Qr } from '../ui/qr.tsx';
import { Sheet } from '../ui/sheet.tsx';

/** The code, the QR code and the link: three ways into the same game. */
export function Invite({ code }: { code: string }) {
  const [enlarged, setEnlarged] = useState(false);
  return (
    <div class="invite">
      <div class="code-sign">
        <h2>Game code</h2>
        <CodeCards code={code} />
      </div>
      <div class="invite-ways">
        <button type="button" class="qr-button" onClick={() => setEnlarged(true)}>
          <Qr link={linkTo(code)} />
          <span>
            <Icon name="expand" size={14} /> Enlarge
          </span>
        </button>
        <div>
          <p>
            Enter <strong>{code}</strong> at <strong class="site">{siteName()}</strong>, or scan this.
          </p>
          <button type="button" class="button is-quiet" onClick={() => shareGame(code)}>
            <Icon name="share" size={18} /> Send the link
          </button>
        </div>
      </div>
      {enlarged && <QrSheet code={code} onClose={() => setEnlarged(false)} />}
    </div>
  );
}

/** The QR code as big as the screen allows, so people can scan it from across the table. */
const QrSheet = ({ code, onClose }: { code: string; onClose: () => void }) => (
  <Sheet title="Scan to join" class="qr-sheet" onClose={onClose}>
    <div onClick={onClose}>
      <Qr link={linkTo(code)} />
    </div>
    <p>
      Or enter <strong>{code}</strong> at <strong class="site">{siteName()}</strong>
    </p>
  </Sheet>
);

export const InviteSheet = ({ code, onClose }: { code: string; onClose: () => void }) => (
  <Sheet title="Invite people" onClose={onClose}>
    <Invite code={code} />
  </Sheet>
);
