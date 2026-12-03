import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Tag } from 'lucide-react';
import './OfferCarousel.css';

export default function OfferCarousel({ offers }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (offers.length < 2 || paused) return undefined;
    const timer = window.setInterval(() => {
      setActiveIndex(index => (index + 1) % offers.length);
    }, 16000);
    return () => window.clearInterval(timer);
  }, [offers.length, paused]);

  if (!offers.length) return null;

  const offer = offers[activeIndex % offers.length];
  const move = (offset) => {
    setActiveIndex(index => (index + offset + offers.length) % offers.length);
  };

  return (
    <section
      className="bg-[#557B5B] px-3 py-2 text-white"
      role="region"
      aria-label="Ofertas de Muebles Hábitat"
      aria-roledescription="carrusel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <div className="mx-auto flex min-h-8 max-w-7xl items-center justify-center gap-2 sm:gap-4">
        <Tag size={16} className="shrink-0 text-[#FFD7AE]" aria-hidden="true" />
        {offers.length > 1 && (
          <button
            type="button"
            className="rounded-full p-1 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            aria-label="Oferta anterior"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={17} />
          </button>
        )}
        <div className="offer-carousel-window">
          <div
            key={activeIndex % offers.length}
            className="offer-carousel-track"
            style={{ animationPlayState: paused ? 'paused' : 'running' }}
            aria-live="polite"
          >
            <p className="offer-carousel-copy">{offer.message}</p>
            <p className="offer-carousel-copy" aria-hidden="true">{offer.message}</p>
          </div>
        </div>
        {offers.length > 1 && (
          <>
            <button
              type="button"
              className="rounded-full p-1 transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              aria-label="Siguiente oferta"
              onClick={() => move(1)}
            >
              <ChevronRight size={17} />
            </button>
            <span className="hidden shrink-0 text-[10px] text-white/75 sm:inline" aria-hidden="true">
              {activeIndex % offers.length + 1}/{offers.length}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
