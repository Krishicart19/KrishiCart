import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon, ArrowDownTrayIcon, ArrowUpTrayIcon, CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Category, ImportSummary } from '../api/adminApi';
import { downloadCsv, productsCsv, readSheet, templateCsv } from '../catalog/productSheet';
import type { SheetRow } from '../catalog/productSheet';
import { specsFor } from '../catalog/specTemplates';

// Bulk upload: download the template (or all products), fill it in Excel, choose the file, check, then save.
// Nothing is saved until "Save" is pressed after the check
export function ImportProducts() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [templateCategory, setTemplateCategory] = useState('');
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<string[]>([]);
  const [check, setCheck] = useState<ImportSummary | null>(null);
  const [saved, setSaved] = useState<ImportSummary | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.getCategories().then(setCategories).catch(() => setError('Could not load categories'));
  }, []);

  const mains = categories.filter((cat) => !cat.parentId && cat.id !== 'all');
  const subsOf = (mainId: string) => categories.filter((cat) => cat.parentId === mainId);
  const subcategories = categories.filter((cat) => cat.parentId);

  const downloadTemplate = () => {
    const ids = templateCategory ? [templateCategory] : subcategories.map((cat) => cat.id);
    const name = categories.find((cat) => cat.id === templateCategory)?.name;
    downloadCsv(`krishicart-products-${name ? name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'template'}.csv`, templateCsv(ids));
  };

  const downloadAll = async () => {
    setBusy('download');
    setError('');
    try {
      const products = await adminApi.getAllProducts();
      downloadCsv(`krishicart-all-products-${new Date().toISOString().slice(0, 10)}.csv`, productsCsv(products, categories));
    } catch {
      setError('Could not download the products');
    } finally {
      setBusy('');
    }
  };

  const chooseFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setCheck(null);
    setSaved(null);
    setRows([]);
    setFileName(file.name);

    if (/\.(xlsx|xls)$/i.test(file.name)) {
      setError('This is an Excel file. In Excel choose File → Save As → "CSV UTF-8 (Comma delimited)", then choose that CSV file here.');
      return;
    }
    const sheet = readSheet(await file.text());
    if (sheet.error) {
      setError(sheet.error);
      return;
    }
    if (!sheet.rows.length) {
      setError('The sheet has headings but no products under them');
      return;
    }
    setRows(sheet.rows);
    setIgnoredColumns(sheet.ignoredColumns);
    setBusy('check');
    try {
      setCheck(await adminApi.importProducts(sheet.rows, true));
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not check the sheet');
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    setBusy('save');
    setError('');
    try {
      const result = await adminApi.importProducts(rows, false);
      setSaved(result);
      setCheck(null);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Could not save the products');
    } finally {
      setBusy('');
    }
  };

  const toSave = check ? check.created + check.updated : 0;

  return (
    <div>
      <div className="mb-6">
        <Link to="/products" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-700 mb-4">
          <ArrowLeftIcon className="w-4 h-4" />
          Back to Products
        </Link>
        <h1 className="page-title">Bulk upload products</h1>
        <p className="page-subtitle">Add or update many products at once from an Excel sheet</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 max-w-5xl">
        <div className="card">
          <h2 className="font-semibold text-gray-900 mb-1">1. Get the sheet</h2>
          <p className="text-sm text-gray-500 mb-4">
            The template has the right columns, plus "Spec:" columns with the details worth listing for that kind of product.
          </p>
          <label className="block text-sm font-medium text-gray-700 mb-1">Template for</label>
          <select value={templateCategory} onChange={(e) => setTemplateCategory(e.target.value)} className="input-field mb-2">
            <option value="">All categories (every Spec column)</option>
            {mains.map((main) => (
              <optgroup key={main.id} label={main.name}>
                {subsOf(main.id).map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
          {templateCategory && (
            <p className="text-xs text-gray-500 mb-3">Spec columns: {specsFor(templateCategory).join(', ')}</p>
          )}
          <div className="flex flex-wrap gap-2 mt-2">
            <button type="button" onClick={downloadTemplate} className="btn-primary">
              <ArrowDownTrayIcon className="w-5 h-5" />
              Download template
            </button>
            <button type="button" onClick={downloadAll} disabled={busy === 'download'} className="btn-secondary">
              <ArrowDownTrayIcon className="w-5 h-5" />
              {busy === 'download' ? 'Preparing…' : 'Download all products'}
            </button>
          </div>
          <p className="text-xs text-gray-500 mt-3">
            "Download all products" gives your current list in the same layout: change prices or stock in Excel and upload it again.
          </p>
        </div>

        <div className="card">
          <h2 className="font-semibold text-gray-900 mb-1">2. Upload the filled sheet</h2>
          <p className="text-sm text-gray-500 mb-4">
            In Excel, save it with File → Save As → <b>CSV UTF-8</b>. Each file is checked first; nothing is saved until you press Save.
          </p>
          <input ref={fileInput} type="file" accept=".csv,text/csv,.xlsx,.xls" onChange={chooseFile} className="hidden" />
          <button type="button" onClick={() => fileInput.current?.click()} disabled={busy === 'check' || busy === 'save'} className="btn-primary">
            <ArrowUpTrayIcon className="w-5 h-5" />
            {busy === 'check' ? 'Checking…' : 'Choose CSV file'}
          </button>
          {fileName && <p className="text-sm text-gray-600 mt-3">File: {fileName} {rows.length > 0 && `(${rows.length} rows)`}</p>}
        </div>
      </div>

      <details className="card max-w-5xl mt-6">
        <summary className="font-semibold text-gray-900 cursor-pointer">How to fill in the sheet</summary>
        <ul className="text-sm text-gray-600 mt-3 space-y-1.5 list-disc pl-5">
          <li><b>Name, Category, Price</b> are needed for a new product. Category is the subcategory name as in the app, e.g. "Cement &amp; Work Tools".</li>
          <li><b>Product ID</b> can be left empty: it is made from the name. A row whose ID (or name) already exists <b>updates</b> that product, and empty cells keep what it has.</li>
          <li><b>Price</b> is the full price before discount, including GST. <b>Discount %</b> is 0 to 90.</li>
          <li><b>Photo link</b> is an https:// link to a photo you have the right to use: your own photos, or ones the brand or your supplier gave you. You can also add photos later on the product's Edit page.</li>
          <li><b>Variants</b> look like <code>Size: 1 kg | 5 kg; Colour: White | Grey</code>.</li>
          <li><b>Spec: …</b> columns become the Specifications table in the app. Add your own, e.g. a column headed <code>Spec: Thickness</code>. Empty cells are left out.</li>
          <li>Write descriptions in your own words; don't copy them from other shops' websites.</li>
        </ul>
      </details>

      {error && (
        <div className="max-w-5xl mt-6 bg-red-50 text-red-700 p-4 rounded-lg text-sm flex gap-2">
          <ExclamationTriangleIcon className="w-5 h-5 shrink-0" />
          {error}
        </div>
      )}

      {ignoredColumns.length > 0 && (check || saved) && (
        <p className="max-w-5xl mt-4 text-sm text-orange-700">
          These columns were not used: {ignoredColumns.join(', ')}. To make one a specification, head it "Spec: {ignoredColumns[0]}".
        </p>
      )}

      {saved && (
        <div className="card max-w-5xl mt-6 bg-emerald-50 border-emerald-200">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <CheckCircleIcon className="w-6 h-6" />
            Saved: {saved.created} added, {saved.updated} updated{saved.failed ? `, ${saved.failed} rows skipped` : ''}.
          </div>
          <Link to="/products" className="text-sm text-emerald-800 underline mt-2 inline-block">See the products</Link>
        </div>
      )}

      {(check || saved) && (
        <ResultTable summary={(check ?? saved)!} />
      )}

      {check && (
        <div className="max-w-5xl mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={!toSave || busy === 'save'} className="btn-primary">
            {busy === 'save' ? 'Saving…' : `Save ${toSave} product${toSave === 1 ? '' : 's'}`}
          </button>
          <span className="text-sm text-gray-600">
            {check.created} new, {check.updated} to update
            {check.failed > 0 && <>, <b className="text-red-700">{check.failed} with problems will be skipped</b> (fix them in the sheet and upload again)</>}
          </span>
        </div>
      )}
    </div>
  );
}

function ResultTable({ summary }: { summary: ImportSummary }) {
  // Problems first, so they are seen without scrolling
  const ordered = [...summary.results].sort((a, b) => Number(b.action === 'error') - Number(a.action === 'error') || a.row - b.row);
  return (
    <div className="card max-w-5xl mt-6 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 px-3 font-medium text-gray-500">Row</th>
            <th className="text-left py-2 px-3 font-medium text-gray-500">Product</th>
            <th className="text-left py-2 px-3 font-medium text-gray-500">{summary.dryRun ? 'Will be' : 'Result'}</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((result) => (
            <tr key={result.row} className="border-b border-gray-100 align-top">
              <td className="py-2 px-3 text-gray-500">{result.row}</td>
              <td className="py-2 px-3">
                <div className="font-medium text-gray-900">{result.name || '—'}</div>
                {result.id && <div className="text-xs text-gray-400">{result.id}</div>}
              </td>
              <td className="py-2 px-3">
                {result.action === 'error' ? (
                  <ul className="text-red-700 list-disc pl-4">
                    {result.errors.map((problem) => <li key={problem}>{problem}</li>)}
                  </ul>
                ) : (
                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${result.action === 'create' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>
                    {result.action === 'create' ? (summary.dryRun ? 'New product' : 'Added') : (summary.dryRun ? 'Update' : 'Updated')}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
