import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Expand, Lock, X } from 'lucide-react';
import { Link } from 'react-router-dom';

type PortfolioCategory = 'All' | 'Weddings' | 'Portraits' | 'Events' | 'Studio';

interface PortfolioPlate {
  id: string;
  title: string;
  category: Exclude<PortfolioCategory, 'All'>;
  subtitle: string;
  image: string;
  alt: string;
  gridClass: string;
  aspectClass: string;
}

const PORTFOLIO_PLATES: PortfolioPlate[] = [
  {
    id: 'wedding-courtyard',
    title: 'Golden Hour Courtyard Vows',
    category: 'Weddings',
    subtitle: 'Editorial Bridal & Ceremony Storytelling',
    image: '/images/portfolio-wedding.jpg',
    alt: 'Bride in silk gown and groom in dark tailored suit beneath golden courtyard light',
    gridClass: 'md:col-span-2 lg:col-span-7',
    aspectClass: 'aspect-[16/10]',
  },
  {
    id: 'classic-monochrome',
    title: 'Silver-Gelatin Fine-Art Study',
    category: 'Portraits',
    subtitle: 'Classic Monochrome Portrait',
    image: '/images/portfolio-classic-bw.jpg',
    alt: 'Black-and-white fine-art studio portrait in soft Rembrandt lighting',
    gridClass: 'md:col-span-1 lg:col-span-5',
    aspectClass: 'aspect-[4/5] lg:aspect-auto lg:h-full',
  },
  {
    id: 'nature-story',
    title: 'Mist & Highland Horizon',
    category: 'Weddings',
    subtitle: 'Cinematic Outdoor Engagement Story',
    image: '/images/portfolio-nature-story.jpg',
    alt: 'Couple walking along a sunlit misty highland ridge at golden hour',
    gridClass: 'md:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'executive-portrait',
    title: 'Chiaroscuro Executive Portrait',
    category: 'Portraits',
    subtitle: 'Dramatic Sculpted Studio Lighting',
    image: '/images/portfolio-portrait.jpg',
    alt: 'Dramatic fine-art studio portrait framed with warm gold rim lighting',
    gridClass: 'md:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'evening-gala',
    title: 'Candlelit Evening Toast',
    category: 'Events',
    subtitle: 'Gala & Reception Documentary',
    image: '/images/portfolio-event.jpg',
    alt: 'Formal evening celebration guests beneath golden chandelier lights',
    gridClass: 'md:col-span-1 lg:col-span-4',
    aspectClass: 'aspect-[4/3]',
  },
  {
    id: 'atelier-daylight',
    title: 'Minimalist Daylight Atelier',
    category: 'Studio',
    subtitle: 'Natural Linen & Medium-Format Craft',
    image: '/images/portfolio-atelier.jpg',
    alt: 'Sunlit photography studio interior with cream linen backdrop and medium-format camera',
    gridClass: 'md:col-span-2 lg:col-span-7',
    aspectClass: 'aspect-[16/9]',
  },
  {
    id: 'studio-lighting',
    title: 'Studio Direction & Set Design',
    category: 'Studio',
    subtitle: 'Private Controlled Stage',
    image: '/images/hero-studio.jpg',
    alt: 'Bespoke studio lighting setup during an editorial portrait session',
    gridClass: 'md:col-span-2 lg:col-span-5',
    aspectClass: 'aspect-[16/9] lg:aspect-auto lg:h-full',
  },
];

const CATEGORIES: PortfolioCategory[] = ['All', 'Weddings', 'Portraits', 'Events', 'Studio'];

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
      className="bg-luxury-obsidian py-20 text-white lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-luxury-gold">
              Curated Collection
            </p>
            <h2
              id="portfolio-heading"
              className="mt-3 font-serif text-3xl font-medium tracking-tight text-white sm:text-4xl lg:text-5xl"
            >
              Signature Portfolio
            </h2>
            <p className="mt-3 text-base leading-relaxed text-luxury-warmgray">
              A selection of publicly curated studio works spanning weddings, fine-art portraiture,
              candid evening events, and atelier light studies.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 border border-white/15 bg-luxury-charcoal px-4 py-2 text-xs text-white/75">
            <Lock className="h-3.5 w-3.5 text-luxury-gold" />
            Private client galleries remain strictly protected
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="tablist"
          aria-label="Portfolio categories"
          className="mt-8 flex flex-wrap gap-2"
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
                className={`rounded-sm px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold ${
                  active
                    ? 'bg-luxury-gold text-luxury-obsidian'
                    : 'border border-white/15 bg-transparent text-white/70 hover:border-luxury-gold/60 hover:text-white'
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

        {/* Asymmetric Editorial Grid */}
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-12">
          {visiblePlates.map((plate, index) => (
            <figure
              key={plate.id}
              className={`group relative overflow-hidden border border-white/10 bg-luxury-charcoal ${
                selectedCategory === 'All' ? plate.gridClass : 'md:col-span-1 lg:col-span-4'
              }`}
            >
              <button
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Inspect ${plate.title} in lightbox`}
                className={`relative block w-full overflow-hidden text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold ${
                  selectedCategory === 'All' ? plate.aspectClass : 'aspect-[4/3]'
                }`}
              >
                <img
                  src={plate.image}
                  alt={plate.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-luxury-obsidian/90 via-luxury-obsidian/20 to-transparent opacity-80 transition duration-300 group-hover:opacity-95" />

                <span className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-sm border border-white/25 bg-luxury-obsidian/70 text-white transition group-hover:border-luxury-gold group-hover:bg-luxury-gold group-hover:text-luxury-obsidian">
                  <Expand className="h-4 w-4" />
                </span>

                <figcaption className="absolute inset-x-0 bottom-0 p-6">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-luxury-gold">
                    {plate.category}
                  </span>
                  <h3 className="mt-1.5 font-serif text-xl font-medium text-white sm:text-2xl">
                    {plate.title}
                  </h3>
                  <p className="mt-1 text-xs text-white/75">{plate.subtitle}</p>
                </figcaption>
              </button>
            </figure>
          ))}
        </div>
      </div>

      {/* Accessible Lightbox Modal */}
      {activePlate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePlate.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          onClick={() => setActiveIndex(null)}
        >
          <div
            className="relative w-full max-w-5xl border border-white/15 bg-luxury-obsidian"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveIndex(null)}
              aria-label="Close lightbox"
              className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-sm border border-white/20 bg-luxury-obsidian/80 text-white transition hover:border-luxury-gold hover:bg-luxury-gold hover:text-luxury-obsidian focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="relative flex max-h-[75vh] items-center justify-center bg-black">
              <img
                src={activePlate.image}
                alt={activePlate.alt}
                className="max-h-[75vh] w-full object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 py-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-luxury-gold">
                  {activePlate.category} · {(activeIndex ?? 0) + 1} / {visiblePlates.length}
                </p>
                <h3 className="mt-1 font-serif text-xl font-medium text-white">
                  {activePlate.title}
                </h3>
                <p className="text-xs text-luxury-warmgray">{activePlate.subtitle}</p>
              </div>

              <div className="flex items-center gap-2.5">
                {visiblePlates.length > 1 && (
                  <>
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
                  </>
                )}

                <Link
                  to={bookNowPath}
                  onClick={() => setActiveIndex(null)}
                  className="luxury-btn-gold"
                >
                  Book This Style
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
