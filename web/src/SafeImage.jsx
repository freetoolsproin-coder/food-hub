import React, { useEffect, useRef, useState } from 'react';

// Shown when a dish photo link is broken or blocked.
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800';
// An image that swaps to FALLBACK_IMAGE when its link is broken, including when it failed
// before React attached the error handler (a cached failure).
export default function SafeImage({ src, ...props }) {
  const [current, setCurrent] = useState(src);
  const ref = useRef(null);
  useEffect(() => { setCurrent(src); }, [src]);
  const fail = () => setCurrent((value) => (value === FALLBACK_IMAGE ? value : FALLBACK_IMAGE));
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) fail();
  }, [current]);
  return <img ref={ref} src={current || FALLBACK_IMAGE} onError={fail} {...props} />;
}
