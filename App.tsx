import { StatusBar } from 'expo-status-bar';
import React, { ComponentRef, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, FlatList, Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { FONT_FAMILY, Text, TextInput } from './src/components/Typography';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

// Side gutter shared by every page, the floating header and the full-width bits that cancel it out
const SCREEN_GUTTER = 10;
// Behind the KrishiCart logo; lighter than the #FFC107 accent so the filled cart button beside it still stands out
const LOGO_YELLOW = '#FFE066';
import type { FlatList as FlatListType, HostInstance, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackButton } from './src/components/BackButton';
import { AskShop } from './src/components/AskShop';
import { chatWithShop } from './src/config/support';
import { LanguageProvider, showMessage, translateNow } from './src/i18n/LanguageContext';
import { searchable } from './src/i18n/translate';
import { ProductCard } from './src/components/ProductCard';
import { sellingPrice } from './src/utils/pricing';
import { PRODUCT_DULL, PRODUCT_MAIN } from './src/config/productText';
import { isLowStock } from './src/utils/stock';
import { HomeSkeleton, Skeleton } from './src/components/Skeleton';
import { ReviewsSection } from './src/components/ReviewsSection';
import { AddToCartControl } from './src/components/AddToCartControl';
import { ImageCarousel } from './src/components/ImageCarousel';
import { AdCarousel } from './src/components/AdCarousel';
import { AdGrid } from './src/components/AdGrid';
import { DealsCountdown } from './src/components/DealsCountdown';
import { TrustStrip } from './src/components/TrustStrip';
import { ProductRail } from './src/components/ProductRail';
import { BlurTargetView } from 'expo-blur';
import { HEADER_WAVE_HEIGHT, HeaderWave } from './src/components/HeaderWave';
import { PromoTicker } from './src/components/PromoTicker';
import { AssistantBubble } from './src/components/AssistantBubble';
import { CheckoutOutcome, CheckoutStep, VoiceSystem } from './src/components/VoiceSystem';
import { SplashIntro } from './src/components/SplashIntro';
import { HOME_SECTIONS } from './src/config/homeSections';
import { DeliveryPromiseInline, DeliveryPromiseLine } from './src/components/DeliveryPromise';
import { estimateLoad, vehicleDeliveryFee, vehicleFits } from './src/config/delivery';
import { FIRST_ORDER_COUPON, firstOrderDiscountFor } from './src/config/coupons';
import { CouponProvider, useCoupon } from './src/context/CouponContext';
import { creditUsableFor, referralBonusFor } from './src/config/referrals';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { NammaGadiScreen } from './src/screens/NammaGadiScreen';
import { DeliveryVehiclePicker } from './src/components/DeliveryVehiclePicker';
import { LocationPicker, PinnedPlace } from './src/components/LocationPicker';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { CartScreen } from './src/screens/CartScreen';
import { OrderConfirmationScreen } from './src/screens/OrderConfirmationScreen';
import { AD_SLIDES, AD_TILES, BOTTOM_AD_SLIDES, BOTTOM_AD_TILES, OFFER_AD_TILES, TICKER_MESSAGES } from './src/config/promotions';
import { api, Order, CreateOrderResponse, HomePromotions, SavedAddress, VehicleType } from './src/api';

const CART_STORAGE_KEY = '@KrishiCart:cart';
import { CartItem, Category, Product, ProductImage, ProductSpecification } from './src/types/catalog';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { SavedProductsProvider, useSavedProducts } from './src/context/SavedProductsContext';
import { FlyToCartProvider, useFlyToCart } from './src/context/FlyToCartContext';
import { AuthGate } from './src/screens/AuthGate';
import { LanguageButton } from './src/components/LanguageButton';

type Tab = 'home' | 'categories' | 'gadi' | 'orders' | 'profile';

function MainApp() {
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedMainCategory, setSelectedMainCategory] = useState<string | null>(null);
  const [previousCategory, setPreviousCategory] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartScreenOpen, setCartScreenOpen] = useState(false);
  const categoryListRef = useRef<FlatListType<Product>>(null);
  const categoryScrollOffsetRef = useRef(0);
  const replaceNavigationRef = useRef(false);
  const categoriesScrollRef = useRef<ScrollViewInstance>(null);
  const categoriesScrollOffsetRef = useRef(0);
  // Where the Categories tab was scrolled to when you left it, so coming back returns you to the same spot
  const categoriesTabOffsetRef = useRef(0);
  const [navigationStack, setNavigationStack] = useState<Array<{
    activeTab: Tab;
    selectedMainCategory: string | null;
    selectedCategory: string | null;
    selectedProduct: string | null;
    cartScreenOpen: boolean;
  }>>([{
    activeTab: 'home',
    selectedMainCategory: null,
    selectedCategory: null,
    selectedProduct: null,
    cartScreenOpen: false,
  }]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [currentOrder, setCurrentOrder] = useState<CreateOrderResponse | null>(null);
  // The voice assistant, opened from its movable symbol. While it takes the customer through checkout,
  // voiceCheckout is on and what to call when that ends is kept in the ref
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Shrunk back to the symbol, not listening; a tap on it goes on with the same conversation
  const [voiceSmall, setVoiceSmall] = useState(false);
  const [voiceCheckout, setVoiceCheckout] = useState(false);
  // Height of the yellow header on Home and Categories; the Assistant opens below it
  const [shopHeaderHeight, setShopHeaderHeight] = useState(0);
  // What is blurred behind the Assistant: the page without the Assistant itself
  const pageRef = useRef<ComponentRef<typeof View>>(null);
  // An order is being placed or paid for
  const [paying, setPaying] = useState(false);
  const voiceCheckoutDoneRef = useRef<((outcome: CheckoutOutcome) => void) | null>(null);

  // Checkout reached the payment step, needs something filled in, or was left (null)
  const tellCheckoutStepRef = useRef<((step: CheckoutStep) => Promise<void>) | null>(null);
  const tellCheckoutStep = useCallback((step: CheckoutStep) => tellCheckoutStepRef.current?.(step) ?? Promise.resolve(), []);
  const finishVoiceCheckout = useCallback((outcome: CheckoutOutcome) => {
    setVoiceCheckout(false);
    voiceCheckoutDoneRef.current?.(outcome);
    voiceCheckoutDoneRef.current = null;
  }, []);

  const closeVoice = useCallback(() => {
    setVoiceOpen(false);
    setVoiceSmall(false);
    finishVoiceCheckout(null);
  }, [finishVoiceCheckout]);

  // Back in the Assistant, or the phone's back button, only shrinks it
  const shrinkVoice = useCallback(() => setVoiceSmall(true), []);

  // Every product page opened, however it was reached, goes to the front of "Recently viewed"
  const { markViewed } = useSavedProducts();
  useEffect(() => {
    if (selectedProduct) markViewed(selectedProduct.id);
  }, [selectedProduct, markViewed]);

  // "Added · View cart" bar; the key restarts its timer when another product is added while it's showing
  const [addedNotice, setAddedNotice] = useState<{ key: number; name: string } | null>(null);

  // Load cart from storage on mount
  useEffect(() => {
    const loadCart = async () => {
      try {
        const savedCart = await AsyncStorage.getItem(CART_STORAGE_KEY);
        if (savedCart) {
          setCart(JSON.parse(savedCart));
        }
      } catch (error) {
        console.error('Failed to load cart:', error);
      }
    };
    loadCart();
  }, []);

  // Save cart to storage whenever it changes
  useEffect(() => {
    const saveCart = async () => {
      try {
        await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      } catch (error) {
        console.error('Failed to save cart:', error);
      }
    };
    saveCart();
  }, [cart]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [categoriesData, productsData] = await Promise.all([
          api.getCategories(),
          api.getProducts(),
        ]);
        setCategories(categoriesData);
        setProducts(productsData);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Handle Android back button
  useEffect(() => {
    const handleBackPress = () => {
      // The voice assistant shrinks first
      if (voiceOpen && !voiceSmall) {
        shrinkVoice();
        return true;
      }
      // On the home screen this is false, which leaves the app
      return goBackOneStep();
    };

    if (Platform.OS !== 'web') {
      const subscription = BackHandler.addEventListener('hardwareBackPress', handleBackPress);
      return () => subscription.remove();
    }
  }, [checkoutOpen, cartScreenOpen, selectedProduct, selectedCategory, selectedMainCategory, activeTab, searchText, voiceOpen, voiceSmall, shrinkVoice]);

  // Sync app state changes to navigation stack on web
  useEffect(() => {
    if (Platform.OS === 'web') {
      const currentState = {
        activeTab,
        selectedMainCategory,
        selectedCategory,
        selectedProduct: selectedProduct?.id || null,
        cartScreenOpen,
      };

      const lastStackState = navigationStack[navigationStack.length - 1];

      // Check if state actually changed
      const stateChanged =
        lastStackState.activeTab !== currentState.activeTab ||
        lastStackState.selectedMainCategory !== currentState.selectedMainCategory ||
        lastStackState.selectedCategory !== currentState.selectedCategory ||
        lastStackState.selectedProduct !== currentState.selectedProduct ||
        lastStackState.cartScreenOpen !== currentState.cartScreenOpen;

      if (stateChanged && replaceNavigationRef.current) {
        replaceNavigationRef.current = false;
        setNavigationStack([...navigationStack.slice(0, -1), currentState]);
        window.history.replaceState(currentState, '', window.location.pathname);
      } else if (stateChanged) {
        // Push new state to navigation stack
        const newStack = [...navigationStack, currentState];
        setNavigationStack(newStack);
        
        // Also push to browser history
        window.history.pushState(currentState, '', window.location.pathname);
      }
    }
  }, [cartScreenOpen, selectedProduct?.id, selectedCategory, selectedMainCategory, activeTab]);

  // Handle browser back button on web platform
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const handlePopState = () => {
      // Pop from our navigation stack
      setNavigationStack((currentStack) => {
        if (currentStack.length > 1) {
          const newStack = currentStack.slice(0, -1);
          const previousState = newStack[newStack.length - 1];

          // Restore app state from the previous navigation entry
          setActiveTab(previousState.activeTab);
          setSelectedMainCategory(previousState.selectedMainCategory);
          setSelectedCategory(previousState.selectedCategory);
          setCartScreenOpen(previousState.cartScreenOpen);

          if (previousState.selectedProduct) {
            const product = products.find((p) => p.id === previousState.selectedProduct);
            setSelectedProduct(product || null);
          } else {
            setSelectedProduct(null);
            // Restore product list scroll if still in a category
            if (previousState.selectedCategory) {
              const savedOffset = categoryScrollOffsetRef.current;
              setTimeout(() => {
                categoryListRef.current?.scrollToOffset({ offset: savedOffset, animated: false });
              }, 100);
            }
          }

          // Restore categories home scroll if going back to categories home
          if (!previousState.selectedCategory) {
            const savedOffset = categoriesScrollOffsetRef.current;
            setTimeout(() => {
              categoriesScrollRef.current?.scrollTo({ y: savedOffset, animated: false });
            }, 100);
          }

          return newStack;
        }
        return currentStack;
      });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Initialize browser history on app mount
  useEffect(() => {
    if (Platform.OS === 'web') {
      const initialState = {
        activeTab: 'home' as Tab,
        selectedMainCategory: null,
        selectedCategory: null,
        selectedProduct: null,
        cartScreenOpen: false,
      };
      window.history.replaceState(initialState, '', window.location.pathname);
    }
  }, []);

  // Selecting a main category (the sidebar's "All" entry) shows the products of all its subcategories
  const visibleProducts = useMemo(() => products.filter((product) => {
    const parentId = categories.find((category) => category.id === product.categoryId)?.parentId;
    const categoryMatches = selectedCategory === null || product.categoryId === selectedCategory || parentId === selectedCategory;
    const trimmedSearch = searchText.trim().toLowerCase();
    const textMatches = trimmedSearch.length === 0 || product.name.toLowerCase().includes(trimmedSearch);
    return categoryMatches && textMatches;
  }), [products, categories, searchText, selectedCategory]);

  // Re-reads the catalogue, e.g. after a review changes a product's rating
  const reloadProducts = useCallback(() => {
    api.getProducts().then(setProducts).catch(() => {});
  }, []);

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const cartTotal = cart.reduce((total, item) => total + item.quantity * sellingPrice(item), 0);

  const addQuantity = useCallback((product: Product, quantity: number) => {
    setAddedNotice({ key: Date.now(), name: product.name });
    setCart((currentCart) => {
      const existingItem = currentCart.find((item) => item.id === product.id);
      if (existingItem) {
        return currentCart.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...currentCart, { ...product, quantity }];
    });
  }, []);

  const addToCart = useCallback((product: Product) => addQuantity(product, 1), [addQuantity]);

  const changeQuantity = useCallback((productId: string, change: number) => {
    setCart((currentCart) => currentCart
      .map((item) => item.id === productId ? { ...item, quantity: item.quantity + change } : item)
      .filter((item) => item.quantity > 0));
  }, []);

  // Home, Categories, Orders and Profile themselves, with no category or product page open on top
  const atTabRoot = !(selectedMainCategory || selectedCategory || selectedProduct);

  // The tab pages have the cart bar, so a leftover "Added" notice is dropped there rather than popping up later
  useEffect(() => {
    if (atTabRoot && addedNotice) setAddedNotice(null);
  }, [atTabRoot, addedNotice]);

  const openCart = useCallback(() => {
    setCartScreenOpen(true);
  }, []);

  const openCheckout = useCallback(() => {
    setCheckoutOpen(true);
    setCartScreenOpen(false);
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const productById = useCallback(
    (productId: string) => products.find((product) => product.id === productId),
    [products],
  );

  // Adds a past order's items back to the cart in the same quantities (on top of anything already there) and opens
  // the cart. Products no longer in the catalogue are skipped; returns how many items were added.
  const reorder = useCallback((order: Order) => {
    const available = (order.items ?? [])
      .map((item) => ({ product: products.find((product) => product.id === item.productId), quantity: item.quantity }))
      .filter((entry): entry is { product: Product; quantity: number } => entry.product !== undefined);
    if (available.length === 0) return 0;

    setCart((currentCart) => {
      const nextCart = [...currentCart];
      for (const { product, quantity } of available) {
        const index = nextCart.findIndex((item) => item.id === product.id);
        if (index >= 0) nextCart[index] = { ...nextCart[index], quantity: nextCart[index].quantity + quantity };
        else nextCart.push({ ...product, quantity });
      }
      return nextCart;
    });
    setCartScreenOpen(true);
    return available.length;
  }, [products]);

  const handleOrderComplete = useCallback(() => {
    setCheckoutOpen(false);
    setCurrentOrder(null);
    setActiveTab('home');
  }, []);

  // From the order receipt straight to the Orders tab, where the new order is at the top
  const handleViewOrders = useCallback(() => {
    setCheckoutOpen(false);
    setCurrentOrder(null);
    setActiveTab('orders');
  }, []);

  const openCategory = useCallback((categoryId: string) => {
    setPreviousCategory(selectedCategory);
    setSearchText('');
    setSelectedCategory(categoryId);
  }, [selectedCategory]);

  // The main category whose subcategories fill the sidebar: the selected one's parent, or the selected one itself when "All" is chosen
  const sidebarParent = useMemo(() => {
    const selected = categories.find((category) => category.id === selectedCategory);
    if (!selected) return undefined;
    if (selected.parentId) return categories.find((category) => category.id === selected.parentId);
    return categories.some((category) => category.parentId === selected.id) ? selected : undefined;
  }, [categories, selectedCategory]);

  const siblingCategories = useMemo(
    () => (sidebarParent ? categories.filter((category) => category.parentId === sidebarParent.id) : []),
    [categories, sidebarParent],
  );

  // Product count per category; a main category also counts its subcategories' products
  const productCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of products) {
      counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1;
      const parentId = categories.find((category) => category.id === product.categoryId)?.parentId;
      if (parentId) counts[parentId] = (counts[parentId] ?? 0) + 1;
    }
    return counts;
  }, [products, categories]);

  // Switching from the sidebar replaces the current history entry so Back leaves the category instead of stepping through siblings
  const switchSubcategory = useCallback((categoryId: string) => {
    replaceNavigationRef.current = true;
    setSelectedCategory(categoryId);
    categoryScrollOffsetRef.current = 0;
    categoryListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleCategoriesScroll = useCallback((offset: number) => {
    categoriesScrollOffsetRef.current = offset;
  }, []);

  const handleCategoryScroll = useCallback((offset: number) => {
    categoryScrollOffsetRef.current = offset;
  }, []);

  const handleOpenProduct = useCallback((product: Product) => {
    setSelectedProduct(product);
  }, []);

  const handleCategoryBack = useCallback(() => {
    const savedOffset = categoriesScrollOffsetRef.current;
    setSelectedCategory(null);
    setSearchText('');
    categoryScrollOffsetRef.current = 0;
    setTimeout(() => {
      categoriesScrollRef.current?.scrollTo({ y: savedOffset, animated: false });
    }, 100);
  }, []);

  // One step back through the open screens; false when there is nothing to go back to. Used by the phone's back button and
  // by the voice assistant
  function goBackOneStep(): boolean {
    // If checkout is open, go back to cart
    if (checkoutOpen) {
      finishVoiceCheckout(null);
      setCheckoutOpen(false);
      setCartScreenOpen(true);
      return true;
    }
    // If cart is open, close it
    if (cartScreenOpen) {
      setCartScreenOpen(false);
      return true;
    }
    // If product detail is open, just close the product (stay on category page)
    if (selectedProduct) {
      const savedOffset = categoryScrollOffsetRef.current;
      setSelectedProduct(null);
      setTimeout(() => {
        categoryListRef.current?.scrollToOffset({ offset: savedOffset, animated: false });
      }, 100);
      return true;
    }
    // If a category is selected, go back to categories list
    if (selectedCategory) {
      const savedOffset = categoriesScrollOffsetRef.current;
      setSelectedCategory(null);
      setSearchText('');
      setTimeout(() => {
        categoriesScrollRef.current?.scrollTo({ y: savedOffset, animated: false });
      }, 100);
      return true;
    }
    // If a main category is open, go back to the main category list
    if (selectedMainCategory) {
      setSelectedMainCategory(null);
      return true;
    }
    // If on any other tab, go back to home
    if (activeTab !== 'home') {
      if (activeTab === 'categories') categoriesTabOffsetRef.current = categoriesScrollOffsetRef.current;
      setActiveTab('home');
      // Categories shares Home's scroll view, so start Home at the top rather than where Categories was
      categoriesScrollRef.current?.scrollTo({ y: 0, animated: false });
      return true;
    }
    return false;
  }

  function goBackToPreviousPage() {
    if (cartScreenOpen) {
      setCartScreenOpen(false);
    } else if (selectedProduct) {
      const savedOffset = categoryScrollOffsetRef.current;
      setSelectedProduct(null);
      setTimeout(() => {
        categoryListRef.current?.scrollToOffset({ offset: savedOffset, animated: false });
      }, 100);
    } else if (selectedCategory) {
      setSelectedCategory(null);
      setSearchText('');
    } else if (selectedMainCategory) {
      setSelectedMainCategory(null);
    }
  }

  function changeTab(tab: Tab) {
    if (activeTab === 'categories' && tab !== 'categories') {
      categoriesTabOffsetRef.current = categoriesScrollOffsetRef.current;
    }
    setCartScreenOpen(false);
    setActiveTab(tab);
    setSelectedMainCategory(null);
    setSelectedCategory(null);
    setSelectedProduct(null);
    if (tab === 'home' || tab === 'categories') {
      setSearchText('');
    }
    // Home and Categories share one scroll view. Home starts at the top; Categories returns to where you left it,
    // once its content has rendered (and remounted, when coming from Orders or Profile).
    // Tapping the tab you're already on scrolls back up smoothly
    if (tab === activeTab && (tab === 'home' || tab === 'categories')) {
      categoriesScrollRef.current?.scrollTo({ y: 0, animated: true });
    } else if (tab === 'home') {
      categoriesScrollRef.current?.scrollTo({ y: 0, animated: false });
    } else if (tab === 'categories') {
      const savedOffset = categoriesTabOffsetRef.current;
      setTimeout(() => {
        categoriesScrollRef.current?.scrollTo({ y: savedOffset, animated: false });
      }, 100);
    }
  }

  const mainScreen = activeTab === 'home' || activeTab === 'categories' ? (
    <View style={{ flex: 1 }}>
      <View style={styles.screenLayer}>
        <CategoriesScreen
          mode={activeTab === 'home' ? 'home' : 'categories'}
          covered={Boolean(selectedMainCategory || selectedCategory || selectedProduct)}
          cart={cart}
          onHeaderHeight={setShopHeaderHeight}
          onOpenProfile={() => changeTab('profile')}
          onOpenCategory={openCategory}
          searchText={searchText}
          onSearchChange={setSearchText}
          onAddToCart={addToCart}
          onChangeQuantity={changeQuantity}
          onOpenProduct={setSelectedProduct}
          scrollRef={categoriesScrollRef}
          onScroll={handleCategoriesScroll}
          categories={categories}
          products={products}
        />
      </View>
      {selectedMainCategory && (
        <View style={[styles.screenLayer, styles.screenOnTop]}>
          <SubcategoriesScreen
            mainCategory={categories.find((category) => category.id === selectedMainCategory)}
            categories={categories}
            onBack={() => setSelectedMainCategory(null)}
            onOpenCategory={openCategory}
          />
        </View>
      )}
      {selectedCategory && (
        <View style={[styles.screenLayer, styles.screenOnTop]}>
          <CategoryItemsScreen
            products={visibleProducts}
            allProducts={products}
            categories={categories}
            cart={cart}
            onBack={handleCategoryBack}
            onAdd={addToCart}
            onChangeQuantity={changeQuantity}
            onOpen={handleOpenProduct}
            categoryName={categories.find((category) => category.id === selectedCategory)?.name ?? 'Products'}
            listRef={categoryListRef}
            onScroll={handleCategoryScroll}
            sidebarParent={sidebarParent}
            siblingCategories={siblingCategories}
            productCounts={productCounts}
            selectedCategoryId={selectedCategory}
            onSelectCategory={switchSubcategory}
          />
        </View>
      )}
      {selectedProduct && (
        <View style={[styles.screenLayer, { zIndex: 2 }]}>
          {/* Keyed by product, so opening a similar product starts the page fresh at the top */}
          <ProductDetails
            key={selectedProduct.id}
            product={selectedProduct}
            onBack={goBackToPreviousPage}
            onAdd={addToCart}
            onChangeQuantity={changeQuantity}
            cart={cart}
            products={products}
            categories={categories}
            onOpenProduct={setSelectedProduct}
            onProductsChanged={reloadProducts}
          />
        </View>
      )}
    </View>
  ) : activeTab === 'gadi' ? (
    <NammaGadiScreen onBack={() => { setActiveTab('home'); }} />
  ) : activeTab === 'orders' ? (
    <OrdersScreen onBack={() => { setActiveTab('home'); }} onReorder={reorder} productById={productById} />
  ) : (
    <ProfileScreen
      onBack={() => { setActiveTab('home'); }}
      onOpenOrders={() => changeTab('orders')}
    />
  );

  // What the voice assistant can do; each one shows the matching screen, so the customer can follow along
  const voiceActions = {
    showProduct: (product: Product) => {
      setCheckoutOpen(false);
      setCartScreenOpen(false);
      if (activeTab !== 'home' && activeTab !== 'categories') setActiveTab('home');
      setSelectedProduct(product);
    },
    addProduct: addQuantity,
    setQuantity: (product: Product, quantity: number) => setCart((currentCart) => currentCart
      .map((item) => item.id === product.id ? { ...item, quantity } : item)
      .filter((item) => item.quantity > 0)),
    openCart: () => {
      setCheckoutOpen(false);
      setCartScreenOpen(true);
    },
    goTo: (tab: 'home' | 'categories' | 'orders') => {
      setCheckoutOpen(false);
      changeTab(tab);
    },
    goBack: goBackOneStep,
    startCheckout: (tell: (step: CheckoutStep) => Promise<void>) => new Promise<CheckoutOutcome>((resolve) => {
      tellCheckoutStepRef.current = tell;
      voiceCheckoutDoneRef.current = resolve;
      setVoiceCheckout(true);
      openCheckout();
    }),
  };

  // Out of checkout it goes back to the cart first, so the order can still be changed, or Home once it has been placed
  const openAssistant = () => {
    if (checkoutOpen) {
      if (cart.length > 0) goBackOneStep();
      else handleOrderComplete();
    }
    setVoiceOpen(true);
    setVoiceSmall(false);
  };

  // Home or Categories itself is on screen, with the yellow header
  const onShopTab = (activeTab === 'home' || activeTab === 'categories') && atTabRoot && !checkoutOpen && !cartScreenOpen;

  if (loading) {
    // The shape of Home in grey, so the page appears to fill in rather than pop in after a spinner
    return (
      <SafeAreaView style={styles.safeArea} accessibilityLabel="Loading KrishiCart">
        <HomeSkeleton />
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.centerContent]}>
        <Text style={styles.errorEmoji}>⚠️</Text>
        <Text style={styles.sectionTitle}>Connection Error</Text>
        <Text style={styles.mutedText}>{error}</Text>
        <Text style={styles.mutedText}>Make sure the backend server is running.</Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <BlurTargetView ref={pageRef} style={{ flex: 1 }}>
        <SafeAreaView style={styles.safeArea}>
          <StatusBar style="dark" />
          {/* Carries the yellow header up behind the phone's status bar on Home and Categories */}
          {onShopTab && (
            <SafeAreaView edges={['top']} pointerEvents="none" style={styles.statusBarHeader} />
          )}
          {checkoutOpen ? (
            <CheckoutScreen
              cart={cart}
              total={cartTotal}
              orderData={currentOrder}
              autopilot={voiceCheckout}
              onAutopilotStep={tellCheckoutStep}
          onAutopilotDone={finishVoiceCheckout}
              onPayingChange={setPaying}
              onBack={() => { finishVoiceCheckout(null); setCheckoutOpen(false); setCartScreenOpen(true); }}
              onOrderComplete={handleOrderComplete}
              onViewOrders={handleViewOrders}
              onClearCart={clearCart}
            />
          ) : cartScreenOpen ? (
            <CartScreen cart={cart} total={cartTotal} onChangeQuantity={changeQuantity} onBack={() => setCartScreenOpen(false)} onCheckout={() => { closeVoice(); openCheckout(); }} />
          ) : (
            // Pictures fly into the cart bar only while it is on screen
            <FlyToCartProvider targetVisible={atTabRoot}>
              {mainScreen}
              {/* Category and product pages are full screen; only the tab roots show the bottom bar, with the cart above it */}
              {atTabRoot && cartCount > 0 && <CartBar count={cartCount} onPress={openCart} />}
              {atTabRoot && <BottomNavigation activeTab={activeTab} onChange={changeTab} />}
              {!atTabRoot && addedNotice && (
                <AddedToCartBar
                  key={addedNotice.key}
                  name={addedNotice.name}
                  aboveProductBar={Boolean(selectedProduct)}
                  onViewCart={() => { setAddedNotice(null); openCart(); }}
                  onDone={() => setAddedNotice(null)}
                />
              )}
            </FlyToCartProvider>
          )}
        </SafeAreaView>
      </BlurTargetView>
      {/* The only way into the Assistant, on every page. Only a payment under way is left alone: opening it there would leave
          the payment page */}
      {(!voiceOpen || voiceSmall) && !paying && <AssistantBubble onPress={openAssistant} />}
      {voiceOpen && (
        <VoiceSystem
          products={products}
          categories={categories}
          cart={cart}
          productOnScreen={selectedProduct}
          small={voiceSmall}
          page={pageRef}
          // Checkout stays sharp: there the customer reads the order and pays
          blurPage={!checkoutOpen}
          topBarHeight={onShopTab ? shopHeaderHeight : BACK_BAR_HEIGHT}
          onSmallChange={setVoiceSmall}
          onBack={shrinkVoice}
          actions={voiceActions}
          onClose={closeVoice}
        />
      )}
    </View>
  );
}

type CategoryItemsScreenProps = {
  products: Product[];
  cart: CartItem[];
  onBack: () => void;
  onAdd: (product: Product) => void;
  onChangeQuantity: (productId: string, change: number) => void;
  onOpen: (product: Product) => void;
  categoryName: string;
  // The whole catalogue, for the header search
  allProducts: Product[];
  categories: Category[];
  listRef: React.RefObject<FlatListType<Product> | null>;
  onScroll: (offset: number) => void;
  sidebarParent?: Category;
  siblingCategories: Category[];
  productCounts: Record<string, number>;
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
};

function SubcategorySidebar({ items, productCounts, selectedId, onSelect }: { items: Category[]; productCounts: Record<string, number>; selectedId: string; onSelect: (categoryId: string) => void; }) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const itemLayouts = useRef<Record<string, { y: number; height: number }>>({});
  // Position of the white "tab" highlight behind the selected entry; it springs from entry to entry
  const highlightTop = useRef(new Animated.Value(0)).current;
  const highlightHeight = useRef(new Animated.Value(0)).current;
  const highlightPlaced = useRef(false);
  const [highlightVisible, setHighlightVisible] = useState(false);

  const moveHighlight = useCallback((animated: boolean) => {
    const layout = itemLayouts.current[selectedId];
    if (!layout) return;
    if (animated && highlightPlaced.current) {
      Animated.parallel([
        Animated.spring(highlightTop, { toValue: layout.y, useNativeDriver: false, friction: 8, tension: 70 }),
        Animated.spring(highlightHeight, { toValue: layout.height, useNativeDriver: false, friction: 8, tension: 70 }),
      ]).start();
    } else {
      highlightTop.setValue(layout.y);
      highlightHeight.setValue(layout.height);
      highlightPlaced.current = true;
      setHighlightVisible(true);
    }
    // Keep the selected entry in view, e.g. when the screen opens on a subcategory far down the list
    scrollRef.current?.scrollTo({ y: Math.max(0, layout.y - 120), animated });
  }, [selectedId, highlightTop, highlightHeight]);

  useEffect(() => { moveHighlight(true); }, [moveHighlight]);

  return (
    <ScrollView ref={scrollRef} style={styles.subcategorySidebar} contentContainerStyle={styles.subcategorySidebarContent} showsVerticalScrollIndicator={false}>
      {highlightVisible && (
        <Animated.View pointerEvents="none" style={[styles.sidebarHighlight, { top: highlightTop, height: highlightHeight }]}>
          <View style={styles.sidebarHighlightBar} />
        </Animated.View>
      )}
      {items.map((category) => {
        const active = category.id === selectedId;
        const count = productCounts[category.id] ?? 0;
        return (
          <Pressable
            key={category.id}
            onPress={() => onSelect(category.id)}
            onLayout={(event) => {
              const { y, height } = event.nativeEvent.layout;
              itemLayouts.current[category.id] = { y, height };
              if (active && !highlightPlaced.current) moveHighlight(false);
            }}
            style={({ pressed }) => [styles.sidebarItem, pressed && styles.sidebarItemPressed, count === 0 && !active && styles.sidebarItemEmpty]}
          >
            <View style={[styles.sidebarIconSquare, active && styles.sidebarIconSquareActive]}>
              {category.imageUrl
                ? <Image source={{ uri: category.imageUrl }} style={styles.categoryImage} resizeMode="cover" />
                : <Text style={styles.sidebarEmoji}>{category.icon}</Text>}
            </View>
            <Text numberOfLines={3} style={[styles.sidebarText, active && styles.sidebarTextActive]}>{category.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Saved product ids → products, skipping any no longer in the catalogue
function pickProducts(ids: string[], productsById: Map<string, Product>): Product[] {
  return ids.map((id) => productsById.get(id)).filter((product): product is Product => Boolean(product));
}

const ADDED_BAR_MS = 2500;

// Dark bar that slides up after an add: "Added <product>" with a View cart button, then slides away by itself.
// Only on category and product pages (the tab pages have CartBar); `aboveProductBar` lifts it above the product page's price bar
function AddedToCartBar({ name, aboveProductBar, onViewCart, onDone }: { name: string; aboveProductBar: boolean; onViewCart: () => void; onDone: () => void }) {
  const slide = useRef(new Animated.Value(0)).current;
  // Held in a ref so the parent re-rendering (new onDone each time) doesn't restart the timer
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const show = Animated.sequence([
      Animated.spring(slide, { toValue: 1, friction: 7, tension: 90, useNativeDriver }),
      Animated.delay(ADDED_BAR_MS),
      Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver }),
    ]);
    show.start(({ finished }) => { if (finished) onDoneRef.current(); });
    return () => show.stop();
  }, [slide]);

  return (
    <Animated.View
      style={[styles.addedBar, aboveProductBar && styles.addedBarAboveProductBar, {
        opacity: slide,
        transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
      }]}
    >
      <View style={styles.addedBarIcon}>
        <Ionicons name="checkmark" size={16} color="#173B2B" />
      </View>
      <Text numberOfLines={1} style={styles.addedBarText}>Added <Text style={styles.addedBarName}>{name}</Text></Text>
      <Pressable onPress={onViewCart} hitSlop={8} style={({ pressed }) => [styles.addedBarButton, pressed && { opacity: 0.8 }]}>
        <Text style={styles.addedBarButtonText}>View cart</Text>
        <Ionicons name="chevron-forward" size={14} color="#173B2B" />
      </Pressable>
    </Animated.View>
  );
}

// Small gold pill floating just above the bottom tabs while the cart has items: cart icon with an item-count badge
// and "View cart" with the number of items below it. It slides up when it appears; whenever the count goes up the cart gives a quick shake and the badge pops
function CartBar({ count, onPress }: { count: number; onPress: () => void }) {
  const slide = useRef(new Animated.Value(0)).current;
  const badgeScale = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const previousCount = useRef(count);

  useEffect(() => {
    Animated.spring(slide, { toValue: 1, friction: 8, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [slide]);

  // The landing spot for product pictures flying into the cart
  const flyToCart = useFlyToCart();
  const setCartTarget = flyToCart?.setCartTarget;
  const iconRef = useRef<HostInstance>(null);
  useEffect(() => {
    setCartTarget?.(iconRef.current);
    return () => setCartTarget?.(null);
  }, [setCartTarget]);

  useEffect(() => {
    if (count > previousCount.current) {
      const useNativeDriver = Platform.OS !== 'web';
      badgeScale.setValue(1.4);
      Animated.spring(badgeScale, { toValue: 1, friction: 4, tension: 160, useNativeDriver }).start();
      shake.setValue(0);
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver }),
        Animated.timing(shake, { toValue: -1, duration: 110, useNativeDriver }),
        Animated.timing(shake, { toValue: 0.5, duration: 90, useNativeDriver }),
        Animated.timing(shake, { toValue: 0, duration: 70, useNativeDriver }),
      ]).start();
    }
    previousCount.current = count;
  }, [count, badgeScale, shake]);

  const rotate = shake.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] });

  return (
    <Animated.View pointerEvents="box-none" style={[styles.cartBarSlot, { opacity: slide, transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`View cart, ${count} ${count === 1 ? 'item' : 'items'}`} style={({ pressed }) => [styles.cartBar, pressed && styles.cartBarPressed]}>
        <View ref={iconRef} collapsable={false} style={styles.cartBarIcon}>
          <Animated.View style={{ transform: [{ rotate }] }}>
            <MaterialCommunityIcons name="cart" size={28} color="#173B2B" />
          </Animated.View>
          <Animated.View style={[styles.cartCountBadge, { transform: [{ scale: badgeScale }] }]}>
            <Text style={styles.cartCountText}>{count > 99 ? '99+' : count}</Text>
          </Animated.View>
        </View>
        <View>
          <Text style={styles.cartBarAction}>View cart</Text>
          <Text style={styles.cartBarItems}>{count} {count === 1 ? 'item' : 'items'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#173B2B" />
      </Pressable>
    </Animated.View>
  );
}

// "New here? ₹50 off your first order" on Home, for anyone who may still use the coupon (it's applied in the cart).
// The gift icon gives a little wiggle every few seconds to catch the eye
function FirstOrderOfferStrip() {
  const { eligible } = useCoupon();
  const wiggle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(2600),
      Animated.timing(wiggle, { toValue: 1, duration: 90, useNativeDriver }),
      Animated.timing(wiggle, { toValue: -1, duration: 140, useNativeDriver }),
      Animated.timing(wiggle, { toValue: 1, duration: 140, useNativeDriver }),
      Animated.timing(wiggle, { toValue: 0, duration: 90, useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [wiggle]);

  if (eligible === false) return null;

  return (
    <View style={styles.offerStrip}>
      <Animated.View style={[styles.offerIcon, { transform: [{ rotate: wiggle.interpolate({ inputRange: [-1, 1], outputRange: ['-14deg', '14deg'] }) }] }]}>
        <MaterialCommunityIcons name="gift-outline" size={22} color="#173B2B" />
      </Animated.View>
      <View style={{ flex: 1 }}>
        <Text style={styles.offerTitle}>New here? Get ₹{FIRST_ORDER_COUPON.discount} off your first order</Text>
        <Text style={styles.offerSubtitle}>On orders of ₹{FIRST_ORDER_COUPON.minItemsTotal}+ · apply it in your cart</Text>
      </View>
      <View style={styles.offerCode}>
        <Text style={styles.offerCodeText}>{FIRST_ORDER_COUPON.code}</Text>
      </View>
    </View>
  );
}

// Logo, profile button and delivery PIN code: the part of the header that scrolls away on Home
function BrandBar({ onOpenProfile }: { onOpenProfile: () => void; }) {
  const { user } = useAuth();

  return (
    <>
      <View style={styles.headerRow}>
        <View style={styles.brandBox}>
          <Text style={styles.brandText}>Krishi</Text>
          <Text style={[styles.brandText, styles.brandAccent]}>Cart</Text>
        </View>

        <View style={{ flex: 1 }} />

        <Pressable onPress={onOpenProfile} accessibilityRole="button" accessibilityLabel="Profile" hitSlop={6} style={({ pressed }) => [styles.profileButton, pressed && styles.profileButtonPressed]}>
          {/* A plain outline person in the dark green of the header texts */}
          <MaterialCommunityIcons name="account-outline" size={25} color="#173B2B" />
        </Pressable>
      </View>

      {/* PIN code (once known) and when orders arrive */}
      <View style={styles.locationRow}>
        {user?.pinCode ? (
          <>
            {/* Line-style location pin: a teardrop (rotated square with one sharp corner) around a dot */}
            <View style={styles.locationIconSlot}>
              <View style={styles.locationPin}>
                <View style={styles.locationPinDot} />
              </View>
            </View>
            <Text style={styles.locationPinCode}>{user.pinCode}</Text>
            <View style={styles.locationDivider} />
          </>
        ) : null}
        <DeliveryPromiseInline />
        <LanguageButton />
      </View>
    </>
  );
}

// Line-style magnifying glass drawn from a ring and a rotated handle
function SearchIcon() {
  return (
    <View style={styles.searchIcon}>
      <View style={styles.searchIconLens} />
      <View style={styles.searchIconHandle} />
    </View>
  );
}

const SEARCH_HINTS = ['Search cement', 'Search tiles', 'Search tank', 'Search paint', 'Search pipe', 'Search LED'];
const SEARCH_HINT_MS = 2500;

// The search box on Home and Categories, whose hint keeps changing to another thing to search for while it is empty
function HintedSearchBox(props: Omit<React.ComponentProps<typeof SearchBox>, 'placeholder'>) {
  const [hint, setHint] = useState(0);
  const empty = props.searchText.length === 0;
  useEffect(() => {
    if (!empty) return;
    const timer = setInterval(() => setHint((current) => (current + 1) % SEARCH_HINTS.length), SEARCH_HINT_MS);
    return () => clearInterval(timer);
  }, [empty]);
  return <SearchBox {...props} placeholder={SEARCH_HINTS[hint]} />;
}

function SearchBox({ searchText, onSearchChange, placeholder, compact, autoFocus, onFocus, onBlur, onSubmit }: { searchText: string; onSearchChange: (text: string) => void; placeholder?: string; compact?: boolean; autoFocus?: boolean; onFocus?: () => void; onBlur?: () => void; onSubmit?: () => void; }) {
  return (
    <View style={[styles.searchWrap, compact && styles.searchWrapCompact]}>
      <SearchIcon />
      <TextInput
        value={searchText}
        onChangeText={onSearchChange}
        placeholder={placeholder}
        placeholderTextColor="#6B7771"
        autoFocus={autoFocus}
        onFocus={onFocus}
        onBlur={onBlur}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        style={[styles.searchInput, compact && styles.searchInputCompact]}
      />
      {searchText.length > 0 && (
        <Pressable onPress={() => onSearchChange('')} style={styles.searchClear}>
          <Text style={styles.searchClearText}>×</Text>
        </Pressable>
      )}
    </View>
  );
}

function CategoryGrid({ items, onPress }: { items: Category[]; onPress: (category: Category) => void; }) {
  // Group categories into rows of 3
  const categoryRows: Category[][] = [];
  for (let i = 0; i < items.length; i += 4) {
    categoryRows.push(items.slice(i, i + 4));
  }

  return (
    <>
      {categoryRows.map((rowItems, rowIndex) => (
        <View key={`row-${rowIndex}`} style={styles.categoryGridRow}>
          {rowItems.map((item) => (
            <Pressable key={item.id} onPress={() => onPress(item)} style={styles.categoryCard}>
              <View style={styles.categoryIconCircle}>
                {item.imageUrl
                  ? <Image source={{ uri: item.imageUrl }} style={styles.categoryImage} resizeMode="cover" />
                  : <Text style={styles.categoryEmoji}>{item.icon}</Text>}
              </View>
              {/* One size for every name; long ones wrap onto up to three lines instead of shrinking */}
              <Text numberOfLines={3} ellipsizeMode="tail" style={styles.categoryCardTitle}>{item.name}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </>
  );
}

function CategoriesScreen({ mode, covered, onHeaderHeight, cart, onOpenProfile, onOpenCategory, searchText, onSearchChange, onAddToCart, onChangeQuantity, onOpenProduct, scrollRef, onScroll, categories, products }: { mode: 'home' | 'categories'; covered: boolean; onHeaderHeight: (height: number) => void; cart: CartItem[]; onOpenProfile: () => void; onOpenCategory: (categoryId: string) => void; searchText: string; onSearchChange: (text: string) => void; onAddToCart: (product: Product) => void; onChangeQuantity: (productId: string, change: number) => void; onOpenProduct: (product: Product) => void; scrollRef: React.RefObject<ScrollViewInstance | null>; onScroll: (offset: number) => void; categories: Category[]; products: Product[]; }) {
  const searchingProducts = searchText.trim().length > 0;

  // Home rails: the biggest current discounts, and the most-sold products from the backend
  const weeklyDeals = useMemo(
    () => products.filter((product) => (product.discount ?? 0) > 0).sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0)).slice(0, 10),
    [products],
  );
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  // Personal rails from this device, in the order saved (newest first); products no longer in the catalogue drop out
  const { recentlyViewed, recentSearches, addRecentSearch, clearRecentSearches } = useSavedProducts();
  // Recent search chips show under the search bar while it is focused and empty
  const [searchFocused, setSearchFocused] = useState(false);
  const productsById = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const recentProducts = useMemo(() => pickProducts(recentlyViewed, productsById), [recentlyViewed, productsById]);
  // What a signed-in customer ordered before, newest first; cancelled orders don't count
  const { user, token } = useAuth();
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  useEffect(() => {
    setOrderedIds([]);
    if (!user || !token) return;
    let current = true;
    api.getUserOrders(token, user.id)
      .then((orders) => {
        if (!current) return;
        const ids = orders
          .filter((order) => order.orderStatus !== 'cancelled')
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .flatMap((order) => order.items.map((item) => item.productId));
        setOrderedIds([...new Set(ids)].slice(0, 10));
      })
      .catch((error) => console.error('Failed to load past orders:', error));
    return () => { current = false; };
  }, [user?.id, token]);
  const buyAgainProducts = useMemo(() => pickProducts(orderedIds, productsById), [orderedIds, productsById]);
  // Promotions managed in the admin dashboard; the built-in defaults show until (or if) they cannot be loaded
  const [promotions, setPromotions] = useState<HomePromotions>({
    tickerMessages: TICKER_MESSAGES,
    topAds: AD_SLIDES,
    bottomAds: BOTTOM_AD_SLIDES,
    tiles: AD_TILES,
    bottomTiles: BOTTOM_AD_TILES,
    offerTiles: OFFER_AD_TILES,
  });
  useEffect(() => {
    api.getPromotions().then(setPromotions).catch((error) => console.error('Failed to load promotions:', error));
  }, []);
  useEffect(() => {
    api.getBestSellers(10).then(setBestSellers).catch((error) => console.error('Failed to load best sellers:', error));
  }, []);

  // Header part heights, measured so the content can start below the floating header
  const showTicker = mode === 'home' && !searchingProducts && promotions.tickerMessages.length > 0;
  const [brandHeight, setBrandHeight] = useState(0);
  const [searchHeight, setSearchHeight] = useState(0);
  const [tickerHeight, setTickerHeight] = useState(0);
  const headerHeight = brandHeight + searchHeight + (showTicker ? tickerHeight : 0);
  useEffect(() => { onHeaderHeight(headerHeight); }, [headerHeight, onHeaderHeight]);
  const scrollY = useRef(new Animated.Value(0)).current;
  const collapseDistance = Math.max(brandHeight, 1);
  const headerTranslate = scrollY.interpolate({ inputRange: [0, collapseDistance], outputRange: [0, -brandHeight], extrapolate: 'clamp' });
  const headerFade = scrollY.interpolate({ inputRange: [0, collapseDistance * 0.7], outputRange: [1, 0], extrapolate: 'clamp' });
  const handleScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: false, listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => onScroll(event.nativeEvent.contentOffset.y) },
  ), [scrollY, onScroll]);

  const matchingProducts = searchingProducts
    ? products.filter((product) => {
        const searchWords = searchText.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
        const productText = (searchable(product.name) + ' ' + product.description + ' ' + (product.brand ?? '')).toLowerCase();
        return searchWords.every((word) => productText.includes(word));
      })
    : [];

  const nameMatches = (category: Category) => searchText.trim().length === 0 || searchable(category.name).toLowerCase().includes(searchText.trim().toLowerCase());

  // Main categories from database (exclude 'all' category)
  const mainCategories = categories.filter((category) => category.id !== 'all' && !category.parentId);
  const subcategoriesOf = (parentId: string) => categories.filter((category) => category.parentId === parentId);

  const visibleMainCategories = mainCategories.filter(nameMatches);
  const visibleSections = mainCategories
    .map((main) => ({ main, subcategories: subcategoriesOf(main.id).filter(nameMatches) }))
    .filter((section) => section.subcategories.length > 0);
  // Home shows only the headed sections from homeSections.ts, tiles under their front-page names; the database's own
  // main categories are not listed there (they stay on the Categories page)
  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const homeSections = HOME_SECTIONS.map((section) => ({
    key: `home-${section.title}`,
    title: section.title,
    items: section.tiles.flatMap((tile) => {
      const category = categoryById.get(tile.categoryId);
      return category ? [{ ...category, name: tile.name }] : [];
    }),
  })).filter((section) => section.items.length > 0);
  const hasVisibleCategories = mode === 'home' ? visibleMainCategories.length > 0 : visibleSections.length > 0;

  const getQuantity = (productId: string) => {
    const cartItem = cart.find((item) => item.id === productId);
    return cartItem ? cartItem.quantity : 0;
  };

  return (
    <View style={styles.page}>
      <ScrollView
        ref={scrollRef}
        // As wide as the screen, so the yellow behind the ads reaches its edges
        style={styles.fullWidth}
        contentContainerStyle={[styles.categorySections, styles.gutter, { paddingTop: headerHeight + HEADER_WAVE_HEIGHT + 8 }, cart.length > 0 ? styles.clearOfCartBar : styles.clearOfTabStrip]}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
      >
        {mode === 'home' && !searchingProducts && (
          <View style={[styles.fullWidth, styles.gutter, styles.topAds]}>
            <AdCarousel slides={promotions.topAds} />
            <FirstOrderOfferStrip />
          </View>
        )}

        {searchingProducts && matchingProducts.length > 0 && (
          <View style={styles.categorySection}>
            <View style={styles.searchResultHeader}>
              <BackButton onPress={() => onSearchChange('')} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, styles.headerTitle]}>Products</Text>
              </View>
            </View>
            <View style={styles.productGridWrap}>
              {matchingProducts.map((item) => (
                <ProductCard
                  key={item.id}
                  product={item}
                  quantity={getQuantity(item.id)}
                  onAdd={onAddToCart}
                  onChangeQuantity={onChangeQuantity}
                  // Opening a result counts as a finished search worth remembering
                  onOpen={(product) => { addRecentSearch(searchText); onOpenProduct(product); }}
                  compact
                />
              ))}
            </View>
          </View>
        )}

        {!searchingProducts && mode === 'home' && homeSections.map((section) => (
          <View key={section.key} style={styles.categorySection}>
            <Text style={[styles.sectionTitle, styles.categorySectionTitle]}>{section.title}</Text>
            <CategoryGrid items={section.items} onPress={(category) => onOpenCategory(category.id)} />
          </View>
        ))}

        {!searchingProducts && mode === 'home' && (
          <>
            <ProductRail
              title="Buy again"
              subtitle="From your past orders"
              products={buyAgainProducts}
              cart={cart}
              onAdd={onAddToCart}
              onChangeQuantity={onChangeQuantity}
              onOpen={onOpenProduct}
            />
            <ProductRail
              title="Recently viewed"
              subtitle="Pick up where you left off"
              products={recentProducts}
              cart={cart}
              onAdd={onAddToCart}
              onChangeQuantity={onChangeQuantity}
              onOpen={onOpenProduct}
            />
            <ProductRail
              title="Deals of the Week"
              subtitle="Biggest discounts, this week only"
              accessory={<DealsCountdown />}
              products={weeklyDeals}
              cart={cart}
              onAdd={onAddToCart}
              onChangeQuantity={onChangeQuantity}
              onOpen={onOpenProduct}
            />
            <ProductRail
              title="Most Selling Products"
              subtitle="What other customers are buying"
              products={bestSellers}
              cart={cart}
              onAdd={onAddToCart}
              onChangeQuantity={onChangeQuantity}
              onOpen={onOpenProduct}
            />
            {/* Reaches down to the end of the page, behind the bottom bar */}
            <View style={[styles.fullWidth, styles.gutter, styles.bottomAds, cart.length > 0 ? styles.bottomAdsWithCart : styles.bottomAdsWithoutCart]}>
              <AdGrid tiles={promotions.offerTiles ?? []} />
              <AdCarousel slides={promotions.bottomAds} />
            </View>
          </>
        )}

        {!searchingProducts && mode === 'categories' && visibleSections.map(({ main, subcategories }) => (
          <View key={main.id} style={styles.categorySection}>
            <Text style={[styles.sectionTitle, styles.categorySectionTitle]}>{main.name}</Text>
            <CategoryGrid items={subcategories} onPress={(category) => onOpenCategory(category.id)} />
          </View>
        ))}

        {searchingProducts && matchingProducts.length === 0 && !hasVisibleCategories && (
          <Text style={styles.emptyText}>No products or categories match your search.</Text>
        )}
      </ScrollView>

      {/* Floats over the content (which is padded to start below it), so hiding parts of it never resizes the scroll area.
          Scrolling slides the whole header up by the logo row's height, leaving the search bar pinned at the top,
          while the running note (Home only) fades out over the same distance.
          Not rendered at all while a category or product page is open on top, so it can never show through it. */}
      {!covered && (
        <Animated.View style={[styles.floatingHeader, { transform: [{ translateY: headerTranslate }] }]}>
          <Animated.View style={[styles.floatingHeaderBrand, { opacity: headerFade }]} onLayout={(event) => setBrandHeight(event.nativeEvent.layout.height)}>
            <BrandBar onOpenProfile={onOpenProfile} />
          </Animated.View>
          <View style={styles.floatingHeaderSearch} onLayout={(event) => setSearchHeight(event.nativeEvent.layout.height)}>
            {/* Hidden behind the running note on Home until that fades out */}
            <HeaderWave />
            <HintedSearchBox
              searchText={searchText}
              onSearchChange={onSearchChange}
              onFocus={() => setSearchFocused(true)}
              // Hidden a moment later, so tapping a chip still lands before the chips disappear
              onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
              onSubmit={() => addRecentSearch(searchText)}
            />
            {searchFocused && !searchingProducts && recentSearches.length > 0 && (
              <View style={styles.recentSearches}>
                <View style={styles.recentSearchesHeader}>
                  <Text style={styles.recentSearchesTitle}>Recent searches</Text>
                  <Pressable onPress={clearRecentSearches} hitSlop={8}>
                    <Text style={styles.recentSearchesClear}>Clear</Text>
                  </Pressable>
                </View>
                <View style={styles.recentSearchChips}>
                  {recentSearches.map((search) => (
                    <Pressable key={search} onPress={() => onSearchChange(search)} style={({ pressed }) => [styles.recentSearchChip, pressed && { opacity: 0.7 }]}>
                      <Ionicons name="time-outline" size={13} color="#738078" />
                      <Text style={styles.recentSearchChipText}>{search}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>
          {showTicker && (
            <Animated.View pointerEvents="none" style={[styles.floatingHeaderTicker, { opacity: headerFade }]} onLayout={(event) => setTickerHeight(event.nativeEvent.layout.height)}>
              <PromoTicker messages={promotions.tickerMessages} />
              <HeaderWave />
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

function SubcategoriesScreen({ mainCategory, categories, onBack, onOpenCategory }: { mainCategory?: Category; categories: Category[]; onBack: () => void; onOpenCategory: (categoryId: string) => void; }) {
  const subcategories = categories.filter((category) => category.parentId === mainCategory?.id);

  return (
    <View style={styles.page}>
      <View style={[styles.pageTopBar, styles.categoryTopBar]}>
        <BackButton onPress={onBack} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.sectionTitle, styles.headerTitle]}>{mainCategory?.name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.categorySections} showsVerticalScrollIndicator={false}>
        <CategoryGrid items={subcategories} onPress={(category) => onOpenCategory(category.id)} />
      </ScrollView>
    </View>
  );
}

const CategoryItemsScreen = memo(function CategoryItemsScreen(props: CategoryItemsScreenProps) {
  const getQuantity = (productId: string) => {
    const cartItem = props.cart.find((item) => item.id === productId);
    return cartItem ? cartItem.quantity : 0;
  };
  const showSidebar = props.sidebarParent !== undefined && props.siblingCategories.length > 0;

  // A subcategory holds only a few products, so the search covers the whole main category (every subcategory in the
  // side column), and falls back to the whole store when nothing there matches. Switching category starts a fresh search
  const [query, setQuery] = useState('');
  // The header shows only a search icon until it is tapped; the box then takes the category name's place
  const [searchOpen, setSearchOpen] = useState(false);
  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };
  useEffect(closeSearch, [props.selectedCategoryId]);
  const search = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return null;

    const categoryById = new Map(props.categories.map((category) => [category.id, category]));
    // Every typed word must appear in the product's name, description, brand or category name
    const matches = (product: Product) => {
      const category = categoryById.get(product.categoryId);
      const haystack = [searchable(product.name), product.description, product.brand ?? '', searchable(category?.name ?? '')].join(' ').toLowerCase();
      return words.every((word) => haystack.includes(word));
    };

    const mainCategoryId = props.sidebarParent?.id ?? props.selectedCategoryId;
    const inMainCategory = (product: Product) => {
      const category = categoryById.get(product.categoryId);
      return product.categoryId === mainCategoryId || category?.parentId === mainCategoryId;
    };

    const local = props.allProducts.filter((product) => inMainCategory(product) && matches(product));
    if (local.length > 0) return { products: local, everywhere: false };
    return { products: props.allProducts.filter(matches), everywhere: true };
  }, [query, props.allProducts, props.categories, props.sidebarParent, props.selectedCategoryId]);
  const products = search ? search.products : props.products;
  const mainCategoryName = props.sidebarParent?.name ?? props.categoryName;

  return (
    <View style={styles.page}>
      <View style={[styles.pageTopBar, styles.categoryTopBar]}>
        {searchOpen ? (
          <>
            <BackButton onPress={closeSearch} label="Close search" />
            <View style={styles.categoryItemsSearch}>
              <SearchBox searchText={query} onSearchChange={setQuery} placeholder="Search products" compact autoFocus />
            </View>
          </>
        ) : (
          <>
            <BackButton onPress={props.onBack} />
            {/* Inside a subcategory the header names its main category; the side column shows which subcategory is open */}
            <Text numberOfLines={1} style={styles.categoryItemsTitle}>{mainCategoryName}</Text>
            <Pressable onPress={() => setSearchOpen(true)} accessibilityRole="button" accessibilityLabel="Search products" style={({ pressed }) => [styles.categorySearchButton, pressed && { opacity: 0.5 }]}>
              <View style={styles.categorySearchIcon}><SearchIcon /></View>
            </Pressable>
          </>
        )}
      </View>

      <View style={styles.categoryItemsBody}>
        {/* Other subcategories of the same main category, for switching without going back */}
        {showSidebar && props.sidebarParent && (
          <SubcategorySidebar
            items={props.siblingCategories}
            productCounts={props.productCounts}
            selectedId={props.selectedCategoryId}
            onSelect={props.onSelectCategory}
          />
        )}

        <FlatList
          ref={props.listRef}
          style={{ flex: 1 }}
          data={products}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={showSidebar ? styles.sidebarProductRow : styles.productRow}
          contentContainerStyle={[styles.productList, showSidebar && styles.sidebarProductList]}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              quantity={getQuantity(item.id)}
              onAdd={props.onAdd}
              onChangeQuantity={props.onChangeQuantity}
              onOpen={props.onOpen}
              fullBleedImage
              style={styles.gridProductCard}
            />
          )}
          ListHeaderComponent={search?.everywhere && search.products.length > 0
            ? <Text style={styles.searchScopeNote}>No matches in {mainCategoryName}. Showing results from all categories.</Text>
            : undefined}
          ListEmptyComponent={<Text style={styles.emptyText}>{search ? `No products match "${query.trim()}".` : 'No products in this category yet.'}</Text>}
          onScroll={(event) => props.onScroll(event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
        />
      </View>
    </View>
  );
});

type UPIApp = {
  id: string;
  name: string;
  icon: string;
  packageName: string;
  scheme: string;
};

const UPI_APPS: UPIApp[] = [
  { id: 'gpay', name: 'Google Pay', icon: '🟢', packageName: 'com.google.android.apps.nbu.paisa.user', scheme: 'gpay' },
  { id: 'phonepe', name: 'PhonePe', icon: '🟣', packageName: 'com.phonepe.app', scheme: 'phonepe' },
  { id: 'paytm', name: 'Paytm', icon: '🔵', packageName: 'net.one97.paytm', scheme: 'paytmmp' },
  { id: 'bhim', name: 'BHIM', icon: '🟠', packageName: 'in.org.npci.upiapp', scheme: 'upi' },
];


// The last delivery pin, with the address it was for
const LAST_DROP_PIN_KEY = 'krishicart:last-drop-pin';

function CheckoutScreen({ cart, total, orderData, autopilot, onAutopilotStep, onAutopilotDone, onPayingChange, onBack, onOrderComplete, onViewOrders, onClearCart }: {
  cart: CartItem[];
  total: number;
  orderData: CreateOrderResponse | null;
  // Moves through the summary and saved address by itself and stops at the payment method, which is always the customer's
  // own choice: it never places the order
  autopilot: boolean;
  // Told about each page; the next one comes when the promise is done
  onAutopilotStep: (step: CheckoutStep) => Promise<void>;
  onAutopilotDone: (outcome: CheckoutOutcome) => void;
  // From placing the order until it is paid for
  onPayingChange: (paying: boolean) => void;
  onBack: () => void;
  onOrderComplete: () => void;
  onViewOrders: () => void;
  onClearCart: () => void;
}) {
  const { user, token } = useAuth();
  const [loading, setLoading] = useState(false);
  // How the order comes: the vehicles the shop uses, and the one picked. Until the customer picks, the smallest that fits
  const [vehicles, setVehicles] = useState<VehicleType[]>([]);
  const [pickedVehicleId, setPickedVehicleId] = useState<string | null>(null);
  // Where the order goes on the map, and how far that is from the shop; the delivery charge goes by it.
  // distanceKm stays null until pinned, or while the shop isn't on the map yet (then charges are as before)
  const [dropPin, setDropPin] = useState<PinnedPlace | null>(null);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [quoting, setQuoting] = useState(false);
  useEffect(() => {
    api.getVehicleTypes().then(setVehicles).catch(() => setVehicles([]));
  }, []);
  const load = useMemo(() => estimateLoad(cart.map((item) => ({ name: item.name, unit: item.unit, quantity: item.quantity }))), [cart]);
  const picked = vehicles.find((vehicle) => vehicle.id === pickedVehicleId && vehicleFits(vehicle, load));
  const deliveryVehicle = picked ?? vehicles.find((vehicle) => vehicleFits(vehicle, load)) ?? vehicles[vehicles.length - 1] ?? null;
  // `total` is the items at selling price; the server adds the same delivery charge for the same vehicle and takes off
  // the same coupon discount in the order it creates
  const deliveryFee = total > 0 ? vehicleDeliveryFee(deliveryVehicle, total, distanceKm) : 0;
  const coupon = useCoupon();
  const couponDiscount = coupon.applied && coupon.eligible !== false ? firstOrderDiscountFor(total) : 0;
  const referralBonus = referralBonusFor(total, couponDiscount, coupon.referralBonus);
  const creditUsed = creditUsableFor(coupon.creditBalance, total + deliveryFee - couponDiscount - referralBonus);
  const toPay = total + deliveryFee - couponDiscount - referralBonus - creditUsed;
  const [paymentStep, setPaymentStep] = useState<'review' | 'address' | 'selectPayment' | 'creating' | 'payment' | 'submitted' | 'success'>('review');
  const [order, setOrder] = useState<CreateOrderResponse | null>(orderData);
  // UPI payment details; null for cash on delivery, whose orders never reach the payment screens
  const payment = order?.payment ?? null;
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'UPI' | 'COD'>('UPI');
  const [selectedUPIApp, setSelectedUPIApp] = useState<string | null>(null);

  // Delivery address state
  const [deliveryName, setDeliveryName] = useState(user?.fullName || '');
  const [deliveryMobile, setDeliveryMobile] = useState(user?.mobileNumber || '');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [deliveryPinCode, setDeliveryPinCode] = useState(user?.pinCode || '');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);

  // Fetch saved addresses when component mounts
  useEffect(() => {
    if (user && token) {
      api.getSavedAddresses(token, user.id)
        .then(setSavedAddresses)
        .catch(console.error);
    }
  }, [user, token]);

  // The last pin is kept with the address it was for, and comes back when that address is used again
  useEffect(() => {
    AsyncStorage.getItem(LAST_DROP_PIN_KEY).then((stored) => {
      const saved = stored ? JSON.parse(stored) as { address: string; pin: PinnedPlace } : null;
      if (saved && saved.address === deliveryAddress.trim()) setDropPin((current) => current ?? saved.pin);
    }).catch(() => {});
    // Only when the address changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryAddress]);

  useEffect(() => {
    if (!dropPin || !token) {
      setDistanceKm(null);
      return;
    }
    let current = true;
    setQuoting(true);
    api.deliveryQuote(token, dropPin)
      .then((quote) => {
        if (!current) return;
        setDistanceKm(quote.distanceKm);
        AsyncStorage.setItem(LAST_DROP_PIN_KEY, JSON.stringify({ address: deliveryAddress.trim(), pin: dropPin })).catch(() => {});
      })
      .catch((err) => {
        if (!current) return;
        setDropPin(null);
        showMessage('Location', err instanceof Error ? err.message : 'Could not work out the distance');
      })
      .finally(() => { if (current) setQuoting(false); });
    return () => { current = false; };
    // The address is only saved alongside; a new pin is what asks again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropPin, token]);

  const handleProceedToAddress = () => {
    setPaymentStep('address');
  };

  // What is wrong with the delivery details, as a title and message, or null when they are complete
  const deliveryProblem = (): [string, string] | null => {
    if (!deliveryName.trim() || !deliveryMobile.trim() || !deliveryAddress.trim() || !deliveryPinCode.trim()) {
      return ['Missing Details', 'Please fill in all delivery details'];
    }
    if (deliveryMobile.length < 10) return ['Invalid Mobile', 'Please enter a valid 10-digit mobile number'];
    if (deliveryPinCode.length < 6) return ['Invalid PIN Code', 'Please enter a valid 6-digit PIN code'];
    return null;
  };

  const handleProceedToPayment = () => {
    if (quoting) return;
    const problem = deliveryProblem();
    if (problem) showMessage(...problem);
    else setPaymentStep('selectPayment');
  };

  // What is on screen now, for after the Assistant has finished speaking
  const onScreen = useRef({ toPay, deliveryProblem, delivery: '' });
  onScreen.current = { toPay, deliveryProblem, delivery: [deliveryName, deliveryMobile, deliveryAddress, deliveryPinCode].join('|') };
  useEffect(() => {
    if (!autopilot) return;
    // The customer may go on by hand while the Assistant still speaks
    let onThisPage = true;
    const goOn = async () => {
      if (paymentStep === 'review') {
        await onAutopilotStep({ at: 'review' });
        if (onThisPage) setPaymentStep('address');
      } else if (paymentStep === 'address') {
        if (onScreen.current.deliveryProblem()) return onAutopilotDone({ at: 'address' });
        const { delivery } = onScreen.current;
        await onAutopilotStep({ at: 'address', name: deliveryName, address: deliveryAddress, pinCode: deliveryPinCode });
        if (!onThisPage) return;
        // Someone changing the address mustn't lose the page under their fingers
        if (onScreen.current.delivery !== delivery) onAutopilotDone(null);
        else setPaymentStep('selectPayment');
      } else if (paymentStep === 'selectPayment') {
        await onAutopilotStep({ at: 'payment', toPay: onScreen.current.toPay });
        if (onThisPage) onAutopilotDone({ at: 'payment', toPay: onScreen.current.toPay });
      } else onAutopilotDone(null);
    };
    // The Assistant was closed
    goOn().catch(() => {});
    return () => { onThisPage = false; };
    // Once for each page, whatever else changes on it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autopilot, paymentStep]);

  const paying = paymentStep === 'creating' || paymentStep === 'payment' || paymentStep === 'submitted';
  useEffect(() => {
    onPayingChange(paying);
    return () => onPayingChange(false);
  }, [paying, onPayingChange]);

  const handlePlaceOrder = async () => {
    if (!user || !token) {
      showMessage('Error', 'Please sign in to place an order');
      return;
    }

    setPaymentStep('creating');
    setLoading(true);

    try {
      // Only what and how many: the server prices the order from the catalogue
      const orderItems = cart.map(item => ({
        productId: item.id,
        quantity: item.quantity,
      }));

      const result = await api.createOrder(token, {
        userName: deliveryName,
        userMobile: deliveryMobile,
        deliveryAddress: deliveryAddress,
        pinCode: deliveryPinCode,
        paymentMethod: selectedPaymentMethod,
        items: orderItems,
        couponCode: couponDiscount > 0 ? FIRST_ORDER_COUPON.code : undefined,
        vehicleTypeId: deliveryVehicle?.id,
        dropLat: dropPin?.lat,
        dropLng: dropPin?.lng,
      });

      setOrder(result);
      // The order exists on the server now, so the cart must be emptied for both payment methods
      onClearCart();
      // Used up: no longer the first order, and the credit balance has gone down
      if (couponDiscount > 0) coupon.setApplied(false);
      if (couponDiscount > 0 || referralBonus > 0 || creditUsed > 0) coupon.refresh();

      if (selectedPaymentMethod === 'COD') {
        setPaymentStep('success');
      } else {
        setPaymentStep('payment');
      }
    } catch (err) {
      showMessage('Error', err instanceof Error ? err.message : 'Failed to create order');
      setPaymentStep('selectPayment');
      // The server may have refused the coupon or changed the credit (e.g. an order was placed elsewhere); check again
      if (couponDiscount > 0 || referralBonus > 0 || creditUsed > 0) coupon.refresh();
    } finally {
      setLoading(false);
    }
  };

  // The server now has the payment as submitted; mirror that so the receipt shows it
  const markSubmitted = () => {
    setOrder((current) => current && { ...current, order: { ...current.order, paymentStatus: 'submitted' } });
  };

  const handleOpenUPI = async (appId?: string) => {
    if (!order || !payment?.upiLink || !token) return;
    const orderId = order.order.id;

    try {
      let upiLink = payment.upiLink;

      // If a specific app is selected, try to use its scheme
      if (appId && Platform.OS !== 'web') {
        const app = UPI_APPS.find(a => a.id === appId);
        if (app && app.scheme !== 'upi') {
          // Replace upi:// with the app-specific scheme
          upiLink = upiLink.replace('upi://', `${app.scheme}://`);
        }
      }

      const supported = await Linking.canOpenURL(upiLink);
      if (supported) {
        await Linking.openURL(upiLink);
        await api.markPaymentSubmitted(token, orderId);
        markSubmitted();
        setPaymentStep('submitted');
      } else {
        // Fallback to generic UPI link
        const genericSupported = await Linking.canOpenURL(payment.upiLink);
        if (genericSupported) {
          await Linking.openURL(payment.upiLink);
          await api.markPaymentSubmitted(token, orderId);
          markSubmitted();
          setPaymentStep('submitted');
        } else {
          showMessage('UPI App Not Found', 'Please install a UPI app (Google Pay, PhonePe, Paytm, etc.) to complete the payment.');
        }
      }
    } catch (err) {
      showMessage('Error', 'Failed to open UPI app');
    }
  };

  const handlePaymentDone = () => {
    setPaymentStep('success');
  };

  if (paymentStep === 'success' && order) {
    return <OrderConfirmationScreen order={order.order} onViewOrders={onViewOrders} onContinueShopping={onOrderComplete} />;
  }

  if (paymentStep === 'submitted') {
    return (
      <View style={[styles.page, styles.centerContent]}>
        <Text style={{ fontSize: 48, marginBottom: 20 }}>💸</Text>
        <Text style={styles.sectionTitle}>Complete Payment</Text>
        <Text style={[styles.mutedText, { textAlign: 'center', marginHorizontal: 20 }]}>
          If you've completed the payment in your UPI app, tap the button below.
        </Text>

        <View style={checkoutStyles.paymentInfo}>
          <Text style={checkoutStyles.paymentLabel}>Amount to Pay</Text>
          <Text style={checkoutStyles.paymentAmount}>₹{payment?.amount}</Text>
          <Text style={[styles.mutedText, { marginTop: 8 }]}>
            Transaction Note: {payment?.transactionNote}
          </Text>
        </View>

        <Pressable onPress={handlePaymentDone} style={[styles.checkoutButton, { marginTop: 24, width: '100%' }]}>
          <Text style={styles.checkoutText}>I've Completed Payment</Text>
        </Pressable>

        <Pressable onPress={() => handleOpenUPI(selectedUPIApp || undefined)} style={[checkoutStyles.secondaryButton, { marginTop: 12 }]}>
          <Text style={checkoutStyles.secondaryButtonText}>Open UPI App Again</Text>
        </Pressable>
      </View>
    );
  }

  if (paymentStep === 'payment' && order && payment) {
    return (
      <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.detailHeader}>
          <BackButton onPress={onOrderComplete} />
          <Text style={styles.title}>Pay with UPI</Text>
          <View style={{ width: 36 }} />
        </View>

        <View style={checkoutStyles.orderCard}>
          <Text style={checkoutStyles.orderTitle}>Order #{order.order.id}</Text>
          <Text style={styles.mutedText}>{order.order.items.length} items • ₹{payment.amount}</Text>
        </View>

        <View style={checkoutStyles.paymentCard}>
          <Text style={checkoutStyles.cardTitle}>Pay Manually via UPI</Text>

          <Text style={[styles.mutedText, { textAlign: 'center', marginBottom: 16 }]}>
            Open any UPI app and send payment to:
          </Text>

          <View style={checkoutStyles.upiIdBox}>
            <Text style={checkoutStyles.upiIdText}>{payment.upiId}</Text>
            <Pressable
              onPress={async () => {
                await Clipboard.setStringAsync(payment.upiId);
                showMessage('Copied!', 'UPI ID copied to clipboard');
              }}
              style={checkoutStyles.copyButton}
            >
              <Text style={checkoutStyles.copyButtonText}>Copy</Text>
            </Pressable>
          </View>

          <View style={checkoutStyles.amountBox}>
            <Text style={checkoutStyles.amountLabel}>Amount to Pay</Text>
            <Text style={checkoutStyles.amountValue}>₹{payment.amount}</Text>
          </View>

          <View style={checkoutStyles.instructionsBox}>
            <Text style={checkoutStyles.instructionsTitle}>Steps:</Text>
            <Text style={checkoutStyles.instructionStep}>1. Open GPay / PhonePe / Paytm</Text>
            <Text style={checkoutStyles.instructionStep}>2. Tap "Send Money" or "Pay"</Text>
            <Text style={checkoutStyles.instructionStep}>3. Enter UPI ID: {payment.upiId}</Text>
            <Text style={checkoutStyles.instructionStep}>4. Enter amount: ₹{payment.amount}</Text>
            <Text style={checkoutStyles.instructionStep}>5. Complete payment</Text>
          </View>

          <Pressable onPress={handlePaymentDone} style={checkoutStyles.upiButton}>
            <Text style={checkoutStyles.upiButtonText}>I've Completed Payment</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const useSavedAddress = () => {
    if (user) {
      setDeliveryName(user.fullName);
      setDeliveryMobile(user.mobileNumber);
      setDeliveryAddress(user.address);
      setDeliveryPinCode(user.pinCode);
    }
  };

  const selectSavedAddress = (addr: SavedAddress) => {
    setDeliveryName(addr.userName);
    setDeliveryMobile(addr.userMobile);
    setDeliveryAddress(addr.deliveryAddress);
    setDeliveryPinCode(addr.pinCode);
  };

  if (paymentStep === 'address') {
    const hasSavedAddress = user?.address && user?.pinCode;
    // Filter out addresses that match the profile address
    const filteredOrderAddresses = savedAddresses.filter(addr =>
      !(addr.deliveryAddress === user?.address && addr.pinCode === user?.pinCode)
    );
    const hasOrderAddresses = filteredOrderAddresses.length > 0;

    return (
      <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.detailHeader}>
          <BackButton onPress={() => setPaymentStep('review')} />
          <Text style={styles.title}>Delivery Address</Text>
          <View style={{ width: 36 }} />
        </View>

        <View style={checkoutStyles.section}>
          <Text style={checkoutStyles.sectionTitle}>Enter Delivery Details</Text>

          <View style={checkoutStyles.inputGroup}>
            <Text style={checkoutStyles.inputLabel}>Full Name *</Text>
            <TextInput
              style={checkoutStyles.input}
              value={deliveryName}
              onChangeText={setDeliveryName}
              placeholder="Enter your full name"
              placeholderTextColor="#999"
            />
          </View>

          <View style={checkoutStyles.inputGroup}>
            <Text style={checkoutStyles.inputLabel}>Mobile Number *</Text>
            <TextInput
              style={checkoutStyles.input}
              value={deliveryMobile}
              onChangeText={setDeliveryMobile}
              placeholder="10-digit mobile number"
              placeholderTextColor="#999"
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>

          <View style={checkoutStyles.inputGroup}>
            <Text style={checkoutStyles.inputLabel}>Delivery Address *</Text>
            <TextInput
              style={[checkoutStyles.input, { height: 80, textAlignVertical: 'top' }]}
              value={deliveryAddress}
              onChangeText={setDeliveryAddress}
              placeholder="House no, Street, Area, City"
              placeholderTextColor="#999"
              multiline
              numberOfLines={3}
            />
          </View>

          <View style={checkoutStyles.inputGroup}>
            <Text style={checkoutStyles.inputLabel}>PIN Code *</Text>
            <TextInput
              style={checkoutStyles.input}
              value={deliveryPinCode}
              onChangeText={setDeliveryPinCode}
              placeholder="6-digit PIN code"
              placeholderTextColor="#999"
              keyboardType="numeric"
              maxLength={6}
            />
          </View>
        </View>

        {(hasSavedAddress || hasOrderAddresses) && (
          <View style={checkoutStyles.section}>
            <Text style={checkoutStyles.sectionTitle}>Or Use Saved Address</Text>

            {/* Profile Address */}
            {hasSavedAddress && (
              <Pressable
                onPress={useSavedAddress}
                style={[checkoutStyles.savedAddressCard, { marginBottom: 10 }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Text style={checkoutStyles.savedAddressName}>{user?.fullName}</Text>
                    <View style={checkoutStyles.addressTag}><Text style={checkoutStyles.addressTagText}>Profile</Text></View>
                  </View>
                  <Text style={checkoutStyles.savedAddressText}>{user?.address}</Text>
                  <Text style={checkoutStyles.savedAddressText}>PIN: {user?.pinCode} • Mobile: {user?.mobileNumber}</Text>
                </View>
                <View style={checkoutStyles.useButtonSmall}>
                  <Text style={checkoutStyles.useButtonText}>Use</Text>
                </View>
              </Pressable>
            )}

            {/* Previously Used Addresses from Orders */}
            {filteredOrderAddresses.map((addr, index) => (
              <Pressable
                key={index}
                onPress={() => selectSavedAddress(addr)}
                style={[checkoutStyles.savedAddressCard, { marginBottom: 10, backgroundColor: '#FFF9E6', borderColor: '#F59E0B' }]}
              >
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                    <Text style={checkoutStyles.savedAddressName}>{addr.userName}</Text>
                    <View style={[checkoutStyles.addressTag, { backgroundColor: '#FEF3C7' }]}><Text style={[checkoutStyles.addressTagText, { color: '#92400E' }]}>Recent</Text></View>
                  </View>
                  <Text style={checkoutStyles.savedAddressText}>{addr.deliveryAddress}</Text>
                  <Text style={checkoutStyles.savedAddressText}>PIN: {addr.pinCode} • Mobile: {addr.userMobile}</Text>
                </View>
                <View style={[checkoutStyles.useButtonSmall, { backgroundColor: '#F59E0B' }]}>
                  <Text style={checkoutStyles.useButtonText}>Use</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        <View style={checkoutStyles.section}>
          <Text style={checkoutStyles.sectionTitle}>Pin your delivery location</Text>
          <Text style={styles.mutedText}>The delivery charge goes by the distance from the shop. Without a pin, a bigger vehicle charges its base fare and the shop calls you about the rest.</Text>
          <LocationPicker
            title="Delivery location"
            value={dropPin}
            token={token}
            onChange={setDropPin}
            onFound={(place) => { if (!deliveryAddress.trim()) setDeliveryAddress(place.address); }}
          />
          {quoting && <Text style={[styles.mutedText, { marginTop: 8 }]}>Working out the distance…</Text>}
          {!quoting && dropPin && distanceKm !== null && (
            <Text style={[styles.mutedText, { marginTop: 8 }]}>
              {Number(distanceKm.toFixed(1))} km from the shop · delivery {deliveryFee > 0 ? `₹${deliveryFee}` : 'FREE'} by {deliveryVehicle?.name ?? 'two-wheeler'}
            </Text>
          )}
        </View>

        <Pressable onPress={handleProceedToPayment} disabled={quoting} style={[styles.checkoutButton, quoting && { opacity: 0.6 }]}>
          <Text style={styles.checkoutText}>Continue to Payment</Text>
        </Pressable>
      </ScrollView>
    );
  }

  if (paymentStep === 'selectPayment') {
    return (
      <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.detailHeader}>
          <BackButton onPress={() => setPaymentStep('address')} />
          <Text style={styles.title}>Payment Method</Text>
          <View style={{ width: 36 }} />
        </View>

        <View style={checkoutStyles.section}>
          <Text style={checkoutStyles.sectionTitle}>Select Payment Method</Text>

          {/* UPI Payment Option */}
          <Pressable
            onPress={() => setSelectedPaymentMethod('UPI')}
            style={[
              checkoutStyles.paymentOptionCard,
              selectedPaymentMethod === 'UPI' && checkoutStyles.paymentOptionSelected
            ]}
          >
            <Text style={checkoutStyles.paymentOptionIcon}>📱</Text>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={checkoutStyles.paymentOptionName}>UPI Payment</Text>
              <Text style={styles.mutedText}>GPay, PhonePe, Paytm, BHIM & more</Text>
            </View>
            {selectedPaymentMethod === 'UPI' && (
              <View style={checkoutStyles.checkCircle}>
                <Text style={checkoutStyles.checkMark}>✓</Text>
              </View>
            )}
          </Pressable>

          {/* Cash on Delivery Option */}
          <Pressable
            onPress={() => setSelectedPaymentMethod('COD')}
            style={[
              checkoutStyles.paymentOptionCard,
              selectedPaymentMethod === 'COD' && checkoutStyles.paymentOptionSelected
            ]}
          >
            <Text style={checkoutStyles.paymentOptionIcon}>💵</Text>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={checkoutStyles.paymentOptionName}>Cash on Delivery</Text>
              <Text style={styles.mutedText}>Pay when your order arrives</Text>
            </View>
            {selectedPaymentMethod === 'COD' && (
              <View style={checkoutStyles.checkCircle}>
                <Text style={checkoutStyles.checkMark}>✓</Text>
              </View>
            )}
          </Pressable>
        </View>

        <View style={checkoutStyles.totalSection}>
          <View style={checkoutStyles.totalRow}>
            <Text style={styles.mutedText}>Order Total</Text>
            <Text style={checkoutStyles.totalValue}>₹{total}</Text>
          </View>
          <View style={checkoutStyles.totalRow}>
            <Text style={styles.mutedText}>Delivery{deliveryVehicle ? ` (${deliveryVehicle.name}${distanceKm !== null ? `, ${Number(distanceKm.toFixed(1))} km` : ''})` : ''}</Text>
            <Text style={deliveryFee > 0 ? checkoutStyles.totalValue : { color: '#2E7D32', fontWeight: '400' }}>{deliveryFee > 0 ? `₹${deliveryFee}` : 'FREE'}</Text>
          </View>
          {couponDiscount > 0 && (
            <View style={checkoutStyles.totalRow}>
              <Text style={styles.mutedText}>Coupon ({FIRST_ORDER_COUPON.code})</Text>
              <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{couponDiscount}</Text>
            </View>
          )}
          {referralBonus > 0 && (
            <View style={checkoutStyles.totalRow}>
              <Text style={styles.mutedText}>Referral bonus</Text>
              <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{referralBonus}</Text>
            </View>
          )}
          {creditUsed > 0 && (
            <View style={checkoutStyles.totalRow}>
              <Text style={styles.mutedText}>Krishi credit</Text>
              <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{creditUsed}</Text>
            </View>
          )}
          <View style={[checkoutStyles.totalRow, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E0E0E0' }]}>
            <Text style={checkoutStyles.grandTotalLabel}>Total to Pay</Text>
            <Text style={checkoutStyles.grandTotal}>₹{toPay}</Text>
          </View>
        </View>

        <Pressable
          onPress={handlePlaceOrder}
          style={[styles.checkoutButton, loading && { opacity: 0.6 }]}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.checkoutText}>
              {selectedPaymentMethod === 'COD' ? 'Place Order (Pay on Delivery)' : 'Place Order & Pay'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 100 }}>
      <View style={styles.detailHeader}>
        <BackButton onPress={onBack} />
        <Text style={styles.title}>Checkout</Text>
        <View style={{ width: 36 }} />
      </View>

      <View style={checkoutStyles.section}>
        <Text style={checkoutStyles.sectionTitle}>Order Summary ({cart.length} items)</Text>
        {cart.map((item) => (
          <View key={item.id} style={checkoutStyles.orderItem}>
            <View style={checkoutStyles.orderItemImage}>
              {item.imageUrl ? (
                <Image source={{ uri: item.imageUrl }} style={{ width: 40, height: 40 }} resizeMode="contain" />
              ) : (
                <Text style={{ fontSize: 10, color: '#999' }}>No img</Text>
              )}
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={checkoutStyles.orderItemName}>{item.name}</Text>
              <Text style={[styles.mutedText, { color: PRODUCT_DULL }]}>{item.unit} × {item.quantity}</Text>
            </View>
            <Text style={checkoutStyles.orderItemPrice}>₹{sellingPrice(item) * item.quantity}</Text>
          </View>
        ))}
      </View>

      {vehicles.length > 0 && (
        <DeliveryVehiclePicker vehicles={vehicles} load={load} itemsTotal={total} distanceKm={distanceKm} selectedId={deliveryVehicle?.id ?? null} onSelect={setPickedVehicleId} />
      )}

      <View style={checkoutStyles.totalSection}>
        <View style={checkoutStyles.totalRow}>
          <Text style={styles.mutedText}>Subtotal</Text>
          <Text style={checkoutStyles.totalValue}>₹{total}</Text>
        </View>
        <View style={checkoutStyles.totalRow}>
          <Text style={styles.mutedText}>Delivery{deliveryVehicle ? ` (${deliveryVehicle.name}${distanceKm !== null ? `, ${Number(distanceKm.toFixed(1))} km` : ''})` : ''}</Text>
          <Text style={deliveryFee > 0 ? checkoutStyles.totalValue : { color: '#2E7D32', fontWeight: '400' }}>{deliveryFee > 0 ? `₹${deliveryFee}` : 'FREE'}</Text>
        </View>
        {couponDiscount > 0 && (
          <View style={checkoutStyles.totalRow}>
            <Text style={styles.mutedText}>Coupon ({FIRST_ORDER_COUPON.code})</Text>
            <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{couponDiscount}</Text>
          </View>
        )}
        {referralBonus > 0 && (
          <View style={checkoutStyles.totalRow}>
            <Text style={styles.mutedText}>Referral bonus</Text>
            <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{referralBonus}</Text>
          </View>
        )}
        {creditUsed > 0 && (
          <View style={checkoutStyles.totalRow}>
            <Text style={styles.mutedText}>Krishi credit</Text>
            <Text style={{ color: '#2E7D32', fontWeight: '700' }}>− ₹{creditUsed}</Text>
          </View>
        )}
        <View style={[checkoutStyles.totalRow, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E0E0E0' }]}>
          <Text style={checkoutStyles.grandTotalLabel}>Total</Text>
          <Text style={checkoutStyles.grandTotal}>₹{toPay}</Text>
        </View>
      </View>

      <Pressable
        onPress={handleProceedToAddress}
        style={styles.checkoutButton}
      >
        <Text style={styles.checkoutText}>Add Delivery Address</Text>
      </Pressable>
    </ScrollView>
  );
}

const checkoutStyles = StyleSheet.create({
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#173B2B', marginBottom: 12 },
  addressCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16 },
  addressName: { fontSize: 16, fontWeight: '700', color: '#173B2B' },
  addressText: { fontSize: 14, color: '#5F6F66', marginTop: 4 },
  orderItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, marginBottom: 8 },
  orderItemImage: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E8EDF2', alignItems: 'center', justifyContent: 'center' },
  orderItemName: { fontSize: 14, fontWeight: '700', color: PRODUCT_MAIN },
  orderItemPrice: { fontSize: 15, fontWeight: '700', color: PRODUCT_MAIN },
  paymentMethodCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, borderWidth: 2, borderColor: '#2E7D32' },
  paymentMethodName: { fontSize: 15, fontWeight: '700', color: '#173B2B' },
  totalSection: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, marginBottom: 24 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  totalValue: { fontSize: 15, fontWeight: '600', color: '#173B2B' },
  grandTotalLabel: { fontSize: 18, fontWeight: '700', color: '#173B2B' },
  grandTotal: { fontSize: 22, fontWeight: '700', color: '#173B2B' },
  orderCard: { backgroundColor: '#E8F5E9', borderRadius: 12, padding: 16, marginBottom: 24 },
  orderTitle: { fontSize: 18, fontWeight: '700', color: '#173B2B' },
  paymentCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 },
  cardTitle: { fontSize: 18, fontWeight: '700', color: '#173B2B', marginBottom: 16 },
  upiDetails: { backgroundColor: '#F8F8F8', borderRadius: 12, padding: 16, marginBottom: 20 },
  upiRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  upiLabel: { fontSize: 13, color: '#738078' },
  upiValue: { fontSize: 14, fontWeight: '600', color: '#173B2B' },
  upiAmount: { fontSize: 20, fontWeight: '700', color: '#173B2B' },
  upiButton: { backgroundColor: '#5F259F', borderRadius: 12, paddingVertical: 16, alignItems: 'center' },
  upiButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  paymentInfo: { backgroundColor: '#F8F8F8', borderRadius: 12, padding: 20, marginTop: 24, alignItems: 'center', width: '100%' },
  paymentLabel: { fontSize: 14, color: '#738078' },
  paymentAmount: { fontSize: 32, fontWeight: '700', color: '#173B2B', marginTop: 8 },
  secondaryButton: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#E0E0E0', width: '100%' },
  secondaryButtonText: { color: '#173B2B', fontSize: 15, fontWeight: '700' },
  // Payment options
  paymentOptionCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, marginBottom: 12, borderWidth: 2, borderColor: '#E0E0E0' },
  paymentOptionSelected: { borderColor: '#2E7D32', backgroundColor: '#F0FFF4' },
  paymentOptionIcon: { fontSize: 28 },
  paymentOptionName: { fontSize: 16, fontWeight: '700', color: '#173B2B' },
  checkCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#2E7D32', alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  // UPI Apps Grid
  upiAppsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 },
  upiAppCard: { width: '48%', backgroundColor: '#F8F8F8', borderRadius: 12, padding: 16, alignItems: 'center', marginBottom: 12 },
  upiAppIcon: { fontSize: 32, marginBottom: 8 },
  upiAppName: { fontSize: 14, fontWeight: '600', color: '#173B2B' },
  // Divider
  divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#E0E0E0' },
  dividerText: { paddingHorizontal: 16, color: '#738078', fontSize: 12, fontWeight: '400' },
  // Input styles
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 14, fontWeight: '600', color: '#173B2B', marginBottom: 8 },
  input: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, fontSize: 16, color: '#173B2B', borderWidth: 1, borderColor: '#E0E0E0' },
  // Saved address styles
  savedAddressCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8F5E9', borderRadius: 12, padding: 16, borderWidth: 2, borderColor: '#2E7D32' },
  savedAddressName: { fontSize: 16, fontWeight: '700', color: '#173B2B', marginBottom: 4 },
  savedAddressText: { fontSize: 13, color: '#5F6F66', marginTop: 2 },
  useButtonSmall: { backgroundColor: '#2E7D32', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  useButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  addressTag: { backgroundColor: '#E8F5E9', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  addressTagText: { color: '#2E7D32', fontSize: 12, fontWeight: '700' },
  // Manual payment styles
  upiIdBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0F8FF', borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 2, borderColor: '#2E7D32', borderStyle: 'dashed' },
  upiIdText: { flex: 1, fontSize: 18, fontWeight: '700', color: '#173B2B', textAlign: 'center' },
  copyButton: { backgroundColor: '#2E7D32', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  copyButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  amountBox: { backgroundColor: '#E8F5E9', borderRadius: 12, padding: 20, alignItems: 'center', marginBottom: 20 },
  amountLabel: { fontSize: 14, color: '#738078', marginBottom: 4 },
  amountValue: { fontSize: 36, fontWeight: '700', color: '#173B2B' },
  instructionsBox: { backgroundColor: '#FFF9E6', borderRadius: 12, padding: 16, marginBottom: 20 },
  instructionsTitle: { fontSize: 14, fontWeight: '700', color: '#173B2B', marginBottom: 8 },
  instructionStep: { fontSize: 13, color: '#5F6F66', marginBottom: 4, paddingLeft: 4 },
});

type VariantGroups = Record<string, string[]>;

const MAX_SIMILAR = 10;

// Other products from the same subcategory first, then the rest of its main category; best rated first within each
function similarProducts(product: Product, products: Product[], categories: Category[]): Product[] {
  const parentOf = (categoryId: string) => categories.find((category) => category.id === categoryId)?.parentId ?? categoryId;
  const mainCategoryId = parentOf(product.categoryId);
  const byRating = (a: Product, b: Product) => Number(b.rating ?? 0) - Number(a.rating ?? 0);
  const others = products.filter((other) => other.id !== product.id);
  const sameSubcategory = others.filter((other) => other.categoryId === product.categoryId).sort(byRating);
  const sameMainCategory = others.filter((other) => other.categoryId !== product.categoryId && parentOf(other.categoryId) === mainCategoryId).sort(byRating);
  return [...sameSubcategory, ...sameMainCategory].slice(0, MAX_SIMILAR);
}

// Opens the phone's share sheet (WhatsApp, SMS, ...); browsers without one get the text copied instead
async function shareProduct(product: Product) {
  const discount = product.discount ? ` (${product.discount}% OFF)` : '';
  const message = `${product.name}${product.unit ? ` – ${product.unit}` : ''} for ₹${sellingPrice(product)}${discount} on KrishiCart`;
  try {
    await Share.share({ message, title: product.name });
  } catch {
    await Clipboard.setStringAsync(message);
    showMessage('Copied', 'Product details copied. Paste them anywhere to share.');
  }
}

function ProductDetails({ product, onBack, onAdd, onChangeQuantity, cart, products, categories, onOpenProduct, onProductsChanged }: { product: Product; onBack: () => void; onAdd: (product: Product) => void; onChangeQuantity: (productId: string, change: number) => void; cart: CartItem[]; products: Product[]; categories: Category[]; onOpenProduct: (product: Product) => void; onProductsChanged: () => void }) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [fullProduct, setFullProduct] = useState<Product | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  useEffect(() => {
    setLoading(true);
    api.getProduct(product.id)
      .then((fetchedProduct) => {
        setFullProduct(fetchedProduct);
        setImages(fetchedProduct.images || []);
        if (fetchedProduct.variants) {
          try {
            const parsed: VariantGroups = JSON.parse(fetchedProduct.variants);
            const initialSelections: Record<string, string> = {};
            Object.entries(parsed).forEach(([name, options]) => {
              if (options.length > 0) {
                initialSelections[name] = options[0];
              }
            });
            setSelectedVariants(initialSelections);
          } catch {
            setSelectedVariants({});
          }
        }
      })
      .catch(() => {
        setImages([]);
        setFullProduct(null);
      })
      .finally(() => setLoading(false));
  }, [product.id]);

  const variantGroups: VariantGroups = useMemo(() => {
    if (!fullProduct?.variants) return {};
    try {
      return JSON.parse(fullProduct.variants);
    } catch {
      return {};
    }
  }, [fullProduct?.variants]);

  const variantEntries = Object.entries(variantGroups);
  const hasVariants = variantEntries.length > 0;
  const hasDiscount = Boolean(product.discount && product.discount > 0);
  const originalPrice = product.price;
  const price = sellingPrice(product);

  const selectedSummary = Object.values(selectedVariants).filter(Boolean).join(', ');

  const selectVariant = (groupName: string, option: string) => {
    setSelectedVariants(prev => ({ ...prev, [groupName]: option }));
  };

  const cartItem = cart.find(item => item.id === product.id);
  const quantity = cartItem ? cartItem.quantity : 0;
  const similar = useMemo(() => similarProducts(product, products, categories), [product, products, categories]);
  // The freshly fetched product carries the latest rating; a new review refreshes it here and on every card
  const rated = fullProduct ?? product;
  const refreshRating = () => {
    api.getProduct(product.id).then(setFullProduct).catch(() => {});
    onProductsChanged();
  };

  // The top bar and the price and add bar sit outside the scroll view, so both stay pinned while the details scroll between them
  return (
    <View style={styles.detailScreen}>
      <View style={styles.pageTopBar}>
        <BackButton onPress={onBack} />
        <Text style={[styles.title, { flex: 1, marginLeft: 12 }]}>Product details</Text>
        <Pressable
          onPress={() => shareProduct(product)}
          accessibilityLabel="Share product"
          style={({ pressed }) => [styles.roundButton, pressed && { transform: [{ scale: 0.9 }] }]}
        >
          <Ionicons name="share-social-outline" size={20} color="#173B2B" />
        </Pressable>
      </View>

      <ScrollView style={styles.page} contentContainerStyle={{ paddingBottom: 20, paddingTop: 14 }}>
        {loading ? (
          <Skeleton height={280} radius={16} style={styles.detailImageSkeleton} />
        ) : (
          <ImageCarousel images={images} mainImageUrl={product.imageUrl} />
        )}

        <View style={styles.detailContent}>
          {rated.brand ? <Text style={styles.detailBrand}>{rated.brand}</Text> : null}
          <Text style={styles.detailName}>{product.name}</Text>
          <Text style={styles.unit}>{product.unit}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.detailPrice}>₹{price}</Text>
            {hasDiscount && (
              <>
                <Text style={styles.originalPrice}>₹{originalPrice}</Text>
                <View style={styles.discountBadgeSmall}>
                  <Text style={styles.discountTextSmall}>{product.discount}% OFF</Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.detailRating}>
            ★ {rated.rating} rating{rated.reviewCount ? ` · ${rated.reviewCount} ${rated.reviewCount === 1 ? 'review' : 'reviews'}` : ''}
          </Text>
          {isLowStock(product) && <Text style={styles.detailLowStock}>Hurry, only {product.stock} left in stock</Text>}
          <DeliveryPromiseLine style={styles.detailDeliveryPromise} />
          <TrustStrip />
          <AskShop onWhatsApp={() => chatWithShop(product.name)} />

          {variantEntries.map(([groupName, options]) => (
            <View key={groupName} style={styles.variantSection}>
              <Text style={styles.variantSectionTitle}>{groupName}</Text>
              <View style={styles.variantOptions}>
                {options.map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => selectVariant(groupName, option)}
                    style={[
                      styles.variantOption,
                      selectedVariants[groupName] === option && styles.variantOptionSelected
                    ]}
                  >
                    <Text style={[
                      styles.variantOptionText,
                      selectedVariants[groupName] === option && styles.variantOptionTextSelected
                    ]}>{option}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}

          <Text style={styles.description}>{product.description}</Text>

          <SpecificationsTable specifications={rated.specifications ?? []} />

          <ReviewsSection productId={product.id} onReviewSaved={refreshRating} />

          <View style={styles.similarSection}>
            <ProductRail
              title="Similar products"
              subtitle="More from this category"
              products={similar}
              cart={cart}
              onAdd={onAdd}
              onChangeQuantity={onChangeQuantity}
              onOpen={onOpenProduct}
            />
          </View>
        </View>
      </ScrollView>

      <View style={styles.detailFooterFixed}>
        <View style={styles.footerLeft}>
          {hasVariants && selectedSummary && (
            <Text style={styles.selectedSummary}>{selectedSummary}</Text>
          )}
          <View style={styles.footerPriceRow}>
            <Text style={styles.footerPrice}>₹{price}</Text>
            {hasDiscount && (
              <>
                <Text style={styles.footerOriginalPrice}>₹{originalPrice}</Text>
                <View style={styles.footerDiscountBadge}>
                  <Text style={styles.footerDiscountText}>{product.discount}% OFF</Text>
                </View>
              </>
            )}
          </View>
          <Text style={styles.gstText}>Including GST</Text>
        </View>
        <View style={styles.detailAddControl}>
          <AddToCartControl
            size="large"
            quantity={quantity}
            onAdd={() => onAdd(product)}
            onChangeQuantity={(change) => onChangeQuantity(product.id, change)}
          />
        </View>
      </View>
    </View>
  );
}

// The product's details as a two-column table with light stripes; hidden when the shop has not filled any in
function SpecificationsTable({ specifications }: { specifications: ProductSpecification[] }) {
  if (!specifications.length) return null;
  return (
    <View style={styles.specSection}>
      <Text style={styles.variantSectionTitle}>Specifications</Text>
      <View style={styles.specTable}>
        {specifications.map((spec, index) => (
          <View key={`${spec.label}-${index}`} style={[styles.specRow, index % 2 === 0 && styles.specRowStriped, index > 0 && styles.specRowDivider]}>
            <Text style={styles.specLabel}>{spec.label}</Text>
            <Text style={styles.specValue}>{spec.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

// Every tab has a rounded background behind its icon and label: pale with an outline icon when idle, soft gold with a
// filled dark green icon when selected. NammaGadi (book a goods vehicle) uses a truck, which Ionicons doesn't have
type NavTab = { key: Tab; label: string } & (
  | { family: 'ionicons'; icon: IoniconName; activeIcon: IoniconName }
  | { family: 'material'; icon: MaterialIconName; activeIcon: MaterialIconName }
);
const NAV_TABS: NavTab[] = [
  { key: 'home', family: 'ionicons', icon: 'home-outline', activeIcon: 'home', label: 'Home' },
  { key: 'categories', family: 'ionicons', icon: 'grid-outline', activeIcon: 'grid', label: 'Categories' },
  { key: 'orders', family: 'ionicons', icon: 'bag-handle-outline', activeIcon: 'bag-handle', label: 'Orders' },
  { key: 'gadi', family: 'material', icon: 'truck-outline', activeIcon: 'truck', label: 'NammaGadi' },
];
const navNativeDriver = Platform.OS !== 'web';

function BottomNavigation({ activeTab, onChange }: { activeTab: Tab; onChange: (tab: Tab) => void }) {
  return (
    <View style={styles.bottomNav}>
      {NAV_TABS.map((tab) => (
        <NavTabButton key={tab.key} tab={tab} active={activeTab === tab.key} onPress={() => onChange(tab.key)} />
      ))}
    </View>
  );
}

// A tab that shrinks a little while pressed. When it becomes the selected one, its gold background grows in from the middle
// and the icon gives one gentle bounce; when it loses the selection the gold fades away
function NavTabButton({ tab, active, onPress }: { tab: NavTab; active: boolean; onPress: () => void }) {
  const press = useRef(new Animated.Value(0)).current;
  const on = useRef(new Animated.Value(active ? 1 : 0)).current;
  const bounce = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(on, { toValue: active ? 1 : 0, friction: 8, tension: 90, useNativeDriver: navNativeDriver }).start();
    if (active) {
      bounce.setValue(0.85);
      Animated.spring(bounce, { toValue: 1, friction: 4, tension: 120, useNativeDriver: navNativeDriver }).start();
    }
  }, [active, on, bounce]);

  const pressTo = (value: number) => Animated.spring(press, { toValue: value, friction: 6, tension: 200, useNativeDriver: navNativeDriver }).start();

  return (
    <Pressable onPress={onPress} onPressIn={() => pressTo(1)} onPressOut={() => pressTo(0)} style={styles.navItem} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={tab.label}>
      <Animated.View style={[styles.navTile, { transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }) }] }]}>
        <Animated.View style={[styles.navActivePill, { opacity: on, transform: [{ scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]} />
        <Animated.View style={{ transform: [{ scale: bounce }] }}>
          {tab.family === 'material' ? (
            <MaterialCommunityIcons name={active ? tab.activeIcon : tab.icon} size={24} color={active ? '#173B2B' : '#7A8A82'} />
          ) : (
            <Ionicons name={active ? tab.activeIcon : tab.icon} size={24} color={active ? '#173B2B' : '#7A8A82'} />
          )}
        </Animated.View>
        {/* The whole word always shows: on narrow phones the label shrinks a little instead of being cut off */}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.navLabel, active && styles.navLabelActive]}>{tab.label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.centerContent]}>
        <ActivityIndicator size="large" color="#2E7D32" />
        <Text style={styles.loadingText}>Loading...</Text>
      </SafeAreaView>
    );
  }

  // Nothing of the shop can be seen without signing in
  return isAuthenticated ? <MainApp /> : <AuthGate />;
}

export default function App() {
  // The logo intro plays over the app while it starts up underneath
  const [showIntro, setShowIntro] = useState(true);
  const hideIntro = useCallback(() => setShowIntro(false), []);

  return (
    <LanguageProvider>
    <SafeAreaProvider>
      {/* On wide web screens the app stays phone-width and centred; on phones the frame is simply full screen */}
      <View style={styles.webBackdrop}>
        <View style={styles.appFrame}>
          <AuthProvider>
            <SavedProductsProvider>
              <CouponProvider>
                <AppContent />
              </CouponProvider>
            </SavedProductsProvider>
          </AuthProvider>
          {showIntro && <SplashIntro onDone={hideIntro} />}
        </View>
      </View>
    </SafeAreaProvider>
    </LanguageProvider>
  );
}

// Behind the ads: the shop's yellow, but paler
const ADS_YELLOW = '#FFE478';
// About the height of the bar with the back button on the other pages
const BACK_BAR_HEIGHT = 64;
// The shop's yellow
const HEADER_YELLOW = '#FFD60A';

const styles = StyleSheet.create({
  safeArea: { backgroundColor: '#FFFFFF', flex: 1 },
  // 100dvh tracks the visible area as mobile browser toolbars show and hide, so the bottom bar is never hidden behind them
  webBackdrop: { alignItems: 'center', backgroundColor: '#E9ECEF', flex: 1, ...(Platform.OS === 'web' ? { height: '100dvh' as unknown as number, overflow: 'hidden' } : null) },
  appFrame: { backgroundColor: '#FFFFFF', flex: 1, maxWidth: 480, overflow: 'hidden', width: '100%' },
  page: { backgroundColor: '#FFFFFF', flex: 1, paddingHorizontal: SCREEN_GUTTER },
  screenLayer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF' },
  screenOnTop: { zIndex: 1 },
  // Floating header (Home and Categories); left/right match the page gutter so the search bar lines up with the content. Vertical spacing:
  // 24 above the logo, 10 between PIN code and search bar (2 + 8), 10 between search bar and running note (8 + 2)
  // Yellow from edge to edge; each part pads its own content to the page gutter
  // Undoes the page's side margins, and gives them back to what is inside
  fullWidth: { marginHorizontal: -SCREEN_GUTTER },
  gutter: { paddingHorizontal: SCREEN_GUTTER },
  // The header's yellow runs out softly behind the first ads, starting under the header's wave, and comes back behind the last
  topAds: { backgroundImage: `linear-gradient(to bottom, ${ADS_YELLOW}, #FFFFFF)`, marginTop: -(HEADER_WAVE_HEIGHT + 8), paddingTop: HEADER_WAVE_HEIGHT + 8 },
  bottomAds: { backgroundImage: `linear-gradient(to bottom, #FFFFFF, ${ADS_YELLOW})`, paddingTop: 12 },
  bottomAdsWithCart: { marginBottom: -158, paddingBottom: 158 },
  bottomAdsWithoutCart: { marginBottom: -106, paddingBottom: 106 },
  floatingHeader: { left: 0, position: 'absolute', right: 0, top: 0, zIndex: 2 },
  floatingHeaderBrand: { backgroundColor: HEADER_YELLOW, paddingBottom: 2, paddingHorizontal: SCREEN_GUTTER, paddingTop: 24 },
  floatingHeaderSearch: { backgroundColor: HEADER_YELLOW, paddingBottom: 10, paddingHorizontal: SCREEN_GUTTER, paddingTop: 8 },
  // No side padding: the running note has no box of its own, so it runs from edge to edge
  floatingHeaderTicker: { backgroundColor: HEADER_YELLOW, paddingBottom: 10 },
  statusBarHeader: { backgroundColor: HEADER_YELLOW, left: 0, position: 'absolute', right: 0, top: 0 },
  headerRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  // Dark green "Krishi", green "Cart"
  // A yellow rounded box behind the name; its left edge lines up with the search bar, and it is 42 tall, centred beside the 48 profile button.
  brandBox: { alignItems: 'baseline', backgroundColor: LOGO_YELLOW, borderRadius: 9, flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 6 },
  brandText: { color: '#173B2B', fontSize: 23, fontWeight: '800', letterSpacing: 0.4, lineHeight: 30 },
  brandAccent: { color: '#1B7F3A', marginLeft: 1 },
  // First-order offer on Home: pale gold card with a dashed edge, the code in a dark pill
  offerStrip: { alignItems: 'center', backgroundColor: '#FFF8DC', borderColor: '#F2C94C', borderRadius: 14, borderStyle: 'dashed', borderWidth: 1.5, flexDirection: 'row', gap: 10, marginBottom: 16, marginTop: 4, paddingHorizontal: 12, paddingVertical: 10 },
  offerIcon: { alignItems: 'center', backgroundColor: '#FFE58A', borderRadius: 12, height: 38, justifyContent: 'center', width: 38 },
  offerTitle: { color: '#173B2B', fontSize: 13, fontWeight: '700', lineHeight: 18 },
  offerSubtitle: { color: '#5F6F66', fontSize: 12, lineHeight: 17, marginTop: 1 },
  offerCode: { backgroundColor: '#173B2B', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  offerCodeText: { color: '#FFC107', fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  categoryHeading: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  greeting: { color: '#738078', fontSize: 13 },
  title: { color: '#173B2B', fontSize: 21, fontWeight: '700', lineHeight: 28 },
  categoryIntro: { color: '#8ca796', fontSize: 15, lineHeight: 22, marginBottom: 20, marginTop: 22 },
  // No extra bottom padding: the bottom bar takes its own space, and each section already ends with its own bottom margin
  categorySections: { paddingTop: 12 },
  categorySection: { marginBottom: 22 },
  categorySectionTitle: { fontSize: 14, fontWeight: '700', lineHeight: 18, marginBottom: 8 },
  productGridWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  sectionTitle: { color: '#1D2B27', fontSize: 22, fontWeight: '700', marginBottom: 14 },
  categoryGridRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', rowGap: 12 },
  categoryCard: { alignItems: 'center', justifyContent: 'flex-start', margin: 3, width: '23%' },
  categoryIconCircle: { alignItems: 'center', aspectRatio: 1, backgroundColor: '#F8FBFE', borderColor: '#E2E5EA', borderRadius: 18, borderWidth: 1, justifyContent: 'center', overflow: 'hidden', width: '100%' },
  categoryImage: { height: '100%', width: '100%' },
  categoryEmoji: { fontSize: 40 },
  // Same size on every tile; room for three lines keeps all rows the same height under the same-size icon squares
  categoryCardTitle: { color: '#173B2B', fontSize: 11, fontWeight: '600', lineHeight: 14, marginTop: 5, minHeight: 42, textAlign: 'center', width: '100%', includeFontPadding: false },
  unit: { color: PRODUCT_DULL, fontSize: 13, marginTop: 3 },
  // A circle in the logo box's soft yellow, sitting a little higher than the logo
  profileButton: { alignItems: 'center', backgroundColor: LOGO_YELLOW, borderRadius: 16, height: 32, justifyContent: 'center', marginTop: -10, width: 32 },
  profileButtonPressed: { opacity: 0.5 },
  // Floats above the page
  addedBar: { alignItems: 'center', backgroundColor: '#173B2B', borderRadius: 14, bottom: 16, boxShadow: '0px 8px 20px rgba(23, 59, 43, 0.35)', elevation: 10, flexDirection: 'row', gap: 10, left: 14, paddingHorizontal: 12, paddingVertical: 10, position: 'absolute', right: 14 },
  addedBarAboveProductBar: { bottom: 104 },
  addedBarIcon: { alignItems: 'center', backgroundColor: '#FFC107', borderRadius: 12, height: 24, justifyContent: 'center', width: 24 },
  addedBarText: { color: '#D9E6DF', flex: 1, fontSize: 13 },
  addedBarName: { color: '#FFFFFF', fontWeight: '700' },
  addedBarButton: { alignItems: 'center', backgroundColor: '#FFC107', borderRadius: 10, flexDirection: 'row', gap: 2, paddingHorizontal: 10, paddingVertical: 6 },
  addedBarButtonText: { color: '#173B2B', fontSize: 12, fontWeight: '700' },
  // Sits just above the bottom tab bar
  cartBarSlot: { alignItems: 'center', bottom: 98, left: 14, position: 'absolute', right: 14 },
  cartBar: { alignItems: 'center', backgroundColor: '#FFC107', borderRadius: 22, boxShadow: '0px 6px 18px rgba(23, 59, 43, 0.28)', elevation: 8, flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 5 },
  cartBarPressed: { transform: [{ scale: 0.98 }] },
  cartBarIcon: { alignItems: 'center', height: 34, justifyContent: 'center', width: 34 },
  cartBarAction: { color: '#173B2B', fontSize: 14, fontWeight: '700', lineHeight: 17 },
  cartBarItems: { color: '#173B2B', fontSize: 12, lineHeight: 16 },
  // Lets the end of the page scroll clear of the cart bar
  clearOfCartBar: { paddingBottom: 158 },
  // The same for the floating tab strip on its own
  clearOfTabStrip: { paddingBottom: 106 },
  cartCountBadge: { alignItems: 'center', backgroundColor: '#173B2B', borderColor: '#FFFFFF', borderRadius: 11, borderWidth: 2, height: 22, justifyContent: 'center', minWidth: 22, paddingHorizontal: 4, position: 'absolute', right: -7, top: -3 },
  cartCountText: { color: '#FFC107', fontSize: 11, fontWeight: '700' },
  searchWrap: { alignItems: 'center', backgroundColor: '#FFFFFF', borderColor: '#E2E5EA', borderRadius: 12, borderWidth: 1, flexDirection: 'row', paddingLeft: 12 },
  // Mirrors the search box's left border + padding and icon slot, so the pin sits above the magnifier and the PIN lines up with typed text
  // No indent, so the pin lines up with the logo above and the search bar's edge below.
  // The 48 cart button leaves 7 below the 34 logo box, so 3 more matches the 10 gap below the pin (2 + 8 to the search bar)
  // Straight below the profile button: the same white and the same width
  locationRow: { alignItems: 'center', flexDirection: 'row', marginTop: 5 },
  locationIconSlot: { alignItems: 'center', height: 18, justifyContent: 'center', width: 18 },
  locationPin: { alignItems: 'center', borderBottomRightRadius: 0, borderColor: '#000000', borderRadius: 7, borderWidth: 2, height: 13, justifyContent: 'center', transform: [{ rotate: '45deg' }], width: 13 },
  locationPinDot: { backgroundColor: '#000000', borderRadius: 2, height: 4, width: 4 },
  locationPinCode: { color: '#173B2B', fontSize: 14, fontWeight: '700', lineHeight: 18, marginLeft: 10 },
  // Thin upright line between the PIN code and the delivery promise
  locationDivider: { backgroundColor: 'rgba(23, 59, 43, 0.35)', height: 14, marginHorizontal: 10, width: 1 },
  searchIcon: { height: 18, width: 18 },
  searchIconLens: { borderColor: '#000000', borderRadius: 7, borderWidth: 2, height: 14, left: 0, position: 'absolute', top: 0, width: 14 },
  searchIconHandle: { backgroundColor: '#000000', borderRadius: 1, height: 2, left: 10, position: 'absolute', top: 13, transform: [{ rotate: '45deg' }], width: 8 },
  // The search bar draws its own border, so the browser's focus outline is turned off on web
  searchInput: { color: '#173B2B', flex: 1, fontSize: 14, paddingLeft: 10, paddingRight: 8, paddingVertical: 12, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
  searchClear: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  // Rounder version for page headers, sized to sit beside the back button
  searchWrapCompact: { borderRadius: 23, height: 46 },
  searchInputCompact: { fontSize: 16, paddingVertical: 0 },
  searchScopeNote: { color: '#738078', fontSize: 12, lineHeight: 16, marginBottom: 10 },
  // Category page header: back button, category name on one line, search icon (or the open search box in place of both)
  categoryItemsTitle: { color: '#1D2B27', flex: 1, fontSize: 21, fontWeight: '700', lineHeight: 28, marginLeft: 4 },
  // As tall as the open search box, so the page does not jump when it opens
  categorySearchButton: { alignItems: 'center', height: 46, justifyContent: 'center', width: 46 },
  categorySearchIcon: { transform: [{ scale: 1.35 }] },
  categoryItemsSearch: { flex: 1, marginLeft: 4 },
  searchClearText: { color: '#999999', fontSize: 20, fontWeight: '400' },
  searchResultHeader: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 8 },
  productList: { paddingBottom: 140, paddingTop: 12 },
  productRow: { justifyContent: 'space-between' },
  categoryItemsBody: { flex: 1, flexDirection: 'row', marginLeft: -SCREEN_GUTTER },
  // Soft grey-blue panel with a thin light grey line separating it from the product area; the selected entry sits on a white tab
  subcategorySidebar: { backgroundColor: '#F6F8FA', borderRightColor: '#E1E5E9', borderRightWidth: 1, flexGrow: 0, width: 88 },
  subcategorySidebarContent: { paddingBottom: 140, paddingTop: 6 },
  // Rounded-square icon with the name centred underneath; right padding clears the gold bar of the selected tab
  sidebarItem: { alignItems: 'center', paddingLeft: 8, paddingRight: 6, paddingVertical: 12 },
  sidebarIconSquare: { alignItems: 'center', backgroundColor: '#F0F6FC', borderColor: 'transparent', borderRadius: 12, borderWidth: 2, height: 50, justifyContent: 'center', overflow: 'hidden', width: 50 },
  sidebarIconSquareActive: { borderColor: 'transparent', boxShadow: '0px 4px 10px rgba(255, 193, 7, 0.45)' },
  sidebarEmoji: { fontSize: 26 },
  sidebarItemPressed: { transform: [{ scale: 0.95 }] },
  sidebarItemEmpty: { opacity: 0.5 },
  sidebarHighlight: { backgroundColor: '#FFFFFF', borderBottomLeftRadius: 18, borderTopLeftRadius: 18, boxShadow: '-3px 2px 10px rgba(23, 59, 43, 0.08)', left: 6, position: 'absolute', right: 0 },
  sidebarHighlightBar: { backgroundColor: '#FFC107', borderRadius: 2, bottom: 0, position: 'absolute', right: 0, top: 0, width: 4 },
  // Same size as the category tiles' names; three lines fit the longest names without cutting them off
  sidebarText: { color: '#5C6B63', fontSize: 11, lineHeight: 14, marginTop: 6, textAlign: 'center' },
  sidebarTextActive: { color: '#173B2B', fontWeight: '400' },
  sidebarProductList: { paddingLeft: 6 },
  sidebarProductRow: { justifyContent: 'space-between' },
  // Two cards per row at just under half width each, leaving the remainder as the gap between them (a fixed gap plus 50% overflowed the screen)
  gridProductCard: { width: '49%' },
  sectionHeading: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  // A screen title sitting beside the back button: drop sectionTitle's bottom margin so the two centre on one line
  headerTitle: { lineHeight: 28, marginBottom: 0 },
  emptyText: { color: '#738078', fontSize: 14, marginTop: 20, textAlign: 'center' },
  centerContent: { alignItems: 'center', justifyContent: 'center' },
  mutedText: { color: '#738078', fontSize: 14, marginTop: 6 },
  checkoutButton: { alignItems: 'center', backgroundColor: '#173B2B', borderRadius: 12, paddingVertical: 14 },
  checkoutText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  detailHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16 },
  // All-white circle; only the soft drop shadow sets it apart from the white page
  roundButton: { alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: '0px 3px 8px rgba(31, 41, 51, 0.15)', elevation: 4, height: 40, justifyContent: 'center', width: 40 },
  // Same size and spacing as the picture box it stands in for
  detailImageSkeleton: { marginBottom: 18 },
  detailImage: { alignItems: 'center', borderRadius: 16, height: 280, justifyContent: 'center', marginBottom: 18, borderWidth: 1, borderColor: '#E8EDF2', overflow: 'hidden', backgroundColor: '#FFFFFF' },
  detailProductImage: { width: '80%', height: '80%' },
  noImageText: { fontSize: 16, color: '#999' },
  detailContent: { paddingHorizontal: 18, marginTop: 16 },
  detailName: { color: PRODUCT_MAIN, fontSize: 24, fontWeight: '700' },
  detailRating: { color: '#D9961A', fontSize: 14, fontWeight: '600', marginTop: 8 },
  detailLowStock: { color: '#C62828', fontSize: 13, fontWeight: '700', marginTop: 6 },
  description: { color: PRODUCT_DULL, fontSize: 15, lineHeight: 24, marginTop: 12 },
  // Small brand name above the product name, e.g. UltraTech
  detailBrand: { color: '#2459D6', fontSize: 13, fontWeight: '700', letterSpacing: 0.3, marginBottom: 2, textTransform: 'uppercase' },
  specSection: { borderTopColor: '#E8E8E8', borderTopWidth: 1, marginTop: 16, paddingTop: 16 },
  specTable: { borderColor: '#E8EDF2', borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  specRow: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 10 },
  specRowStriped: { backgroundColor: '#F6F8FA' },
  specRowDivider: { borderTopColor: '#EEF1F4', borderTopWidth: 1 },
  specLabel: { color: PRODUCT_DULL, flex: 2, fontSize: 13, paddingRight: 10 },
  specValue: { color: PRODUCT_MAIN, flex: 3, fontSize: 13, fontWeight: '600' },
  similarSection: { borderTopColor: '#EEF1F4', borderTopWidth: 1, marginTop: 20, paddingTop: 16 },
  // Chips under the Home search bar while it is focused and empty
  recentSearches: { marginTop: 10 },
  recentSearchesHeader: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  recentSearchesTitle: { color: '#1D2B27', fontSize: 13, fontWeight: '700' },
  recentSearchesClear: { color: '#173B2B', fontSize: 12, fontWeight: '700' },
  recentSearchChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  recentSearchChip: { alignItems: 'center', backgroundColor: '#F6F8FA', borderColor: '#E2E5EA', borderRadius: 16, borderWidth: 1, flexDirection: 'row', gap: 5, paddingHorizontal: 10, paddingVertical: 6 },
  recentSearchChipText: { color: '#173B2B', fontSize: 12 },
  detailFooter: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  detailPrice: { color: PRODUCT_MAIN, fontSize: 28, fontWeight: '700' },
  detailAddButton: { alignItems: 'center', backgroundColor: '#173B2B', borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12 },
  infoCardText: { color: '#33453E', fontSize: 14, lineHeight: 22 },
  // Raised bar with rounded top corners and a soft upward shadow
  // A rounded white strip floating over the page, the same shape as the cart pill above it
  bottomNav: { backgroundColor: '#FFFFFF', borderRadius: 38, bottom: 12, boxShadow: '0px 10px 28px rgba(23, 59, 43, 0.24)', elevation: 12, flexDirection: 'row', gap: 6, left: 12, padding: 8, position: 'absolute', right: 12 },
  navItem: { flex: 1 },
  navTile: { alignItems: 'center', backgroundColor: '#F0F6FC', borderRadius: 30, justifyContent: 'center', overflow: 'hidden', paddingHorizontal: 2, paddingVertical: 8 },
  // Soft gold fill behind the selected tab's icon and label
  navActivePill: { backgroundColor: '#FFE58A', borderRadius: 30, bottom: 0, left: 0, position: 'absolute', right: 0, top: 0 },
  navLabel: { fontFamily: FONT_FAMILY, color: '#7A8A82', fontSize: 11, fontWeight: '400', letterSpacing: 0, lineHeight: 16, marginTop: 2, maxWidth: '100%' },
  navLabelActive: { color: '#173B2B', fontWeight: '700' },
  loadingText: { color: '#173B2B', fontSize: 16, marginTop: 16 },
  errorEmoji: { fontSize: 48, marginBottom: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  originalPrice: { color: PRODUCT_DULL, fontSize: 16, textDecorationLine: 'line-through' },
  discountBadgeSmall: { backgroundColor: '#F3F3F3', borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 },
  discountTextSmall: { color: PRODUCT_DULL, fontSize: 12, fontWeight: '700' },
  gstText: { color: PRODUCT_DULL, fontSize: 12 },
  variantSection: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#E8E8E8' },
  variantSectionTitle: { color: PRODUCT_MAIN, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  variantOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantOption: { borderWidth: 1, borderColor: '#D0D0D0', borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF', minWidth: 50, alignItems: 'center' },
  variantOptionSelected: { borderColor: '#173B2B', borderWidth: 2, backgroundColor: '#F0F8F0' },
  variantOptionText: { color: PRODUCT_DULL, fontSize: 13, fontWeight: '600' },
  variantOptionTextSelected: { color: PRODUCT_MAIN, fontWeight: '700' },
  // Top bar of the product and category pages; its shadow falls on the content, which slides underneath it
  pageTopBar: { alignItems: 'center', backgroundColor: '#FFFFFF', boxShadow: '0px 3px 12px rgba(23, 59, 43, 0.16)', elevation: 6, flexDirection: 'row', paddingHorizontal: SCREEN_GUTTER, paddingVertical: 10, zIndex: 1 },
  // Category pages pad the whole page, so the bar cancels that to reach both edges. 60 tall at least, like the product page's
  categoryTopBar: { marginHorizontal: -SCREEN_GUTTER, minHeight: 60, paddingVertical: 7 },
  detailScreen: { backgroundColor: '#FFFFFF', flex: 1 },
  // Pinned below the product page's scroll view, full width
  // Soft green strip under the rating with when the product will arrive
  detailDeliveryPromise: { backgroundColor: '#EEF7F1', borderRadius: 12, marginTop: 12, paddingHorizontal: 12, paddingVertical: 10 },
  detailFooterFixed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E8E8E8', boxShadow: '0px -4px 12px rgba(23, 59, 43, 0.08)', elevation: 8, paddingHorizontal: 16, paddingVertical: 12, paddingBottom: 20 },
  footerLeft: { flex: 1 },
  footerPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footerPrice: { color: PRODUCT_MAIN, fontSize: 20, fontWeight: '700' },
  footerOriginalPrice: { color: PRODUCT_DULL, fontSize: 14, textDecorationLine: 'line-through' },
  footerDiscountBadge: { backgroundColor: '#F3F3F3', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  footerDiscountText: { color: PRODUCT_DULL, fontSize: 12, fontWeight: '700' },
  selectedSummary: { color: PRODUCT_DULL, fontSize: 12, marginBottom: 4 },
  // Fixed width so the stepper has room to stretch beside the price
  detailAddControl: { width: 190 },
});
