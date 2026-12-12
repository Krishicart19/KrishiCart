import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// The wishlist was removed from the app; its old saved list is deleted from the device
const OLD_WISHLIST_KEY = '@KrishiCart:wishlist';
const RECENT_KEY = '@KrishiCart:recentlyViewed';
const SEARCHES_KEY = '@KrishiCart:recentSearches';
// Enough to fill the Home row without it turning into a full browsing history
const MAX_RECENT = 12;
// One short row of chips under the search bar
const MAX_SEARCHES = 6;

type SavedProductsContextType = {
  // Product ids, newest first
  recentlyViewed: string[];
  markViewed: (productId: string) => void;
  // What the customer searched for, newest first
  recentSearches: string[];
  addRecentSearch: (text: string) => void;
  clearRecentSearches: () => void;
};

const SavedProductsContext = createContext<SavedProductsContextType | undefined>(undefined);

// Recently viewed products and recent searches, kept on this device (like the cart) so they work without signing in
export function SavedProductsProvider({ children }: { children: React.ReactNode }) {
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  // Saving starts only after the stored lists are loaded, so the empty starting state never overwrites them
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.removeItem(OLD_WISHLIST_KEY).catch(() => {});
    Promise.all([AsyncStorage.getItem(RECENT_KEY), AsyncStorage.getItem(SEARCHES_KEY)])
      .then(([savedRecent, savedSearches]) => {
        if (savedRecent) setRecentlyViewed(JSON.parse(savedRecent));
        if (savedSearches) setRecentSearches(JSON.parse(savedSearches));
      })
      .catch((error) => console.error('Failed to load saved products:', error))
      .finally(() => { loaded.current = true; });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(RECENT_KEY, JSON.stringify(recentlyViewed)).catch(() => {});
  }, [recentlyViewed]);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(SEARCHES_KEY, JSON.stringify(recentSearches)).catch(() => {});
  }, [recentSearches]);

  const markViewed = useCallback((productId: string) => {
    setRecentlyViewed((current) => [productId, ...current.filter((id) => id !== productId)].slice(0, MAX_RECENT));
  }, []);

  // The same words in different letter case count as one search; the newest spelling is kept
  const addRecentSearch = useCallback((text: string) => {
    const search = text.trim().replace(/\s+/g, ' ');
    if (search.length < 2) return;
    setRecentSearches((current) => [search, ...current.filter((item) => item.toLowerCase() !== search.toLowerCase())].slice(0, MAX_SEARCHES));
  }, []);

  const clearRecentSearches = useCallback(() => setRecentSearches([]), []);

  const value = useMemo(() => ({
    recentlyViewed,
    markViewed,
    recentSearches,
    addRecentSearch,
    clearRecentSearches,
  }), [recentlyViewed, markViewed, recentSearches, addRecentSearch, clearRecentSearches]);

  return <SavedProductsContext.Provider value={value}>{children}</SavedProductsContext.Provider>;
}

export function useSavedProducts() {
  const context = useContext(SavedProductsContext);
  if (!context) throw new Error('useSavedProducts must be used within SavedProductsProvider');
  return context;
}
