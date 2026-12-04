import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import type { PublicStudioSummary } from '../../types';

interface LandingProcessProps {
  studio: PublicStudioSummary;
  bookNowPath: string;
}

interface ProcessPhase {
  phaseLabel: string;
  phaseTitle: string;
  steps: { num: string; title: string; detail: string }[];
}

export default function LandingProcess({ studio, bookNowPath }: LandingProcessProps) {
  const phases: ProcessPhase[] = [
    {
      phaseLabel: 'Phase I · Inquiry & Agreement',
      phaseTitle: 'Select, Request & Confirm Terms',
      steps: [
        {
          num: '01',
          title: 'Explore Services & Packages',
          detail: 'Browse active studio disciplines or package tiers in your preferred currency.',
        },
        {
          num: '02',
          title: 'Submit a Booking Request',
          detail: 'Choose a package or request a custom session date and venue inside your portal.',
        },
        {
          num: '03',
          title: 'Receive Approval & Quotation',
          detail: 'Studio Admin reviews your brief and issues an itemized quotation when applicable.',
        },
        {
          num: '04',
          title: 'Accept Quotation & Contract',
          detail: 'Review and accept your quotation and digital service contract when required.',
        },
      ],
    },
    {
      phaseLabel: 'Phase II · Bank Transfer Verification',
      phaseTitle: 'Manual Studio Payment Review',
      steps: [
        {
          num: '05',
          title: 'Transfer via Official Studio Bank Account',
          detail: `View active studio bank details inside your account and transfer the ${studio.depositPercentage}% deposit or invoice balance.`,
        },
        {
          num: '06',
          title: 'Upload Bank Transfer Receipt',
          detail: 'Submit your transfer reference and receipt proof directly against your invoice.',
        },
        {
          num: '07',
          title: 'Admin Payment Verification',
          detail: 'Payments are never auto-approved—our Studio Admin manually verifies every transfer receipt.',
        },
        {
          num: '08',
          title: 'Booking Confirmed',
          detail: 'Once payment and contract requirements are met, your booking date and crew are locked.',
        },
      ],
    },
    {
      phaseLabel: 'Phase III · Capture & Private Delivery',
      phaseTitle: 'Session, Proofing & Final Archive',
      steps: [
        {
          num: '09',
          title: 'Attend Your Photography Session',
          detail: 'Meet your assigned photographer at the studio or on location for guided capture.',
        },
        {
          num: '10',
          title: 'Review Proofs & Request Revisions',
          detail: `Inspect watermarked proofs in your private gallery and submit up to ${studio.includedRevisionRounds} revision rounds where eligible.`,
        },
        {
          num: '11',
          title: 'Approve & Download Finals',
          detail: 'Approve your final selection and securely download high-resolution deliverables.',
        },
      ],
    },
  ];

  return (
    <section
      id="process"
      aria-labelledby="process-heading"
      className="bg-luxury-charcoal py-20 text-white lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-white/10 pb-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-luxury-gold">
              Studio Workflow
            </p>
            <h2
              id="process-heading"
              className="mt-3 font-serif text-3xl font-medium tracking-tight text-white sm:text-4xl lg:text-5xl"
            >
              How Booking Works
            </h2>
            <p className="mt-3 text-base leading-relaxed text-luxury-warmgray">
              An eleven-step studio commission journey built around personal coordination and
              manual bank-transfer verification—never automated card charges.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 border border-luxury-gold/30 bg-luxury-obsidian px-4 py-2.5 text-xs text-white/85">
            <ShieldCheck className="h-4 w-4 text-luxury-gold" />
            All bank transfer receipts are manually verified by Studio Admin
          </div>
        </div>

        <div className="mt-12 grid gap-8 lg:grid-cols-3">
          {phases.map((phase) => (
            <div
              key={phase.phaseLabel}
              className="flex flex-col border border-white/10 bg-luxury-obsidian p-7 sm:p-8"
            >
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-luxury-gold">
                {phase.phaseLabel}
              </p>
              <h3 className="mt-2 font-serif text-2xl font-medium text-white">
                {phase.phaseTitle}
              </h3>

              <ol className="mt-7 space-y-6 border-t border-white/10 pt-6">
                {phase.steps.map((step) => (
                  <li key={step.num} className="flex gap-4">
                    <span className="mt-0.5 shrink-0 font-serif text-sm font-semibold text-luxury-gold">
                      {step.num}
                    </span>
                    <div>
                      <h4 className="text-sm font-semibold text-white">{step.title}</h4>
                      <p className="mt-1 text-xs leading-relaxed text-luxury-warmgray">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-8">
          <p className="font-serif text-lg italic text-white/80">
            Ready to begin your session request with transparent milestones?
          </p>
          <Link to={bookNowPath} className="luxury-btn-gold">
            Begin Step 01 · Book Your Session
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
