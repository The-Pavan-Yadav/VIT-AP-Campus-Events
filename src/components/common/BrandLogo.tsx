import { useTheme } from '../../context/ThemeContext';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  rounded?: string;
  className?: string;
}

export function BrandLogo({ size = 'sm', rounded = 'rounded', className = '' }: BrandLogoProps) {
  const { theme } = useTheme();
  const sizeClass =
    size === 'lg' ? 'w-10 h-10 rounded-lg' : size === 'md' ? 'w-7 h-7' : 'w-6 h-6';

  const src = theme === 'dark' ? '/assets/logo-dark.png' : '/assets/logo-light.png';

  return (
    <img
      src={src}
      alt="VIT AP Campus Events"
      className={`${sizeClass} aspect-square shrink-0 ${rounded} object-cover ${className}`}
    />
  );
}
