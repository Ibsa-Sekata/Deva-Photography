import { MessageSquareQuote, Star } from 'lucide-react';
import type { PublicLandingMetrics, PublicStudioSummary, PublicTestimonial } from '../../types';

interface LandingTestimonialsProps {
  studio: PublicStudioSummary;
  testimonials: PublicTestimonial[];
  metrics: PublicLandingMetrics;
  loading: boolean;
}

export default function LandingTestimonials({
  studio,
  testimonials,
  metrics,
  loading,
}: LandingTestimonialsProps) {
  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-heading"
      className="bg-luxury-ivory py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-luxury-obsidian/10 pb-8">
          <div className="max-w-2xl">
            <p className="landing-eyebrow">Client Perspectives</p>
            <h2
              id="testimonials-heading"
              className="mt-3 font-serif text-3xl font-medium tracking-tight text-luxury-obsidian sm:text-4xl lg:text-5xl"
            >
              Client Testimonials
            </h2>
            <p className="mt-3 text-base leading-relaxed text-luxury-warmgray">
              Genuine, unedited feedback shared by clients following completed sessions at{' '}
              {studio.studioName}.
            </p>
          </div>

          {metrics.visibleTestimonialsCount > 0 && metrics.averageRating !== null && (
            <div className="flex items-center gap-3 border border-luxury-gold/40 bg-luxury-cream px-5 py-3">
              <div className="flex items-center gap-1" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((s) => (
                  <Star
                    key={s}
                    className={`h-3.5 w-3.5 ${
                      s <= Math.round(metrics.averageRating ?? 0)
                        ? 'fill-luxury-gold text-luxury-gold'
                        : 'text-luxury-warmgray/30'
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-luxury-obsidian">
                {metrics.averageRating.toFixed(1)} / 5 ({metrics.visibleTestimonialsCount})
              </span>
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-56 animate-pulse border border-luxury-obsidian/10 bg-luxury-cream p-8"
              />
            ))}
          </div>
        ) : testimonials.length === 0 ? (
          <div className="mt-12 border border-dashed border-luxury-obsidian/20 bg-luxury-cream/60 p-12 text-center">
            <MessageSquareQuote className="mx-auto h-9 w-9 text-luxury-bronze" strokeWidth={1.5} />
            <h3 className="mt-4 font-serif text-xl font-medium text-luxury-obsidian">
              Verified Client Reviews Appear After Completed Sessions
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-luxury-warmgray">
              We publish only genuine testimonials submitted by verified customers for completed
              sessions. No synthetic reviews are shown here.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between border border-luxury-obsidian/10 bg-luxury-cream p-8"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className="flex items-center gap-1"
                      aria-label={`Rated ${item.rating} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-3.5 w-3.5 ${
                            star <= item.rating
                              ? 'fill-luxury-gold text-luxury-gold'
                              : 'text-luxury-warmgray/30'
                          }`}
                        />
                      ))}
                    </div>
                    {item.serviceName && (
                      <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-luxury-bronze">
                        {item.serviceName}
                      </span>
                    )}
                  </div>

                  <blockquote className="mt-6 font-serif text-lg italic leading-relaxed text-luxury-obsidian">
                    &ldquo;
                    {item.comment?.trim() ||
                      'An unforgettable studio experience with thoughtful creative direction.'}
                    &rdquo;
                  </blockquote>

                  {item.adminResponse && (
                    <div className="mt-5 border-l-2 border-luxury-gold/70 bg-luxury-ivory px-4 py-3 text-xs leading-relaxed text-luxury-warmgray">
                      <span className="font-semibold text-luxury-obsidian">Studio Response: </span>
                      {item.adminResponse}
                    </div>
                  )}
                </div>

                <div className="mt-7 border-t border-luxury-obsidian/10 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-luxury-obsidian">
                    {item.clientName}
                  </p>
                  {item.packageName && (
                    <p className="mt-0.5 text-xs text-luxury-warmgray">{item.packageName}</p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
