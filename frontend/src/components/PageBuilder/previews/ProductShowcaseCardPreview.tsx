import React from 'react'
import { ContentImage } from './ContentImage'
import styles from './ProductShowcaseCard.module.css'
import { motion } from 'framer-motion'
import { TemplateComponent } from '@/types/templates'
import { HoverFX } from '@/components/motion'
import { grabMotionSettings, getHoverTransition } from '@/styles/motion-presets'
import { useTranslation } from 'react-i18next'

export const ProductShowcaseCardPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { t } = useTranslation('common')
  const {
    alignment = 'center',
    cardsPerRow = 1,
    widthOption = 'full',
    backgroundColorOption = 'default',
    cards = []
  } = component.props
  const { hover, hoverDuration } = grabMotionSettings(component.props)

  const cardsData = Array.isArray(cards) && cards.length > 0
    ? cards
    : [
        {
          eyebrow: '新品',
          title: 'AirPods Pro 3',
          subtitle: 'The world’s best in-ear Active Noise Cancellation.',
          badgeText: '更强的低噪、空间音频与更长续航。',
          image: 'https://dummyimage.com/1200x800/edf2f7/0f172a&text=Product',
          primaryButtonText: '了解更多',
          primaryButtonLink: '#',
          secondaryButtonText: '购买',
          secondaryButtonLink: '#'
        }
      ]

  // 配置值为每行上限。现有双机/单机款式不足一行时，依然居中且没有空列。
  const columns = Math.max(1, Math.min(6, Math.floor(Number(cardsPerRow) || 1), cardsData.length))
  const imageSizes = columns === 1 ? 'calc(100vw - 4rem)'
    : `(min-width: 1280px) ${Math.ceil(100 / columns)}vw, (min-width: 1024px) ${Math.ceil(100 / Math.min(3, columns))}vw, (min-width: 768px) 50vw, calc(100vw - 4.5rem)`
  const width = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const textAlign = alignment === 'left' ? 'text-left' : `text-center ${styles.centered}`
  const buttonAlign = alignment === 'left' ? 'justify-start' : 'justify-center'
  const bgClass = backgroundColorOption === 'transparent' ? 'bg-theme-surface/90 md:bg-theme-surface/60 md:backdrop-blur-md' : 'bg-theme-surface'

  return (
    <div className={`card-deck product-deck ${width} px-2 sm:px-4 md:px-6`}>
      <div className={textAlign} data-card-columns={columns}>
        {cardsData.map((card, idx) => (
          <HoverFX
            key={idx}
            hover={hover}
            duration={hoverDuration}
            className={`${styles.card} ${bgClass}`}
          >
            <div>
              {card.eyebrow && (
                <span className="inline-block max-w-full px-3 py-1 text-xs font-semibold rounded-full bg-semantic-tagBg text-semantic-tagText">
                  {card.eyebrow}
                </span>
              )}
            </div>
            <div>
              {card.title && <h2 className={`${styles.name} text-theme-textPrimary font-bold`} data-long={card.title.length > 30 || undefined}>{card.title}</h2>}
            </div>
            <div>
              {card.subtitle && <p className="text-theme-textSecondary leading-relaxed">{card.subtitle}</p>}
            </div>
            <div>
              {card.badgeText && <p className="text-sm text-theme-textSecondary leading-relaxed">{card.badgeText}</p>}
            </div>
            <div className={`flex flex-wrap items-center gap-2 md:gap-3 ${buttonAlign}`}>
              {card.primaryButtonText && (
                <motion.a
                  href={card.primaryButtonLink || '#'}
                  className={`${styles.button} bg-semantic-cta-primary text-semantic-cta-text`}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={getHoverTransition(component.props)}
                >
                  {card.primaryButtonText}
                </motion.a>
              )}
              {card.secondaryButtonText && (
                <motion.a
                  href={card.secondaryButtonLink || '#'}
                  className={`${styles.button} bg-theme-surface text-theme-primary border border-theme-primary`}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={getHoverTransition(component.props)}
                >
                  {card.secondaryButtonText}
                </motion.a>
              )}
            </div>
            <div className={styles.visual}>
              {card.image ? (
                <ContentImage
                  sizes={imageSizes}
                  src={card.image}
                  alt={card.title || '产品图片'}
                  onError={e => { e.currentTarget.style.display = 'none' }}
                />
              ) : (
                <div className="w-full p-8 bg-theme-surfaceAlt text-theme-textSecondary">{t('ui.noImage')}</div>
              )}
            </div>
          </HoverFX>
        ))}
      </div>
    </div>
  )
}
