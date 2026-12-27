import React from 'react'
import { TemplateComponent } from '@/types/templates'

export const FaqSectionPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { title, subtitle, faqs = [], widthOption = 'full', backgroundColorOption = 'default' } = component.props
  const transparent = backgroundColorOption === 'transparent'

  return (
    <div className={widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'}>
      <div className={`faq-section-preview px-3 py-6 sm:p-6 md:p-8 rounded-2xl shadow-sm [overflow-wrap:anywhere] ${transparent ? '' : 'bg-theme-surface'}`}>
        {title && (
          <div className="faq-section-header text-center mb-7 md:mb-12">
            <h2 className="faq-section-title text-2xl md:text-3xl font-bold mb-3 text-theme-text">{title}</h2>
            {subtitle && <p className="faq-section-subtitle text-base md:text-lg text-theme-textSecondary max-w-2xl mx-auto">{subtitle}</p>}
          </div>
        )}
        <div className="faq-list w-full space-y-4">
          {faqs.map((faq: any, index: number) => (
            <div key={index} className={`faq-item border border-theme-border rounded-xl ${transparent ? '' : 'bg-theme-background'}`}>
              <div className="faq-item-content p-4 md:p-6">
                <h3 className="faq-question font-semibold text-theme-text mb-3 flex items-start gap-3">
                  <span className="faq-question-number w-6 h-6 bg-semantic-tagBg text-semantic-tagText rounded-full flex items-center justify-center text-sm flex-shrink-0">
                    {index + 1}
                  </span>
                  <span className="min-w-0">{faq.question || 'FAQ问题'}</span>
                </h3>
                <p className="faq-answer text-theme-textSecondary leading-relaxed sm:pl-9">
                  {faq.answer || 'FAQ答案内容'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
