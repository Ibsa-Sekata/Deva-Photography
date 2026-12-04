import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { PublicStudioSummary } from '../../types';

interface LandingFaqProps {
  studio: PublicStudioSummary;
  bookNowPath: string;
}

export default function LandingFaq({ studio, bookNowPath }: LandingFaqProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs = [
    {
      question: 'How do I book a photography session?',
      answer:
        'Register or sign in to the Client Portal, explore our active photography services and packages, and submit a booking request with your preferred date and session notes. Our studio reviews requests, issues quotations or contracts when applicable, and confirms your date after deposit verification.',
    },
    {
      question: 'What is the difference between standard packages and custom quotations?',
      answer:
        'Standard packages offer predefined pricing, deliverables, and duration ready for direct booking. Custom requests allow you to describe multi-day celebrations, editorial shoots, or bespoke coverage so the Studio Admin can prepare an itemized custom quotation for your acceptance.',
    },
    {
      question: 'How do bank transfer payments work?',
      answer:
        `Once your invoice is issued, transfer your ${studio.depositPercentage}% deposit or full invoice balance directly to one of the official studio bank accounts displayed inside your Client Portal. We do not process automated card payments—every bank transfer is personally verified by our Studio Admin.`,
    },
    {
      question: 'How do I upload a payment receipt?',
      answer:
        'Open the Invoices & Payments area in your Client Portal, select your invoice, choose the receiving studio bank account, enter your transfer details, and upload an image or PDF copy of your bank transfer receipt for Admin verification.',
    },
    {
      question: 'How long does payment verification take?',
      answer:
        'Because each bank transfer is manually checked against our studio bank records to protect client accounts, payments are never automatically approved. Status updates appear directly inside your Client Portal and Notifications Center as soon as the Admin completes review.',
    },
    {
      question: 'How will I receive my finished photographs?',
      answer:
        'Your photographer uploads watermarked previews to a private gallery linked strictly to your account. After approval and balance completion where required, final high-resolution photographs are made available for direct, secure download inside your portal.',
    },
    {
      question: 'How can I request photo revisions?',
      answer: `Our current studio policy provides up to ${studio.includedRevisionRounds} included revision ${
        studio.includedRevisionRounds === 1 ? 'round' : 'rounds'
      } on published proof galleries. Open your private gallery, select specific photographs, and submit clear retouching notes directly to our team.`,
    },
  ];

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="bg-luxury-cream py-20 text-luxury-obsidian lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <p className="landing-eyebrow">Studio Guidance</p>
            <h2
              id="faq-heading"
              className="mt-3 font-serif text-3xl font-medium tracking-tight text-luxury-obsidian sm:text-4xl lg:text-5xl"
            >
              Frequently Asked Questions
            </h2>
            <p className="mt-4 text-base leading-relaxed text-luxury-warmgray">
              Clear answers about reservations, itemized quotations, verified bank transfers, and
              private photo gallery delivery.
            </p>
            <div className="mt-8">
              <Link to={bookNowPath} className="luxury-btn-dark">
                Reserve Your Session
              </Link>
            </div>
          </div>

          <div className="divide-y divide-luxury-obsidian/15 border-y border-luxury-obsidian/15 lg:col-span-7">
            {faqs.map((faq, idx) => {
              const isOpen = openIndex === idx;
              const panelId = `faq-answer-${idx}`;
              const triggerId = `faq-question-${idx}`;
              return (
                <div key={faq.question}>
                  <h3>
                    <button
                      id={triggerId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-6 py-5 text-left transition hover:text-luxury-bronze focus:outline-none focus-visible:ring-2 focus-visible:ring-luxury-gold"
                    >
                      <span className="font-serif text-lg font-medium text-luxury-obsidian sm:text-xl">
                        {faq.question}
                      </span>
                      <span
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-luxury-obsidian/20 text-luxury-obsidian"
                        aria-hidden="true"
                      >
                        {isOpen ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </h3>

                  {isOpen && (
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      className="pb-6 pr-8 text-sm leading-relaxed text-luxury-warmgray"
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
