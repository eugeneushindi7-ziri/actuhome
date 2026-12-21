"use client";

import React, { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { compressImageFile } from "@/lib/image-compression";
import { dataUrlToBlob, imageBlobToFile, uploadMediaFile } from "@/lib/media-upload";

type Target = "avatar" | "cover";

/**
 * Bannière de profil : photo de couverture et photo de profil modifiables
 * (envoi direct depuis le téléphone, compression automatique, retrait possible).
 */
export function ProfileMediaHeader({
  coverUrl,
  avatarUrl,
  name,
  editable = true,
  children,
}: {
  coverUrl?: string;
  avatarUrl?: string;
  name: string;
  editable?: boolean;
  children?: React.ReactNode;
}) {
  const { currentUser, updateProfileMedia, showToast } = useActuHome();
  const [busy, setBusy] = useState<{ target: Target; progress: number } | null>(null);
  const [menu, setMenu] = useState<Target | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  const hasCustomAvatar = Boolean(avatarUrl && !avatarUrl.includes("ui-avatars.com"));

  const pick = (target: Target) => {
    setMenu(null);
    (target === "cover" ? coverInput : avatarInput).current?.click();
  };

  const handleFile = async (target: Target, file: File | undefined) => {
    if (!file || !currentUser) return;
    if (!file.type.startsWith("image/")) {
      showToast("Choisissez une image (JPEG, PNG ou WebP).", "warning");
      return;
    }
    setBusy({ target, progress: 0 });
    try {
      const { dataUrl } = await compressImageFile(
        file,
        target === "cover"
          ? { maxWidth: 1600, maxHeight: 900, quality: 0.8 }
          : { maxWidth: 512, maxHeight: 512, quality: 0.85 }
      );
      let url = dataUrl;
      try {
        const blob = await dataUrlToBlob(dataUrl);
        url = await uploadMediaFile(
          imageBlobToFile(blob, target),
          currentUser.id,
          "profiles",
          (progress) => setBusy({ target, progress })
        );
      } catch {
        // Connexion instable : l'image compressée est envoyée directement au serveur.
      }
      await updateProfileMedia(target, url);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Impossible d’enregistrer la photo.", "error");
    } finally {
      setBusy(null);
    }
  };

  const remove = async (target: Target) => {
    setMenu(null);
    setBusy({ target, progress: 100 });
    try {
      await updateProfileMedia(target, null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Action impossible.", "error");
    } finally {
      setBusy(null);
    }
  };

  const Menu = ({ target, canRemove }: { target: Target; canRemove: boolean }) =>
    menu === target ? (
      <div
        role="menu"
        className="absolute z-30 mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl animate-scale-in"
        style={target === "cover" ? { right: 12, top: 44 } : { left: 0, top: "100%" }}
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => pick(target)}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-[#0F172A] hover:bg-slate-50"
        >
          <ImagePlus className="h-4 w-4 text-[#1E3A5F]" />
          {target === "cover" ? "Changer la couverture" : "Changer la photo"}
        </button>
        {canRemove && (
          <button
            type="button"
            role="menuitem"
            onClick={() => void remove(target)}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" /> Retirer
          </button>
        )}
      </div>
    ) : null;

  return (
    <div className="relative">
      {/* Couverture */}
      <div className="relative h-32 sm:h-44 overflow-hidden rounded-t-3xl bg-[#0F1E3A]">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img loading="lazy" src={coverUrl} alt="" className="h-full w-full object-cover animate-fade-in" decoding="async" />
        ) : (
          <>
          </>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
        {busy?.target === "cover" && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/40 text-sm font-bold text-white">
            <Loader2 className="h-5 w-5 animate-spin" /> {busy.progress}%
          </div>
        )}
        {editable && (
          <button
            type="button"
            onClick={() => setMenu(menu === "cover" ? null : "cover")}
            disabled={Boolean(busy)}
            className="absolute right-3 top-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/90 px-3 text-xs font-bold text-[#0F172A] shadow backdrop-blur hover:bg-white cursor-pointer disabled:opacity-60"
          >
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline">{coverUrl ? "Modifier la couverture" : "Ajouter une couverture"}</span>
          </button>
        )}
      </div>
      {editable && <Menu target="cover" canRemove={Boolean(coverUrl)} />}

      {/* Photo de profil + contenu */}
      <div className="relative px-4 pb-5 sm:px-6">
        <div className="-mt-12 sm:-mt-14 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 items-end gap-4">
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                loading="lazy"
                decoding="async"
                src={avatarUrl}
                alt={name}
                className="h-24 w-24 sm:h-28 sm:w-28 rounded-3xl border-4 border-white bg-slate-100 object-cover shadow-lg"
              />
              {busy?.target === "avatar" && (
                <div className="absolute inset-1 flex items-center justify-center rounded-[20px] bg-black/45 text-xs font-bold text-white">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}
              {editable && (
                <>
                  <button
                    type="button"
                    aria-label="Modifier la photo de profil"
                    onClick={() => setMenu(menu === "avatar" ? null : "avatar")}
                    disabled={Boolean(busy)}
                    className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#1E3A5F] text-white shadow-md hover:bg-[#162C49] cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                  <Menu target="avatar" canRemove={hasCustomAvatar} />
                </>
              )}
            </div>
          </div>
        </div>
        {children && <div className="mt-3">{children}</div>}
      </div>

      <input
        ref={coverInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFile("cover", e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={avatarInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFile("avatar", e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {menu && <button type="button" aria-hidden="true" tabIndex={-1} onClick={() => setMenu(null)} className="fixed inset-0 z-20 cursor-default" />}
    </div>
  );
}
