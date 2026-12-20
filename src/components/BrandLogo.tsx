export function BrandLogo({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dimensions =
    size === 'sm'
      ? 'w-9 h-9 rounded-[11px]'
      : size === 'lg'
        ? 'w-12 h-12 rounded-[14px]'
        : 'w-10 h-10 rounded-[12px]';

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#111113] text-white shrink-0 shadow-xs ring-1 ring-black/10 ${dimensions} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        className={size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-7 h-7' : 'w-6 h-6'}
        fill="none"
      >
        <path
          d="M5 17h4.2l2.1-5.8L14.5 21l2.8-6.6 1.9 2.6h3.8"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="26.5" cy="17" r="1.75" fill="currentColor" />
      </svg>
    </span>
  );
}
