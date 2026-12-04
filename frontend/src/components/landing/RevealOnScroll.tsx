import { useEffect, useRef, useState, type ReactNode } from 'react';

interface RevealOnScrollProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  variant?: 'fade-up' | 'fade-in' | 'image-reveal';
}

export default function RevealOnScroll({
  children,
  className = '',
  delayMs = 0,
  variant = 'fade-up',
}: RevealOnScrollProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const hiddenClasses =
    variant === 'image-reveal'
      ? 'opacity-0 scale-[0.97]'
      : variant === 'fade-in'
        ? 'opacity-0'
        : 'opacity-0 translate-y-6';

  const visibleClasses =
    variant === 'image-reveal'
      ? 'opacity-100 scale-100'
      : variant === 'fade-in'
        ? 'opacity-100'
        : 'opacity-100 translate-y-0';

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${Math.min(delayMs, 420)}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transform-none motion-reduce:transition-none ${
        visible ? visibleClasses : hiddenClasses
      } ${className}`}
    >
      {children}
    </div>
  );
}
