import type { FormFieldProps } from '../types.js';
import { useRegisterEu3Component } from './eu3Runtime.js';

export function FormField({
  id,
  label,
  kind = 'text',
  min,
  max,
  integer,
  value = '',
  checked = false,
  onChange,
  onCheckedChange,
  options = [],
  placeholder,
  hint,
  error,
  required = false,
  disabled = false,
  readOnly = false,
  rows = 3,
  mono = false,
  euId,
  euLabel,
  euEvidence,
  euMutability,
  euLevel,
  euMetaSlot,
}: FormFieldProps) {
  const euAttrs = useRegisterEu3Component(
    'FormField',
    {
      euId,
      euLabel: euLabel ?? label,
      euEvidence: euEvidence ?? (error ? 'blocked' : 'verified'),
      euMutability,
      euLevel,
      euMetaSlot,
    },
    label,
  );

  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint ? `${id}-hint` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const monoClass = mono ? ' kwb-mono' : '';

  if (kind === 'switch') {
    return (
      <div
        {...euAttrs}
        className={`kwb-field${error ? ' kwb-field--invalid' : ''}`}
      >
        <div className="kwb-switch-row">
          <div className="kwb-stack kwb-stack--sm">
            <label htmlFor={id} className="kwb-field-label">
              <span>{label}</span>
              {required && (
                <span className="kwb-field-required" aria-hidden="true">
                  *
                </span>
              )}
            </label>
            {hint && (
              <span id={hintId} className="kwb-field-hint">
                {hint}
              </span>
            )}
          </div>
          <button
            id={id}
            type="button"
            role="switch"
            aria-checked={checked}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            disabled={disabled || readOnly}
            className="kwb-switch"
            onClick={() => !disabled && !readOnly && onCheckedChange?.(!checked)}
          >
            <span className="kwb-switch-thumb" aria-hidden="true" />
          </button>
        </div>
        {error && (
          <span id={errorId} className="kwb-field-error" role="alert">
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      {...euAttrs}
      className={`kwb-field${error ? ' kwb-field--invalid' : ''}`}
    >
      <label htmlFor={id} className="kwb-field-label">
        <span>{label}</span>
        {required && (
          <span className="kwb-field-required" aria-hidden="true">
            *
          </span>
        )}
      </label>

      {kind === 'textarea' ? (
        <textarea
          id={id}
          className={`kwb-textarea${monoClass}`}
          value={value}
          rows={rows}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.value)}
        />
      ) : kind === 'select' ? (
        <select
          id={id}
          className={`kwb-select${monoClass}`}
          value={value}
          required={required}
          disabled={disabled || readOnly}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.value)}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={kind}
          min={kind === 'number' ? min : undefined}
          max={kind === 'number' ? max : undefined}
          step={kind === 'number' ? (integer ? 1 : 'any') : undefined}
          className={`kwb-input${monoClass}`}
          value={value}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.value)}
        />
      )}

      {error && (
        <span id={errorId} className="kwb-field-error" role="alert">
          {error}
        </span>
      )}
      {hint && (
        <span id={hintId} className="kwb-field-hint">
          {hint}
        </span>
      )}
    </div>
  );
}

export const EuFormField = FormField;
