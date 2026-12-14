import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleSheet, View, ViewStyle } from 'react-native';
import type { ScrollViewInstance, StyleProp } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// How far the sign follows the finger, and how far it must come for letting go to refresh
const MAX_PULL = 90;
const ENOUGH = 60;
// A finger or mouse never holds quite still, so a shorter move than this is a tap
const DRAG_START = 8;

type Props = { color: string; refreshing: boolean; onRefresh: () => void; style?: StyleProp<ViewStyle>; contentContainerStyle?: StyleProp<ViewStyle>; children: ReactNode };

// A page that loads again when it is pulled down from its top. Phones have this built in; browsers get their own below
export function PullToRefresh(props: Props) {
  if (Platform.OS === 'web') return <BrowserPullToRefresh {...props} />;
  const { color, refreshing, onRefresh, ...scroll } = props;
  return (
    <ScrollView {...scroll} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[color]} tintColor={color} />} />
  );
}

function BrowserPullToRefresh({ color, refreshing, onRefresh, style, contentContainerStyle, children }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [pull, setPull] = useState(0);
  const latest = useRef({ refreshing, onRefresh });
  latest.current = { refreshing, onRefresh };

  useEffect(() => {
    const page = scrollRef.current?.getScrollableNode() as unknown as HTMLElement | undefined;
    if (!page) return;
    let startX = 0;
    let startY: number | null = null;
    let pulled = 0;

    const begin = (x: number, y: number) => {
      startX = x;
      startY = page.scrollTop <= 0 && !latest.current.refreshing ? y : null;
      pulled = 0;
    };
    const move = (x: number, y: number) => {
      if (startY === null) return;
      const down = y - startY;
      // Scrolling the page, or sliding the filters sideways, isn't pulling
      if (page.scrollTop > 0 || (pulled === 0 && Math.abs(x - startX) > Math.max(down, DRAG_START))) {
        startY = null;
        pulled = 0;
      } else pulled = down > DRAG_START ? Math.min(MAX_PULL, (down - DRAG_START) * 0.6) : 0;
      setPull(pulled);
    };
    const end = () => {
      if (startY !== null && pulled >= ENOUGH) latest.current.onRefresh();
      startY = null;
      setPull(0);
    };
    const cancel = () => {
      startY = null;
      pulled = 0;
      setPull(0);
    };

    const touchStart = (event: TouchEvent) => begin(event.touches[0].clientX, event.touches[0].clientY);
    const touchMove = (event: TouchEvent) => move(event.touches[0].clientX, event.touches[0].clientY);
    const mouseDown = (event: MouseEvent) => { if (event.button === 0) begin(event.clientX, event.clientY); };
    const mouseMove = (event: MouseEvent) => move(event.clientX, event.clientY);
    // Letting go after a pull with the mouse also counts as a click on what is under it
    const click = (event: MouseEvent) => {
      if (pulled > 0) {
        event.stopPropagation();
        event.preventDefault();
      }
      pulled = 0;
    };
    page.addEventListener('touchstart', touchStart, { passive: true });
    page.addEventListener('touchmove', touchMove, { passive: true });
    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', cancel);
    page.addEventListener('mousedown', mouseDown);
    page.addEventListener('click', click, true);
    // Also outside the page, where the mouse may be let go
    window.addEventListener('mousemove', mouseMove);
    window.addEventListener('mouseup', end);
    return () => {
      page.removeEventListener('touchstart', touchStart);
      page.removeEventListener('touchmove', touchMove);
      page.removeEventListener('touchend', end);
      page.removeEventListener('touchcancel', cancel);
      page.removeEventListener('mousedown', mouseDown);
      page.removeEventListener('click', click, true);
      window.removeEventListener('mousemove', mouseMove);
      window.removeEventListener('mouseup', end);
    };
  }, []);

  const shown = refreshing ? ENOUGH : pull;
  return (
    <View style={styles.frame}>
      <ScrollView ref={scrollRef} style={[style, NO_PAGE_RELOAD]} contentContainerStyle={contentContainerStyle} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
      {shown > 0 && (
        <View pointerEvents="none" style={[styles.sign, { opacity: Math.min(1, shown / ENOUGH), transform: [{ translateY: shown }, { rotate: refreshing ? '0deg' : `${shown * 4}deg` }] }]}>
          {refreshing ? <ActivityIndicator size="small" color={color} /> : <Ionicons name="refresh" size={20} color={color} />}
        </View>
      )}
    </View>
  );
}

// Otherwise a phone's browser loads the whole app again when the page is pulled; and a mouse would select the text
const NO_PAGE_RELOAD = { overscrollBehaviorY: 'contain', userSelect: 'none' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  frame: { flex: 1, overflow: 'hidden' },
  // Waits just above the page
  sign: { alignItems: 'center', alignSelf: 'center', backgroundColor: '#FFFFFF', borderRadius: 18, boxShadow: '0px 3px 10px rgba(31, 41, 51, 0.2)', height: 36, justifyContent: 'center', position: 'absolute', top: -40, width: 36 },
});
