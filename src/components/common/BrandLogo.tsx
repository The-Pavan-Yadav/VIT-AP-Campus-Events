interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  rounded?: string;
  className?: string;
}

export const BRAND_LOGO_SRC = '/assets/brand-logo-v2.jpg';

export function BrandLogo({ size = 'sm', rounded = 'rounded', className = '' }: BrandLogoProps) {
  const sizeClass =
    size === 'lg' ? 'w-10 h-10 rounded-lg' : size === 'md' ? 'w-7 h-7' : 'w-6 h-6';

  return (
    <img
      src={BRAND_LOGO_SRC}
      alt="VIT AP Campus Events"
      width={512}
      height={512}
      decoding="async"
      className={`${sizeClass} aspect-square shrink-0 ${rounded} object-contain bg-[#F8F7F4] border border-black/10 dark:border-white/15 ${className}`}
    />
  );
}
