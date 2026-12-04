'use client';

import { useEffect, useRef } from 'react';
import { homeCopy, type Language } from '@/lib/i18n';
import { rooms, siteText, type Exhibit } from '@/lib/museum';

// The sheet an exhibit card opens: the achievement in full (who, where, the longer story, a source for
// the real ones), then the other achievements of the same category and of the same year, to keep visiting.
export default function ExhibitSheet({ id, language, onOpen, onClose, onPlayYear }: {
  id: string | null;
  language: Language;
  onOpen: (id: string) => void;
  onClose: () => void;
  onPlayYear?: (year: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const copy = siteText[language];
  const hCopy = homeCopy[language];
  const rtl = language === 'ar';
  const prevArrow = rtl ? '→' : '←';
  const nextArrow = rtl ? '←' : '→';
  const halls = rooms[language];
  const all = halls.flatMap(hall => hall.exhibits);
  const index = all.findIndex(item => item.id === id);
  const item: Exhibit | undefined = all[index];

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (item && !el.open) el.showModal();
    else if (!item && el.open) el.close();
  }, [item]);
  // A new exhibit opened from inside the sheet starts at its top.
  useEffect(() => { dialog.current?.scrollTo({ top: 0 }); }, [id]);

  const sameCategory = item ? all.filter(other => other.cat === item.cat && other.id !== item.id) : [];
  const sameYear = item ? all.filter(other => other.year === item.year && other.id !== item.id) : [];
  const hall = item ? halls[item.room] : null;
  const chip = (other: Exhibit) => (
    <li key={other.id}>
      <button type="button" className="museum-sheet-chip" data-fiction={other.fiction || undefined} onClick={() => onOpen(other.id)}>
        <b>{other.year}</b><span>{other.title}</span>
      </button>
    </li>
  );

  return (
    <dialog ref={dialog} className="museum-sheet" aria-labelledby="museum-sheet-title" onClose={onClose} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }} data-fiction={item?.fiction || undefined}>
      {item && hall && <article className="museum-sheet-body">
        <header className="museum-sheet-head">
          <span className="museum-exhibit-tag">{item.tag}</span>
          <span className="museum-sheet-room">{copy.decade} {item.room + 1} · {hall.from} {nextArrow} {hall.to}</span>
          <button type="button" className="museum-sheet-close" onClick={() => dialog.current?.close()} aria-label={copy.close}>×</button>
        </header>
        <b className="museum-sheet-year">{item.year}</b>
        <h2 id="museum-sheet-title">{item.title}</h2>
        <p className="museum-sheet-lead">{item.text}</p>
        <p>{item.more}</p>
        {item.fiction && <p className="museum-sheet-fiction">{copy.fictionNote}</p>}
        <dl className="museum-sheet-facts">
          <div><dt>{copy.who}</dt><dd>{item.who}</dd></div>
          <div><dt>{copy.where}</dt><dd>{item.where}</dd></div>
          <div><dt>{copy.category}</dt><dd>{item.tag}</dd></div>
          <div><dt>{copy.decade}</dt><dd>{hall.title}</dd></div>
        </dl>
        <div className="museum-sheet-actions">
          {item.source && <a className="museum-sheet-source" href={item.source} target="_blank" rel="noopener noreferrer">{copy.source}<span aria-hidden="true">{nextArrow}</span></a>}
          {onPlayYear && <button type="button" className="museum-sheet-play" onClick={() => { const y = item.year; dialog.current?.close(); onPlayYear(y); }}>{hCopy.startHere.replace('{year}', String(item.year))}<span aria-hidden="true">{nextArrow}</span></button>}
        </div>
        {sameYear.length > 0 && <section className="museum-sheet-related">
          <h3>{copy.sameYear} · {item.year}</h3>
          <ul>{sameYear.map(chip)}</ul>
        </section>}
        {sameCategory.length > 0 && <section className="museum-sheet-related">
          <h3>{copy.sameCategory} · {item.tag}</h3>
          <ul>{sameCategory.map(chip)}</ul>
        </section>}
        <nav className="museum-sheet-nav">
          <button type="button" disabled={index <= 0} onClick={() => onOpen(all[index - 1].id)}>{prevArrow} {copy.previous}</button>
          <button type="button" disabled={index >= all.length - 1} onClick={() => onOpen(all[index + 1].id)}>{copy.next} {nextArrow}</button>
        </nav>
      </article>}
    </dialog>
  );
}
