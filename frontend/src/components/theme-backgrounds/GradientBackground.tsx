import type { ThemeBackgroundEffect } from '@/styles/themes'
import styles from './Background.module.css'

type GradientConfig = Extract<ThemeBackgroundEffect, { type: 'gradient' }>

export default function GradientBackground({ config }: { config: GradientConfig }) {
  const { colors: [first, base, last], angle = 132 } = config
  return (
    <>
      <div className={styles.plane} style={{ background: `linear-gradient(${angle}deg, ${first}, ${base} 42%, ${base} 58%, ${last})` }} />
      <div className={styles.silk} style={{
        background: `linear-gradient(${angle - 14}deg, transparent 12%, ${last} 28%, ${base} 34%, transparent 46%,
          transparent 54%, ${first} 69%, ${base} 74%, transparent 89%)`
      }} />
    </>
  )
}
