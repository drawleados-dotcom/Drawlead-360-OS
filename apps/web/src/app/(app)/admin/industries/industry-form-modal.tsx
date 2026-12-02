'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { AdminIndustry } from '@/lib/types';
import { Button, Input, Label, Modal, Select, Textarea } from '@/components/ui';

const NEW_CATEGORY = '__new__';

function slugify(name: string) {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/**
 * Create a sub-industry (in an existing or new category) or edit one. The key
 * is fixed once created because businesses and OS configurations use it.
 */
export function IndustryFormModal({
  open,
  industry,
  categories: categoryList,
  defaultCategory,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** null = create */
  industry: AdminIndustry | null;
  /** [slug, name] pairs offered when creating. */
  categories: [string, string][];
  defaultCategory?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  // Callers build the list inline; key it by content so a parent re-render doesn't reset the form.
  const catKey = categoryList.map((c) => c.join('=')).join('|');
  const categories = useMemo(() => [...categoryList].sort((a, b) => a[1].localeCompare(b[1])), [catKey]);

  const [categorySlug, setCategorySlug] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [subIndustry, setSubIndustry] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNewCategory('');
    setCategorySlug(industry?.categorySlug ?? defaultCategory ?? categories[0]?.[0] ?? NEW_CATEGORY);
    setSubIndustry(industry?.subIndustry ?? '');
    setDescription(industry?.description ?? '');
    setIsActive(industry?.isActive ?? true);
  }, [open, industry, defaultCategory, categories]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (industry) {
        await apiGlobal(`/admin/industries/${encodeURIComponent(industry.key)}`, {
          method: 'PATCH',
          body: { subIndustry: subIndustry.trim(), description: description.trim(), isActive },
        });
      } else {
        const isNew = categorySlug === NEW_CATEGORY;
        const category = isNew ? newCategory.trim() : (categories.find(([s]) => s === categorySlug)?.[1] ?? '');
        await apiGlobal('/admin/industries', {
          method: 'POST',
          body: {
            category,
            categorySlug: isNew ? slugify(newCategory) : categorySlug,
            subIndustry: subIndustry.trim(),
            description: description.trim() || undefined,
            isActive,
          },
        });
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }

  const valid =
    subIndustry.trim().length >= 2 && (industry || categorySlug !== NEW_CATEGORY || slugify(newCategory).length >= 2);

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={industry ? `Edit ${industry.label}` : 'Create industry'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy || !valid}>
            {busy ? 'Saving…' : industry ? 'Save changes' : 'Create industry'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div>
          <Label>Category</Label>
          {industry ? (
            <p className="mt-1 text-slate-700">{industry.category}</p>
          ) : (
            <Select value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)}>
              {categories.map(([slug, name]) => (
                <option key={slug} value={slug}>
                  {name}
                </option>
              ))}
              <option value={NEW_CATEGORY}>+ New category…</option>
            </Select>
          )}
          {!industry && categorySlug === NEW_CATEGORY && (
            <Input
              className="mt-2"
              placeholder="e.g. Advertising & Marketing"
              value={newCategory}
              maxLength={80}
              onChange={(e) => setNewCategory(e.target.value)}
            />
          )}
        </div>
        <div>
          <Label>Sub-industry</Label>
          <Input value={subIndustry} maxLength={80} placeholder="e.g. 3D Modelling" onChange={(e) => setSubIndustry(e.target.value)} />
          {industry && <p className="mt-1 text-xs text-slate-400">Key {industry.key} stays the same.</p>}
        </div>
        <div>
          <Label>Description</Label>
          <Textarea rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-slate-700">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Available for new signups
        </label>
        {error && <p className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}
