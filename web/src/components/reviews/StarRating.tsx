type StarRatingProps = {
  value: number;
  onChange?: (rating: number) => void;
  disabled?: boolean;
  label?: string;
};

export default function StarRating({ value, onChange, disabled = false, label = "Rating" }: StarRatingProps) {
  // show whole stars even for older reviews saved with fractional ratings
  const selected = Math.round(value);

  return (
    <div className="flex items-center gap-1" role={onChange ? "group" : "img"} aria-label={`${label}: ${selected} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => {
        const star = index + 1;
        const filled = star <= selected;
        const icon = (
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
            <path d="m12 2.5 2.95 6.1 6.73.98-4.86 4.74 1.15 6.7L12 17.85l-5.97 3.17 1.15-6.7-4.86-4.74 6.73-.98L12 2.5Z" />
          </svg>
        );

        return onChange ? (
          <button key={star} type="button" disabled={disabled} onClick={() => onChange(star)} aria-label={`${star} ${star === 1 ? "star" : "stars"}`} aria-pressed={value === star} className={`rounded p-0.5 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#B69AFF] disabled:opacity-50 ${filled ? "text-[#D8FF73]" : "text-[#A99ACF]"}`}>
            {icon}
          </button>
        ) : (
          <span key={star} className={filled ? "text-[#D8FF73]" : "text-[#514366]"}>{icon}</span>
        );
      })}
    </div>
  );
}
