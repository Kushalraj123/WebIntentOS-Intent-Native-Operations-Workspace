import React, { useEffect, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface Product {
  productId: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  price: number;
  stock: number;
  reorderLevel: number;
  totalSalesUnits: number;
  totalRevenue: number;
  status: string;
}

export const ProductsPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [sortBy, setSortBy] = useState('productId');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', sku: '', category: 'Peripherals', brand: '', price: 4999, stock: 25 });
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await apiRequest<{
        items: Product[];
        categories: string[];
        totalPages: number;
      }>(
        `/products?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&status=${encodeURIComponent(
          status
        )}&sortBy=${sortBy}&sortDir=${sortDir}&page=${page}&limit=8`
      );
      setItems(res.items);
      setCategories(res.categories);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    }
  };

  useEffect(() => {
    load();
  }, [search, category, status, sortBy, sortDir, page]);

  const createProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/products', {
        method: 'POST',
        body: JSON.stringify({ ...form, price: Number(form.price), stock: Number(form.stock) })
      });
      setModalOpen(false);
      setForm({ name: '', sku: '', category: 'Peripherals', brand: '', price: 4999, stock: 25 });
      pushNotification('Product created in MongoDB.', 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create product.');
    }
  };

  const deleteProduct = async (productId: string) => {
    try {
      await apiRequest(`/products/${productId}`, { method: 'DELETE' });
      pushNotification(`Deleted ${productId}`, 'info');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete blocked.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Products Catalog</h1>
          <p className="text-xs text-slate-500">Full CRUD, filtering, sorting, pagination, and CSV export.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadProtectedFile('/products/export', 'products_catalog.csv')}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:border-electric-500"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          {hasPermission('products:write') && (
            <button
              onClick={() => setModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Product
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      {/* Filters */}
      <div className="grid sm:grid-cols-4 gap-3 bg-white dark:bg-obsidian-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search ID, name, brand..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">ACTIVE</option>
          <option value="LOW_STOCK">LOW_STOCK</option>
          <option value="OUT_OF_STOCK">OUT_OF_STOCK</option>
        </select>
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="flex-1 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          >
            <option value="productId">Sort: ID</option>
            <option value="price">Sort: Price</option>
            <option value="stock">Sort: Stock</option>
            <option value="totalRevenue">Sort: Revenue</option>
          </select>
          <button
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 font-mono"
          >
            {sortDir.toUpperCase()}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[680px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Product</th>
              <th className="text-left p-3">Category</th>
              <th className="text-right p-3">Price</th>
              <th className="text-right p-3">Stock</th>
              <th className="text-right p-3">Sold</th>
              <th className="text-right p-3">Revenue</th>
              <th className="text-center p-3">Status</th>
              {hasPermission('products:write') && <th className="text-right p-3">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((p) => (
              <tr key={p.productId} className="hover:bg-slate-50 dark:hover:bg-obsidian-950/60">
                <td className="p-3 font-mono font-semibold text-electric-400">{p.productId}</td>
                <td className="p-3">
                  <div className="font-medium">{p.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {p.brand} • {p.sku}
                  </div>
                </td>
                <td className="p-3">{p.category}</td>
                <td className="p-3 text-right font-mono">₹{p.price.toLocaleString('en-IN')}</td>
                <td className="p-3 text-right font-mono">{p.stock}</td>
                <td className="p-3 text-right font-mono">{p.totalSalesUnits}</td>
                <td className="p-3 text-right font-mono text-emerald-400">₹{p.totalRevenue.toLocaleString('en-IN')}</td>
                <td className="p-3 text-center">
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
                </td>
                {hasPermission('products:write') && (
                  <td className="p-3 text-right">
                    <button
                      onClick={() => deleteProduct(p.productId)}
                      className="p-1.5 rounded hover:bg-rose-500/15 text-rose-400"
                      title="Delete Product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={createProduct}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-700 p-5 space-y-3"
          >
            <h2 className="text-base font-bold">Add New Product</h2>
            <input
              required
              placeholder="Product Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="SKU (e.g. SKU-NEW-01)"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
              <input
                required
                placeholder="Brand"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                placeholder="Category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
              <input
                required
                type="number"
                placeholder="Price"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
              <input
                required
                type="number"
                placeholder="Stock"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-700">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 text-xs rounded-lg bg-electric-600 text-white font-semibold">
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
