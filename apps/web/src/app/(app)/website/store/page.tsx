'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, ShoppingBag } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Product, Site } from '@/lib/types';
import { formatMoney } from '@/lib/sales';
import { Button, Card, Input, Label, Modal, Textarea, Badge } from '@/components/ui';

export default function StorePage() {
  const { activeBusinessId, activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const canManage = hasPermission('website.manage');
  const [products, setProducts] = useState<Product[]>([]);
  const [site, setSite] = useState<Site | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Product | 'new' | null>(null);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    Promise.all([
      api<Product[]>('/website/products').catch(() => []),
      api<Site>('/website/site').catch(() => null),
    ])
      .then(([p, s]) => {
        setProducts(p);
        setSite(s);
      })
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  async function remove(id: string) {
    await api(`/website/products/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  }

  return (
    <div className="space-y-4">
      {site?.shopifyDomain && (
        <Card className="flex items-center gap-3 p-4">
          <ShoppingBag className="h-5 w-5 text-brand-600" />
          <div className="flex-1 text-sm text-slate-600">
            Connected to Shopify: <span className="font-medium text-slate-800">{site.shopifyDomain}</span>
          </div>
          <a href={`https://${site.shopifyDomain}`} target="_blank" rel="noreferrer">
            <Button variant="secondary">Open store</Button>
          </a>
        </Card>
      )}

      <div className="flex justify-end">
        {canManage && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> Add product
          </Button>
        )}
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : products.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No products yet. Add products to sell on your live site.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Price</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {canManage && <th className="px-5 py-3" />}
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3">
                      <div className="font-medium text-slate-800">{p.name}</div>
                      {p.description && <div className="text-xs text-slate-400">{p.description}</div>}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{formatMoney(p.price, currency)}</td>
                    <td className="px-5 py-3">
                      <Badge className={p.active ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}>
                        {p.active ? 'Active' : 'Hidden'}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditing(p)} className="text-slate-400 hover:text-brand-600">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button onClick={() => remove(p.id)} className="text-slate-400 hover:text-red-600">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <ProductModal
          product={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ProductModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: product?.name ?? '',
    description: product?.description ?? '',
    price: product?.price != null ? String(product.price) : '',
    imageUrl: product?.imageUrl ?? '',
    active: product?.active ?? true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: form.name,
        description: form.description || undefined,
        price: form.price ? Number(form.price) : 0,
        imageUrl: form.imageUrl || undefined,
        active: form.active,
      };
      if (product) {
        await api(`/website/products/${product.id}`, { method: 'PATCH', body });
      } else {
        await api('/website/products', { method: 'POST', body });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={product ? 'Edit product' : 'Add product'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving || !form.name}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="name">Name</Label>
          <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="desc">Description</Label>
          <Textarea id="desc" rows={3} value={form.description ?? ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="price">Price</Label>
            <Input id="price" type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="img">Image URL</Label>
            <Input id="img" value={form.imageUrl ?? ''} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Active (shown on your live site)
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
