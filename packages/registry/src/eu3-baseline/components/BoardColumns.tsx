import { Clock, Lock, User } from 'lucide-react';
import type {
  BoardCardItem,
  BoardCardPriority,
  BoardColumnsProps,
} from '../types.js';
import { StatusBadge } from './StatusBadge.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

const PRIORITY_LABEL: Readonly<Record<BoardCardPriority, string>> = {
  low: '低优',
  medium: '常规',
  high: '高优',
  critical: '紧急',
};

export function BoardColumns<TCard extends BoardCardItem = BoardCardItem>({
  columns,
  selectedCardId = null,
  onSelectCard,
  emptyColumnText = '暂无条目',
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: BoardColumnsProps<TCard>) {
  const euAttrs = useRegisterEu3Component(
    'BoardColumns',
    { euId, euLabel: euLabel ?? '分组看板列', euEvidence, euMutability, euLevel, euMetaSlot },
    '分组看板列',
  );

  return (
    <div {...euAttrs} className="kwb-board" role="region" aria-label={euLabel ?? '分组看板'}>
      {columns.map((column) => {
        const countDisplay =
          column.limit !== undefined
            ? `${column.cards.length} / ${column.limit}`
            : String(column.cards.length);

        return (
          <section
            key={column.id}
            className="kwb-board-col"
            aria-label={column.title}
          >
            <header className="kwb-board-col-header">
              <div className="kwb-board-col-title-row">
                {column.tone && (
                  <span
                    className={`kwb-col-dot kwb-col-dot--${column.tone}`}
                    aria-hidden="true"
                  />
                )}
                <h3 className="kwb-board-col-title">{column.title}</h3>
              </div>
              <span className="kwb-board-col-count">{countDisplay}</span>
            </header>

            <div className="kwb-board-cards">
              {column.cards.length === 0 ? (
                <div className="kwb-board-empty">{emptyColumnText}</div>
              ) : (
                column.cards.map((card) => {
                  const isSelected = selectedCardId !== null && card.id === selectedCardId;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      aria-pressed={isSelected}
                      className={`kwb-board-card${isSelected ? ' kwb-board-card--selected' : ''}`}
                      onClick={() => onSelectCard?.(card, column.id)}
                    >
                      <div className="kwb-board-card-top">
                        <div className="kwb-inline-row">
                          {card.code && <span className="kwb-tag kwb-mono">{card.code}</span>}
                          {card.priority && (
                            <span
                              className={`kwb-priority-pill kwb-priority-pill--${card.priority}`}
                            >
                              {PRIORITY_LABEL[card.priority]}
                            </span>
                          )}
                        </div>
                        {card.locked && (
                          <Lock
                            size={13}
                            className="kwb-nav-lock-icon"
                            aria-label="已锁定"
                          />
                        )}
                      </div>

                      <h4 className="kwb-board-card-title">{card.title}</h4>
                      {card.subtitle && (
                        <p className="kwb-board-card-desc">{card.subtitle}</p>
                      )}

                      {card.statusLabel && card.tone && (
                        <div>
                          <StatusBadge
                            tone={card.tone}
                            label={card.statusLabel}
                            size="sm"
                          />
                        </div>
                      )}

                      {card.tags && card.tags.length > 0 && (
                        <div className="kwb-board-card-tags">
                          {card.tags.map((tag) => (
                            <span key={tag} className="kwb-tag">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {(card.assignee || card.timestamp) && (
                        <div className="kwb-board-card-meta">
                          {card.assignee ? (
                            <span className="kwb-inline-row">
                              <User size={12} aria-hidden="true" />
                              <span>{card.assignee}</span>
                            </span>
                          ) : (
                            <span />
                          )}
                          {card.timestamp && (
                            <span className="kwb-inline-row kwb-mono">
                              <Clock size={12} aria-hidden="true" />
                              <span>{card.timestamp}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const EuBoardColumns = BoardColumns;
