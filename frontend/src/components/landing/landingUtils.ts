export function formatLandingMoney(amount: string | number, currencyCode: string): string {
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num)) {
    return `${currencyCode} ${amount}`;
  }
  return `${currencyCode} ${num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export interface ServiceVisual {
  src: string;
  alt: string;
}

const SERVICE_VISUAL_POOL: ServiceVisual[] = [
  {
    src: '/images/portfolio-wedding.jpg',
    alt: 'Bride and groom framed in warm sunlight during a luxury wedding photography session',
  },
  {
    src: '/images/portfolio-portrait.jpg',
    alt: 'Studio portrait subject lit with sculptural champagne-gold rim lighting',
  },
  {
    src: '/images/portfolio-event.jpg',
    alt: 'Evening reception celebration captured with ambient candlelight',
  },
  {
    src: '/images/portfolio-atelier.jpg',
    alt: 'Sunlit photography studio atelier prepared for bespoke editorial sessions',
  },
  {
    src: '/images/portfolio-nature-story.jpg',
    alt: 'Outdoor destination couple portrait set in misty golden-hour light',
  },
  {
    src: '/images/portfolio-classic-bw.jpg',
    alt: 'Timeless monochrome fine-art studio portrait',
  },
];

export function getServiceEditorialVisual(serviceName: string, index: number): ServiceVisual {
  const normalized = serviceName.toLowerCase();
  if (normalized.includes('wedding') || normalized.includes('bridal')) {
    return SERVICE_VISUAL_POOL[0];
  }
  if (normalized.includes('portrait') || normalized.includes('headshot')) {
    return SERVICE_VISUAL_POOL[1];
  }
  if (normalized.includes('event') || normalized.includes('gala') || normalized.includes('corporate')) {
    return SERVICE_VISUAL_POOL[2];
  }
  if (normalized.includes('studio') || normalized.includes('product') || normalized.includes('fashion')) {
    return SERVICE_VISUAL_POOL[3];
  }
  if (normalized.includes('outdoor') || normalized.includes('engagement') || normalized.includes('nature')) {
    return SERVICE_VISUAL_POOL[4];
  }
  if (normalized.includes('family') || normalized.includes('maternity') || normalized.includes('classic')) {
    return SERVICE_VISUAL_POOL[5];
  }
  return SERVICE_VISUAL_POOL[index % SERVICE_VISUAL_POOL.length];
}
