import type { ThemeBackgroundEffect } from '@/styles/themes'
import styles from './Background.module.css'

type PatternConfig = Extract<ThemeBackgroundEffect, { type: 'pattern' }>

// 同一束曲线逐条错开控制点，形成疏密相间的线带。两侧反向移动，阅读区保持留白。
const contours = Array.from({ length: 28 }, (_, i) => {
  const x = i * 13
  return `M${x - 170} -10 C${x + 250} ${240 + 5 * i} ${x - 380} ${470 - 7 * i} ${x + 10} 820`
}).join('')

export default function PatternBackground({ config }: { config: PatternConfig }) {
  const { patternColor, secondaryColor } = config
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 800" preserveAspectRatio="none"><path d="${contours}" fill="none" vector-effect="non-scaling-stroke" stroke="${patternColor}"/></svg>`
  const texture = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
  return (
    <>
      <div className={styles.plane} style={{ background: `linear-gradient(110deg, ${secondaryColor}, transparent 36%, transparent 64%, ${secondaryColor})` }} />
      <div className={styles.wave} style={{ backgroundImage: texture }} />
      <div className={styles.wave} style={{ backgroundImage: texture }} />
    </>
  )
}
