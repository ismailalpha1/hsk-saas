import Image from "next/image";
import Link from "next/link";

type BrandIconProps = {
  className?: string;
};

export function BrandIcon({ className = "" }: BrandIconProps) {
  return (
    <span className={`brand-icon-assets ${className}`} aria-hidden="true">
      <Image
        className="brand-asset brand-asset-light"
        src="/assets/icons/xuevia-icon-light.svg"
        alt=""
        width={512}
        height={512}
      />
      <Image
        className="brand-asset brand-asset-dark"
        src="/assets/icons/xuevia-icon-dark.svg"
        alt=""
        width={512}
        height={512}
      />
    </span>
  );
}

type BrandLogoProps = {
  href: string;
  label: string;
  variant?: "horizontal" | "icon";
};

export function BrandLogo({ href, label, variant = "horizontal" }: BrandLogoProps) {
  if (variant === "icon") {
    return (
      <Link href={href} className="logo brand-logo-icon" aria-label={label}>
        <BrandIcon />
        <span>Xuevia</span>
      </Link>
    );
  }

  return (
    <Link href={href} className="brand-logo-horizontal" aria-label={label}>
      <span className="brand-logo-assets" aria-hidden="true">
        <Image
          className="brand-asset brand-asset-light"
          src="/assets/logos/xuevia-horizontal-light.svg"
          alt=""
          width={1100}
          height={330}
          priority
        />
        <span className="brand-logo-dark-content">
          <Image
            src="/assets/icons/xuevia-icon-dark.svg"
            alt=""
            width={512}
            height={512}
            priority
          />
          <span>Xuevia</span>
        </span>
      </span>
    </Link>
  );
}
