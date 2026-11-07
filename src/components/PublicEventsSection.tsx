import { CalendarDays, ImageOff } from 'lucide-react';

const publishedEvents: readonly [] = [];

function PublicEventsSection() {
  return (
    <section id="public-events" className="public-events-section">
      <div className="public-events-inner">
        <div className="public-events-heading">
          <p className="public-events-kicker">Chapter Gatherings</p>
          <h2>Events at USC Alpha</h2>
          <p>
            Moments of brotherhood, service, and remembrance that continue to shape the USC Alpha story.
          </p>
        </div>

        {publishedEvents.length > 0 ? (
          <div className="public-events-grid">
            {publishedEvents.map((event) => (
              <article key={event} className="public-event-card">
                <CalendarDays size={18} aria-hidden="true" />
                <h3>{event}</h3>
              </article>
            ))}
          </div>
        ) : (
          <div className="public-events-empty">
            <div className="public-events-empty-icon" aria-hidden="true">
              <CalendarDays size={21} strokeWidth={1.5} />
            </div>
            <h3>The events archive is being prepared.</h3>
            <p>
              Verified USC Alpha gatherings will appear here when the public event records are connected.
              No illustrative dates or activities are shown.
            </p>
            <span className="public-events-pending">
              <ImageOff size={14} strokeWidth={1.6} aria-hidden="true" />
              Public event records pending approval
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export default PublicEventsSection;
