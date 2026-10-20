
import { useEffect, useRef, useState } from 'react';
import { Image, X } from 'lucide-react';

const galleryImages = [
  {
    src: '/assets/images/akrhoshirt.jpeg',
    alt: 'Brod. John Dy Pelin wearing the AKRHO Fido Dido shirt belonging to Founder Engr. Ramil Villegas Natan',
    title: 'The Fido Dido AKRHO Founder’s Shirt',
    label: 'Personal heritage',
    description:
      `**The Fido Dido AKRHO Founder’s Shirt — Where the Story Began**

Worn by Brod. John Dy Pelin, this AKRHO shirt belonged to Founder / Organizer Engr. Ramil Villegas Natan. It recalls the friendships and conversations that became part of USC Alpha’s founding story.

More than a shirt, it represents one of the moments that helped set history in motion. While wearing this Fido Dido AKRHO shirt at the University of San Carlos, Ramil was approached by the late Brod. Edward “Ewa” Mosot, who asked whether USC had an AKRHO chapter. That conversation—and Ewa’s persistence in encouraging the establishment of a chapter—became part of the journey that led to the founding of USC Alpha on September 12, 1990.

A simple shirt. A meaningful conversation. A brotherhood waiting to be born.

Today, this shirt stands as a reminder that a legacy can begin with something small: a shared identity, a friendship, and a conversation that inspires generations to come.`,
   
  },
  {
    src: '/assets/images/USC_ALPHA_Paddle.jpg',
    alt: 'Original USC Alpha paddle-scepter made by Sampaguita Chapter',
    title: 'The Paddle-Scepter',
    label: 'Heritage artifact',
    description:
      'A ceremonial paddle-scepter made by Sampaguita Chapter and preserved as part of USC Alpha’s history and heritage.',
  },
  {
    src: '/assets/images/original_logo.jpg',
    alt: 'First and original logo of USC Alpha',
    title: 'The Original USC Alpha Logo',
    label: 'Founding identity',
    description:
      'The first and original logo of USC Alpha, preserving the chapter’s earliest visual identity for future generations.',
  },
  {
    src: '/assets/images/original_ID.jpeg',
    alt: 'First and original USC Alpha identification card',
    title: 'The Original USC Alpha ID',
    label: 'Membership history',
    description:
      'The first and original USC Alpha identification card, preserved as a historical record of the chapter’s early membership identity.',
  },
];

function PublicGallerySection() {
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const activeImage =
    activeImageIndex === null ? null : galleryImages[activeImageIndex];

  useEffect(() => {
    if (activeImageIndex === null) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setActiveImageIndex(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeImageIndex]);

  return (
    <section
      id="gallery"
      className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <header className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#967600]">
            <span className="h-2 w-2 bg-[#ed1c24]" aria-hidden="true" />
            USC Alpha Heritage Collection
          </p>

          <h2 className="font-serif text-5xl leading-[1.05] tracking-[-0.04em] sm:text-7xl">
            Gallery
          </h2>

          <p className="mt-6 max-w-xl text-sm leading-7 text-[#083f2b]/65 sm:text-base">
            Preserving the original artifacts, personal memories, and
            founding identity that tell the story of USC Alpha.
          </p>
        </header>

        <div className="mt-14 grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {galleryImages.map((galleryImage, index) => (
            <button
              key={galleryImage.src}
              type="button"
              className="group overflow-hidden rounded-2xl border border-[#083f2b]/10 bg-white text-left shadow-[0_14px_30px_rgba(8,63,43,0.06)] transition duration-300 hover:-translate-y-1 hover:border-[#ffd500] hover:shadow-[0_18px_36px_rgba(8,63,43,0.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24] focus-visible:ring-offset-4"
              onClick={() => setActiveImageIndex(index)}
              aria-label={`Open ${galleryImage.title} in enlarged view`}
            >
              <div className="aspect-[4/5] overflow-hidden bg-[#083f2b]">
                <img
                  src={galleryImage.src}
                  alt={galleryImage.alt}
                  loading="lazy"
                  className="h-full w-full object-cover object-center transition duration-500 ease-out motion-safe:group-hover:scale-105"
                />
              </div>

              <div className="flex items-start justify-between gap-4 p-5">
                <span>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#967600]">
                    {galleryImage.label}
                  </span>
                  <span className="mt-2 block font-serif text-xl">
                    {galleryImage.title}
                  </span>
                </span>

                <Image
                  size={18}
                  className="mt-1 shrink-0 text-[#ed1c24]"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </div>

      {activeImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#031c13]/90 p-5 backdrop-blur-sm sm:p-10"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setActiveImageIndex(null);
            }
          }}
        >
          <div
            className="relative max-h-full max-w-3xl overflow-y-auto rounded-2xl border border-white/15 bg-[#083f2b] p-3 shadow-2xl sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-dialog-title"
          >
            <button
              type="button"
              ref={closeButtonRef}
              aria-label="Close enlarged gallery image"
              className="absolute right-5 top-5 z-10 rounded-full bg-[#083f2b]/80 p-2 text-white transition hover:bg-[#ed1c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500]"
              onClick={() => setActiveImageIndex(null)}
            >
              <X size={20} />
            </button>

            <img
              src={activeImage.src}
              alt={activeImage.alt}
              className="max-h-[65vh] w-auto max-w-full rounded-xl object-contain"
            />

            <div className="px-2 pb-2 pt-4">
              <p
                id="gallery-dialog-title"
                className="font-serif text-xl text-white"
              >
                {activeImage.title}
              </p>

              <div className="mt-3 space-y-4 text-sm leading-7 text-white/75">
                 {activeImage.description.split('\n\n').map((paragraph, index) => (
                 <p key={index}>{paragraph}</p>
                 ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default PublicGallerySection;
