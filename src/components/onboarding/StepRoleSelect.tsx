"use client";

import { motion } from "framer-motion";
import { OnboardingRole } from "@/types/onboarding";

interface StepRoleSelectProps {
  role: OnboardingRole | null;
  onSelect: (role: OnboardingRole) => void;
}

const roles: {
  id: OnboardingRole;
  title: string;
  description: string;
  icon: string;
}[] = [
  {
    id: "client",
    title: "Client en recherche",
    description: "Je souhaite acheter ou louer un bien immobilier.",
    icon: "⌕",
  },
  {
    id: "seller",
    title: "Propriétaire / vendeur",
    description: "Je publie mes biens en tant que particulier.",
    icon: "⌂",
  },
  {
    id: "agency",
    title: "Agence / promoteur",
    description: "Je représente une agence immobilière ou un promoteur.",
    icon: "▦",
  },
];

export function StepRoleSelect({ role, onSelect }: StepRoleSelectProps) {
  return (
    <section aria-labelledby="role-title">
      <div className="mb-7">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
          Bienvenue sur ActuHome
        </p>
        <h1
          id="role-title"
          className="font-[family-name:var(--font-heading)] text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl"
        >
          Quel est votre profil ?
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[#64748B] sm:text-base">
          Nous adaptons votre espace à votre projet. Vous pourrez modifier ces
          informations plus tard.
        </p>
      </div>
      <div className="grid gap-3">
        {roles.map((item) => {
          const selected = role === item.id;
          return (
            <motion.button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.985 }}
              transition={{ duration: 0.18 }}
              aria-pressed={selected}
              className={`group flex min-h-[92px] w-full items-center gap-4 rounded-2xl border bg-white p-4 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 sm:p-5 ${
                selected
                  ? "border-[#1E3A5F] shadow-[0_8px_24px_rgba(30,58,95,0.12)]"
                  : "border-[#E2E8F0] hover:border-[#1E3A5F]/60"
              }`}
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${
                  selected
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-[#F1F5F9] text-[#1E3A5F]"
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-[#0F172A]">
                  {item.title}
                </span>
                <span className="mt-1 block text-sm leading-5 text-[#64748B]">
                  {item.description}
                </span>
              </span>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                  selected
                    ? "border-[#1E3A5F] bg-[#1E3A5F] text-white"
                    : "border-slate-300 text-transparent"
                }`}
                aria-hidden="true"
              >
                {selected && (
                  <motion.svg
                    viewBox="0 0 20 20"
                    className="h-4 w-4"
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 350, damping: 20 }}
                  >
                    <path
                      d="m4 10 4 4 8-8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </motion.svg>
                )}
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
}
