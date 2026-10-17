
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowUpRight, CalendarDays, FileText, X } from 'lucide-react';

type DirectoryRecord = {
  id: string;
  year: string;
  fullName: string;
  historicalNote?: string;
  supportingDocumentation?: string;
};

// Hardcoded historical records for the initial presentation.
// Preserve supplied entries and ordering. Supabase integration is planned later.
const directoryRecords: DirectoryRecord[] = [
  { id: 'gs-1990-1', year: '1990', fullName: 'Clark Algallar' },
  { id: 'gs-1991-1', year: '1991', fullName: 'Glenn Edward Dael' },
  { id: 'gs-1992-1', year: '1992', fullName: 'Dexter Duremdes' },
  {
    id: 'gs-1993-1',
    year: '1993',
    fullName: 'Justice Mandolado',
    historicalNote: 'Served from June through September.',
  },
  { id: 'gs-1993-2', year: '1993', fullName: 'Bataan (Batz) Coliflores' },
  { id: 'gs-1994-1', year: '1994', fullName: 'Lex (Lexboy) Manapsal' },
  { id: 'gs-1995-1', year: '1995', fullName: 'Marssus Lamagon' },
  { id: 'gs-1996-1', year: '1996', fullName: 'Frederic Vincent Agcaoili' },
  { id: 'gs-1997-1', year: '1997', fullName: 'Frederic Vincent Agcaoili' },
  { id: 'gs-1998-1', year: '1998', fullName: 'Ferdinand Apas' },
  { id: 'gs-1999-1', year: '1999', fullName: 'Ferdinand Apas' },
  { id: 'gs-2000-1', year: '2000', fullName: 'Tonyson Luther Lee' },
  { id: 'gs-2001-1', year: '2001', fullName: 'Mark Anthony (Basti) Laus' },
  { id: 'gs-2002-1', year: '2002', fullName: 'Omar James (OJ) Sievert' },
  { id: 'gs-2002-2', year: '2002', fullName: 'Keneth Lee' },
  { id: 'gs-2002-3', year: '2002', fullName: 'Jason Nazareth' },
  { id: 'gs-2003-1', year: '2003', fullName: 'Anthony John (Antoy) Apura' },
  { id: 'gs-2004-1', year: '2004', fullName: 'Joel Costelo' },
  { id: 'gs-2005-1', year: '2005', fullName: 'Patrick James Polina' },
  { id: 'gs-2006-1', year: '2006', fullName: 'Peter Melan' },
  { id: 'gs-2007-1', year: '2007', fullName: 'Jayryl Morados' },
  { id: 'gs-2008-1', year: '2008', fullName: 'Jhurds Neo' },
  { id: 'gs-2009-1', year: '2009', fullName: 'Vincenzo Chua' },
  { id: 'gs-2010-1', year: '2010', fullName: 'Francis Artemio “Ishoboy”' },
  { id: 'gs-2011-1', year: '2011', fullName: 'Ken Byron Limpio' },
  { id: 'gs-2012-1', year: '2012', fullName: 'Michael Caballer' },
  { id: 'gs-2013-1', year: '2013', fullName: 'Reickmann Gesel (Ikee) Patangan' },
  { id: 'gs-2014-1', year: '2014', fullName: 'Linlee Pino' },
  { id: 'gs-2015-1', year: '2015', fullName: 'John Quilaquil' },
  { id: 'gs-2016-1', year: '2016', fullName: 'Jairus Francis Albano' },
  { id: 'gs-2017-1', year: '2017', fullName: 'Joseph Peñaranda' },
  { id: 'gs-2018-1', year: '2018', fullName: 'John Renz Sarion' },
  { id: 'gs-2019-1', year: '2019', fullName: 'John Renz Sarion' },
  { id: 'gs-2020-1', year: '2020', fullName: 'Nathaniel Carl Alipe' },
  { id: 'gs-2021-1', year: '2021', fullName: 'Nathaniel Carl Alipe' },
  { id: 'gs-2022-1', year: '2022', fullName: 'Louis Kent Cruz' },
  { id: 'gs-2023-1', year: '2023', fullName: 'Louis Kent Cruz' },
  { id: 'gs-2024-1', year: '2024', fullName: 'Dexter Barilea' },
  { id: 'gs-2025-1', year: '2025', fullName: 'Dexter Barilea' },
  { id: 'gs-2026-1', year: '2026', fullName: 'Sean Mesa' },
];

function GrandSkeptronSection() {
  const [selectedRecord, setSelectedRecord] = useState<DirectoryRecord | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!selectedRecord) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSelectedRecord(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedRecord]);

  const handleDirectoryClick = (record: DirectoryRecord): void => {
    setSelectedRecord(record);
  };

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) {
      setSelectedRecord(null);
    }
  };

  return (
    <section
      id="grand-skeptron"
      className="scroll-mt-24 overflow-hidden bg-[#083f2b] text-white"
    >
      <div className="relative isolate mx-auto max-w-[1440px] px-6 py-24 sm:px-10 sm:py-32 lg:px-16">
        <div
          className="pointer-events-none absolute -left-48 top-40 h-[620px] w-[620px] rounded-full border border-white/[0.06]"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-56 bottom-24 h-[720px] w-[720px] rounded-full border border-[#ffd500]/[0.09]"
          aria-hidden="true"
        />

        <header className="relative mx-auto max-w-3xl text-center">
          <p className="mb-5 inline-flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#ffd500]">
            <span className="h-2 w-2 bg-[#ed1c24]" aria-hidden="true" />
            Grand Skeptron
          </p>
          <h2 className="font-serif text-4xl leading-[1.05] tracking-[-0.04em] sm:text-6xl lg:text-7xl">
            Leadership Through Generations
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-sm leading-7 text-white/70 sm:text-base">
            One position. Many generations. One continuing legacy.
          </p>
        </header>

        <div className="relative mx-auto mt-16 grid max-w-6xl items-center gap-14 lg:mt-20 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          <div className="relative flex justify-center">
            <div
              className="absolute inset-0 m-auto h-[min(82vw,570px)] max-h-[570px] w-[min(82vw,320px)] max-w-[320px] rounded-full border border-[#ffd500]/30"
              aria-hidden="true"
            />
            <div
              className="absolute inset-5 m-auto h-[min(75vw,520px)] max-h-[520px] w-[min(75vw,275px)] max-w-[275px] rounded-full border border-white/10"
              aria-hidden="true"
            />
            <figure className="relative z-10 m-0 w-full max-w-[300px] motion-safe:animate-pulse">
              <img
                src="/assets/images/USC_ALPHA_Paddle.jpg"
                alt="Original USC Alpha AKRHO paddle-scepter"
                className="h-auto w-full object-contain drop-shadow-[0_24px_26px_rgba(0,0,0,0.3)]"
              />
              <figcaption className="mt-5 text-center text-[10px] uppercase tracking-[0.18em] text-white/45">
                Original paddle-scepter
              </figcaption>
            </figure>
          </div>

          <article className="relative border-l-2 border-[#ed1c24] pl-6 sm:pl-9">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffd500]">
              The Original USC Alpha Paddle-Scepter
            </p>
            <div className="mt-7 space-y-5 text-sm leading-7 text-white/80 sm:text-base">
              <p>
                The first and original paddle-scepter of USC Alpha was handcrafted by the
                Sampaguita Chapter of Tacloban City in 1990. It was brought to Cebu by Engr.
                Ramil V. Natan for the establishment and traditions of USC Alpha.
              </p>
              <p>
                This historic paddle-scepter was used in the initiation of the first four
                Pioneers of USC Alpha, marking the beginning of a legacy that continues to
                unite generations of Skeptrons.
              </p>
              <p>
                Brod Oscar B. Uytaranco, who served as the Paddle Breaker during this historic
                initiation, was entrusted with the original paddle-scepter as a commemorative
                gift in recognition of his role and the symbolic significance of the
                paddle-breaking tradition. He kept this treasured artifact as a lasting
                reminder of USC Alpha’s founding and its earliest traditions. Though Brod
                Oscar has since passed away, his memory and contribution remain part of the
                chapter’s heritage, forever connected to this irreplaceable symbol of its
                beginnings.
              </p>
              <p className="font-serif text-xl leading-8 text-[#ffd500] sm:text-2xl">
                A treasured symbol of our beginnings, our brotherhood, and our enduring legacy.
              </p>
            </div>
          </article>
        </div>

        <div className="relative mx-auto mt-28 max-w-6xl border-t border-white/15 pt-16 sm:mt-36 sm:pt-20">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#ffd500]">
                Leadership Through Service
              </p>
              <h3 className="font-serif text-3xl tracking-[-0.03em] sm:text-5xl">
                Grand Skeptron Directory
              </h3>
            </div>
            <p className="max-w-md text-sm leading-6 text-white/60">
              Honoring the Grand Skeptrons who have helped shape the USC Alpha legacy from
              1990 through 2026.
            </p>
          </div>

          <div className="mt-10 rounded-2xl border border-white/15 bg-white/[0.04] p-4 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-white/10 pb-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
              <CalendarDays size={15} className="text-[#ffd500]" />
              Historical service years
            </div>

            <div className="ml-auto w-full max-w-3xl">
              {directoryRecords.map((record) => (
                <button
                  type="button"
                  key={record.id}
                  className="group flex w-full items-center justify-between gap-4 border-b border-white/10 px-3 py-3 text-left text-white transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#ffd500] sm:px-5"
                  onClick={() => handleDirectoryClick(record)}
                  aria-haspopup="dialog"
                >
                  <span className="flex min-w-0 items-baseline gap-3 sm:gap-5">
                    <span className="w-12 shrink-0 font-semibold tabular-nums text-[#ffd500]">
                      {record.year}
                    </span>
                    <span className="text-sm leading-6 sm:text-base">
                      {record.fullName}
                    </span>
                  </span>
                  <ArrowUpRight
                    size={17}
                    className="shrink-0 text-[#ed1c24] transition-transform group-hover:translate-x-1 group-hover:-translate-y-1"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>

            <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-white/45">
              <FileText size={14} />
              Historical records are presented for review; additional details and documentation
              may be added after verification.
            </p>
          </div>
        </div>
      </div>

      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#031c13]/80 p-4 backdrop-blur-sm sm:items-center"
          role="presentation"
          onMouseDown={handleOverlayClick}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#f7f7f2] p-6 text-[#083f2b] shadow-2xl sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-dialog-title"
          >
            <div className="flex items-start justify-between gap-5">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#967600]">
                  Historical Leadership Record
                </p>
                <h3
                  id="record-dialog-title"
                  className="mt-3 font-serif text-3xl leading-tight"
                >
                  {selectedRecord.year} — {selectedRecord.fullName}
                </h3>
              </div>
              <button
                type="button"
                ref={closeButtonRef}
                aria-label="Close leadership record"
                className="rounded-full p-2 text-[#083f2b]/60 transition hover:bg-[#083f2b]/10 hover:text-[#083f2b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ed1c24]"
                onClick={() => setSelectedRecord(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-8 space-y-5 border-t border-[#083f2b]/10 pt-6 text-sm leading-6">
              <p>
                <strong>Service Year / Term:</strong> {selectedRecord.year}
              </p>
              <p>
                <strong>Historical Note:</strong>{' '}
                {selectedRecord.historicalNote ??
                  'Additional historical details have not yet been supplied for verification.'}
              </p>
              <p>
                <strong>Supporting Documentation:</strong>{' '}
                {selectedRecord.supportingDocumentation ??
                  'Supporting documentation has not yet been supplied.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default GrandSkeptronSection;
