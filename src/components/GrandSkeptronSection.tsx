
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ArrowUpRight, CalendarDays, FileText, UserRound, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { approvedGrandSkeptronList } from '@/data/grandSkeptronDirectory';

type DirectoryRecord = {
  id: string;
  year: string;
  fullName: string;
};

type MasterMemberRow = {
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  suffix: string | null;
};

type ServiceRecordRow = {
  id: string;
  service_year: number | null;
  master_members: MasterMemberRow | MasterMemberRow[] | null;
};

type FetchState = {
  status: 'loading' | 'error' | 'ready';
  records: DirectoryRecord[];
  errorMessage: string | null;
};

function toFullName(member: MasterMemberRow): string {
  return [member.first_name, member.middle_name, member.last_name, member.suffix]
    .filter((part): part is string => Boolean(part && part.trim().length > 0))
    .join(' ');
}

function toDirectoryRecord(row: ServiceRecordRow): DirectoryRecord {
  const member = Array.isArray(row.master_members) ? row.master_members[0] : row.master_members;
  const fullName = member ? toFullName(member) : '';

  return {
    id: row.id,
    year: row.service_year === null ? '—' : String(row.service_year),
    fullName: fullName.length > 0 ? fullName : 'Name pending verification',
  };
}

function GrandSkeptronSection() {
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'loading', records: [], errorMessage: null });
  const [retryCount, setRetryCount] = useState(0);
  const [selectedRecord, setSelectedRecord] = useState<DirectoryRecord | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;

    const loadDirectory = async (): Promise<void> => {
      const { data, error } = await supabase
        .from('officer_service_records')
        .select('id, service_year, master_members:master_members!inner ( first_name, middle_name, last_name, suffix )')
        .eq('organizational_context', 'RESIDENCE')
        .eq('officer_position', 'GS')
        .order('service_year', { ascending: true });

      if (cancelled) return;

      if (error) {
        setFetchState({ status: 'error', records: [], errorMessage: error.message });
        return;
      }

      setFetchState({
        status: 'ready',
        records: ((data ?? []) as ServiceRecordRow[]).map(toDirectoryRecord),
        errorMessage: null,
      });
    };

    void loadDirectory();

    return () => {
      cancelled = true;
    };
  }, [retryCount]);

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

  const renderDirectory = (): React.ReactNode => {
    if (fetchState.status === 'loading') {
      return (
        <div className="flex flex-col items-center gap-4 py-14 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-[#ffd500]" aria-hidden="true" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">Loading the directory…</p>
        </div>
      );
    }

    if (fetchState.status === 'error') {
      return (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <CalendarDays className="text-[#ed1c24]" size={26} strokeWidth={1.5} />
          <p className="max-w-xl font-serif text-xl leading-snug text-white">The Grand Skeptron directory could not be loaded right now.</p>
          {fetchState.errorMessage && (
            <p className="max-w-xl rounded-lg border border-[#ed1c24]/30 bg-[#ed1c24]/10 px-4 py-2 text-xs leading-5 text-white/70">
              {fetchState.errorMessage}
            </p>
          )}
          <button
            type="button"
            className="mt-1 inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/[0.06] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition hover:border-[#ffd500]/60 hover:text-[#ffd500] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500] focus-visible:ring-offset-2 focus-visible:ring-offset-[#083f2b]"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      );
    }

    if (fetchState.records.length === 0) {
      return (
        <div>
          <div className="mb-4 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
            <FileText size={13} className="text-[#ffd500]" />
            Historical reference list (pending registry verification)
          </div>
          {approvedGrandSkeptronList.map((record) => (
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
      );
    }

    return fetchState.records.map((record) => (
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
    ));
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
                Brod Oscar B. Uytaranco Jr., who served as the Paddle Breaker during this historic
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
              Honoring the Residence Grand Skeptrons who have helped shape the USC Alpha
              legacy, as recorded in the official registry.
            </p>
          </div>

          <div className="mt-10 rounded-2xl border border-white/15 bg-white/[0.04] p-4 sm:p-6">
            <div className="mb-5 flex items-center gap-3 border-b border-white/10 pb-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">
              <CalendarDays size={15} className="text-[#ffd500]" />
              Historical service years
            </div>

            <div className="mx-auto w-full max-w-3xl">
              {renderDirectory()}
            </div>

            <p className="mt-5 flex items-center gap-2 text-xs leading-5 text-white/45">
              <FileText size={14} />
              Names and service years are shown from the official registry; no personal
              information beyond the public record is displayed.
            </p>
          </div>
        </div>
      </div>

      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#02120b]/80 p-4 backdrop-blur-sm motion-safe:transition-opacity sm:items-center"
          role="presentation"
          onMouseDown={handleOverlayClick}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#ffd500]/40 bg-gradient-to-b from-[#0d5c3a]/95 via-[#08402a]/95 to-[#04281a]/95 text-white shadow-[0_30px_90px_rgba(0,0,0,0.55)] backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-dialog-title"
          >
            <div
              className="pointer-events-none absolute -left-16 -top-16 h-52 w-52 rounded-full bg-[#ffd500]/10 blur-2xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-20 -right-14 h-60 w-60 rounded-full bg-white/[0.07] blur-2xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#ffd500]/60 to-transparent"
              aria-hidden="true"
            />

            <button
              type="button"
              ref={closeButtonRef}
              aria-label="Close leadership record"
              className="absolute right-4 top-4 z-10 rounded-full border border-white/15 bg-white/[0.06] p-2 text-white/70 transition hover:border-[#ffd500]/60 hover:bg-white/[0.12] hover:text-[#ffd500] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd500]"
              onClick={() => setSelectedRecord(null)}
            >
              <X size={18} />
            </button>

            <div className="relative px-6 pb-8 pt-10 sm:px-9 sm:pb-10 sm:pt-12">
              <p className="text-center text-[10px] font-semibold uppercase tracking-[0.2em] text-[#ffd500]">
                Residence Grand Skeptron
              </p>

              <div className="mx-auto mt-7 flex h-36 w-36 items-center justify-center rounded-full border border-[#ffd500]/30 bg-white/[0.05] shadow-inner">
                <UserRound size={64} strokeWidth={1} className="text-white/35" aria-hidden="true" />
              </div>
              <p className="mt-3 text-center text-[9px] uppercase tracking-[0.2em] text-white/40">
                Portrait pending verification
              </p>

              <h3
                id="record-dialog-title"
                className="mt-6 text-center font-serif text-3xl leading-tight text-white sm:text-4xl"
              >
                {selectedRecord.fullName}
              </h3>

              <div className="mx-auto mt-6 inline-flex w-full items-center justify-center gap-3 rounded-xl border border-[#ffd500]/25 bg-white/[0.04] px-5 py-3">
                <CalendarDays size={15} className="text-[#ffd500]" aria-hidden="true" />
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">Service Year</span>
                <span className="font-semibold tabular-nums text-[#ffd500]">{selectedRecord.year}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default GrandSkeptronSection;
