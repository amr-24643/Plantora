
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
} from "lucide-react";
import "./App.css";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

interface ProductVariant {
  id: number;
  product_id: number;
  colour_name: string;
  colour_hex: string;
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
  name: string;
  price: number;
  quantity: number;
  stock_quantity: number;
  subtotal: number;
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
  product_name: string;
  quantity: number;
  price: number;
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
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [cartError, setCartError] = useState("");
  const [cartLoading, setCartLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [ordersMessage, setOrdersMessage] = useState("");

  const [loading, setLoading] = useState(true);
  const [showCart, setShowCart] = useState(false);
  const [showAuth, setShowAuth] = useState(true);
  const [showAdmin, setShowAdmin] = useState(false);
  const [showOrders, setShowOrders] = useState(false);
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

  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [user, setUser] = useState<Customer | null>(null);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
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

  const refreshProducts = async () => {
    const response = await fetch(`${API}/api/products`);

    if (!response.ok) {
      throw new Error("Unable to refresh products");
    }

    const data: Product[] = await response.json();
    setProducts(data);

    return data;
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
    const token = localStorage.getItem("shopsphere_token");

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
    const token = localStorage.getItem("shopsphere_token");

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
    const token = localStorage.getItem("shopsphere_token");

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
    } catch (error) {
      setInventoryError(
        error instanceof Error ? error.message : "Unable to load inventory"
      );
    } finally {
      setInventoryLoading(false);
    }
  };

  const updateStock = async (productId: number) => {
    const token = localStorage.getItem("shopsphere_token");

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

  const handleOrderStatusChange = async (
    orderId: number,
    newStatus: string
  ) => {
    const token = localStorage.getItem("shopsphere_token");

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

  useEffect(() => {
    fetch(`${API}/api/products`)
      .then((response) => response.json())
      .then((data) => setProducts(data))
      .catch((error) => console.error("Products API error:", error))
      .finally(() => setLoading(false));

    fetch(`${API}/api/categories`)
      .then((response) => response.json())
      .then((data) => setCategories(data))
      .catch((error) => console.error("Categories API error:", error));

    const token = localStorage.getItem("shopsphere_token");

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
          setShowAuth(false);
        })
        .catch(() => {
          localStorage.removeItem("shopsphere_token");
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
    buyNow = false
  ) => {
    const token = localStorage.getItem("shopsphere_token");

    if (product.variants?.length && !variantId) {
      setCartError("Please select a colour first.");
      return;
    }

    const selectedVariant = product.variants?.find(
      (variant) => variant.id === variantId
    );
    const availableStock = selectedVariant
      ? selectedVariant.stock_quantity
      : product.stock_quantity;

    if (availableStock <= 0) {
      setCartError("This product is currently out of stock.");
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

      await loadCart(token);
      await refreshProducts();

      setShowCart(!buyNow);
      setShowCheckout(buyNow);
      setOrderConfirmation(null);
      setShowAuth(false);
      setShowAdmin(false);
      setShowOrders(false);
      setSelectedProduct(null);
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
    const token = localStorage.getItem("shopsphere_token");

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
    const token = localStorage.getItem("shopsphere_token");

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
    const token = localStorage.getItem("shopsphere_token");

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

  const filteredProducts = products.filter((product) => {
    const matchesCategory =
      selectedCategory === null ||
      product.category_id === selectedCategory;

    const matchesSearch = product.name
      .toLowerCase()
      .includes(searchTerm.trim().toLowerCase());

    return matchesCategory && matchesSearch;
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
      localStorage.setItem("shopsphere_token", token);
      setUser(customer);

      // Step 5: Load the customer's cart.
      await loadCart(token);

      // Step 6: Open the homepage.
      setShowAuth(false);
      setShowCart(false);
      setShowOrders(false);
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
    localStorage.removeItem("shopsphere_token");

    setUser(null);
    setCart([]);
    setCartTotal(0);
    setCartError("");
    setOrders([]);
    setOrdersError("");

    setShowAuth(true);
    setShowAdmin(false);
    setShowCart(false);
    setShowOrders(false);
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

    const token = localStorage.getItem("shopsphere_token");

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

    const token = localStorage.getItem("shopsphere_token");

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

    const token = localStorage.getItem("shopsphere_token");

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

    const token = localStorage.getItem("shopsphere_token");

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
    setSelectedVariantId(product.variants?.[0]?.id ?? null);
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

  const variantImage =
    selectedProduct?.images?.filter(
      (image) => image.variant_id === selectedVariantId
    )[0];

  const generalImage =
    selectedProduct?.images?.filter(
      (image) => image.variant_id === null
    )[0];

  const activeImage: ProductImage | null = selectedProduct
    ? variantImage ??
      generalImage ??
      (selectedProduct.image_url
        ? {
            id: null,
            product_id: selectedProduct.id,
            variant_id: null,
            image_url: selectedProduct.image_url,
            sort_order: 0,
          }
        : null)
    : null;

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
            setShowAdmin(false);
            setOrderConfirmation(null);
            setSelectedProduct(null);
          }}
        >
          ShopSphere
        </button>

        <div className="search">
          <input
            type="text"
            placeholder="Search products..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setShowCart(false);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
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
            Products
          </a>

          <a
            href="#categories"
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
            Categories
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

          <button
            aria-label="Customer account"
            onClick={() => {
              setShowAuth(!showAuth);
              setShowCart(false);
              setShowAdmin(false);
              setShowOrders(false);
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
            onClick={async () => {
              setShowCart(true);
              setShowAuth(false);
              setShowAdmin(false);
              setShowOrders(false);
              setShowCheckout(false);
              setOrderConfirmation(null);
              setMobileMenuOpen(false);
              setSelectedProduct(null);

              const token = localStorage.getItem("shopsphere_token");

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
        <section className="products auth-section">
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
            <div className="auth-card">
              <h2>
                {authMode === "login"
                  ? "Customer Login"
                  : "Create Your Account"}
              </h2>

              <p>
                {authMode === "login"
                  ? "Welcome back to ShopSphere!"
                  : "Register to start shopping with us."}
              </p>

              {authError && (
                <p className="auth-error">{authError}</p>
              )}

              {authMessage && (
                <p className="auth-success">{authMessage}</p>
              )}

              <form className="auth-form" onSubmit={handleAuthSubmit}>
                {authMode === "register" && (
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    minLength={2}
                    maxLength={100}
                    required
                  />
                )}

                <input
                  type="email"
                  placeholder="Email Address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                />

                <input
                  type="password"
                  placeholder="Password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  minLength={8}
                  maxLength={128}
                  required
                />

                <button
                  type="submit"
                  className="shop-btn"
                  disabled={authLoading}
                >
                  {authLoading
                    ? "Please wait..."
                    : authMode === "login"
                      ? "Login"
                      : "Register"}
                </button>
              </form>

              <p>
                {authMode === "login"
                  ? "Don't have an account?"
                  : "Already have an account?"}
              </p>

              <button
                className="auth-switch"
                onClick={() => {
                  setAuthMode(
                    authMode === "login" ? "register" : "login"
                  );
                  setAuthError("");
                  setAuthMessage("");
                }}
              >
                {authMode === "login"
                  ? "Create Account"
                  : "Login Here"}
              </button>
            </div>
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
                    className="admin-product-card"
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
                        {order.status.toUpperCase()}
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
                            <div key={item.product_id}>
                              <p>
                                <strong>{item.product_name}</strong>
                              </p>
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
          <p>Manage your ShopSphere store</p>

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
              <label>Product Name</label>
              <input
                type="text"
                placeholder="Enter product name"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                minLength={2}
                maxLength={100}
                required
              />

              <label>Price (₹)</label>
              <input
                type="number"
                placeholder="Enter product price"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                min="0.01"
                step="0.01"
                required
              />

              <label>Description</label>
              <textarea
                placeholder="Enter product description"
                value={productDescription}
                onChange={(e) => setProductDescription(e.target.value)}
                maxLength={500}
              />

              <label>Product Image URL</label>
              <input
                type="url"
                placeholder="Paste product image URL"
                value={productImageUrl}
                onChange={(e) => setProductImageUrl(e.target.value)}
                maxLength={500}
              />

              <label>Category</label>
              <select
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

              <label>Initial Stock Quantity</label>
              <input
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

                    <div className="inventory-update">
                      <label htmlFor={`stock-${product.id}`}>
                        New quantity
                      </label>

                      <input
                        id={`stock-${product.id}`}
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
              <label>Category Name</label>

              <input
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
                  className="admin-product-card"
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
                      <p key={item.product_id}>
                        {item.product_name} — Quantity: {item.quantity}
                        {" — "}₹{item.price.toLocaleString("en-IN")} each
                      </p>
                    ))}

                    <label htmlFor={`order-status-${order.order_id}`}>
                      Order Status
                    </label>

                    <select
                      id={`order-status-${order.order_id}`}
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
                    src={activeImage.image_url}
                    alt={`${selectedProduct.name}${selectedVariant ? ` - ${selectedVariant.colour_name}` : ""}`}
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

            </div>

            <div className="product-detail-info">
              <p className="product-detail-label">SHOPSPHERE PRODUCT</p>

              <h2>{selectedProduct.name}</h2>

              <p className="product-detail-price">
                ₹{selectedProduct.price.toLocaleString("en-IN")}
              </p>

              <div className="product-detail-divider" />

              {selectedProduct.variants &&
                selectedProduct.variants.length > 0 && (
                  <div className="product-colour-section">
                    <h3>Select Colour</h3>

                    <div className="product-colour-options">
                      {selectedProduct.variants.map((variant) => (
                        <button
                          type="button"
                          key={variant.id}
                          className={`product-colour-option ${
                            selectedVariantId === variant.id ? "active" : ""
                          }`}
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                          }}
                        >
                          <span
                            className="colour-swatch"
                            style={{ backgroundColor: variant.colour_hex }}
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

              <h3>Product Description</h3>

              <p className="product-detail-description">
                {selectedProduct.description ||
                  "No description is available for this product yet."}
              </p>

              <div className="product-detail-meta">
                <p>
                  <strong>Category:</strong>{" "}
                  {categories.find(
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
              </div>

              <div className="product-detail-actions">
                <button
                  type="button"
                  className="product-detail-add-button"
                  onClick={() =>
                    addToCart(selectedProduct, selectedVariantId)
                  }
                  disabled={
                    cartLoading ||
                    selectedStock <= 0 ||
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
                    addToCart(selectedProduct, selectedVariantId, true)
                  }
                  disabled={
                    cartLoading ||
                    selectedStock <= 0 ||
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
                {cart.map((item) => (
                  <div className="checkout-item" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      {item.colour_name && <small>{item.colour_name}</small>}
                      <small>Quantity: {item.quantity}</small>
                    </div>
                    <strong>
                      ₹{item.subtotal.toLocaleString("en-IN")}
                    </strong>
                  </div>
                ))}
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
                  places an order through ShopSphere’s existing order API;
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
        <section className="products">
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
              {cart.map((item) => (
                <div className="cart-item" key={item.id}>
                  <h3>{item.name}</h3>

                  <p>
                    Price: ₹{item.price.toLocaleString("en-IN")}
                  </p>

                  <p>Available stock: {item.stock_quantity}</p>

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

                    <strong>Quantity: {item.quantity}</strong>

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

                  <p>
                    Subtotal: ₹{item.subtotal.toLocaleString("en-IN")}
                  </p>

                  <button
                    onClick={() => removeFromCart(item.product_id, item.variant_id)}
                    disabled={cartLoading}
                  >
                    <Trash2 size={16} /> Remove
                  </button>
                </div>
              ))}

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
        <>
          <main className="hero">
            <div>
              <p className="tagline">WELCOME TO SHOPSPHERE</p>

              <h2>Everything You Need, All in One Place.</h2>

              <p>Discover amazing products at great prices.</p>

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
                Shop Now
              </button>
            </div>
          </main>

          <section className="products" id="categories">
            <h2>Shop by Category</h2>
            <p>Explore products by category</p>

            <div className="category-list">
              <button
                className={selectedCategory === null ? "active" : ""}
                onClick={() => setSelectedCategory(null)}
              >
                All Products
              </button>

              {categories.map((category) => (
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

          <section className="products" id="products">
            <h2>Featured Products</h2>
            <p>Explore our popular products</p>

            {loading ? (
              <p>Loading products...</p>
            ) : filteredProducts.length === 0 ? (
              <p>No products found. Try another search.</p>
            ) : (
              <div className="product-grid">
                {filteredProducts.map((product) => {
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
                            src={product.image_url}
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

                      <button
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
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default App;
