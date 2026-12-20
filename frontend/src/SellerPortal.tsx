import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Leaf,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import DirectPlantListing from "./DirectPlantListing";
import { sellerRequest as request } from "./sellerApi";

interface SellerPortalProps {
  api: string;
  token: string;
  categories: { id: number; name: string }[];
  onBackToShop: () => void;
}

interface SellerProfile {
  id: number;
  user_id: number;
  store_name: string;
  description: string;
  location: string;
  contact_email: string;
  contact_phone: string | null;
  approval_status: "pending" | "approved" | "rejected" | "suspended";
  profile_image_url?: string | null;
}

interface ListingImage {
  id: number | null;
  image_url: string;
}

interface SellerProduct {
  id: number;
  name: string;
  price: number;
  description: string;
  category_id: number;
  category_name: string;
  location: string | null;
  stock_quantity: number;
  image_url: string | null;
  images: ListingImage[];
  listing_status: "active" | "inactive" | "hidden" | "rejected";
  approval_status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  product_type: "plant" | "gardening_product";
  care_instructions: string | null;
  plant_type: string | null;
  sunlight_requirements: string | null;
  watering_requirements: string | null;
  suitable_location: string | null;
  care_difficulty: string | null;
  plant_size: string | null;
  botanical_name: string | null;
  material: string | null;
  usage: string | null;
  original_price: number | null;
  delivery_available: boolean;
  estimated_dispatch_days: number | null;
  delivery_charge: number;
}

interface SellerOrderProduct {
  order_item_id: number;
  product_name: string;
  quantity: number;
  price: number;
  fulfillment_status: "pending" | "processing" | "shipped" | "delivered";
}

interface SellerOrder {
  order_id: number;
  created_at: string | null;
  status: string;
  customer_name: string;
  products: SellerOrderProduct[];
}

interface SalesSummary {
  total_listings: number;
  active_products: number;
  pending_orders: number;
  completed_orders: number;
  units_sold: number;
  sales_value: number;
  products: {
    product_id: number;
    name: string;
    units_sold: number;
    sales_value: number;
  }[];
}

interface SellerApplicationForm {
  store_name: string;
  description: string;
  location: string;
  contact_email: string;
  contact_phone: string;
}

interface ListingDraft {
  name: string;
  category_id: string;
  description: string;
  care_instructions: string;
  location: string;
  product_type: "plant" | "gardening_product";
  plant_type: string;
  sunlight_requirements: string;
  watering_requirements: string;
  suitable_location: string;
  care_difficulty: string;
  plant_size: string;
  botanical_name: string;
  material: string;
  usage: string;
  price: string;
  original_price: string;
  stock_quantity: string;
  delivery_available: boolean;
  estimated_dispatch_days: string;
  delivery_charge: string;
}

interface PhotoDraft {
  file: File;
  preview: string;
}

const initialApplication: SellerApplicationForm = {
  store_name: "",
  description: "",
  location: "",
  contact_email: "",
  contact_phone: "",
};

const initialListing: ListingDraft = {
  name: "",
  category_id: "",
  description: "",
  care_instructions: "",
  location: "",
  product_type: "plant",
  plant_type: "",
  sunlight_requirements: "",
  watering_requirements: "",
  suitable_location: "",
  care_difficulty: "",
  plant_size: "",
  botanical_name: "",
  material: "",
  usage: "",
  price: "",
  original_price: "",
  stock_quantity: "1",
  delivery_available: true,
  estimated_dispatch_days: "3",
  delivery_charge: "0",
};

const steps = [
  "Photos",
  "Details",
  "Care & use",
  "Pricing",
  "Delivery",
  "Preview",
  "Submit for review",
];

function currency(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export default function SellerPortal({
  api,
  token,
  categories,
  onBackToShop,
}: SellerPortalProps) {
  const [application, setApplication] = useState<SellerProfile | null>(null);
  const [applicationForm, setApplicationForm] =
    useState<SellerApplicationForm>(initialApplication);
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [page, setPage] = useState<
    "dashboard" | "products" | "orders" | "sales" | "profile" | "listing"
  >("listing");
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<ListingDraft>(initialListing);
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const photosRef = useRef<PhotoDraft[]>([]);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<ListingDraft>(initialListing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [completedRefreshKey, setCompletedRefreshKey] = useState<number | null>(
    null,
  );
  const loading = completedRefreshKey !== refreshKey;
  const [updatingOrderItem, setUpdatingOrderItem] = useState<number | null>(
    null,
  );
  const [uploadingPhotosFor, setUploadingPhotosFor] = useState<number | null>(
    null,
  );
  const [uploadingProfileImage, setUploadingProfileImage] = useState(false);

  const refreshData = () => {
    setError("");
    setRefreshKey((key) => key + 1);
  };

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(
    () => () => {
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview));
    },
    [],
  );

  useEffect(() => {
    let active = true;

    const load = async () => {
      const currentApplication = await request<SellerProfile | { approval_status: null }>(
        api,
        token,
        "/api/sellers/application",
      );
      if (!active) return;
      if (currentApplication.approval_status === null) {
        setApplication(null);
        setCompletedRefreshKey(refreshKey);
        return;
      }

      setApplication(currentApplication);
      setApplicationForm({
        store_name: currentApplication.store_name,
        description: currentApplication.description,
        location: currentApplication.location,
        contact_email: currentApplication.contact_email,
        contact_phone: currentApplication.contact_phone ?? "",
      });

      if (currentApplication.approval_status === "approved") {
        const [ownProducts, ownOrders, ownSales] = await Promise.all([
          request<SellerProduct[]>(api, token, "/api/sellers/products"),
          request<SellerOrder[]>(api, token, "/api/sellers/orders"),
          request<SalesSummary>(api, token, "/api/sellers/sales"),
        ]);
        if (!active) return;
        setProducts(ownProducts);
        setOrders(ownOrders);
        setSales(ownSales);
      }
      if (active) setCompletedRefreshKey(refreshKey);
    };

    void load().catch((loadError: unknown) => {
      if (!active) return;
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Unable to load your seller portal.",
      );
      setCompletedRefreshKey(refreshKey);
    });

    return () => {
      active = false;
    };
  }, [api, token, refreshKey]);

  const updateApplicationField = (
    field: keyof SellerApplicationForm,
    value: string,
  ) => {
    setApplicationForm((previous) => ({ ...previous, [field]: value }));
  };

  const submitApplication = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await request(api, token, "/api/sellers/application", {
        method: "POST",
        body: JSON.stringify(applicationForm),
      });
      setNotice("Your seller application was submitted for review.");
      refreshData();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to submit your application.",
      );
    } finally {
      setSaving(false);
    }
  };

  const clearPhotos = () => {
    photos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    setPhotos([]);
  };

  const startListing = () => {
    setDraft({
      ...initialListing,
      category_id: categories[0] ? String(categories[0].id) : "",
      location: application?.location ?? "",
    });
    clearPhotos();
    setStep(1);
    setError("");
    setNotice("");
    setPage("listing");
  };

  const setDraftField = <K extends keyof ListingDraft>(
    field: K,
    value: ListingDraft[K],
  ) => setDraft((previous) => ({ ...previous, [field]: value }));

  const selectPhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (selected.length + photos.length > 6) {
      setError("Choose no more than six product photos.");
      return;
    }
    const invalid = selected.find(
      (file) =>
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024,
    );
    if (invalid) {
      setError("Photos must be JPEG, PNG, or WebP files under 5 MB each.");
      return;
    }
    setError("");
    setPhotos((previous) => [
      ...previous,
      ...selected.map((file) => ({
        file,
        preview: URL.createObjectURL(file),
      })),
    ]);
  };

  const canAdvance = (): boolean => {
    if (step === 1 && photos.length === 0) {
      setError("Add at least one product photo to continue.");
      return false;
    }
    if (step === 2) {
      if (
        draft.name.trim().length < 2 ||
        !draft.category_id ||
        draft.description.trim().length < 10
      ) {
        setError("Add a name, category, and description of at least 10 characters.");
        return false;
      }
    }
    if (step === 4) {
      const price = Number(draft.price);
      const stock = Number(draft.stock_quantity);
      if (
        !Number.isFinite(price) ||
        price <= 0 ||
        !Number.isInteger(stock) ||
        stock < 0
      ) {
        setError("Enter a valid selling price and whole-number stock quantity.");
        return false;
      }
    }
    setError("");
    return true;
  };

  const removePhoto = (index: number) => {
    setPhotos((previous) => {
      const removed = previous[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return previous.filter((_, photoIndex) => photoIndex !== index);
    });
  };

  const listingPayload = () => ({
    name: draft.name.trim(),
    category_id: Number(draft.category_id),
    description: draft.description.trim(),
    care_instructions: draft.care_instructions.trim() || null,
    location: draft.location.trim(),
    product_type: draft.product_type,
    plant_type: draft.product_type === "plant" ? draft.plant_type.trim() : null,
    sunlight_requirements:
      draft.product_type === "plant" ? draft.sunlight_requirements.trim() : null,
    watering_requirements:
      draft.product_type === "plant" ? draft.watering_requirements.trim() : null,
    suitable_location:
      draft.product_type === "plant" ? draft.suitable_location.trim() : null,
    care_difficulty:
      draft.product_type === "plant" ? draft.care_difficulty : null,
    plant_size: draft.plant_size.trim(),
    botanical_name: draft.botanical_name.trim() || null,
    material:
      draft.product_type === "gardening_product" ? draft.material.trim() : null,
    usage: draft.product_type === "gardening_product" ? draft.usage.trim() : null,
    price: Number(draft.price),
    original_price: draft.original_price ? Number(draft.original_price) : null,
    stock_quantity: Number(draft.stock_quantity),
    delivery_available: draft.delivery_available,
    estimated_dispatch_days: Number(draft.estimated_dispatch_days),
    delivery_charge: Number(draft.delivery_charge),
  });

  const publishListing = async () => {
    if (photos.length === 0) {
      setError("Upload at least one plant photo.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const formData = new FormData();
      formData.append("product_json", JSON.stringify(listingPayload()));
      photos.forEach(({ file }) => formData.append("images", file));
      await request(api, token, "/api/sellers/products", {
        method: "POST",
        body: formData,
      });
      setNotice("Your plant was submitted for admin approval.");
      setPage("products");
      refreshData();
      clearPhotos();
      setDraft(initialListing);
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : "Unable to publish your product.",
      );
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (product: SellerProduct) => {
    setEditingProductId(product.id);
    setEditDraft({
      ...initialListing,
      name: product.name,
      category_id: String(product.category_id),
      description: product.description,
      care_instructions: product.care_instructions ?? "",
      location: product.location ?? "",
      product_type: product.product_type,
      plant_type: product.plant_type ?? "",
      sunlight_requirements: product.sunlight_requirements ?? "",
      watering_requirements: product.watering_requirements ?? "",
      suitable_location: product.suitable_location ?? "",
      care_difficulty: product.care_difficulty ?? "",
      plant_size: product.plant_size ?? "",
      botanical_name: product.botanical_name ?? "",
      material: product.material ?? "",
      usage: product.usage ?? "",
      price: String(product.price),
      original_price: product.original_price ? String(product.original_price) : "",
      stock_quantity: String(product.stock_quantity),
      delivery_available: product.delivery_available,
      estimated_dispatch_days: String(product.estimated_dispatch_days ?? 3),
      delivery_charge: String(product.delivery_charge),
    });
  };

  const saveEditedProduct = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (editingProductId === null) return;
    setSaving(true);
    setError("");
    try {
      const response = await request(api, token, `/api/sellers/products/${editingProductId}`, {
        method: "PUT",
        body: JSON.stringify({
          ...listingPayloadFor(editDraft),
        }),
      });
      setNotice("Your changes were submitted for admin review. The listing stays hidden until it is approved.");
      setEditingProductId(null);
      refreshData();
      return response;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to update listing.");
    } finally {
      setSaving(false);
    }
  };

  const setEditField = <K extends keyof ListingDraft>(
    field: K,
    value: ListingDraft[K],
  ) => setEditDraft((previous) => ({ ...previous, [field]: value }));

  const toggleProductStatus = async (product: SellerProduct) => {
    const nextStatus = product.listing_status === "inactive" ? "active" : "inactive";
    setSaving(true);
    setError("");
    try {
      await request(api, token, `/api/sellers/products/${product.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      refreshData();
      setNotice(`Listing ${nextStatus === "active" ? "activated" : "deactivated"}.`);
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : "Unable to update listing.");
    } finally {
      setSaving(false);
    }
  };

  const uploadMorePhotos = async (
    productId: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (selected.length === 0) return;
    if (
      selected.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 5 * 1024 * 1024,
      )
    ) {
      setError("Photos must be JPEG, PNG, or WebP files under 5 MB each.");
      return;
    }
    const formData = new FormData();
    selected.forEach((file) => formData.append("images", file));
    setUploadingPhotosFor(productId);
    setError("");
    try {
      await request(api, token, `/api/sellers/products/${productId}/images`, {
        method: "POST",
        body: formData,
      });
      setNotice("Photos added and the listing was resubmitted for admin review.");
      refreshData();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to upload photos.");
    } finally {
      setUploadingPhotosFor(null);
    }
  };

  const removeProductPhoto = async (productId: number, imageId: number) => {
    setError("");
    try {
      await request(
        api,
        token,
        `/api/sellers/products/${productId}/images/${imageId}`,
        { method: "DELETE" },
      );
      refreshData();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Unable to remove photo.");
    }
  };

  const advanceOrderItem = async (item: SellerOrderProduct) => {
    const nextStatus = {
      pending: "processing",
      processing: "shipped",
      shipped: "delivered",
      delivered: undefined,
    }[item.fulfillment_status];
    if (!nextStatus) return;
    setUpdatingOrderItem(item.order_item_id);
    setError("");
    try {
      await request(
        api,
        token,
        `/api/sellers/orders/items/${item.order_item_id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      refreshData();
      setNotice("Fulfilment status updated.");
    } catch (orderError) {
      setError(orderError instanceof Error ? orderError.message : "Unable to update order.");
    } finally {
      setUpdatingOrderItem(null);
    }
  };

  const saveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await request(api, token, "/api/sellers/me", {
        method: "PUT",
        body: JSON.stringify(applicationForm),
      });
      setNotice("Seller profile saved.");
      refreshData();
    } catch (profileError) {
      setError(profileError instanceof Error ? profileError.message : "Unable to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const uploadProfilePhoto = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 8 * 1024 * 1024
    ) {
      setError("Choose a JPEG, PNG, or WebP profile photo under 8 MB.");
      return;
    }
    const formData = new FormData();
    formData.append("image", file);
    setUploadingProfileImage(true);
    setError("");
    try {
      await request(api, token, "/api/sellers/profile-image", {
        method: "POST",
        body: formData,
      });
      setNotice("Store profile photo updated.");
      refreshData();
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Unable to update profile photo.",
      );
    } finally {
      setUploadingProfileImage(false);
    }
  };

  const field = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: {
      type?: string;
      required?: boolean;
      min?: string;
      max?: string;
      step?: string;
      placeholder?: string;
      id?: string;
      name?: string;
    } = {},
  ) => {
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const id = options.id ?? `seller-${key}`;
    return (
      <label className="seller-field" htmlFor={id}>
        <span>{label}</span>
        <input
          id={id}
          name={options.name ?? `seller_${key.replace(/-/g, "_")}`}
          type={options.type ?? "text"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={options.required}
          min={options.min}
          max={options.max}
          step={options.step}
          placeholder={options.placeholder}
        />
      </label>
    );
  };

  const textarea = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    required = false,
    maxLength?: number,
  ) => {
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const id = `seller-${key}`;
    return (
      <label className="seller-field" htmlFor={id}>
        <span>{label}</span>
        <textarea
          id={id}
          name={`seller_${key.replace(/-/g, "_")}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
          maxLength={maxLength}
        />
      </label>
    );
  };

  const listingPayloadFor = (value: ListingDraft) => ({
    name: value.name.trim(),
    category_id: Number(value.category_id),
    description: value.description.trim(),
    care_instructions: value.care_instructions.trim() || null,
    location: value.location.trim(),
    product_type: value.product_type,
    plant_type: value.product_type === "plant" ? value.plant_type.trim() || null : null,
    sunlight_requirements:
      value.product_type === "plant" ? value.sunlight_requirements.trim() || null : null,
    watering_requirements:
      value.product_type === "plant" ? value.watering_requirements.trim() || null : null,
    suitable_location:
      value.product_type === "plant" ? value.suitable_location.trim() || null : null,
    care_difficulty: value.product_type === "plant" ? value.care_difficulty || null : null,
    plant_size: value.plant_size.trim() || null,
    botanical_name: value.botanical_name.trim() || null,
    material: value.product_type === "gardening_product" ? value.material.trim() || null : null,
    usage: value.product_type === "gardening_product" ? value.usage.trim() || null : null,
    price: Number(value.price),
    original_price: value.original_price ? Number(value.original_price) : null,
    stock_quantity: Number(value.stock_quantity),
    delivery_available: value.delivery_available,
    estimated_dispatch_days: Number(value.estimated_dispatch_days),
    delivery_charge: Number(value.delivery_charge),
  });

  if (page === "listing" && application?.approval_status !== "suspended") {
    return (
      <DirectPlantListing
        api={api}
        token={token}
        categories={categories}
        canManageListings={application?.approval_status === "approved"}
        onBackToShop={onBackToShop}
        onPublished={refreshData}
        onManageListings={() => {
          setPage("products");
          refreshData();
        }}
      />
    );
  }

  if (loading) {
    return (
      <main className="seller-portal">
        <p className="seller-loading">Loading your seller space…</p>
      </main>
    );
  }

  if (application?.approval_status !== "approved") {
    const status = application?.approval_status;
    return (
      <main className="seller-portal">
        <button className="seller-back-link" onClick={onBackToShop}>
          <ArrowLeft size={17} /> Back to Plantora
        </button>
        <section className="seller-application-card">
          <span className="seller-kicker">GROW WITH PLANTORA</span>
          <h1>{status ? "Your seller application" : "Become a Plantora seller"}</h1>
          {status === "pending" ? (
            <div className="seller-status-note pending">
              <strong>Application pending</strong>
              <p>Our team is reviewing your store details. We’ll show your seller dashboard here once approved.</p>
            </div>
          ) : status === "suspended" ? (
            <div className="seller-status-note rejected">
              <strong>Seller access suspended</strong>
              <p>Please contact Plantora support if you believe this is a mistake.</p>
            </div>
          ) : (
            <>
              <p className="seller-intro">
                Share your plants and gardening finds with a community that loves growing.
                Every seller is reviewed before their first listing.
              </p>
              {status === "rejected" && (
                <div className="seller-status-note rejected">
                  <strong>Application not approved</strong>
                  <p>You can update your details and submit a new application for review.</p>
                </div>
              )}
              <form className="seller-form-grid" onSubmit={submitApplication}>
                {field("Store name", applicationForm.store_name, (value) => updateApplicationField("store_name", value), { required: true })}
                {field("Your location", applicationForm.location, (value) => updateApplicationField("location", value), { required: true })}
                {field("Contact email", applicationForm.contact_email, (value) => updateApplicationField("contact_email", value), { type: "email", required: true })}
                {field("Contact phone (optional)", applicationForm.contact_phone, (value) => updateApplicationField("contact_phone", value), { type: "tel" })}
                <div className="seller-form-wide">
                  {textarea("Tell us about your store and gardening experience", applicationForm.description, (value) => updateApplicationField("description", value), true, 1200)}
                </div>
                <div className="seller-form-wide">
                  {error && <p className="auth-error" role="alert">{error}</p>}
                  {notice && <p className="auth-success" role="status">{notice}</p>}
                  <button className="shop-btn" type="submit" disabled={saving}>
                    {saving ? "Submitting…" : status === "rejected" ? "Resubmit application" : "Apply to become a seller"}
                  </button>
                </div>
              </form>
            </>
          )}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {notice && <p className="auth-success" role="status">{notice}</p>}
        </section>
      </main>
    );
  }

  const renderListingStep = () => {
    if (step === 1) {
      return (
        <section className="seller-step-content">
          <h2>Show your product at its best</h2>
          <p>Upload up to six clear JPEG, PNG, or WebP photos (5 MB max each).</p>
          <label className="seller-photo-picker" htmlFor="seller-listing-photos">
            <ImagePlus size={27} />
            <span>Add product photos</span>
            <input
              id="seller-listing-photos"
              name="images"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={selectPhotos}
            />
          </label>
          <div className="seller-photo-grid">
            {photos.map((photo, index) => (
              <figure key={`${photo.file.name}-${index}`}>
                <img src={photo.preview} alt={`Product preview ${index + 1}`} />
                <button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => removePhoto(index)}>
                  <Trash2 size={15} />
                </button>
              </figure>
            ))}
          </div>
        </section>
      );
    }
    if (step === 2) {
      return (
        <section className="seller-step-content">
          <h2>Tell shoppers what you’re selling</h2>
          {field("Product name", draft.name, (value) => setDraftField("name", value), { required: true })}
          <label className="seller-field" htmlFor="seller-listing-category">
            <span>Category</span>
            <select
              id="seller-listing-category"
              name="category_id"
              value={draft.category_id}
              onChange={(event) => setDraftField("category_id", event.target.value)}
              required
            >
              <option value="">Choose a category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="seller-field" htmlFor="seller-listing-product-type">
            <span>Product type</span>
            <select
              id="seller-listing-product-type"
              name="product_type"
              value={draft.product_type}
              onChange={(event) => setDraftField("product_type", event.target.value as ListingDraft["product_type"])}
            >
              <option value="plant">Plant</option>
              <option value="gardening_product">Gardening product</option>
            </select>
          </label>
          {textarea("Description", draft.description, (value) => setDraftField("description", value), true, 500)}
        </section>
      );
    }
    if (step === 3) {
      return (
        <section className="seller-step-content">
          <h2>{draft.product_type === "plant" ? "Help shoppers care for this plant" : "Add useful product details"}</h2>
          {draft.product_type === "plant" ? (
            <>
              {field("Plant type", draft.plant_type, (value) => setDraftField("plant_type", value), { required: true })}
              {field("Sunlight requirements", draft.sunlight_requirements, (value) => setDraftField("sunlight_requirements", value), { required: true, placeholder: "e.g. Bright indirect light" })}
              {field("Watering requirements", draft.watering_requirements, (value) => setDraftField("watering_requirements", value), { required: true, placeholder: "e.g. Water when topsoil feels dry" })}
              {field("Suitable location", draft.suitable_location, (value) => setDraftField("suitable_location", value), { required: true, placeholder: "e.g. Indoors, near a bright window" })}
              <label className="seller-field" htmlFor="seller-listing-care-difficulty">
                <span>Care difficulty</span>
                <select
                  id="seller-listing-care-difficulty"
                  name="care_difficulty"
                  value={draft.care_difficulty}
                  onChange={(event) => setDraftField("care_difficulty", event.target.value)}
                  required
                >
                  <option value="">Choose difficulty</option>
                  <option>Beginner</option><option>Easy</option><option>Moderate</option><option>Advanced</option>
                </select>
              </label>
              {field("Plant size", draft.plant_size, (value) => setDraftField("plant_size", value), { required: true, placeholder: "e.g. 30 cm tall" })}
              {field("Botanical name (optional)", draft.botanical_name, (value) => setDraftField("botanical_name", value))}
              {textarea("Plant care instructions (optional)", draft.care_instructions, (value) => setDraftField("care_instructions", value), false, 2000)}
            </>
          ) : (
            <>
              {field("Material", draft.material, (value) => setDraftField("material", value), { required: true })}
              {field("Size", draft.plant_size, (value) => setDraftField("plant_size", value), { required: true })}
              {textarea("How is it used?", draft.usage, (value) => setDraftField("usage", value), true, 255)}
            </>
          )}
        </section>
      );
    }
    if (step === 4) {
      return (
        <section className="seller-step-content">
          <h2>Set your price and stock</h2>
          {field("Selling price (INR)", draft.price, (value) => setDraftField("price", value), { type: "number", min: "0.01", step: "0.01", required: true })}
          {field("Original price (optional)", draft.original_price, (value) => setDraftField("original_price", value), { type: "number", min: "0.01", step: "0.01" })}
          {field("Available stock", draft.stock_quantity, (value) => setDraftField("stock_quantity", value), { type: "number", min: "0", step: "1", required: true })}
        </section>
      );
    }
    if (step === 5) {
      return (
        <section className="seller-step-content">
          <h2>Delivery details</h2>
          <p>Your store location is {application?.location}.</p>
          <label className="seller-checkbox" htmlFor="seller-delivery-available">
            <input
              id="seller-delivery-available"
              name="delivery_available"
              type="checkbox"
              checked={draft.delivery_available}
              onChange={(event) => setDraftField("delivery_available", event.target.checked)}
            />
            <span>I can deliver this product</span>
          </label>
          {field("Estimated dispatch time (days)", draft.estimated_dispatch_days, (value) => setDraftField("estimated_dispatch_days", value), { type: "number", min: "0", max: "90", step: "1", required: true })}
          {field("Delivery charge (INR)", draft.delivery_charge, (value) => setDraftField("delivery_charge", value), { type: "number", min: "0", step: "0.01", required: true })}
        </section>
      );
    }

    const categoryName = categories.find((category) => String(category.id) === draft.category_id)?.name ?? "Plantora";
    return (
      <section className="seller-step-content">
        <h2>{step === 6 ? "Preview your listing" : "Ready to publish?"}</h2>
        <div className="seller-listing-preview">
          {photos[0] && <img src={photos[0].preview} alt={draft.name || "Product preview"} />}
          <div>
            <span className="seller-kicker">{categoryName}</span>
            <h3>{draft.name || "Your product name"}</h3>
            <p>{draft.description || "Your product description will appear here."}</p>
            <strong>{currency(Number(draft.price) || 0)}</strong>
            <small>{draft.stock_quantity || "0"} available · {draft.product_type === "plant" ? draft.plant_type : draft.material}</small>
          </div>
        </div>
        {step === 7 && (
          <div className="seller-status-note pending">
            <strong>Admin review required</strong>
            <p>Your listing will stay hidden from shoppers until an administrator approves it.</p>
          </div>
        )}
      </section>
    );
  };

  return (
    <main className="seller-portal">
      <div className="seller-portal-heading">
        <div>
          <span className="seller-kicker"><Leaf size={15} /> SELLER SPACE</span>
          <h1>{application.store_name}</h1>
        </div>
        <button className="seller-back-link" onClick={onBackToShop}><ArrowLeft size={17} /> Back to Plantora</button>
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="auth-success" role="status">{notice}</p>}

      <div className="seller-portal-layout">
        <nav className="seller-side-nav" aria-label="Seller navigation">
          {(["dashboard", "products", "orders", "sales", "profile"] as const).map((item) => (
            <button key={item} className={page === item ? "active" : ""} onClick={() => { setPage(item); setError(""); }}>
              {item === "dashboard" ? "Overview" : item === "products" ? "My products" : item === "orders" ? "My orders" : item === "sales" ? "Sales" : "Store profile"}
            </button>
          ))}
        </nav>

        <div className="seller-portal-content">
          {page === "dashboard" && (
            <section>
              <div className="seller-section-heading">
                <div><h2>Your store at a glance</h2><p>Keep your listings fresh and your orders moving.</p></div>
                <button className="shop-btn" onClick={startListing}><Plus size={17} /> Add new product</button>
              </div>
              <div className="seller-stat-grid">
                <div><strong>{sales?.total_listings ?? 0}</strong><span>Total listings</span></div>
                <div><strong>{sales?.active_products ?? 0}</strong><span>Active products</span></div>
                <div><strong>{products.filter((product) => product.approval_status === "pending").length}</strong><span>Pending review</span></div>
                <div><strong>{products.filter((product) => product.approval_status === "approved").length}</strong><span>Approved listings</span></div>
                <div><strong>{products.filter((product) => product.approval_status === "rejected").length}</strong><span>Rejected listings</span></div>
                <div><strong>{sales?.pending_orders ?? 0}</strong><span>Pending orders</span></div>
                <div><strong>{sales?.completed_orders ?? 0}</strong><span>Completed orders</span></div>
                <div><strong>{sales?.units_sold ?? 0}</strong><span>Units sold</span></div>
                <div><strong>{currency(sales?.sales_value ?? 0)}</strong><span>Recorded sales value</span></div>
              </div>
              <p className="seller-disclaimer">Sales value is an order summary only. Plantora does not process seller payouts.</p>
              <div className="seller-listing-grid">
                {products.slice(0, 3).map((product) => (
                  <article className="seller-product-card" key={product.id}>
                    {product.image_url && <img src={product.image_url.startsWith("/") ? `${api}${product.image_url}` : product.image_url} alt={product.name} />}
                    <div><strong>{product.name}</strong><span>{currency(product.price)} · {product.stock_quantity} in stock</span></div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {page === "products" && (
            <section>
              <div className="seller-section-heading">
                <div><h2>My products</h2><p>Edit details, inventory, and listing availability.</p></div>
                <button className="shop-btn" onClick={startListing}><Plus size={17} /> Add new product</button>
              </div>
              {products.length === 0 ? (
                <div className="seller-empty"><Package size={28} /><h3>Your first listing starts here</h3><p>Add a plant or gardening essential to your store.</p><button className="shop-btn" onClick={startListing}>Create a listing</button></div>
              ) : products.map((product) => (
                <article className="seller-product-row" key={product.id}>
                  {product.image_url && <img src={product.image_url.startsWith("/") ? `${api}${product.image_url}` : product.image_url} alt={product.name} />}
                  <div className="seller-product-row-main">
                    <div className="seller-product-row-title"><h3>{product.name}</h3><span className={`seller-listing-status ${product.approval_status === "approved" ? product.listing_status : product.approval_status}`}>{product.approval_status === "approved" ? product.listing_status : product.approval_status}</span></div>
                    <p>{product.category_name} · {currency(product.price)} · {product.stock_quantity} in stock</p>
                    {product.rejection_reason && <p className="seller-rejection-reason"><strong>Admin feedback:</strong> {product.rejection_reason}</p>}
                    <div className="seller-photo-grid seller-existing-photos">
                      {product.images.map((image, index) => (
                        <figure key={`${image.id ?? image.image_url}-${index}`}>
                          <img src={image.image_url.startsWith("/") ? `${api}${image.image_url}` : image.image_url} alt={`${product.name} photo ${index + 1}`} />
                          {image.id !== null && <button type="button" aria-label="Remove photo" onClick={() => void removeProductPhoto(product.id, image.id!)}><Trash2 size={14} /></button>}
                        </figure>
                      ))}
                      <label
                        className="seller-add-photo"
                        htmlFor={`seller-edit-photos-${product.id}`}
                      >
                        <ImagePlus size={18} />
                        <span className="form-field-visually-hidden">
                          Add photos for {product.name}
                        </span>
                        <input
                          id={`seller-edit-photos-${product.id}`}
                          name={`images_${product.id}`}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onChange={(event) => void uploadMorePhotos(product.id, event)}
                          disabled={uploadingPhotosFor === product.id}
                        />
                      </label>
                    </div>
                    {editingProductId === product.id && (
                      <form className="seller-edit-form" onSubmit={saveEditedProduct}>
                        {field("Product name", editDraft.name, (value) => setEditField("name", value), { required: true })}
                        {field("Location", editDraft.location, (value) => setEditField("location", value), { required: true })}
                        {field("Price (INR)", editDraft.price, (value) => setEditField("price", value), { type: "number", min: "0.01", step: "0.01", required: true })}
                        {field("Stock", editDraft.stock_quantity, (value) => setEditField("stock_quantity", value), { type: "number", min: "0", step: "1", required: true })}
                        <label
                          className="seller-field"
                          htmlFor={`seller-edit-category-${product.id}`}
                        >
                          <span>Category</span>
                          <select
                            id={`seller-edit-category-${product.id}`}
                            name={`category_id_${product.id}`}
                            value={editDraft.category_id}
                            onChange={(event) => setEditField("category_id", event.target.value)}
                          >
                            {categories.map((category) => (
                              <option key={category.id} value={category.id}>
                                {category.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        {textarea("Description", editDraft.description, (value) => setEditField("description", value), true, 500)}
                        {textarea("Plant care instructions (optional)", editDraft.care_instructions, (value) => setEditField("care_instructions", value), false, 2000)}
                        <div className="seller-product-actions"><button className="shop-btn" type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button><button type="button" className="seller-secondary-button" onClick={() => setEditingProductId(null)}>Cancel</button></div>
                      </form>
                    )}
                  </div>
                  <div className="seller-product-actions seller-row-actions">
                    <button type="button" onClick={() => startEditing(product)}><Pencil size={15} /> Edit</button>
                    <button type="button" onClick={() => void toggleProductStatus(product)} disabled={saving || product.approval_status !== "approved" || product.listing_status === "hidden" || product.listing_status === "rejected"}>{product.listing_status === "active" ? "Deactivate" : "Activate"}</button>
                  </div>
                </article>
              ))}
            </section>
          )}

          {page === "orders" && (
            <section>
              <div className="seller-section-heading"><div><h2>Orders for your products</h2><p>Only items sold by your store appear here.</p></div></div>
              {orders.length === 0 ? <div className="seller-empty"><Package size={28} /><h3>No seller orders yet</h3><p>Your orders will appear here when customers buy from your store.</p></div> : orders.map((order) => (
                <article className="seller-order-card" key={order.order_id}>
                  <div className="seller-order-heading"><div><h3>Order #{order.order_id}</h3><p>Customer: {order.customer_name}</p></div><span>{order.status}</span></div>
                  {order.products.map((item) => {
                    const nextStatus = { pending: "processing", processing: "shipped", shipped: "delivered", delivered: undefined }[item.fulfillment_status];
                    return <div className="seller-order-item" key={item.order_item_id}><div><strong>{item.product_name}</strong><span>Qty {item.quantity} · {currency(item.price)} each</span></div><span className={`seller-listing-status ${item.fulfillment_status}`}>{item.fulfillment_status}</span>{nextStatus && <button type="button" className="seller-secondary-button" onClick={() => void advanceOrderItem(item)} disabled={updatingOrderItem === item.order_item_id}>{updatingOrderItem === item.order_item_id ? "Updating…" : `Mark ${nextStatus}`}</button>}</div>;
                  })}
                </article>
              ))}
            </section>
          )}

          {page === "sales" && (
            <section>
              <div className="seller-section-heading"><div><h2>Sales summary</h2><p>Recorded product sales from orders containing your listings.</p></div></div>
              <p className="seller-disclaimer">This is a sales summary only. Seller payouts and payment processing are not provided.</p>
              <div className="seller-stat-grid"><div><strong>{sales?.units_sold ?? 0}</strong><span>Units sold</span></div><div><strong>{currency(sales?.sales_value ?? 0)}</strong><span>Sales value</span></div></div>
              <div className="seller-performance-list">{sales?.products.map((product) => <div key={product.product_id}><strong>{product.name}</strong><span>{product.units_sold} sold</span><b>{currency(product.sales_value)}</b></div>)}</div>
            </section>
          )}

          {page === "profile" && (
            <section>
              <div className="seller-section-heading"><div><h2>Store profile</h2><p>Keep your store information up to date.</p></div></div>
              <div className="seller-profile-photo">
                {application.profile_image_url ? (
                  <img
                    src={application.profile_image_url.startsWith("/")
                      ? `${api}${application.profile_image_url}`
                      : application.profile_image_url}
                    alt={`${application.store_name} profile`}
                  />
                ) : (
                  <span><Leaf size={24} /></span>
                )}
                <label
                  className="seller-secondary-button"
                  htmlFor="seller-profile-photo"
                >
                  {uploadingProfileImage ? "Uploading…" : "Change profile photo"}
                  <input
                    id="seller-profile-photo"
                    name="profile_image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => void uploadProfilePhoto(event)}
                    disabled={uploadingProfileImage}
                  />
                </label>
              </div>
              <form className="seller-form-grid" onSubmit={saveProfile}>
                {field("Store name", applicationForm.store_name, (value) => updateApplicationField("store_name", value), { required: true })}
                {field("Location", applicationForm.location, (value) => updateApplicationField("location", value), { required: true })}
                {field("Contact email", applicationForm.contact_email, (value) => updateApplicationField("contact_email", value), { type: "email", required: true })}
                {field("Contact phone", applicationForm.contact_phone, (value) => updateApplicationField("contact_phone", value))}
                <div className="seller-form-wide">{textarea("Store description", applicationForm.description, (value) => updateApplicationField("description", value), true, 1200)}</div>
                <div className="seller-form-wide"><button className="shop-btn" type="submit" disabled={saving}>{saving ? "Saving…" : "Save store profile"}</button></div>
              </form>
            </section>
          )}

          {page === "listing" && (
            <section className="seller-listing-wizard">
              <div className="seller-section-heading">
                <div><h2>New product listing</h2><p>Step {step} of 7 · {steps[step - 1]}</p></div>
              <button className="seller-secondary-button" onClick={() => { clearPhotos(); setPage("products"); }}>Cancel listing</button>
              </div>
              <div className="seller-step-progress" aria-label={`Step ${step} of 7`}>{steps.map((label, index) => <span className={index + 1 <= step ? "active" : ""} key={label}>{index + 1 <= step ? <Check size={14} /> : index + 1}<small>{label}</small></span>)}</div>
              {renderListingStep()}
              {error && <p className="auth-error" role="alert">{error}</p>}
              <div className="seller-wizard-actions">
                <button type="button" className="seller-secondary-button" onClick={() => { setError(""); setStep((current) => Math.max(1, current - 1)); }} disabled={step === 1 || saving}><ChevronLeft size={17} /> Back</button>
                {step < 7 ? <button type="button" className="shop-btn" onClick={() => { if (canAdvance()) setStep((current) => Math.min(7, current + 1)); }}><span>{step === 6 ? "Continue to submit" : "Continue"}</span><ChevronRight size={17} /></button> : <button type="button" className="shop-btn" onClick={() => void publishListing()} disabled={saving}>{saving ? "Submitting…" : "Submit for Approval"}</button>}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
