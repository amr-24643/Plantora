
import { useEffect, useState, type FormEvent } from "react";
import {
  ShoppingCart,
  Search,
  User,
  Menu,
  Trash2,
  X,
  LogOut,
  LayoutDashboard,
  Pencil,
  Package,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  UserRound,
  Leaf,
  Heart,
} from "lucide-react";
import "./App.css";
import SellerPortal from "./SellerPortal";
import SellerAdminPanel from "./SellerAdminPanel";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const AUTH_TOKEN_KEY = "plantora_token";
// Keep existing browser sessions valid while migrating to the Plantora key.
const LEGACY_AUTH_TOKEN_KEY = "shopsphere_token";

const getStoredAuthToken = () =>
  localStorage.getItem(AUTH_TOKEN_KEY) ??
  localStorage.getItem(LEGACY_AUTH_TOKEN_KEY);

const storeAuthToken = (token: string) => {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
};

const clearAuthToken = () => {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(LEGACY_AUTH_TOKEN_KEY);
};

interface ProductVariant {
  id: number;
  product_id: number;
  colour_name: string | null;
  colour_hex: string | null;
  size_name: string | null;
  stock_quantity: number;
}

interface ProductImage {
  id: number | null;
  product_id: number;
  variant_id: number | null;
  image_url: string;
  sort_order: number;
}

interface Product {
  id: number;
  name: string;
  price: number;
  description?: string | null;
  category_id?: number | null;
  stock_quantity: number;
  image_url?: string | null;
  variants?: ProductVariant[];
  images?: ProductImage[];
  category_name?: string | null;
  seller_id?: number | null;
  location?: string | null;
  seller?: {
    store_name: string;
    description: string | null;
    location: string;
    profile_image_url: string | null;
  } | null;
  listing_status?: string;
  approval_status?: "pending" | "approved" | "rejected";
  rejection_reason?: string | null;
  product_type?: "plant" | "gardening_product";
  care_instructions?: string | null;
  plant_type?: string | null;
  sunlight_requirements?: string | null;
  watering_requirements?: string | null;
  suitable_location?: string | null;
  care_difficulty?: string | null;
  plant_size?: string | null;
  botanical_name?: string | null;
  material?: string | null;
  usage?: string | null;
  original_price?: number | null;
  delivery_available?: boolean;
  estimated_dispatch_days?: number | null;
  delivery_charge?: number;
  units_sold?: number;
}

interface Category {
  id: number;
  name: string;
}

interface Customer {
  id: number;
  name: string;
  email: string;
  role: string;
}

interface CartItem {
  id: number;
  product_id: number;
  variant_id?: number | null;
  colour_name?: string | null;
  colour_hex?: string | null;
  size_name?: string | null;
  name: string;
  price: number;
  quantity: number;
  stock_quantity: number;
  subtotal: number;
  is_available?: boolean;
}

interface CartResponse {
  cart_id: number;
  items: CartItem[];
  total: number;
}

interface OrderedProduct {
  product_id: number;
  variant_id?: number | null;
  colour_name?: string | null;
  colour_hex?: string | null;
  size_name?: string | null;
  product_name: string;
  quantity: number;
  price: number;
  seller?: { store_name: string; location: string } | null;
  fulfillment_status?: string | null;
  seller_id?: number | null;
  seller_name?: string | null;
}

interface Order {
  order_id: number;
  total_amount: number;
  status: string;
  created_at?: string | null;
  products: OrderedProduct[];
}

interface AdminOrder extends Order {
  user_id: number;
}

interface OrderConfirmation extends Omit<Order, "order_id"> {
  order_id: number | null;
}

function OrderTracker({ status }: { status: string }) {
  const steps = ["pending", "processing", "shipped", "delivered"];
  const labels = ["Placed", "Processing", "Shipped", "Delivered"];
  const normalizedStatus = status.toLowerCase();
  const isCancelled = normalizedStatus === "cancelled";
  const currentStep = steps.indexOf(normalizedStatus);

  return (
    <div className="order-tracker">
      <h4>Order Tracking</h4>

      {isCancelled ? (
        <p className="stock-out">This order has been cancelled.</p>
      ) : currentStep === -1 ? (
        <p>Tracking status is currently unavailable.</p>
      ) : (
        <div className="tracking-steps">
          {steps.map((step, index) => {
            const completed = index < currentStep;
            const current = index === currentStep;

            return (
              <div className="tracking-step" key={step}>
                <div
                  className={`tracking-circle ${
                    completed ? "completed" : current ? "current" : ""
                  }`}
                >
                  {completed ? "✓" : index + 1}
                </div>
                <span>{labels[index]}</span>
                {current && <small>CURRENT</small>}
              </div>
            );
          })}
        </div>
      )}

      <p>
        <strong>Current status:</strong>{" "}
        <strong>{normalizedStatus.toUpperCase()}</strong>
      </p>
    </div>
  );
}

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [marketplaceProducts, setMarketplaceProducts] = useState<Product[]>([]);
  const [marketplaceCategories, setMarketplaceCategories] = useState<Category[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [selectedColourName, setSelectedColourName] = useState<string | null>(null);
  const [selectedSizeName, setSelectedSizeName] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [productQuantity, setProductQuantity] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [cartError, setCartError] = useState("");
  const [cartLoading, setCartLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [ordersMessage, setOrdersMessage] = useState("");

  const [marketplaceLoading, setMarketplaceLoading] = useState(true);
  const [marketplaceError, setMarketplaceError] = useState("");
  const [showCart, setShowCart] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
  const [showWishlist, setShowWishlist] = useState(false);
  const [showSellerPortal, setShowSellerPortal] = useState(false);
  const [sellerAfterLogin, setSellerAfterLogin] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [orderConfirmation, setOrderConfirmation] =
    useState<OrderConfirmation | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [orders, setOrders] = useState<Order[]>([]);
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");

  const [adminOrders, setAdminOrders] = useState<AdminOrder[]>([]);
  const [adminOrdersLoading, setAdminOrdersLoading] = useState(false);
  const [adminOrdersError, setAdminOrdersError] = useState("");
  const [adminOrdersMessage, setAdminOrdersMessage] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [minimumPrice, setMinimumPrice] = useState("");
  const [maximumPrice, setMaximumPrice] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "in-stock" | "out-of-stock"
  >("all");
  const [productSort, setProductSort] = useState<
    "recommended" | "newest" | "price-low" | "price-high"
  >("recommended");

  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [user, setUser] = useState<Customer | null>(null);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productImageUrl, setProductImageUrl] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [productStock, setProductStock] = useState("20");
  const [adminError, setAdminError] = useState("");
  const [adminMessage, setAdminMessage] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);

  const [editingCategoryId, setEditingCategoryId] = useState<number | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [categoryMessage, setCategoryMessage] = useState("");
  const [categoryLoading, setCategoryLoading] = useState(false);

  const [stockInputs, setStockInputs] = useState<Record<number, string>>({});
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState("");
  const [inventoryMessage, setInventoryMessage] = useState("");
  const [updatingStockId, setUpdatingStockId] = useState<number | null>(null);
  const [variantProductId, setVariantProductId] = useState<number | null>(null);
  const [variantColourName, setVariantColourName] = useState("");
  const [variantColourHex, setVariantColourHex] = useState("#808080");
  const [variantSizeName, setVariantSizeName] = useState("");
  const [variantInitialStock, setVariantInitialStock] = useState("0");
  const [variantError, setVariantError] = useState("");
  const [variantMessage, setVariantMessage] = useState("");
  const [variantLoading, setVariantLoading] = useState(false);
  const [variantStockInputs, setVariantStockInputs] = useState<
    Record<number, string>
  >({});
  const [updatingVariantId, setUpdatingVariantId] = useState<number | null>(
    null
  );

  const refreshProducts = async () => {
    const token = getStoredAuthToken();
    const response = await fetch(`${API}/api/products`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      throw new Error("Unable to refresh products");
    }

    const data: Product[] = await response.json();
    setProducts(data);

    return data;
  };

  const refreshMarketplaceProducts = async () => {
    try {
      const response = await fetch(`${API}/api/marketplace/products`);
      if (!response.ok) {
        throw new Error("Unable to refresh marketplace products");
      }
      const data: Product[] = await response.json();
      setMarketplaceProducts(data);
      setMarketplaceError("");
      return data;
    } catch (error) {
      setMarketplaceError(
        error instanceof Error
          ? error.message
          : "Unable to load marketplace products.",
      );
      throw error;
    } finally {
      setMarketplaceLoading(false);
    }
  };

  const loadWishlist = async (token: string) => {
    const response = await fetch(`${API}/api/wishlist/`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || "Unable to load your wishlist");
    }
    setWishlistIds(data.items);
  };

  const resolveImageUrl = (imageUrl?: string | null) =>
    imageUrl?.startsWith("/") ? `${API}${imageUrl}` : imageUrl ?? null;

  const getProductImage = (
    product: Product | undefined,
    variantId?: number | null
  ) => {
    if (!product) return null;

    return (
      resolveImageUrl(product.images?.find(
        (image) => image.variant_id === (variantId ?? null)
      )?.image_url) ??
      resolveImageUrl(product.images?.find((image) => image.variant_id === null)?.image_url) ??
      resolveImageUrl(product.image_url) ??
      null
    );
  };

  const refreshCategories = async () => {
    const response = await fetch(`${API}/api/categories`);

    if (!response.ok) {
      throw new Error("Unable to refresh categories");
    }

    setCategories(await response.json());
  };

  const loadCart = async (token: string) => {
    setCartError("");

    try {
      const response = await fetch(`${API}/api/cart/`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load cart");
      }

      const cartData: CartResponse = data;
      setCart(cartData.items);
      setCartTotal(cartData.total);
    } catch (error) {
      setCartError(
        error instanceof Error ? error.message : "Unable to load cart"
      );
    }
  };

  const loadOrders = async () => {
    const token = getStoredAuthToken();

    if (!token) {
      setOrdersError("Please log in to view your orders.");
      return;
    }

    setOrdersLoading(true);
    setOrdersError("");

    try {
      const response = await fetch(`${API}/api/orders/my-orders`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load orders");
      }

      setOrders(data);
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Unable to load orders"
      );
    } finally {
      setOrdersLoading(false);
    }
  };

  const loadAdminOrders = async () => {
    const token = getStoredAuthToken();

    if (!token) {
      setAdminOrdersError("Please log in again.");
      return;
    }

    setAdminOrdersLoading(true);
    setAdminOrdersError("");

    try {
      const response = await fetch(`${API}/api/admin/orders/`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load customer orders");
      }

      setAdminOrders(data);
    } catch (error) {
      setAdminOrdersError(
        error instanceof Error ? error.message : "Unable to load customer orders"
      );
    } finally {
      setAdminOrdersLoading(false);
    }
  };

  const loadInventory = async () => {
    const token = getStoredAuthToken();

    if (!token) {
      setInventoryError("Please log in again.");
      return;
    }

    setInventoryLoading(true);
    setInventoryError("");
    setInventoryMessage("");

    try {
      const response = await fetch(`${API}/api/admin/inventory`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to load inventory");
      }

      const latestProducts = await refreshProducts();

      setStockInputs((previous) => {
        const updated: Record<number, string> = {};

        latestProducts.forEach((product) => {
          updated[product.id] =
            previous[product.id] ?? String(product.stock_quantity ?? 0);
        });

        return updated;
      });
      setVariantStockInputs((previous) => {
        const updated = { ...previous };
        latestProducts.forEach((product) => {
          product.variants?.forEach((variant) => {
            updated[variant.id] ??= String(variant.stock_quantity);
          });
        });
        return updated;
      });
    } catch (error) {
      setInventoryError(
        error instanceof Error ? error.message : "Unable to load inventory"
      );
    } finally {
      setInventoryLoading(false);
    }
  };

  const updateStock = async (productId: number) => {
    const token = getStoredAuthToken();

    if (!token) {
      setInventoryError("Please log in again.");
      return;
    }

    const rawQuantity = stockInputs[productId];
    const quantity = Number(rawQuantity);

    if (
      rawQuantity === undefined ||
      rawQuantity.trim() === "" ||
      !Number.isInteger(quantity) ||
      quantity < 0
    ) {
      setInventoryError(
        "Stock quantity must be a whole number greater than or equal to zero."
      );
      return;
    }

    setUpdatingStockId(productId);
    setInventoryError("");
    setInventoryMessage("");

    try {
      const response = await fetch(
        `${API}/api/admin/products/${productId}/stock`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ stock_quantity: quantity }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update stock");
      }

      await refreshProducts();
      setInventoryMessage("Stock quantity updated successfully!");
    } catch (error) {
      setInventoryError(
        error instanceof Error ? error.message : "Unable to update stock"
      );
    } finally {
      setUpdatingStockId(null);
    }
  };

  const handleVariantSubmit = async (
    event: FormEvent<HTMLFormElement>,
    productId: number
  ) => {
    event.preventDefault();
    const token = getStoredAuthToken();
    const colourName = variantColourName.trim();
    const sizeName = variantSizeName.trim();
    const stockQuantity = Number(variantInitialStock);

    setVariantError("");
    setVariantMessage("");

    if (!token) {
      setVariantError("Please log in again.");
      return;
    }

    if (!colourName && !sizeName) {
      setVariantError("Enter a colour, a size, or both.");
      return;
    }

    const productHasColours = products
      .find((product) => product.id === productId)
      ?.variants?.some((variant) => variant.colour_name);
    if (productHasColours && sizeName && !colourName) {
      setVariantError(
        "This product already has colour options. Choose a colour for each size option."
      );
      return;
    }

    if (
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      (colourName && !/^#[0-9A-Fa-f]{6}$/.test(variantColourHex))
    ) {
      setVariantError("Check the colour and stock values, then try again.");
      return;
    }

    setVariantLoading(true);

    try {
      const response = await fetch(
        `${API}/api/admin/products/${productId}/variants`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            colour_name: colourName || null,
            colour_hex: colourName ? variantColourHex : null,
            size_name: sizeName || null,
            stock_quantity: stockQuantity,
          }),
        }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to add this product option.");
      }

      await refreshProducts();
      setVariantMessage("Product option added successfully.");
      setVariantColourName("");
      setVariantSizeName("");
      setVariantInitialStock("0");
    } catch (error) {
      setVariantError(
        error instanceof Error
          ? error.message
          : "Unable to add this product option."
      );
    } finally {
      setVariantLoading(false);
    }
  };

  const updateVariantStock = async (variant: ProductVariant) => {
    const token = getStoredAuthToken();
    const rawQuantity = variantStockInputs[variant.id];
    const stockQuantity = Number(rawQuantity ?? variant.stock_quantity);

    if (!token) {
      setInventoryError("Please log in again.");
      return;
    }

    if (
      rawQuantity?.trim() === "" ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0
    ) {
      setInventoryError(
        "Stock quantity must be a whole number greater than or equal to zero."
      );
      return;
    }

    setUpdatingVariantId(variant.id);
    setInventoryError("");
    setInventoryMessage("");

    try {
      const response = await fetch(`${API}/api/admin/variants/${variant.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          colour_name: variant.colour_name,
          colour_hex: variant.colour_hex,
          size_name: variant.size_name,
          stock_quantity: stockQuantity,
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update option stock.");
      }

      await refreshProducts();
      setVariantStockInputs((previous) => ({
        ...previous,
        [variant.id]: String(stockQuantity),
      }));
      setInventoryMessage("Product option stock updated successfully.");
    } catch (error) {
      setInventoryError(
        error instanceof Error
          ? error.message
          : "Unable to update option stock."
      );
    } finally {
      setUpdatingVariantId(null);
    }
  };

  const handleOrderStatusChange = async (
    orderId: number,
    newStatus: string
  ) => {
    const token = getStoredAuthToken();

    if (!token) {
      setAdminOrdersError("Please log in again.");
      return;
    }

    setUpdatingOrderId(orderId);
    setAdminOrdersError("");
    setAdminOrdersMessage("");

    try {
      const response = await fetch(
        `${API}/api/admin/orders/${orderId}/status`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update order status");
      }

      setAdminOrdersMessage(
        `Order #${orderId} status updated to ${data.status}.`
      );

      await loadAdminOrders();
    } catch (error) {
      setAdminOrdersError(
        error instanceof Error ? error.message : "Unable to update order status"
      );
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const openAdmin = async () => {
    setShowAdmin(true);
    setShowAuth(false);
    setShowCart(false);
    setShowCheckout(false);
    setShowOrders(false);
    setOrderConfirmation(null);
    setMobileMenuOpen(false);
              setSelectedProduct(null);

    setAdminError("");
    setAdminMessage("");
    setInventoryError("");
    setInventoryMessage("");
    setAdminOrdersError("");
    setAdminOrdersMessage("");

    await Promise.all([loadAdminOrders(), loadInventory()]);
  };

  const openOrders = async () => {
    setOrdersMessage("");
    setShowOrders(true);
    setShowCart(false);
    setShowCheckout(false);
    setShowAuth(false);
    setShowAdmin(false);
    setOrderConfirmation(null);
    setMobileMenuOpen(false);

    await loadOrders();
  };

  const openSellerPortal = () => {
    setShowCart(false);
    setShowCheckout(false);
    setShowOrders(false);
    setShowWishlist(false);
    setShowAdmin(false);
    setSelectedProduct(null);
    setOrderConfirmation(null);
    setMobileMenuOpen(false);
    if (!user || !getStoredAuthToken()) {
      setSellerAfterLogin(true);
      setShowSellerPortal(false);
      setShowAuth(true);
      setAuthMode("login");
      setAuthError("Log in or create an account to start selling.");
      return;
    }
    setShowAuth(false);
    setShowSellerPortal(true);
  };

  const openWishlist = async () => {
    setShowCart(false);
    setShowCheckout(false);
    setShowOrders(false);
    setShowSellerPortal(false);
    setShowAdmin(false);
    setShowAuth(false);
    setSelectedProduct(null);
    setOrderConfirmation(null);
    setShowWishlist(true);
    setMobileMenuOpen(false);
    const token = getStoredAuthToken();
    if (token && user) {
      try {
        await loadWishlist(token);
      } catch (error) {
        setCartError(
          error instanceof Error ? error.message : "Unable to load your wishlist."
        );
      }
    } else {
      setShowWishlist(false);
      setShowAuth(true);
      setAuthMode("login");
      setAuthError("Log in to view your saved plants.");
    }
  };

  const toggleWishlist = async (product: Product) => {
    const token = getStoredAuthToken();
    if (!user || !token) {
      setShowAuth(true);
      setAuthMode("login");
      setAuthError("Log in to save plants to your wishlist.");
      return;
    }
    const isSaved = wishlistIds.includes(product.id);
    try {
      const response = await fetch(
        `${API}/api/wishlist/${product.id}`,
        {
          method: isSaved ? "DELETE" : "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Unable to update your wishlist.");
      }
      setWishlistIds((previous) =>
        isSaved
          ? previous.filter((id) => id !== product.id)
          : [...previous, product.id]
      );
    } catch (error) {
      setCartError(
        error instanceof Error ? error.message : "Unable to update your wishlist."
      );
    }
  };

  useEffect(() => {
    const token = getStoredAuthToken();
    if (token) storeAuthToken(token);
    fetch(`${API}/api/products`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((response) => response.json())
      .then((data) => setProducts(data))
      .catch((error) => console.error("Products API error:", error));

    fetch(`${API}/api/marketplace/products`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load Plantora products");
        return response.json();
      })
      .then((data: Product[]) => {
        setMarketplaceProducts(data);
        setMarketplaceError("");
      })
      .catch((error: unknown) => {
        console.error("Marketplace API error:", error);
        setMarketplaceError(
          error instanceof Error
            ? error.message
            : "Unable to load marketplace products.",
        );
      })
      .finally(() => setMarketplaceLoading(false));

    fetch(`${API}/api/categories`)
      .then((response) => response.json())
      .then((data) => setCategories(data))
      .catch((error) => console.error("Categories API error:", error));

    fetch(`${API}/api/marketplace/categories`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load Plantora categories");
        return response.json();
      })
      .then((data: Category[]) => setMarketplaceCategories(data))
      .catch((error) => console.error("Marketplace categories API error:", error));

    if (token) {
      fetch(`${API}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error("Session expired");
          }

          return response.json();
        })
        .then(async (data: Customer) => {
          setUser(data);
          await loadCart(token);
          void loadWishlist(token).catch((error) =>
            console.error("Wishlist API error:", error)
          );
          setShowAuth(false);
        })
        .catch(() => {
          clearAuthToken();
          setUser(null);
          setCart([]);
          setCartTotal(0);
          setAuthMode("login");
          setShowAuth(true);
        });
    }
  }, []);

  const addToCart = async (
    product: Product,
    variantId?: number | null,
    buyNow = false,
    quantity = 1
  ) => {
    const token = getStoredAuthToken();

    if (product.variants?.length && !variantId) {
      setCartError("Please select a size or colour first.");
      return;
    }

    const selectedVariant = product.variants?.find(
      (variant) => variant.id === variantId
    );
    const availableStock = selectedVariant
      ? selectedVariant.stock_quantity
      : product.stock_quantity;
    const existingQuantity =
      cart.find(
        (item) =>
          item.product_id === product.id &&
          (item.variant_id ?? null) === (variantId ?? null)
      )?.quantity ?? 0;

    if (availableStock <= 0) {
      setCartError("This product is currently out of stock.");
      return;
    }

    if (
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      existingQuantity + quantity > availableStock
    ) {
      setCartError(
        `Only ${Math.max(availableStock - existingQuantity, 0)} more unit(s) are available.`
      );
      return;
    }

    if (!user || !token) {
      setShowAuth(true);
      setShowCart(false);
      setShowAdmin(false);
      setShowOrders(false);
      setSelectedProduct(null);
      setAuthMode("login");
      setAuthError("Please log in before adding products to your cart.");
      return;
    }

    setCartError("");
    setCartLoading(true);

    try {
      const variantQuery = variantId ? `?variant_id=${variantId}` : "";
      const response = await fetch(
        `${API}/api/cart/add/${product.id}${variantQuery}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to add product to cart");
      }

      if (quantity > 1) {
        const quantityResponse = await fetch(
          `${API}/api/cart/quantity/${product.id}${variantQuery}`,
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ quantity: existingQuantity + quantity }),
          }
        );

        const quantityData = await quantityResponse.json();

        if (!quantityResponse.ok) {
          throw new Error(
            quantityData.detail || "Unable to set the requested quantity"
          );
        }
      }

      await loadCart(token);
      await refreshProducts();

      setShowCart(!buyNow);
      setShowCheckout(buyNow);
      setOrderConfirmation(null);
      setShowAuth(false);
      setShowAdmin(false);
      setShowOrders(false);
      setShowWishlist(false);
      setShowSellerPortal(false);
      setSelectedProduct(null);
      await refreshMarketplaceProducts();
    } catch (error) {
      setCartError(
        error instanceof Error ? error.message : "Unable to add product"
      );
    } finally {
      setCartLoading(false);
    }
  };

  const updateCartQuantity = async (
    productId: number,
    quantity: number,
    variantId?: number | null
  ) => {
    const token = getStoredAuthToken();

    if (!token) {
      setCartError("Please log in again.");
      return;
    }

    setCartError("");
    setCartLoading(true);

    try {
      const variantQuery = variantId ? `?variant_id=${variantId}` : "";
      const response = await fetch(
        `${API}/api/cart/quantity/${productId}${variantQuery}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ quantity }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to update quantity");
      }

      await loadCart(token);
    } catch (error) {
      setCartError(
        error instanceof Error ? error.message : "Unable to update quantity"
      );
      await loadCart(token);
    } finally {
      setCartLoading(false);
    }
  };

  const removeFromCart = async (
    productId: number,
    variantId?: number | null
  ) => {
    const token = getStoredAuthToken();

    if (!token) {
      setCartError("Please log in again.");
      return;
    }

    setCartError("");
    setCartLoading(true);

    try {
      const variantQuery = variantId ? `?variant_id=${variantId}` : "";
      const response = await fetch(
        `${API}/api/cart/remove/${productId}${variantQuery}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to remove product");
      }

      await loadCart(token);
    } catch (error) {
      setCartError(
        error instanceof Error ? error.message : "Unable to remove product"
      );
    } finally {
      setCartLoading(false);
    }
  };

  const handlePlaceOrder = async () => {
    const token = getStoredAuthToken();

    if (!user || !token) {
      setCartError("Please log in before placing an order.");
      setShowAuth(true);
      setShowCart(false);
      setShowCheckout(false);
      setAuthMode("login");
      return;
    }

    if (cart.length === 0) {
      setCartError("Your cart is empty.");
      return;
    }

    setCheckoutLoading(true);
    setCartError("");
    const purchasedItems = cart.map((item) => ({
      product_id: item.product_id,
      variant_id: item.variant_id,
      colour_name: item.colour_name,
      colour_hex: item.colour_hex,
      size_name: item.size_name,
      product_name: item.name,
      quantity: item.quantity,
      price: item.price,
    }));

    try {
      const response = await fetch(`${API}/api/orders/place`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const detail = data.detail;
        const message = Array.isArray(detail)
          ? detail
              .map((item: { msg?: string }) => item.msg || "Invalid order")
              .join(", ")
          : typeof detail === "string"
            ? detail
            : data.message || "Unable to place your order. Please try again.";

        throw new Error(message);
      }

      setOrderConfirmation({
        order_id:
          typeof data.order_id === "number" ? data.order_id : null,
        total_amount: Number(data.total_amount ?? cartTotal),
        status: typeof data.status === "string" ? data.status : "pending",
        created_at:
          typeof data.created_at === "string"
            ? data.created_at
            : new Date().toISOString(),
        products: purchasedItems,
      });
      setOrdersMessage("");
      setShowCart(false);
      setShowCheckout(false);
      setShowOrders(false);

      await Promise.all([
        loadCart(token),
        loadOrders(),
        refreshProducts(),
        refreshMarketplaceProducts(),
      ]);
    } catch (error) {
      setCartError(
        error instanceof Error
          ? error.message
          : "Unable to place your order. Please try again."
      );
    } finally {
      setCheckoutLoading(false);
    }
  };

  const cartCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredProducts = marketplaceProducts.filter((product) => {
    const matchesCategory =
      selectedCategory === null ||
      product.category_id === selectedCategory;

    const categoryName =
      product.category_name ??
      marketplaceCategories.find(
        (category) => category.id === product.category_id,
      )?.name ??
      "";
    const matchesSearch = [
      product.name,
      product.description,
      categoryName,
      product.seller?.store_name,
    ].some((value) => value?.toLowerCase().includes(normalizedSearchTerm));
    const matchesMinimum =
      minimumPrice === "" || product.price >= Number(minimumPrice);
    const matchesMaximum =
      maximumPrice === "" || product.price <= Number(maximumPrice);
    const matchesAvailability =
      availabilityFilter === "all" ||
      (availabilityFilter === "in-stock" && product.stock_quantity > 0) ||
      (availabilityFilter === "out-of-stock" && product.stock_quantity <= 0);

    return (
      matchesCategory &&
      matchesSearch &&
      matchesMinimum &&
      matchesMaximum &&
      matchesAvailability
    );
  });

  const sortedProducts = [...filteredProducts].sort((first, second) => {
    if (productSort === "newest") return second.id - first.id;
    if (productSort === "price-low") return first.price - second.price;
    if (productSort === "price-high") return second.price - first.price;
    return (
      (second.units_sold ?? 0) - (first.units_sold ?? 0) ||
      first.id - second.id
    );
  });

  // Registration and automatic login.
  const handleAuthSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    try {
      // Step 1: Register a new customer.
      if (authMode === "register") {
        const registerResponse = await fetch(`${API}/api/auth/register`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          }),
        });

        const registerData = await registerResponse.json();

        if (!registerResponse.ok) {
          throw new Error(
            registerData.detail || "Registration failed"
          );
        }
      }

      // Step 2: Automatically log in after registration.
      const loginResponse = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: authEmail.trim(),
          password: authPassword,
        }),
      });

      const loginData = await loginResponse.json();

      if (!loginResponse.ok) {
        throw new Error(loginData.detail || "Login failed");
      }

      const token = loginData.access_token;

      if (!token) {
        throw new Error("Login response did not contain an access token");
      }

      // Step 3: Load customer profile.
      const profileResponse = await fetch(`${API}/api/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!profileResponse.ok) {
        throw new Error("Unable to load user profile");
      }

      const customer: Customer = await profileResponse.json();

      // Step 4: Save session and customer.
      storeAuthToken(token);
      setUser(customer);

      // Step 5: Load the customer's cart.
      await loadCart(token);
      void loadWishlist(token).catch((error) =>
        console.error("Wishlist API error:", error)
      );

      // Step 6: Open the homepage.
      setShowAuth(false);
      setShowCart(false);
      setShowOrders(false);
      setShowWishlist(false);
      setShowSellerPortal(sellerAfterLogin);
      setSellerAfterLogin(false);
      setSelectedProduct(null);
      setShowAdmin(false);

      setAuthName("");
      setAuthEmail("");
      setAuthPassword("");
      setAuthError("");
      setAuthMessage("");

      setSearchTerm("");
      setSelectedCategory(null);
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthToken();

    setUser(null);
    setCart([]);
    setCartTotal(0);
    setWishlistIds([]);
    setCartError("");
    setOrders([]);
    setOrdersError("");

    setShowAuth(true);
    setShowAdmin(false);
    setShowCart(false);
    setShowOrders(false);
    setShowWishlist(false);
    setShowSellerPortal(false);
    setSellerAfterLogin(false);
    setSelectedProduct(null);

    setAuthMode("login");
    setAuthName("");
    setAuthEmail("");
    setAuthPassword("");
    setAuthError("");
    setAuthMessage("");
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProductName("");
    setProductPrice("");
    setProductDescription("");
    setProductImageUrl("");
    setProductCategory("");
    setProductStock("20");
    setAdminError("");
    setAdminMessage("");
  };

  const handleProductSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setAdminError("");
    setAdminMessage("");
    setAdminLoading(true);

    const token = getStoredAuthToken();

    if (!token) {
      setAdminError("Please log in again.");
      setAdminLoading(false);
      return;
    }

    const stock = Number(productStock);

    if (
      productStock.trim() === "" ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      setAdminError(
        "Stock quantity must be a whole number greater than or equal to zero."
      );
      setAdminLoading(false);
      return;
    }

    const productData = {
      name: productName.trim(),
      price: Number(productPrice),
      description: productDescription.trim() || null,
      image_url: productImageUrl.trim() || null,
      category_id: productCategory ? Number(productCategory) : null,
      stock_quantity: stock,
    };

    try {
      const isEditing = editingProductId !== null;

      const url = isEditing
        ? `${API}/api/admin/products/${editingProductId}`
        : `${API}/api/admin/products`;

      const response = await fetch(url, {
        method: isEditing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(productData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Product operation failed");
      }

      await refreshProducts();
      resetProductForm();

      setAdminMessage(
        isEditing
          ? "Product updated successfully!"
          : "Product added successfully!"
      );
    } catch (error) {
      setAdminError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setAdminLoading(false);
    }
  };

  const resetCategoryForm = () => {
    setEditingCategoryId(null);
    setCategoryName("");
    setCategoryError("");
    setCategoryMessage("");
  };

  const handleCategorySubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setCategoryError("");
    setCategoryMessage("");

    const token = getStoredAuthToken();

    if (!token) {
      setCategoryError("Please log in again.");
      return;
    }

    setCategoryLoading(true);

    const isEditing = editingCategoryId !== null;

    try {
      const response = await fetch(
        isEditing
          ? `${API}/api/admin/categories/${editingCategoryId}`
          : `${API}/api/admin/categories`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: categoryName.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Category operation failed");
      }

      await refreshCategories();
      resetCategoryForm();

      setCategoryMessage(
        isEditing
          ? "Category updated successfully!"
          : "Category added successfully!"
      );
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setCategoryLoading(false);
    }
  };

  const handleEditCategory = (category: Category) => {
    setEditingCategoryId(category.id);
    setCategoryName(category.name);
    setCategoryError("");
    setCategoryMessage("");
  };

  const handleDeleteCategory = async (categoryId: number) => {
    if (!window.confirm("Are you sure you want to delete this category?")) {
      return;
    }

    const token = getStoredAuthToken();

    if (!token) {
      setCategoryError("Please log in again.");
      return;
    }

    setCategoryError("");
    setCategoryMessage("");
    setCategoryLoading(true);

    try {
      const response = await fetch(
        `${API}/api/admin/categories/${categoryId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to delete category");
      }

      await refreshCategories();

      if (selectedCategory === categoryId) {
        setSelectedCategory(null);
      }

      if (productCategory === String(categoryId)) {
        setProductCategory("");
      }

      if (editingCategoryId === categoryId) {
        resetCategoryForm();
      }

      setCategoryMessage("Category deleted successfully!");
    } catch (error) {
      setCategoryError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setCategoryLoading(false);
    }
  };

  const handleEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setProductName(product.name);
    setProductPrice(String(product.price));
    setProductDescription(product.description || "");
    setProductImageUrl(product.image_url || "");
    setProductCategory(
      product.category_id ? String(product.category_id) : ""
    );
    setProductStock(String(product.stock_quantity ?? 0));

    setAdminError("");
    setAdminMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleDeleteProduct = async (productId: number) => {
    if (!window.confirm("Are you sure you want to delete this product?")) {
      return;
    }

    const token = getStoredAuthToken();

    if (!token) {
      setAdminError("Please log in again.");
      return;
    }

    setAdminError("");
    setAdminMessage("");
    setAdminLoading(true);

    try {
      const response = await fetch(
        `${API}/api/admin/products/${productId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Unable to delete product");
      }

      await refreshProducts();

      if (editingProductId === productId) {
        resetProductForm();
      }

      setAdminMessage("Product deleted successfully!");
    } catch (error) {
      setAdminError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setAdminLoading(false);
    }
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    const initialVariant =
      product.variants?.find((variant) => variant.stock_quantity > 0) ??
      product.variants?.[0] ??
      null;
    setSelectedVariantId(initialVariant?.id ?? null);
    setSelectedColourName(initialVariant?.colour_name ?? null);
    setSelectedSizeName(
      product.variants?.some((variant) => variant.size_name)
        ? initialVariant?.size_name ?? "One size"
        : null
    );
    setSelectedImageIndex(0);
    setProductQuantity(1);
    setCartError("");
  };

  const selectedVariant =
    selectedProduct?.variants?.find(
      (variant) => variant.id === selectedVariantId
    ) ?? null;

  const selectedStock = selectedProduct
    ? selectedProduct.variants?.length
      ? selectedVariant?.stock_quantity ?? 0
      : selectedProduct.stock_quantity
    : 0;

  const selectedCartQuantity = selectedProduct
    ? cart.find(
        (item) =>
          item.product_id === selectedProduct.id &&
          (item.variant_id ?? null) === (selectedVariantId ?? null)
      )?.quantity ?? 0
    : 0;

  const availableProductQuantity = Math.max(
    0,
    selectedStock - selectedCartQuantity
  );

  const selectedProductVariants = selectedProduct?.variants ?? [];
  const hasSizeVariants = selectedProductVariants.some(
    (variant) => variant.size_name
  );
  const colourOptions = Array.from(
    new Map(
      selectedProductVariants
        .filter((variant) => variant.colour_name)
        .map((variant) => [variant.colour_name, variant])
    ).values()
  );
  const sizeVariantsForColour = selectedProductVariants.filter(
    (variant) => (variant.colour_name ?? null) === selectedColourName
  );
  const sizeOptions = hasSizeVariants
    ? Array.from(
        new Map(
          sizeVariantsForColour.map((variant) => [
            variant.size_name ?? "One size",
            variant,
          ])
        ).entries()
      )
    : [];

  const selectedVariantImages =
    selectedProduct?.images?.filter(
      (image) => image.variant_id === selectedVariantId
    ) ?? [];
  const generalImages =
    selectedProduct?.images?.filter((image) => image.variant_id === null) ?? [];
  const detailImages = selectedProduct
    ? selectedVariantImages.length
      ? selectedVariantImages
      : generalImages.length
        ? generalImages
        : selectedProduct.image_url
          ? [
              {
                id: null,
                product_id: selectedProduct.id,
                variant_id: null,
                image_url: selectedProduct.image_url,
                sort_order: 0,
              },
            ]
          : []
    : [];
  const activeImage = detailImages[selectedImageIndex] ?? detailImages[0] ?? null;

  const getStockStatus = (quantity: number) => {
    if (quantity <= 0) return "Out of stock";
    if (quantity <= 5) return "Low stock";
    return "In stock";
  };

  return (
    <div>
      <header className="navbar">
        <button
          type="button"
          className="brand-mark"
          onClick={() => {
            setShowAuth(false);
            setShowCart(false);
            setShowCheckout(false);
            setShowOrders(false);
            setShowWishlist(false);
            setShowSellerPortal(false);
            setShowAdmin(false);
            setOrderConfirmation(null);
            setSelectedProduct(null);
          }}
        >
          <Leaf size={22} aria-hidden="true" />
          <span>Plantora</span>
        </button>

        <div className="search">
          <label className="form-field-visually-hidden" htmlFor="product-search">
            Search products
          </label>
          <input
            id="product-search"
            name="search_term"
            type="text"
            placeholder="Search products..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setShowCart(false);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowWishlist(false);
              setShowSellerPortal(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setSelectedProduct(null);
            }}
          />

          <button aria-label="Search products">
            <Search />
          </button>

          {searchTerm && (
            <button
              aria-label="Clear search"
              onClick={() => setSearchTerm("")}
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className={mobileMenuOpen ? "nav-open" : ""}>
          <a
            href="#"
            onClick={() => {
              setShowCart(false);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);
            }}
          >
            Home
          </a>

          <a
            href="#products"
            onClick={() => {
              setShowCart(false);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);
            }}
          >
            Buy Plants
          </a>

          <a
            href="#categories"
            onClick={() => {
              setShowCart(false);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowWishlist(false);
              setShowSellerPortal(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);
            }}
          >
            Categories
          </a>
          <a
            href="#sell-plants"
            onClick={(event) => {
              event.preventDefault();
              openSellerPortal();
            }}
          >
            Sell Plants
          </a>
        </nav>

        <div className="nav-icons">
          {user?.role === "admin" && (
            <button
              aria-label="Admin dashboard"
              title="Admin Dashboard"
              onClick={openAdmin}
            >
              <LayoutDashboard />
            </button>
          )}

          {user && (
            <button
              aria-label="My Orders"
              title="My Orders"
              onClick={openOrders}
            >
              <Package />
            </button>
          )}

          {user && (
            <button
              aria-label="My Wishlist"
              title="My Wishlist"
              onClick={() => void openWishlist()}
            >
              <Heart />
            </button>
          )}

          <button
            aria-label="Customer account"
            title={user ? "My Account" : "Login"}
            onClick={() => {
              setShowAuth(!showAuth);
              setShowCart(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowWishlist(false);
              setShowSellerPortal(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);
              setAuthError("");
              setAuthMessage("");
            }}
          >
            <User />
          </button>

          <button
            className="cart-icon"
            aria-label="Cart"
            title="Cart"
            onClick={async () => {
              setShowCart(true);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowWishlist(false);
              setShowSellerPortal(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);

              const token = getStoredAuthToken();

              if (token && user) {
                await loadCart(token);
              }
            }}
          >
            <ShoppingCart />
            <span>{cartCount}</span>
          </button>

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      {showAuth ? (
        <section
          className={`products auth-section ${
            user ? "auth-account-section" : "auth-guest-section"
          }`}
        >
          {user ? (
            <div className="auth-card">
              <h2>My Account</h2>
              <p><strong>Name:</strong> {user.name}</p>
              <p><strong>Email:</strong> {user.email}</p>
              <p><strong>Role:</strong> {user.role}</p>

              <button className="shop-btn" onClick={openOrders}>
                <Package size={16} /> My Orders
              </button>

              {user.role === "admin" && (
                <button className="shop-btn" onClick={openAdmin}>
                  <LayoutDashboard size={16} /> Admin Dashboard
                </button>
              )}

              <button className="shop-btn" onClick={handleLogout}>
                <LogOut size={16} /> Logout
              </button>
            </div>
          ) : (
            <>
              <div className="auth-visual">
                <img
                  src="https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=1800&q=85"
                  alt="Lush green houseplants in a bright home"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
                <div className="auth-visual-content">
                  <div className="auth-visual-brand">
                    <span className="auth-brand-icon">
                      <Leaf size={20} />
                    </span>
                    <span>Plantora</span>
                  </div>
                  <div className="auth-visual-copy">
                    <p className="auth-visual-eyebrow">
                      BRING NATURE HOME
                    </p>
                    <h2>Make room for a little more green.</h2>
                    <p>
                      Discover beautiful indoor plants and thoughtful essentials
                      for creating a greener, calmer home.
                    </p>
                  </div>
                  <div className="auth-visual-caption">
                    <span className="auth-caption-line" />
                    <span>Find your new favorite leafy companion.</span>
                  </div>
                </div>
              </div>

              <div className="auth-panel">
                <div className="auth-panel-inner">
                  <div className="auth-panel-brand">
                    <span className="auth-brand-icon">
                      <Leaf size={18} />
                    </span>
                    <span>Plantora</span>
                  </div>
                  <div className="auth-card">
                    <p className="auth-form-eyebrow">
                      {authMode === "login"
                        ? "YOUR GREENER HOME STARTS HERE"
                        : "GROW WITH PLANTORA"}
                    </p>
                    <h2>
                      {authMode === "login"
                        ? "Welcome Back!"
                        : "Create your account"}
                    </h2>
                    <p className="auth-form-subtitle">
                      Find a little more room for nature.
                    </p>

                    {authError && (
                      <p className="auth-error" role="alert">
                        {authError}
                      </p>
                    )}

                    {authMessage && (
                      <p className="auth-success" role="status">
                        {authMessage}
                      </p>
                    )}

                    <form className="auth-form" onSubmit={handleAuthSubmit}>
                      {authMode === "register" && (
                        <label className="auth-field" htmlFor="auth-full-name">
                          <span>Full name</span>
                          <span className="auth-input-wrap">
                            <UserRound size={18} aria-hidden="true" />
                            <input
                              id="auth-full-name"
                              name="name"
                              type="text"
                              placeholder="Your name"
                              value={authName}
                              onChange={(e) => setAuthName(e.target.value)}
                              minLength={2}
                              maxLength={100}
                              autoComplete="name"
                              required
                            />
                          </span>
                        </label>
                      )}

                      <label className="auth-field" htmlFor="auth-email">
                        <span>Email address</span>
                        <span className="auth-input-wrap">
                          <Mail size={18} aria-hidden="true" />
                          <input
                            id="auth-email"
                            name="email"
                            type="email"
                            placeholder="you@example.com"
                            value={authEmail}
                            onChange={(e) => setAuthEmail(e.target.value)}
                            autoComplete="email"
                            required
                          />
                        </span>
                      </label>

                      <label className="auth-field" htmlFor="auth-password">
                        <span>Password</span>
                        <span className="auth-input-wrap auth-password-wrap">
                          <LockKeyhole size={18} aria-hidden="true" />
                          <input
                            id="auth-password"
                            name="password"
                            type={showAuthPassword ? "text" : "password"}
                            placeholder="Enter your password"
                            value={authPassword}
                            onChange={(e) => setAuthPassword(e.target.value)}
                            minLength={8}
                            maxLength={128}
                            autoComplete={
                              authMode === "login"
                                ? "current-password"
                                : "new-password"
                            }
                            required
                          />
                          <button
                            type="button"
                            className="auth-password-toggle"
                            aria-label={
                              showAuthPassword
                                ? "Hide password"
                                : "Show password"
                            }
                            onClick={() =>
                              setShowAuthPassword((visible) => !visible)
                            }
                          >
                            {showAuthPassword ? (
                              <EyeOff size={18} />
                            ) : (
                              <Eye size={18} />
                            )}
                          </button>
                        </span>
                      </label>

                      <button
                        type="submit"
                        className="shop-btn auth-submit"
                        disabled={authLoading}
                      >
                        {authLoading
                          ? "Please wait..."
                          : authMode === "login"
                            ? "Login"
                            : "Create Account"}
                      </button>
                    </form>

                    <p className="auth-switch-copy">
                      {authMode === "login"
                        ? "Don't have an account?"
                        : "Already have an account?"}
                      <button
                        type="button"
                        className="auth-switch"
                        onClick={() => {
                          setAuthMode(
                            authMode === "login" ? "register" : "login"
                          );
                          setShowAuthPassword(false);
                          setAuthError("");
                          setAuthMessage("");
                        }}
                      >
                        {authMode === "login" ? "Create Account" : "Sign in"}
                      </button>
                    </p>
                  </div>
                  <p className="auth-panel-footnote">
                    Bring Nature Home
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      ) : orderConfirmation ? (
        <section className="products confirmation-section">
          <div className="confirmation-card">
            <CheckCircle2 className="confirmation-icon" size={54} />
            <p className="product-detail-label">ORDER CONFIRMED</p>
            <h2>Thank you for your order, {user?.name}.</h2>
            <p className="confirmation-note">
              This portfolio demo uses simulated payment only. No real payment
              was processed.
            </p>

            <div className="confirmation-summary">
              <p>
                <strong>Order ID</strong>
                <span>
                  {orderConfirmation.order_id === null
                    ? "Unavailable"
                    : `#${orderConfirmation.order_id}`}
                </span>
              </p>
              <p>
                <strong>Status</strong>
                <span>{orderConfirmation.status.toUpperCase()}</span>
              </p>
              <p>
                <strong>Total</strong>
                <span>
                  ₹{orderConfirmation.total_amount.toLocaleString("en-IN")}
                </span>
              </p>
            </div>

            <div className="confirmation-items">
              <h3>Items in this order</h3>
              {orderConfirmation.products.map((item, index) => (
                <div
                  className="confirmation-item"
                  key={`${item.product_id}-${item.variant_id ?? "base"}-${index}`}
                >
                  <span>
                    {item.product_name}
                    {item.colour_name ? ` · ${item.colour_name}` : ""}
                    {item.size_name ? ` · Size ${item.size_name}` : ""}
                    <small>Qty {item.quantity}</small>
                  </span>
                  <strong>
                    ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                  </strong>
                </div>
              ))}
            </div>

            <OrderTracker status={orderConfirmation.status} />

            <div className="confirmation-actions">
              <button
                type="button"
                className="shop-btn"
                onClick={() => {
                  setOrderConfirmation(null);
                  setShowOrders(true);
                  void loadOrders();
                }}
              >
                <Package size={17} /> View My Orders
              </button>
              <button
                type="button"
                className="auth-switch"
                onClick={() => {
                  setOrderConfirmation(null);
                  setShowOrders(false);
                }}
              >
                Continue shopping
              </button>
            </div>
          </div>
        </section>
      ) : showOrders ? (
        <section className="products orders-section">
          <h2>My Orders</h2>
          <p>View your previous purchases and order details.</p>

          {ordersMessage && (
            <p className="auth-success order-success-banner">
              {ordersMessage}
            </p>
          )}

          {ordersError && (
            <p className="auth-error">{ordersError}</p>
          )}

          {ordersLoading ? (
            <p>Loading your orders...</p>
          ) : orders.length === 0 ? (
            <p>You haven't placed any orders yet.</p>
          ) : (
            <div className="orders-list">
              {orders.map((order) => {
                const isExpanded =
                  expandedOrderId === order.order_id;

                return (
                  <div
                    className="admin-product-card order-card"
                    key={order.order_id}
                  >
                    <div className="order-content">
                      <h3>Order #{order.order_id}</h3>

                      {order.created_at && (
                        <p>
                          <strong>Order Date:</strong>{" "}
                          {new Date(order.created_at).toLocaleString(
                            "en-IN",
                            {
                              timeZone: "Asia/Kolkata",
                              day: "2-digit",
                              month: "long",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: true,
                            }
                          )}
                        </p>
                      )}

                      <p>
                        <strong>Status:</strong>{" "}
                        <span
                          className={`order-status-badge ${order.status.toLowerCase()}`}
                        >
                          {order.status.toUpperCase()}
                        </span>
                      </p>

                      <p>
                        <strong>Order Total:</strong> ₹
                        {order.total_amount.toLocaleString("en-IN")}
                      </p>

                      <button
                        className="shop-btn"
                        onClick={() =>
                          setExpandedOrderId(
                            isExpanded ? null : order.order_id
                          )
                        }
                        aria-expanded={isExpanded}
                      >
                        {isExpanded ? "Hide Details" : "View Details"}
                      </button>

                      {isExpanded && (
                        <div className="order-details">
                          <OrderTracker status={order.status} />

                          <h4>Purchased Products</h4>

                          {order.products.map((item) => (
                            <div
                              key={`${item.product_id}-${item.variant_id ?? "base"}`}
                            >
                              <p>
                                <strong>{item.product_name}</strong>
                              </p>
                              {item.seller?.store_name && (
                                <p>
                                  <strong>Seller:</strong> {item.seller.store_name}
                                  {item.seller.location
                                    ? ` · ${item.seller.location}`
                                    : ""}
                                </p>
                              )}
                              {item.fulfillment_status && (
                                <p>
                                  <strong>Item fulfilment:</strong>{" "}
                                  {item.fulfillment_status.toUpperCase()}
                                </p>
                              )}
                              {(item.colour_name || item.size_name) && (
                                <p>
                                  {item.colour_name
                                    ? `Colour: ${item.colour_name}`
                                    : ""}
                                  {item.colour_name && item.size_name
                                    ? " · "
                                    : ""}
                                  {item.size_name
                                    ? `Size: ${item.size_name}`
                                    : ""}
                                </p>
                              )}
                              <p>Quantity: {item.quantity}</p>
                              <p>
                                Price: ₹
                                {item.price.toLocaleString("en-IN")}
                              </p>
                              <p>
                                Subtotal: ₹
                                {(item.price * item.quantity).toLocaleString(
                                  "en-IN"
                                )}
                              </p>
                            </div>
                          ))}

                          <h3>
                            Order Total: ₹
                            {order.total_amount.toLocaleString("en-IN")}
                          </h3>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            className="shop-btn"
            onClick={() => setShowOrders(false)}
          >
            Continue Shopping
          </button>
        </section>
      ) : showAdmin && user?.role === "admin" ? (
        <section className="products admin-section">
          <h2>Admin Dashboard</h2>
          <p>Manage your Plantora store</p>

          <SellerAdminPanel
            api={API}
            token={getStoredAuthToken() ?? ""}
          />

          <div className="admin-card">
            <h3>
              {editingProductId !== null
                ? "Edit Product"
                : "Add New Product"}
            </h3>

            {adminError && (
              <p className="auth-error">{adminError}</p>
            )}

            {adminMessage && (
              <p className="auth-success">{adminMessage}</p>
            )}

            <form
              className="auth-form"
              onSubmit={handleProductSubmit}
            >
              <label htmlFor="admin-product-name">Product Name</label>
              <input
                id="admin-product-name"
                name="product_name"
                type="text"
                placeholder="Enter product name"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />

              <label htmlFor="admin-product-price">Price (₹)</label>
              <input
                id="admin-product-price"
                name="product_price"
                type="number"
                placeholder="Enter product price"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                min="0.01"
                step="0.01"
                required
              />

              <label htmlFor="admin-product-description">Description</label>
              <textarea
                id="admin-product-description"
                name="product_description"
                placeholder="Enter product description"
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                maxLength={500}
              />

              <label htmlFor="admin-product-image-url">Product Image URL</label>
              <input
                id="admin-product-image-url"
                name="product_image_url"
                type="url"
                placeholder="Paste product image URL"
                value={productImageUrl}
                onChange={(e) => setProductImageUrl(e.target.value)}
                maxLength={500}
              />

              <label htmlFor="admin-product-category">Category</label>
              <select
                id="admin-product-category"
                name="product_category"
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
              >
                <option value="">Select category (optional)</option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>

              <label htmlFor="admin-product-stock">Initial Stock Quantity</label>
              <input
                id="admin-product-stock"
                name="product_stock"
                type="number"
                placeholder="Enter stock quantity"
                value={productStock}
                onChange={(e) => setProductStock(e.target.value)}
                min="0"
                step="1"
                required
              />

              <button
                type="submit"
                className="shop-btn"
                disabled={adminLoading}
              >
                {adminLoading
                  ? "Please wait..."
                  : editingProductId !== null
                    ? "Update Product"
                    : "Add Product"}
              </button>

              {editingProductId !== null && (
                <button
                  type="button"
                  className="auth-switch"
                  onClick={resetProductForm}
                >
                  Cancel Editing
                </button>
              )}
            </form>
          </div>

          <div className="admin-product-list">
            <h3>Manage Products ({products.length})</h3>

            {products.length === 0 ? (
              <p>No products available.</p>
            ) : (
              products.map((product) => {
                const stock = product.stock_quantity ?? 0;

                return (
                  <div
                    className="admin-product-card"
                    key={product.id}
                  >
                    <div>
                      <h4>{product.name}</h4>
                      <p>₹{product.price.toLocaleString("en-IN")}</p>
                      <p>
                        Stock: <strong>{stock}</strong>
                      </p>

                      <span
                        className={`stock-badge ${
                          stock <= 0
                            ? "out"
                            : stock <= 5
                              ? "low"
                              : "available"
                        }`}
                      >
                        {getStockStatus(stock)}
                      </span>

                      <small>Product ID: {product.id}</small>

                      {product.description && (
                        <p>{product.description}</p>
                      )}

                      <button
                        type="button"
                        className="variant-manager-toggle"
                        onClick={() => {
                          setVariantProductId(
                            variantProductId === product.id ? null : product.id
                          );
                          setVariantError("");
                          setVariantMessage("");
                        }}
                      >
                        {variantProductId === product.id
                          ? "Close options"
                          : `Manage sizes & colours (${product.variants?.length ?? 0})`}
                      </button>

                      {variantProductId === product.id && (
                        <form
                          className="variant-manager-form"
                          onSubmit={(event) =>
                            handleVariantSubmit(event, product.id)
                          }
                        >
                          <h5>Add a size or colour option</h5>
                          <p>
                            Each option has its own stock and remains linked to
                            existing carts and orders. For products with colours,
                            choose a colour when adding each size.
                          </p>

                          {variantError && (
                            <p className="auth-error">{variantError}</p>
                          )}
                          {variantMessage && (
                            <p className="auth-success">{variantMessage}</p>
                          )}

                          <div className="variant-manager-fields">
                            <label htmlFor={`variant-colour-${product.id}`}>
                              Colour name (optional)
                              <input
                                id={`variant-colour-${product.id}`}
                                name="variant_colour_name"
                                value={variantColourName}
                                onChange={(event) =>
                                  setVariantColourName(event.target.value)
                                }
                                maxLength={50}
                              />
                            </label>

                            <label htmlFor={`variant-size-${product.id}`}>
                              Size (optional)
                              <input
                                id={`variant-size-${product.id}`}
                                name="variant_size_name"
                                value={variantSizeName}
                                onChange={(event) =>
                                  setVariantSizeName(event.target.value)
                                }
                                placeholder="S, M, L, XL or shoe size"
                                maxLength={50}
                              />
                            </label>

                            {variantColourName.trim() && (
                              <label htmlFor={`variant-colour-hex-${product.id}`}>
                                Colour swatch
                                <input
                                  id={`variant-colour-hex-${product.id}`}
                                  name="variant_colour_hex"
                                  type="color"
                                  value={variantColourHex}
                                  onChange={(event) =>
                                    setVariantColourHex(event.target.value)
                                  }
                                />
                              </label>
                            )}

                            <label htmlFor={`variant-stock-${product.id}`}>
                              Stock for this option
                              <input
                                id={`variant-stock-${product.id}`}
                                name="variant_initial_stock"
                                type="number"
                                min="0"
                                step="1"
                                value={variantInitialStock}
                                onChange={(event) =>
                                  setVariantInitialStock(event.target.value)
                                }
                                required
                              />
                            </label>
                          </div>

                          <button
                            type="submit"
                            className="shop-btn"
                            disabled={variantLoading}
                          >
                            {variantLoading ? "Adding..." : "Add option"}
                          </button>
                        </form>
                      )}
                    </div>

                    <div className="admin-product-actions">
                      <button
                        type="button"
                        onClick={() => handleEditProduct(product)}
                        disabled={adminLoading}
                      >
                        <Pencil size={16} /> Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product.id)}
                        disabled={adminLoading}
                      >
                        <Trash2 size={16} /> Delete
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="admin-product-list inventory-section">
            <h3>
              <Package size={21} /> Inventory Management
            </h3>

            <p>
              Monitor stock levels and update product quantities.
            </p>

            {inventoryError && (
              <p className="auth-error">{inventoryError}</p>
            )}

            {inventoryMessage && (
              <p className="auth-success">{inventoryMessage}</p>
            )}

            <div className="inventory-summary">
              <div className="inventory-stat">
                <strong>{products.length}</strong>
                <span>Total Products</span>
              </div>

              <div className="inventory-stat">
                <strong>
                  {products.filter((p) => p.stock_quantity > 5).length}
                </strong>
                <span>In Stock</span>
              </div>

              <div className="inventory-stat warning">
                <strong>
                  {
                    products.filter(
                      (p) =>
                        p.stock_quantity > 0 &&
                        p.stock_quantity <= 5
                    ).length
                  }
                </strong>
                <span>Low Stock</span>
              </div>

              <div className="inventory-stat danger">
                <strong>
                  {products.filter((p) => p.stock_quantity <= 0).length}
                </strong>
                <span>Out of Stock</span>
              </div>
            </div>

            {inventoryLoading ? (
              <p>Loading inventory...</p>
            ) : products.length === 0 ? (
              <p>No products available.</p>
            ) : (
              products.map((product) => {
                const stock = product.stock_quantity ?? 0;

                return (
                  <div className="inventory-row" key={product.id}>
                    <div className="inventory-product">
                      <h4>{product.name}</h4>

                      <span
                        className={`stock-badge ${
                          stock <= 0
                            ? "out"
                            : stock <= 5
                              ? "low"
                              : "available"
                        }`}
                      >
                        {getStockStatus(stock)}
                      </span>

                      <p>Current stock: {stock}</p>
                    </div>

                    {product.variants?.length ? (
                      <div className="inventory-variant-list">
                        {product.variants.map((variant) => {
                          const optionName = [
                            variant.colour_name,
                            variant.size_name
                              ? `Size ${variant.size_name}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ");

                          return (
                            <div
                              className="inventory-variant-row"
                              key={variant.id}
                            >
                              <div>
                                <strong>{optionName || "Product option"}</strong>
                                <small>
                                  {getStockStatus(variant.stock_quantity)}
                                </small>
                              </div>
                              <label
                                htmlFor={`inventory-variant-stock-${variant.id}`}
                              >
                                Stock
                                <input
                                  id={`inventory-variant-stock-${variant.id}`}
                                  name={`variant_stock_${variant.id}`}
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={
                                    variantStockInputs[variant.id] ??
                                    String(variant.stock_quantity)
                                  }
                                  onChange={(event) =>
                                    setVariantStockInputs((previous) => ({
                                      ...previous,
                                      [variant.id]: event.target.value,
                                    }))
                                  }
                                />
                              </label>
                              <button
                                type="button"
                                className="inventory-save"
                                onClick={() => updateVariantStock(variant)}
                                disabled={updatingVariantId === variant.id}
                              >
                                {updatingVariantId === variant.id
                                  ? "Saving..."
                                  : "Update"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="inventory-update">
                        <label htmlFor={`stock-${product.id}`}>
                          New quantity
                        </label>

                        <input
                          id={`stock-${product.id}`}
                          name={`stock_quantity_${product.id}`}
                          type="number"
                          min="0"
                          step="1"
                          value={
                            stockInputs[product.id] ?? String(stock)
                          }
                          onChange={(e) =>
                            setStockInputs((previous) => ({
                              ...previous,
                              [product.id]: e.target.value,
                            }))
                          }
                        />

                        <button
                          type="button"
                          className="inventory-save"
                          onClick={() => updateStock(product.id)}
                          disabled={updatingStockId === product.id}
                        >
                          {updatingStockId === product.id
                            ? "Saving..."
                            : "Update Stock"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            <button
              type="button"
              className="shop-btn"
              onClick={loadInventory}
              disabled={inventoryLoading}
            >
              Refresh Inventory
            </button>
          </div>

          <div className="admin-card category-admin-card">
            <h3>
              {editingCategoryId !== null
                ? "Edit Category"
                : "Add New Category"}
            </h3>

            {categoryError && (
              <p className="auth-error">{categoryError}</p>
            )}

            {categoryMessage && (
              <p className="auth-success">{categoryMessage}</p>
            )}

            <form
              className="auth-form"
              onSubmit={handleCategorySubmit}
            >
              <label htmlFor="admin-category-name">Category Name</label>

              <input
                id="admin-category-name"
                name="category_name"
                type="text"
                placeholder="Enter category name"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />

              <button
                type="submit"
                className="shop-btn"
                disabled={categoryLoading}
              >
                {categoryLoading
                  ? "Please wait..."
                  : editingCategoryId !== null
                    ? "Update Category"
                    : "Add Category"}
              </button>

              {editingCategoryId !== null && (
                <button
                  type="button"
                  className="auth-switch"
                  onClick={resetCategoryForm}
                >
                  Cancel Editing
                </button>
              )}
            </form>
          </div>

          <div className="admin-product-list">
            <h3>Manage Categories ({categories.length})</h3>

            {categories.length === 0 ? (
              <p>No categories available.</p>
            ) : (
              categories.map((category) => (
                <div
                  className="admin-product-card"
                  key={category.id}
                >
                  <div>
                    <h4>{category.name}</h4>
                    <small>Category ID: {category.id}</small>
                  </div>

                  <div className="admin-product-actions">
                    <button
                      type="button"
                      onClick={() => handleEditCategory(category)}
                      disabled={categoryLoading}
                    >
                      <Pencil size={16} /> Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(category.id)}
                      disabled={categoryLoading}
                    >
                      <Trash2 size={16} /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="admin-product-list">
            <h3>
              Manage Customer Orders ({adminOrders.length})
            </h3>

            {adminOrdersError && (
              <p className="auth-error">{adminOrdersError}</p>
            )}

            {adminOrdersMessage && (
              <p className="auth-success">{adminOrdersMessage}</p>
            )}

            {adminOrdersLoading ? (
              <p>Loading customer orders...</p>
            ) : adminOrders.length === 0 ? (
              <p>No customer orders found.</p>
            ) : (
              adminOrders.map((order) => (
                <div
                  className="admin-product-card admin-order-card"
                  key={order.order_id}
                >
                  <div>
                    <h4>Order #{order.order_id}</h4>

                    <p>
                      <strong>Customer ID:</strong> {order.user_id}
                    </p>

                    <p>
                      <strong>Order Total:</strong> ₹
                      {order.total_amount.toLocaleString("en-IN")}
                    </p>

                    <p><strong>Products:</strong></p>

                    {order.products.map((item) => (
                      <p
                        key={`${item.product_id}-${item.variant_id ?? "base"}`}
                      >
                        {item.product_name}
                        {item.colour_name ? ` · ${item.colour_name}` : ""}
                        {item.size_name ? ` · Size ${item.size_name}` : ""}
                        {" — "}Quantity: {item.quantity}
                        {" — "}₹{item.price.toLocaleString("en-IN")} each
                        {item.seller_name
                          ? ` · Seller: ${item.seller_name} (#${item.seller_id})`
                          : ""}
                        {item.fulfillment_status
                          ? ` · Fulfilment: ${item.fulfillment_status}`
                          : ""}
                      </p>
                    ))}

                    <label htmlFor={`order-status-${order.order_id}`}>
                      Order Status
                    </label>

                    <select
                      id={`order-status-${order.order_id}`}
                      name={`order_status_${order.order_id}`}
                      value={order.status}
                      onChange={(event) =>
                        handleOrderStatusChange(
                          order.order_id,
                          event.target.value
                        )
                      }
                      disabled={updatingOrderId === order.order_id}
                    >
                      <option value="pending">Pending</option>
                      <option value="processing">Processing</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    {updatingOrderId === order.order_id && (
                      <p>Updating order status...</p>
                    )}
                  </div>
                </div>
              ))
            )}

            <button
              type="button"
              className="shop-btn"
              onClick={loadAdminOrders}
              disabled={adminOrdersLoading}
            >
              Refresh Orders
            </button>
          </div>

          <button
            className="shop-btn"
            onClick={() => setShowAdmin(false)}
          >
            Back to Home
          </button>
        </section>
      ) : showWishlist ? (
        <section className="products wishlist-section">
          <div className="product-list-heading">
            <div>
              <p className="product-detail-label">YOUR SAVED GREENS</p>
              <h2>My Wishlist</h2>
              <p>Keep the plants you love close by.</p>
            </div>
          </div>
          {cartError && <p className="auth-error" role="alert">{cartError}</p>}
          {wishlistIds.length === 0 ? (
            <div className="seller-empty">
              <Heart size={28} />
              <h3>Your wishlist is waiting to grow</h3>
              <p>Save a plant from the marketplace and it will appear here.</p>
              <button
                type="button"
                className="shop-btn"
                onClick={() => {
                  setShowWishlist(false);
                  document.getElementById("products")?.scrollIntoView({
                    behavior: "smooth",
                  });
                }}
              >
                Explore Plants
              </button>
            </div>
          ) : marketplaceProducts.filter((product) =>
              wishlistIds.includes(product.id)
            ).length === 0 ? (
            <p>Your saved plants are currently unavailable.</p>
          ) : (
            <div className="product-grid">
              {marketplaceProducts
                .filter((product) => wishlistIds.includes(product.id))
                .map((product) => (
                  <article className="product-card" key={product.id}>
                    {product.image_url ? (
                      <img
                        className="product-image"
                        src={resolveImageUrl(product.image_url) ?? undefined}
                        alt={product.name}
                      />
                    ) : (
                      <div className="product-image image-placeholder">
                        {product.name}
                      </div>
                    )}
                    <h3>{product.name}</h3>
                    <p>₹{product.price.toLocaleString("en-IN")}</p>
                    <div className="product-card-actions">
                      <button
                        type="button"
                        className="product-view-button"
                        onClick={() => {
                          setShowWishlist(false);
                          openProduct(product);
                        }}
                      >
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleWishlist(product)}
                      >
                        Remove
                      </button>
                    </div>
                  </article>
                ))}
            </div>
          )}
        </section>
      ) : showSellerPortal && user ? (
        <SellerPortal
          api={API}
          token={getStoredAuthToken() ?? ""}
          categories={marketplaceCategories}
          onBackToShop={() => {
            setShowSellerPortal(false);
            setShowAuth(false);
            void refreshMarketplaceProducts().catch((error: unknown) =>
              setCartError(
                error instanceof Error
                  ? error.message
                  : "Unable to refresh the Plantora marketplace.",
              ),
            );
          }}
        />
      ) : selectedProduct ? (
        <section className="product-detail-section">
          <button
            type="button"
            className="product-detail-back"
            onClick={() => setSelectedProduct(null)}
          >
            ← Back to Products
          </button>

          <div className="product-detail-layout">
            <div className="product-detail-media">
              <div className="product-detail-image">
                {activeImage ? (
                  <img
                    src={resolveImageUrl(activeImage.image_url) ?? undefined}
                    alt={`${selectedProduct.name}${selectedVariant?.colour_name ? ` - ${selectedVariant.colour_name}` : ""}${selectedVariant?.size_name ? ` - size ${selectedVariant.size_name}` : ""}`}
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <div className="image-placeholder">
                    {selectedProduct.name}
                  </div>
                )}
              </div>

              {detailImages.length > 1 && (
                <div className="product-image-thumbnails" aria-label="Product images">
                  {detailImages.map((image, index) => (
                    <button
                      type="button"
                      key={`${image.id ?? image.image_url}-${index}`}
                      className={index === selectedImageIndex ? "active" : ""}
                      onClick={() => setSelectedImageIndex(index)}
                      aria-label={`View product image ${index + 1}`}
                      aria-pressed={index === selectedImageIndex}
                    >
                      <img
                        src={resolveImageUrl(image.image_url) ?? undefined}
                        alt=""
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="product-detail-info">
              <p className="product-detail-label">
                {selectedProduct.product_type === "gardening_product"
                  ? "PLANTORA GARDENING ESSENTIAL"
                  : "PLANTORA PLANT"}
              </p>

              <h2>{selectedProduct.name}</h2>

              <p className="product-detail-price">
                ₹{selectedProduct.price.toLocaleString("en-IN")}
                {selectedProduct.original_price &&
                  selectedProduct.original_price > selectedProduct.price && (
                    <del>
                      ₹{selectedProduct.original_price.toLocaleString("en-IN")}
                    </del>
                  )}
              </p>
              <button
                type="button"
                className="product-detail-wishlist"
                aria-pressed={wishlistIds.includes(selectedProduct.id)}
                onClick={() => void toggleWishlist(selectedProduct)}
              >
                <Heart
                  size={17}
                  fill={
                    wishlistIds.includes(selectedProduct.id)
                      ? "currentColor"
                      : "none"
                  }
                />
                {wishlistIds.includes(selectedProduct.id)
                  ? "Saved to Wishlist"
                  : "Save to Wishlist"}
              </button>

              <div className="product-detail-divider" />

              {colourOptions.length > 0 && (
                  <div className="product-colour-section">
                    <h3>Select Colour</h3>

                    <div className="product-colour-options">
                      {colourOptions.map((variant) => (
                        <button
                          type="button"
                          key={variant.colour_name}
                          className={`product-colour-option ${
                            selectedColourName === variant.colour_name
                              ? "active"
                              : ""
                          }`}
                          onClick={() => {
                            const variantsForColour = selectedProductVariants.filter(
                              (option) => option.colour_name === variant.colour_name
                            );
                            const matchingOption = variantsForColour.find(
                              (option) =>
                                (option.size_name ??
                                  (hasSizeVariants ? "One size" : null)) ===
                                  selectedSizeName && option.stock_quantity > 0
                            );
                            const nextVariant =
                              matchingOption ??
                              variantsForColour.find(
                                (option) => option.stock_quantity > 0
                              ) ??
                              variantsForColour[0];
                            setSelectedColourName(variant.colour_name);
                            setSelectedSizeName(
                              hasSizeVariants
                                ? nextVariant?.size_name ?? "One size"
                                : null
                            );
                            setSelectedVariantId(nextVariant?.id ?? null);
                            setSelectedImageIndex(0);
                            setProductQuantity(1);
                          }}
                        >
                          <span
                            className="colour-swatch"
                            style={{
                              backgroundColor: variant.colour_hex ?? "#ddd",
                            }}
                          />
                          {variant.colour_name}
                        </button>
                      ))}
                    </div>

                    <p>
                      <strong>Selected colour:</strong>{" "}
                      {selectedVariant?.colour_name || "Choose a colour"}
                    </p>
                  </div>
                )}

              {hasSizeVariants && (
                <div className="product-size-section">
                  <h3>Select Size</h3>
                  <div className="product-size-options">
                    {sizeOptions.map(([sizeName, variant]) => (
                      <button
                        type="button"
                        key={sizeName}
                        className={
                          selectedSizeName === sizeName ? "active" : ""
                        }
                        onClick={() => {
                          setSelectedSizeName(sizeName);
                          setSelectedVariantId(variant.id);
                          setSelectedImageIndex(0);
                          setProductQuantity(1);
                        }}
                        disabled={variant.stock_quantity <= 0}
                        aria-pressed={selectedSizeName === sizeName}
                      >
                        <span>{sizeName}</span>
                        <small>
                          {variant.stock_quantity > 0
                            ? `${variant.stock_quantity} in stock`
                            : "Out of stock"}
                        </small>
                      </button>
                    ))}
                  </div>
                  <p>
                    <strong>Selected size:</strong>{" "}
                    {selectedSizeName || "Choose a size"}
                  </p>
                </div>
              )}

              <h3>Product Description</h3>

              <p className="product-detail-description">
                {selectedProduct.description ||
                  "No description is available for this product yet."}
              </p>

              {selectedProduct.seller && (
                <div className="seller-mini-card">
                  <span className="seller-mini-icon"><Leaf size={18} /></span>
                  <div>
                    <strong>{selectedProduct.seller.store_name}</strong>
                    <span>
                      {selectedProduct.location || selectedProduct.seller.location}
                    </span>
                    {selectedProduct.seller.description && (
                      <p>{selectedProduct.seller.description}</p>
                    )}
                  </div>
                </div>
              )}

              {selectedProduct.product_type === "plant" &&
                (selectedProduct.plant_type ||
                  selectedProduct.sunlight_requirements ||
                  selectedProduct.watering_requirements ||
                  selectedProduct.care_difficulty ||
                  selectedProduct.plant_size ||
                  selectedProduct.botanical_name ||
                  selectedProduct.care_instructions) && (
                  <div className="plant-care-guide">
                    <h3>Plant care guide</h3>
                    {selectedProduct.botanical_name && (
                      <p><strong>Botanical name:</strong> {selectedProduct.botanical_name}</p>
                    )}
                    {selectedProduct.plant_type && (
                      <p><strong>Plant type:</strong> {selectedProduct.plant_type}</p>
                    )}
                    {selectedProduct.sunlight_requirements && (
                      <p><strong>Sunlight:</strong> {selectedProduct.sunlight_requirements}</p>
                    )}
                    {selectedProduct.watering_requirements && (
                      <p><strong>Watering:</strong> {selectedProduct.watering_requirements}</p>
                    )}
                    {selectedProduct.suitable_location && (
                      <p><strong>Suitable location:</strong> {selectedProduct.suitable_location}</p>
                    )}
                    {selectedProduct.care_difficulty && (
                      <p><strong>Care level:</strong> {selectedProduct.care_difficulty}</p>
                    )}
                    {selectedProduct.plant_size && (
                      <p><strong>Plant size:</strong> {selectedProduct.plant_size}</p>
                    )}
                    {selectedProduct.care_instructions && (
                      <p><strong>Care instructions:</strong> {selectedProduct.care_instructions}</p>
                    )}
                  </div>
                )}

              {selectedProduct.product_type === "gardening_product" && (
                <div className="plant-care-guide">
                  <h3>Product details</h3>
                  {selectedProduct.material && <p><strong>Material:</strong> {selectedProduct.material}</p>}
                  {selectedProduct.plant_size && <p><strong>Size:</strong> {selectedProduct.plant_size}</p>}
                  {selectedProduct.usage && <p><strong>Use:</strong> {selectedProduct.usage}</p>}
                </div>
              )}

              <div className="product-detail-meta">
                <p>
                  <strong>Category:</strong>{" "}
                  {selectedProduct.category_name ||
                    marketplaceCategories.find(
                    (category) => category.id === selectedProduct.category_id
                  )?.name || "Uncategorized"}
                </p>

                <p>
                  <strong>Availability:</strong>{" "}
                  <span
                    className={
                      selectedStock <= 0
                        ? "detail-stock-out"
                        : selectedStock <= 5
                          ? "detail-stock-low"
                          : "detail-stock-available"
                    }
                  >
                    {getStockStatus(selectedStock)}
                  </span>
                </p>

                {selectedStock > 0 && (
                  <p>
                    <strong>Items available:</strong> {selectedStock}
                  </p>
                )}
                {selectedProduct.delivery_available !== false && (
                  <p>
                    <strong>Estimated dispatch:</strong>{" "}
                    {selectedProduct.estimated_dispatch_days ?? 3} days
                  </p>
                )}
                {selectedProduct.delivery_charge !== undefined && (
                  <p>
                    <strong>Delivery charge:</strong>{" "}
                    ₹{selectedProduct.delivery_charge.toLocaleString("en-IN")}
                  </p>
                )}
              </div>

              {cartError && <p className="auth-error">{cartError}</p>}

              <div className="product-quantity-picker">
                <label htmlFor="product-quantity">Quantity</label>
                <div className="product-quantity-control">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    onClick={() =>
                      setProductQuantity((quantity) =>
                        Math.max(1, quantity - 1)
                      )
                    }
                    disabled={productQuantity <= 1 || cartLoading}
                  >
                    −
                  </button>
                  <input
                    id="product-quantity"
                    name="quantity"
                    type="number"
                    min="1"
                    max={availableProductQuantity}
                    value={productQuantity}
                    onChange={(event) => {
                      const quantity = Number(event.target.value);
                      if (Number.isInteger(quantity) && quantity >= 1) {
                        setProductQuantity(
                          Math.min(quantity, availableProductQuantity)
                        );
                      }
                    }}
                    disabled={availableProductQuantity <= 0 || cartLoading}
                  />
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() =>
                      setProductQuantity((quantity) =>
                        Math.min(availableProductQuantity, quantity + 1)
                      )
                    }
                    disabled={
                      productQuantity >= availableProductQuantity ||
                      cartLoading
                    }
                  >
                    +
                  </button>
                </div>
                <small>
                  {availableProductQuantity} available to add
                </small>
              </div>

              <div className="product-detail-actions">
                <button
                  type="button"
                  className="product-detail-add-button"
                  onClick={() =>
                    addToCart(
                      selectedProduct,
                      selectedVariantId,
                      false,
                      productQuantity
                    )
                  }
                  disabled={
                    cartLoading ||
                    availableProductQuantity <= 0 ||
                    productQuantity > availableProductQuantity ||
                    (!!selectedProduct.variants?.length && !selectedVariant)
                  }
                >
                  {selectedStock <= 0
                    ? "Out of Stock"
                    : cartLoading
                      ? "Please wait..."
                      : "Add to Cart"}
                </button>
                <button
                  type="button"
                  className="product-detail-buy-button"
                  onClick={() =>
                    addToCart(
                      selectedProduct,
                      selectedVariantId,
                      true,
                      productQuantity
                    )
                  }
                  disabled={
                    cartLoading ||
                    availableProductQuantity <= 0 ||
                    productQuantity > availableProductQuantity ||
                    (!!selectedProduct.variants?.length && !selectedVariant)
                  }
                >
                  Buy Now
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : showCheckout ? (
        <section className="products checkout-section">
          <div className="checkout-panel">
            <button
              type="button"
              className="product-detail-back"
              onClick={() => {
                setShowCheckout(false);
                setShowCart(true);
              }}
            >
              ← Back to cart
            </button>
            <p className="product-detail-label">CHECKOUT</p>
            <h2>Review your order</h2>
            <p className="checkout-subtitle">
              Confirm your items and choose the demo payment option.
            </p>

            {cartError && <p className="auth-error">{cartError}</p>}

            <div className="checkout-content">
              <div className="checkout-order-items">
                <h3>Your items</h3>
                {cart.map((item) => {
                  const imageUrl = getProductImage(
                    products.find(
                      (product) => product.id === item.product_id
                    ),
                    item.variant_id
                  );

                  return (
                    <div className="checkout-item" key={item.id}>
                      <div className="checkout-item-product">
                        <div className="checkout-item-image">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={item.name}
                              loading="lazy"
                            />
                          ) : (
                            <Package size={20} aria-hidden="true" />
                          )}
                        </div>
                        <div>
                          <strong>{item.name}</strong>
                          {item.colour_name && <small>{item.colour_name}</small>}
                          {item.size_name && <small>Size: {item.size_name}</small>}
                          <small>Quantity: {item.quantity}</small>
                          {item.is_available === false && (
                            <small className="cart-unavailable">
                              No longer available in Plantora
                            </small>
                          )}
                        </div>
                      </div>
                      <strong>
                        ₹{item.subtotal.toLocaleString("en-IN")}
                      </strong>
                    </div>
                  );
                })}
                <div className="checkout-total">
                  <span>Total</span>
                  <strong>₹{cartTotal.toLocaleString("en-IN")}</strong>
                </div>
              </div>

              <div className="payment-selection">
                <h3>Payment method</h3>
                <div className="payment-option">
                  <CreditCard size={22} />
                  <div>
                    <strong>Simulated payment</strong>
                    <small>Portfolio demo · no real charge</small>
                  </div>
                  <span className="payment-selected">Selected</span>
                </div>
                <p className="payment-disclaimer">
                  This is a demonstration checkout. Selecting this option
                  places an order through Plantora’s existing order service;
                  it does not process a real payment.
                </p>
                <button
                  type="button"
                  className="shop-btn checkout-btn"
                  onClick={handlePlaceOrder}
                  disabled={
                    checkoutLoading ||
                    cartLoading ||
                    cart.length === 0 ||
                    cart.some((item) => item.quantity > item.stock_quantity)
                  }
                >
                  {checkoutLoading ? "Placing order..." : "Confirm demo order"}
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : showCart ? (
        <section className="products cart-page">
          <h2>Shopping Cart</h2>

          {cartError && (
            <p className="auth-error">{cartError}</p>
          )}

          {!user ? (
            <div>
              <p>Please log in to view your saved cart.</p>

              <button
                className="shop-btn"
                onClick={() => {
                  setShowCart(false);
                  setShowAuth(true);
                  setAuthMode("login");
                }}
              >
                Login
              </button>
            </div>
          ) : cartLoading && cart.length === 0 ? (
            <p>Loading cart...</p>
          ) : cart.length === 0 ? (
            <p>Your cart is empty.</p>
          ) : (
            <>
              {cart.map((item) => {
                const imageUrl = getProductImage(
                  products.find((product) => product.id === item.product_id),
                  item.variant_id
                );

                return (
                  <article className="cart-item" key={item.id}>
                    <div className="cart-item-product">
                      <div className="cart-item-image">
                        {imageUrl ? (
                          <img src={imageUrl} alt={item.name} loading="lazy" />
                        ) : (
                          <Package size={26} aria-hidden="true" />
                        )}
                      </div>
                      <div className="cart-item-details">
                        <h3>{item.name}</h3>
                        {item.colour_name && (
                          <p className="cart-item-variant">
                            Colour: {item.colour_name}
                          </p>
                        )}
                        {item.size_name && (
                          <p className="cart-item-variant">
                            Size: {item.size_name}
                          </p>
                        )}
                        <p>
                          ₹{item.price.toLocaleString("en-IN")} each
                        </p>
                        <small>{item.stock_quantity} in stock</small>
                        {item.is_available === false && (
                          <p className="cart-unavailable">
                            This product is no longer available in Plantora.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="cart-item-quantity">
                      <span>Quantity</span>
                      <div className="cart-quantity-control">
                        <button
                          type="button"
                          aria-label={`Decrease ${item.name} quantity`}
                          onClick={() =>
                            updateCartQuantity(
                              item.product_id,
                              item.quantity - 1,
                              item.variant_id
                            )
                          }
                          disabled={cartLoading || item.quantity <= 1}
                        >
                          −
                        </button>
                        <strong>{item.quantity}</strong>
                        <button
                          type="button"
                          aria-label={`Increase ${item.name} quantity`}
                          onClick={() =>
                            updateCartQuantity(
                              item.product_id,
                              item.quantity + 1,
                              item.variant_id
                            )
                          }
                          disabled={
                            cartLoading ||
                            item.quantity >= item.stock_quantity
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="cart-item-subtotal">
                      <span>Subtotal</span>
                      <strong>
                        ₹{item.subtotal.toLocaleString("en-IN")}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="cart-remove-button"
                      onClick={() =>
                        removeFromCart(item.product_id, item.variant_id)
                      }
                      disabled={cartLoading}
                    >
                      <Trash2 size={16} /> Remove
                    </button>
                  </article>
                );
              })}

              <div className="cart-total">
                <h2>
                  Total: ₹{cartTotal.toLocaleString("en-IN")}
                </h2>

                <button
                  type="button"
                  className="shop-btn checkout-btn"
                  onClick={() => {
                    setShowCart(false);
                    setShowCheckout(true);
                  }}
                  disabled={
                    checkoutLoading ||
                    cartLoading ||
                    cart.length === 0 ||
                    cart.some((item) => item.is_available === false) ||
                    cart.some(
                      (item) => item.is_available === false
                    ) ||
                    cart.some(
                      (item) => item.quantity > item.stock_quantity
                    )
                  }
                >
                  Proceed to Checkout
                </button>
              </div>
            </>
          )}

          <button
            className="shop-btn"
            onClick={() => setShowCart(false)}
          >
            Continue Shopping
          </button>
        </section>
      ) : (
        <main className="storefront">
          <section className="hero">
            <div>
              <p className="tagline">BRING NATURE HOME</p>

              <h2>Bring Nature Home</h2>

              <p>
                Discover beautiful indoor plants and thoughtful essentials to
                create a greener, calmer space you’ll love coming home to.
              </p>

              <button
                className="shop-btn"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCategory(null);

                  document
                    .getElementById("products")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Shop Plants
              </button>
            </div>
          </section>

          <section className="marketplace-paths" aria-label="Explore Plantora">
            <article className="marketplace-path buy-path">
              <span className="marketplace-path-kicker">FOR YOUR HOME & GARDEN</span>
              <h2>Find Your Perfect Plant.</h2>
              <p>Explore beautiful plants, pots and gardening essentials.</p>
              <button
                type="button"
                className="shop-btn"
                onClick={() =>
                  document.getElementById("products")?.scrollIntoView({
                    behavior: "smooth",
                  })
                }
              >
                Explore Plants
              </button>
            </article>
            <article className="marketplace-path sell-path" id="sell-plants">
              <span className="marketplace-path-kicker">GROW YOUR GARDENING BUSINESS</span>
              <h2>Share Your Plants With The World.</h2>
              <p>Turn your love for gardening into a selling opportunity.</p>
              <button
                type="button"
                className="shop-btn"
                onClick={openSellerPortal}
              >
                Start Selling
              </button>
            </article>
          </section>

          <section className="products" id="categories">
            <h2>Shop by Category</h2>
            <p>Find the perfect plants to bring every corner to life.</p>

            <div className="category-list">
              <button
                className={selectedCategory === null ? "active" : ""}
                onClick={() => setSelectedCategory(null)}
              >
                All Products
              </button>

              {marketplaceCategories.map((category) => (
                <button
                  key={category.id}
                  className={
                    selectedCategory === category.id ? "active" : ""
                  }
                  onClick={() => setSelectedCategory(category.id)}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </section>

          <section className="storefront-promo">
            <div>
              <p className="product-detail-label">A LITTLE MORE GREEN</p>
              <h2>Make space for your next favorite plant.</h2>
              <p>Thoughtfully chosen plants to help your home feel more alive.</p>
              <button
                type="button"
                className="shop-btn"
                onClick={() =>
                  document
                    .getElementById("products")
                    ?.scrollIntoView({ behavior: "smooth" })
                }
              >
                Explore Plants
              </button>
            </div>
          </section>

          <section className="why-plantora">
            <div>
              <span className="seller-kicker">A LITTLE MORE NATURE, EVERY DAY</span>
              <h2>Good things grow here.</h2>
              <p>Discover thoughtfully selected plants, practical care details, and independent growers who love what they do.</p>
            </div>
            <div className="why-plantora-points">
              <span><Leaf size={18} /> Plant-first marketplace</span>
              <span><CheckCircle2 size={18} /> Clear stock and care details</span>
              <span><Package size={18} /> Independent seller stores</span>
            </div>
          </section>

          <section className="products" id="products">
            <div className="product-list-heading">
              <div>
                <h2>
                  {productSort === "newest"
                    ? "Latest Arrivals"
                    : "Featured Plants"}
                </h2>
                <p>Meet the leafy favorites selected for your home.</p>
              </div>
              <div className="marketplace-filters">
                <label htmlFor="marketplace-minimum-price">
                  Min price
                  <input
                    id="marketplace-minimum-price"
                    name="minimum_price"
                    type="number"
                    min="0"
                    value={minimumPrice}
                    onChange={(event) => setMinimumPrice(event.target.value)}
                    aria-label="Minimum price"
                  />
                </label>
                <label htmlFor="marketplace-maximum-price">
                  Max price
                  <input
                    id="marketplace-maximum-price"
                    name="maximum_price"
                    type="number"
                    min="0"
                    value={maximumPrice}
                    onChange={(event) => setMaximumPrice(event.target.value)}
                    aria-label="Maximum price"
                  />
                </label>
                <label htmlFor="marketplace-availability">
                  Availability
                  <select
                    id="marketplace-availability"
                    name="availability"
                    value={availabilityFilter}
                    onChange={(event) =>
                      setAvailabilityFilter(
                        event.target.value as
                          | "all"
                          | "in-stock"
                          | "out-of-stock"
                      )
                    }
                  >
                    <option value="all">All stock</option>
                    <option value="in-stock">In stock</option>
                    <option value="out-of-stock">Out of stock</option>
                  </select>
                </label>
                <label htmlFor="marketplace-sort">
                  Sort by
                  <select
                    id="marketplace-sort"
                    name="sort"
                    value={productSort}
                    onChange={(event) =>
                      setProductSort(
                        event.target.value as
                          | "recommended"
                          | "newest"
                          | "price-low"
                          | "price-high"
                      )
                    }
                  >
                    <option value="recommended">Best sellers</option>
                    <option value="newest">Latest arrivals</option>
                    <option value="price-low">Price: low to high</option>
                    <option value="price-high">Price: high to low</option>
                  </select>
                </label>
              </div>
            </div>

            {marketplaceLoading ? (
              <p>Loading products...</p>
            ) : marketplaceError ? (
              <p className="auth-error" role="alert">{marketplaceError}</p>
            ) : sortedProducts.length === 0 ? (
              <p>No products found. Try another search.</p>
            ) : (
              <div className="product-grid">
                {sortedProducts.map((product) => {
                  const stock = product.stock_quantity ?? 0;

                  return (
                    <div
                      className="product-card"
                      key={product.id}
                    >
                      <div
              className="product-image clickable-product-image"
              role="button"
              tabIndex={0}
              aria-label={`View ${product.name} details`}
              onClick={() => openProduct(product)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  openProduct(product);
                }
              }}
            >
                        {product.image_url ? (
                          <img
                            src={resolveImageUrl(product.image_url) ?? undefined}
                            alt={product.name}
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <span className="image-placeholder">
                            {product.name}
                          </span>
                        )}
                      </div>
                      {(product.images?.length ?? 0) > 1 && (
                        <div
                          className="product-card-gallery"
                          aria-label={`${product.images?.length} photos of ${product.name}`}
                        >
                          {product.images?.map((image, index) => (
                            <button
                              key={`${image.id ?? image.image_url}-${index}`}
                              type="button"
                              aria-label={`View ${product.name} photo ${index + 1}`}
                              onClick={() => openProduct(product)}
                            >
                              <img
                                src={resolveImageUrl(image.image_url) ?? undefined}
                                alt=""
                                loading="lazy"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        className="product-wishlist-button"
                        aria-label={
                          wishlistIds.includes(product.id)
                            ? `Remove ${product.name} from wishlist`
                            : `Save ${product.name} to wishlist`
                        }
                        aria-pressed={wishlistIds.includes(product.id)}
                        onClick={() => void toggleWishlist(product)}
                      >
                        <Heart
                          size={18}
                          fill={
                            wishlistIds.includes(product.id)
                              ? "currentColor"
                              : "none"
                          }
                        />
                      </button>

                      <h3>
              <button
                type="button"
                className="product-name-link"
                onClick={() => openProduct(product)}
              >
                {product.name}
              </button>
            </h3>

                      <p>
                        ₹{product.price.toLocaleString("en-IN")}
                      </p>
                      {product.seller && (
                        <small className="product-seller-name">
                          From {product.seller.store_name}
                        </small>
                      )}

                      <div className="product-stock">
                        <span
                          className={`stock-badge ${
                            stock <= 0
                              ? "out"
                              : stock <= 5
                                ? "low"
                                : "available"
                          }`}
                        >
                          {getStockStatus(stock)}
                        </span>

                        {stock > 0 && (
                          <small>{stock} available</small>
                        )}
                      </div>

                      <div className="product-card-actions">
                        <button
                          type="button"
                          className="product-view-button"
                          onClick={() => openProduct(product)}
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            product.variants?.length
                              ? openProduct(product)
                              : addToCart(product)
                          }
                          disabled={cartLoading || stock <= 0}
                        >
                          {stock <= 0
                            ? "Out of Stock"
                            : cartLoading
                              ? "Please wait..."
                              : product.variants?.length
                                ? "Choose Options"
                                : "Add to Cart"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      )}

      {!showAuth && (
        <footer className="site-footer">
          <div className="footer-brand">
            <span className="footer-brand-mark">
              <Leaf size={18} />
            </span>
            <span>Plantora</span>
            <p>Bring Nature Home</p>
          </div>
          <p className="footer-copyright">
            © {new Date().getFullYear()} Plantora. All rights reserved.
          </p>
          <button
            type="button"
            className="footer-top-button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            Back to top ↑
          </button>
        </footer>
      )}
    </div>
  );
}

export default App;
