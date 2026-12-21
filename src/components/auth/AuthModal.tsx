"use client";

import React from "react";
import { X } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { AuthExperience } from "./AuthExperience";

export function AuthModal() {
  const { authModalOpen, authModalTab, closeAuthModal } = useActuHome();

  if (!authModalOpen) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Connexion et création de compte ActuHome"
    >
      <div className="relative bg-white rounded-3xl max-w-md w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
        <button
          type="button"
          onClick={closeAuthModal}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-[#64748B] flex items-center justify-center cursor-pointer z-10"
          aria-label="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-5 sm:p-7">
          <AuthExperience
            defaultView={authModalTab}
            onSuccess={closeAuthModal}
          />
        </div>
      </div>
    </div>
  );
}
