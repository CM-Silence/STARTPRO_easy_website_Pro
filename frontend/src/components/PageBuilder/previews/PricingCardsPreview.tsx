import React from 'react'
import { TemplateComponent } from '@/types/templates'
import { motion } from 'framer-motion'
import { useHydrated } from '@/hooks/useHydrated'
import { HoverFX } from '@/components/motion'
import { grabMotionSettings, getHoverTransition } from '@/styles/motion-presets'

export const PricingCardsPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const {
    title,
    subtitle,
    plans = [],
    widthOption = 'full',
    backgroundColorOption = 'default',
    cardsPerRow = 3
  } = component.props
  const hover = grabMotionSettings(component.props).hover
  const interactive = useHydrated()

  const parsedPerRow = Number.isFinite(Number(cardsPerRow)) ? Math.max(1, Math.min(6, Number(cardsPerRow))) : 3

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'pricing-cards-preview p-8 rounded-xl'
      : 'pricing-cards-preview bg-gradient-to-br from-color-background to-color-surface p-8 rounded-xl'

  return (
    <div className={containerClass}>
      <div className={`card-deck ${componentClass}`}>
        {title && (
          <motion.div
            className="pricing-cards-header text-center mb-16"
            initial={interactive && { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="pricing-cards-title section-heading font-bold mb-6 text-text-primary">{title}</h2>
            {subtitle && (
              <p className="pricing-cards-subtitle text-xl text-text-secondary max-w-3xl mx-auto leading-relaxed">
                {subtitle}
              </p>
            )}
          </motion.div>
        )}

        <div className="pricing-cards-grid w-full" data-card-columns={parsedPerRow}>
          {plans.map((plan: any, index: number) => {
            const recommended = Boolean(plan.recommended)
            const actionClass = recommended
              ? 'bg-semantic-cta-primary text-[var(--semantic-cta-primary-text)]'
              : 'bg-theme-surface text-theme-primary border border-theme-primary hover:bg-theme-surfaceAlt'
            const planLink = plan.link || plan.buttonLink || ''
            return (
              <HoverFX key={index} hover={hover} duration={grabMotionSettings(component.props).hoverDuration}>
                <motion.div
                  className={`pricing-card relative rounded-2xl p-8 shadow-lg hover:shadow-2xl transition-[border-color,box-shadow] duration-200 border-2 group ${
                    recommended
                      ? 'border-theme-primary bg-theme-surface'
                      : 'border-theme-border hover:border-theme-primary bg-theme-surface'
                  }`}
                  initial={interactive && { opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1, duration: 0.6 }}
                >
                {recommended && (
                  <motion.div
                    className="relative z-10 mb-4 text-center"
                    initial={interactive && { scale: 0, rotate: -12 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: index * 0.1 + 0.5, type: 'spring', stiffness: 200 }}
                  >
                    <span
                      className="inline-block max-w-full px-4 py-1.5 rounded-full text-sm font-bold shadow-sm tracking-wide border"
                      style={{
                        backgroundColor: 'var(--color-primary)',
                        borderColor: 'var(--color-primary)',
                        color: 'var(--color-primary-contrast)'
                      }}
                    >
                      推荐
                    </span>
                  </motion.div>
                )}

                <div className="relative z-10">
                  <div className="pricing-card-info text-center mb-8">
                    <h3 className="pricing-card-name text-2xl font-bold mb-4 text-text-primary group-hover:text-primary">
                      {plan.name || '方案名称'}
                    </h3>
                    <div className="pricing-card-price mb-6">
                      <span className="text-3xl font-bold text-text-primary">¥{plan.price || '0'}</span>
                      <span className="text-lg text-text-secondary ml-2">/{plan.period || '月'}</span>
                    </div>
                  </div>

                  <ul className="pricing-card-features space-y-4 mb-8">
                    {(plan.features || []).map((feature: string, featureIndex: number) => (
                      <motion.li
                        key={featureIndex}
                        className="pricing-card-feature flex items-center text-text-secondary"
                        initial={interactive && { opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.1 + featureIndex * 0.1 + 0.3 }}
                      >
                        <div className="w-6 h-6 bg-semantic-tagBg rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                          <svg className="w-3 h-3 text-semantic-tagText" fill="currentColor" viewBox="0 0 20 20">
                            <path
                              fillRule="evenodd"
                              d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </div>
                        <span>{feature}</span>
                      </motion.li>
                    ))}
                  </ul>

                  {planLink ? (
                    <motion.a
                      href={planLink}
                      className={`pricing-card-button w-full py-4 px-6 rounded-xl font-semibold text-lg transition-shadow duration-200 transform text-center inline-flex items-center justify-center ${actionClass}`}
                      whileHover={{ scale: 1.05 }}

                      whileTap={{ scale: 0.95 }}

                      transition={getHoverTransition(component.props)}
                    >
                      查看方案
                    </motion.a>
                  ) : (
                    <motion.button
                      className={`pricing-card-button w-full py-4 px-6 rounded-xl font-semibold text-lg transition-shadow duration-200 transform ${actionClass}`}
                      whileHover={{ scale: 1.05 }}

                      whileTap={{ scale: 0.95 }}

                      transition={getHoverTransition(component.props)}
                    >
                      查看方案
                    </motion.button>
                  )}
                </div>
              </motion.div>
              </HoverFX>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// 联系表单预览
