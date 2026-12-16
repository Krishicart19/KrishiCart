import { useEffect, useState } from 'react';
import {
  ArrowDownIcon, ArrowUpIcon, ArrowsRightLeftIcon, ClipboardDocumentIcon, MapIcon, PlusIcon, TrashIcon, XMarkIcon,
} from '@heroicons/react/24/outline';
import { adminApi } from '../api/adminApi';
import type { Place, RouteKind, RouteStop, RouteView, StopItem } from '../api/adminApi';
import { MapLink, PlaceFinder } from './PlaceFinder';

const rupees = (amount: number) => `₹${Number(amount).toLocaleString('en-IN')}`;
const kmText = (km: number) => `${Number.isInteger(km) ? km : km.toFixed(1)} km`;

type DraftStop = Omit<RouteStop, 'id'> & { id: number | null };

// The route for one trip or shop order: the stops in order with what to load at each (when the materials come from
// different places), then the drop. Admin sends it to the driver on WhatsApp with a Google Maps link
export function RoutePanel({ kind, id, onClose, onFareSuggested }: {
  kind: RouteKind;
  id: number;
  onClose: () => void;
  // Trips only: admin chose to charge the fare for the planned route
  onFareSuggested?: (fare: number) => Promise<void>;
}) {
  const [view, setView] = useState<RouteView | null>(null);
  const [stops, setStops] = useState<DraftStop[]>([]);
  const [drop, setDrop] = useState<{ lat: number; lng: number } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);

  const show = (route: RouteView) => {
    setView(route);
    setStops(route.stops.map((stop) => ({ ...stop, items: stop.items.map((item) => ({ ...item })) })));
    setDrop(null);
    setDirty(false);
  };

  useEffect(() => {
    adminApi.getRoute(kind, id).then(show).catch((err) => setError(err.response?.data?.error || 'Could not load the route'));
    adminApi.getPlaces().then(setPlaces).catch(() => setPlaces([]));
  }, [kind, id]);

  // Closes on Escape
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const run = async (task: () => Promise<RouteView | void>) => {
    setBusy(true);
    setError('');
    try {
      const route = await task();
      if (route) show(route);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const change = (next: DraftStop[]) => {
    setStops(next);
    setDirty(true);
  };
  const changeStop = (index: number, patch: Partial<DraftStop>) => change(stops.map((stop, at) => (at === index ? { ...stop, ...patch } : stop)));
  const changeItem = (stopIndex: number, itemIndex: number, patch: Partial<StopItem>) =>
    changeStop(stopIndex, { items: stops[stopIndex].items.map((item, at) => (at === itemIndex ? { ...item, ...patch } : item)) });
  const move = (index: number, by: number) => {
    const next = [...stops];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    change(next);
  };
  // Moves a material to another stop: where it is picked up from
  const moveItem = (from: number, itemIndex: number, to: number) => {
    const item = stops[from].items[itemIndex];
    change(stops.map((stop, at) => {
      if (at === from) return { ...stop, items: stop.items.filter((_, index) => index !== itemIndex) };
      if (at === to) return { ...stop, items: [...stop.items, item] };
      return stop;
    }));
  };
  const addStop = (stop: Omit<DraftStop, 'id' | 'items'>) => {
    change([...stops, { ...stop, id: null, items: [] }]);
    setAdding(false);
  };

  const plan = () => ({
    stops: stops.map(({ name, address, lat, lng, items }) => ({ name, address, lat, lng, items: items.filter((item) => item.name.trim()) })),
    ...(drop ? { drop } : {}),
  });
  const save = () => run(() => adminApi.saveRoute(kind, id, plan()));
  const shortest = () => run(async () => {
    if (dirty) await adminApi.saveRoute(kind, id, plan());
    return adminApi.shortestRoute(kind, id);
  });

  // Ticks go straight to the server when nothing else is unsaved; otherwise they are saved with the route
  const tick = (stopIndex: number, itemIndex: number, field: 'loaded' | 'delivered', value: boolean) => {
    const stop = stops[stopIndex];
    if (!dirty && stop.id !== null) run(() => adminApi.checkRouteItem(kind, id, { stopId: stop.id!, index: itemIndex, field, value }));
    else changeItem(stopIndex, itemIndex, { [field]: value });
  };

  const copy = async () => {
    if (!view) return;
    await navigator.clipboard.writeText(view.message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const editable = view !== null && !view.finished;
  const dropPinned = drop !== null || (view?.drop.lat !== null && view?.drop.lat !== undefined);
  const items = stops.flatMap((stop) => stop.items);
  const loaded = items.filter((item) => item.loaded).length;
  const delivered = items.filter((item) => item.delivered).length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-2 sm:p-6" onClick={onClose}>
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-t-2xl border-b border-gray-100 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Route · {kind === 'trip' ? 'Trip' : 'Order'} #{id}</h2>
            <p className="text-xs text-gray-500">
              {view?.vehicleName ?? ''}{view?.driver ? ` · ${view.driver.name}, ${view.driver.vehicleNumber}` : ' · no driver yet'}
              {view && !view.planned && ' · suggested stops, not saved yet'}
            </p>
          </div>
          <button className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" onClick={onClose} aria-label="Close"><XMarkIcon className="h-5 w-5" /></button>
        </div>

        {!view ? (
          <div className="p-8 text-center text-sm text-gray-500">{error || 'Loading…'}</div>
        ) : (
          <div className="space-y-4 p-5">
            {view.problems.length > 0 && (
              <div className="rounded-xl border-l-4 border-[#FFD60A] bg-yellow-50 p-3 text-sm text-gray-800">
                {view.problems.map((problem) => <p key={problem}>• {problem}</p>)}
              </div>
            )}

            {stops.map((stop, stopIndex) => (
              <div key={stopIndex} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#173B2B] text-sm font-bold text-white">{stopIndex + 1}</span>
                  <div className="min-w-0 flex-1">
                    {editable ? (
                      <input className="input-field font-semibold" value={stop.name} onChange={(event) => changeStop(stopIndex, { name: event.target.value })} maxLength={100} aria-label="Stop name" />
                    ) : <p className="font-semibold text-gray-900">{stop.name}</p>}
                    <p className="mt-1 text-xs text-gray-500">{stop.address || 'No address'} · <MapLink lat={stop.lat} lng={stop.lng} /></p>
                  </div>
                  {editable && (
                    <div className="flex gap-1">
                      <button className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-30" disabled={stopIndex === 0} onClick={() => move(stopIndex, -1)} aria-label="Move up"><ArrowUpIcon className="h-4 w-4" /></button>
                      <button className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-100 disabled:opacity-30" disabled={stopIndex === stops.length - 1} onClick={() => move(stopIndex, 1)} aria-label="Move down"><ArrowDownIcon className="h-4 w-4" /></button>
                      <button className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" onClick={() => change(stops.filter((_, at) => at !== stopIndex))} aria-label="Remove stop"><TrashIcon className="h-4 w-4" /></button>
                    </div>
                  )}
                </div>

                <div className="mt-3">
                  <div className="mb-1 hidden grid-cols-[1fr_7rem_4.5rem_5.5rem_9.5rem] gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
                    <span>Material to load here</span><span>Quantity</span><span>Loaded</span><span>Handed over</span><span />
                  </div>
                  {stop.items.length === 0 && <p className="px-1 text-xs text-gray-400">Nothing to load here yet.</p>}
                  {stop.items.map((item, itemIndex) => (
                    <div key={itemIndex} className="mb-2 grid grid-cols-2 items-center gap-2 sm:grid-cols-[1fr_7rem_4.5rem_5.5rem_9.5rem]">
                      {editable ? (
                        <>
                          <input className="input-field col-span-2 sm:col-span-1" value={item.name} onChange={(event) => changeItem(stopIndex, itemIndex, { name: event.target.value })} placeholder="e.g. Cement 50 kg" maxLength={120} aria-label="Material" />
                          <input className="input-field" value={item.quantity} onChange={(event) => changeItem(stopIndex, itemIndex, { quantity: event.target.value })} placeholder="e.g. 20 bags" maxLength={40} aria-label="Quantity" />
                        </>
                      ) : (
                        <>
                          <span className="col-span-2 text-sm text-gray-900 sm:col-span-1">{item.name}</span>
                          <span className="text-sm text-gray-600">{item.quantity}</span>
                        </>
                      )}
                      <label className="flex items-center gap-1 text-xs text-gray-600"><input type="checkbox" checked={item.loaded} disabled={busy} onChange={(event) => tick(stopIndex, itemIndex, 'loaded', event.target.checked)} /> <span className="sm:hidden">Loaded</span></label>
                      <label className="flex items-center gap-1 text-xs text-gray-600"><input type="checkbox" checked={item.delivered} disabled={busy} onChange={(event) => tick(stopIndex, itemIndex, 'delivered', event.target.checked)} /> <span className="sm:hidden">Handed over</span></label>
                      {editable && (
                        <div className="flex items-center gap-1">
                          {stops.length > 1 && (
                            <select className="h-9 min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-1 text-xs text-gray-700" value="" onChange={(event) => moveItem(stopIndex, itemIndex, Number(event.target.value))} title="Picked up at another stop" aria-label="Move to another stop">
                              <option value="">Move…</option>
                              {stops.map((other, otherIndex) => otherIndex !== stopIndex && <option key={otherIndex} value={otherIndex}>to {otherIndex + 1}. {other.name}</option>)}
                            </select>
                          )}
                          <button className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" onClick={() => changeStop(stopIndex, { items: stop.items.filter((_, at) => at !== itemIndex) })} aria-label="Remove material"><XMarkIcon className="h-4 w-4" /></button>
                        </div>
                      )}
                    </div>
                  ))}
                  {editable && (
                    <button className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#173B2B] hover:underline" onClick={() => changeStop(stopIndex, { items: [...stop.items, { name: '', quantity: '', loaded: false, delivered: false }] })}>
                      <PlusIcon className="h-4 w-4" /> Add material
                    </button>
                  )}
                </div>
              </div>
            ))}

            {editable && stops.length < 6 && (
              adding ? (
                <div className="space-y-3 rounded-xl border border-dashed border-gray-300 p-4">
                  <p className="text-sm font-semibold text-gray-800">Add a stop</p>
                  {places.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {places.map((place) => (
                        <button key={place.id} className="rounded-full border border-gray-200 px-3 py-1.5 text-sm text-gray-800 hover:border-[#173B2B]" onClick={() => addStop({ name: place.name, address: place.address, lat: place.lat, lng: place.lng })}>
                          {place.isShop ? '🏪 ' : ''}{place.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <PlaceFinder onPick={(found) => addStop({ name: found.name.slice(0, 100), address: found.address || null, lat: found.lat, lng: found.lng })} placeholder="Or find another place" />
                  <button className="text-sm text-gray-500 hover:underline" onClick={() => setAdding(false)}>Cancel</button>
                </div>
              ) : (
                <button className="btn-secondary w-full justify-center" onClick={() => setAdding(true)}><PlusIcon className="h-4 w-4" /> Add a stop (another godown or supplier)</button>
              )
            )}

            <div className="rounded-xl border border-red-100 bg-red-50/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Drop</p>
              <p className="font-semibold text-gray-900">{view.drop.name} · <a className="text-[#173B2B] hover:underline" href={`tel:${view.drop.mobile}`}>{view.drop.mobile}</a></p>
              <p className="text-sm text-gray-600">{view.drop.address}</p>
              {drop ? (
                <p className="mt-1 text-xs text-green-700">Pinned at {drop.lat.toFixed(5)}, {drop.lng.toFixed(5)}. Save the route to keep it.</p>
              ) : view.drop.lat !== null && view.drop.lng !== null ? (
                <MapLink lat={view.drop.lat} lng={view.drop.lng}>Customer's pin on the map</MapLink>
              ) : editable ? (
                <div className="mt-2">
                  <p className="mb-1 text-xs text-gray-600">The customer didn't pin it. Ask them on the call, then find it here:</p>
                  <PlaceFinder onPick={(found) => { setDrop({ lat: found.lat, lng: found.lng }); setDirty(true); }} />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-gray-50 p-4 text-sm">
              <span><span className="text-gray-500">Route:</span> <b>{view.routeKm !== null && !dirty ? kmText(view.routeKm) : '–'}</b></span>
              {view.fare.charged !== null && <span><span className="text-gray-500">Charged:</span> {rupees(view.fare.charged)}</span>}
              {view.fare.forRoute !== null && !dirty && <span><span className="text-gray-500">This route costs:</span> <b>{rupees(view.fare.forRoute)}</b></span>}
              {items.length > 0 && <span><span className="text-gray-500">Checklist:</span> {loaded}/{items.length} loaded · {delivered}/{items.length} handed over</span>}
              {kind === 'trip' && onFareSuggested && editable && !dirty && view.fare.forRoute !== null && view.fare.forRoute !== view.fare.charged && (
                <button className="btn-secondary" disabled={busy} onClick={() => run(async () => { await onFareSuggested(view.fare.forRoute!); return adminApi.getRoute(kind, id); })}>
                  Charge {rupees(view.fare.forRoute)} as final fare
                </button>
              )}
            </div>

            {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-4">
              {editable && stops.length > 1 && (
                <button className="btn-secondary" disabled={busy || !dropPinned} onClick={shortest} title="Puts the stops in the order with the least driving">
                  <ArrowsRightLeftIcon className="h-4 w-4" /> Shortest order
                </button>
              )}
              {editable && dirty && <button className="btn-primary" disabled={busy || stops.length === 0} onClick={save}>{busy ? 'Saving…' : 'Save route'}</button>}
              {!dirty && view.links.map((link, index) => (
                <a key={link} className="btn-secondary" href={link} target="_blank" rel="noreferrer">
                  <MapIcon className="h-4 w-4" /> {view.links.length > 1 ? `Maps part ${index + 1}` : 'Open in Google Maps'}
                </a>
              ))}
              {!dirty && view.links.length > 0 && (
                <button className="btn-secondary" onClick={copy}><ClipboardDocumentIcon className="h-4 w-4" /> {copied ? 'Copied' : 'Copy message'}</button>
              )}
              {!dirty && view.links.length > 0 && (view.whatsapp ? (
                <a className="btn-primary" href={view.whatsapp} target="_blank" rel="noreferrer">Send route to {view.driver!.name} on WhatsApp</a>
              ) : (
                <span className="text-xs text-gray-500">Assign a driver to send them the route</span>
              ))}
            </div>
            {dirty && <p className="text-right text-xs text-gray-500">Save the route to update the distance and the driver's links.</p>}
          </div>
        )}
      </div>
    </div>
  );
}
