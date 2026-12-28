import { useCallback, useEffect, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import Constants from 'expo-constants';
import { BackButton } from '../components/BackButton';
import { translateNow } from '../i18n/LanguageContext';
import { callShop, chatWithShop, hasShopPhone } from '../config/support';
import { Ionicons } from '@expo/vector-icons';

import { api, Order, SavedAddress } from '../api';
import { useAuth } from '../context/AuthContext';
import { ReferFriendCard } from '../components/ReferFriendCard';

// Matches the backend's rule
const PASSWORD_MIN_LENGTH = 8;

type IoniconName = ComponentProps<typeof Ionicons>['name'];

// Same colours as Your orders: no green, charcoal for texts and blue for icons and what can be tapped
const DARK = '#1F2430';
const BLUE = '#2459D6';
const PALE_BLUE = '#E7EEFF';
const MUTED = '#737985';
const BORDER = '#ECEEF0';
const PAGE = '#F5F6F7';
// Two light yellows: for the name card and buttons, and for the tiles
const YELLOW = '#FFEC99';
const PALE_YELLOW = '#FFF6D1';

const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const initials = (name: string) => name.split(' ').filter(Boolean).map((part) => part[0]).join('').toUpperCase().slice(0, 2);

type ProfileScreenProps = {
  onBack: () => void;
  onOpenOrders: () => void;
};

// The user's account: a header with their details, order stats, editable personal details and delivery address,
// addresses used on past orders, refer a friend, and sign out.
export function ProfileScreen({ onBack, onOpenOrders }: ProfileScreenProps) {
  const { user, token, signOut, updateProfile } = useAuth();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState<'closed' | 'open' | 'changed'>('closed');

  useEffect(() => {
    if (!user || !token) return;
    api.getUserOrders(token, user.id).then(setOrders).catch((error) => {
      console.error('Failed to load orders:', error);
      setOrders([]);
    });
    api.getSavedAddresses(token, user.id).then(setSavedAddresses).catch((error) => console.error('Failed to load saved addresses:', error));
  }, [user, token]);

  const handleSignOut = useCallback(async () => {
    if (Platform.OS === 'web') {
      if (window.confirm(translateNow('Are you sure you want to sign out?'))) await signOut();
      return;
    }
    Alert.alert(translateNow('Sign Out'), translateNow('Are you sure you want to sign out?'), [
      { text: translateNow('Cancel'), style: 'cancel' },
      { text: translateNow('Sign Out'), style: 'destructive', onPress: () => signOut() },
    ]);
  }, [signOut]);

  if (!user) return null;

  const placedOrders = (orders ?? []).filter((order) => order.orderStatus !== 'cancelled');
  const totalSpent = placedOrders.reduce((total, order) => total + Number(order.totalAmount), 0);
  const activeOrders = (orders ?? []).filter((order) => ['placed', 'confirmed', 'processing', 'shipped'].includes(order.orderStatus)).length;
  const memberSince = new Date(user.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  // Past-order addresses other than the profile's own, so the list only shows extra ones
  const otherAddresses = savedAddresses.filter(
    (saved) => !(saved.deliveryAddress === user.address && saved.pinCode === user.pinCode),
  );

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <BackButton onPress={onBack} />
        <Text style={styles.title}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Who you are, at a glance */}
      <View style={styles.hero}>
        <View style={styles.heroDecor} />
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(user.fullName) || 'K'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={styles.heroName}>{user.fullName}</Text>
          <Text style={styles.heroDetail}>+91 {user.mobileNumber}</Text>
          <View style={styles.memberPill}>
            <Ionicons name="leaf" size={11} color={BLUE} />
            <Text style={styles.memberText}>Member since {memberSince}</Text>
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        <Stat label="Orders" value={orders === null ? null : String(orders.length)} onPress={onOpenOrders} />
        <Stat label="In progress" value={orders === null ? null : String(activeOrders)} onPress={onOpenOrders} highlight={activeOrders > 0} />
        <Stat label="Total spent" value={orders === null ? null : rupees(totalSpent)} />
      </View>

      <ReferFriendCard />

      {editing ? (
        <EditDetails
          initial={{ fullName: user.fullName, address: user.address ?? '', pinCode: user.pinCode ?? '' }}
          onCancel={() => setEditing(false)}
          onSave={async (changes) => {
            await updateProfile(changes);
            setEditing(false);
          }}
        />
      ) : (
        <Section title="My details" action={{ label: 'Edit', icon: 'create-outline', onPress: () => setEditing(true) }}>
          <DetailRow icon="person-outline" label="Full name" value={user.fullName} />
          <DetailRow icon="call-outline" label="Mobile" value={`+91 ${user.mobileNumber}`} />
          <DetailRow icon="mail-outline" label="Email" value={user.email || '—'} />
          <DetailRow icon="location-outline" label="Delivery address" value={user.address ? `${user.address}${user.pinCode ? ` – ${user.pinCode}` : ''}` : 'Not added yet'} last />
        </Section>
      )}

      {password === 'open' ? (
        <ChangePassword
          onCancel={() => setPassword('closed')}
          onSave={async (currentPassword, newPassword) => {
            await updateProfile({ currentPassword, password: newPassword });
            setPassword('changed');
          }}
        />
      ) : (
        <Section title="Security">
          <MenuRow icon="key-outline" label="Change password" hint={password === 'changed' ? 'Password changed' : undefined} onPress={() => setPassword('open')} last />
        </Section>
      )}

      {otherAddresses.length > 0 && (
        <Section title="Other addresses you've used">
          {otherAddresses.map((saved, index) => (
            <View key={`${saved.deliveryAddress}-${saved.pinCode}-${index}`} style={[styles.addressRow, index === otherAddresses.length - 1 && styles.rowLast]}>
              <Ionicons name="home-outline" size={18} color={BLUE} />
              <View style={{ flex: 1 }}>
                <Text style={styles.addressName}>{saved.userName} · {saved.userMobile}</Text>
                <Text style={styles.addressText}>{saved.deliveryAddress}{saved.pinCode ? ` – ${saved.pinCode}` : ''}</Text>
              </View>
            </View>
          ))}
        </Section>
      )}

      <Section title="Shopping">
        <MenuRow icon="receipt-outline" label="My orders" hint={activeOrders > 0 ? `${activeOrders} in progress` : undefined} onPress={onOpenOrders} />
        <MenuRow icon="cash-outline" label="Payment options" hint="UPI · Cash on Delivery" last />
      </Section>

      {hasShopPhone && (
        <Section title="Help">
          <MenuRow icon="logo-whatsapp" label="Chat on WhatsApp" onPress={() => chatWithShop()} />
          <MenuRow icon="call-outline" label="Call us" onPress={callShop} last />
        </Section>
      )}

      <Section title="About">
        <MenuRow icon="shield-checkmark-outline" label="Genuine products" hint="Sourced from trusted brands" />
        <MenuRow icon="information-circle-outline" label="App version" hint={Constants.expoConfig?.version ?? '1.0.0'} last />
      </Section>

      <Pressable onPress={handleSignOut} style={({ pressed }) => [styles.signOutButton, pressed && { opacity: 0.7 }]}>
        <Ionicons name="log-out-outline" size={18} color="#B3261E" />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function Stat({ label, value, onPress, highlight = false }: { label: string; value: string | null; onPress?: () => void; highlight?: boolean }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={[styles.stat, highlight && styles.statHighlight]}>
      {value === null
        ? <ActivityIndicator size="small" color={BLUE} style={{ height: 22 }} />
        : <Text numberOfLines={1} adjustsFontSizeToFit style={styles.statValue}>{value}</Text>}
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, action, children }: { title: string; action?: { label: string; icon: IoniconName; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action && (
          <Pressable onPress={action.onPress} hitSlop={8} style={styles.sectionAction}>
            <Ionicons name={action.icon} size={15} color={BLUE} />
            <Text style={styles.sectionActionText}>{action.label}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function DetailRow({ icon, label, value, last = false }: { icon: IoniconName; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={17} color={BLUE} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </View>
  );
}

function MenuRow({ icon, label, hint, onPress, last = false }: { icon: IoniconName; label: string; hint?: string; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, last && styles.rowLast, pressed && { backgroundColor: PAGE }]}>
      <View style={styles.rowIcon}><Ionicons name={icon} size={17} color={BLUE} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.menuLabel}>{label}</Text>
        {hint ? <Text style={styles.rowLabel}>{hint}</Text> : null}
      </View>
      {onPress && <Ionicons name="chevron-forward" size={18} color="#A0AAB2" />}
    </Pressable>
  );
}

type EditableDetails = { fullName: string; address: string; pinCode: string };

// Name, address and PIN code can be changed here. Mobile number (used to sign in) and email stay as they are.
function EditDetails({ initial, onCancel, onSave }: { initial: EditableDetails; onCancel: () => void; onSave: (changes: EditableDetails) => Promise<void> }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const set = (field: keyof EditableDetails) => (text: string) => {
    setValues((current) => ({ ...current, [field]: field === 'pinCode' ? text.replace(/\D/g, '').slice(0, 6) : text }));
    setError(null);
  };

  const save = async () => {
    const changes = { fullName: values.fullName.trim(), address: values.address.trim(), pinCode: values.pinCode.trim() };
    if (changes.fullName.length < 2) return setError('Please enter your full name.');
    if (changes.address.length < 5) return setError('Please enter your full delivery address.');
    if (!/^\d{6}$/.test(changes.pinCode)) return setError('PIN code must be 6 digits.');

    setSaving(true);
    try {
      await onSave(changes);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save your details. Please try again.');
      setSaving(false);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Edit details</Text>
      </View>
      <View style={[styles.card, styles.editCard]}>
        <Field label="Full name" value={values.fullName} onChangeText={set('fullName')} autoCapitalize="words" />
        <Field label="Delivery address" value={values.address} onChangeText={set('address')} multiline />
        <Field label="PIN code" value={values.pinCode} onChangeText={set('pinCode')} keyboardType="number-pad" maxLength={6} />
        <Text style={styles.editNote}>Your mobile number and email can't be changed here.</Text>

        <FormFooter error={error} saving={saving} saveLabel="Save changes" onCancel={onCancel} onSave={save} />
      </View>
    </View>
  );
}

// Needs the current password too, so someone holding an unlocked phone can't take over the account
function ChangePassword({ onCancel, onSave }: { onCancel: () => void; onSave: (currentPassword: string, newPassword: string) => Promise<void> }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!current) return setError('Enter your current password');
    if (next.length < PASSWORD_MIN_LENGTH) return setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters`);
    if (next !== again) return setError('Passwords do not match');

    setError(null);
    setSaving(true);
    try {
      await onSave(current, next);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Something went wrong. Please try again.');
      setSaving(false);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Change password</Text>
      </View>
      <View style={[styles.card, styles.editCard]}>
        <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoCapitalize="none" autoComplete="current-password" />
        <Field label="New password" value={next} onChangeText={setNext} placeholder={`Min ${PASSWORD_MIN_LENGTH} characters`} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
        <Field label="Confirm new password" value={again} onChangeText={setAgain} secureTextEntry autoCapitalize="none" autoComplete="new-password" />
        <Text style={styles.editNote}>Your other phones will be signed out.</Text>

        <FormFooter error={error} saving={saving} saveLabel="Change password" onCancel={onCancel} onSave={save} />
      </View>
    </View>
  );
}

// The error, if any, with Cancel and save buttons under it
function FormFooter({ error, saving, saveLabel, onCancel, onSave }: { error: string | null; saving: boolean; saveLabel: string; onCancel: () => void; onSave: () => void }) {
  return (
    <>
      {error && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color="#B3261E" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <View style={styles.editActions}>
        <Pressable onPress={onCancel} disabled={saving} style={styles.cancelButton}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable onPress={onSave} disabled={saving} style={({ pressed }) => [styles.saveButton, (pressed || saving) && { opacity: 0.7 }]}>
          {saving ? <ActivityIndicator size="small" color={DARK} /> : <Text style={styles.saveText}>{saveLabel}</Text>}
        </Pressable>
      </View>
    </>
  );
}

function Field({ label, ...inputProps }: { label: string } & ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput {...inputProps} style={[styles.input, inputProps.multiline && styles.inputMultiline]} placeholderTextColor="#A0AAB2" />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: PAGE, flex: 1 },
  content: { paddingBottom: 158, paddingHorizontal: 12, paddingTop: 18 },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  title: { color: DARK, fontSize: 21, fontWeight: '700' },

  hero: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 20, flexDirection: 'row', gap: 14, overflow: 'hidden', padding: 18 },
  // A lighter circle peeking in from the corner
  heroDecor: { backgroundColor: 'rgba(255, 255, 255, 0.45)', borderRadius: 90, height: 180, position: 'absolute', right: -60, top: -70, width: 180 },
  avatar: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#FFFFFF', borderRadius: 34, borderWidth: 3, height: 68, justifyContent: 'center', width: 68 },
  avatarText: { color: DARK, fontSize: 24, fontWeight: '800' },
  heroName: { color: DARK, fontSize: 20, fontWeight: '700' },
  heroDetail: { color: 'rgba(31, 36, 48, 0.78)', fontSize: 13, marginTop: 2 },
  memberPill: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'rgba(255, 255, 255, 0.75)', borderRadius: 999, flexDirection: 'row', gap: 4, marginTop: 8, paddingHorizontal: 9, paddingVertical: 3 },
  memberText: { color: DARK, fontSize: 12, fontWeight: '700' },

  statsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  // Light yellow tiles like Your orders; the one that needs attention gets a blue edge
  stat: { alignItems: 'center', backgroundColor: PALE_YELLOW, borderColor: PALE_YELLOW, borderRadius: 14, borderWidth: 1, flex: 1, paddingHorizontal: 6, paddingVertical: 12 },
  statHighlight: { backgroundColor: YELLOW, borderColor: BLUE },
  statValue: { color: DARK, fontSize: 18, fontWeight: '700' },
  statLabel: { color: MUTED, fontSize: 12, marginTop: 2 },

  section: { marginTop: 20 },
  sectionHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 },
  sectionTitle: { color: MUTED, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  sectionAction: { alignItems: 'center', flexDirection: 'row', gap: 4 },
  sectionActionText: { color: BLUE, fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: '0px 2px 10px rgba(31, 36, 48, 0.06)', overflow: 'hidden' },

  row: { alignItems: 'center', borderBottomColor: BORDER, borderBottomWidth: 1, flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  rowLast: { borderBottomWidth: 0 },
  rowIcon: { alignItems: 'center', backgroundColor: PALE_BLUE, borderRadius: 10, height: 34, justifyContent: 'center', width: 34 },
  rowLabel: { color: MUTED, fontSize: 12 },
  rowValue: { color: DARK, fontSize: 14, fontWeight: '600', marginTop: 2 },
  menuLabel: { color: DARK, fontSize: 14, fontWeight: '600' },

  addressRow: { borderBottomColor: BORDER, borderBottomWidth: 1, flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  addressName: { color: DARK, fontSize: 13, fontWeight: '700' },
  addressText: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 2 },

  editCard: { padding: 14 },
  field: { marginBottom: 12 },
  fieldLabel: { color: MUTED, fontSize: 12, marginBottom: 6 },
  input: { backgroundColor: PAGE, borderColor: BORDER, borderRadius: 10, borderWidth: 1, color: DARK, fontSize: 14, paddingHorizontal: 12, paddingVertical: 10 },
  inputMultiline: { minHeight: 70, textAlignVertical: 'top' },
  editNote: { color: MUTED, fontSize: 12 },
  errorBox: { alignItems: 'center', backgroundColor: '#FFF5F5', borderRadius: 10, flexDirection: 'row', gap: 6, marginTop: 12, padding: 10 },
  errorText: { color: '#B3261E', flex: 1, fontSize: 13 },
  editActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  cancelButton: { alignItems: 'center', borderColor: BORDER, borderRadius: 10, borderWidth: 1, flex: 1, justifyContent: 'center', paddingVertical: 12 },
  cancelText: { color: DARK, fontSize: 14, fontWeight: '600' },
  saveButton: { alignItems: 'center', backgroundColor: YELLOW, borderRadius: 10, flex: 1, justifyContent: 'center', paddingVertical: 12 },
  saveText: { color: DARK, fontSize: 14, fontWeight: '700' },

  signOutButton: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#F0DAD7', borderRadius: 14, borderWidth: 1, boxShadow: '0px 2px 10px rgba(31, 36, 48, 0.06)', flexDirection: 'row', gap: 8, justifyContent: 'center', marginTop: 24, paddingVertical: 14 },
  signOutText: { color: '#B3261E', fontSize: 15, fontWeight: '700' },
});
