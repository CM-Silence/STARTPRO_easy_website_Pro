import type { ThemeBackgroundEffect } from '@/styles/themes'
import styles from './Background.module.css'

type MeshConfig = Extract<ThemeBackgroundEffect, { type: 'mesh' }>

export default function MeshBackground({ config }: { config: MeshConfig }) {
  return (
    <>
      {config.colors.map((color, i) => (
        <div key={i} className={styles.bloom} style={{
          background: `radial-gradient(ellipse closest-side, ${color}, transparent)`
        }} />
      ))}
    </>
  )
}
