const DEFAULT_COMPONENT_WIDTH = 90
const MIN_COMPONENT_WIDTH = 30
const MAX_COMPONENT_WIDTH = 100

function componentWidthPercent(props) {
  const value = props?.componentWidthPercent
  const percent = typeof value === 'string' && value.trim() ? Number(value) : value
  if (props?.widthOption === 'standard' || !Number.isFinite(percent)) return DEFAULT_COMPONENT_WIDTH
  return Math.min(MAX_COMPONENT_WIDTH, Math.max(MIN_COMPONENT_WIDTH, Math.round(percent)))
}

module.exports = { componentWidthPercent, MIN_COMPONENT_WIDTH, MAX_COMPONENT_WIDTH }
