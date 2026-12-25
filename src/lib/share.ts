import { toast } from '../ui/toast.tsx';

export const linkTo = (code: string): string => `${location.origin}/${code}`;

/** The address people type, without the https part. */
export const siteName = (): string => location.host.replace(/^www\./, '');

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    toast('Link copied.');
  } catch {
    toast(text);
  }
}

/** Opens the phone's share menu, or copies the link where there is none. */
export async function shareGame(code: string): Promise<void> {
  const url = linkTo(code);
  if (!navigator.share) return copy(url);
  try {
    await navigator.share({ title: 'Flip 7', text: `Join my Flip 7 game with code ${code}.`, url });
  } catch (error) {
    if ((error as Error).name !== 'AbortError') await copy(url);
  }
}
