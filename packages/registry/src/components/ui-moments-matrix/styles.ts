import { MOMENT_THEME_CSS } from './ui-moments-theme.js';

export const SPIN_CSS = '@keyframes um-spin { to { transform: rotate(360deg); } }';

export const MOMENT_RULES: Readonly<Record<string, string>> = {
  '01': `/* Eight Dot Orbit */
.um01-orbit {
  position: relative;
  width: 58px;
  height: 58px;
  animation: um-spin calc(2.4s * var(--um-slow-scale)) linear infinite;
}
.um-sample[data-phase="1"] .um01-orbit { animation-duration: calc(0.95s * var(--um-slow-scale)); }
.um01-orbit span {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 9.5px;
  height: 9.5px;
  margin: -4.75px 0 0 -4.75px;
  border-radius: 50%;
  background: var(--um-ink);
  transform: rotate(calc(var(--i) * 45deg)) translateY(-23px);
  animation: um01-pulse calc(1.4s * var(--um-slow-scale)) ease-in-out infinite;
  animation-delay: calc(var(--i) * -0.175s * var(--um-slow-scale));
}
@keyframes um01-pulse {
  0%, 100% { opacity: 0.38; transform: rotate(calc(var(--i) * 45deg)) translateY(-23px) scale(0.84); }
  50% { opacity: 1; transform: rotate(calc(var(--i) * 45deg)) translateY(-23px) scale(1.06); }
}`,
  '02': `/* Theme Switch */
.um02-switch {
  position: relative;
  width: 92px;
  height: 44px;
  border-radius: 999px;
  border: 1px solid var(--um-line);
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev) 0%, var(--um-elev) 100%);
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 14px;
  transition: background calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              border-color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um02-switch {
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  border-color: var(--um-accent);
}
.um02-icon {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  color: var(--um-muted);
  transition: color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.45, 0.64, 1);
}
.um-sample[data-phase="1"] .um02-switch .um02-moon { color: var(--um-card); transform: scale(1.08); }
.um-sample[data-phase="0"] .um02-switch .um02-sun { color: var(--um-card); transform: rotate(35deg) scale(1.08); }
.um02-thumb {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  box-shadow: 0 3px 10px rgb(0 0 0 / 45%);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.45, 0.64, 1);
}
.um-sample[data-phase="1"] .um02-switch .um02-thumb { transform: translateX(48px); }`,
  '03': `/* Live Search */
.um03-box {
  width: 118px;
  border-radius: 10px;
  border: 1px solid var(--um-line);
  background: var(--um-card);
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.um03-input-row {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 2px 3px 4px;
  border-bottom: 1px solid var(--um-elev);
}
.um03-mag { color: var(--um-muted); flex: none; }
.um03-input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--um-ink);
  font-size: 11px;
  font-family: inherit;
  padding: 0;
}
.um03-caret {
  width: 1.5px;
  height: 11px;
  background: var(--um-ink);
  animation: um03-blink calc(1s * var(--um-slow-scale)) steps(1) infinite;
}
@keyframes um03-blink { 50% { opacity: 0; } }
.um03-results {
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: opacity calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um03-row {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 3px 5px;
  border-radius: 6px;
  font-size: 10.5px;
  color: var(--um-muted);
  cursor: pointer;
  transition: background calc(180ms * var(--um-slow-scale)) ease, color calc(180ms * var(--um-slow-scale)) ease, transform calc(180ms * var(--um-slow-scale)) ease;
}
.um03-row.is-active, .um03-row:hover {
  background: var(--um-elev);
  color: var(--um-ink);
}
.um03-row-ic { font-size: 9px; opacity: 0.7; }
.um03-row-tx { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.um03-row-ar { font-size: 10px; opacity: 0.65; }`,
  '04': `/* Like Button */
.um04-like {
  position: relative;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  border: 1px solid var(--um-track);
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev), var(--um-card));
  color: var(--um-ink);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.65, 0.64, 1),
              background calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              border-color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um04-like:active { transform: scale(0.88); }
.um-sample[data-phase="1"] .um04-like {
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  border-color: var(--um-accent);
  color: var(--um-bg);
  transform: scale(1.06);
}
.um-sample[data-phase="1"] .um04-like .um04-heart {
  fill: var(--um-card);
  stroke: var(--um-card);
  animation: um04-pop calc(420ms * var(--um-slow-scale)) cubic-bezier(0.34, 1.75, 0.64, 1);
}
@keyframes um04-pop {
  0% { transform: scale(0.7); }
  55% { transform: scale(1.24); }
  100% { transform: scale(1); }
}
.um04-sparks { position: absolute; inset: 0; pointer-events: none; }
.um04-sparks i {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 3px;
  height: 7px;
  border-radius: 99px;
  background: var(--um-accent);
  opacity: 0;
  transform-origin: center;
}
.um-sample[data-phase="1"] .um04-like .um04-sparks i { animation: um04-spark calc(520ms * var(--um-slow-scale)) ease-out forwards; }
.um04-sparks i:nth-child(1) { --r: 0deg; }
.um04-sparks i:nth-child(2) { --r: 45deg; }
.um04-sparks i:nth-child(3) { --r: 90deg; }
.um04-sparks i:nth-child(4) { --r: 135deg; }
.um04-sparks i:nth-child(5) { --r: 180deg; }
.um04-sparks i:nth-child(6) { --r: 225deg; }
.um04-sparks i:nth-child(7) { --r: 270deg; }
.um04-sparks i:nth-child(8) { --r: 315deg; }
@keyframes um04-spark {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(var(--r)) translateY(-20px) scaleY(0.6); }
  100% { opacity: 0; transform: translate(-50%, -50%) rotate(var(--r)) translateY(-38px) scaleY(1.1); }
}`,
  '05': `/* Save Status */
.um05-save {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 82px;
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--um-track);
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev), var(--um-card));
  color: var(--um-ink);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um05-check {
  width: 0;
  opacity: 0;
  transform: scale(0.5);
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1);
}
.um-sample[data-phase="1"] .um05-save {
  min-width: 96px;
  border-color: var(--um-accent);
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  box-shadow: 0 6px 18px color-mix(in srgb, var(--um-accent) 16%, transparent);
}
.um-sample[data-phase="1"] .um05-save .um05-check {
  width: 13px;
  opacity: 1;
  transform: scale(1);
}`,
  '06': `/* Wave Scanner */
.um06-wave {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 58px;
}
.um06-wave span {
  width: 4.5px;
  height: var(--h);
  border-radius: 99px;
  background: var(--um-muted);
  animation: um06-scan calc(1.7s * var(--um-slow-scale)) ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.11s * var(--um-slow-scale));
}
.um-sample[data-phase="1"] .um06-wave span { animation-duration: calc(0.85s * var(--um-slow-scale)); }
@keyframes um06-scan {
  0%, 100% { transform: scaleY(0.45); background: var(--um-track); }
  45% { transform: scaleY(1.06); background: var(--um-accent); }
}`,
  '07': `/* Center Dots */
.um07-dots {
  display: flex;
  align-items: center;
  gap: 13px;
}
.um07-dots span {
  border-radius: 50%;
  background: var(--um-ink);
}
.um07-side {
  width: 9px;
  height: 9px;
  opacity: 0.65;
  animation: um07-side-anim calc(1.35s * var(--um-slow-scale)) ease-in-out infinite;
}
.um07-mid {
  width: 16px;
  height: 16px;
  animation: um07-mid-anim calc(1.35s * var(--um-slow-scale)) ease-in-out infinite;
}
@keyframes um07-mid-anim {
  0%, 100% { transform: scale(0.72); opacity: 0.6; }
  50% { transform: scale(1.18); opacity: 1; }
}
@keyframes um07-side-anim {
  0%, 100% { transform: scale(1.1); opacity: 0.95; }
  50% { transform: scale(0.75); opacity: 0.45; }
}
.um-sample[data-phase="1"] .um07-dots span { animation-play-state: paused; }`,
  '08': `/* Filter Tags */
.um08-tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  max-width: 122px;
}
.um08-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--um-line);
  background: var(--um-card);
  color: var(--um-muted);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.4, 0.64, 1);
}
.um08-ck {
  font-style: normal;
  font-size: 9px;
  display: none;
}
.um08-tag.is-on {
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  border-color: var(--um-accent);
}
.um08-tag.is-on .um08-ck { display: inline; }`,
  '09': `/* Bottom Sheet */
.um09-phone {
  position: relative;
  width: 68px;
  height: 82px;
  border-radius: 13px;
  border: 1.5px solid var(--um-line);
  background: var(--um-elev);
  overflow: hidden;
  padding: 0;
  cursor: pointer;
}
.um09-backdrop {
  position: absolute;
  inset: 0;
  background: rgb(0 0 0 / 45%);
  opacity: 0;
  transition: opacity calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um09-phone .um09-backdrop { opacity: 1; }
.um09-bg-card {
  position: absolute;
  top: 8px;
  left: 7px;
  right: 7px;
  height: 22px;
  border-radius: 6px;
  background: var(--um-line);
}
.um09-bg-line {
  position: absolute;
  left: 9px;
  height: 4px;
  border-radius: 4px;
  background: var(--um-elev);
}
.um09-bg-line.l1 { top: 36px; width: 34px; }
.um09-bg-line.l2 { top: 44px; width: 22px; }
.um09-sheet {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  height: 48px;
  border-radius: 11px;
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  padding: 5px 7px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transform: translateY(36px);
  transition: transform calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um-sample[data-phase="1"] .um09-phone .um09-sheet { transform: translateY(0); }
.um09-grab {
  align-self: center;
  width: 18px;
  height: 2.5px;
  border-radius: 99px;
  background: var(--um-muted);
}
.um09-sh-title { font-size: 9.5px; text-align: left; line-height: 1.1; }
.um09-sh-row { display: flex; align-items: center; gap: 4px; }
.um09-sh-row i { width: 7px; height: 7px; border-radius: 50%; background: var(--um-muted); }
.um09-sh-row b { flex: 1; height: 4px; border-radius: 4px; background: var(--um-muted); }
.um09-sh-row.short b { max-width: 65%; }`,
  '10': `/* Play / Pause */
.um10-media {
  position: relative;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 1px solid var(--um-track);
  background: var(--um-track) linear-gradient(180deg, var(--um-track) 0%, var(--um-line) 100%);
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1),
              background calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um10-media:active { transform: scale(0.9); }
.um-sample[data-phase="1"] .um10-media {
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  border-color: var(--um-accent);
}
.um10-play {
  width: 0;
  height: 0;
  margin-left: 3px;
  border-top: 9px solid transparent;
  border-bottom: 9px solid transparent;
  border-left: 15px solid var(--um-accent);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1),
              opacity calc(var(--um-dur-spring) * 0.7 * var(--um-slow-scale)) ease;
}
.um10-pause {
  position: absolute;
  display: flex;
  gap: 5px;
  opacity: 0;
  transform: scale(0.5) rotate(-25deg);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1),
              opacity calc(var(--um-dur-spring) * 0.7 * var(--um-slow-scale)) ease;
}
.um10-pause i {
  width: 4.5px;
  height: 16px;
  border-radius: 2px;
  background: var(--um-card);
}
.um-sample[data-phase="1"] .um10-media .um10-play { opacity: 0; transform: scale(0.5) rotate(25deg); }
.um-sample[data-phase="1"] .um10-media .um10-pause { opacity: 1; transform: scale(1) rotate(0deg); }`,
  '11': `/* Clear Input */
.um11-wrap {
  width: 108px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
  display: flex;
  align-items: center;
  padding: 0 6px 0 10px;
  gap: 6px;
  transition: border-color calc(180ms * var(--um-slow-scale)) ease;
}
.um11-wrap:focus-within { border-color: var(--um-muted); }
.um11-input {
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--um-ink);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
}
.um11-input::placeholder { color: var(--um-muted); font-weight: 400; }
.um11-clear {
  flex: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 0;
  background: var(--um-muted);
  color: var(--um-card);
  font-size: 12px;
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  display: grid;
  place-items: center;
  transform: scale(0);
  opacity: 0;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.55, 0.64, 1),
              opacity calc(var(--um-dur-spring) * 0.7 * var(--um-slow-scale)) ease,
              background calc(150ms * var(--um-slow-scale)) ease;
}
.um11-wrap.has-val .um11-clear { transform: scale(1); opacity: 1; }
.um11-clear:hover { background: var(--um-accent); }`,
  '12': `/* Split Diamond */
.um12-diamond {
  position: relative;
  width: 56px;
  height: 56px;
  transform: rotate(45deg);
}
.um12-diamond i {
  position: absolute;
  width: 19px;
  height: 19px;
  border-radius: 4px;
  animation: um12-breathe calc(2.0s * var(--um-slow-scale)) ease-in-out infinite;
}
.um12-diamond .d1 { top: 4px; left: 4px; background: var(--um-muted); --dx: -5px; --dy: -5px; animation-delay: 0s; }
.um12-diamond .d2 { top: 4px; right: 4px; background: var(--um-muted); --dx: 5px; --dy: -5px; animation-delay: calc(0.25s * var(--um-slow-scale)); }
.um12-diamond .d3 { bottom: 4px; left: 4px; background: var(--um-accent); --dx: -5px; --dy: 5px; animation-delay: calc(0.5s * var(--um-slow-scale)); }
.um12-diamond .d4 { bottom: 4px; right: 4px; background: var(--um-track); --dx: 5px; --dy: 5px; animation-delay: calc(0.75s * var(--um-slow-scale)); }
.um-sample[data-phase="1"] .um12-diamond i { animation-duration: calc(0.9s * var(--um-slow-scale)); }
@keyframes um12-breathe {
  0%, 100% { transform: translate(0, 0) scale(1); filter: brightness(0.85); }
  50% { transform: translate(var(--dx), var(--dy)) scale(0.92); filter: brightness(1.35); }
}`,
  '13': `/* Radio Select */
.um13-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.um13-item {
  border: 0;
  background: transparent;
  color: var(--um-muted);
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  padding: 2px 4px;
  transition: color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um13-item.is-on { color: var(--um-ink); }
.um13-ring {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.8px solid var(--um-track);
  display: grid;
  place-items: center;
  transition: border-color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              background calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um13-ring i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--um-card);
  transform: scale(0);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.6, 0.64, 1);
}
.um13-item.is-on .um13-ring {
  border-color: var(--um-accent);
  background: var(--um-accent);
}
.um13-item.is-on .um13-ring i { transform: scale(1); }`,
  '14': `/* Step Relay */
.um14-node {
  fill: var(--um-line);
  stroke: var(--um-track);
  stroke-width: 1.5;
  transition: fill calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              stroke calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              filter calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um14-node[data-step="0"],
.um-sample[data-phase="1"] .um14-node[data-step="1"],
.um-sample[data-phase="2"] .um14-node[data-step="2"] {
  fill: var(--um-accent);
  stroke: var(--um-accent);
  filter: drop-shadow(0 0 6px color-mix(in srgb, var(--um-accent) 80%, transparent));
}
.um14-beam {
  opacity: 0.72;
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um14-beam { opacity: 0; }
.um-sample[data-phase="0"] .um14-beam[data-step="0"],
.um-sample[data-phase="1"] .um14-beam[data-step="1"],
.um-sample[data-phase="2"] .um14-beam[data-step="2"] { opacity: 0.85; }`,
  '15': `/* Undo Toast */
.um15-stage {
  position: relative;
  width: 112px;
  height: 78px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.um15-list {
  border: 1px solid var(--um-line);
  border-radius: 9px;
  background: var(--um-card);
  padding: 7px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.um15-row {
  display: flex;
  align-items: center;
  gap: 6px;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1),
              opacity calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um15-row i { width: 5px; height: 5px; border-radius: 50%; background: var(--um-muted); }
.um15-row b { height: 4px; border-radius: 4px; background: var(--um-track); flex: 1; }
.um15-row.r2 b { max-width: 66%; }
.um15-row.r3 b { max-width: 48%; }
.um-sample[data-phase="1"] .um15-stage .um15-row.r1 { opacity: 0.18; transform: translateX(-16px); }
.um15-toast {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 26px;
  border-radius: 8px;
  border: 1px solid var(--um-accent);
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  font-size: 10.5px;
  font-weight: 700;
  padding: 0 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  transform: translateY(14px) scale(0.92);
  opacity: 0;
  pointer-events: none;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1),
              opacity calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um15-stage .um15-toast {
  transform: translateY(0) scale(1);
  opacity: 1;
  pointer-events: auto;
}
.um15-undo { font-size: 12px; }`,
  '16': `/* Upload Queue */
.um16-queue {
  width: 112px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.um16-item {
  height: 20px;
  border-radius: 6px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
  padding: 0 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: border-color calc(220ms * var(--um-slow-scale)) ease, background calc(220ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um16-item[data-idx="0"],
.um-sample[data-phase="0"] .um16-item[data-idx="1"],
.um-sample[data-phase="0"] .um16-item[data-idx="2"],
.um-sample[data-phase="1"] .um16-item[data-idx="1"],
.um-sample[data-phase="1"] .um16-item[data-idx="2"],
.um-sample[data-phase="2"] .um16-item[data-idx="2"] { border-color: var(--um-muted); background: var(--um-elev); }
.um16-ic { font-size: 9px; color: var(--um-muted); width: 10px; text-align: center; }
.um16-bar {
  flex: 1;
  height: 4px;
  border-radius: 99px;
  background: var(--um-line);
  overflow: hidden;
}
.um16-bar i {
  display: block;
  height: 100%;
  border-radius: 99px;
  background: linear-gradient(90deg, var(--um-muted) 0%, var(--um-accent) 100%);
  transition: width calc(var(--um-dur-spring) * 1.4 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um16-st {
  font-size: 9px;
  color: var(--um-accent);
  opacity: 0;
  transform: scale(0.4);
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1);
}
.um-sample[data-phase="1"] .um16-item[data-idx="0"] .um16-st,
.um-sample[data-phase="2"] .um16-item[data-idx="0"] .um16-st,
.um-sample[data-phase="2"] .um16-item[data-idx="1"] .um16-st,
.um-sample[data-phase="3"] .um16-item[data-idx="0"] .um16-st,
.um-sample[data-phase="3"] .um16-item[data-idx="1"] .um16-st,
.um-sample[data-phase="3"] .um16-item[data-idx="2"] .um16-st { opacity: 1; transform: scale(1); }
.um-sample[data-phase="0"] .um16-item[data-idx="0"] .um16-bar i { width: 35%; }
.um-sample[data-phase="0"] .um16-item[data-idx="1"] .um16-bar i { width: 10%; }
.um-sample[data-phase="0"] .um16-item[data-idx="2"] .um16-bar i { width: 5%; }
.um-sample[data-phase="1"] .um16-item[data-idx="0"] .um16-bar i { width: 100%; }
.um-sample[data-phase="1"] .um16-item[data-idx="1"] .um16-bar i { width: 68%; }
.um-sample[data-phase="1"] .um16-item[data-idx="2"] .um16-bar i { width: 28%; }
.um-sample[data-phase="2"] .um16-item[data-idx="0"] .um16-bar i { width: 100%; }
.um-sample[data-phase="2"] .um16-item[data-idx="1"] .um16-bar i { width: 100%; }
.um-sample[data-phase="2"] .um16-item[data-idx="2"] .um16-bar i { width: 74%; }
.um-sample[data-phase="3"] .um16-item[data-idx="0"] .um16-bar i { width: 100%; }
.um-sample[data-phase="3"] .um16-item[data-idx="1"] .um16-bar i { width: 100%; }
.um-sample[data-phase="3"] .um16-item[data-idx="2"] .um16-bar i { width: 100%; }`,
  '17': `/* Link Preview */
.um17-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid var(--um-line);
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev) 0%, var(--um-elev) 100%);
  color: var(--um-accent);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um17-pill:hover, .um-sample[data-phase="1"] .um17-pill {
  border-color: var(--um-accent);
  background: var(--um-line) linear-gradient(180deg, var(--um-line) 0%, var(--um-elev) 100%);
  color: var(--um-accent);
  box-shadow: 0 0 18px color-mix(in srgb, var(--um-accent) 12%, transparent);
}
.um17-arrow {
  display: inline-block;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1);
}
.um17-pill:hover .um17-arrow,
.um-sample[data-phase="1"] .um17-pill .um17-arrow {
  transform: translateX(4px);
}`,
  '18': `/* Six Dot Scale */
.um18-arc {
  position: relative;
  width: 58px;
  height: 58px;
  animation: um-spin calc(1.35s * var(--um-slow-scale)) linear infinite;
}
.um-sample[data-phase="1"] .um18-arc { animation-direction: reverse; }
.um18-arc span {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 11px;
  height: 11px;
  margin: -5.5px 0 0 -5.5px;
  border-radius: 50%;
  background: var(--um-accent);
  opacity: var(--s);
  transform: rotate(var(--a)) translateY(-22px) scale(var(--s));
}`,
  '19': `/* Folder Drop */
.um19-folder {
  position: relative;
  width: 80px;
  height: 68px;
  border: 0;
  background: transparent;
  cursor: pointer;
  padding: 0;
}
.um19-back {
  position: absolute;
  left: 8px;
  bottom: 8px;
  width: 64px;
  height: 44px;
  border-radius: 9px;
  background: var(--um-line);
  border: 1px solid var(--um-track);
}
.um19-back::before {
  content: "";
  position: absolute;
  top: -7px;
  left: 0;
  width: 26px;
  height: 10px;
  border-radius: 6px 6px 0 0;
  background: var(--um-line);
  border: 1px solid var(--um-track);
  border-bottom: 0;
}
.um19-doc {
  position: absolute;
  left: 26px;
  top: 4px;
  width: 28px;
  height: 34px;
  border-radius: 5px;
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  box-shadow: 0 4px 10px rgb(0 0 0 / 35%);
  transition: transform calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.34, 1.4, 0.64, 1);
}
.um-sample[data-phase="0"] .um19-folder .um19-doc { transform: translateY(-10px) rotate(-4deg); }
.um-sample[data-phase="1"] .um19-folder .um19-doc { transform: translateY(7px) rotate(0deg); }
.um19-fold {
  position: absolute;
  top: 0;
  right: 0;
  width: 9px;
  height: 9px;
  background: var(--um-sheen);
  border-bottom-left-radius: 4px;
}
.um19-dline {
  position: absolute;
  left: 6px;
  top: 15px;
  width: 14px;
  height: 3px;
  border-radius: 3px;
  background: var(--um-muted);
}
.um19-front {
  position: absolute;
  left: 6px;
  bottom: 6px;
  width: 68px;
  height: 34px;
  border-radius: 9px;
  border: 1px solid var(--um-muted);
  background: linear-gradient(180deg, rgba(118, 118, 128, 0.85) 0%, rgba(62, 62, 70, 0.92) 100%);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.4, 0.64, 1),
              border-color calc(200ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um19-folder .um19-front {
  border-color: var(--um-sheen);
  transform: scaleX(1.03);
}
.um19-ck {
  font-size: 13px;
  font-weight: 800;
  color: var(--um-accent);
  opacity: 0;
  transform: scale(0.4);
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.6, 0.64, 1);
}
.um-sample[data-phase="1"] .um19-folder .um19-ck { opacity: 1; transform: scale(1); }`,
  '20': `/* Scale Fade */
.um20-bars {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 54px;
}
.um20-bars span {
  width: 14px;
  height: 52px;
  border-radius: 3px;
  background: var(--um-accent);
  transform-origin: bottom center;
  animation: um20-bar calc(1.3s * var(--um-slow-scale)) ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.22s * var(--um-slow-scale));
}
@keyframes um20-bar {
  0%, 100% { transform: scaleY(0.48); opacity: 0.28; }
  45% { transform: scaleY(1); opacity: 1; }
}
.um-sample[data-phase="1"] .um20-bars span { animation-play-state: paused; }`,
  '21': `/* Quick Reply */
.um21-chat {
  width: 112px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.um21-bubble {
  align-self: flex-end;
  padding: 5px 10px;
  border-radius: 12px 12px 3px 12px;
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  font-size: 10.5px;
  font-weight: 700;
  transform-origin: right bottom;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1),
              opacity calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um21-bar {
  height: 28px;
  border-radius: 999px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
  padding: 0 3px 0 10px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.um21-placeholder { font-size: 10.5px; color: var(--um-muted); }
.um21-send {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 0;
  background: var(--um-muted);
  color: var(--um-card);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: background calc(180ms * var(--um-slow-scale)) ease, transform calc(180ms * var(--um-slow-scale)) ease;
}
.um21-send:hover { background: var(--um-accent); transform: scale(1.08); }
@keyframes um21-send { from { opacity: 0; transform: translateY(8px) scale(.88); } }
.um21-bubble [data-show-phase] { animation: um21-send calc(var(--um-dur-spring) * var(--um-slow-scale)) var(--um-ease); }`,
  '22': `/* Mute Switch */
.um22-mute {
  position: relative;
  width: 92px;
  height: 44px;
  border-radius: 999px;
  border: 1px solid var(--um-track);
  background: var(--um-muted) linear-gradient(180deg, var(--um-muted) 0%, var(--um-muted) 100%);
  padding: 0 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  transition: background calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um22-mute {
  background: var(--um-line) linear-gradient(180deg, var(--um-line) 0%, var(--um-elev) 100%);
}
.um22-ic {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  color: var(--um-elev);
  transition: color calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um22-mute .um22-off { color: var(--um-accent); }
.um-sample[data-phase="0"] .um22-mute .um22-mic { color: var(--um-accent); }
.um-sample[data-phase="0"] .um22-mute .um22-off { color: var(--um-muted); }
.um22-knob {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev) 0%, var(--um-card) 100%);
  box-shadow: 0 3px 8px rgb(0 0 0 / 45%);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.45, 0.64, 1);
}
.um-sample[data-phase="1"] .um22-mute .um22-knob { transform: translateX(48px); }`,
  '23': `/* Twin Pulse */
.um23-pulse {
  position: relative;
  width: 58px;
  height: 58px;
  display: grid;
  place-items: center;
}
.um23-ring {
  position: absolute;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2.6px solid var(--um-accent);
  animation: um23-wave calc(1.9s * var(--um-slow-scale)) cubic-bezier(0.2, 0.8, 0.2, 1) infinite;
}
.um23-ring.r2 { transform: scale(.65); opacity: .7; animation-delay: calc(0.95s * var(--um-slow-scale)); }
@keyframes um23-wave {
  0% { transform: scale(0.35); opacity: 0.95; }
  75% { transform: scale(1.05); opacity: 0.55; }
  100% { transform: scale(1.22); opacity: 0; }
}
.um-sample[data-phase="1"] .um23-pulse .um23-ring { animation-play-state: paused; }`,
  '24': `/* Reaction Tray */
.um24-tray {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  border-radius: 999px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
}
.um24-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid transparent;
  background: var(--um-elev);
  color: var(--um-muted);
  font-size: 13px;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.6, 0.64, 1);
}
.um24-btn.is-active {
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  transform: translateY(-4px) scale(1.16);
  box-shadow: 0 6px 14px color-mix(in srgb, var(--um-accent) 18%, transparent);
}`,
  '25': `/* Focus Lock */
.um25-lock {
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
}
.um25-shackle {
  transform-origin: 43px 31px;
  transition: transform calc(var(--um-dur-spring) * 1.1 * var(--um-slow-scale)) cubic-bezier(0.34, 1.55, 0.64, 1),
              stroke calc(220ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um25-lock .um25-shackle {
  transform: translateY(-7px) rotate(14deg);
  stroke: var(--um-accent);
}
.um-sample[data-phase="0"] .um25-lock .um25-shackle {
  transform: translateY(0) rotate(0deg);
}`,
  '26': `/* Pin Toggle */
.um26-pin {
  width: 58px;
  height: 58px;
  border-radius: 17px;
  border: 1px solid var(--um-line);
  background: var(--um-elev) linear-gradient(180deg, var(--um-elev) 0%, var(--um-elev) 100%);
  color: var(--um-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
  transition: all calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1);
}
.um26-pin svg {
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1);
}
.um-sample[data-phase="1"] .um26-pin {
  border-color: var(--um-accent);
  background: var(--um-accent) linear-gradient(180deg, var(--um-accent) 0%, var(--um-sheen) 100%);
  color: var(--um-card);
  box-shadow: 0 8px 20px color-mix(in srgb, var(--um-accent) 14%, transparent);
}
.um-sample[data-phase="1"] .um26-pin svg { transform: rotate(-22deg) scale(1.06); }`,
  '27': `/* Signal Trace */
.um27-glow {
  stroke-dasharray: 28 160;
  animation: um27-dash calc(2.1s * var(--um-slow-scale)) linear infinite;
}
@keyframes um27-dash {
  from { stroke-dashoffset: 188; }
  to { stroke-dashoffset: 0; }
}
.um27-dot {
  filter: drop-shadow(0 0 6px var(--um-accent));
  animation: um27-blink calc(2.1s * var(--um-slow-scale)) ease-in-out infinite;
}
@keyframes um27-blink {
  0%, 100% { r: 2.6; opacity: 0.5; }
  75% { r: 4.1; opacity: 1; }
}
.um-sample[data-phase="1"] .um27-svg * { animation-play-state: paused; }`,
  '28': `/* Loop Track */
.um28-arc {
  stroke-dasharray: 34 210;
  animation: um28-run calc(1.9s * var(--um-slow-scale)) linear infinite;
}
.um-sample[data-phase="1"] .um28-svg .um28-arc { animation-direction: reverse; }
@keyframes um28-run {
  from { stroke-dashoffset: 244; }
  to { stroke-dashoffset: 0; }
}`,
  '29': `/* List to Grid */
.um29-wrap {
  width: 96px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.um29-toggle {
  position: relative;
  width: 68px;
  height: 24px;
  border-radius: 999px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
  padding: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  cursor: pointer;
}
.um29-ind {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 31px;
  height: 18px;
  border-radius: 999px;
  background: var(--um-accent);
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.4, 0.64, 1);
}
.um-sample[data-phase="1"] .um29-wrap .um29-ind { transform: translateX(31px); }
.um29-opt {
  position: relative;
  z-index: 2;
  font-size: 11px;
  color: var(--um-muted);
  text-align: center;
  transition: color calc(180ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um29-wrap .o-list,
.um-sample[data-phase="1"] .um29-wrap .o-grid { color: var(--um-card); }
.um29-canvas {
  position: relative;
  width: 84px;
  height: 46px;
}
.um29-blk {
  position: absolute;
  border-radius: 5px;
  background: var(--um-sheen) linear-gradient(180deg, var(--um-sheen) 0%, var(--um-muted) 100%);
  transition: all calc(var(--um-dur-spring) * 1.1 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
/* List state */
.um-sample[data-phase="0"] .um29-wrap .b1 { left: 0; top: 0; width: 84px; height: 8px; }
.um-sample[data-phase="0"] .um29-wrap .b2 { left: 0; top: 12px; width: 84px; height: 8px; }
.um-sample[data-phase="0"] .um29-wrap .b3 { left: 0; top: 24px; width: 84px; height: 8px; }
.um-sample[data-phase="0"] .um29-wrap .b4 { left: 0; top: 36px; width: 84px; height: 8px; }
/* Grid state */
.um-sample[data-phase="1"] .um29-wrap .b1 { left: 0; top: 0; width: 39px; height: 20px; }
.um-sample[data-phase="1"] .um29-wrap .b2 { left: 45px; top: 0; width: 39px; height: 20px; }
.um-sample[data-phase="1"] .um29-wrap .b3 { left: 0; top: 25px; width: 39px; height: 20px; }
.um-sample[data-phase="1"] .um29-wrap .b4 { left: 45px; top: 25px; width: 39px; height: 20px; }`,
  '30': `/* Permission Gate */
.um30-gate {
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
}
.um30-shield {
  transition: stroke calc(var(--um-dur-spring) * var(--um-slow-scale)) ease,
              filter calc(var(--um-dur-spring) * var(--um-slow-scale)) ease;
}
.um30-halo {
  transform-origin: 32px 34px;
  transition: transform calc(var(--um-dur-spring) * var(--um-slow-scale)) cubic-bezier(0.34, 1.5, 0.64, 1),
              fill calc(200ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="1"] .um30-gate .um30-shield {
  stroke: var(--um-accent);
  filter: drop-shadow(0 0 8px color-mix(in srgb, var(--um-accent) 25%, transparent));
}
.um-sample[data-phase="1"] .um30-gate .um30-halo {
  fill: var(--um-track);
  transform: scale(1.14);
}`,
  '31': `/* Face Scan */
.um31-face {
  position: relative;
  width: 66px;
  height: 66px;
  border-radius: 14px;
  border: 1px solid var(--um-line);
  background: var(--um-card);
  color: var(--um-accent);
  display: grid;
  place-items: center;
  cursor: pointer;
  overflow: hidden;
  padding: 0;
}
.um31-corner {
  position: absolute;
  width: 11px;
  height: 11px;
  border-color: var(--um-sheen);
  border-style: solid;
  border-width: 0;
  transition: border-color calc(200ms * var(--um-slow-scale)) ease, transform calc(220ms * var(--um-slow-scale)) ease;
}
.um31-corner.tl { top: 6px; left: 6px; border-top-width: 2px; border-left-width: 2px; border-top-left-radius: 4px; }
.um31-corner.tr { top: 6px; right: 6px; border-top-width: 2px; border-right-width: 2px; border-top-right-radius: 4px; }
.um31-corner.bl { bottom: 6px; left: 6px; border-bottom-width: 2px; border-left-width: 2px; border-bottom-left-radius: 4px; }
.um31-corner.br { bottom: 6px; right: 6px; border-bottom-width: 2px; border-right-width: 2px; border-bottom-right-radius: 4px; }
.um31-beam {
  position: absolute;
  left: 6px;
  right: 6px;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--um-accent), transparent);
  box-shadow: 0 0 10px color-mix(in srgb, var(--um-accent) 90%, transparent);
  animation: um31-sweep calc(2.1s * var(--um-slow-scale)) ease-in-out infinite;
}
@keyframes um31-sweep {
  0%, 100% { top: 10px; opacity: 0.25; }
  50% { top: 54px; opacity: 1; }
}
.um-sample[data-phase="1"] .um31-face .um31-corner { border-color: var(--um-accent); transform: scale(1.08); }
.um-sample[data-phase="1"] .um31-face .um31-beam { top: 50%; animation: none; opacity: 0.35; }`,
  '32': `/* Crop Frame */
.um32-stage {
  position: relative;
  width: 82px;
  height: 62px;
  border-radius: 10px;
  border: 1px solid var(--um-line);
  background: var(--um-card);
  padding: 0;
  cursor: pointer;
  display: grid;
  place-items: center;
  overflow: hidden;
}
.um32-box {
  position: absolute;
  left: 10px;
  top: 8px;
  width: 62px;
  height: 46px;
  border: 1.4px solid color-mix(in srgb, var(--um-accent) 78%, transparent);
  transition: all calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1);
}
.um-sample[data-phase="1"] .um32-stage .um32-box { left: 18px; top: 6px; width: 46px; height: 48px; }
.um-sample[data-phase="2"] .um32-stage .um32-box { left: 8px; top: 15px; width: 66px; height: 32px; }
.um32-box .c {
  position: absolute;
  width: 5px;
  height: 5px;
  background: var(--um-accent);
  border-radius: 1px;
}
.um32-box .tl { top: -3px; left: -3px; }
.um32-box .tr { top: -3px; right: -3px; }
.um32-box .bl { bottom: -3px; left: -3px; }
.um32-box .br { bottom: -3px; right: -3px; }`,
  '33': `/* Half Ring */
.um33-arc {
  stroke-dasharray: 69 70;
  transform-origin: 32px 32px;
  animation: um-spin calc(1.25s * var(--um-slow-scale)) cubic-bezier(0.6, 0.2, 0.4, 0.8) infinite;
}
.um-sample[data-phase="1"] .um33-svg .um33-arc { animation-direction: reverse; }`,
  '34': `/* Sort Handle */
.um34-list {
  position: relative;
  width: 96px;
  height: 55px;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
}
.um34-row {
  position: absolute;
  left: 0;
  right: 0;
  height: 15px;
  border-radius: 5px;
  border: 1px solid var(--um-line);
  background: var(--um-elev);
  padding: 0 7px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition: transform calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1),
              border-color calc(200ms * var(--um-slow-scale)) ease,
              background calc(200ms * var(--um-slow-scale)) ease,
              box-shadow calc(200ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um34-row[data-step="0"],
.um-sample[data-phase="1"] .um34-row[data-step="1"],
.um-sample[data-phase="2"] .um34-row[data-step="2"] {
  z-index: 3;
  border-color: var(--um-accent);
  background: var(--um-line);
  box-shadow: 0 6px 14px rgb(0 0 0 / 50%);
}
.um34-bar {
  height: 4px;
  border-radius: 99px;
  background: var(--um-muted);
}
.um34-bar.long { width: 46px; }
.um34-bar.mid { width: 34px; }
.um34-bar.short { width: 26px; }
.um34-grip { font-style: normal; font-size: 11px; color: var(--um-ink); }
.um-sample[data-phase="0"] .um34-row[data-step="0"] { transform: translateY(0px); }
.um-sample[data-phase="0"] .um34-row[data-step="1"] { transform: translateY(20px); }
.um-sample[data-phase="0"] .um34-row[data-step="2"] { transform: translateY(40px); }
.um-sample[data-phase="1"] .um34-row[data-step="0"] { transform: translateY(20px); }
.um-sample[data-phase="1"] .um34-row[data-step="1"] { transform: translateY(0px); }
.um-sample[data-phase="1"] .um34-row[data-step="2"] { transform: translateY(40px); }
.um-sample[data-phase="2"] .um34-row[data-step="0"] { transform: translateY(40px); }
.um-sample[data-phase="2"] .um34-row[data-step="1"] { transform: translateY(0px); }
.um-sample[data-phase="2"] .um34-row[data-step="2"] { transform: translateY(20px); }`,
  '35': `/* Type Sweep */
.um35-box {
  width: 108px;
  padding: 9px 8px 8px;
  border-radius: 10px;
  border: 1px dashed var(--um-line);
  background: var(--um-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.um35-word {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--um-muted);
}
.um35-word span {
  display: inline-block;
  animation: um35-char calc(2.1s * var(--um-slow-scale)) ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.16s * var(--um-slow-scale));
}
@keyframes um35-char {
  0%, 100% { color: var(--um-muted); transform: scale(1); }
  22% { color: var(--um-accent); transform: scale(1.36); }
  45% { color: var(--um-muted); transform: scale(1); }
}
.um35-dots {
  display: flex;
  gap: 5px;
}
.um35-dots i {
  width: 5px;
  height: 3.5px;
  border-radius: 2px;
  background: var(--um-line);
  animation: um35-dot calc(2.1s * var(--um-slow-scale)) ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.16s * var(--um-slow-scale));
}
@keyframes um35-dot {
  0%, 100% { background: var(--um-line); }
  22% { background: var(--um-accent); }
  45% { background: var(--um-track); }
}
.um-sample[data-phase="1"] .um35-box span, .um-sample[data-phase="1"] .um35-box i { animation-play-state: paused; }`,
  '36': `/* Resize Frame */
.um36-stage {
  position: relative;
  width: 96px;
  height: 68px;
  border: 0;
  background: transparent;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.um36-frame {
  position: relative;
  width: 72px;
  height: 46px;
  border-radius: 7px;
  border: 1.4px solid var(--um-muted);
  background: var(--um-elev);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: width calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1),
              height calc(var(--um-dur-spring) * 1.15 * var(--um-slow-scale)) cubic-bezier(0.22, 1, 0.36, 1),
              border-color calc(200ms * var(--um-slow-scale)) ease;
}
.um-sample[data-phase="0"] .um36-stage .um36-frame { width: 56px; height: 36px; }
.um-sample[data-phase="1"] .um36-stage .um36-frame { width: 76px; height: 48px; border-color: var(--um-sheen); }
.um-sample[data-phase="2"] .um36-stage .um36-frame { width: 88px; height: 56px; border-color: var(--um-accent); }
.um36-h1 { width: 55%; height: 4px; border-radius: 4px; background: var(--um-sheen); }
.um36-h2 { width: 35%; height: 3px; border-radius: 4px; background: var(--um-muted); }
.um36-knob {
  position: absolute;
  right: -7px;
  bottom: -7px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--um-accent);
  color: var(--um-card);
  font-size: 10px;
  font-weight: 800;
  display: grid;
  place-items: center;
  box-shadow: 0 2px 8px rgb(0 0 0 / 50%);
}`,
};

export const SAMPLE_BASE_CSS = `
.um-sample, .um03-box, .um08-tags, .um11-wrap, .um13-group, .um24-tray {
  box-sizing: border-box; color: var(--um-ink); font-family: var(--um-font-body);
}
.um-sample *, .um03-box *, .um08-tags *, .um11-wrap *, .um13-group *, .um24-tray * { box-sizing: border-box; }
.um-sample {
  display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; max-width: 100%;
  margin: 0; border: 0; background: transparent; padding: 4px; cursor: pointer; font: inherit;
}
:where(.um-sample) > :where(span) { display: block; }
.um-sample [data-show-phase] { display: none; }
.um-sample[data-phase="0"] [data-show-phase="0"], .um-sample[data-phase="1"] [data-show-phase="1"],
.um-sample[data-phase="2"] [data-show-phase="2"] { display: inline-block; }
.um03-row { border: 0; background: transparent; text-align: left; font-family: inherit; }
.um13-item { position: relative; }
.um13-item input { position: absolute; inset: 0; margin: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.um13-item:has(input:focus-visible), .um-sample:focus-visible { outline: var(--um-focus-width) solid var(--um-accent); outline-offset: 3px; }
.um03-input, .um11-input { min-width: 0; }`;

export const SAMPLE_STILL_CSS = `@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none; transition: none; scroll-behavior: auto; }
}`;

const SHELL_CSS = `
html { background-color: var(--um-bg); color: var(--um-ink); }
body { margin: 0; background-color: var(--um-bg); color: var(--um-ink); font-family: var(--um-font-body); }
.um-gallery, .um-gallery *, .um-gallery *::before, .um-gallery *::after { box-sizing: border-box; }
.um-gallery {
  width: min(100%, 1536px); min-height: 100vh; margin: 0 auto;
  padding: clamp(16px, 2.8vw, 42px) clamp(14px, 3.1vw, 48px) 32px;
  background-color: var(--um-bg); color: var(--um-ink); font: 400 14px/1.45 var(--um-font-body);
  -webkit-font-smoothing: antialiased;
}
.um-gallery :where(h1,h2,h3,p,ul,dl,dd) { margin: 0; }
.um-gallery :where(button,input,select) { font-family: inherit; }
.um-gallery button, .um-gallery select, .um-gallery summary { cursor: pointer; }
.um-gallery :focus-visible { outline: var(--um-focus-width) solid var(--um-accent); outline-offset: 2px; }
.um-gallery button:disabled { cursor: default; }
.um-skip { position: absolute; top: 4px; left: 16px; z-index: 3; padding: 7px 12px; transform: translateY(-140%); background: var(--um-accent); color: var(--um-accent-ink); }
.um-skip:focus { transform: none; }
.um-header { display: grid; gap: 22px; margin-bottom: 14px; }
.um-mast, .um-controls, .um-index-head, .um-card-head, .um-caption, .um-dialog-head, .um-code-head, .um-family-filter {
  display: flex; align-items: center; justify-content: space-between; gap: var(--um-gap);
}
.um-heading { min-width: 0; }
.um-kicker, .um-id, .um-caption > span, .um-family-filter > span, .um-exports > span, .um-credit {
  color: var(--um-muted); font: 500 10px/1.35 var(--um-font-mono); letter-spacing: .08em;
}
.um-kicker { display: inline-flex; align-items: center; gap: 8px; text-transform: uppercase; letter-spacing: .15em; }
.um-kicker svg { fill: var(--um-accent); }
.um-heading h1 { margin: 5px 0 5px; font-size: var(--um-title-size); font-weight: 600; letter-spacing: -.07em; line-height: 1; overflow-wrap: anywhere; }
.um-heading p { color: var(--um-muted); font-size: 14px; }
.um-display, .um-clock, .um-filter, .um-exports { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.um-display { justify-content: flex-end; }
.um-layout { margin-left: 7px; }
.um-select, .um-tool, .um-segment, .um-filter { min-height: 32px; border: 1px solid var(--um-line); border-radius: 8px; }
.um-tool, .um-select, .um-segment button, .um-filter button {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px; color: var(--um-ink);
  font: 600 12px/1.2 var(--um-font-body);
}
.um-select, .um-tool { background-color: var(--um-card); }
.um-tool { padding: 6px 11px; }
.um-tool:hover, .um-select:hover, .um-inspect:hover { border-color: var(--um-muted); }
.um-tool b { font: 600 10px/1.3 var(--um-font-mono); border-radius: 4px; background: var(--um-elev); color: var(--um-ink); padding: 2px 4px; }
.um-tool:disabled { color: var(--um-muted); }
.um-select { position: relative; padding: 0 6px 0 23px; }
.um-select select { padding: 5px 0; max-width: 100%; min-height: 30px; border: 0; color: var(--um-ink); background: var(--um-card); font-size: 12px; font-weight: 600; }
.um-swatch { position: absolute; left: 9px; width: 9px; height: 9px; border-radius: 50%; background: var(--um-sheen); pointer-events: none; }
#um-theme-toggle, .um-layout button { text-transform: capitalize; }
.um-segment, .um-filter { display: inline-flex; align-items: center; gap: 2px; padding: 3px; background: var(--um-card); }
.um-segment button, .um-filter button { min-height: 26px; border: 0; border-radius: 5px; padding: 5px 9px; color: var(--um-muted); background: transparent; }
.um-segment button:hover, .um-filter button:hover { color: var(--um-ink); }
.um-segment button[aria-pressed="true"] { background: var(--um-elev); color: var(--um-ink); }
.um-filter button[aria-pressed="true"] { background: var(--um-accent); color: var(--um-accent-ink); }
.um-controls { justify-content: flex-start; flex-wrap: wrap; gap: 7px; padding: 12px 0; border-block: 1px solid var(--um-line); }
.um-clock { margin-left: auto; }
.um-led { width: 6px; height: 6px; border-radius: 50%; background: var(--um-track); }
.um-tool[aria-pressed="true"] .um-led { background: var(--um-accent); box-shadow: 0 0 7px color-mix(in srgb, var(--um-accent) 45%, transparent); }
.um-stage { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--um-gap); scroll-margin: 15px; }
.um-stage[data-layout="spotlight"] { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.um-stage[data-layout="spotlight"] .um-card[data-lead] { grid-column: span 2; grid-row: span 2; }
.um-stage[data-layout="spotlight"] .um-card[data-lead] .um-demo > * { scale: 1.4; }
.um-stage[data-layout="compact"] { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
.um-card {
  display: flex; flex-direction: column; min-width: 0; min-height: var(--um-card-height); position: relative; padding: 9px 13px 12px;
  border: 1px solid var(--um-line); border-radius: var(--um-radius); background-color: var(--um-card);
  background-image: linear-gradient(150deg, color-mix(in srgb, var(--um-elev) 40%, transparent), transparent 65%);
}
.um-card:hover, .um-card:focus-within { border-color: var(--um-muted); }
.um-card[data-current] .um-id::before { background-color: var(--um-accent); }
.um-card-head { gap: 3px; }
.um-id { display: inline-flex; align-items: center; gap: 7px; font-size: 11px; }
.um-id::before { content: ''; width: 4px; height: 4px; background: var(--um-track); border-radius: 50%; }
.um-inspect {
  border: 1px solid transparent; border-radius: 5px; width: 25px; height: 25px; background: transparent; color: var(--um-muted);
  display: grid; place-items: center; font: 15px/1 var(--um-font-body);
}
.um-demo { display: grid; flex: 1; place-items: center; min-width: 0; min-height: 95px; }
.um-caption { align-items: baseline; gap: 5px; margin-top: 7px; }
.um-caption h2 { font: 600 14px/1.18 var(--um-font-body); letter-spacing: -.024em; overflow-wrap: anywhere; }
.um-caption > span { flex: none; font-size: 9px; }
.um-stage[data-layout="compact"] .um-card { padding: 5px 8px 8px; min-height: 132px; border-radius: 9px; }
.um-stage[data-layout="compact"] .um-demo { min-height: 76px; }
.um-stage[data-layout="compact"] .um-caption h2 { font-size: 12px; }
.um-stage[data-layout="compact"] .um-caption > span { display: none; }
.um-index { margin-top: 30px; padding-top: 22px; border-top: 1px solid var(--um-line); }
.um-index-head, .um-dialog-head { flex-wrap: wrap; margin-bottom: 16px; }
.um-index h2, .um-dialog h2 { color: var(--um-ink); font: 600 clamp(24px, 3vw, 36px)/1.12 var(--um-font-body); letter-spacing: -.055em; }
.um-index-head h2, .um-dialog-head h2 { margin-top: 4px; }
.um-exports > span { margin-right: 6px; }
.um-families { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: var(--um-gap); }
.um-family { padding: 13px; min-width: 0; border: 1px solid var(--um-line); border-radius: var(--um-radius); background: var(--um-card); }
.um-family-filter { width: 100%; padding: 0 0 9px; border: 0; border-bottom: 1px solid var(--um-line); text-align: left; background: transparent; color: var(--um-ink); font: 600 14px/1.35 var(--um-font-body); }
.um-family ul { display: grid; gap: 2px; list-style: none; padding: 7px 0 0; }
.um-family li button { display: inline-flex; align-items: baseline; gap: 8px; padding: 2px 0; border: 0; text-align: left; color: var(--um-muted); background: transparent; font: 400 12px/1.3 var(--um-font-body); }
.um-family li button span { font: 500 10px/1 var(--um-font-mono); }
.um-family li button:hover { color: var(--um-ink); text-decoration: underline; }
.um-credit { margin-top: 16px; }
.um-dialog {
  width: min(570px, calc(100% - 24px)); max-height: min(85vh, 820px); margin: auto; overflow: auto;
  padding: 0; border: 1px solid var(--um-track); border-radius: var(--um-radius); color: var(--um-ink); background: var(--um-card);
  box-shadow: 0 24px 80px rgb(0 0 0 / 38%); font-family: var(--um-font-body);
}
.um-dialog::backdrop { background-color: rgb(0 0 0 / 70%); }
.um-dialog-inner { display: grid; gap: 13px; padding: clamp(14px, 3vw, 24px); }
.um-dialog-head { margin: 0; }
.um-spec-grid { display: grid; grid-template-columns: 1fr 1.45fr; gap: 1px; border: 1px solid var(--um-line); background: var(--um-line); border-radius: 8px; overflow: hidden; }
.um-spec-grid > div { min-width: 0; background: var(--um-elev); padding: 9px 11px; }
.um-spec-grid dt { font: 500 10px/1.4 var(--um-font-mono); color: var(--um-muted); }
.um-spec-grid dd { margin-top: 3px; font: 500 12px/1.4 var(--um-font-mono); overflow-wrap: anywhere; }
.um-code { max-height: 240px; min-height: 70px; padding: 13px; border: 1px solid var(--um-line); border-radius: 8px; margin: 0; overflow: auto; color: var(--um-ink); background: var(--um-bg); font: 12px/1.55 var(--um-font-mono); tab-size: 2; white-space: pre; }
.um-dialog-inner > .um-tool { justify-self: start; }
.um-pack { border-block: 1px solid var(--um-line); padding: 8px 0; }
.um-pack summary { width: fit-content; font-weight: 600; }
.um-pack[open] summary { margin-bottom: 8px; }
.um-pack {
  --kw-bg: var(--um-bg); --kw-surface: var(--um-card); --kw-surface-elevated: var(--um-elev); --kw-border: var(--um-line);
  --kw-ink: var(--um-ink); --kw-ink-muted: var(--um-muted); --kw-accent: var(--um-accent); --kw-accent-ink: var(--um-accent-ink);
  --kw-radius-lg: var(--um-radius); --kw-radius-md: 8px; --kw-radius-sm: 5px; --kw-font-mono: var(--um-font-mono);
}
@keyframes kw-orbit-spin { to { transform: rotate(360deg); } }
@keyframes kw-orbit-pulse {
  0%, 100% { opacity: .36; transform: rotate(var(--kw-dot-angle)) translateY(-21px) scale(.84); }
  50% { opacity: 1; transform: rotate(var(--kw-dot-angle)) translateY(-21px) scale(1.08); }
}
@keyframes kw-spark-burst {
  from { opacity: 1; transform: translate(-50%,-50%) rotate(var(--kw-spark-angle)) translateY(-8px) scaleY(.7); }
  to { opacity: 0; transform: translate(-50%,-50%) rotate(var(--kw-spark-angle)) translateY(-30px) scaleY(1.25); }
}
.um-toast { position: fixed; bottom: 18px; right: 18px; z-index: 3; max-width: calc(100% - 36px); border-radius: 8px; color: var(--um-accent-ink); background: var(--um-accent); font: 600 12px/1.4 var(--um-font-body); }
.um-toast[data-state="open"] { padding: 9px 15px; }
.um-gallery[data-low-gpu="true"] .um-card, .um-gallery[data-low-gpu="true"] .um-dialog, .um-gallery[data-low-gpu="true"] .um-demo * { box-shadow: none; filter: none; }
@media (max-width: 1180px) {
  .um-stage { grid-template-columns: repeat(4,minmax(0,1fr)); }
  .um-stage[data-layout="spotlight"] { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .um-stage[data-layout="compact"] { grid-template-columns: repeat(6,minmax(0,1fr)); }
}
@media (max-width: 860px) {
  .um-mast { align-items: flex-start; }
  .um-display { max-width: 310px; }
  .um-families { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .um-stage[data-layout="compact"] { grid-template-columns: repeat(4,minmax(0,1fr)); }
}
@media (max-width: 650px) {
  .um-mast { align-items: stretch; flex-direction: column; }
  .um-display { justify-content: flex-start; max-width: 100%; }
  .um-layout { margin-left: 0; }
  .um-header { gap: 12px; }
  .um-stage, .um-stage[data-layout="spotlight"], .um-stage[data-layout="compact"] { grid-template-columns: repeat(2,minmax(0,1fr)); }
  .um-stage[data-layout="spotlight"] .um-card[data-lead] { min-height: 208px; grid-row: auto; }
  .um-card { min-height: 154px; padding-inline: 10px; }
  .um-stage { gap: 8px; }
  .um-filter { flex-wrap: wrap; }
  .um-filter button { font-size: 11px; padding-inline: 7px; }
  .um-clock { margin-left: 0; }
  .um-families { gap: 7px; }
}
@media (max-width: 370px) {
  .um-stage, .um-stage[data-layout="spotlight"], .um-stage[data-layout="compact"], .um-families { grid-template-columns: minmax(0,1fr); }
  .um-stage[data-layout="spotlight"] .um-card[data-lead] { grid-column: auto; }
}
`;

const GUARD_CSS = `@layer locked-eu-guard {
  .um-gallery [hidden] { display: none; }
  .um-gallery [data-eu-mutable="LOCKED"] { box-sizing: border-box; isolation: isolate; }
  ${SAMPLE_STILL_CSS}
  html[data-um-slow="true"] { --um-slow-scale: 4; }
  html[data-reduced-motion="true"], html[data-kw-reduced-motion="true"], html:has(.um-gallery[data-still="true"]),
  :is(html[data-reduced-motion="true"], html[data-kw-reduced-motion="true"], .um-gallery[data-still="true"]) *,
  :is(html[data-reduced-motion="true"], html[data-kw-reduced-motion="true"], .um-gallery[data-still="true"]) *::before,
  :is(html[data-reduced-motion="true"], html[data-kw-reduced-motion="true"], .um-gallery[data-still="true"]) *::after {
    animation: none; transition: none; scroll-behavior: auto;
  }
}`;

export const UI_MOMENTS_STYLES_CSS = [
  '@layer reset, tokens, base-layout, patch-eu, locked-eu-guard;',
  MOMENT_THEME_CSS,
  '@layer base-layout {', SHELL_CSS, SAMPLE_BASE_CSS, SPIN_CSS, ...Object.values(MOMENT_RULES), '}',
  GUARD_CSS,
].join('\n');
