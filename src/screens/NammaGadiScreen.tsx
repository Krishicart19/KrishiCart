import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, TextInput } from '../components/Typography';
import { BackButton } from '../components/BackButton';
import { PullToRefresh } from '../components/PullToRefresh';
import { api, Trip, TripStatus, VehicleType } from '../api';
import { useAuth } from '../context/AuthContext';
import { callShop, hasShopPhone } from '../config/support';
import {
  MAX_DISTANCE_KM, MIN_DISTANCE_KM, PICKUP_SLOTS, PickupSlot, dayLabel, fareFor, pickupDays, slotLabel, slotOpen,
} from '../config/nammaGadi';
import { vehicleIcon } from '../components/vehicleIcon';
import { LocationPicker, PinnedPlace } from '../components/LocationPicker';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const DARK = '#1F2430';
const MUTED = '#737985';
const PAGE = '#F5F6F7';
const BORDER = '#E4E7EA';
const YELLOW = '#FFD60A';
const PALE_YELLOW = '#FFF6D1';
const GREEN = '#173B2B';
const PALE_BLUE = '#F0F6FC';
const RED = '#B3261E';


// Tapping one fills in "What are you sending?"
const GOODS_CHOICES = ['Cement bags', 'Pipes & fittings', 'Plywood & boards', 'Tiles', 'Water tank', 'Household items'];

const STATUS: Record<TripStatus, { label: string; icon: IoniconName; background: string; color: string }> = {
  booked: { label: 'Booked', icon: 'receipt-outline', background: PALE_YELLOW, color: DARK },
  assigned: { label: 'Driver assigned', icon: 'person-outline', background: PALE_YELLOW, color: DARK },
  picked_up: { label: 'On the way', icon: 'navigate-outline', background: PALE_YELLOW, color: DARK },
  delivered: { label: 'Delivered', icon: 'checkmark-done', background: '#E7EEFF', color: '#2459D6' },
  cancelled: { label: 'Cancelled', icon: 'close', background: '#FBE9E7', color: RED },
};
const JOURNEY: TripStatus[] = ['booked', 'assigned', 'picked_up', 'delivered'];
const isOpen = (trip: Trip) => trip.status !== 'delivered' && trip.status !== 'cancelled';

const rupees = (amount: number) => `₹${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
const km = (value: number) => `${Number.isInteger(value) ? value : Number(value.toFixed(1))} km`;

type Form = {
  pickupAddress: string;
  dropAddress: string;
  dropContactName: string;
  dropContactMobile: string;
  goodsDescription: string;
  weight: string;
  loadingHelp: boolean;
  vehicleTypeId: string | null;
  // null: as soon as possible
  pickupDate: string | null;
  pickupSlot: PickupSlot | null;
  // Typed only when the pickup and drop are not both pinned on the map
  distance: string;
  pickupPin: PinnedPlace | null;
  dropPin: PinnedPlace | null;
};

// NammaGadi: book a goods vehicle, Porter-style. "Book" is the form; "My trips" follows the bookings
export function NammaGadiScreen({ onBack }: { onBack: () => void }) {
  const { token, user } = useAuth();
  const [view, setView] = useState<'book' | 'trips'>('book');
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [justBooked, setJustBooked] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [vehicleList, tripList] = await Promise.all([api.getVehicleTypes(), token ? api.getMyTrips(token) : Promise.resolve([])]);
      setVehicles(vehicleList);
      setTrips(tripList);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, [token]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openTrips = trips.filter(isOpen).length;

  return (
    <PullToRefresh color={GREEN} refreshing={refreshing} onRefresh={refresh} style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text style={styles.title}>NammaGadi</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.switcher}>
        {(['book', 'trips'] as const).map((key) => (
          <Pressable key={key} onPress={() => setView(key)} style={[styles.switchButton, view === key && styles.switchButtonOn]} accessibilityRole="tab" accessibilityState={{ selected: view === key }}>
            <Text style={[styles.switchText, view === key && styles.switchTextOn]}>{key === 'book' ? 'Book a vehicle' : 'My trips'}</Text>
            {key === 'trips' && openTrips > 0 && (
              <View style={styles.switchBadge}><Text style={styles.switchBadgeText}>{openTrips}</Text></View>
            )}
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={GREEN} style={{ marginTop: 50 }} />
      ) : loadError && vehicles.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="cloud-offline-outline" size={44} color={MUTED} />
          <Text style={styles.emptyTitle}>Couldn't load NammaGadi</Text>
          <Pressable onPress={refresh} style={styles.yellowButton}><Text style={styles.yellowButtonText}>Try again</Text></Pressable>
        </View>
      ) : view === 'book' ? (
        <BookingForm
          vehicles={vehicles}
          savedAddress={user?.address ?? ''}
          token={token}
          openTrips={openTrips}
          onBooked={(trip) => {
            setTrips((current) => [trip, ...current]);
            setJustBooked(trip.id);
            setView('trips');
          }}
        />
      ) : (
        <TripList
          trips={trips}
          justBooked={justBooked}
          token={token}
          onChanged={(changed) => setTrips((current) => current.map((trip) => (trip.id === changed.id ? changed : trip)))}
          onBook={() => setView('book')}
        />
      )}
    </PullToRefresh>
  );
}

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.stepDot}><Text style={styles.stepText}>{step}</Text></View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function Field({ label, hint, ...props }: { label: string; hint?: string } & ComponentProps<typeof TextInput>) {
  return (
    <View style={{ marginTop: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor="#A0A6AE" style={[styles.input, props.multiline && styles.inputMultiline]} {...props} />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function Chip({ label, sublabel, selected, disabled, onPress }: { label: string; sublabel?: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.chip, selected && styles.chipOn, disabled && styles.chipDisabled]}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
      {sublabel ? <Text style={[styles.chipSub, selected && styles.chipTextOn]}>{sublabel}</Text> : null}
    </Pressable>
  );
}

function BookingForm({ vehicles, savedAddress, token, openTrips, onBooked }: {
  vehicles: VehicleType[]; savedAddress: string; token: string | null; openTrips: number; onBooked: (trip: Trip) => void;
}) {
  const [form, setForm] = useState<Form>({
    pickupAddress: savedAddress,
    dropAddress: '',
    dropContactName: '',
    dropContactMobile: '',
    goodsDescription: '',
    weight: '',
    loadingHelp: false,
    vehicleTypeId: null,
    pickupDate: null,
    pickupSlot: null,
    distance: '',
    pickupPin: null,
    dropPin: null,
  });
  // Both ends pinned: the road distance from the server, which is also what the booking is charged by
  const [road, setRoad] = useState<{ km: number; source: 'road' | 'straight' } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const pinned = form.pickupPin !== null && form.dropPin !== null;

  useEffect(() => {
    setRoad(null);
    setQuoteError('');
    if (!token || !form.pickupPin || !form.dropPin) return;
    let current = true;
    setQuoting(true);
    api.quoteTrip(token, form.pickupPin, form.dropPin)
      .then((quote) => { if (current) setRoad({ km: quote.distanceKm, source: quote.source === 'straight' ? 'straight' : 'road' }); })
      .catch((err) => { if (current) setQuoteError(err instanceof Error ? err.message : 'Could not work out the distance'); })
      .finally(() => { if (current) setQuoting(false); });
    return () => { current = false; };
  }, [token, form.pickupPin, form.dropPin]);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  const days = useMemo(() => pickupDays(), []);
  const weight = Number(form.weight);
  const hasWeight = form.weight.trim() !== '' && Number.isFinite(weight) && weight > 0;
  const fits = (vehicle: VehicleType) => !hasWeight || vehicle.maxWeightKg <= 0 || weight <= vehicle.maxWeightKg;
  // The smallest vehicle that carries the weight, shown as "Best fit"
  const bestFit = hasWeight ? vehicles.find(fits) : undefined;
  const vehicle = vehicles.find((item) => item.id === form.vehicleTypeId) ?? null;
  const typed = Number(form.distance);
  const typedOk = form.distance.trim() !== '' && Number.isFinite(typed) && typed >= MIN_DISTANCE_KM && typed <= MAX_DISTANCE_KM;
  const distance = pinned ? road?.km ?? 0 : typed;
  const distanceOk = pinned ? road !== null : typedOk;
  const fare = vehicle && distanceOk ? fareFor(vehicle, distance) : null;

  // When the weight changes, a vehicle that is now too small is swapped for the best fit
  useEffect(() => {
    if (vehicle && !fits(vehicle)) set('vehicleTypeId', bestFit?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.weight]);

  const changeDistance = (step: number) => {
    const current = typedOk ? typed : 0;
    const next = Math.min(MAX_DISTANCE_KM, Math.max(1, Math.round(current) + step));
    set('distance', String(next));
  };

  // What still needs filling in, in the order it appears; the first one is shown on the button
  const missing = [
    !form.pickupAddress.trim() && 'Add the pickup address',
    !form.dropAddress.trim() && 'Add the drop address',
    !form.goodsDescription.trim() && 'Say what you are sending',
    !vehicle && 'Choose a vehicle',
    form.pickupDate && !form.pickupSlot && 'Choose a pickup time',
    pinned && quoting && 'Working out the distance…',
    pinned && !quoting && !road && 'Check the pins on the map',
    !pinned && !distanceOk && 'Pin both places or enter the km',
  ].filter(Boolean) as string[];

  const submit = async () => {
    if (!token || !vehicle || missing.length > 0) return;
    setBooking(true);
    setError('');
    try {
      const trip = await api.bookTrip(token, {
        vehicleTypeId: vehicle.id,
        pickupAddress: form.pickupAddress,
        dropAddress: form.dropAddress,
        dropContactName: form.dropContactName || undefined,
        dropContactMobile: form.dropContactMobile || undefined,
        goodsDescription: form.goodsDescription,
        approxWeightKg: hasWeight ? Math.round(weight) : undefined,
        loadingHelp: form.loadingHelp,
        pickupDate: form.pickupDate ?? undefined,
        pickupSlot: form.pickupSlot ?? undefined,
        ...(pinned
          ? { pickupLat: form.pickupPin!.lat, pickupLng: form.pickupPin!.lng, dropLat: form.dropPin!.lat, dropLng: form.dropPin!.lng }
          : { distanceKm: typed, ...(form.pickupPin ? { pickupLat: form.pickupPin.lat, pickupLng: form.pickupPin.lng } : {}), ...(form.dropPin ? { dropLat: form.dropPin.lat, dropLng: form.dropPin.lng } : {}) }),
      });
      onBooked(trip);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not book the vehicle');
    } finally {
      setBooking(false);
    }
  };

  return (
    <View>
      <View style={styles.hero}>
        <View style={styles.heroIcon}><MaterialCommunityIcons name="truck-fast-outline" size={30} color={GREEN} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTitle}>A vehicle for your goods</Text>
          <Text style={styles.heroText}>Tell us what to move and where. Pick the vehicle that fits the load.</Text>
        </View>
      </View>

      <Section step={1} title="Pickup and drop">
        <Field label="Pickup address" value={form.pickupAddress} onChangeText={(value) => set('pickupAddress', value)} placeholder="House / shop, street, area, town" multiline />
        <LocationPicker title="Pickup" value={form.pickupPin} token={token} onChange={(pin) => set('pickupPin', pin)} onFound={(place) => { if (!form.pickupAddress.trim()) set('pickupAddress', place.address); }} />
        <Field label="Drop address" value={form.dropAddress} onChangeText={(value) => set('dropAddress', value)} placeholder="Where the goods should go" multiline />
        <LocationPicker title="Drop" value={form.dropPin} token={token} onChange={(pin) => set('dropPin', pin)} onFound={(place) => { if (!form.dropAddress.trim()) set('dropAddress', place.address); }} />
        {!pinned && <Text style={styles.hint}>Pin both places and we work out the road distance and fare for you.</Text>}
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Field label="Receiver name (optional)" value={form.dropContactName} onChangeText={(value) => set('dropContactName', value)} placeholder="Name" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Receiver mobile" value={form.dropContactMobile} onChangeText={(value) => set('dropContactMobile', value.replace(/[^\d+ ]/g, ''))} placeholder="10 digits" keyboardType="phone-pad" maxLength={14} />
          </View>
        </View>
      </Section>

      <Section step={2} title="What are you sending?">
        <View style={styles.chipWrap}>
          {GOODS_CHOICES.map((choice) => (
            <Chip key={choice} label={choice} selected={form.goodsDescription === choice} onPress={() => set('goodsDescription', choice)} />
          ))}
        </View>
        <Field label="Goods" value={form.goodsDescription} onChangeText={(value) => set('goodsDescription', value)} placeholder="e.g. 20 bags of cement" />
        <Field
          label="Approximate weight in kg (optional)"
          value={form.weight}
          onChangeText={(value) => set('weight', value.replace(/[^\d]/g, ''))}
          placeholder="e.g. 500"
          keyboardType="number-pad"
          maxLength={6}
          hint="Helps pick a vehicle that can carry it. A cement bag is 50 kg."
        />
        <Pressable onPress={() => set('loadingHelp', !form.loadingHelp)} style={styles.toggleRow} accessibilityRole="checkbox" accessibilityState={{ checked: form.loadingHelp }}>
          <Ionicons name={form.loadingHelp ? 'checkbox' : 'square-outline'} size={24} color={form.loadingHelp ? GREEN : MUTED} />
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>I need help loading and unloading</Text>
            <Text style={styles.hint}>The shop will tell you the extra charge on the call.</Text>
          </View>
        </Pressable>
      </Section>

      <Section step={3} title="Choose a vehicle">
        {vehicles.length === 0 ? (
          <Text style={styles.hint}>No vehicles are available right now. Please call the shop.</Text>
        ) : vehicles.map((item) => {
          const selected = item.id === form.vehicleTypeId;
          const usable = fits(item);
          return (
            <Pressable
              key={item.id}
              onPress={() => set('vehicleTypeId', item.id)}
              disabled={!usable}
              style={[styles.vehicleCard, selected && styles.vehicleCardOn, !usable && styles.vehicleCardOff]}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: !usable }}
            >
              <View style={styles.vehicleIcon}><MaterialCommunityIcons name={vehicleIcon(item.id)} size={28} color={GREEN} /></View>
              <View style={{ flex: 1 }}>
                <View style={styles.vehicleNameRow}>
                  <Text style={styles.vehicleName}>{item.name}</Text>
                  {bestFit?.id === item.id && <View style={styles.bestFit}><Text style={styles.bestFitText}>Best fit</Text></View>}
                </View>
                {item.capacity ? <Text style={styles.vehicleSmall}>{item.capacity}</Text> : null}
                <Text style={styles.vehicleSmall}>
                  {usable ? `${rupees(item.baseFare)} for ${km(item.baseKm)}, then ${rupees(item.perKmRate)}/km` : `Too small for ${Math.round(weight)} kg`}
                </Text>
              </View>
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? GREEN : '#B8BEC5'} />
            </Pressable>
          );
        })}
      </Section>

      <Section step={4} title="When should we pick up?">
        <View style={styles.chipWrap}>
          <Chip label="As soon as possible" selected={form.pickupDate === null} onPress={() => setForm((current) => ({ ...current, pickupDate: null, pickupSlot: null }))} />
        </View>
        <Text style={[styles.label, { marginTop: 12 }]}>Or choose a day</Text>
        <View style={styles.chipWrap}>
          {days.map((day) => (
            <Chip
              key={day.date}
              label={day.label}
              sublabel={day.sublabel}
              selected={form.pickupDate === day.date}
              disabled={PICKUP_SLOTS.every((slot) => !slotOpen(slot, day.date))}
              onPress={() => setForm((current) => ({
                ...current,
                pickupDate: day.date,
                // Keeps the time if it is still open on the new day
                pickupSlot: current.pickupSlot && slotOpen(PICKUP_SLOTS.find((slot) => slot.key === current.pickupSlot)!, day.date) ? current.pickupSlot : null,
              }))}
            />
          ))}
        </View>
        {form.pickupDate && (
          <>
            <Text style={[styles.label, { marginTop: 12 }]}>Time</Text>
            <View style={styles.chipWrap}>
              {PICKUP_SLOTS.map((slot) => (
                <Chip key={slot.key} label={slot.label} selected={form.pickupSlot === slot.key} disabled={!slotOpen(slot, form.pickupDate!)} onPress={() => set('pickupSlot', slot.key)} />
              ))}
            </View>
          </>
        )}
      </Section>

      <Section step={5} title="How far is it?">
        {pinned ? (
          <View style={styles.roadBox}>
            {quoting ? <ActivityIndicator color={GREEN} /> : <MaterialCommunityIcons name="map-marker-distance" size={26} color={GREEN} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.roadKm}>{road ? km(road.km) : quoting ? 'Working it out…' : '–'}</Text>
              <Text style={styles.hint}>
                {quoteError || (road?.source === 'straight'
                  ? 'Estimated from the map (the road map is busy). The shop checks it on the call.'
                  : 'Road distance from the pickup pin to the drop pin.')}
              </Text>
            </View>
          </View>
        ) : (<>
        <View style={styles.distanceRow}>
          <Pressable onPress={() => changeDistance(-1)} style={styles.stepButton} accessibilityLabel="1 km less"><Ionicons name="remove" size={22} color={DARK} /></Pressable>
          <View style={styles.distanceBox}>
            <TextInput
              value={form.distance}
              onChangeText={(value) => set('distance', value.replace(/[^\d.]/g, ''))}
              placeholder="0"
              placeholderTextColor="#A0A6AE"
              keyboardType="decimal-pad"
              maxLength={5}
              style={styles.distanceInput}
              accessibilityLabel="Distance in km"
            />
            <Text style={styles.distanceUnit}>km</Text>
          </View>
          <Pressable onPress={() => changeDistance(1)} style={styles.stepButton} accessibilityLabel="1 km more"><Ionicons name="add" size={22} color={DARK} /></Pressable>
        </View>
        <Text style={[styles.hint, { textAlign: 'center' }]}>Road distance from pickup to drop, roughly. Or pin both places above and we work it out. The shop confirms the final fare on the call.</Text>
        </>)}
      </Section>

      <View style={styles.summary}>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryLabel}>Estimated fare</Text>
          <Text style={styles.summaryFare}>{fare !== null ? rupees(fare) : '–'}</Text>
          <Text style={styles.summarySmall}>
            {vehicle && distanceOk ? `${vehicle.name} · ${km(distance)}` : 'Choose a vehicle and distance'}
          </Text>
        </View>
        <MaterialCommunityIcons name={vehicle ? vehicleIcon(vehicle.id) : 'truck-outline'} size={40} color={DARK} />
      </View>
      <Text style={styles.payNote}>Pay the driver in cash or UPI after delivery.</Text>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {openTrips >= 3 && <Text style={styles.error}>You have 3 trips on the way. You can book again once one finishes.</Text>}

      <Pressable
        onPress={submit}
        disabled={booking || missing.length > 0 || openTrips >= 3}
        style={[styles.bookButton, (missing.length > 0 || openTrips >= 3) && styles.bookButtonOff]}
        accessibilityRole="button"
      >
        {booking ? <ActivityIndicator color={DARK} /> : (
          <Text style={styles.bookButtonText}>{missing.length > 0 ? missing[0] : `Book ${vehicle!.name}${fare !== null ? ` · ${rupees(fare)}` : ''}`}</Text>
        )}
      </Pressable>
    </View>
  );
}

function TripList({ trips, justBooked, token, onChanged, onBook }: {
  trips: Trip[]; justBooked: number | null; token: string | null; onChanged: (trip: Trip) => void; onBook: () => void;
}) {
  if (trips.length === 0) {
    return (
      <View style={styles.emptyState}>
        <MaterialCommunityIcons name="truck-outline" size={52} color={MUTED} />
        <Text style={styles.emptyTitle}>No trips yet</Text>
        <Text style={styles.emptyText}>Book a vehicle and follow it here.</Text>
        <Pressable onPress={onBook} style={styles.yellowButton}><Text style={styles.yellowButtonText}>Book a vehicle</Text></Pressable>
      </View>
    );
  }
  return (
    <View>
      {justBooked !== null && (
        <View style={styles.bookedNotice}>
          <Ionicons name="checkmark-circle" size={24} color={GREEN} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bookedTitle}>Booked! Trip #{justBooked}</Text>
            <Text style={styles.bookedText}>The shop will assign a driver and call you to confirm.</Text>
          </View>
        </View>
      )}
      {trips.map((trip) => <TripCard key={trip.id} trip={trip} token={token} onChanged={onChanged} />)}
    </View>
  );
}

function TripCard({ trip, token, onChanged }: { trip: Trip; token: string | null; onChanged: (trip: Trip) => void }) {
  // Cancelling takes two taps, so it can't happen by accident
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const status = STATUS[trip.status];
  const step = JOURNEY.indexOf(trip.status);
  const canCancel = trip.status === 'booked' || trip.status === 'assigned';

  const cancel = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    if (!token) return;
    setCancelling(true);
    setError('');
    try {
      onChanged(await api.cancelTrip(token, trip.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel');
    } finally {
      setCancelling(false);
      setConfirming(false);
    }
  };

  return (
    <View style={styles.tripCard}>
      <View style={styles.tripTop}>
        <View style={styles.vehicleIcon}><MaterialCommunityIcons name={vehicleIcon(trip.vehicleTypeId)} size={26} color={GREEN} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.vehicleName}>{trip.vehicleName} · #{trip.id}</Text>
          <Text style={styles.vehicleSmall}>
            {trip.pickupDate ? `${dayLabel(trip.pickupDate)}, ${slotLabel(trip.pickupSlot)}` : 'As soon as possible'}
          </Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: status.background }]}>
          <Ionicons name={status.icon} size={13} color={status.color} />
          <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>

      {step >= 0 && (
        <View style={styles.journey}>
          {JOURNEY.map((item, index) => (
            <View key={item} style={[styles.journeyBar, index <= step && styles.journeyBarOn]} />
          ))}
        </View>
      )}

      <View style={styles.route}>
        <View style={styles.routeLine}>
          <View style={[styles.routeDot, { backgroundColor: GREEN }]} />
          <View style={styles.routeStem} />
          <View style={[styles.routeDot, { backgroundColor: RED }]} />
        </View>
        <View style={{ flex: 1, gap: 10 }}>
          <Text style={styles.routeText} numberOfLines={2}>{trip.pickupAddress}</Text>
          <Text style={styles.routeText} numberOfLines={2}>{trip.dropAddress}</Text>
        </View>
      </View>

      <Text style={styles.vehicleSmall}>
        {trip.goodsDescription}{trip.approxWeightKg ? ` · ${trip.approxWeightKg} kg` : ''}{trip.loadingHelp ? ' · loading help' : ''} · {km(trip.distanceKm)}
      </Text>

      {trip.driver && (
        <View style={styles.driverBox}>
          <View style={styles.driverAvatar}><Text style={styles.driverInitial}>{trip.driver.name.charAt(0).toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.driverName}>{trip.driver.name}</Text>
            <Text style={styles.vehicleSmall}>{trip.driver.vehicleNumber}</Text>
          </View>
          <Pressable onPress={() => Linking.openURL(`tel:+91${trip.driver!.mobile}`).catch(() => {})} style={styles.callButton} accessibilityRole="button" accessibilityLabel={`Call ${trip.driver.name}`}>
            <Ionicons name="call" size={16} color={DARK} />
            <Text style={styles.callText}>Call</Text>
          </Pressable>
        </View>
      )}

      {trip.adminNote ? (
        <View style={styles.noteBox}>
          <Ionicons name="chatbubble-ellipses-outline" size={16} color={DARK} />
          <Text style={styles.noteText}>{trip.adminNote}</Text>
        </View>
      ) : null}

      <View style={styles.tripBottom}>
        <View>
          <Text style={styles.summaryLabel}>{trip.finalFare !== null ? 'Fare' : 'Estimated fare'}</Text>
          <Text style={styles.tripFare}>{rupees(trip.fare)}</Text>
        </View>
        {canCancel ? (
          <Pressable onPress={cancel} disabled={cancelling} style={[styles.cancelButton, confirming && styles.cancelButtonConfirm]} accessibilityRole="button">
            <Text style={[styles.cancelText, confirming && { color: '#FFFFFF' }]}>{cancelling ? 'Cancelling...' : confirming ? 'Tap again to cancel' : 'Cancel trip'}</Text>
          </Pressable>
        ) : trip.status === 'picked_up' && hasShopPhone ? (
          <Pressable onPress={callShop} style={styles.callButton} accessibilityRole="button">
            <Ionicons name="call-outline" size={16} color={DARK} />
            <Text style={styles.callText}>Call shop</Text>
          </Pressable>
        ) : trip.status === 'cancelled' ? (
          <Text style={styles.vehicleSmall}>{trip.cancelledBy === 'shop' ? 'Cancelled by the shop' : 'You cancelled'}</Text>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  roadBox: { alignItems: 'center', backgroundColor: '#EEF6F1', borderRadius: 12, flexDirection: 'row', gap: 12, padding: 14 },
  roadKm: { color: DARK, fontSize: 22, fontWeight: '800' },
  page: { backgroundColor: PAGE, flex: 1 },
  content: { paddingBottom: 158, paddingHorizontal: 12, paddingTop: 18 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 },
  title: { color: DARK, fontSize: 21, fontWeight: '700' },

  switcher: { backgroundColor: '#E9ECEF', borderRadius: 14, flexDirection: 'row', marginBottom: 16, padding: 4 },
  switchButton: { alignItems: 'center', borderRadius: 11, flex: 1, flexDirection: 'row', gap: 6, justifyContent: 'center', paddingVertical: 10 },
  switchButtonOn: { backgroundColor: '#FFFFFF', boxShadow: '0px 1px 3px rgba(0,0,0,0.12)' },
  switchText: { color: MUTED, fontSize: 14, fontWeight: '600' },
  switchTextOn: { color: DARK, fontWeight: '700' },
  switchBadge: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 999, minWidth: 20, paddingHorizontal: 6 },
  switchBadgeText: { color: DARK, fontSize: 12, fontWeight: '800' },

  hero: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 20, flexDirection: 'row', gap: 14, marginBottom: 14, padding: 16 },
  heroIcon: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, height: 54, justifyContent: 'center', width: 54 },
  heroTitle: { color: DARK, fontSize: 17, fontWeight: '800' },
  heroText: { color: 'rgba(31, 36, 48, 0.8)', fontSize: 13, lineHeight: 19, marginTop: 3 },

  section: { backgroundColor: '#FFFFFF', borderRadius: 18, marginBottom: 12, padding: 14 },
  sectionHead: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  stepDot: { alignItems: 'center', backgroundColor: DARK, borderRadius: 999, height: 24, justifyContent: 'center', width: 24 },
  stepText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  sectionTitle: { color: DARK, fontSize: 16, fontWeight: '700' },

  label: { color: DARK, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: { backgroundColor: '#FAFBFC', borderColor: BORDER, borderRadius: 12, borderWidth: 1, color: DARK, fontSize: 15, paddingHorizontal: 12, paddingVertical: 11 },
  inputMultiline: { minHeight: 64, textAlignVertical: 'top' },
  hint: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 5 },
  row: { flexDirection: 'row', gap: 10 },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: BORDER, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: DARK, borderColor: DARK },
  chipDisabled: { opacity: 0.4 },
  chipText: { color: DARK, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  chipSub: { color: MUTED, fontSize: 11, marginTop: 1 },

  toggleRow: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, marginTop: 14 },
  toggleTitle: { color: DARK, fontSize: 14, fontWeight: '600' },

  vehicleCard: { alignItems: 'center', borderColor: BORDER, borderRadius: 14, borderWidth: 1.5, flexDirection: 'row', gap: 12, marginTop: 10, padding: 12 },
  vehicleCardOn: { backgroundColor: '#FFFBEA', borderColor: GREEN },
  vehicleCardOff: { opacity: 0.45 },
  vehicleIcon: { alignItems: 'center', backgroundColor: PALE_BLUE, borderRadius: 12, height: 48, justifyContent: 'center', width: 48 },
  vehicleNameRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  vehicleName: { color: DARK, fontSize: 15, fontWeight: '700' },
  vehicleSmall: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 2 },
  bestFit: { backgroundColor: '#E3F2E8', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  bestFitText: { color: GREEN, fontSize: 11, fontWeight: '700' },

  distanceRow: { alignItems: 'center', flexDirection: 'row', gap: 12, justifyContent: 'center', marginTop: 12 },
  stepButton: { alignItems: 'center', backgroundColor: '#F0F2F3', borderRadius: 999, height: 44, justifyContent: 'center', width: 44 },
  distanceBox: { alignItems: 'baseline', borderBottomColor: DARK, borderBottomWidth: 2, flexDirection: 'row', gap: 4, paddingHorizontal: 6 },
  distanceInput: { color: DARK, fontSize: 30, fontWeight: '800', minWidth: 70, paddingVertical: 2, textAlign: 'center' },
  distanceUnit: { color: MUTED, fontSize: 16, fontWeight: '600' },

  summary: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 18, flexDirection: 'row', marginTop: 4, padding: 16 },
  summaryLabel: { color: 'rgba(31, 36, 48, 0.75)', fontSize: 12, fontWeight: '600' },
  summaryFare: { color: DARK, fontSize: 28, fontWeight: '800' },
  summarySmall: { color: 'rgba(31, 36, 48, 0.75)', fontSize: 12 },
  payNote: { color: MUTED, fontSize: 12, marginTop: 8, textAlign: 'center' },
  error: { color: RED, fontSize: 13, marginTop: 10, textAlign: 'center' },
  bookButton: { alignItems: 'center', backgroundColor: DARK, borderRadius: 14, marginTop: 12, minHeight: 52, justifyContent: 'center', paddingHorizontal: 16 },
  bookButtonOff: { backgroundColor: '#C9CED4' },
  bookButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },

  bookedNotice: { alignItems: 'center', backgroundColor: '#E3F2E8', borderRadius: 16, flexDirection: 'row', gap: 10, marginBottom: 12, padding: 14 },
  bookedTitle: { color: GREEN, fontSize: 15, fontWeight: '800' },
  bookedText: { color: GREEN, fontSize: 13, marginTop: 2 },

  tripCard: { backgroundColor: '#FFFFFF', borderRadius: 18, marginBottom: 12, padding: 14 },
  tripTop: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  statusPill: { alignItems: 'center', borderRadius: 999, flexDirection: 'row', gap: 4, paddingHorizontal: 9, paddingVertical: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  journey: { flexDirection: 'row', gap: 4, marginTop: 12 },
  journeyBar: { backgroundColor: '#ECEEF0', borderRadius: 999, flex: 1, height: 4 },
  journeyBarOn: { backgroundColor: GREEN },
  route: { flexDirection: 'row', gap: 10, marginBottom: 8, marginTop: 12 },
  routeLine: { alignItems: 'center', paddingTop: 5, width: 10 },
  routeDot: { borderRadius: 999, height: 9, width: 9 },
  routeStem: { backgroundColor: '#D5D9DD', flex: 1, marginVertical: 3, width: 2 },
  routeText: { color: DARK, fontSize: 14, lineHeight: 19 },
  driverBox: { alignItems: 'center', backgroundColor: PALE_BLUE, borderRadius: 14, flexDirection: 'row', gap: 10, marginTop: 12, padding: 10 },
  driverAvatar: { alignItems: 'center', backgroundColor: GREEN, borderRadius: 999, height: 38, justifyContent: 'center', width: 38 },
  driverInitial: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  driverName: { color: DARK, fontSize: 14, fontWeight: '700' },
  callButton: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 999, flexDirection: 'row', gap: 6, paddingHorizontal: 14, paddingVertical: 8 },
  callText: { color: DARK, fontSize: 13, fontWeight: '700' },
  noteBox: { alignItems: 'flex-start', backgroundColor: PALE_YELLOW, borderRadius: 12, flexDirection: 'row', gap: 8, marginTop: 10, padding: 10 },
  noteText: { color: DARK, flex: 1, fontSize: 13, lineHeight: 18 },
  tripBottom: { alignItems: 'center', borderTopColor: '#F0F2F3', borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10 },
  tripFare: { color: DARK, fontSize: 20, fontWeight: '800' },
  cancelButton: { borderColor: '#F1C9C5', borderRadius: 999, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  cancelButtonConfirm: { backgroundColor: RED, borderColor: RED },
  cancelText: { color: RED, fontSize: 13, fontWeight: '700' },

  emptyState: { alignItems: 'center', marginTop: 40, paddingHorizontal: 24 },
  emptyTitle: { color: DARK, fontSize: 17, fontWeight: '700', marginTop: 10 },
  emptyText: { color: MUTED, fontSize: 14, marginTop: 6, textAlign: 'center' },
  yellowButton: { backgroundColor: YELLOW, borderRadius: 12, marginTop: 16, paddingHorizontal: 22, paddingVertical: 11 },
  yellowButtonText: { color: DARK, fontSize: 14, fontWeight: '700' },
});
