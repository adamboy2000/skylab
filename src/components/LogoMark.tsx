type Props = {
  className?: string;
};

export function LogoMark({ className }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 16H0V24H8V16Z" />
      <path d="M23.9992 16H15.9992V24H23.9992V16Z" />
      <path d="M24 7.99997V0H0V7.99997H8L8 16L16 15.9999V7.99997H24Z" />
    </svg>
  );
}
