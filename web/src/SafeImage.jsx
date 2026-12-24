import React, { useEffect, useState } from 'react';

// A dish photo. Without a photo, or when the link is broken, it shows the dish's first letter
// instead of a picture of some other food.
export default function SafeImage({ src, name = '', alt = '', ...props }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) return <span className="no-photo" role={alt ? 'img' : undefined} aria-label={alt || undefined} onClick={props.onClick}>{(name || alt || '?').trim()[0]}</span>;
  return <img src={src} alt={alt} onError={() => setFailed(true)} {...props} />;
}
