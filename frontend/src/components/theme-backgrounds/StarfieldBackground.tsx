import { useMemo } from 'react'
import type { ThemeBackgroundEffect } from '@/styles/themes'
import styles from './Background.module.css'

type StarfieldConfig = Extract<ThemeBackgroundEffect, { type: 'starfield' }>

// 三条圆头短线集合替代逐星 DOM。固定种子保证服务端与客户端一致。
function starTile(color: string, density = 0.8) {
  let seed = 1337
  const random = () => {
    seed = (seed * 48271) % 2147483647
    return Math.round(seed / 2147483647 * 496)
  }
  const groups = ['', '', '']
  for (let i = 0; i < Math.round(density * 112); i++) {
    groups[i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0] += `M${random()} ${random()}h.1`
  }
  const stars = groups.map((d, i) =>
    `<path d="${d}" stroke-width="${[1.6, 2.5, 3.9][i]}" opacity="${[0.62, 0.85, 1][i]}"/>`
  ).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="496" height="496" viewBox="0 0 496 496" stroke="${color}" stroke-linecap="round">${stars}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export default function StarfieldBackground({ config }: { config: StarfieldConfig }) {
  const { starColor, density, glowColor } = config
  const texture = useMemo(() => starTile(starColor, density), [starColor, density])
  return (
    <>
      <div className={styles.plane} style={{
        background: `radial-gradient(ellipse 60% 65% at 5% 12%, ${glowColor}, transparent 80%),
                     radial-gradient(ellipse 65% 60% at 100% 95%, ${glowColor}, transparent 85%)`
      }} />
      <div className={styles.stars} style={{ backgroundImage: texture }} />
      <div className={styles.beacons} />
      <div className={styles.meteor} style={{ background: `linear-gradient(90deg, transparent, ${starColor})` }} />
    </>
  )
}
