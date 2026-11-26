'use client';

import { FieldDef } from '@/lib/industry-fields';
import { Input, Label, Select } from '@/components/ui';

export function IndustryFields({
  fields,
  values,
  onChange,
  disabled,
}: {
  fields: FieldDef[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  disabled?: boolean;
}) {
  if (fields.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3">
      {fields.map((f) => {
        const raw = values?.[f.key];
        const value = raw == null ? '' : String(raw);
        return (
          <div key={f.key} className={f.type === 'text' ? 'col-span-2' : ''}>
            <Label htmlFor={`cf-${f.key}`}>{f.label}</Label>
            {f.type === 'select' ? (
              <Select
                id={`cf-${f.key}`}
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(f.key, e.target.value || undefined)}
              >
                <option value="">—</option>
                {(f.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id={`cf-${f.key}`}
                type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                placeholder={f.placeholder}
                value={value}
                disabled={disabled}
                onChange={(e) =>
                  onChange(
                    f.key,
                    f.type === 'number'
                      ? e.target.value === ''
                        ? undefined
                        : Number(e.target.value)
                      : e.target.value || undefined,
                  )
                }
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
