import React from 'react'
import { TemplateComponent } from '@/types/templates'
import { renderIconVisual, getIconColorStyle } from './common'

export const TimelinePreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { title, subtitle, events = [], widthOption = 'full', backgroundColorOption = 'default' } = component.props
  const iconColorStyle = getIconColorStyle(component.props)

  const axisStyle: React.CSSProperties = {
    backgroundColor: 'var(--color-border)'
  }

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass = `timeline-preview rounded-2xl shadow-sm px-3 py-6 sm:p-6 md:p-8 [overflow-wrap:anywhere] ${backgroundColorOption === 'transparent' ? '' : 'bg-theme-surface'}`

  return (
    <div className={containerClass}>
      <div className={componentClass}>
        {title && (
          <div className="timeline-header text-center mb-7 md:mb-12">
            <h2 className="timeline-title text-2xl md:text-3xl font-bold mb-4 text-text-primary">{title}</h2>
            {subtitle && <p className="timeline-subtitle text-base md:text-lg text-text-secondary w-full">{subtitle}</p>}
          </div>
        )}
        <div className="timeline-content w-full">
          <div className="timeline-events relative space-y-6 md:space-y-12">
            <div className="absolute left-4 sm:left-7 md:left-10 top-0 bottom-0 w-px rounded-full pointer-events-none" style={axisStyle} />
            {events.map((event: any, index: number) => (
              <div key={index} className="timeline-event relative pl-10 sm:pl-20 md:pl-28">
                <div className="timeline-event-marker absolute left-0 md:left-2 top-0 flex flex-col items-center w-8 sm:w-14 md:w-16">
                  <div className="relative">
                    <div className="absolute inset-0 rounded-full blur-xl bg-theme-primary/10" />
                    <div
                      className="timeline-event-icon relative w-8 h-8 sm:w-14 sm:h-14 md:w-16 md:h-16 bg-semantic-tagBg rounded-full flex items-center justify-center text-semantic-tagText text-xl z-10"
                      style={{
                        boxShadow: '0 12px 30px -10px rgba(var(--color-primary-rgb), 0.3)'
                      }}
                    >
                      {renderIconVisual(event.icon, {
                        wrapperClassName: 'w-4 h-4 sm:w-8 sm:h-8 flex items-center justify-center',
                        imageClassName: 'w-4 h-4 sm:w-8 sm:h-8 object-contain',
                        colorStyle: iconColorStyle
                      })}
                    </div>
                  </div>
                </div>
                <div className="timeline-event-content bg-theme-surface rounded-2xl p-3 sm:p-5 md:p-6 shadow-sm border border-theme-border">
                  <div className="timeline-event-date text-sm font-medium text-theme-primary mb-1">
                    {event.date || '日期'}
                  </div>
                  <h3 className="timeline-event-title text-lg font-semibold text-text-primary mb-2">
                    {event.title || '事件标题'}
                  </h3>
                  <p className="timeline-event-description text-text-secondary leading-relaxed">
                    {event.description || '事件描述'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
