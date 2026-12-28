import React, { useMemo, useState } from 'react';
import { CATEGORIES } from '../data/constants';
import {
  formatCheckedDate,
  formatINR,
  getColorHex,
  getItemVisualSrc,
} from '../lib/rulesEngine';
import type { CategoryKey, ProductRecord } from '../types';

interface CatalogScreenProps {
  catalog: ProductRecord[];
  seeding: boolean;
  onSeedSampleProducts: () => void;
  onOpenCsvModal: () => void;
  onOpenCatalogModal: (editId?: string) => void;
  onToggleAvailable: (item: ProductRecord) => void;
  onMarkStockCheckedToday: (item: ProductRecord) => void;
  onDeleteItem: (item: ProductRecord) => void;
}

export function CatalogScreen({
  catalog,
  seeding,
  onSeedSampleProducts,
  onOpenCsvModal,
  onOpenCatalogModal,
  onToggleAvailable,
  onMarkStockCheckedToday,
  onDeleteItem,
}: CatalogScreenProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | CategoryKey>('all');

  const filters = useMemo(
    () => [
      { key: 'all' as const, label: `All (${catalog.length})` },
      ...CATEGORIES.map((c) => ({
        key: c.key,
        label: `${c.label} (${catalog.filter((i) => i.category === c.key).length})`,
      })),
    ],
    [catalog],
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return catalog.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (!q) return true;
      return `${item.name} ${item.sku || ''} ${item.rack} ${item.color} ${item.subtype || ''} ${(item.styles || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [catalog, filter, search]);

  return (
    <section className="screen">
      <div className="section-head">
        <div>
          <h2 className="section-title">Store Catalog Management</h2>
          <p className="section-sub">
            Tracks availability and the date each item&apos;s stock was last checked.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-soft"
            onClick={onSeedSampleProducts}
            disabled={seeding}
          >
            {seeding ? 'Seeding…' : 'Seed Sample Products'}
          </button>
          <button type="button" className="btn btn-outline" onClick={onOpenCsvModal}>
            ⬆ Import CSV
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenCatalogModal(undefined)}
          >
            + Add New Item
          </button>
        </div>
      </div>

      <div className="catalog-toolbar">
        <input
          type="text"
          className="text-input catalog-search"
          placeholder="Search by name, SKU, rack, style, or colour..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="chip-group">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`chip ${filter === f.key ? 'selected' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="catalog-grid">
        {filtered.length === 0 ? (
          <div
            className="card"
            style={{ gridColumn: '1 / -1', textAlign: 'center', color: 'var(--ink-muted)' }}
          >
            No products found. Click <strong>Seed Sample Products</strong> or{' '}
            <strong>Import CSV</strong>.
          </div>
        ) : (
          filtered.map((item) => (
            <div
              key={item.id}
              className={`catalog-card ${item.available === true ? '' : 'unavailable'}`}
            >
              <div className="catalog-card-top">
                <div className="item-thumb">
                  <img src={getItemVisualSrc(item)} alt={item.name} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="item-cat">
                    <span>
                      {item.category} • {item.subtype || ''}
                    </span>
                    <span>{item.sku || item.id.slice(0, 6)}</span>
                  </div>
                  <div className="item-name" style={{ whiteSpace: 'normal' }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>
                    <span
                      className="swatch"
                      style={{
                        display: 'inline-block',
                        verticalAlign: 'middle',
                        width: 11,
                        height: 11,
                        background: getColorHex(item.color),
                        marginRight: 4,
                      }}
                    />
                    {item.color} • {item.rack}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <strong style={{ fontSize: 18, color: 'var(--brand)' }}>
                  {formatINR(item.price)}
                </strong>
                <button
                  type="button"
                  className={`chip ${item.available === true ? 'selected' : ''}`}
                  style={{ minHeight: 34, padding: '4px 12px', fontSize: 12 }}
                  onClick={() => onToggleAvailable(item)}
                >
                  {item.available === true ? '● Available' : '○ Unavailable'}
                </button>
              </div>

              <div className="stock-checked-row">
                <span>
                  Stock checked: <strong>{formatCheckedDate(item.stockCheckedAt)}</strong>
                </span>
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ minHeight: 28, padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => onMarkStockCheckedToday(item)}
                >
                  ✓ Checked Today
                </button>
              </div>

              <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                <strong>Occasions:</strong> {(item.occasions || []).join(', ')}
                <br />
                <strong>Styles:</strong> {(item.styles || []).join(', ')}
              </div>

              <div className="catalog-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ flex: 1, minHeight: 38, padding: '6px 10px', fontSize: 13 }}
                  onClick={() => onOpenCatalogModal(item.id)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="btn btn-danger-soft"
                  style={{ minHeight: 38, padding: '6px 12px', fontSize: 13 }}
                  onClick={() => onDeleteItem(item)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
