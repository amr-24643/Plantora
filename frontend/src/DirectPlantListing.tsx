import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  ImagePlus,
  Leaf,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { sellerRequest } from "./sellerApi";

interface DirectPlantListingProps {
  api: string;
  token: string;
  categories: { id: number; name: string }[];
  canManageListings: boolean;
  onBackToShop: () => void;
  onPublished: () => void;
  onManageListings: () => void;
}

interface PhotoDraft {
  file: File;
  preview: string;
}

interface PlantDraft {
  name: string;
  category_id: string;
  description: string;
  care_instructions: string;
  price: string;
  stock_quantity: string;
  location: string;
}

const initialPlant: PlantDraft = {
  name: "",
  category_id: "",
  description: "",
  care_instructions: "",
  price: "",
  stock_quantity: "1",
  location: "",
};

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function DirectPlantListing({
  api,
  token,
  categories,
  canManageListings,
  onBackToShop,
  onPublished,
  onManageListings,
}: DirectPlantListingProps) {
  const [plant, setPlant] = useState(initialPlant);
  const [photos, setPhotos] = useState<PhotoDraft[]>([]);
  const photosRef = useRef<PhotoDraft[]>([]);
  const capturedPhotoRef = useRef<PhotoDraft | null>(null);
  const cameraRequestRef = useRef(0);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [capturedPhoto, setCapturedPhoto] = useState<PhotoDraft | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(
    () => () => {
      photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.preview));
      if (capturedPhotoRef.current) {
        URL.revokeObjectURL(capturedPhotoRef.current.preview);
      }
      cameraRequestRef.current += 1;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!cameraOpen || !cameraStream || !video) return;

    let active = true;
    video.srcObject = cameraStream;
    void video.play().catch(() => {
      if (active) {
        setCameraError(
          "The live preview could not start. Check your camera and browser permissions.",
        );
      }
    });

    return () => {
      active = false;
      if (video.srcObject === cameraStream) video.srcObject = null;
    };
  }, [cameraOpen, cameraStream]);

  const changeField = (field: keyof PlantDraft, value: string) => {
    setPlant((previous) => ({ ...previous, [field]: value }));
  };

  const addPhotos = (selected: File[]) => {
    const seen = new Set(
      photos.map(
        ({ file }) =>
          `${file.name.toLowerCase()}-${file.size}-${file.lastModified}`,
      ),
    );
    const uniqueFiles: File[] = [];
    let hasUnsupportedType = false;
    let hasOversizedFile = false;
    let hasDuplicate = false;

    for (const file of selected) {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        hasUnsupportedType = true;
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        hasOversizedFile = true;
        continue;
      }
      const identity = `${file.name.toLowerCase()}-${file.size}-${file.lastModified}`;
      if (seen.has(identity)) {
        hasDuplicate = true;
        continue;
      }
      seen.add(identity);
      uniqueFiles.push(file);
    }

    const availableSlots = Math.max(0, MAX_PHOTOS - photos.length);
    const acceptedFiles = uniqueFiles.slice(0, availableSlots);
    const hasTooManyPhotos = uniqueFiles.length > availableSlots;
    if (acceptedFiles.length > 0) {
      setPhotos((previous) => [
        ...previous,
        ...acceptedFiles.map((file) => ({
          file,
          preview: URL.createObjectURL(file),
        })),
      ]);
    }

    const messages = [
      hasUnsupportedType
        ? "Photos must be JPG, JPEG, PNG, or WebP images."
        : "",
      hasOversizedFile ? "Each photo must be 5 MB or smaller." : "",
      hasDuplicate ? "Duplicate photos were skipped." : "",
      hasTooManyPhotos
        ? `A maximum of ${MAX_PHOTOS} photos can be selected. Extra photos were skipped.`
        : "",
    ].filter(Boolean);
    setError(messages.join(" "));
    return acceptedFiles.length;
  };

  const selectPhotos = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    addPhotos(selected);
  };

  const setCameraCandidate = (photo: PhotoDraft | null) => {
    if (
      capturedPhotoRef.current &&
      capturedPhotoRef.current.preview !== photo?.preview
    ) {
      URL.revokeObjectURL(capturedPhotoRef.current.preview);
    }
    capturedPhotoRef.current = photo;
    setCapturedPhoto(photo);
  };

  const stopCamera = () => {
    cameraRequestRef.current += 1;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
    setCameraLoading(false);
  };

  const closeCamera = () => {
    stopCamera();
    setCameraOpen(false);
    setCameraError("");
    setCameraCandidate(null);
  };

  useEffect(() => {
    if (!cameraOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCamera();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cameraOpen]);

  const startCamera = async () => {
    setCameraError("");
    setCameraCandidate(null);
    setCameraOpen(true);
    const requestId = ++cameraRequestRef.current;
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraLoading(false);
      setCameraError(
        "Live camera access is unavailable here. Open Plantora over HTTPS or localhost, or use Choose from Gallery instead.",
      );
      return;
    }

    setCameraLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      if (requestId !== cameraRequestRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setCameraStream(stream);
      setCameraLoading(false);
    } catch (cameraFailure) {
      if (requestId !== cameraRequestRef.current) return;
      const reason =
        typeof cameraFailure === "object" &&
        cameraFailure !== null &&
        "name" in cameraFailure &&
        typeof cameraFailure.name === "string"
          ? cameraFailure.name
          : "";
      if (reason === "NotAllowedError" || reason === "SecurityError") {
        setCameraError(
          "Camera permission was denied or blocked. Allow camera access in your browser settings and try again, or choose photos from your gallery.",
        );
      } else if (reason === "NotFoundError" || reason === "OverconstrainedError") {
        setCameraError(
          "No usable camera was found. Connect a camera or choose photos from your gallery.",
        );
      } else {
        setCameraError(
          "The camera could not be started. Check that it is connected and not being used by another app, or choose photos from your gallery.",
        );
      }
      setCameraLoading(false);
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError("Wait for the camera preview to appear, then try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      setCameraError("This browser could not capture the camera image. Try Choose from Gallery.");
      return;
    }

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const requestId = cameraRequestRef.current;
    canvas.toBlob(
      (blob) => {
        if (requestId !== cameraRequestRef.current) return;
        if (!blob) {
          setCameraError("The photo could not be prepared. Please try again.");
          return;
        }
        const capturedAt = Date.now();
        const file = new File([blob], `plantora-camera-${capturedAt}.jpg`, {
          type: "image/jpeg",
          lastModified: capturedAt,
        });
        if (file.size > MAX_PHOTO_BYTES) {
          setCameraError(
            "This camera photo is larger than 5 MB. Try a lower camera resolution or choose a smaller photo from your gallery.",
          );
          return;
        }
        setCameraError("");
        setCameraCandidate({ file, preview: URL.createObjectURL(file) });
      },
      "image/jpeg",
      0.88,
    );
  };

  const addCapturedPhoto = () => {
    const photo = capturedPhotoRef.current;
    if (!photo) return;
    const added = addPhotos([photo.file]);
    if (added === 0) return;
    setCameraCandidate(null);
    if (photos.length + added >= MAX_PHOTOS) closeCamera();
  };

  const removePhoto = (index: number) => {
    setPhotos((previous) => {
      const removed = previous[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return previous.filter((_, photoIndex) => photoIndex !== index);
    });
  };

  const publishPlant = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (photos.length === 0) {
      setError("Upload at least one plant photo.");
      return;
    }
    if (!Number.isInteger(Number(plant.stock_quantity))) {
      setError("Available stock must be a whole number.");
      return;
    }

    setPublishing(true);
    try {
      const formData = new FormData();
      formData.append(
        "product_json",
        JSON.stringify({
          name: plant.name.trim(),
          category_id: Number(plant.category_id),
          description: plant.description.trim(),
          care_instructions: plant.care_instructions.trim() || null,
          location: plant.location.trim(),
          price: Number(plant.price),
          stock_quantity: Number(plant.stock_quantity),
          product_type: "plant",
        }),
      );
      photos.forEach(({ file }) => formData.append("images", file));
      await sellerRequest(api, token, "/api/sellers/products", {
        method: "POST",
        body: formData,
      });

      setSuccess("Your plant was submitted for admin approval.");
      setPlant(initialPlant);
      photos.forEach((photo) => URL.revokeObjectURL(photo.preview));
      setPhotos([]);
      onPublished();
    } catch (publishError) {
      setError(
        publishError instanceof Error
          ? publishError.message
          : "Unable to publish this plant.",
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <main className="seller-portal">
      <div className="seller-portal-heading">
        <div>
          <span className="seller-kicker">
            <Leaf size={15} /> SELL WITH PLANTORA
          </span>
          <h1>Submit a plant for approval</h1>
          <p>Share your plant details with our team. Approved listings will appear in Buy Plants.</p>
        </div>
        <div className="seller-direct-actions">
          {canManageListings && (
            <button
              type="button"
              className="seller-secondary-button"
              onClick={onManageListings}
            >
              My seller space
            </button>
          )}
          <button
            type="button"
            className="seller-back-link"
            onClick={onBackToShop}
          >
            <ArrowLeft size={17} /> Back to Plantora
          </button>
        </div>
      </div>

      <section className="seller-application-card seller-direct-card">
        <form className="seller-form-grid" onSubmit={publishPlant}>
          <div className="seller-form-wide">
            <span className="seller-field-label">Upload Plant Photos (required)</span>
            <div className="seller-photo-actions">
              <button
                type="button"
                className="seller-photo-action-button"
                onClick={() => void startCamera()}
                disabled={photos.length >= MAX_PHOTOS || publishing}
              >
                <Camera size={19} /> Take Photo
              </button>
              <button
                type="button"
                className="seller-photo-action-button seller-gallery-button"
                onClick={() => galleryInputRef.current?.click()}
                disabled={photos.length >= MAX_PHOTOS || publishing}
              >
                <ImagePlus size={19} /> Choose from Gallery
              </button>
              <label
                className="form-field-visually-hidden"
                htmlFor="plant-listing-gallery-images"
              >
                Choose plant photos from gallery
              </label>
              <input
                ref={galleryInputRef}
                id="plant-listing-gallery-images"
                name="images"
                className="seller-photo-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                aria-label="Choose plant photos from gallery"
                onChange={selectPhotos}
              />
            </div>
            <p className="seller-field-help">
              Take clear photos of your plant from different angles.
            </p>
            <p className="seller-photo-count" aria-live="polite">
              {photos.length} of {MAX_PHOTOS} photos selected · Up to 5 MB each
            </p>
            <div className="seller-photo-grid seller-capture-grid">
              {photos.map((photo, index) => (
                <figure key={`${photo.file.name}-${index}`}>
                  <img src={photo.preview} alt={`Plant photo preview ${index + 1}`} />
                  <button
                    type="button"
                    aria-label={`Remove photo ${index + 1}`}
                    onClick={() => removePhoto(index)}
                  >
                    <Trash2 size={15} />
                  </button>
                </figure>
              ))}
            </div>
          </div>

          <label className="seller-field" htmlFor="plant-listing-name">
            <span>Plant Name</span>
            <input
              id="plant-listing-name"
              name="name"
              type="text"
              value={plant.name}
              onChange={(event) => changeField("name", event.target.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </label>

          <label className="seller-field" htmlFor="plant-listing-category">
            <span>Category</span>
            <select
              id="plant-listing-category"
              name="category_id"
              value={plant.category_id}
              onChange={(event) => changeField("category_id", event.target.value)}
              required
            >
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>

          <label
            className="seller-field seller-form-wide"
            htmlFor="plant-listing-description"
          >
            <span>Description</span>
            <textarea
              id="plant-listing-description"
              name="description"
              value={plant.description}
              onChange={(event) => changeField("description", event.target.value)}
              minLength={10}
              maxLength={500}
              required
            />
          </label>

          <label
            className="seller-field seller-form-wide"
            htmlFor="plant-listing-care-instructions"
          >
            <span>Plant care instructions (optional)</span>
            <textarea
              id="plant-listing-care-instructions"
              name="care_instructions"
              value={plant.care_instructions}
              onChange={(event) =>
                changeField("care_instructions", event.target.value)
              }
              maxLength={2000}
            />
          </label>

          <label className="seller-field" htmlFor="plant-listing-price">
            <span>Price (₹)</span>
            <input
              id="plant-listing-price"
              name="price"
              type="number"
              value={plant.price}
              onChange={(event) => changeField("price", event.target.value)}
              min="0.01"
              max="10000000"
              step="0.01"
              required
            />
          </label>

          <label className="seller-field" htmlFor="plant-listing-stock">
            <span>Available Stock</span>
            <input
              id="plant-listing-stock"
              name="stock_quantity"
              type="number"
              value={plant.stock_quantity}
              onChange={(event) =>
                changeField("stock_quantity", event.target.value)
              }
              min="0"
              max="1000000"
              step="1"
              required
            />
          </label>

          <label
            className="seller-field seller-form-wide"
            htmlFor="plant-listing-location"
          >
            <span>Location</span>
            <input
              id="plant-listing-location"
              name="location"
              type="text"
              value={plant.location}
              onChange={(event) => changeField("location", event.target.value)}
              minLength={2}
              maxLength={255}
              required
            />
          </label>

          {error && (
            <p className="auth-error seller-form-wide" role="alert">
              {error}
            </p>
          )}
          {success && (
            <div className="seller-publish-success seller-form-wide" role="status">
              <p>{success}</p>
              <div>
                {canManageListings && (
                  <button
                    type="button"
                    className="seller-secondary-button"
                    onClick={onManageListings}
                  >
                    View my listings
                  </button>
                )}
                <button
                  type="button"
                  className="seller-secondary-button"
                  onClick={onBackToShop}
                >
                  Browse Buy Plants
                </button>
              </div>
            </div>
          )}
          <div className="seller-form-wide">
            <button
              className="shop-btn"
              type="submit"
              disabled={publishing || categories.length === 0}
            >
              {publishing ? "Submitting…" : "Submit for Approval"}
            </button>
          </div>
        </form>
      </section>
      {cameraOpen && (
        <div
          className="seller-camera-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeCamera();
          }}
        >
          <section
            className="seller-camera-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-camera-title"
          >
            <header className="seller-camera-dialog-header">
              <div>
                <span className="seller-kicker">
                  <Camera size={15} /> PLANT PHOTO
                </span>
                <h2 id="seller-camera-title">Take a plant photo</h2>
              </div>
              <button
                type="button"
                className="seller-camera-close"
                aria-label="Cancel camera"
                onClick={closeCamera}
              >
                <X size={20} />
              </button>
            </header>
            <p className="seller-camera-help">
              Take clear photos of your plant from different angles.
            </p>
            <div className="seller-camera-preview">
              {capturedPhoto ? (
                <img src={capturedPhoto.preview} alt="Captured plant photo preview" />
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Live camera preview"
                  className={cameraStream ? "" : "seller-camera-video-hidden"}
                />
              )}
              {cameraLoading && (
                <p className="seller-camera-state">Waiting for camera access…</p>
              )}
              {cameraError && (
                <p className="seller-camera-error" role="alert">
                  {cameraError}
                </p>
              )}
              {!cameraLoading && !cameraError && !cameraStream && (
                <p className="seller-camera-state">
                  Allow camera access when your browser asks.
                </p>
              )}
            </div>
            <div className="seller-camera-actions">
              {capturedPhoto ? (
                <>
                  <button
                    type="button"
                    className="seller-secondary-button"
                    onClick={() => setCameraCandidate(null)}
                  >
                    <RotateCcw size={17} /> Retake
                  </button>
                  <button
                    type="button"
                    className="seller-photo-action-button"
                    onClick={addCapturedPhoto}
                    disabled={photos.length >= MAX_PHOTOS}
                  >
                    <Check size={17} /> Add Photo
                  </button>
                </>
              ) : (
                <>
                  {cameraError && (
                    <button
                      type="button"
                      className="seller-secondary-button"
                      onClick={() => void startCamera()}
                      disabled={cameraLoading}
                    >
                      Try camera again
                    </button>
                  )}
                  <button
                    type="button"
                    className="seller-photo-action-button"
                    onClick={capturePhoto}
                    disabled={!cameraStream || cameraLoading || photos.length >= MAX_PHOTOS}
                  >
                    <Camera size={17} /> Capture Photo
                  </button>
                </>
              )}
              <button
                type="button"
                className="seller-secondary-button"
                onClick={closeCamera}
              >
                Cancel
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
