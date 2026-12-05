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
    alt: 'Bride and groom standing together beneath sunlit golden courtyard arches',
    objectPosition: 'object-[center_22%]',
  },
  {
    src: '/images/portfolio-nature-story.jpg',
    alt: 'Engaged couple walking hand in hand along a golden-hour highland ridge',
    objectPosition: 'object-[center_32%]',
  },
  {
    src: '/images/portfolio-graduation.jpg',
    alt: 'Graduate wearing academic gown and cap beside sunlit campus arches',
    objectPosition: 'object-[62%_26%]',
  },
  {
    src: '/images/portfolio-portrait.jpg',
    alt: 'Individual executive portrait illuminated with sculpted studio rim lighting',
    objectPosition: 'object-[center_18%]',
  },
  {
    src: '/images/portfolio-family.jpg',
    alt: 'Smiling family together outdoors in golden afternoon meadow light',
    objectPosition: 'object-[center_22%]',
  },
  {
    src: '/images/portfolio-event.jpg',
    alt: 'Special evening celebration and gala reception under warm candlelight',
    objectPosition: 'object-[center_34%]',
  },
  {
    src: '/images/service-commercial.jpg',
    alt: 'Commercial advertising photoshoot in a daylight studio loft with photographer, model, and lighting team',
    objectPosition: 'object-[center_32%]',
  },
  {
    src: '/images/service-product.jpg',
    alt: 'Minimalist amber perfume and ceramic product vessels on travertine studio plinth',
    objectPosition: 'object-center',
  },
  {
    src: '/images/hero-studio.jpg',
    alt: 'Indoor photography studio lighting and backdrop portrait setup',
    objectPosition: 'object-[78%_20%]',
  },
  {
    src: '/images/service-maternity.jpg',
    alt: 'Expectant mother framed beside sunlit cream linen studio curtains',
    objectPosition: 'object-[66%_22%]',
  },
  {
    src: '/images/portfolio-creative.jpg',
    alt: 'Creative editorial campaign lit with warm prism lighting',
    objectPosition: 'object-[center_22%]',
  },
];

export function getServiceEditorialVisual(serviceName: string, index: number): ServiceVisual {
  const normalized = serviceName.toLowerCase();
  if (normalized.includes('wedding') || normalized.includes('bridal')) {
    return SERVICE_VISUAL_POOL[0];
  }
  if (normalized.includes('engagement') || normalized.includes('couple')) {
    return SERVICE_VISUAL_POOL[1];
  }
  if (normalized.includes('graduation') || normalized.includes('convocation')) {
    return SERVICE_VISUAL_POOL[2];
  }
  if (normalized.includes('portrait') || normalized.includes('headshot')) {
    return SERVICE_VISUAL_POOL[3];
  }
  if (normalized.includes('family')) {
    return SERVICE_VISUAL_POOL[4];
  }
  if (normalized.includes('birthday') || normalized.includes('event') || normalized.includes('gala')) {
    return SERVICE_VISUAL_POOL[5];
  }
  if (normalized.includes('commercial shoot')) {
    return SERVICE_VISUAL_POOL[10];
  }
  if (normalized.includes('commercial') || normalized.includes('brand') || normalized.includes('business')) {
    return SERVICE_VISUAL_POOL[6];
  }
  if (normalized.includes('product') || normalized.includes('catalog')) {
    return SERVICE_VISUAL_POOL[7];
  }
  if (normalized.includes('studio')) {
    return SERVICE_VISUAL_POOL[8];
  }
  if (normalized.includes('maternity') || normalized.includes('newborn')) {
    return SERVICE_VISUAL_POOL[9];
  }
  return SERVICE_VISUAL_POOL[index % SERVICE_VISUAL_POOL.length];
}
