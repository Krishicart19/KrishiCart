import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Category } from '../api/adminApi';

// Each main category (heading) with its subcategories under it, in the shop's order, as the app shows them
export function Categories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([adminApi.getCategories(), adminApi.getCategoryStats()])
      .then(([cats, statsData]) => {
        setCategories(cats);
        const counts: Record<string, number> = {};
        for (const row of statsData?.categoriesWithProducts ?? []) counts[row.id] = Number(row.productCount) || 0;
        setProductCounts(counts);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const countOf = (id: string) => productCounts[id] ?? 0;
  const mains = categories.filter((category) => !category.parentId && category.id !== 'all');
  const subcategoriesOf = (mainId: string) => categories.filter((category) => category.parentId === mainId);

  const handleDelete = async (category: Category) => {
    const productCount = countOf(category.id);
    if (productCount > 0) {
      alert(`"${category.name}" still has ${productCount} product${productCount === 1 ? '' : 's'}. Move or delete them first.`);
      return;
    }
    if (subcategoriesOf(category.id).length > 0) {
      alert(`"${category.name}" still has subcategories. Move or delete them first.`);
      return;
    }
    if (!confirm(`Delete "${category.name}"?`)) return;

    try {
      await adminApi.deleteCategory(category.id);
      setCategories(categories.filter((c) => c.id !== category.id));
    } catch (error: any) {
      alert(error.response?.data?.error || 'Failed to delete category');
    }
  };

  const actions = (category: Category) => (
    <div className="flex items-center gap-1">
      <Link
        to={`/categories/${category.id}/edit`}
        title="Edit"
        aria-label={`Edit ${category.name}`}
        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-[#173B2B]"
      >
        <PencilIcon className="h-4 w-4" />
      </Link>
      <button
        onClick={() => handleDelete(category)}
        title="Delete"
        aria-label={`Delete ${category.name}`}
        className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
      >
        <TrashIcon className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-subtitle">The headings on the app and the groups under each, in the order customers see them</p>
        </div>
        <Link to="/categories/new" className="btn-primary self-start sm:self-auto">
          <PlusIcon className="h-5 w-5" />
          Add category
        </Link>
      </div>

      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#173B2B] border-t-transparent"></div>
        </div>
      ) : mains.length === 0 ? (
        <div className="card py-12 text-center">
          <p className="text-gray-500">No categories yet</p>
          <Link to="/categories/new" className="mt-2 inline-block font-semibold text-[#1B7F3A] hover:underline">Add your first category</Link>
        </div>
      ) : (
        <div className="space-y-6">
          {mains.map((main, index) => {
            const subcategories = subcategoriesOf(main.id);
            const total = subcategories.reduce((sum, sub) => sum + countOf(sub.id), countOf(main.id));
            return (
              <section key={main.id} className="card p-0">
                <div className="flex items-center gap-4 border-b border-gray-100 px-5 py-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFF6CC] text-2xl">{main.icon || '📦'}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Heading {index + 1}</p>
                    <h2 className="truncate text-lg font-bold text-gray-900">{main.name}</h2>
                  </div>
                  <p className="hidden text-sm text-gray-500 sm:block">
                    {subcategories.length} group{subcategories.length === 1 ? '' : 's'} · {total} product{total === 1 ? '' : 's'}
                  </p>
                  {actions(main)}
                </div>

                {subcategories.length === 0 ? (
                  <p className="px-5 py-4 text-sm text-gray-500">No groups under this heading yet.</p>
                ) : (
                  <ul className="grid gap-px bg-gray-100 sm:grid-cols-2 xl:grid-cols-3">
                    {subcategories.map((sub) => {
                      const count = countOf(sub.id);
                      return (
                        <li key={sub.id} className="flex items-center gap-3 bg-white px-5 py-3.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-50 text-xl">{sub.icon || '📦'}</div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-sm font-semibold leading-5 text-gray-900" title={sub.name}>{sub.name}</p>
                            {count === 0 ? (
                              <Link to="/products/new" className="text-xs font-medium text-amber-700 hover:underline">Empty · add a product</Link>
                            ) : (
                              <p className="text-xs text-gray-500">{count} product{count === 1 ? '' : 's'}</p>
                            )}
                          </div>
                          {actions(sub)}
                        </li>
                      );
                    })}
                    {/* Fills the last row so the grid lines stay even */}
                    {Array.from({ length: (3 - (subcategories.length % 3)) % 3 }, (_, i) => (
                      <li key={`filler-${i}`} className="hidden bg-white xl:block" />
                    ))}
                    {subcategories.length % 2 === 1 && <li className="hidden bg-white sm:block xl:hidden" />}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
