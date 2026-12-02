import { ArrowRight, Users } from 'lucide-react';
import { scrollToLegacySection } from '@/lib/scrollToLegacy';
import { scrollToMemberDirectory } from '@/lib/scrollToMemberDirectory';

function MemberHeroSection() {
  return (
    <section className="member-hero" aria-labelledby="member-hero-title">
      <div className="member-hero-glow member-hero-glow-left" aria-hidden="true" />
      <div className="member-hero-glow member-hero-glow-right" aria-hidden="true" />
      <div className="member-hero-rule" aria-hidden="true" />

      <div className="member-hero-copy">
        <p className="member-hero-eyebrow">
          <span className="member-hero-eyebrow-rule" aria-hidden="true" />
          Private Member View
        </p>
        <h1 id="member-hero-title">Welcome Home, Brothers and Sisters</h1>
        <p className="member-hero-subheading">Our History. Our Unity. Our Legacy.</p>
        <p className="member-hero-statement">
          You are home with your USC Alpha family — connected by shared memories, lasting bonds,
          and one enduring legacy.
        </p>
        <div className="member-hero-actions">
          <button type="button" className="member-hero-primary" onClick={scrollToLegacySection}>
            Explore Our Legacy <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
          </button>
          <button type="button" className="member-hero-secondary" onClick={scrollToMemberDirectory}>
            <Users size={16} strokeWidth={2} aria-hidden="true" /> Member Community
          </button>
        </div>
      </div>
    </section>
  );
}

export default MemberHeroSection;
