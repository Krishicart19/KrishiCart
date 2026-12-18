import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpTrayIcon, PlusIcon, PencilIcon, TrashIcon, MagnifyingGlassIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { adminApi, sellingPrice } from '../api/adminApi';
import type { Product, Category } from '../api/adminApi';

const ITEMS_PER_PAGE = 10;

export function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);

  // State is only set once the requests settle, so this is safe to start from an effect.
  // Callers turn on the loading spinner themselves when they trigger a fetch.
  const fetchProducts = useCallback((page: number = 1) =>
    Promise.all([
      adminApi.getProducts({
        search: search || undefined,
        categoryId: categoryFilter || undefined,
        page,
        limit: ITEMS_PER_PAGE,
      }),
      adminApi.getCategories(),
    ])
      .then(([productsData, categoriesData]) => {
        setProducts(productsData.products);
        setTotalPages(productsData.pagination.totalPages);
        setTotalProducts(productsData.pagination.total);
        setCurrentPage(productsData.pagination.page);
        setCategories(categoriesData);
      })
      .catch((error) => console.error('Failed to fetch products:', error))
      .finally(() => setLoading(false)),
  [search, categoryFilter]);

  // Back to page 1 whenever the filters change; the response sets currentPage
  useEffect(() => {
    fetchProducts(1);
  }, [fetchProducts]);

  const handleSearchChange = (value: string) => {
    setLoading(true);
    setSearch(value);
  };

  const handleCategoryFilterChange = (value: string) => {
    setLoading(true);
    setCategoryFilter(value);
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setLoading(true);
    fetchProducts(page);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this product?')) return;

    try {
      await adminApi.deleteProduct(id);
      setProducts(products.filter(p => p.id !== id));
      // Refresh current page if it becomes empty
      if (products.length === 1 && currentPage > 1) {
        setLoading(true);
        fetchProducts(currentPage - 1);
      }
    } catch (error) {
      console.error('Failed to delete product:', error);
      alert('Failed to delete product');
    }
  };

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      }
    }
    return pages;
  };

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Products</h1>
          <p className="page-subtitle">Prices, photos and stock of everything you sell</p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <Link to="/products/import" className="btn-secondary">
            <ArrowUpTrayIcon className="w-5 h-5" />
            Bulk upload
          </Link>
          <Link to="/products/new" className="btn-primary">
            <PlusIcon className="w-5 h-5" />
            Add product
          </Link>
        </div>
      </div>

      <div className="card mb-6 p-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by product name or brand"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => handleCategoryFilterChange(e.target.value)}
            className="input-field md:w-72"
          >
            <option value="">All categories</option>
            {/* Grouped under the four headings, in the shop's order */}
            {categories.filter((cat) => !cat.parentId && cat.id !== 'all').map((main) => (
              <optgroup key={main.id} label={main.name}>
                {categories.filter((cat) => cat.parentId === main.id).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {cat.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-8 h-8 border-4 border-[#173B2B] border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-gray-500">No products found</p>
            <Link to="/products/new" className="text-[#173B2B] hover:underline mt-2 inline-block">
              Add your first product
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Product</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Category</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Price</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Stock</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500">Rating</th>
                    <th className="text-right py-3 px-4 font-medium text-gray-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {/* The product's photo once it has one; its emoji on its colour until then */}
                          {product.imageUrl || product.images?.[0]?.imageUrl ? (
                            <img
                              src={product.imageUrl || product.images?.[0]?.imageUrl}
                              alt=""
                              className="w-11 h-11 rounded-xl object-cover ring-1 ring-gray-200"
                            />
                          ) : (
                            <div
                              className="w-11 h-11 rounded-xl flex items-center justify-center text-xl"
                              style={{ backgroundColor: product.color || '#f3f4f6' }}
                            >
                              {product.emoji || '📦'}
                            </div>
                          )}
                          <div>
                            <Link to={`/products/${product.id}/edit`} className="font-semibold text-gray-900 hover:text-[#1B7F3A]">{product.name}</Link>
                            <p className="text-sm text-gray-500">{[product.brand, product.unit].filter(Boolean).join(' · ')}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        {categories.find(c => c.id === product.categoryId)?.name || product.categoryId}
                      </td>
                      <td className="py-3 px-4">
                        {/* Price is the original price; the app charges it minus the discount */}
                        {product.discount ? (
                          <div>
                            <span className="font-medium text-gray-900">₹{sellingPrice(product)}</span>
                            <span className="ml-2 text-xs text-gray-400 line-through">₹{Number(product.price)}</span>
                            <span className="ml-2 text-xs font-medium text-green-700">{product.discount}% off</span>
                          </div>
                        ) : (
                          <span className="font-medium text-gray-900">₹{Number(product.price)}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {/* 0 means stock was never entered (the app still sells it), so it isn't shown as a red warning */}
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            (product.stock || 0) === 0
                              ? 'bg-gray-100 text-gray-500'
                              : (product.stock || 0) < 10
                              ? 'bg-orange-50 text-orange-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {(product.stock || 0) === 0 ? 'Not set' : `${product.stock} left`}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-600">★ {product.rating || 0}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/products/${product.id}/edit`}
                            className="btn-secondary h-9 px-3"
                          >
                            <PencilIcon className="w-4 h-4" />
                            Edit
                          </Link>
                          <button
                            onClick={() => handleDelete(product.id)}
                            title="Delete product"
                            aria-label={`Delete ${product.name}`}
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-6 border-t border-gray-200">
                <p className="text-sm text-gray-500">
                  Showing {(currentPage - 1) * ITEMS_PER_PAGE + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalProducts)} of {totalProducts} products
                </p>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronLeftIcon className="w-5 h-5" />
                  </button>

                  {getPageNumbers().map((page, idx) => (
                    typeof page === 'number' ? (
                      <button
                        key={idx}
                        onClick={() => handlePageChange(page)}
                        className={`w-10 h-10 rounded-lg font-medium transition-colors ${
                          currentPage === page
                            ? 'bg-[#173B2B] text-white'
                            : 'hover:bg-gray-100 text-gray-700'
                        }`}
                      >
                        {page}
                      </button>
                    ) : (
                      <span key={idx} className="px-2 text-gray-400">...</span>
                    )
                  ))}

                  <button
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className="p-2 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ChevronRightIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
