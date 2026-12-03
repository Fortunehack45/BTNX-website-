import React, { useState, useEffect } from "react";
import {
  Plus,
  Trash2,
  Upload,
  Check,
  RefreshCw,
  Image as ImageIcon,
  Film,
  Sparkles,
  Layers,
  LayoutGrid,
} from "lucide-react";
import {
  DEFAULT_SITE_CONTENT,
  StorefrontSiteContent,
  SplitEditItem,
  LookbookFrameItem,
  loadCachedSiteContent,
  subscribeSiteContent,
  saveSiteContent,
} from "../utils/siteContent";
import { compressImageFile } from "../utils/supportStore";

interface AdminStorefrontEditorProps {
  onToast: (msg: string) => void;
}

function isLikelyVideoUrl(url: string): boolean {
  const clean = (url || "").trim().toLowerCase();
  if (!clean) return false;
  return (
    clean.startsWith("data:video/") ||
    /\.(mp4|webm|mov|m4v|ogg)(\?|#|$)/i.test(clean)
  );
}

export default function AdminStorefrontEditor({ onToast }: AdminStorefrontEditorProps) {
  const [content, setContent] = useState<StorefrontSiteContent>(() => loadCachedSiteContent());
  const [isSaving, setIsSaving] = useState(false);

  // Quick-add inputs
  const [newAnnouncement, setNewAnnouncement] = useState("");
  const [newTapePhrase, setNewTapePhrase] = useState("");
  const [newLookbookCaption, setNewLookbookCaption] = useState("");
  const [newLookbookImage, setNewLookbookImage] = useState("");

  useEffect(() => {
    return subscribeSiteContent((next) => {
      setContent(next);
    });
  }, []);

  const persist = async (next: StorefrontSiteContent, successMsg: string) => {
    setContent(next);
    setIsSaving(true);
    try {
      const { syncedToCloud } = await saveSiteContent(next);
      onToast(
        syncedToCloud
          ? `${successMsg} Live on main website!`
          : "Saved on this device. Sign in with your Admin email/Google to push live to the main website."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (
    file: File | undefined,
    onDataUrl: (url: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1400, 0.82);
      onDataUrl(dataUrl);
      onToast("Photo ready — tap Save Changes to apply.");
    } catch {
      onToast("Could not process image file.");
    }
  };

  // 1. Top Announcement Bar
  const handleAddAnnouncement = () => {
    const clean = newAnnouncement.trim();
    if (!clean) return;
    const next = { ...content, announcements: [...content.announcements, clean] };
    setNewAnnouncement("");
    void persist(next, "Top announcement bar saved.");
  };

  const handleUpdateAnnouncement = (idx: number, val: string) => {
    const nextList = content.announcements.map((item, i) => (i === idx ? val : item));
    setContent({ ...content, announcements: nextList });
  };

  const handleDeleteAnnouncement = (idx: number) => {
    const nextList = content.announcements.filter((_, i) => i !== idx);
    void persist(
      {
        ...content,
        announcements: nextList.length > 0 ? nextList : DEFAULT_SITE_CONTENT.announcements,
      },
      "Announcement removed."
    );
  };

  // 2. Hero Ticker Tape
  const handleAddTapePhrase = () => {
    const clean = newTapePhrase.trim();
    if (!clean) return;
    const next = { ...content, heroTape: [...content.heroTape, clean] };
    setNewTapePhrase("");
    void persist(next, "Hero ticker tape saved.");
  };

  const handleUpdateTapePhrase = (idx: number, val: string) => {
    const nextList = content.heroTape.map((item, i) => (i === idx ? val : item));
    setContent({ ...content, heroTape: nextList });
  };

  const handleDeleteTapePhrase = (idx: number) => {
    const nextList = content.heroTape.filter((_, i) => i !== idx);
    void persist(
      {
        ...content,
        heroTape: nextList.length > 0 ? nextList : DEFAULT_SITE_CONTENT.heroTape,
      },
      "Hero ticker phrase removed."
    );
  };

  // 3. Split Campaign Edits
  const handleUpdateSplitEdit = (idx: number, patch: Partial<SplitEditItem>) => {
    const nextList = content.splitEdits.map((ed, i) => (i === idx ? { ...ed, ...patch } : ed));
    setContent({ ...content, splitEdits: nextList });
  };

  const handleAddSplitEdit = () => {
    const nextIdx = content.splitEdits.length + 1;
    const newItem: SplitEditItem = {
      id: `edit-${Date.now()}`,
      index: `Edit 0${nextIdx}`,
      title: `NEW SEASON EDIT 0${nextIdx}`,
      description: "Curated heavyweight tailoring and everyday essentials.",
      image: DEFAULT_SITE_CONTENT.splitEdits[0]?.image || "",
      buttonText: "Explore Edit",
      href: "/shop",
    };
    const next = { ...content, splitEdits: [...content.splitEdits, newItem] };
    void persist(next, "New campaign edit added.");
  };

  const handleDeleteSplitEdit = (idx: number) => {
    if (content.splitEdits.length <= 1) {
      onToast("Keep at least one campaign edit.");
      return;
    }
    const next = { ...content, splitEdits: content.splitEdits.filter((_, i) => i !== idx) };
    void persist(next, "Campaign edit removed.");
  };

  // 4. Lookbook Carousel Frames
  const handleAddLookbookFrame = () => {
    const img = newLookbookImage.trim();
    if (!img) {
      onToast("Add an image URL or upload a photo first.");
      return;
    }
    const nextIdx = content.lookbookFrames.length + 1;
    const frame: LookbookFrameItem = {
      id: `lb-${Date.now()}`,
      image: img,
      caption: newLookbookCaption.trim() || `LOOK 0${nextIdx} · BTNX DROP`,
    };
    setNewLookbookCaption("");
    setNewLookbookImage("");
    void persist(
      { ...content, lookbookFrames: [...content.lookbookFrames, frame] },
      "Lookbook frame added."
    );
  };

  const handleUpdateLookbookFrame = (idx: number, patch: Partial<LookbookFrameItem>) => {
    const nextList = content.lookbookFrames.map((f, i) => (i === idx ? { ...f, ...patch } : f));
    setContent({ ...content, lookbookFrames: nextList });
  };

  const handleDeleteLookbookFrame = (idx: number) => {
    if (content.lookbookFrames.length <= 1) {
      onToast("Keep at least one lookbook frame.");
      return;
    }
    const next = {
      ...content,
      lookbookFrames: content.lookbookFrames.filter((_, i) => i !== idx),
    };
    void persist(next, "Lookbook frame removed.");
  };

  const featureHasVideo =
    content.featureMedia.type === "video" && isLikelyVideoUrl(content.featureMedia.url);

  return (
    <div className="space-y-5 sm:space-y-6 w-full min-w-0 max-w-full overflow-x-hidden">
      {/* Header Bar + Save All */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#62605B] dark:text-white/55">
            STOREFRONT VISUAL CMS · INSTANT SAVE
          </p>
          <h3 className="font-display text-lg sm:text-2xl font-bold uppercase tracking-[-0.025em] mt-0.5">
            HOMEPAGE SECTIONS &amp; MARQUEES
          </h3>
          <p className="text-xs text-[#62605B] dark:text-white/60 mt-1">
            Edit the top bar, hero ticker, campaign banner, editorial edits, and lookbook gallery. Saves instantly without requiring cloud sign-in.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              void persist(DEFAULT_SITE_CONTENT, "Storefront sections reset to defaults.")
            }
            className="h-10 px-4 rounded-full border border-[#D8D5CD] dark:border-white/20 text-xs font-mono uppercase tracking-[0.06em] hover:border-[#0B0B0C] dark:hover:border-white transition-colors cursor-pointer inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>RESET</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void persist(content, "All storefront changes saved!")}
            className="h-10 px-5 rounded-full bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono font-bold uppercase tracking-[0.06em] hover:opacity-90 transition-opacity cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isSaving ? "SAVING..." : "SAVE ALL CHANGES"}</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: TOP ANNOUNCEMENT BAR */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 space-y-4 overflow-hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold uppercase">
                1. Top Announcement Bar
              </h4>
              <p className="text-xs text-[#62605B] dark:text-white/55 mt-0.5">
                Scrolling ticker at the very top of the website above the navigation pill.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] uppercase px-2.5 py-1 rounded-full bg-[#EFEBE3] dark:bg-white/10 shrink-0">
            {content.announcements.length} ITEMS
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newAnnouncement}
            onChange={(e) => setNewAnnouncement(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddAnnouncement()}
            placeholder="e.g. 50% OFF WITH CODE BTNX50 — FREE DELIVERY OVER ₦150K"
            className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs outline-none focus:border-[#0B0B0C] dark:focus:border-white"
          />
          <button
            type="button"
            onClick={handleAddAnnouncement}
            className="h-10 px-4 rounded-xl bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono uppercase font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ADD</span>
          </button>
        </div>

        <div className="space-y-2">
          {content.announcements.map((item, idx) => (
            <div key={idx} className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] text-[#62605B] dark:text-white/45 w-6 text-center shrink-0">
                0{idx + 1}
              </span>
              <input
                type="text"
                value={item}
                onChange={(e) => handleUpdateAnnouncement(idx, e.target.value)}
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/12 text-xs outline-none focus:border-[#0B0B0C] dark:focus:border-white"
              />
              <button
                type="button"
                onClick={() => handleDeleteAnnouncement(idx)}
                aria-label="Delete announcement"
                className="w-10 h-10 rounded-xl border border-[#D8D5CD] dark:border-white/14 flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: HERO TILTED TICKER TAPE */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 space-y-4 overflow-hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold uppercase">
                2. Hero Bottom Ticker Tape
              </h4>
              <p className="text-xs text-[#62605B] dark:text-white/55 mt-0.5">
                Tilted black ribbon gliding between the Hero carousel and Best Sellers.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] uppercase px-2.5 py-1 rounded-full bg-[#EFEBE3] dark:bg-white/10 shrink-0">
            {content.heroTape.length} PHRASES
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newTapePhrase}
            onChange={(e) => setNewTapePhrase(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddTapePhrase()}
            placeholder="e.g. BTNX TO THE WORLD"
            className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs outline-none focus:border-[#0B0B0C] dark:focus:border-white"
          />
          <button
            type="button"
            onClick={handleAddTapePhrase}
            className="h-10 px-4 rounded-xl bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono uppercase font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ADD</span>
          </button>
        </div>

        <div className="space-y-2">
          {content.heroTape.map((phrase, idx) => (
            <div key={idx} className="flex items-center gap-2 min-w-0">
              <span className="font-mono text-[10px] text-[#62605B] dark:text-white/45 w-6 text-center shrink-0">
                0{idx + 1}
              </span>
              <input
                type="text"
                value={phrase}
                onChange={(e) => handleUpdateTapePhrase(idx, e.target.value)}
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/12 text-xs outline-none focus:border-[#0B0B0C] dark:focus:border-white"
              />
              <button
                type="button"
                onClick={() => handleDeleteTapePhrase(idx)}
                aria-label="Delete ticker phrase"
                className="w-10 h-10 rounded-xl border border-[#D8D5CD] dark:border-white/14 flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 3: FULL-BLEED EDITORIAL FEATURE (IMAGE OR VIDEO) */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 space-y-4 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            {content.featureMedia.type === "video" ? (
              <Film className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            ) : (
              <ImageIcon className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            )}
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold uppercase">
                3. Full-Bleed Campaign Feature Banner
              </h4>
              <p className="text-xs text-[#62605B] dark:text-white/55 mt-0.5">
                Full-width expanding visual right above &ldquo;TRY THE LOOK&rdquo;. Supports an image or looping MP4 video.
              </p>
            </div>
          </div>

          <div className="inline-flex self-start rounded-full p-1 bg-[#F3F2EE] dark:bg-white/8 border border-[#D8D5CD] dark:border-white/14 shrink-0">
            {(["image", "video"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  setContent({
                    ...content,
                    featureMedia: { ...content.featureMedia, type: t },
                  })
                }
                className={`px-3.5 py-1.5 rounded-full font-mono text-[10px] uppercase cursor-pointer transition-colors ${
                  content.featureMedia.type === t
                    ? "bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] font-bold"
                    : "text-[#62605B] dark:text-white/60"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-5 w-full aspect-[16/10] rounded-xl overflow-hidden bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/12 flex items-center justify-center">
            {content.featureMedia.type === "video" ? (
              featureHasVideo ? (
                <video
                  src={content.featureMedia.url}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="p-5 text-center space-y-2 text-white/70">
                  <Film className="w-7 h-7 mx-auto text-[#FFCF00]" />
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em]">
                    Paste an MP4 / WebM video URL below to preview
                  </p>
                </div>
              )
            ) : (
              <img
                src={content.featureMedia.url || DEFAULT_SITE_CONTENT.featureMedia.url}
                alt={content.featureMedia.alt}
                className="w-full h-full object-cover block"
              />
            )}
          </div>

          <div className="md:col-span-7 space-y-3 min-w-0">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55 mb-1.5">
                {content.featureMedia.type === "video"
                  ? "MP4 / WebM Video URL"
                  : "Image URL or Upload"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={content.featureMedia.url}
                  onChange={(e) =>
                    setContent({
                      ...content,
                      featureMedia: { ...content.featureMedia, url: e.target.value },
                    })
                  }
                  placeholder={
                    content.featureMedia.type === "video"
                      ? "https://example.com/campaign.mp4"
                      : "https://..."
                  }
                  className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs font-mono outline-none focus:border-[#0B0B0C] dark:focus:border-white"
                />
                {content.featureMedia.type === "image" && (
                  <label className="h-10 px-4 rounded-xl border border-[#D8D5CD] dark:border-white/20 hover:border-[#0B0B0C] dark:hover:border-white inline-flex items-center justify-center gap-1.5 text-xs font-mono uppercase cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>UPLOAD</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleImageUpload(e.target.files?.[0], (url) =>
                          setContent({
                            ...content,
                            featureMedia: { ...content.featureMedia, url },
                          })
                        )
                      }
                    />
                  </label>
                )}
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-[#62605B] dark:text-white/55 mb-1.5">
                Caption / Accessibility Label
              </label>
              <input
                type="text"
                value={content.featureMedia.alt}
                onChange={(e) =>
                  setContent({
                    ...content,
                    featureMedia: { ...content.featureMedia, alt: e.target.value },
                  })
                }
                placeholder="BTNX Campaign Visual"
                className="w-full h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs outline-none focus:border-[#0B0B0C] dark:focus:border-white"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 4: SPLIT CAMPAIGN EDITORIAL CARDS (EDIT 01 / EDIT 02) */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 space-y-4 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Layers className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold uppercase">
                4. Split Campaign Editorial Cards
              </h4>
              <p className="text-xs text-[#62605B] dark:text-white/55 mt-0.5">
                Interactive &ldquo;EDIT 01 / EDIT 02&rdquo; showcase cards next to the 2×2 product grid.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddSplitEdit}
            className="self-start sm:self-auto h-9 px-4 rounded-full bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-[11px] font-mono uppercase font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>ADD EDIT</span>
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {content.splitEdits.map((ed, idx) => (
            <div
              key={ed.id}
              className="p-4 rounded-2xl bg-[#F3F2EE] dark:bg-white/5 border border-[#D8D5CD] dark:border-white/12 space-y-3 min-w-0 overflow-hidden"
            >
              <div className="flex flex-col sm:flex-row items-start gap-3 min-w-0">
                <div className="w-full sm:w-24 aspect-[16/10] sm:aspect-[4/5] rounded-xl overflow-hidden bg-[#0B0B0C] shrink-0">
                  {ed.image && (
                    <img
                      src={ed.image}
                      alt={ed.title}
                      className="w-full h-full object-cover block"
                    />
                  )}
                </div>

                <div className="w-full flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="text"
                      value={ed.index}
                      onChange={(e) => handleUpdateSplitEdit(idx, { index: e.target.value })}
                      placeholder="Edit 01"
                      className="w-20 sm:w-24 h-9 px-2.5 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 font-mono text-[11px] uppercase outline-none shrink-0"
                    />
                    <input
                      type="text"
                      value={ed.buttonText}
                      onChange={(e) => handleUpdateSplitEdit(idx, { buttonText: e.target.value })}
                      placeholder="Explore Edit"
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 font-mono text-[11px] uppercase outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteSplitEdit(idx)}
                      aria-label="Delete edit"
                      className="w-9 h-9 rounded-lg border border-[#D8D5CD] dark:border-white/15 flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={ed.title}
                    onChange={(e) => handleUpdateSplitEdit(idx, { title: e.target.value })}
                    placeholder="Editorial Title"
                    className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 text-xs font-bold uppercase outline-none"
                  />
                </div>
              </div>

              <textarea
                rows={2}
                value={ed.description}
                onChange={(e) => handleUpdateSplitEdit(idx, { description: e.target.value })}
                placeholder="Short campaign description..."
                className="w-full p-2.5 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 text-xs outline-none resize-none"
              />

              <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                <input
                  type="text"
                  value={ed.image}
                  onChange={(e) => handleUpdateSplitEdit(idx, { image: e.target.value })}
                  placeholder="Image URL"
                  className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 text-[11px] font-mono outline-none"
                />
                <label className="h-9 px-3.5 rounded-lg border border-[#D8D5CD] dark:border-white/20 bg-white dark:bg-[#0B0B0C] inline-flex items-center justify-center gap-1.5 text-[10px] font-mono uppercase cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>UPLOAD PHOTO</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      void handleImageUpload(e.target.files?.[0], (url) =>
                        handleUpdateSplitEdit(idx, { image: url })
                      )
                    }
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 5: LOOKBOOK GALLERY CAROUSEL */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white dark:bg-[#141416] border border-[#D8D5CD] dark:border-white/12 space-y-4 overflow-hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <LayoutGrid className="w-4 h-4 text-[#0B0B0C] dark:text-[#FFCF00] shrink-0 mt-1" />
            <div className="min-w-0">
              <h4 className="font-display text-base font-bold uppercase">
                5. Lookbook Carousel Gallery
              </h4>
              <p className="text-xs text-[#62605B] dark:text-white/55 mt-0.5">
                Horizontal 4:5 lookbook photography strip at the bottom of the home page.
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] uppercase px-2.5 py-1 rounded-full bg-[#EFEBE3] dark:bg-white/10 shrink-0">
            {content.lookbookFrames.length} FRAMES
          </span>
        </div>

        {/* Add new Lookbook Frame */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <input
            type="text"
            value={newLookbookCaption}
            onChange={(e) => setNewLookbookCaption(e.target.value)}
            placeholder="Caption (e.g. LOOK 07 · STUDIO ARCHIVE)"
            className="md:col-span-4 min-w-0 h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs outline-none"
          />
          <input
            type="text"
            value={newLookbookImage}
            onChange={(e) => setNewLookbookImage(e.target.value)}
            placeholder="Image URL or upload →"
            className="md:col-span-5 min-w-0 h-10 px-3 rounded-xl bg-[#F3F2EE] dark:bg-white/6 border border-[#D8D5CD] dark:border-white/14 text-xs font-mono outline-none"
          />
          <div className="md:col-span-3 flex gap-2">
            <label className="flex-1 h-10 px-3 rounded-xl border border-[#D8D5CD] dark:border-white/20 inline-flex items-center justify-center gap-1.5 text-[10px] font-mono uppercase cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>UPLOAD</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  void handleImageUpload(e.target.files?.[0], (url) => setNewLookbookImage(url))
                }
              />
            </label>
            <button
              type="button"
              onClick={handleAddLookbookFrame}
              className="h-10 px-4 rounded-xl bg-[#0B0B0C] text-[#F3F2EE] dark:bg-[#F3F2EE] dark:text-[#0B0B0C] text-xs font-mono uppercase font-bold cursor-pointer shrink-0"
            >
              ADD
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {content.lookbookFrames.map((frame, idx) => (
            <div
              key={frame.id}
              className="p-3 rounded-2xl bg-[#F3F2EE] dark:bg-white/5 border border-[#D8D5CD] dark:border-white/12 space-y-2.5 min-w-0 overflow-hidden"
            >
              <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-[#0B0B0C]">
                <img
                  src={frame.image}
                  alt={frame.caption}
                  className="w-full h-full object-cover block"
                />
                <button
                  type="button"
                  onClick={() => handleDeleteLookbookFrame(idx)}
                  aria-label="Delete frame"
                  className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/70 text-white hover:bg-rose-600 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={frame.caption}
                onChange={(e) => handleUpdateLookbookFrame(idx, { caption: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 font-mono text-[10.5px] uppercase outline-none"
              />
              <div className="flex gap-1.5 min-w-0">
                <input
                  type="text"
                  value={frame.image}
                  onChange={(e) => handleUpdateLookbookFrame(idx, { image: e.target.value })}
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-white dark:bg-[#0B0B0C] border border-[#D8D5CD] dark:border-white/15 text-[10px] font-mono outline-none"
                />
                <label className="h-9 px-2.5 rounded-lg border border-[#D8D5CD] dark:border-white/20 bg-white dark:bg-[#0B0B0C] inline-flex items-center justify-center cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      void handleImageUpload(e.target.files?.[0], (url) =>
                        handleUpdateLookbookFrame(idx, { image: url })
                      )
                    }
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
