import { useEffect, useRef, useState } from 'react';
import { Image, X } from 'lucide-react';

const galleryImage = {
  src: '/assets/images/USC_ALPHA_Paddle.jpg',
  alt: 'Original USC Alpha AKRHO paddle-scepter',
  title: 'Original Paddle-Scepter',
  label: 'Heritage artifact',
};

function PublicGallerySection() {
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isLightboxOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsLightboxOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen]);

  return (
    <section id="gallery" className="scroll-mt-24 bg-[#f7f7f2] text-[#083f2b]">
      <div className="mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <header className="max-w-2xl">
          <p className="mb-5 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#967600]"><span className="h-2 w-2 bg-[#ed1c24]" aria-hidden="true" />Visual archive</p>
          <h2 className="font-serif text-5xl leading-[1.05] tracking-[-0.04em] sm:text-7xl">Gallery</h2>
          <p className="mt-6 max-w-xl text-sm leading-7 text-[#083f2b]/65 sm:text-base">A considered collection of objects and moments that help preserve the USC Alpha story.</p>
        </header>

        <div className="mt-14 grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <button
            type="button"
            className="group overflow-hidden rounded-2xl border border-[#083f2b]/10 bg-white text-left shadow-[0_14px_30px_rgba(8,63,43,0.06)] transition duration-300 hover:-translate-y-1 hover:border-[#ffd500] hover:shadow-[0_18px_36px_rgba(8,63,43,0.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24] focus-visible:ring-offset-4"
            onClick={() => setIsLightboxOpen(true)}
            aria-label={`Open ${galleryImage.title} in enlarged view`}
          >
            <div className="aspect-[4/5] overflow-hidden bg-[#083f2b]">
              <img src={galleryImage.src} alt={galleryImage.alt} className="h-full w-full object-cover object-center transition duration-500 ease-out motion-safe:group-hover:scale-105" />
            </div>
            <div className="flex items-start justify-between gap-4 p-5">
              <span><span className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-[#967600]">{galleryImage.label}</span><span className="mt-2 block font-serif text-xl">{galleryImage.title}</span></span>
              <Image size={18} className="mt-1 shrink-0 text-[#ed1c24]" strokeWidth={1.5} />
            </div>
          </button>
        </div>
      </div>

      {isLightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#031c13]/90 p-5 backdrop-blur-sm sm:p-10"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setIsLightboxOpen(false); }}
        >
          <div className="relative max-h-full max-w-3xl rounded-2xl border border-white/15 bg-[#083f2b] p-3 shadow-2xl sm:p-5" role="dialog" aria-modal="true" aria-labelledby="gallery-dialog-title">
            <button type="button" ref={closeButtonRef} aria-label="Close enlarged gallery image" className="absolute right-5 top-5 z-10 rounded-full bg-[#083f2b]/80 p-2 text-white transition hover:bg-[#ed1c24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500]" onClick={() => setIsLightboxOpen(false)}><X size={20} /></button>
            <img src={galleryImage.src} alt={galleryImage.alt} className="max-h-[78vh] w-auto max-w-full rounded-xl object-contain" />
            <p id="gallery-dialog-title" className="px-2 pb-1 pt-4 font-serif text-xl text-white">{galleryImage.title}</p>
          </div>
        </div>
      )}
    </section>
  );
}

export default PublicGallerySection;
