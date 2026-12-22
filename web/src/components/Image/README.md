# Image

Shared image frame with a centered local VN logo on the neutral background while loading, when the source is absent, and after loading fails.

```tsx
import { Image } from './components/Image'

<Image src={coverUrl} alt="Template cover" width={180} height={320} objectFit="cover" />
<Image src={coverUrl} alt="" width="100%" height="100%" loading="lazy" />
```

- `width` and `height` accept CSS lengths, numbers in pixels, or percentages; both default to `100%`.
- `objectFit` defaults to `contain`.
- `className` and `style` apply to the frame, including its border radius. CSS classes can set dimensions and object-fit when explicit props are omitted.
- Other native image attributes and `onLoad` / `onError` apply to the inner image.
- Changing `src` resets loading/error state. Cached images are recognized on mount.
- The frame keeps its dimensions through loading and failure. Set a height or aspect ratio for a reserved layout.

Images use native `src`, `loading`, `decoding` and browser HTTP caching so the preload scanner can discover server-rendered covers before hydration. Local development store file URLs still use the same-origin proxy. The component no longer fetches images into Blob URLs or waits for a separate JavaScript decode gate. Reserve layout space with the frame dimensions or an aspect ratio; responsive image sources can use native `srcSet`/`sizes` when the backend provides variants.
