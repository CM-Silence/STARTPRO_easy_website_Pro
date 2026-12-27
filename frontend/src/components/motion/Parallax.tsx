import React from 'react'
import styles from './Parallax.module.css'

interface ParallaxProps {
  speed?: number
  className?: string
  style?: React.CSSProperties
  children: React.ReactNode
}

// Keep the offset within the space between two adjacent blocks.
export function parallaxProps({ speed = 0.25, className = '', style }: Omit<ParallaxProps, 'children'>) {
  if (!speed) return { className, style }
  return {
    className: `${styles.parallax} ${className}`,
    style: { ...style, '--parallax-offset': `${Math.max(-14, Math.min(14, speed * 48))}px` } as React.CSSProperties
  }
}

export function Parallax({ children, ...props }: ParallaxProps) {
  return <div {...parallaxProps(props)}>{children}</div>
}

export default Parallax
