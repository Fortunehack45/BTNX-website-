import { useState, useEffect, useRef } from "react";

interface GalleryImageProps {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  className?: string;
  id?: string;
  priority?: boolean;
}

export default function GalleryImage({
  src,
  fallbackSrc,
  alt,
  className = "",
  id,
  priority = false,
}: GalleryImageProps) {
  const [hasError, setHasError] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(src);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setHasError(false);
    setCurrentSrc(src);
  }, [src]);

  const handleError = () => {
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
      setHasError(false);
    } else {
      setHasError(true);
    }
  };

  if (!currentSrc || hasError) {
    return (
      <div
        className={`w-full h-full bg-[#EFEBE3] dark:bg-[#1A1A1D] flex flex-col items-center justify-center p-2 text-center select-none overflow-hidden ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="font-display text-[11px] font-bold uppercase leading-tight text-[#0B0B0C] dark:text-[#F3F2EE] line-clamp-2 px-1">
          {alt}
        </span>
        <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-[#62605B] dark:text-white/55 mt-0.5">
          BTNX
        </span>
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      id={id}
      src={currentSrc}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
      referrerPolicy="no-referrer"
      onError={handleError}
      className={className}
    />
  );
}
