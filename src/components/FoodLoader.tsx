export default function FoodLoader() {
  return (
    <span className="food-loader" aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <path className="food-loader__steam" d="M16 19c-3-3 3-4 0-8" />
        <path className="food-loader__steam food-loader__steam--middle" d="M24 18c-3-3 3-4 0-8" />
        <path className="food-loader__steam food-loader__steam--right" d="M32 19c-3-3 3-4 0-8" />
        <g className="food-loader__plate">
          <ellipse cx="24" cy="31" rx="18" ry="10" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <ellipse cx="24" cy="31" rx="11" ry="5.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M15 31c2.5 3 15.5 3 18 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path className="food-loader__herb" d="M24 29c-2-4 1-7 5-7-.2 3.3-1.6 5.7-5 7Zm0 0c-2-3-4-3.5-6-2 1.2 2 3 2.7 6 2Z" />
        </g>
      </svg>
    </span>
  )
}
