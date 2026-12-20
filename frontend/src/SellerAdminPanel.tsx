import { useEffect, useState } from "react";
import { Check, RefreshCw, ShieldAlert, X } from "lucide-react";

interface SellerAdminPanelProps {
  api: string;
  token: string;
}

interface SellerApplication {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  store_name: string;
  description: string;
  location: string;
  contact_email: string;
  contact_phone: string | null;
  approval_status: "pending" | "approved" | "rejected" | "suspended";
}

interface ModeratedListing {
  product_id: number;
  name: string;
  price: number;
  stock_quantity: number;
  category_name: string | null;
  image_url: string | null;
  listing_status: "active" | "inactive" | "hidden" | "rejected";
  seller_id: number;
  store_name: string;
  seller_status: string;
}

interface PlantListingRequest {
  product_id: number;
  name: string;
  description: string;
  price: number;
  stock_quantity: number;
  category_name: string | null;
  image_url: string | null;
  images: { id: number; image_url: string; sort_order: number }[];
  location: string | null;
  care_instructions: string | null;
  submitted_at: string | null;
  approval_status: "pending" | "approved" | "rejected";
  rejection_reason: string | null;
  seller_id: number;
  seller_name: string;
  seller_email: string;
  seller_contact_email: string;
  seller_contact_phone: string | null;
  store_name: string;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  status: "active" | "suspended";
}

async function adminRequest<T>(
  api: string,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });
  const data = (await response.json()) as
    | { detail?: string; message?: string }
    | T;
  if (!response.ok) {
    const detail =
      typeof data === "object" && data !== null && "detail" in data
        ? data.detail
        : undefined;
    throw new Error(typeof detail === "string" ? detail : "Admin request failed.");
  }
  return data as T;
}

export default function SellerAdminPanel({
  api,
  token,
}: SellerAdminPanelProps) {
  const [applications, setApplications] = useState<SellerApplication[]>([]);
  const [listings, setListings] = useState<ModeratedListing[]>([]);
  const [plantRequests, setPlantRequests] = useState<PlantListingRequest[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [rejectionReasons, setRejectionReasons] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [completedRefreshKey, setCompletedRefreshKey] = useState<number | null>(
    null,
  );
  const loading = completedRefreshKey !== refreshKey;

  const refreshData = () => {
    setError("");
    setRefreshKey((key) => key + 1);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      adminRequest<SellerApplication[]>(
        api,
        token,
        "/api/admin/marketplace/seller-applications",
      ),
      adminRequest<ModeratedListing[]>(
        api,
        token,
        "/api/admin/marketplace/listings",
      ),
      adminRequest<PlantListingRequest[]>(
        api,
        token,
        "/api/admin/marketplace/plant-listing-requests",
      ),
      adminRequest<AdminUser[]>(api, token, "/api/admin/users/"),
    ])
      .then(([nextApplications, nextListings, nextPlantRequests, nextUsers]) => {
        if (!active) return;
        setApplications(nextApplications);
        setListings(nextListings);
        setPlantRequests(nextPlantRequests);
        setUsers(nextUsers);
        setCompletedRefreshKey(refreshKey);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load marketplace management.",
        );
        setCompletedRefreshKey(refreshKey);
      });
    return () => {
      active = false;
    };
  }, [api, token, refreshKey]);

  const updateSellerStatus = async (
    profileId: number,
    status: "approved" | "rejected" | "suspended",
  ) => {
    setBusyId(profileId);
    setError("");
    setNotice("");
    try {
      await adminRequest(
        api,
        token,
        `/api/admin/marketplace/seller-applications/${profileId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      setNotice(`Seller application ${status}.`);
      refreshData();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update seller status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const updateListingStatus = async (
    productId: number,
    status: "active" | "hidden" | "rejected",
  ) => {
    setBusyId(productId);
    setError("");
    setNotice("");
    try {
      await adminRequest(
        api,
        token,
        `/api/admin/marketplace/listings/${productId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      setNotice("Listing moderation status updated.");
      refreshData();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to moderate listing.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const updatePlantApproval = async (
    productId: number,
    status: "approved" | "rejected",
  ) => {
    const rejectionReason = rejectionReasons[productId]?.trim() ?? "";
    if (status === "rejected" && !rejectionReason) {
      setError("Provide a reason before rejecting a plant submission.");
      return;
    }

    setBusyId(productId);
    setError("");
    setNotice("");
    try {
      await adminRequest(
        api,
        token,
        `/api/admin/marketplace/plant-listing-requests/${productId}/approval`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status,
            rejection_reason: status === "rejected" ? rejectionReason : null,
          }),
        },
      );
      setNotice(`Plant submission ${status}.`);
      refreshData();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update plant approval.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const updateUserStatus = async (user: AdminUser) => {
    const status = user.status === "active" ? "suspended" : "active";
    setBusyId(user.id);
    setError("");
    setNotice("");
    try {
      await adminRequest(api, token, `/api/admin/users/${user.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`Account ${status}.`);
      refreshData();
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update account status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="seller-admin-panel">
      <div className="seller-section-heading">
        <div>
          <span className="seller-kicker"><ShieldAlert size={15} /> MARKETPLACE ADMIN</span>
          <h2>Seller management</h2>
          <p>Review applications and moderate seller listings.</p>
        </div>
        <button
          type="button"
          className="seller-secondary-button"
          onClick={refreshData}
          disabled={loading}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {error && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="auth-success" role="status">{notice}</p>}
      {loading ? (
        <p>Loading seller applications and listings…</p>
      ) : (
        <>
          <div className="seller-admin-subsection">
            <h3>Seller applications ({applications.length})</h3>
            {applications.length === 0 ? (
              <p>No seller applications yet.</p>
            ) : (
              applications.map((application) => (
                <article className="seller-admin-card" key={application.id}>
                  <div className="seller-admin-card-main">
                    <div className="seller-product-row-title">
                      <h4>{application.store_name}</h4>
                      <span className={`seller-listing-status ${application.approval_status}`}>
                        {application.approval_status}
                      </span>
                    </div>
                    <p><strong>Applicant:</strong> {application.user_name} · {application.user_email}</p>
                    <p><strong>Location:</strong> {application.location}</p>
                    <p><strong>Contact:</strong> {application.contact_email}{application.contact_phone ? ` · ${application.contact_phone}` : ""}</p>
                    <p>{application.description}</p>
                  </div>
                  <div className="seller-product-actions">
                    {application.approval_status === "pending" && (
                      <>
                        <button type="button" onClick={() => void updateSellerStatus(application.id, "approved")} disabled={busyId === application.id}><Check size={15} /> Approve</button>
                        <button type="button" onClick={() => void updateSellerStatus(application.id, "rejected")} disabled={busyId === application.id}><X size={15} /> Reject</button>
                      </>
                    )}
                    {application.approval_status === "approved" && (
                      <button type="button" onClick={() => void updateSellerStatus(application.id, "suspended")} disabled={busyId === application.id}>Suspend seller</button>
                    )}
                    {application.approval_status === "suspended" && (
                      <button type="button" onClick={() => void updateSellerStatus(application.id, "approved")} disabled={busyId === application.id}>Reinstate seller</button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="seller-admin-subsection">
            <h3>Plant submissions ({plantRequests.length})</h3>
            {plantRequests.length === 0 ? (
              <p>No plant submissions to review.</p>
            ) : (
              plantRequests.map((request) => (
                <article className="seller-admin-card" key={request.product_id}>
                  <div className="seller-admin-card-main">
                    <div className="seller-product-row-title">
                      <h4>{request.name}</h4>
                      <span className={`seller-listing-status ${request.approval_status}`}>
                        {request.approval_status}
                      </span>
                    </div>
                    <p>
                      {request.store_name} · {request.seller_name} · {request.seller_email}
                    </p>
                    <p>
                      {request.category_name ?? "Uncategorized"} · {request.location ?? "Location not provided"} · ₹{request.price.toLocaleString("en-IN")} · {request.stock_quantity} in stock
                    </p>
                    <p>{request.description}</p>
                    {request.care_instructions && (
                      <p><strong>Care instructions:</strong> {request.care_instructions}</p>
                    )}
                    <div className="seller-photo-grid seller-existing-photos">
                      {request.images.map((image, index) => (
                        <figure key={image.id}>
                          <img
                            src={image.image_url.startsWith("/") ? `${api}${image.image_url}` : image.image_url}
                            alt={`${request.name} submission photo ${index + 1}`}
                          />
                        </figure>
                      ))}
                    </div>
                    {request.rejection_reason && (
                      <p className="seller-rejection-reason">
                        <strong>Previous rejection reason:</strong> {request.rejection_reason}
                      </p>
                    )}
                  </div>
                  {request.approval_status === "pending" && (
                    <div className="seller-product-actions">
                      <button
                        type="button"
                        onClick={() => void updatePlantApproval(request.product_id, "approved")}
                        disabled={busyId === request.product_id}
                      >
                        <Check size={15} /> Approve
                      </button>
                      <label
                        className="seller-field"
                        htmlFor={`seller-rejection-reason-${request.product_id}`}
                      >
                        <span>Rejection reason</span>
                        <textarea
                          id={`seller-rejection-reason-${request.product_id}`}
                          name={`rejection_reason_${request.product_id}`}
                          value={rejectionReasons[request.product_id] ?? ""}
                          onChange={(event) =>
                            setRejectionReasons((previous) => ({
                              ...previous,
                              [request.product_id]: event.target.value,
                            }))
                          }
                          maxLength={2000}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void updatePlantApproval(request.product_id, "rejected")}
                        disabled={busyId === request.product_id || !(rejectionReasons[request.product_id] ?? "").trim()}
                      >
                        <X size={15} /> Reject
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          <div className="seller-admin-subsection">
            <h3>Registered users ({users.length})</h3>
            {users.length === 0 ? (
              <p>No registered users found.</p>
            ) : (
              users.map((user) => (
                <article className="seller-admin-card" key={user.id}>
                  <div className="seller-admin-card-main">
                    <div className="seller-product-row-title">
                      <h4>{user.name}</h4>
                      <span className={`seller-listing-status ${user.status}`}>
                        {user.status}
                      </span>
                    </div>
                    <p>{user.email} · {user.role} · Account #{user.id}</p>
                  </div>
                  <div className="seller-product-actions">
                    <button
                      type="button"
                      onClick={() => void updateUserStatus(user)}
                      disabled={busyId === user.id}
                    >
                      {user.status === "active" ? "Suspend account" : "Reactivate"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="seller-admin-subsection">
            <h3>Seller listings ({listings.length})</h3>
            {listings.length === 0 ? (
              <p>No seller listings to moderate.</p>
            ) : (
              listings.map((listing) => (
                <article className="seller-admin-card" key={listing.product_id}>
                  {listing.image_url && (
                    <img
                      className="seller-admin-product-image"
                      src={listing.image_url.startsWith("/") ? `${api}${listing.image_url}` : listing.image_url}
                      alt={listing.name}
                    />
                  )}
                  <div className="seller-admin-card-main">
                    <div className="seller-product-row-title">
                      <h4>{listing.name}</h4>
                      <span className={`seller-listing-status ${listing.listing_status}`}>
                        {listing.listing_status}
                      </span>
                    </div>
                    <p>{listing.store_name} · Seller #{listing.seller_id} · {listing.category_name ?? "Uncategorized"}</p>
                    <p>₹{listing.price.toLocaleString("en-IN")} · {listing.stock_quantity} in stock · Seller {listing.seller_status}</p>
                  </div>
                  <div className="seller-product-actions">
                    {listing.listing_status !== "active" && listing.seller_status === "approved" && (
                      <button type="button" onClick={() => void updateListingStatus(listing.product_id, "active")} disabled={busyId === listing.product_id}>Restore</button>
                    )}
                    {listing.listing_status !== "hidden" && (
                      <button type="button" onClick={() => void updateListingStatus(listing.product_id, "hidden")} disabled={busyId === listing.product_id}>Hide</button>
                    )}
                    {listing.listing_status !== "rejected" && (
                      <button type="button" onClick={() => void updateListingStatus(listing.product_id, "rejected")} disabled={busyId === listing.product_id}>Reject</button>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </>
      )}
    </section>
  );
}
