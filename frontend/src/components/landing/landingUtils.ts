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
  objectPosition: string;
}

const SERVICE_VISUAL_POOL: ServiceVisual[] = [
  {
    src: '/images/portfolio-wedding.jpg',
    alt: 'Bride and groom framed in warm sunlight during a luxury wedding photography session',
    objectPosition: 'object-[center_22%]',
  },
  {
    src: '/images/portfolio-nature-story.jpg',
    alt: 'Couple walking hand in hand along a golden-hour highland ridge',
    objectPosition: 'object-[center_35%]',
  },
  {
    src: '/images/portfolio-portrait.jpg',
    alt: 'Individual studio portrait lit with sculpted champagne-gold lighting',
    objectPosition: 'object-[center_18%]',
  },
  {
    src: '/images/portfolio-family.jpg',
    alt: 'Family smiling warmly together outdoors in golden afternoon light',
    objectPosition: 'object-[center_24%]',
  },
  {
    src: '/images/portfolio-graduation.jpg',
    alt: 'University graduate portrait framed outside classical campus arches',
    objectPosition: 'object-[center_18%]',
  },
  {
    src: '/images/portfolio-event.jpg',
    alt: 'Evening reception celebration captured with ambient candlelight',
    objectPosition: 'object-center',
  },
  {
    src: '/images/portfolio-atelier.jpg',
    alt: 'Sunlit photography studio atelier prepared for bespoke sessions',
    objectPosition: 'object-center',
  },
  {
    src: '/images/portfolio-creative.jpg',
    alt: 'Creative fine-art photography framed in warm prism studio light',
    objectPosition: 'object-[center_20%]',
  },
];

export function getServiceEditorialVisual(serviceName: string, index: number): ServiceVisual {
  const normalized = serviceName.toLowerCase();
  if (normalized.includes('wedding') || normalized.includes('bridal')) {
    return SERVICE_VISUAL_POOL[0];
  }
  if (normalized.includes('couple') || normalized.includes('engagement')) {
    return SERVICE_VISUAL_POOL[1];
  }
  if (normalized.includes('portrait') || normalized.includes('headshot')) {
    return SERVICE_VISUAL_POOL[2];
  }
  if (normalized.includes('family') || normalized.includes('maternity') || normalized.includes('kids')) {
    return SERVICE_VISUAL_POOL[3];
  }
  if (normalized.includes('graduation') || normalized.includes('convocation')) {
    return SERVICE_VISUAL_POOL[4];
  }
  if (normalized.includes('event') || normalized.includes('gala') || normalized.includes('corporate')) {
    return SERVICE_VISUAL_POOL[5];
  }
  if (normalized.includes('studio') || normalized.includes('product')) {
    return SERVICE_VISUAL_POOL[6];
  }
  if (normalized.includes('creative') || normalized.includes('editorial') || normalized.includes('art')) {
    return SERVICE_VISUAL_POOL[7];
  }
  return SERVICE_VISUAL_POOL[index % SERVICE_VISUAL_POOL.length];
}
