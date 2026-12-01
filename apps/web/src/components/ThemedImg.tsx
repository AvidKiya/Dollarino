/**
 * QA-007 / light mode — a drop-in `<img>` that renders the light artwork sibling on the light look
 * and the untouched original on the dark look. See `src/lib/themed-assets.ts`.
 */
import type { ImgHTMLAttributes } from 'react';
import { resolveThemedAsset, useLook } from '../lib/themed-assets';

export interface ThemedImgProps extends ImgHTMLAttributes<HTMLImageElement> {
  /** The DARK-mode url (the historical asset). The light sibling is resolved automatically. */
  src: string;
}

export function ThemedImg({ src, ...rest }: ThemedImgProps) {
  const look = useLook();
  return <img {...rest} src={resolveThemedAsset(src, look)} />;
}

export default ThemedImg;
