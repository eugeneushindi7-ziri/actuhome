"use client";

import React, { useState } from "react";
import { ChevronLeft, ChevronRight, Film, ImagePlus, Loader2, Star, Trash2, Upload, X } from "lucide-react";
import { useActuHome, type PropertyDetailsInput } from "@/context/ActuHomeContext";
import { compressImageFile } from "@/lib/image-compression";
import { dataUrlToBlob, imageBlobToFile, uploadMediaFile } from "@/lib/media-upload";
import { DRC_CITIES, DRC_CURRENCIES } from "@/lib/rdc";
import { PricePeriod, Property, PropertyType, TransactionType } from "@/types/actuhome";

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10";
const labelClass = "mb-1 block text-xs font-bold text-[#475569]";
const MAX_IMAGES = 10;
const MAX_VIDEO_MB = 100;

export function EditPropertyModal({ property, onClose }: { property: Property; onClose: () => void }) {
  const { updatePropertyDetails, showToast, currentUser } = useActuHome();
  const [title, setTitle] = useState(property.title);
  const [description, setDescription] = useState(property.description);
  const [transactionType, setTransactionType] = useState<TransactionType>(property.transactionType);
  const [propertyType, setPropertyType] = useState<PropertyType>(property.propertyType);
  const [price, setPrice] = useState(String(property.price));
  const [currency, setCurrency] = useState(property.currency);
  const [pricePeriod, setPricePeriod] = useState<PricePeriod>(property.pricePeriod);
  const [surfaceM2, setSurfaceM2] = useState(String(property.surfaceM2));
  const [rooms, setRooms] = useState(String(property.rooms));
  const [bedrooms, setBedrooms] = useState(String(property.bedrooms));
  const [bathrooms, setBathrooms] = useState(String(property.bathrooms));
  const [city, setCity] = useState(property.city);
  const [neighborhood, setNeighborhood] = useState(property.neighborhood);
  const [addressHint, setAddressHint] = useState(property.addressHint ?? "");
  const [features, setFeatures] = useState(property.features.join(", "));
  const [images, setImages] = useState<string[]>(property.images);
  const [busy, setBusy] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [videoUrl, setVideoUrl] = useState(property.videoUrl ?? "");
  const [videoProgress, setVideoProgress] = useState<number | null>(null);

  const cityOptions = DRC_CITIES.some((item) => item.name === city)
    ? DRC_CITIES
    : [{ name: city, latitude: property.latitude, longitude: property.longitude }, ...DRC_CITIES];

  const addImages = async (files: FileList | null) => {
    if (!files?.length) return;
    setCompressing(true);
    try {
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, MAX_IMAGES - images.length)) {
        if (!file.type.startsWith("image/")) continue;
        const { dataUrl } = await compressImageFile(file);
        let url = dataUrl;
        if (currentUser) {
          try {
            const blob = await dataUrlToBlob(dataUrl);
            url = await uploadMediaFile(imageBlobToFile(blob, "photo"), currentUser.id, "properties");
          } catch {
            // Connexion faible : la photo compressée part avec la modification.
          }
        }
        added.push(url);
      }
      setImages((prev) => [...prev, ...added].slice(0, MAX_IMAGES));
    } catch {
      showToast("Impossible de traiter cette image.", "error");
    } finally {
      setCompressing(false);
    }
  };

  /** Déplace une photo ; la première est la photo de couverture. */
  const moveImage = (from: number, to: number) => {
    setImages((prev) => {
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const addVideo = async (file: File | undefined) => {
    if (!file || !currentUser) return;
    if (!file.type.startsWith("video/")) {
      showToast("Choisissez un fichier vidéo.", "warning");
      return;
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      showToast(`La vidéo dépasse ${MAX_VIDEO_MB} Mo.`, "warning");
      return;
    }
    setVideoProgress(0);
    try {
      const url = await uploadMediaFile(file, currentUser.id, "videos", (p) => setVideoProgress(p));
      setVideoUrl(url);
    } catch {
      showToast("Envoi de la vidéo interrompu. Réessayez.", "error");
    } finally {
      setVideoProgress(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cityChanged = city !== property.city;
    const cityCoords = DRC_CITIES.find((item) => item.name === city);
    const details: PropertyDetailsInput = {
      title: title.trim(),
      description: description.trim(),
      transactionType,
      propertyType,
      price: Number(price),
      currency,
      pricePeriod,
      surfaceM2: Math.max(0, Math.round(Number(surfaceM2) || 0)),
      rooms: Math.max(1, Math.round(Number(rooms) || 1)),
      bedrooms: Math.max(0, Math.round(Number(bedrooms) || 0)),
      bathrooms: Math.max(0, Math.round(Number(bathrooms) || 0)),
      city,
      neighborhood: neighborhood.trim(),
      ...(addressHint.trim() ? { addressHint: addressHint.trim() } : {}),
      latitude: cityChanged && cityCoords ? cityCoords.latitude : property.latitude,
      longitude: cityChanged && cityCoords ? cityCoords.longitude : property.longitude,
      images,
      ...(videoUrl ? { videoUrl } : {}),
      ...(property.reelCaption ? { reelCaption: property.reelCaption } : {}),
      features: features
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20),
    };
    if (!details.title) {
      showToast("Le titre est obligatoire.", "warning");
      return;
    }
    if (videoProgress !== null) {
      showToast("Patientez la fin de l’envoi de la vidéo.", "info");
      return;
    }
    if (!Number.isFinite(details.price) || details.price <= 0) {
      showToast("Indiquez un prix valide.", "warning");
      return;
    }
    setBusy(true);
    const ok = await updatePropertyDetails(property.id, details);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="edit-property-title">
      <form
        onSubmit={submit}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 id="edit-property-title" className="text-base font-extrabold text-[#0F172A]">Modifier l&apos;annonce</h2>
            <p className="text-xs text-[#64748B]">Réf. #{property.refCode}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-2 text-[#64748B] hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-4 overflow-y-auto px-5 py-4">
          <div>
            <span className={labelClass}>Photos ({images.length}/{MAX_IMAGES})</span>
            <p className="mb-2 text-[11px] text-[#64748B]">
              La première photo sert de couverture. Utilisez ★ pour la choisir et les flèches pour réordonner.
            </p>
            <div className="flex flex-wrap gap-2">
              {images.map((image, index) => (
                <div key={`${image.slice(0, 40)}-${index}`} className="group relative h-20 w-24 overflow-hidden rounded-xl bg-slate-100 ring-offset-2 transition-shadow hover:ring-2 hover:ring-[#1E3A5F]/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src={image} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
                  {index === 0 && (
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[9px] font-bold text-white">Couverture</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}
                    aria-label={`Retirer la photo ${index + 1}`}
                    className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-rose-700 shadow"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  {images.length > 1 && (
                    <div className="absolute inset-x-1 bottom-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => moveImage(index, index - 1)}
                        disabled={index === 0}
                        aria-label={`Avancer la photo ${index + 1}`}
                        className="rounded-full bg-white/90 p-0.5 text-[#1E3A5F] shadow disabled:invisible"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      {index > 0 && (
                        <button
                          type="button"
                          onClick={() => moveImage(index, 0)}
                          aria-label={`Utiliser la photo ${index + 1} en couverture`}
                          title="Photo de couverture"
                          className="rounded-full bg-white/90 p-0.5 text-[#C5A059] shadow"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => moveImage(index, index + 1)}
                        disabled={index === images.length - 1}
                        aria-label={`Reculer la photo ${index + 1}`}
                        className="rounded-full bg-white/90 p-0.5 text-[#1E3A5F] shadow disabled:invisible"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {images.length < MAX_IMAGES && (
                <label className="flex h-20 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-[10px] font-bold text-[#64748B] hover:border-[#1E3A5F]/40">
                  {compressing ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                  Ajouter
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      void addImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          <div>
            <span className={labelClass}>Vidéo de visite (facultatif)</span>
            {videoProgress !== null ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-[#475569]">
                <Loader2 className="h-4 w-4 animate-spin text-[#1E3A5F]" />
                Envoi de la vidéo… {videoProgress}%
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-[#1E3A5F] transition-[width]" style={{ width: `${videoProgress}%` }} />
                </div>
              </div>
            ) : videoUrl ? (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
                <video src={videoUrl} muted playsInline preload="metadata" className="h-16 w-24 rounded-lg bg-slate-900 object-cover" />
                <div className="flex flex-1 flex-wrap gap-2">
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-bold text-[#1E3A5F]">
                    <Upload className="h-3.5 w-3.5" /> Remplacer
                    <input type="file" accept="video/*" className="sr-only" onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                  <button type="button" onClick={() => setVideoUrl("")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-bold text-rose-700">
                    <Trash2 className="h-3.5 w-3.5" /> Retirer
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex h-16 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 text-xs font-bold text-[#64748B] hover:border-[#1E3A5F]/40">
                <Film className="h-4 w-4" /> Ajouter une vidéo depuis le téléphone
                <input type="file" accept="video/*" className="sr-only" onChange={(e) => { void addVideo(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            )}
          </div>

          <label>
            <span className={labelClass}>Titre</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required className={inputClass} />
          </label>
          <label>
            <span className={labelClass}>Description</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={5000}
              rows={4}
              className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelClass}>Transaction</span>
              <select value={transactionType} onChange={(e) => setTransactionType(e.target.value as TransactionType)} className={inputClass}>
                <option value="vente">Vente</option>
                <option value="location">Location</option>
                <option value="colocation">Colocation</option>
                <option value="terrain">Terrain</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>Type de bien</span>
              <select value={propertyType} onChange={(e) => setPropertyType(e.target.value as PropertyType)} className={inputClass}>
                <option value="maison">Maison / Villa</option>
                <option value="appartement">Appartement</option>
                <option value="studio">Studio</option>
                <option value="bureau">Bureau</option>
                <option value="terrain">Terrain</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className={labelClass}>Prix</span>
              <input type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} required className={inputClass} />
            </label>
            <label>
              <span className={labelClass}>Devise</span>
              <select value={currency} onChange={(e) => setCurrency(e.target.value as typeof currency)} className={inputClass}>
                {DRC_CURRENCIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelClass}>Période</span>
              <select value={pricePeriod} onChange={(e) => setPricePeriod(e.target.value as PricePeriod)} className={inputClass}>
                <option value="total">Prix total</option>
                <option value="mois">Par mois</option>
                <option value="jour">Par jour</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label>
              <span className={labelClass}>Surface (m²)</span>
              <input type="number" min={0} value={surfaceM2 === "0" ? "" : surfaceM2} onChange={(e) => setSurfaceM2(e.target.value)} placeholder="Facultatif" className={inputClass} />
            </label>
            <label>
              <span className={labelClass}>Pièces</span>
              <input type="number" min={1} value={rooms} onChange={(e) => setRooms(e.target.value)} className={inputClass} />
            </label>
            <label>
              <span className={labelClass}>Chambres</span>
              <input type="number" min={0} value={bedrooms} onChange={(e) => setBedrooms(e.target.value)} className={inputClass} />
            </label>
            <label>
              <span className={labelClass}>Salles de bains</span>
              <input type="number" min={0} value={bathrooms} onChange={(e) => setBathrooms(e.target.value)} className={inputClass} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={labelClass}>Ville</span>
              <select value={city} onChange={(e) => setCity(e.target.value)} className={inputClass}>
                {cityOptions.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelClass}>Quartier (facultatif)</span>
              <input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} maxLength={120} className={inputClass} />
            </label>
          </div>
          <label>
            <span className={labelClass}>Repère / adresse indicative (facultatif)</span>
            <input value={addressHint} onChange={(e) => setAddressHint(e.target.value)} maxLength={200} className={inputClass} />
          </label>
          <label>
            <span className={labelClass}>Équipements (séparés par des virgules)</span>
            <input value={features} onChange={(e) => setFeatures(e.target.value)} placeholder="Groupe électrogène, Parking, Forage" className={inputClass} />
          </label>
          {city !== property.city && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
              La ville a changé : la position sur la carte sera replacée au centre de {city}.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">
          <button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm font-semibold text-[#64748B] hover:bg-slate-50">
            Annuler
          </button>
          <button
            type="submit"
            disabled={busy || compressing}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
