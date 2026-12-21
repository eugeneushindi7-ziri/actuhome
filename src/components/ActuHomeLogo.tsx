import Image from "next/image";

/** Proportions du logo complet (symbole + « actuhome ») : viewBox 454.7 × 100. */
const LOGO_RATIO = 454.7 / 100;

interface ActuHomeLogoProps {
  /** Fond sombre : version au texte blanc. */
  inverse?: boolean;
  /** Hauteur du logo en pixels. */
  size?: number;
  subtitle?: string;
  /** Classes de taille responsive (ex. "h-8 sm:h-9 w-auto"), prioritaires sur `size`. */
  className?: string;
  /** Visibilité du sous-titre (par défaut : masqué sur mobile). */
  subtitleClassName?: string;
}

export function ActuHomeLogo({
  inverse = false,
  size = 36,
  subtitle,
  className,
  subtitleClassName = "hidden sm:inline",
}: ActuHomeLogoProps) {
  return (
    <span className="inline-flex shrink-0 flex-col items-start leading-none">
      <Image
        src={inverse ? "/actuhome-logo-fond-sombre.svg" : "/actuhome-logo.svg"}
        alt="ActuHome"
        width={Math.round(size * LOGO_RATIO)}
        height={size}
        priority
        unoptimized
        className={className ?? "w-auto shrink-0"}
        style={className ? undefined : { height: size }}
      />
      {subtitle && (
        <span
          className={`-mt-0.5 pl-[0.35rem] text-[10px] font-medium ${subtitleClassName} ${
            inverse ? "text-blue-100/75" : "text-[#64748B]"
          }`}
        >
          {subtitle}
        </span>
      )}
    </span>
  );
}
