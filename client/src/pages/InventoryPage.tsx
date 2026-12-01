import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, PackageCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface Product {
  productId: string;
  name: string;
  category: string;
  stock: number;
  reorderLevel: number;
  status: string;
}

export const InventoryPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [draftStock, setDraftStock] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ items: Product[] }>('/products?limit=50')
      .then((res) => {
        setItems(res.items);
        const map: Record<string, number> = {};
        res.items.forEach((p) => (map[p.productId] = p.stock));
        setDraftStock(map);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load inventory.'));
  };

  useEffect(() => {
    load();
  }, []);

  const updateStock = async (productId: string) => {
    try {
      await apiRequest(`/products/${productId}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: Number(draftStock[productId]) })
      });
      pushNotification(`Verified stock update for ${productId} -> ${draftStock[productId]}`, 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update denied.');
    }
  };

  const lowStock = items.filter((i) => i.stock <= i.reorderLevel);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Inventory Control</h1>
        <p className="text-xs text-slate-500">Live warehouse stock levels with threshold alerts and verified stock mutations.</p>
      </div>

      {lowStock.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex items-center gap-3 text-xs text-amber-300">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>
            <strong>{lowStock.length} SKUs</strong> are at or below reorder threshold ({lowStock.map((l) => l.productId).join(', ')}).
          </span>
        </div>
      )}

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {items.map((p) => (
          <div
            key={p.productId}
            className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-mono text-xs text-electric-400 font-bold">{p.productId}</div>
                <div className="text-xs font-semibold mt-0.5">{p.name}</div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  p.status === 'ACTIVE'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : p.status === 'LOW_STOCK'
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {p.status}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Current Stock: <strong className="text-slate-900 dark:text-white font-mono">{p.stock}</strong></span>
              <span>Reorder Level: <strong className="font-mono">{p.reorderLevel}</strong></span>
            </div>

            {hasPermission('inventory:write') ? (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={0}
                  value={draftStock[p.productId] ?? p.stock}
                  onChange={(e) => setDraftStock({ ...draftStock, [p.productId]: Number(e.target.value) })}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-300 dark:border-slate-700 text-xs font-mono"
                />
                <button
                  onClick={() => updateStock(p.productId)}
                  className="px-3 py-1.5 rounded-lg bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> Update
                </button>
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                <PackageCheck className="w-3.5 h-3.5" /> Read-only inventory access
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
