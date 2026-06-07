import React, { useEffect, useState, useRef } from "react";
import { 
  Package, 
  Plus, 
  Edit, 
  Trash2, 
  Loader2, 
  ImagePlus, 
  X,
  Search,
  Check,
  UploadCloud,
  ChevronDown,
  Eye,
  ArrowRight,
  GripVertical
} from "lucide-react";
import toast from "react-hot-toast";

// Keep your existing imports
import { productService } from "../api/productService";
import { useAdminDataRefresh } from '../lib/useAdminDataRefresh';
import {
  uploadProductImage,
  attachProductImages,
  addProductVariants,
} from "../api/uploadService";

type Category = "men" | "women" | "accessories";

interface ProductImage {
  id: string;
  url: string;
  alt?: string | null;
  position?: number;
}

interface Product {
  id: string;
  title?: string;
  name?: string;
  slug: string;
  price?: number | string;
  basePrice?: number | string;
  description?: string;
  category?: Category | string | { name?: string; slug?: string };
  images?: ProductImage[];
  isActive?: boolean;
  status?: string;
  launchDate?: string | null;
  productType?: string | null;
}

const productCategorySlug = (p: Product): string => {
  const c: any = p.category;
  if (!c) return "";
  if (typeof c === "string") return c.toLowerCase();
  return (c.slug || c.name || "").toString().toLowerCase();
};

const productPrice = (p: Product): number => {
  return Number(p.basePrice ?? p.price ?? 0);
};

export default function Inventory() {
  // Was: const { data: liveData, … } = useMainWebsite('/inventory');
  // Removed — fetchProducts() below pulls the same data directly via
  // productService.listProducts({ includeHidden: true }), so the hook
  // was firing a websocket re-fetch loop on every render. The
  // 'Live Data Connection: Object' spam in the console came from here.

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  
  // UI State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<"all" | Category>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isCategorySelectOpen, setIsCategorySelectOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [formData, setFormData] = useState<{
    title: string;
    slug: string;
    price: string;
    salePrice: string;
    description: string;
    shortDesc: string;
    category: Category;
    productType: string;
    sizes: string[];
    // Per-size stock map (new) — keyed by size letter. Replaces the old
    // single-stock-for-all-sizes field.
    stockBySize: Record<string, string>;
    // Phase 1 — product detail metadata
    materials: string;
    fitType: string;
    careInstructions: string[];
    modelInfo: string;
    // Phase 1 — India tax compliance
    hsnCode: string;
    gstRate: string;
    weightGrams: string;
    sku: string;
    // Phase 2 — visibility / lifecycle / marketing
    status: string;
    launchDate: string;
    metaTitle: string;
    metaDescription: string;
    tagsList: string;       // free-form CSV in the form; split on save
    isPreorder: boolean;
    expectedShipDate: string;
    isLimited: boolean;
    isFeatured: boolean;
  }>({
    title: "",
    slug: "",
    price: "",
    salePrice: "",
    description: "",
    shortDesc: "",
    category: "men",
    productType: "",
    sizes: ["M"],
    stockBySize: { M: "0" },
    materials: "",
    fitType: "",
    careInstructions: [],
    modelInfo: "",
    hsnCode: "",
    gstRate: "",
    weightGrams: "",
    sku: "",
    status: "ACTIVE",
    launchDate: "",
    metaTitle: "",
    metaDescription: "",
    tagsList: "",
    isPreorder: false,
    expectedShipDate: "",
    isLimited: false,
    isFeatured: false,
  });

  // Collapsible section open/closed state.
  const [openSections, setOpenSections] = useState({
    details: false,    // materials, fit, care
    tax: false,        // HSN, GST, weight
    visibility: false, // status, launch date, featured, limited
    seo: false,        // meta title, meta description, tags
    marketing: false,  // pre-order, expected ship date
  });

  const STATUS_OPTIONS = [
    { value: "ACTIVE", label: "Active — Live on storefront", tone: "text-emerald-300" },
    { value: "DRAFT", label: "Draft — Hidden, work in progress", tone: "text-blue-300" },
    { value: "OUT_OF_STOCK", label: "Out of stock — Visible but unsellable", tone: "text-amber-300" },
    { value: "ARCHIVED", label: "Archived — Hidden from store", tone: "text-[#666]" },
  ];

  const PRODUCT_TYPES = [
    { value: "", label: "Select type…" },
    { value: "TSHIRT", label: "T-Shirt" },
    { value: "PANTS", label: "Pants" },
    { value: "SHORTS", label: "Shorts" },
    { value: "DRESS", label: "Dress" },
    { value: "JERSEY", label: "Jersey" },
    { value: "HOODIE", label: "Hoodie" },
    { value: "JACKET", label: "Jacket" },
    { value: "BAGS", label: "Bag" },
    { value: "CAPS", label: "Cap / Hat" },
    { value: "EYEWEAR", label: "Eyewear" },
    { value: "JEWELRY", label: "Jewelry" },
    { value: "WATCHES", label: "Watch" },
    { value: "BELTS", label: "Belt" },
    { value: "WALLETS", label: "Wallet" },
    { value: "OTHER", label: "Other" },
  ];

  const FIT_TYPES = ["Oversized", "Regular", "Slim", "Cropped", "Loose"];

  const CARE_OPTIONS = [
    "Machine wash cold",
    "Hand wash only",
    "Hang dry",
    "Tumble dry low",
    "Iron reverse",
    "Do not bleach",
    "Dry clean only",
  ];

  const GST_RATES = ["0", "5", "12", "18", "28"];

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [existingImages, setExistingImages] = useState<ProductImage[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleRemoveExistingImage = async (imageId: string) => {
    if (!editingId) return;
    if (!window.confirm("Remove this image from the product?")) return;
    try {
      await productService.removeImage(editingId, imageId);
      setExistingImages((prev) => prev.filter((img) => img.id !== imageId));
      toast.success("Image removed");
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || "Failed to remove image");
    }
  };

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const res = await productService.listProducts({ includeHidden: true, limit: 200 });
      const data = (res?.data ?? (res as any)?.products ?? res) as unknown;
      setProducts(Array.isArray(data) ? (data as Product[]) : []);
    } catch (error) {
      toast.error("Failed to load products");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  useAdminDataRefresh('products', fetchProducts);

  // ── Draft auto-save ──────────────────────────────────────────────
  // Persist formData to localStorage every 5s while the form is open
  // on the CREATE path (editing existing products doesn't need this —
  // changes hit the backend directly).
  const DRAFT_KEY = "dvsk:admin:inventory:new-product-draft";
  const [hasDraft, setHasDraft] = useState(false);

  // On first form open (create mode), check if there's a saved draft.
  useEffect(() => {
    if (isFormOpen && !editingId) {
      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) setHasDraft(true);
      } catch {}
    } else {
      setHasDraft(false);
    }
  }, [isFormOpen, editingId]);

  // Save every 5s while the create form is open and dirty.
  useEffect(() => {
    if (!isFormOpen || editingId) return;
    const id = setInterval(() => {
      try {
        // Only save if there's something worth saving.
        if (formData.title || formData.description || formData.price) {
          localStorage.setItem(DRAFT_KEY, JSON.stringify(formData));
        }
      } catch {}
    }, 5000);
    return () => clearInterval(id);
  }, [isFormOpen, editingId, formData]);

  // Preview modal — shows how the product card will render on storefront.
  const [previewOpen, setPreviewOpen] = useState(false);

  const restoreDraft = () => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      setFormData((prev) => ({ ...prev, ...saved }));
      setHasDraft(false);
      toast.success("Draft restored");
    } catch (err) {
      console.warn("restore draft failed", err);
    }
  };

  const discardDraft = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    setHasDraft(false);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "category" ? (value as Category) : value,
    }));
  };

  // ── Cover Photo Handlers (With Drag & Drop) ──
  const handleCoverChange = (file: File) => {
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleCoverInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleCoverChange(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleCoverDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      handleCoverChange(file);
      toast.success("Image dropped successfully!");
    } else {
      toast.error("Please drop a valid image file from your computer.");
    }
  };

  const removeCover = () => {
    setCoverFile(null);
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview(null);
  };

  // ── Additional Images & Variants ──
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    // Append rather than replace — admin can add more in multiple picks.
    setImageFiles((prev) => [...prev, ...files]);
  };

  const removeGalleryImage = (idx: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  // Promote a gallery image to be the new cover (swap places with the
  // current coverFile).
  const promoteToCover = (idx: number) => {
    setImageFiles((prev) => {
      const newCover = prev[idx];
      if (!newCover) return prev;
      const next = prev.filter((_, i) => i !== idx);
      // If there's an existing cover, push it back into the gallery.
      if (coverFile) next.unshift(coverFile);
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCoverFile(newCover);
      setCoverPreview(URL.createObjectURL(newCover));
      return next;
    });
    toast.success("Cover image swapped");
  };

  // ── Drag-to-reorder gallery (HTML5 native drag) ──
  const dragIdxRef = useRef<number | null>(null);
  const handleDragStartImg = (idx: number) => {
    dragIdxRef.current = idx;
  };
  const handleDragOverImg = (e: React.DragEvent) => {
    e.preventDefault(); // required to allow drop
  };
  const handleDropImg = (targetIdx: number) => {
    const src = dragIdxRef.current;
    if (src === null || src === targetIdx) return;
    setImageFiles((prev) => {
      const next = [...prev];
      const [moved] = next.splice(src, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    dragIdxRef.current = null;
  };

  const toggleSize = (size: string) => {
    setFormData((prev) => {
      const exists = prev.sizes.includes(size);
      const nextSizes = exists ? prev.sizes.filter((s) => s !== size) : [...prev.sizes, size];
      const nextStockBySize = { ...prev.stockBySize };
      if (exists) {
        delete nextStockBySize[size];
      } else if (nextStockBySize[size] === undefined) {
        nextStockBySize[size] = "0";
      }
      return { ...prev, sizes: nextSizes, stockBySize: nextStockBySize };
    });
  };

  const updateSizeStock = (size: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      stockBySize: { ...prev.stockBySize, [size]: value.replace(/[^0-9]/g, "") },
    }));
  };

  const toggleCareOption = (opt: string) => {
    setFormData((prev) => ({
      ...prev,
      careInstructions: prev.careInstructions.includes(opt)
        ? prev.careInstructions.filter((c) => c !== opt)
        : [...prev.careInstructions, opt],
    }));
  };

  // ── Form Submission ──
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const payload: any = {
      title: formData.title,
      slug: formData.slug,
      price: Number(formData.price) || 0,
      ...(formData.salePrice && { salePrice: Number(formData.salePrice) }),
      description: formData.description,
      ...(formData.shortDesc && { shortDesc: formData.shortDesc }),
      category: formData.category,
      // Phase 1 additions
      ...(formData.productType && { productType: formData.productType }),
      ...(formData.sku && { sku: formData.sku }),
      ...(formData.materials && { materials: formData.materials }),
      ...(formData.fitType && { fitType: formData.fitType }),
      ...(formData.careInstructions.length > 0 && { careInstructions: formData.careInstructions }),
      ...(formData.modelInfo && { modelInfo: formData.modelInfo }),
      ...(formData.hsnCode && { hsnCode: formData.hsnCode }),
      ...(formData.gstRate && { gstRate: Number(formData.gstRate) }),
      ...(formData.weightGrams && { weightGrams: Number(formData.weightGrams) }),
      // Phase 2
      status: formData.status || "ACTIVE",
      ...(formData.launchDate && { launchDate: new Date(formData.launchDate).toISOString() }),
      ...(formData.metaTitle && { metaTitle: formData.metaTitle }),
      ...(formData.metaDescription && { metaDescription: formData.metaDescription }),
      tagsList: formData.tagsList
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      isPreorder: formData.isPreorder,
      ...(formData.isPreorder && formData.expectedShipDate && {
        expectedShipDate: new Date(formData.expectedShipDate).toISOString(),
      }),
      isLimited: formData.isLimited,
      isFeatured: formData.isFeatured,
    };

    // Shared helper — uploads any selected files for a given product id and
    // attaches them. Used by BOTH create and edit so adding new images to an
    // existing product (e.g. a model-wearing shot after the cover) actually
    // makes it to the backend instead of being dropped on the floor.
    const uploadAndAttachFiles = async (productId: string) => {
      const allFiles: File[] = [];
      if (coverFile) allFiles.push(coverFile);
      allFiles.push(...imageFiles);
      if (allFiles.length === 0) return;

      const uploaded: { url: string }[] = [];
      let failedCount = 0;
      for (const file of allFiles) {
        try {
          const uploadRes = await uploadProductImage(file);
          const body = (uploadRes as any).data;
          const url: string | undefined = body?.data?.url ?? body?.url;
          if (typeof url === "string" && url.length > 0) {
            uploaded.push({ url });
          } else {
            failedCount += 1;
            console.error("[Upload] no URL returned for", file.name, "response:", body);
          }
        } catch (err: any) {
          failedCount += 1;
          const status = err?.response?.status;
          const apiMsg = err?.response?.data?.error?.message || err?.response?.data?.message;
          console.error(`[Upload] failed (${status || "?"}) for ${file.name}:`, apiMsg || err?.message, err?.response?.data);
        }
      }
      if (uploaded.length > 0) {
        try {
          await attachProductImages(productId, uploaded);
        } catch (err: any) {
          const apiMsg = err?.response?.data?.error?.message || err?.response?.data?.message || err?.message;
          throw new Error(`Image upload OK but attach failed: ${apiMsg}`);
        }
      }
      if (failedCount > 0) {
        const ok = uploaded.length;
        throw new Error(
          `${failedCount} of ${allFiles.length} image(s) failed to upload. ${ok} attached. Check the browser console (F12) for the exact error.`
        );
      }
    };

    const actionPromise = (async () => {
      if (editingId) {
        await productService.updateProduct(editingId, payload);
        // Edit path now ALSO uploads any newly-selected cover / extra
        // images and attaches them to the existing product. Without this
        // the new model-wearing shots silently went nowhere.
        await uploadAndAttachFiles(editingId);
        return "updated";
      } else {
        const res = await productService.createProduct(payload);
        const product = (res as any).data ?? res;

        if (formData.sizes && formData.sizes.length > 0) {
          // Build the per-size stock map so each size gets its own stock
          // count on the backend (was previously one shared stock value).
          const sizesStock: Record<string, number> = {};
          for (const s of formData.sizes) {
            sizesStock[s] = Number(formData.stockBySize[s] || "0") || 0;
          }
          await addProductVariants(product.id, {
            sizesStock,
            color: "Default",
            stock: Number(formData.stockBySize[formData.sizes[0]] || "0") || 0,
          });
        }

        await uploadAndAttachFiles(product.id);
        return "created";
      }
    })();

    toast.promise(actionPromise, {
      loading: editingId ? "Updating product..." : "Creating product...",
      success: (result: "created" | "updated") => {
        fetchProducts();
        // Clear the saved draft on successful create — nothing to recover.
        try { localStorage.removeItem(DRAFT_KEY); } catch {}
        closeForm();
        return result === "updated" ? "Product updated!" : "Product created!";
      },
      error: (err: any) => {
        const data = err?.response?.data;
        const details = data?.error?.details;
        if (Array.isArray(details) && details.length > 0) {
          const fieldMsg = details
            .map((d: any) => `${d.field || "?"}: ${d.message}`)
            .join("; ");
          console.error("[Save Product] validation errors:", details);
          return `Failed: ${fieldMsg}`;
        }
        const msg =
          data?.error?.message ||
          data?.message ||
          err?.message ||
          "Failed to save product";
        console.error("[Save Product] error:", err);
        return msg;
      },
    });
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this product?")) return;

    toast.promise(productService.deleteProduct(id), {
      loading: "Deleting...",
      success: () => {
        setProducts((prev) => prev.filter((p) => p.id !== id));
        return "Product deleted!";
      },
      error: "Failed to delete product",
    });
  };

  const openEditForm = (product: Product) => {
    const catSlug = productCategorySlug(product);
    const safeCat: Category = (catSlug === "men" || catSlug === "women" || catSlug === "accessories")
      ? catSlug
      : "men";

    // Pull the latest from API so we get all Phase 1/2 fields fresh.
    // The list payload sometimes omits the JSON columns (careInstructions
    // etc.) so a per-product GET is the only way to be sure.
    const p: any = product;
    const variants: any[] = Array.isArray(p.variants) ? p.variants : [];
    const sizesFromVariants = Array.from(new Set(variants.map((v) => v.size).filter(Boolean)));
    const stockBySize: Record<string, string> = {};
    for (const v of variants) {
      if (v.size) stockBySize[v.size] = String(v.stock ?? 0);
    }
    // Fallback if the product has no variants at all — keep the default M.
    const sizesNext = sizesFromVariants.length > 0 ? sizesFromVariants : ["M"];
    if (Object.keys(stockBySize).length === 0) stockBySize["M"] = "0";

    setFormData({
      title: product.title || product.name || "",
      slug: product.slug || "",
      price: productPrice(product).toString(),
      salePrice: p.salePrice != null ? String(p.salePrice) : "",
      description: product.description || "",
      shortDesc: p.shortDesc || "",
      category: safeCat,
      productType: p.productType || "",
      sizes: sizesNext,
      stockBySize,
      materials: p.materials || "",
      fitType: p.fitType || "",
      careInstructions: Array.isArray(p.careInstructions) ? p.careInstructions : [],
      modelInfo: p.modelInfo || "",
      hsnCode: p.hsnCode || "",
      gstRate: p.gstRate != null ? String(p.gstRate) : "",
      weightGrams: p.weightGrams != null ? String(p.weightGrams) : "",
      sku: p.sku || "",
      status: (p.status || "ACTIVE").toUpperCase(),
      launchDate: p.launchDate ? new Date(p.launchDate).toISOString().slice(0, 16) : "",
      metaTitle: p.metaTitle || "",
      metaDescription: p.metaDescription || "",
      tagsList: Array.isArray(p.tagsList) ? p.tagsList.join(", ") : "",
      isPreorder: !!p.isPreorder,
      expectedShipDate: p.expectedShipDate ? new Date(p.expectedShipDate).toISOString().slice(0, 10) : "",
      isLimited: !!p.isLimited,
      isFeatured: !!p.isFeatured,
    });
    setEditingId(product.id);
    const imgs = Array.isArray(product.images) ? product.images : [];
    setExistingImages(imgs);
    setCoverFile(null);
    const sortedFirst = imgs.slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0];
    setCoverPreview(sortedFirst ? sortedFirst.url : null);
    setImageFiles([]);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    // Reset to the FULL shape — partial resets leave fields as undefined
    // and crash the form on next open (e.g. `formData.stockBySize['M']`
    // → "Cannot read properties of undefined").
    setFormData({
      title: "",
      slug: "",
      price: "",
      salePrice: "",
      description: "",
      shortDesc: "",
      category: "men",
      productType: "",
      sizes: ["M"],
      stockBySize: { M: "0" },
      materials: "",
      fitType: "",
      careInstructions: [],
      modelInfo: "",
      hsnCode: "",
      gstRate: "",
      weightGrams: "",
      sku: "",
      status: "ACTIVE",
      launchDate: "",
      metaTitle: "",
      metaDescription: "",
      tagsList: "",
      isPreorder: false,
      expectedShipDate: "",
      isLimited: false,
      isFeatured: false,
    });
    removeCover();
    setImageFiles([]);
    setExistingImages([]);
  };

  // Visibility filter — shows the difference between admin view and what
  // customers see on the storefront. "Live" mirrors the storefront's
  // own filter (status ACTIVE/OUT_OF_STOCK, launchDate passed).
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "live" | "hidden">("all");

  const productIsLive = (p: Product) => {
    const s = (p.status || "ACTIVE").toUpperCase();
    if (s === "DRAFT" || s === "ARCHIVED") return false;
    if (p.isActive === false) return false;
    if (p.launchDate && new Date(p.launchDate) > new Date()) return false;
    return true;
  };

  const liveCount = products.filter(productIsLive).length;
  const hiddenCount = products.length - liveCount;

  // Filter Logic
  const filteredProducts = products.filter(p => {
    const matchesCategory = activeCategory === "all" || productCategorySlug(p) === activeCategory;
    const matchesSearch = (p.title || p.name || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesVis =
      visibilityFilter === "all"
        ? true
        : visibilityFilter === "live"
          ? productIsLive(p)
          : !productIsLive(p);
    return matchesCategory && matchesSearch && matchesVis;
  });

  return (
    <div className="min-h-full p-6 lg:p-8 max-w-[1200px] mx-auto text-[#ececec]">
      
      {/* ── HEADER ── */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
            <Package className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h1 className="text-[24px] font-bold text-white tracking-tight">Inventory</h1>
            <p className="text-[14px] text-[#888] mt-1">Manage stock, variants, and product details.</p>
          </div>
        </div>
        <button
          onClick={() => setIsFormOpen(true)}
          className="bg-purple-600 hover:bg-purple-500 text-white px-4 py-2 rounded-xl text-[14px] font-medium transition-colors shadow-[0_0_15px_rgba(168,85,247,0.25)] flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      {/* ── Storefront-vs-Admin summary banner ─────────────────────── */}
      <div className="mb-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0c0c0c] border border-white/[0.06]">
        <div className="text-[12px] text-[#bbb]">
          <span className="text-emerald-400 font-bold">{liveCount}</span> live on storefront ·
          <span className="text-amber-400 font-bold ml-1">{hiddenCount}</span> hidden ·
          <span className="text-white font-bold ml-1">{products.length}</span> total in catalog
        </div>
        <div className="flex items-center gap-1 bg-[#0a0a0a] p-0.5 rounded-lg border border-white/[0.06]">
          {(["all", "live", "hidden"] as const).map((opt) => {
            const active = visibilityFilter === opt;
            const label = opt === "all" ? "All" : opt === "live" ? "Live only" : "Hidden only";
            return (
              <button
                key={opt}
                onClick={() => setVisibilityFilter(opt)}
                className={`px-2.5 py-1 rounded text-[10px] font-medium tracking-wide uppercase transition-colors ${
                  active ? "bg-purple-600 text-white" : "text-[#888] hover:text-white"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── TABLE CONTAINER ── */}
      <div className="bg-[#111111] rounded-2xl border border-white/10 shadow-lg overflow-visible">

        {/* Toolbar & Tabs */}
        <div className="p-4 border-b border-white/10 flex flex-col lg:flex-row items-center justify-between gap-4">

          <div className="flex items-center bg-[#0a0a0a] border border-white/10 rounded-xl px-4 py-2 w-full lg:max-w-[350px] focus-within:border-purple-500/50 focus-within:ring-2 focus-within:ring-purple-500/10 transition-all">
            <Search className="w-4 h-4 text-[#888] mr-2.5" />
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-[13px] text-white w-full placeholder:text-[#666]"
            />
            {searchQuery && (
              <button onClick={() => setSearchQuery('')} className="text-[#666] hover:text-white">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex p-1 bg-[#1a1a1a] rounded-xl border border-white/10 overflow-x-auto w-full sm:w-auto no-scrollbar shrink-0">
            {[
              { key: "all", label: "All Products" },
              { key: "men", label: "Men" },
              { key: "women", label: "Women" },
              { key: "accessories", label: "Accessories" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveCategory(tab.key as "all" | Category)}
                className={`px-4 py-1.5 text-[13px] font-medium rounded-lg transition-all whitespace-nowrap ${
                  activeCategory === tab.key ? "bg-[#2a2a2a] text-white shadow-sm" : "text-[#888] hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table Area */}
        <div className="overflow-x-auto">
          {loading ? (
            <div className="py-32 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 text-purple-500 animate-spin" />
              <span className="text-[13px] text-[#888] font-medium">Loading inventory...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="py-32 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center mb-4">
                <Package className="w-6 h-6 text-[#666]" />
              </div>
              <h3 className="text-[16px] font-semibold text-white mb-1">No products found</h3>
              <p className="text-[14px] text-[#888] max-w-[250px] mb-6">Add your first product to start tracking inventory.</p>
              <button onClick={() => setIsFormOpen(true)} className="bg-white text-black px-5 py-2 rounded-xl text-[14px] font-semibold hover:bg-gray-200 transition-colors">
                Add product
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[#161616] border-b border-white/10">
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider">Product & Desc</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider">Visibility</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider">Slug</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider">Category</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider">Price</th>
                  <th className="px-6 py-4 text-[12px] font-semibold text-[#888] uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredProducts.map((product) => {
                  const isLive = productIsLive(product);
                  const status = (product.status || (product.isActive === false ? "DRAFT" : "ACTIVE")).toUpperCase();
                  const isScheduled = product.launchDate && new Date(product.launchDate) > new Date();
                  return (
                  <tr key={product.id} className={`hover:bg-white/[0.03] transition-colors group ${!isLive ? "opacity-60" : ""}`}>
                    <td className="px-6 py-4">
                      <div className="text-[14px] font-bold text-white">{product.title || product.name}</div>
                      <div className="text-[12px] text-[#888] truncate max-w-[250px]">{product.description || "No description"}</div>
                    </td>
                    <td className="px-6 py-4">
                      {isLive ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[10px] font-bold uppercase tracking-[0.18em]">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                          Live
                        </span>
                      ) : isScheduled ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-blue-500/10 border border-blue-500/25 text-blue-300 text-[10px] font-bold uppercase tracking-[0.18em]">
                          Scheduled
                        </span>
                      ) : status === "DRAFT" ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-300 text-[10px] font-bold uppercase tracking-[0.18em]">
                          Draft
                        </span>
                      ) : status === "ARCHIVED" ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white/[0.03] border border-white/[0.08] text-[#888] text-[10px] font-bold uppercase tracking-[0.18em]">
                          Archived
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-red-500/10 border border-red-500/25 text-red-300 text-[10px] font-bold uppercase tracking-[0.18em]">
                          Hidden
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-[13px] text-[#a0a0a0] font-mono">{product.slug}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex px-2.5 py-1 rounded-md bg-[#1a1a1a] border border-white/5 text-[#ececec] text-[12px] font-medium capitalize">
                        {productCategorySlug(product) || "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-[14px] font-semibold text-emerald-400">
                      ₹{productPrice(product).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button onClick={() => openEditForm(product)} className="p-1.5 hover:bg-purple-500/20 text-purple-400 rounded-md transition-colors" title="Edit">
                          <Edit className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(product.id)} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-md transition-colors" title="Delete">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── CREATE / EDIT MODAL (Glassmorphism) ── */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#111111] border border-white/10 rounded-2xl w-full max-w-2xl shadow-2xl overflow-visible my-auto animate-in fade-in zoom-in duration-200 max-h-[90vh] flex flex-col">
            
            <div className="flex items-center justify-between p-5 border-b border-white/10 shrink-0">
              <h2 className="text-[18px] font-bold text-white">{editingId ? "Edit Product" : "Add New Product"}</h2>
              <button onClick={closeForm} className="text-[#888] hover:text-white transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto custom-scrollbar">
              {/* Resume-draft banner — shown only on create when a saved
                  draft exists. The form auto-saves every 5s while open. */}
              {hasDraft && !editingId && (
                <div className="mb-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-purple-500/10 border border-purple-500/30">
                  <div>
                    <p className="text-[13px] font-semibold text-purple-200">You have an unsaved draft</p>
                    <p className="text-[11px] text-purple-200/70">Pick up where you left off, or start fresh.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={discardDraft}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-medium text-[#bbb] hover:text-white hover:bg-white/5"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={restoreDraft}
                      className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-purple-600 hover:bg-purple-500 text-white"
                    >
                      Resume draft
                    </button>
                  </div>
                </div>
              )}
              <form id="product-form" onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-5">

                {/* Existing images (edit mode only) */}
                {editingId && existingImages.length > 0 && (
                  <div className="md:col-span-2">
                    <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                      Current Images ({existingImages.length})
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {existingImages
                        .slice()
                        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
                        .map((img, idx) => (
                          <div
                            key={img.id}
                            className="relative aspect-square rounded-xl overflow-hidden border border-white/10 group bg-[#1a1a1a]"
                          >
                            <img
                              src={img.url}
                              alt={img.alt || `image ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            {idx === 0 && (
                              <span className="absolute top-1.5 left-1.5 bg-black/70 backdrop-blur-md text-white text-[9px] font-bold px-1.5 py-0.5 rounded tracking-wider uppercase border border-white/10">
                                Cover
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveExistingImage(img.id)}
                              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500/80 hover:bg-red-500 text-white opacity-0 group-hover:opacity-100 transition-all flex items-center justify-center backdrop-blur-md border border-white/10"
                              title="Remove this image"
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={2.5} />
                            </button>
                          </div>
                        ))}
                    </div>
                    <p className="text-[11px] text-[#666] mt-1.5">
                      Hover any image and click ✕ to remove it. Position 1 = cover on storefront.
                    </p>
                  </div>
                )}

                {/* Drag & Drop Cover Photo */}
                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                    {editingId ? (existingImages.length > 0 ? "Add More Images" : "Cover Photo") : "Cover Photo"}
                  </label>
                  {coverPreview ? (
                    <div className="relative w-full h-48 rounded-xl overflow-hidden border border-white/10 group">
                      <img src={coverPreview} alt="Cover preview" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 backdrop-blur-sm">
                        <label className="cursor-pointer bg-white/10 hover:bg-purple-500/50 text-white text-[13px] font-medium px-4 py-2 rounded-lg transition-colors">
                          Change Image
                          <input type="file" accept="image/*" className="hidden" onChange={handleCoverInputChange} />
                        </label>
                        <button type="button" onClick={removeCover} className="bg-red-500/20 hover:bg-red-500/40 text-red-400 text-[13px] font-medium px-4 py-2 rounded-lg transition-colors flex items-center gap-1">
                          <X className="w-4 h-4" /> Remove
                        </button>
                      </div>
                      <span className="absolute top-3 left-3 bg-black/60 backdrop-blur-md text-white text-[10px] font-bold px-2.5 py-1 rounded-md tracking-wider uppercase border border-white/10">Cover</span>
                    </div>
                  ) : (
                    <div
                      onDrop={handleCoverDrop}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onClick={() => fileInputRef.current?.click()}
                      className={`w-full h-36 rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center gap-2 cursor-pointer group
                        ${isDragging ? 'bg-purple-500/20 border-purple-400 scale-[1.02]' : 'bg-[#1a1a1a] border-white/10 hover:bg-[#222] hover:border-purple-500/50'}
                      `}
                    >
                      <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <UploadCloud className={`w-5 h-5 ${isDragging ? 'text-purple-400' : 'text-[#888] group-hover:text-purple-400'}`} />
                      </div>
                      <p className={`text-[13px] font-medium ${isDragging ? 'text-purple-400' : 'text-[#888]'}`}>
                        {isDragging ? 'Drop image here!' : 'Click or drag & drop a cover photo'}
                      </p>
                      <p className="text-[11px] text-[#666]">PNG, JPG, WEBP from your computer</p>
                      <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleCoverInputChange} />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Product Title</label>
                  <input required name="title" className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/50 transition-all" value={formData.title} onChange={handleChange} placeholder="e.g. Vintage Denim Jacket" />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Slug (URL)</label>
                  <input required name="slug" className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/50 transition-all" value={formData.slug} onChange={handleChange} placeholder="vintage-denim-jacket" />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Price (₹)</label>
                  <input required name="price" type="number" step="0.01" className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/50 transition-all" value={formData.price} onChange={handleChange} placeholder="0.00" />
                </div>

                <div className="relative">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Category</label>
                  <button type="button" onClick={() => setIsCategorySelectOpen(!isCategorySelectOpen)} className="w-full flex items-center justify-between bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50 transition-all capitalize">
                    <span>{formData.category}</span>
                    <ChevronDown className="w-4 h-4 text-[#888]" />
                  </button>
                  {isCategorySelectOpen && (
                    <div className="absolute left-0 right-0 top-[105%] bg-[#1a1a1a] border border-white/10 rounded-xl shadow-2xl py-1.5 z-50 overflow-hidden">
                      {(["men", "women", "accessories"] as Category[]).map((cat) => (
                        <button key={cat} type="button" onClick={() => { setFormData({...formData, category: cat}); setIsCategorySelectOpen(false); }} className="w-full flex items-center justify-between px-4 py-2.5 text-[13px] font-medium text-[#ececec] hover:bg-white/5 transition-colors capitalize">
                          {cat}
                          {formData.category === cat && <Check className="w-3.5 h-3.5 text-purple-400" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Product Type (NEW) */}
                <div>
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Product Type *</label>
                  <select
                    name="productType"
                    value={formData.productType}
                    onChange={handleChange}
                    className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50"
                  >
                    {PRODUCT_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-[#666] mt-1">Drives the storefront type filter chips. Leave blank to let Groq AI classify automatically.</p>
                </div>

                {/* Compare-at price (salePrice in DB) */}
                <div>
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Compare at Price (₹)</label>
                  <input
                    name="salePrice"
                    type="number"
                    min={0}
                    step={1}
                    value={formData.salePrice}
                    onChange={handleChange}
                    placeholder="Strikethrough price (optional)"
                    className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50"
                  />
                  <p className="text-[10px] text-[#666] mt-1">Shows as strikethrough on storefront when set. Use the higher MRP here; "Price" is the actual selling price.</p>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Sizes Available</label>
                  <div className="flex gap-2 flex-wrap">
                    {["S", "M", "L", "XL", "XXL"].map((size) => {
                      const active = formData.sizes.includes(size);
                      return (
                        <button key={size} type="button" onClick={() => toggleSize(size)} className={`w-10 h-10 rounded-xl border text-[13px] font-bold transition-all ${active ? "bg-purple-600 text-white border-purple-500 shadow-[0_0_10px_rgba(168,85,247,0.3)]" : "bg-[#1a1a1a] text-[#888] border-white/10 hover:bg-[#222] hover:text-white"}`}>
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── Per-size stock table — auto-rebuilds when sizes are
                    toggled above. Replaces the broken single-stock input. */}
                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Stock per Size *</label>
                  {formData.sizes.length === 0 ? (
                    <p className="text-[12px] text-[#666] italic">Pick at least one size above to set stock.</p>
                  ) : (
                    <div className="rounded-xl border border-white/[0.08] bg-[#0e0e0e] overflow-hidden">
                      {formData.sizes.map((size, idx) => (
                        <div
                          key={size}
                          className={`flex items-center justify-between px-4 py-2.5 ${idx > 0 ? "border-t border-white/[0.04]" : ""}`}
                        >
                          <span className="text-[13px] font-semibold text-white tracking-[0.1em]">SIZE {size}</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={formData.stockBySize[size] ?? "0"}
                              onChange={(e) => updateSizeStock(size, e.target.value)}
                              placeholder="0"
                              className="w-24 bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-1.5 text-[13px] text-white text-right focus:outline-none focus:border-purple-500/50"
                            />
                            <span className="text-[11px] text-[#666]">units</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ── Gallery Images — drag to reorder, click ⋆ to promote
                    one to cover. Cover thumb is shown elsewhere via
                    coverPreview state. */}
                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-2 uppercase tracking-wider flex items-center justify-between">
                    <span>Gallery Images</span>
                    {imageFiles.length > 0 && (
                      <span className="text-[10px] text-[#666] normal-case tracking-normal">Drag to reorder · ⋆ to set as cover</span>
                    )}
                  </label>
                  {imageFiles.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2 mb-3">
                      {imageFiles.map((file, idx) => {
                        const url = URL.createObjectURL(file);
                        return (
                          <div
                            key={`${file.name}-${idx}`}
                            draggable
                            onDragStart={() => handleDragStartImg(idx)}
                            onDragOver={handleDragOverImg}
                            onDrop={() => handleDropImg(idx)}
                            className="relative group rounded-lg overflow-hidden border border-white/10 bg-[#1a1a1a] aspect-[3/4] cursor-grab active:cursor-grabbing"
                          >
                            <img src={url} alt={file.name} className="w-full h-full object-cover pointer-events-none" />
                            {/* Position pill */}
                            <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/60 text-[9px] text-white font-bold tracking-wider">
                              {idx + 1}
                            </div>
                            {/* Hover controls */}
                            <div className="absolute inset-x-0 bottom-0 p-1.5 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={() => promoteToCover(idx)}
                                className="p-1 rounded text-[#ffebab] hover:bg-white/10"
                                title="Set as cover"
                              >
                                <span className="text-[12px] leading-none">⋆</span>
                              </button>
                              <GripVertical className="w-3 h-3 text-white/50" />
                              <button
                                type="button"
                                onClick={() => removeGalleryImage(idx)}
                                className="p-1 rounded text-red-300 hover:bg-red-500/20"
                                title="Remove image"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageChange}
                    className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-3 py-2 text-[13px] text-[#888] file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-[12px] file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20 transition-all cursor-pointer"
                  />
                  {imageFiles.length === 0 && (
                    <p className="text-[10px] text-[#666] mt-1">Pick 3-5 images. The first will become the cover if no cover photo is uploaded.</p>
                  )}
                </div>

                {/* Short description — used on product cards */}
                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Short Description</label>
                  <input
                    name="shortDesc"
                    type="text"
                    maxLength={160}
                    value={formData.shortDesc}
                    onChange={handleChange}
                    placeholder="One-liner shown on product cards (160 chars)"
                    className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-2.5 text-[14px] text-white focus:outline-none focus:border-purple-500/50"
                  />
                  <p className="text-[10px] text-[#666] mt-1">{formData.shortDesc.length}/160</p>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-[12px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Description</label>
                  <textarea name="description" className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl px-4 py-3 text-[14px] text-white focus:outline-none focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/50 transition-all min-h-[100px] resize-y custom-scrollbar" value={formData.description} onChange={handleChange} placeholder="Describe the fit, material, and details. Use ✦ between bullets, then 'fit notes ✦' and 'fit care ✦' for separate sections." />
                </div>

                {/* ─── Collapsible: Product Details ───────────────────── */}
                <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-[#0a0a0a]">
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, details: !s.details }))}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-[12px] font-semibold text-white uppercase tracking-[0.18em]">Product Details</span>
                    <ChevronDown className={`w-4 h-4 text-[#666] transition-transform ${openSections.details ? "rotate-180" : ""}`} />
                  </button>
                  {openSections.details && (
                    <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/[0.04] pt-4">
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Materials</label>
                        <input
                          name="materials"
                          type="text"
                          value={formData.materials}
                          onChange={handleChange}
                          placeholder="100% Combed Cotton"
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Fit Type</label>
                        <select
                          name="fitType"
                          value={formData.fitType}
                          onChange={handleChange}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        >
                          <option value="">Choose…</option>
                          {FIT_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Model Info</label>
                        <input
                          name="modelInfo"
                          type="text"
                          value={formData.modelInfo}
                          onChange={handleChange}
                          placeholder={`Model is 5'7" wearing size M`}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-medium text-[#888] mb-2 uppercase tracking-wider">Care Instructions</label>
                        <div className="flex flex-wrap gap-2">
                          {CARE_OPTIONS.map((opt) => {
                            const active = formData.careInstructions.includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => toggleCareOption(opt)}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-medium tracking-wide border transition-colors ${
                                  active
                                    ? "bg-purple-600/20 border-purple-500/50 text-purple-300"
                                    : "bg-transparent border-white/10 text-[#888] hover:text-white hover:border-white/25"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Collapsible: Tax & Compliance (India) ──────────── */}
                <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-[#0a0a0a]">
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, tax: !s.tax }))}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-[12px] font-semibold text-white uppercase tracking-[0.18em]">Tax & Compliance</span>
                    <ChevronDown className={`w-4 h-4 text-[#666] transition-transform ${openSections.tax ? "rotate-180" : ""}`} />
                  </button>
                  {openSections.tax && (
                    <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-white/[0.04] pt-4">
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">HSN Code</label>
                        <input
                          name="hsnCode"
                          type="text"
                          value={formData.hsnCode}
                          onChange={handleChange}
                          placeholder="6109"
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white font-mono focus:outline-none focus:border-purple-500/50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">GST Rate</label>
                        <select
                          name="gstRate"
                          value={formData.gstRate}
                          onChange={handleChange}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        >
                          <option value="">Choose…</option>
                          {GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Weight (g)</label>
                        <input
                          name="weightGrams"
                          type="number"
                          min={0}
                          value={formData.weightGrams}
                          onChange={handleChange}
                          placeholder="280"
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">SKU Override (optional)</label>
                        <input
                          name="sku"
                          type="text"
                          value={formData.sku}
                          onChange={handleChange}
                          placeholder="Auto-generates as DVSK-{TYPE}-{NNNN} if left blank"
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white font-mono focus:outline-none focus:border-purple-500/50"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Collapsible: Visibility & Lifecycle ─────────────── */}
                <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-[#0a0a0a]">
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, visibility: !s.visibility }))}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-[12px] font-semibold text-white uppercase tracking-[0.18em]">Visibility & Lifecycle</span>
                    <ChevronDown className={`w-4 h-4 text-[#666] transition-transform ${openSections.visibility ? "rotate-180" : ""}`} />
                  </button>
                  {openSections.visibility && (
                    <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/[0.04] pt-4">
                      <div className="md:col-span-2">
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">Status</label>
                        <div className="flex flex-col gap-1.5">
                          {STATUS_OPTIONS.map((s) => (
                            <label
                              key={s.value}
                              className={`flex items-center gap-3 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                                formData.status === s.value
                                  ? "bg-purple-500/10 border-purple-500/30"
                                  : "bg-[#0e0e0e] border-white/[0.06] hover:border-white/15"
                              }`}
                            >
                              <input
                                type="radio"
                                name="status"
                                value={s.value}
                                checked={formData.status === s.value}
                                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                className="accent-purple-500"
                              />
                              <span className={`text-[12px] ${formData.status === s.value ? "text-white" : s.tone}`}>
                                {s.label}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                          Launch Date (optional)
                        </label>
                        <input
                          name="launchDate"
                          type="datetime-local"
                          value={formData.launchDate}
                          onChange={handleChange}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                        <p className="text-[10px] text-[#666] mt-1">If set, product stays hidden on the storefront until this time. Perfect for drops.</p>
                      </div>

                      <div className="flex flex-col gap-2 justify-center">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.isFeatured}
                            onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                            className="accent-purple-500 w-4 h-4"
                          />
                          <span className="text-[12px] text-white">Featured on home page</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.isLimited}
                            onChange={(e) => setFormData({ ...formData, isLimited: e.target.checked })}
                            className="accent-purple-500 w-4 h-4"
                          />
                          <span className="text-[12px] text-white">Limited Drop (shows "Limited" badge)</span>
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* ─── Collapsible: Marketing — Pre-order ──────────────── */}
                <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-[#0a0a0a]">
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, marketing: !s.marketing }))}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-[12px] font-semibold text-white uppercase tracking-[0.18em]">Pre-order</span>
                    <ChevronDown className={`w-4 h-4 text-[#666] transition-transform ${openSections.marketing ? "rotate-180" : ""}`} />
                  </button>
                  {openSections.marketing && (
                    <div className="px-4 pb-4 grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-white/[0.04] pt-4">
                      <div className="md:col-span-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formData.isPreorder}
                            onChange={(e) => setFormData({ ...formData, isPreorder: e.target.checked })}
                            className="accent-purple-500 w-4 h-4"
                          />
                          <span className="text-[13px] text-white">Sell as pre-order (ships later)</span>
                        </label>
                      </div>
                      {formData.isPreorder && (
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                            Expected Ship Date
                          </label>
                          <input
                            name="expectedShipDate"
                            type="date"
                            value={formData.expectedShipDate}
                            onChange={handleChange}
                            className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                          />
                          <p className="text-[10px] text-[#666] mt-1">Shown to customers as "Ships by [date]" on the product page.</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* ─── Collapsible: SEO & Tags ────────────────────────── */}
                <div className="md:col-span-2 rounded-xl border border-white/[0.06] bg-[#0a0a0a]">
                  <button
                    type="button"
                    onClick={() => setOpenSections((s) => ({ ...s, seo: !s.seo }))}
                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                  >
                    <span className="text-[12px] font-semibold text-white uppercase tracking-[0.18em]">SEO & Tags</span>
                    <ChevronDown className={`w-4 h-4 text-[#666] transition-transform ${openSections.seo ? "rotate-180" : ""}`} />
                  </button>
                  {openSections.seo && (
                    <div className="px-4 pb-4 grid grid-cols-1 gap-4 border-t border-white/[0.04] pt-4">
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                          Meta Title (auto-fills from product title)
                        </label>
                        <input
                          name="metaTitle"
                          type="text"
                          maxLength={60}
                          value={formData.metaTitle}
                          onChange={handleChange}
                          placeholder={formData.title || "Product title…"}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                        <p className="text-[10px] text-[#666] mt-1">{formData.metaTitle.length}/60</p>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                          Meta Description (auto-fills from short description)
                        </label>
                        <textarea
                          name="metaDescription"
                          maxLength={160}
                          value={formData.metaDescription}
                          onChange={handleChange}
                          placeholder={formData.shortDesc || "One-line search-result preview…"}
                          rows={2}
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50 resize-none"
                        />
                        <p className="text-[10px] text-[#666] mt-1">{formData.metaDescription.length}/160</p>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#888] mb-1.5 uppercase tracking-wider">
                          Tags (comma-separated)
                        </label>
                        <input
                          name="tagsList"
                          type="text"
                          value={formData.tagsList}
                          onChange={handleChange}
                          placeholder="y2k, coquette, streetwear, cropped"
                          className="w-full bg-[#1a1a1a] border border-white/10 rounded-lg px-3 py-2 text-[13px] text-white focus:outline-none focus:border-purple-500/50"
                        />
                        <p className="text-[10px] text-[#666] mt-1">Used for search and themed filtering. No need for #.</p>
                      </div>
                    </div>
                  )}
                </div>

              </form>
            </div>
            
            <div className="p-5 border-t border-white/10 flex justify-end gap-3 shrink-0 bg-[#111111] rounded-b-2xl">
              <button type="button" onClick={closeForm} className="px-4 py-2 rounded-xl text-[13px] font-medium text-[#ececec] hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="px-4 py-2 rounded-xl text-[13px] font-medium text-white border border-white/10 hover:bg-white/5 transition-colors flex items-center gap-2"
              >
                <Eye className="w-4 h-4" /> Preview
              </button>
              <button form="product-form" type="submit" className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-2 rounded-xl text-[13px] font-medium transition-colors shadow-[0_0_15px_rgba(168,85,247,0.25)] flex items-center gap-2">
                <Check className="w-4 h-4" /> {editingId ? "Update Product" : "Create Product"}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ─── Preview Modal ─────────────────────────────────────────────
          Mirrors how the product will render on the storefront card +
          quick detail snapshot. Pulls live form state + cover preview. */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="bg-[#080808] border border-white/[0.08] rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.06] bg-[#0c0c0c]">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#ffebab]" />
                <span className="text-[13px] font-medium text-white">Storefront preview</span>
                <span className="text-[10px] text-[#666] tracking-[0.2em] uppercase ml-2">As customer sees it</span>
              </div>
              <button onClick={() => setPreviewOpen(false)} className="text-[#888] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6" style={{ fontFamily: "'Jost', sans-serif", color: "#fff" }}>
              {/* Mock product card */}
              <div>
                <div className="text-[10px] tracking-[0.25em] text-[#666] uppercase mb-3">Product Card</div>
                <div className="bg-[#0c0c0c] rounded-lg overflow-hidden border border-white/[0.04]" style={{ cursor: "pointer" }}>
                  <div className="relative" style={{ aspectRatio: "3/4", background: "linear-gradient(135deg, #0a0a0a 0%, #161616 50%, #0a0a0a 100%)" }}>
                    {coverPreview ? (
                      <img src={coverPreview} alt={formData.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-[#444] text-[11px] tracking-[0.3em] uppercase">
                        No cover photo
                      </div>
                    )}
                    {/* Badge stack */}
                    <div className="absolute top-3 left-3 flex flex-col gap-1.5">
                      {formData.isLimited && (
                        <span className="px-2 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-[0.2em] bg-[#ffebab]/15 text-[#ffebab] border border-[#ffebab]/30">
                          ✦ Limited
                        </span>
                      )}
                      {formData.isPreorder && (
                        <span className="px-2 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-[0.2em] bg-blue-500/15 text-blue-300 border border-blue-400/30">
                          Pre-order
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3">
                    <p className="text-[13px] text-white font-medium" style={{ fontFamily: "'Cormorant Garamond', serif", fontStyle: "italic", fontSize: "16px" }}>
                      {formData.title || "Untitled product"}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-[13px] text-white">
                        ₹{Number(formData.price || 0).toLocaleString("en-IN")}
                      </span>
                      {formData.salePrice && Number(formData.salePrice) > Number(formData.price) && (
                        <span className="text-[11px] text-[#666] line-through">
                          ₹{Number(formData.salePrice).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Snapshot of detail-page fields */}
              <div>
                <div className="text-[10px] tracking-[0.25em] text-[#666] uppercase mb-3">Snapshot</div>
                <dl className="space-y-2.5 text-[12px]">
                  <Row k="Type" v={formData.productType || "— (AI will classify)"} />
                  <Row k="Status" v={formData.status || "ACTIVE"} />
                  <Row k="Sizes" v={formData.sizes.join(" · ") || "—"} />
                  <Row k="Total stock" v={String(Object.values(formData.stockBySize).reduce((s, v) => s + (Number(v) || 0), 0))} />
                  <Row k="Materials" v={formData.materials || "—"} />
                  <Row k="Fit" v={formData.fitType || "—"} />
                  <Row k="HSN / GST" v={`${formData.hsnCode || "—"}  ·  ${formData.gstRate ? formData.gstRate + "%" : "—"}`} />
                  <Row k="Weight" v={formData.weightGrams ? `${formData.weightGrams}g` : "—"} />
                  <Row k="Launches" v={formData.launchDate ? new Date(formData.launchDate).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Immediately"} />
                  <Row k="Tags" v={formData.tagsList || "—"} />
                </dl>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/[0.06] bg-[#0c0c0c] flex justify-end">
              <button
                onClick={() => setPreviewOpen(false)}
                className="text-[12px] text-[#888] hover:text-white inline-flex items-center gap-1.5"
              >
                Back to editing <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Tiny two-column row used in the Preview modal snapshot.
function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-1.5 border-b border-white/[0.04]">
      <dt className="text-[10px] tracking-[0.18em] uppercase text-[#666]">{k}</dt>
      <dd className="text-[12px] text-white text-right truncate max-w-[60%]" title={v}>{v || "—"}</dd>
    </div>
  );
}