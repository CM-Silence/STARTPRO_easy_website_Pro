import React, { useId, useMemo, useState } from 'react'
import { TemplateComponent } from '@/types/templates'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'
import { useSettings } from '@/contexts/SettingsContext'
import { useHydrated } from '@/hooks/useHydrated'

export const ContactFormPreview: React.FC<{ component: TemplateComponent }> = ({ component }) => {
  const { t } = useTranslation('common')
  const { settings } = useSettings()
  const interactive = useHydrated()
  const formId = useId()
  const { title, subtitle, fields = [], widthOption = 'full', backgroundColorOption = 'default' } = component.props

  const initialValues = useMemo(() => {
    const defaults: Record<string, string> = {}
    fields.forEach((field: any) => {
      if (field?.name) defaults[field.name] = ''
    })
    return defaults
  }, [fields])

  const [formValues, setFormValues] = useState<Record<string, string>>(initialValues)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const containerClass = widthOption === 'standard' ? 'max-w-screen-2xl mx-auto' : 'w-full'
  const componentClass =
    backgroundColorOption === 'transparent'
      ? 'contact-form-preview max-w-3xl mx-auto p-6 rounded-lg'
      : 'contact-form-preview max-w-3xl mx-auto bg-color-surface p-6 rounded-lg'

  const handleChange = (name: string, value: string) => {
    setFormValues(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()

    // 后台预览不提交
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
      toast.error(t('contact.previewOnly'))
      return
    }
    if (isSubmitting) return

    const payloadFields = (fields || []).map((field: any) => ({
      name: field?.name || '',
      label: field?.label || field?.name || '',
      type: field?.type || 'text',
      value: formValues[field?.name || ''] || '',
      required: !!field?.required,
      options: field?.options || []
    }))

    const missing = payloadFields.find((f: any) => f.required && !f.value.trim())
    if (missing) {
      toast.error(t('contact.required', { labels: missing.label || missing.name }))
      return
    }

    setIsSubmitting(true)
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          page: typeof window !== 'undefined' ? window.location.pathname : undefined,
          fields: payloadFields
        })
      })
      const data = await res.json()
      if (data.success) {
        toast.success(t('contact.toastSuccess'))
        setFormValues(initialValues)
      } else {
        toast.error(data.message || t('contact.toastFail'))
      }
    } catch (error) {
      console.error('提交联系表单失败', error)
      toast.error(t('contact.toastFailRetry'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={containerClass}>
      <div className={componentClass}>
        {title && (
          <div className="contact-form-header text-center mb-8">
            <h2 className="contact-form-title text-3xl font-bold mb-4 text-text-primary">{title}</h2>
            {subtitle && <p className="contact-form-subtitle text-lg text-text-secondary">{subtitle}</p>}
          </div>
        )}
        <div className="contact-form-container w-full">
          {!interactive ? (
            <div className="text-center space-y-2">
              {settings?.contact_email && <a className="block underline" href={`mailto:${settings.contact_email}`}>{settings.contact_email}</a>}
              {settings?.contact_phone && <a className="block underline" href={`tel:${settings.contact_phone}`}>{settings.contact_phone}</a>}
              {!settings?.contact_email && !settings?.contact_phone && <p>{t('contact.requiresScript')}</p>}
            </div>
          ) : <form className="contact-form space-y-4" onSubmit={handleSubmit}>
            <input type="text" name="hp" className="hidden" autoComplete="off" />
            {fields.map((field: any, index: number) => (
              <div key={index} className="contact-form-field">
                <label htmlFor={`${formId}-${index}`} className="contact-form-label block text-sm font-medium text-text-secondary mb-1">
                  {field.label || t('ui.fieldLabel')} {field.required && <span className="text-theme-error">*</span>}
                </label>
                {field.type === 'textarea' ? (
                  <textarea
                    id={`${formId}-${index}`}
                    rows={4}
                    className="contact-form-input contact-form-textarea w-full px-3 py-2 border border-color-border rounded-lg bg-color-background text-text-primary placeholder:text-text-muted focus:outline-theme-primary"
                    placeholder={t('contact.placeholder', { label: field.label || t('ui.fieldLabel') })}
                    required={!!field.required}
                    value={formValues[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                  />
                ) : field.type === 'select' && Array.isArray(field.options) ? (
                  <select
                    id={`${formId}-${index}`}
                    className="contact-form-input w-full px-3 py-2 border border-color-border rounded-lg bg-color-background text-text-primary placeholder:text-text-muted focus:outline-theme-primary"
                    required={!!field.required}
                    value={formValues[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                  >
                    <option value="">{t('contact.select')}</option>
                    {field.options.map((opt: any, idx: number) => (
                      <option key={idx} value={opt?.value || opt?.label || ''}>
                        {opt?.label || opt?.value || ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id={`${formId}-${index}`}
                    type={field.type || 'text'}
                    className="contact-form-input w-full px-3 py-2 border border-color-border rounded-lg bg-color-background text-text-primary placeholder:text-text-muted focus:outline-theme-primary"
                    placeholder={t('contact.placeholder', { label: field.label || t('ui.fieldLabel') })}
                    required={!!field.required}
                    value={formValues[field.name] || ''}
                    onChange={(e) => handleChange(field.name, e.target.value)}
                  />
                )}
              </div>
            ))}
            <div className="text-center">
              <button
                type="submit"
                className="contact-form-submit inline-flex items-center justify-center px-8 py-4 rounded-lg font-semibold shadow-sm transition-shadow hover:shadow-lg bg-semantic-cta-primary text-semantic-cta-text"
                disabled={isSubmitting}
              >
                {isSubmitting ? t('contact.submitting') : t('contact.submit')}
              </button>
            </div>
          </form>}
        </div>
      </div>
    </div>
  )
}
