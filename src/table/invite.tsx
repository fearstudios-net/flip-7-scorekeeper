import { linkTo, shareGame, siteName } from '../lib/share.ts';
import { CodeCards } from '../ui/cards.tsx';
import { Icon } from '../ui/icon.tsx';
import { Qr } from '../ui/qr.tsx';
import { Sheet } from '../ui/sheet.tsx';

/** The code, the QR code and the link: three ways into the same game. */
export function Invite({ code }: { code: string }) {
  return (
    <div class="invite">
      <div class="code-sign">
        <h2>Game code</h2>
        <CodeCards code={code} />
      </div>
      <div class="invite-ways">
        <Qr link={linkTo(code)} />
        <div>
          <p>
            Enter <strong>{code}</strong> at <strong class="site">{siteName()}</strong>, or scan this.
          </p>
          <button type="button" class="button is-quiet" onClick={() => shareGame(code)}>
            <Icon name="share" size={18} /> Send the link
          </button>
        </div>
      </div>
    </div>
  );
}

export const InviteSheet = ({ code, onClose }: { code: string; onClose: () => void }) => (
  <Sheet title="Invite people" onClose={onClose}>
    <Invite code={code} />
  </Sheet>
);
