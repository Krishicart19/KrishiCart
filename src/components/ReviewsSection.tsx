import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './Typography';
import { api, Review, ReviewSummary } from '../api';
import { useAuth } from '../context/AuthContext';

const DARK = '#173B2B';
const GOLD = '#F2A900';
const MUTED = '#738078';
const MAX_COMMENT = 1000;
// How many reviews show before "Show all"
const PREVIEW_COUNT = 3;

// "Ratings & reviews" on the product page: the average and a 5-to-1 star breakdown, the latest reviews, and a
// form for customers who ordered the product to write (or edit) theirs
export function ReviewsSection({ productId, onReviewSaved }: { productId: string; onReviewSaved?: () => void }) {
  const { token, isAuthenticated } = useAuth();
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [mine, setMine] = useState<{ canReview: boolean; review: Review | null } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [writing, setWriting] = useState(false);

  const load = useCallback(() => {
    api.getReviews(productId).then(({ summary: s, reviews: r }) => { setSummary(s); setReviews(r); }).catch(() => setSummary(null));
    if (token) api.getMyReview(token, productId).then(setMine).catch(() => setMine(null));
  }, [productId, token]);

  useEffect(load, [load]);

  if (!summary) return null;

  const visible = showAll ? reviews : reviews.slice(0, PREVIEW_COUNT);
  const canWrite = isAuthenticated && mine?.canReview;

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Ratings & reviews</Text>

      {summary.count === 0 ? (
        <Text style={styles.empty}>No reviews yet.{canWrite ? ' Be the first to review this product.' : ''}</Text>
      ) : (
        <View style={styles.summary}>
          <View style={styles.average}>
            <Text style={styles.averageValue}>{summary.average.toFixed(1)}</Text>
            <Stars rating={summary.average} size={14} />
            <Text style={styles.averageCount}>{summary.count} {summary.count === 1 ? 'review' : 'reviews'}</Text>
          </View>
          <View style={styles.bars}>
            {([5, 4, 3, 2, 1] as const).map((stars) => (
              <View key={stars} style={styles.barRow}>
                <Text style={styles.barLabel}>{stars}★</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${(summary.distribution[stars] / summary.count) * 100}%` }]} />
                </View>
                <Text style={styles.barCount}>{summary.distribution[stars]}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {canWrite && !writing && (
        <Pressable onPress={() => setWriting(true)} style={({ pressed }) => [styles.writeButton, pressed && { opacity: 0.8 }]}>
          <Ionicons name="create-outline" size={16} color={DARK} />
          <Text style={styles.writeButtonText}>{mine?.review ? 'Edit your review' : 'Write a review'}</Text>
        </Pressable>
      )}

      {writing && token && (
        <ReviewForm
          token={token}
          productId={productId}
          existing={mine?.review ?? null}
          onCancel={() => setWriting(false)}
          onSaved={() => { setWriting(false); load(); onReviewSaved?.(); }}
        />
      )}

      {visible.map((review) => (
        <View key={review.id} style={styles.review}>
          <View style={styles.reviewHeader}>
            <Stars rating={review.rating} size={12} />
            <Text style={styles.reviewMeta}>
              {review.userName} · {new Date(review.updatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </View>
          {/* Every review comes from a customer who ordered the product */}
          <View style={styles.verified}>
            <Ionicons name="checkmark-circle" size={12} color="#1B7F3A" />
            <Text style={styles.verifiedText}>Verified buyer</Text>
          </View>
          {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
        </View>
      ))}

      {reviews.length > PREVIEW_COUNT && (
        <Pressable onPress={() => setShowAll(!showAll)} hitSlop={8}>
          <Text style={styles.showAll}>{showAll ? 'Show fewer reviews' : `Show all ${reviews.length} reviews`}</Text>
        </Pressable>
      )}
    </View>
  );
}

function ReviewForm({ token, productId, existing, onCancel, onSaved }: {
  token: string;
  productId: string;
  existing: Review | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (rating === 0) {
      setError('Tap the stars to choose a rating');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api.saveReview(token, productId, rating, comment);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your review');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.formLabel}>Your rating</Text>
      <View style={styles.starPicker}>
        {[1, 2, 3, 4, 5].map((stars) => (
          <Pressable key={stars} onPress={() => setRating(stars)} hitSlop={6} accessibilityLabel={`${stars} star${stars > 1 ? 's' : ''}`}>
            <Ionicons name={stars <= rating ? 'star' : 'star-outline'} size={30} color={GOLD} />
          </Pressable>
        ))}
      </View>
      <TextInput
        value={comment}
        onChangeText={setComment}
        placeholder="What did you like or dislike? (optional)"
        placeholderTextColor="#9AA5A0"
        multiline
        maxLength={MAX_COMMENT}
        style={styles.commentInput}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.formButtons}>
        <Pressable onPress={onCancel} style={styles.cancelButton} disabled={saving}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable onPress={submit} style={[styles.submitButton, saving && { opacity: 0.7 }]} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitText}>{existing ? 'Update review' : 'Post review'}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

// Five stars; partly filled ratings round to the nearest half star
function Stars({ rating, size }: { rating: number; size: number }) {
  const rounded = Math.round(rating * 2) / 2;
  return (
    <View style={styles.stars}>
      {[1, 2, 3, 4, 5].map((stars) => (
        <Ionicons
          key={stars}
          name={rounded >= stars ? 'star' : rounded >= stars - 0.5 ? 'star-half' : 'star-outline'}
          size={size}
          color={GOLD}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { borderTopColor: '#EEF1F4', borderTopWidth: 1, marginTop: 20, paddingTop: 16 },
  title: { color: '#1D2B27', fontSize: 19, fontWeight: '700', marginBottom: 12 },
  empty: { color: MUTED, fontSize: 14, marginBottom: 12 },
  summary: { alignItems: 'center', flexDirection: 'row', gap: 18, marginBottom: 14 },
  average: { alignItems: 'center', width: 90 },
  averageValue: { color: DARK, fontSize: 36, fontWeight: '700', lineHeight: 42 },
  averageCount: { color: MUTED, fontSize: 12, marginTop: 4 },
  bars: { flex: 1, gap: 4 },
  barRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  barLabel: { color: MUTED, fontSize: 12, width: 22 },
  barTrack: { backgroundColor: '#EEF1F4', borderRadius: 3, flex: 1, height: 6, overflow: 'hidden' },
  barFill: { backgroundColor: GOLD, height: '100%' },
  barCount: { color: MUTED, fontSize: 12, textAlign: 'right', width: 22 },
  writeButton: { alignItems: 'center', alignSelf: 'flex-start', borderColor: '#FFC107', borderRadius: 10, borderWidth: 1.5, flexDirection: 'row', gap: 6, marginBottom: 14, paddingHorizontal: 14, paddingVertical: 8 },
  writeButtonText: { color: DARK, fontSize: 14, fontWeight: '700' },
  form: { backgroundColor: '#F8FAF9', borderColor: '#E8EDF2', borderRadius: 14, borderWidth: 1, marginBottom: 16, padding: 14 },
  formLabel: { color: DARK, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  starPicker: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  commentInput: { backgroundColor: '#FFFFFF', borderColor: '#E2E5EA', borderRadius: 10, borderWidth: 1, color: DARK, fontSize: 14, minHeight: 80, padding: 10, textAlignVertical: 'top' },
  error: { color: '#C62828', fontSize: 13, marginTop: 8 },
  formButtons: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 12 },
  cancelButton: { justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
  cancelText: { color: MUTED, fontSize: 14 },
  submitButton: { alignItems: 'center', backgroundColor: DARK, borderRadius: 10, justifyContent: 'center', minWidth: 120, paddingHorizontal: 16, paddingVertical: 10 },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  review: { borderTopColor: '#F0F2F4', borderTopWidth: 1, paddingVertical: 12 },
  reviewHeader: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reviewMeta: { color: MUTED, fontSize: 12 },
  verified: { alignItems: 'center', flexDirection: 'row', gap: 4, marginTop: 4 },
  verifiedText: { color: '#1B7F3A', fontSize: 12 },
  reviewComment: { color: '#3E4C45', fontSize: 14, lineHeight: 20, marginTop: 6 },
  stars: { flexDirection: 'row', gap: 1 },
  showAll: { color: '#1B7F3A', fontSize: 14, fontWeight: '700', marginTop: 8 },
});
