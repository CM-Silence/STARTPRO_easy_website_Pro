import type { CSSProperties } from 'react'
import type { ThemeBackgroundEffect } from '@/styles/themes'
import styles from './Background.module.css'

type GridConfig = Extract<ThemeBackgroundEffect, { type: 'grid' }>

export default function GridBackground({ config }: { config: GridConfig }) {
  const { lineColor, glowColor, size } = config
  return (
    <div className={styles.circuit} style={{
      '--pitch': `${size}px`,
      '--trace': lineColor,
      background: `radial-gradient(ellipse 65% 52% at 0 0, ${glowColor}, transparent),
                   radial-gradient(ellipse 56% 56% at 100% 100%, ${glowColor}, transparent)`
    } as CSSProperties}>
      <div className={styles.grid} />
      <div className={styles.pulse} />
      <div className={styles.pulse} />
    </div>
  )
}
