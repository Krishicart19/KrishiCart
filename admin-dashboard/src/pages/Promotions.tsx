import { useEffect, useState } from 'react';
import {
  PlusIcon,
  PencilIcon,
  TrashIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  PhotoIcon,
} from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Promotion, PromotionType } from '../api/adminApi';

type SectionConfig = {
  type: PromotionType;
  title: string;
  description: string;
  // Defaults for a newly added item
  blank: Partial<Promotion>;
};

// One section per place on the app's Home screen, in the order they appear there
const SECTIONS: SectionConfig[] = [
  {
    type: 'ticker',
    title: 'Running Note',
    description: 'Messages that scroll under the search bar on Home.',
    blank: { title: '' },
  },
  {
    type: 'top_ad',
    title: 'Top Sliding Ads',
    description: 'Banners that slide at the top of Home. Upload a picture, or leave it empty to use the designed banner.',
    blank: { title: '', subtitle: '', badge: '', backgroundColor: '#1B7F3A', accentColor: '#FFD60A' },
  },
  {
    type: 'offer_tile',
    title: 'Offers Grid',
    description: 'Small offer tiles shown two per row, after Most Selling Products and just above the bottom sliding ads.',
    blank: { title: '', subtitle: '', emoji: '🏷️', backgroundColor: '#E6F4EA', accentColor: '#173B2B' },
  },
  {
    type: 'bottom_ad',
    title: 'Bottom Sliding Ads',
    description: 'Banners that slide at the very bottom of Home, below the Offers Grid.',
    blank: { title: '', subtitle: '', badge: '', backgroundColor: '#3B2A6B', accentColor: '#C9B8FF' },
  },
];

const isAd = (type: PromotionType) => type === 'top_ad' || type === 'bottom_ad';
const isTile = (type: PromotionType) => type === 'tile' || type === 'bottom_tile' || type === 'offer_tile';

export function Promotions() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  // The item being edited: an existing id, or 'new-<type>' for an unsaved one
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Promotion>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    adminApi.getPromotions()
      .then(setPromotions)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const itemsOf = (type: PromotionType) =>
    promotions.filter((p) => p.type === type).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const startAdd = (section: SectionConfig) => {
    setEditingKey(`new-${section.type}`);
    setDraft({ ...section.blank, type: section.type });
  };

  const startEdit = (promotion: Promotion) => {
    setEditingKey(String(promotion.id));
    setDraft(promotion);
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setDraft({});
  };

  const save = async () => {
    if (!draft.title?.trim()) {
      alert(draft.type === 'ticker' ? 'Please enter the message' : 'Please enter a title');
      return;
    }
    setSaving(true);
    try {
      if (editingKey?.startsWith('new-')) {
        const created = await adminApi.createPromotion(draft);
        setPromotions((current) => [...current, created]);
      } else {
        const updated = await adminApi.updatePromotion(Number(editingKey), draft);
        setPromotions((current) => current.map((p) => (p.id === updated.id ? updated : p)));
      }
      cancelEdit();
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (promotion: Promotion) => {
    if (!confirm(`Delete "${promotion.title}"? This cannot be undone.`)) return;
    try {
      await adminApi.deletePromotion(promotion.id);
      setPromotions((current) => current.filter((p) => p.id !== promotion.id));
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to delete');
    }
  };

  const toggleActive = async (promotion: Promotion) => {
    try {
      const updated = await adminApi.updatePromotion(promotion.id, { isActive: !promotion.isActive });
      setPromotions((current) => current.map((p) => (p.id === updated.id ? updated : p)));
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to update');
    }
  };

  // Swap display positions with the neighbour above (-1) or below (+1)
  const move = async (promotion: Promotion, direction: -1 | 1) => {
    const list = itemsOf(promotion.type);
    const index = list.findIndex((p) => p.id === promotion.id);
    const neighbour = list[index + direction];
    if (!neighbour) return;
    // Renumber the whole list first, so items that share a sortOrder still swap cleanly
    const reordered = [...list];
    reordered[index] = neighbour;
    reordered[index + direction] = promotion;
    try {
      const updates = await Promise.all(
        reordered.map((p, position) =>
          p.sortOrder === position + 1 ? Promise.resolve(p) : adminApi.updatePromotion(p.id, { sortOrder: position + 1 }),
        ),
      );
      setPromotions((current) => current.map((p) => updates.find((u) => u.id === p.id) ?? p));
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to reorder');
    }
  };

  const uploadImage = async (file: File) => {
    setUploading(true);
    try {
      const url = await adminApi.uploadPromotionImage(file);
      setDraft((current) => ({ ...current, imageUrl: url }));
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Promotions</h1>
        <p className="text-gray-500">Manage the running note, sliding ads and ad tiles on the app's Home screen. Changes show in the app the next time Home loads.</p>
      </div>

      <div className="space-y-6">
        {SECTIONS.map((section) => {
          const items = itemsOf(section.type);
          const addingHere = editingKey === `new-${section.type}`;
          return (
            <div key={section.type} className="card">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{section.title}</h2>
                  <p className="text-sm text-gray-500">{section.description}</p>
                </div>
                <button onClick={() => startAdd(section)} className="btn-primary flex items-center gap-2 shrink-0" disabled={editingKey !== null}>
                  <PlusIcon className="w-5 h-5" />
                  Add
                </button>
              </div>

              <div className="space-y-3">
                {items.length === 0 && !addingHere && (
                  <p className="text-sm text-gray-400 py-4 text-center">Nothing here yet. This section is hidden in the app until you add something.</p>
                )}

                {items.map((promotion, index) =>
                  editingKey === String(promotion.id) ? (
                    <Editor key={promotion.id} draft={draft} setDraft={setDraft} onSave={save} onCancel={cancelEdit} saving={saving} uploading={uploading} onUpload={uploadImage} />
                  ) : (
                    <div key={promotion.id} className={`flex items-center gap-4 border border-gray-200 rounded-xl p-3 ${promotion.isActive ? '' : 'opacity-50'}`}>
                      <div className="flex flex-col">
                        <button onClick={() => move(promotion, -1)} disabled={index === 0} className="p-1 text-gray-400 hover:text-[#173B2B] disabled:opacity-30" title="Move up">
                          <ArrowUpIcon className="w-4 h-4" />
                        </button>
                        <button onClick={() => move(promotion, 1)} disabled={index === items.length - 1} className="p-1 text-gray-400 hover:text-[#173B2B] disabled:opacity-30" title="Move down">
                          <ArrowDownIcon className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex-1 min-w-0">
                        <Preview promotion={promotion} />
                      </div>
                      <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer shrink-0">
                        <input type="checkbox" checked={promotion.isActive} onChange={() => toggleActive(promotion)} className="w-4 h-4 accent-[#173B2B]" />
                        {promotion.isActive ? 'Shown' : 'Hidden'}
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => startEdit(promotion)} disabled={editingKey !== null} className="p-2 text-gray-400 hover:text-[#173B2B] hover:bg-gray-100 rounded-lg disabled:opacity-30" title="Edit">
                          <PencilIcon className="w-4 h-4" />
                        </button>
                        <button onClick={() => remove(promotion)} disabled={editingKey !== null} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg disabled:opacity-30" title="Delete">
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ),
                )}

                {addingHere && (
                  <Editor draft={draft} setDraft={setDraft} onSave={save} onCancel={cancelEdit} saving={saving} uploading={uploading} onUpload={uploadImage} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// How the item looks in the app, scaled down
function Preview({ promotion }: { promotion: Partial<Promotion> }) {
  if (promotion.type === 'ticker') {
    return (
      <div className="bg-[#FFF8E1] rounded-lg px-3 py-2 text-sm font-semibold text-[#173B2B] truncate">
        {promotion.title || 'Your message'}
      </div>
    );
  }

  if (promotion.type && isTile(promotion.type)) {
    return (
      <div className="flex items-center justify-between rounded-xl px-4 py-3 max-w-xs" style={{ backgroundColor: promotion.backgroundColor || '#E6F4EA', color: promotion.accentColor || '#173B2B' }}>
        <div className="min-w-0">
          <p className="font-extrabold text-sm truncate">{promotion.title || 'Title'}</p>
          <p className="text-xs font-semibold opacity-80 truncate">{promotion.subtitle}</p>
        </div>
        <span className="text-2xl ml-2">{promotion.emoji}</span>
      </div>
    );
  }

  if (promotion.imageUrl) {
    return <img src={promotion.imageUrl} alt={promotion.title} className="rounded-xl w-full max-w-md aspect-[2.4] object-cover" />;
  }

  return (
    <div className="relative overflow-hidden rounded-xl w-full max-w-md aspect-[2.4] px-5 flex flex-col justify-center" style={{ backgroundColor: promotion.backgroundColor || '#1B7F3A' }}>
      <div className="absolute -right-8 -top-10 w-32 h-32 rounded-full opacity-25" style={{ backgroundColor: promotion.accentColor || '#FFD60A' }} />
      {promotion.badge && (
        <span className="self-start text-[10px] font-extrabold tracking-wider text-[#173B2B] px-2 py-0.5 rounded mb-1" style={{ backgroundColor: promotion.accentColor || '#FFD60A' }}>
          {promotion.badge}
        </span>
      )}
      <p className="text-white font-extrabold text-xl leading-tight">{promotion.title || 'Title'}</p>
      <p className="text-white/90 text-xs mt-1">{promotion.subtitle}</p>
    </div>
  );
}

type EditorProps = {
  draft: Partial<Promotion>;
  setDraft: React.Dispatch<React.SetStateAction<Partial<Promotion>>>;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  uploading: boolean;
  onUpload: (file: File) => void;
};

function Editor({ draft, setDraft, onSave, onCancel, saving, uploading, onUpload }: EditorProps) {
  const type = draft.type as PromotionType;
  const set = (field: keyof Promotion) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((current) => ({ ...current, [field]: event.target.value }));

  return (
    <div className="border-2 border-[#173B2B] rounded-xl p-4 bg-gray-50">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{type === 'ticker' ? 'Message *' : 'Title *'}</label>
            <input className="input-field" value={draft.title ?? ''} onChange={set('title')} maxLength={200} autoFocus />
          </div>

          {type !== 'ticker' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subtitle</label>
              <input className="input-field" value={draft.subtitle ?? ''} onChange={set('subtitle')} maxLength={200} />
            </div>
          )}

          {isAd(type) && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Badge</label>
              <input className="input-field" value={draft.badge ?? ''} onChange={set('badge')} maxLength={50} placeholder="e.g. MEGA SALE" />
            </div>
          )}

          {isTile(type) && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Icon (emoji)</label>
              <input className="input-field" value={draft.emoji ?? ''} onChange={set('emoji')} maxLength={16} />
            </div>
          )}

          {type !== 'ticker' && (
            <div className="flex gap-4">
              <ColorField label="Background" value={draft.backgroundColor} onChange={set('backgroundColor')} />
              <ColorField label={isTile(type) ? 'Text colour' : 'Badge colour'} value={draft.accentColor} onChange={set('accentColor')} />
            </div>
          )}

          {isAd(type) && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Picture (optional)</label>
              <div className="flex items-center gap-3">
                <label className="btn-secondary flex items-center gap-2 cursor-pointer">
                  <PhotoIcon className="w-5 h-5" />
                  {uploading ? 'Uploading…' : draft.imageUrl ? 'Replace picture' : 'Upload picture'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) onUpload(file);
                      event.target.value = '';
                    }}
                  />
                </label>
                {draft.imageUrl && (
                  <button type="button" onClick={() => setDraft((current) => ({ ...current, imageUrl: '' }))} className="text-sm text-red-600 hover:underline">
                    Remove picture
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-1">Wide pictures work best, about 2.4 times wider than tall (e.g. 1200 × 500).</p>
            </div>
          )}
        </div>

        <div>
          <p className="block text-sm font-medium text-gray-700 mb-2">Preview</p>
          <Preview promotion={draft} />
        </div>
      </div>

      <div className="flex justify-end gap-2 mt-4">
        <button type="button" onClick={onCancel} className="btn-secondary" disabled={saving}>Cancel</button>
        <button type="button" onClick={onSave} className="btn-primary" disabled={saving || uploading}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (event: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" value={value || '#000000'} onChange={onChange} className="w-10 h-10 rounded cursor-pointer border border-gray-200" />
        <span className="text-xs text-gray-500 font-mono">{value}</span>
      </div>
    </div>
  );
}
