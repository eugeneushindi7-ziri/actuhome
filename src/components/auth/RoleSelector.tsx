import { Building2, Home } from "lucide-react";

interface RoleSelectorProps {
  value: "client" | "seller";
  onChange: (value: "client" | "seller") => void;
}

export function RoleSelector({ value, onChange }: RoleSelectorProps) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold text-[#0F172A]">
        Comment souhaitez-vous utiliser ActuHome ?
      </legend>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          aria-pressed={value === "client"}
          onClick={() => onChange("client")}
          className={`min-h-[88px] rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 ${
            value === "client"
              ? "border-[#1E3A5F] bg-[#1E3A5F]/5"
              : "border-[#E2E8F0] hover:border-[#1E3A5F]/50"
          }`}
        >
          <Home className="mb-2 h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
          <span className="block text-xs font-bold text-[#0F172A] sm:text-sm">
            Je cherche un bien
          </span>
          <span className="mt-1 block text-[11px] text-[#64748B]">
            Acheteur ou locataire
          </span>
        </button>
        <button
          type="button"
          aria-pressed={value === "seller"}
          onClick={() => onChange("seller")}
          className={`min-h-[88px] rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 ${
            value === "seller"
              ? "border-[#1E3A5F] bg-[#1E3A5F]/5"
              : "border-[#E2E8F0] hover:border-[#1E3A5F]/50"
          }`}
        >
          <Building2 className="mb-2 h-5 w-5 text-[#1E3A5F]" aria-hidden="true" />
          <span className="block text-xs font-bold text-[#0F172A] sm:text-sm">
            Je publie des biens
          </span>
          <span className="mt-1 block text-[11px] text-[#64748B]">
            Vendeur ou agence
          </span>
        </button>
      </div>
    </fieldset>
  );
}
