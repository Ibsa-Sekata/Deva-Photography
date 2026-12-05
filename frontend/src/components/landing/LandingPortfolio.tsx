import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Expand, Lock, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import RevealOnScroll from './RevealOnScroll';

type PortfolioCategory =
  | 'All'
  | 'Weddings'
  | 'Couples'
  | 'Portraits'
  | 'Family'
  | 'Graduation'
  | 'Events'
  | 'Studio'
  | 'Creative';

interface PortfolioPlate {
  id: string;
  title: string;
  category: Exclude<PortfolioCategory, 'All'>;
  subtitle: string;
  image: string;
  alt: string;
  objectPosition: string;
  naturalOrientation: 'landscape' | 'portrait';
  // Balanced tablet (sm: 2-col) and desktop (lg: 12-col) layout pairing so no row has awkward dead space
  gridClassAll: string;
  aspectClassAll: string;
}

const PORTFOLIO_PLATES: PortfolioPlate[] = [
  {
    id: 'wedding-courtyard',
    title: 'Golden Hour Courtyard Vows',
    category: 'Weddings',
    subtitle: 'Editorial Bridal & Ceremony Storytelling',
    image: '/images/portfolio-wedding.jpg',
    alt: 'Bride in ivory silk gown and groom in dark tailored suit beneath golden courtyard light',
    objectPosition: 'object-[center_22%]',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-2 lg:col-span-7',
    aspectClassAll: 'aspect-[4/3] sm:aspect-[16/10]',
  },
  {
    id: 'creative-artistic',
    title: 'Prism Light & Silk Veil',
    category: 'Creative',
    subtitle: 'Fine-Art Conceptual Studio Photography',
    image: '/images/portfolio-creative.jpg',
    alt: 'Fine-art silhouette veiled in flowing champagne silk beside golden studio prism rays',
    objectPosition: 'object-[center_20%]',
    naturalOrientation: 'portrait',
    gridClassAll: 'sm:col-span-1 lg:col-span-5',
    aspectClassAll: 'aspect-[4/5] lg:aspect-auto lg:h-full',
  },
  {
    id: 'bridal-details',
    title: 'Silk Veil & Travertine Morning',
    category: 'Weddings',
    subtitle: 'Intimate Bridal Still-Life Studies',
    image: '/images/portfolio-bridal-detail.jpg',
    alt: 'Cream silk bridal veil draped beside champagne garden roses in dappled sunlight',
    objectPosition: 'object-center',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[4/5] lg:aspect-[4/3]',
  },
  {
    id: 'couple-highlands',
    title: 'Mist & Highland Horizon',
    category: 'Couples',
    subtitle: 'Outdoor Engagement & Couple Storytelling',
    image: '/images/portfolio-nature-story.jpg',
    alt: 'Couple walking hand in hand along a golden-hour highland ridge',
    objectPosition: 'object-[center_35%]',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[4/3]',
  },
  {
    id: 'family-meadow',
    title: 'Sunlight in the Meadow',
    category: 'Family',
    subtitle: 'Natural Generational Family Portraiture',
    image: '/images/portfolio-family.jpg',
    alt: 'Parents and children embracing joyfully in a sunlit meadow in coordinated linen attire',
    objectPosition: 'object-[center_24%]',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[4/3]',
  },
  {
    id: 'graduation-arches',
    title: 'Autumn Commencement Portrait',
    category: 'Graduation',
    subtitle: 'Milestone Academic Portraiture',
    image: '/images/portfolio-graduation.jpg',
    alt: 'University graduate smiling beside classical sandstone campus arches in golden hour',
    objectPosition: 'object-[center_18%]',
    naturalOrientation: 'portrait',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[3/4]',
  },
  {
    id: 'executive-portrait',
    title: 'Chiaroscuro Studio Portrait',
    category: 'Portraits',
    subtitle: 'Individual Fine-Art Portraiture',
    image: '/images/portfolio-portrait.jpg',
    alt: 'Individual executive portrait lit with warm studio rim lighting',
    objectPosition: 'object-[center_18%]',
    naturalOrientation: 'portrait',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[3/4]',
  },
  {
    id: 'studio-architectural',
    title: 'Satin & Arched Sunlight',
    category: 'Studio',
    subtitle: 'Architectural Daylight Portrait Study',
    image: '/images/portfolio-studio-editorial.jpg',
    alt: 'Editorial portrait in champagne satin seated beside sunlit ivory studio plaster arches',
    objectPosition: 'object-[center_20%]',
    naturalOrientation: 'portrait',
    gridClassAll: 'sm:col-span-1 lg:col-span-4',
    aspectClassAll: 'aspect-[3/4]',
  },
  {
    id: 'classic-monochrome',
    title: 'Silver-Gelatin Monochrome',
    category: 'Portraits',
    subtitle: 'Classic Black & White Editorial',
    image: '/images/portfolio-classic-bw.jpg',
    alt: 'Monochrome black-and-white fine-art studio portrait',
    objectPosition: 'object-[center_18%]',
    naturalOrientation: 'portrait',
    gridClassAll: 'sm:col-span-1 lg:col-span-3',
    aspectClassAll: 'aspect-[3/4] lg:aspect-auto lg:h-full',
  },
  {
    id: 'evening-gala',
    title: 'Candlelit Evening Reception',
    category: 'Events',
    subtitle: 'Gala & Celebration Documentary',
    image: '/images/portfolio-event.jpg',
    alt: 'Evening gala guests celebrating beneath warm golden chandeliers',
    objectPosition: 'object-center',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-1 lg:col-span-6',
    aspectClassAll: 'aspect-[4/3] lg:aspect-[16/10]',
  },
  {
    id: 'studio-lighting',
    title: 'Inside the Private Stage',
    category: 'Studio',
    subtitle: 'Precision Lighting & Set Design',
    image: '/images/hero-studio.jpg',
    alt: 'Private studio lighting session inside Deva Photography',
    objectPosition: 'object-[center_28%]',
    naturalOrientation: 'landscape',
    gridClassAll: 'sm:col-span-1 lg:col-span-3',
    aspectClassAll: 'aspect-[4/3] lg:aspect-auto lg:h-full',
  },
];

const CATEGORIES: PortfolioCategory[] = [
  'All',
  'Weddings',
  'Couples',
  'Portraits',
  'Family',
  'Graduation',
  'Events',
  'Studio',
  'Creative',
];

interface LandingPortfolioProps {
  bookNowPath: string;
}

export default function LandingPortfolio({ bookNowPath }: LandingPortfolioProps) {
  const [selectedCategory, setSelectedCategory] = useState<PortfolioCategory>('All');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const visiblePlates = useMemo(() => {
    if (selectedCategory === 'All') return PORTFOLIO_PLATES;
    return PORTFOLIO_PLATES.filter((plate) => plate.category === selectedCategory);
  }, [selectedCategory]);

  const activePlate = activeIndex !== null ? visiblePlates[activeIndex] ?? null : null;

  useEffect(() => {
    if (activeIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % visiblePlates.length
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + visiblePlates.length) % visiblePlates.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, visiblePlates.length]);

  return (
    <section
      id="portfolio"
      aria-labelledby="portfolio-heading"
      className="luxury-section-pad scroll-mt-20 bg-luxury-ivory text-luxury-obsidian"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealOnScroll>
          <div className="flex flex-col gap-5 border-b border-luxury-obsidian/10 pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="landing-eyebrow">
                Curated Collection
              </p>
              <h2
                id="portfolio-heading"
                className="luxury-section-title mt-3 font-serif font-medium tracking-tight text-luxury-obsidian"
              >
                Creative Portfolio Gallery
              </h2>
              <p className="luxury-lead mt-3 text-luxury-warmgray">
                Publicly curated works spanning weddings, couples, individual portraits, family
                milestones, graduations, evening events, studio lighting, and fine-art creation.
              </p>
            </div>

            <div className="inline-flex w-fit items-center gap-2 border border-luxury-obsidian/15 bg-luxury-cream px-3.5 py-2 text-xs text-luxury-charcoal">
              <Lock className="h-3.5 w-3.5 shrink-0 text-luxury-bronze" />
              <span>Private client galleries remain strictly protected</span>
            </div>
          </div>
        </RevealOnScroll>

        {/* Horizontally scrollable strip on mobile, naturally wrapping grid on tablet+ */}
        <div
          role="tablist"
          aria-label="Portfolio categories"
          className="mt-7 flex gap-2 overflow-x-auto pb-2 scrollbar-none sm:mt-8 sm:flex-wrap sm:overflow-visible sm:pb-0"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSelectedCategory(category);
                  setActiveIndex(null);
                }}
                className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-sm px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] transition duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold ${
                  active
                    ? 'bg-luxury-obsidian text-white'
                    : 'border border-luxury-obsidian/15 bg-luxury-cream/70 text-luxury-warmgray hover:border-luxury-gold hover:text-luxury-obsidian'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Staggered Responsive Editorial Gallery */}
        <div
          key={selectedCategory}
          className="animate-filter-enter mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:mt-10 lg:grid-cols-12"
        >
          {visiblePlates.map((plate, index) => {
            const isAll = selectedCategory === 'All';
            const filteredGridClass =
              visiblePlates.length === 1
                ? 'sm:col-span-2 lg:col-span-8 lg:col-start-3'
                : 'sm:col-span-1 lg:col-span-6';

            const filteredAspectClass =
              plate.naturalOrientation === 'portrait'
                ? 'aspect-[3/4]'
                : 'aspect-[4/3]';

            return (
              <RevealOnScroll
                key={plate.id}
                variant="image-reveal"
                delayMs={index * 55}
                className={isAll ? plate.gridClassAll : filteredGridClass}
              >
                <figure className="group relative h-full overflow-hidden border border-luxury-obsidian/10 bg-luxury-cream">
                  <button
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={`Inspect ${plate.title} in lightbox`}
                    className={`relative block w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold ${
                      isAll ? plate.aspectClassAll : filteredAspectClass
                    }`}
                  >
                    <img
                      src={plate.image}
                      alt={plate.alt}
                      loading="lazy"
                      decoding="async"
                      className={`h-full w-full object-cover ${plate.objectPosition} transition-transform duration-700 ease-out group-hover:scale-[1.05]`}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-luxury-obsidian/92 via-luxury-obsidian/20 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95" />

                    <span className="absolute right-3.5 top-3.5 inline-flex h-9 w-9 items-center justify-center rounded-sm border border-white/25 bg-luxury-obsidian/75 text-white transition duration-300 group-hover:border-luxury-gold group-hover:bg-luxury-gold group-hover:text-luxury-obsidian sm:right-4 sm:top-4">
                      <Expand className="h-4 w-4" />
                    </span>

                    <figcaption className="absolute inset-x-0 bottom-0 p-5 transition-transform duration-300 group-hover:-translate-y-0.5 sm:p-6">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                        {plate.category}
                      </span>
                      <h3 className="mt-1 font-serif text-lg font-medium text-white sm:text-xl lg:text-2xl">
                        {plate.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-white/75">{plate.subtitle}</p>
                    </figcaption>
                  </button>
                </figure>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>

      {/* Viewport-Safe Accessible Lightbox Modal */}
      {activePlate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePlate.title}
          className="animate-filter-enter fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-3 backdrop-blur-sm sm:p-6"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden border border-white/15 bg-luxury-obsidian"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              aria-label="Close lightbox"
              className="absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 bg-luxury-obsidian/85 text-white transition hover:border-luxury-gold hover:bg-luxury-gold hover:text-luxury-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold sm:right-4 sm:top-4"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-1 items-center justify-center overflow-hidden bg-black">
              <img
                src={activePlate.image}
                alt={activePlate.alt}
                className="max-h-[62dvh] w-full object-contain sm:max-h-[72dvh]"
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-luxury-gold">
                  {activePlate.category} · {(activeIndex ?? 0) + 1} / {visiblePlates.length}
                </p>
                <h3 className="mt-1 truncate font-serif text-lg font-medium text-white sm:text-xl">
                  {activePlate.title}
                </h3>
                <p className="truncate text-xs text-luxury-warmgray">{activePlate.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {visiblePlates.length > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex((prev) =>
                          prev === null
                            ? 0
                            : (prev - 1 + visiblePlates.length) % visiblePlates.length
                        )
                      }
                      aria-label="Previous photograph"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 text-white transition hover:border-luxury-gold hover:text-luxury-gold"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex((prev) =>
                          prev === null ? 0 : (prev + 1) % visiblePlates.length
                        )
                      }
                      aria-label="Next photograph"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 text-white transition hover:border-luxury-gold hover:text-luxury-gold"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <Link
                  to={bookNowPath}
                  onClick={() => setActiveIndex(null)}
                  className="luxury-btn-gold min-h-[40px] flex-1 sm:flex-initial"
                >
                  Book Now
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
