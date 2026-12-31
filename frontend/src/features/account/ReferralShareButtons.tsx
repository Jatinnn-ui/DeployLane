import { Mail, MessageCircle, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

const SHARE_TEXT = 'I use DeployLane to deploy my projects in seconds. Sign up with my link and we both get $2.50 in free credits:';

/**
 * One-tap sharing for a referral link. Uses the native share sheet when the browser offers one
 * (mobile), and always shows direct WhatsApp, X and email buttons as a fallback.
 */
export function ReferralShareButtons({ link }: { link: string }) {
  const text = `${SHARE_TEXT} ${link}`;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const nativeShare = () => {
    void navigator
      .share({ title: 'DeployLane', text: SHARE_TEXT, url: link })
      .catch(() => {
        /* user dismissed the share sheet - nothing to do */
      });
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(text)}`;
  const twitter = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
  const email = `mailto:?subject=${encodeURIComponent('Try DeployLane')}&body=${encodeURIComponent(text)}`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canNativeShare ? (
        <Button variant="secondary" size="sm" onClick={nativeShare}>
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          Share
        </Button>
      ) : null}
      <a href={whatsapp} target="_blank" rel="noopener noreferrer">
        <Button variant="secondary" size="sm">
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          WhatsApp
        </Button>
      </a>
      <a href={twitter} target="_blank" rel="noopener noreferrer">
        <Button variant="secondary" size="sm">
          <XGlyph />
          Post
        </Button>
      </a>
      <a href={email}>
        <Button variant="secondary" size="sm">
          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
          Email
        </Button>
      </a>
    </div>
  );
}

/** The X (formerly Twitter) mark, inlined so it never disappears in an icon-pack bump. */
function XGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
