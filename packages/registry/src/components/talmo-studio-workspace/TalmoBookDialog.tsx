import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GANTT_DAY_END,
  GANTT_DAY_START,
  GANTT_QUARTER,
  formatTimeMinutes,
  parseTimeMinutes,
  sessionEnd,
  type GanttSession,
} from '../dependency-gantt-board/gantt-engine.js';
import {
  TALMO_DAYS,
  TALMO_PEOPLE,
  TALMO_STUDIO_DAY,
  TALMO_STUDIO_TIME,
  findEarliestGap,
  formatTalmoHours,
} from './talmo-data.js';

export interface TalmoBookDialogProps {
  open: boolean;
  defaultDay: number;
  sessions: readonly GanttSession[];
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onSubmitSession: (session: GanttSession) => void;
}

const DURATION_OPTIONS = Array.from({ length: 16 }, (_, idx) => (idx + 1) * GANTT_QUARTER);

export function TalmoBookDialog({
  open,
  defaultDay,
  sessions,
  triggerRef,
  onClose,
  onSubmitSession,
}: TalmoBookDialogProps): React.ReactElement {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const topicRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  const [topic, setTopic] = useState<string>('');
  const [person, setPerson] = useState<string>('maren');
  const [day, setDay] = useState<number>(defaultDay);
  const [startTime, setStartTime] = useState<string>('11:00');
  const [duration, setDuration] = useState<number>(60);
  const [follows, setFollows] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const daySessions = useMemo(
    () => sessions.filter((s) => s.day === day).sort((a, b) => a.start - b.start),
    [sessions, day],
  );

  useEffect(() => {
    if (!open) return;
    setTopic('');
    setPerson('maren');
    setDay(defaultDay);
    setDuration(60);
    setFollows('');
    setErrorMsg('');
    const earliest =
      defaultDay === TALMO_STUDIO_DAY
        ? Math.ceil(TALMO_STUDIO_TIME / GANTT_QUARTER) * GANTT_QUARTER
        : GANTT_DAY_START;
    const gap = findEarliestGap(sessions, defaultDay, 'maren', earliest, 60);
    setStartTime(formatTimeMinutes(gap?.[0] ?? earliest));
  }, [open, defaultDay, sessions]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      wasOpenRef.current = true;
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
      topicRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          try {
            dialog.close();
          } catch {
            dialog.removeAttribute('open');
          }
        } else {
          dialog.removeAttribute('open');
        }
      }
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open, triggerRef]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const stops = Array.from(
      dialog.querySelectorAll<HTMLElement>('button, input, select'),
    ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0);
    if (stops.length === 0) return;
    const currentIdx = stops.indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey) {
      if (currentIdx <= 0) {
        event.preventDefault();
        stops[stops.length - 1]!.focus();
      }
    } else if (currentIdx === stops.length - 1 || currentIdx < 0) {
      event.preventDefault();
      stops[0]!.focus();
    }
  };

  const handleFollowsChange = (nextFollows: string) => {
    setFollows(nextFollows);
    setErrorMsg('');
    const pred = daySessions.find((s) => s.id === nextFollows);
    if (pred && parseTimeMinutes(startTime) < sessionEnd(pred) && sessionEnd(pred) + duration <= GANTT_DAY_END) {
      setStartTime(formatTimeMinutes(sessionEnd(pred)));
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = topic.trim();
    const start = parseTimeMinutes(startTime);
    const pred = follows ? daySessions.find((s) => s.id === follows) ?? null : null;

    if (!trimmed) {
      setErrorMsg('Enter a session topic.');
      topicRef.current?.focus();
      return;
    }
    if (start < GANTT_DAY_START || start + duration > GANTT_DAY_END) {
      setErrorMsg('Choose a start and duration between 08:00 and 19:00.');
      return;
    }
    if (pred && start < sessionEnd(pred)) {
      setErrorMsg(`This session can start at ${formatTimeMinutes(sessionEnd(pred))} or later.`);
      return;
    }

    const newSession: GanttSession = {
      id: `session-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      day,
      person,
      start,
      duration,
      title: trimmed,
      status: 'booked',
      kind: 'work',
      follows: pred?.id ?? null,
    };
    onSubmitSession(newSession);
  };

  return (
    <dialog
      ref={dialogRef}
      id="tm-book-dialog"
      className="tm-dialog"
      aria-labelledby="tm-book-title"
      data-eu-id="eu_L1_tm_book_dialog"
      data-eu-mutable="OPEN"
      data-state={open ? 'open' : 'closed'}
      data-open={open ? 'true' : 'false'}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <header className="tm-modal-head">
        <h2 className="tm-modal-title" id="tm-book-title">
          Book a session
        </h2>
        <button
          className="tm-icon-button"
          type="button"
          aria-label="Close booking"
          onClick={onClose}
        >
          <svg className="tm-icon" aria-hidden="true">
            <use href="#tm-icon-close" />
          </svg>
        </button>
      </header>
      <form id="tm-booking-form" onSubmit={handleSubmit}>
        <div className="tm-form-grid">
          <label className="tm-field wide">
            Topic
            <input
              ref={topicRef}
              id="tm-booking-topic"
              name="topic"
              value={topic}
              maxLength={100}
              autoComplete="off"
              onChange={(event) => {
                setTopic(event.target.value);
                setErrorMsg('');
              }}
            />
          </label>
          <label className="tm-field">
            Member
            <select
              id="tm-booking-member"
              name="member"
              value={person}
              onChange={(event) => {
                setPerson(event.target.value);
                setErrorMsg('');
              }}
            >
              {TALMO_PEOPLE.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          <label className="tm-field">
            Day
            <select
              id="tm-booking-day"
              name="day"
              value={String(day)}
              onChange={(event) => {
                setDay(Number(event.target.value));
                setFollows('');
                setErrorMsg('');
              }}
            >
              {TALMO_DAYS.map(([, weekday, dateNum], idx) => (
                <option key={weekday} value={String(idx)}>
                  {`${weekday} ${dateNum} November`}
                </option>
              ))}
            </select>
          </label>
          <label className="tm-field">
            Starts at
            <input
              id="tm-booking-start"
              name="start"
              type="time"
              min="08:00"
              max="18:45"
              step={900}
              value={startTime}
              onChange={(event) => {
                setStartTime(event.target.value);
                setErrorMsg('');
              }}
            />
          </label>
          <label className="tm-field">
            Duration
            <select
              id="tm-booking-duration"
              name="duration"
              value={String(duration)}
              onChange={(event) => {
                setDuration(Number(event.target.value));
                setErrorMsg('');
              }}
            >
              {DURATION_OPTIONS.map((mins) => (
                <option key={mins} value={String(mins)}>
                  {mins < 60 ? `${mins} min` : formatTalmoHours(mins / 60)}
                </option>
              ))}
            </select>
          </label>
          <label className="tm-field wide">
            Follows
            <select
              id="tm-booking-follows"
              name="follows"
              value={follows}
              onChange={(event) => handleFollowsChange(event.target.value)}
            >
              <option value="">No dependency</option>
              {daySessions.map((item) => (
                <option key={item.id} value={item.id}>
                  {`${item.title} · ${formatTimeMinutes(item.start)}`}
                </option>
              ))}
            </select>
          </label>
        </div>
        {errorMsg && (
          <p className="tm-form-error" role="alert">
            {errorMsg}
          </p>
        )}
        <div className="tm-modal-actions">
          <button className="tm-button" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="tm-button primary" type="submit">
            Book session
          </button>
        </div>
      </form>
    </dialog>
  );
}
