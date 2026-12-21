"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import L from "leaflet";
import { ArrowRight, LocateFixed, Maximize2, MapPin, X } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { WhatsAppButton } from "@/components/ui/WhatsAppIcon";
import { formatCompactPrice, formatPrice } from "@/lib/whatsapp";
import { getCityCoordinates } from "@/lib/rdc";
import {
  DRC_MAP_BOUNDS,
  isCoordinateInDrc,
} from "@/lib/drc-geometry";
import { Property } from "@/types/actuhome";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

interface InteractiveMapProps {
  properties: Property[];
  heightClass?: string;
  /** Sélection contrôlée par le parent (liste synchronisée). */
  selectedId?: string | null;
  hoveredId?: string | null;
  onSelect?: (id: string | null) => void;
  onBoundsChange?: (bounds: MapBounds) => void;
  /** Masque l'aperçu flottant (quand le parent affiche sa propre fiche). */
  hidePreview?: boolean;
  rounded?: boolean;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

const CLUSTER_CELL_PX = 64;

function priceLabel(property: Property): string {
  const compact = formatCompactPrice(property.price);
  return property.currency === "CDF" ? `${compact} FC` : `${compact} $`;
}

export function InteractiveMap({
  properties,
  heightClass = "h-[460px]",
  selectedId: controlledSelectedId,
  hoveredId = null,
  onSelect,
  onBoundsChange,
  hidePreview = false,
  rounded = true,
  pickerMode = false,
  pickedCoords,
  onPickCoords,
}: InteractiveMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const lastFittedKeyRef = useRef<string>("");
  const onPickRef = useRef(onPickCoords);
  const onBoundsRef = useRef(onBoundsChange);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [viewVersion, setViewVersion] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState("");

  onPickRef.current = onPickCoords;
  onBoundsRef.current = onBoundsChange;

  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId;
  const select = useCallback(
    (id: string | null) => {
      if (onSelect) onSelect(id);
      if (controlledSelectedId === undefined) setInternalSelectedId(id);
    },
    [onSelect, controlledSelectedId]
  );

  const { getAgencyById, openWhatsAppForProperty } = useActuHome();

  const mappable = useMemo(
    () => properties.filter((p) => isCoordinateInDrc(p.latitude, p.longitude)),
    [properties]
  );
  const propertiesKey = useMemo(() => mappable.map((p) => p.id).sort().join("|"), [mappable]);

  const emitBounds = useCallback(() => {
    const map = mapRef.current;
    if (!map || !onBoundsRef.current) return;
    const b = map.getBounds();
    onBoundsRef.current({
      north: b.getNorth(),
      south: b.getSouth(),
      east: b.getEast(),
      west: b.getWest(),
    });
  }, []);

  // Initialisation unique de la carte.
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const defaultCenter = getCityCoordinates("Kinshasa");
    const initialCenter: [number, number] =
      pickedCoords && isCoordinateInDrc(pickedCoords.lat, pickedCoords.lng)
        ? [pickedCoords.lat, pickedCoords.lng]
        : [defaultCenter.lat, defaultCenter.lng];
    const map = L.map(mapContainerRef.current, {
      center: initialCenter,
      zoom: pickerMode ? 13 : 11,
      zoomControl: false,
      // La carte reste cadrée sur la RDC : impossible de partir vers un autre pays.
      minZoom: 5,
      maxBounds: L.latLngBounds(DRC_MAP_BOUNDS).pad(0.04),
      maxBoundsViscosity: 1,
    });
    L.control.zoom({ position: "topright" }).addTo(map);

    // Fond OpenStreetMap : gratuit et sans clé API. Une URL de tuiles personnalisée
    // (MapTiler, Stadia…) peut être fournie via NEXT_PUBLIC_MAP_TILE_URL.
    L.tileLayer(
      process.env.NEXT_PUBLIC_MAP_TILE_URL || "/api/tiles/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ||
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }
    ).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on("zoomend moveend", () => {
      setViewVersion((v) => v + 1);
      emitBounds();
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      if (pickerMode) {
        if (!isCoordinateInDrc(e.latlng.lat, e.latlng.lng)) return;
        onPickRef.current?.({
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        });
      }
    });

    // Leaflet calcule mal sa taille si le conteneur change après montage.
    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      userMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fitToProperties = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    if (mappable.length > 1) {
      map.fitBounds(
        mappable.map((p) => [p.latitude, p.longitude] as [number, number]),
        { padding: [48, 48], maxZoom: 14 }
      );
    } else if (mappable.length === 1) {
      map.setView([mappable[0].latitude, mappable[0].longitude], 14);
    } else {
      map.fitBounds(DRC_MAP_BOUNDS, { padding: [24, 24], maxZoom: 6 });
    }
  }, [mappable]);

  // Recadrage uniquement quand l'ensemble des biens change (filtres), jamais à la sélection.
  useEffect(() => {
    if (pickerMode || !mapRef.current) return;
    if (lastFittedKeyRef.current === propertiesKey) return;
    lastFittedKeyRef.current = propertiesKey;
    fitToProperties();
  }, [propertiesKey, pickerMode, fitToProperties]);

  // Mode placement d'un bien (page Publier).
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!pickerMode || !map || !group) return;
    group.clearLayers();
    if (!pickedCoords || !isCoordinateInDrc(pickedCoords.lat, pickedCoords.lng)) return;
    L.marker([pickedCoords.lat, pickedCoords.lng], {
      icon: L.divIcon({
        className: "actuhome-price-marker",
        html: `<div class="actuhome-pin-pill active">Position du bien</div>`,
        iconSize: [120, 30],
        iconAnchor: [60, 15],
      }),
    }).addTo(group);
    map.panTo([pickedCoords.lat, pickedCoords.lng]);
  }, [pickerMode, pickedCoords]);

  // Marqueurs et regroupements (recalculés au zoom / déplacement / sélection).
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (pickerMode || !map || !group) return;
    group.clearLayers();

    const zoom = map.getZoom();
    const cells = new Map<string, Property[]>();
    for (const property of mappable) {
      const point = map.project([property.latitude, property.longitude], zoom);
      const key =
        zoom >= 16
          ? property.id
          : `${Math.floor(point.x / CLUSTER_CELL_PX)}:${Math.floor(point.y / CLUSTER_CELL_PX)}`;
      const list = cells.get(key);
      if (list) list.push(property);
      else cells.set(key, [property]);
    }

    cells.forEach((items) => {
      const containsSelected = items.some((p) => p.id === selectedId || p.id === hoveredId);
      if (items.length === 1 || (containsSelected && items.length <= 3 && zoom >= 14)) {
        for (const property of items) {
          const isActive = property.id === selectedId || property.id === hoveredId;
          const marker = L.marker([property.latitude, property.longitude], {
            icon: L.divIcon({
              className: "actuhome-price-marker",
              html: `<div class="actuhome-pin-pill ${isActive ? "active" : ""} ${
                property.isSponsored ? "sponsored" : ""
              }">${priceLabel(property)}</div>`,
              iconSize: [80, 28],
              iconAnchor: [40, 14],
            }),
            zIndexOffset: isActive ? 1000 : property.isSponsored ? 500 : 0,
            keyboard: true,
            title: property.title,
          });
          marker.on("click", (event) => {
            L.DomEvent.stopPropagation(event);
            select(property.id);
          });
          marker.addTo(group);
        }
        return;
      }
      const lat = items.reduce((sum, p) => sum + p.latitude, 0) / items.length;
      const lng = items.reduce((sum, p) => sum + p.longitude, 0) / items.length;
      const size = items.length < 10 ? 38 : items.length < 50 ? 46 : 54;
      const cluster = L.marker([lat, lng], {
        icon: L.divIcon({
          className: "actuhome-price-marker",
          html: `<div class="actuhome-cluster ${containsSelected ? "active" : ""}" style="width:${size}px;height:${size}px">${items.length}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
        title: `${items.length} biens`,
      });
      cluster.on("click", (event) => {
        L.DomEvent.stopPropagation(event);
        map.fitBounds(
          items.map((p) => [p.latitude, p.longitude] as [number, number]),
          { padding: [64, 64], maxZoom: Math.min(zoom + 3, 17) }
        );
      });
      cluster.addTo(group);
    });
  }, [mappable, selectedId, hoveredId, pickerMode, viewVersion, select]);

  // Centre la carte sur un bien sélectionné depuis la liste, s'il est hors champ.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const property = mappable.find((p) => p.id === selectedId);
    if (!property) return;
    const latLng = L.latLng(property.latitude, property.longitude);
    if (!map.getBounds().pad(-0.15).contains(latLng)) {
      map.flyTo(latLng, Math.max(map.getZoom(), 14), { duration: 0.6 });
    }
  }, [selectedId, mappable]);

  const locateMe = () => {
    const map = mapRef.current;
    if (!map || !navigator.geolocation) {
      setLocateError("La géolocalisation n'est pas disponible sur cet appareil.");
      return;
    }
    setLocating(true);
    setLocateError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        const { latitude, longitude } = position.coords;
        if (!isCoordinateInDrc(latitude, longitude)) {
          setLocateError("Votre position est hors de la RDC.");
          return;
        }
        userMarkerRef.current?.remove();
        userMarkerRef.current = L.circleMarker([latitude, longitude], {
          radius: 8,
          color: "#FFFFFF",
          weight: 3,
          fillColor: "#1877F2",
          fillOpacity: 1,
        }).addTo(map);
        map.flyTo([latitude, longitude], 14, { duration: 0.8 });
      },
      () => {
        setLocating(false);
        setLocateError("Autorisez la localisation pour voir les biens autour de vous.");
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  };

  const selectedProperty = selectedId ? mappable.find((p) => p.id === selectedId) : undefined;
  const selectedAgency = selectedProperty ? getAgencyById(selectedProperty.agencyId) : undefined;

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden bg-slate-100 ${
        rounded ? "rounded-2xl border border-slate-200" : ""
      }`}
    >
      <div ref={mapContainerRef} className="z-0 h-full w-full" />

      {pickerMode ? (
        <div className="absolute left-3 top-3 z-[400] flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F] shadow-md backdrop-blur-sm">
          <MapPin className="h-3.5 w-3.5 text-[#25D366]" />
          Cliquez sur la carte pour placer le bien
        </div>
      ) : (
        <div className="absolute bottom-3 right-3 z-[400] flex flex-col gap-2 sm:bottom-auto sm:top-[84px]">
          <button
            type="button"
            onClick={locateMe}
            disabled={locating}
            aria-label="Afficher ma position"
            title="Ma position"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E3A5F] shadow-md hover:bg-slate-50 disabled:opacity-60"
          >
            <LocateFixed className={`h-4 w-4 ${locating ? "animate-pulse" : ""}`} />
          </button>
          {mappable.length > 0 && (
            <button
              type="button"
              onClick={fitToProperties}
              aria-label="Afficher tous les biens"
              title="Tout voir"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E3A5F] shadow-md hover:bg-slate-50"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {locateError && (
        <div
          role="status"
          className="absolute left-1/2 top-3 z-[400] -translate-x-1/2 rounded-xl bg-[#0F172A]/90 px-3 py-2 text-xs font-medium text-white shadow-lg"
        >
          {locateError}
          <button type="button" onClick={() => setLocateError("")} className="ml-2 underline">
            OK
          </button>
        </div>
      )}

      {!pickerMode && mappable.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[400] mx-auto w-fit -translate-y-1/2 rounded-2xl bg-white/95 px-4 py-3 text-center text-sm font-semibold text-[#0F172A] shadow-lg">
          Aucun bien géolocalisé ne correspond à ces filtres.
        </div>
      )}

      {!pickerMode && !hidePreview && selectedProperty && (
        <div className="absolute bottom-3 left-3 right-16 z-[400] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:right-auto sm:w-80">
          <button
            type="button"
            onClick={() => select(null)}
            className="absolute right-2 top-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
            aria-label="Fermer l'aperçu"
          >
            <X className="h-4 w-4" />
          </button>
          <Link prefetch={false} href={`/biens/${selectedProperty.id}`} className="flex gap-3 p-3">
            <img
              loading="lazy"
              decoding="async"
              src={firstPropertyImage(selectedProperty.images)}
              alt={selectedProperty.title}
              className="h-20 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
            />
            <div className="min-w-0 flex-1 pr-5">
              <div className="text-sm font-extrabold tabular-nums text-[#0F172A]">
                {formatPrice(selectedProperty.price, selectedProperty.pricePeriod, selectedProperty.currency)}
              </div>
              <div className="mt-0.5 line-clamp-2 text-xs font-bold text-[#0F172A]">
                {selectedProperty.title}
              </div>
              <div className="mt-1 truncate text-[11px] text-[#64748B]">
                {formatPlace(selectedProperty.neighborhood, selectedProperty.city)}
              </div>
              {selectedAgency && (
                <div className="mt-1 flex items-center gap-1">
                  <span className="truncate text-[11px] font-medium text-[#1E3A5F]">
                    {selectedAgency.name}
                  </span>
                  {selectedAgency.isVerified && <VerifiedBadge size="sm" />}
                </div>
              )}
            </div>
          </Link>
          <div className="flex items-center gap-2 px-3 pb-3">
            <Link prefetch={false}
              href={`/biens/${selectedProperty.id}`}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-[#1E3A5F] hover:bg-slate-50"
            >
              <span>Fiche</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <WhatsAppButton
              compact
              label="WhatsApp"
              onClick={() => openWhatsAppForProperty(selectedProperty, "map")}
              className="h-9 flex-1"
            />
          </div>
        </div>
      )}
    </div>
  );
}
