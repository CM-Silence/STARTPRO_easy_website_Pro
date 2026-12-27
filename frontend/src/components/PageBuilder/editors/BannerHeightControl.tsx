import { MAX_BANNER_HEIGHT, MIN_BANNER_HEIGHT, resolveBannerHeight } from '@/lib/bannerHeight'

export function BannerHeightControl({ value, onChange }: { value: unknown; onChange: (height: number) => void }) {
  const height = resolveBannerHeight(value)

  return (
    <div className="mt-3">
      <label htmlFor="banner-height" className="block mb-1 text-sm font-medium text-theme-text">
        轮播高度（px）
      </label>
      <div className="flex items-center gap-3">
        <input
          type="range"
          aria-label="拖动调整轮播高度"
          aria-valuetext={`${height} px`}
          min={MIN_BANNER_HEIGHT}
          max={MAX_BANNER_HEIGHT}
          value={height}
          onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
          className="flex-1 min-w-0 accent-theme-accent cursor-pointer"
        />
        <input
          key={height}
          id="banner-height"
          type="number"
          min={MIN_BANNER_HEIGHT}
          max={MAX_BANNER_HEIGHT}
          defaultValue={height}
          onBlur={(e) => {
            const input = e.currentTarget
            const next = input.value === '' ? height : resolveBannerHeight(input.valueAsNumber)
            input.value = String(next)
            if (next !== height) onChange(next)
          }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="w-20 rounded-lg px-2 py-1 theme-input"
        />
      </div>
    </div>
  )
}
