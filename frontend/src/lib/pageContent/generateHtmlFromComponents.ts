import { renderComponents } from '../../../../backend/src/utils/sharedPageRenderers'
import { RenderMap } from '@/types/pageContent'
import { renderHero, renderTextBlock, renderImageBlock, renderBannerCarousel } from './renderers/basic'
import { renderFeatureGrid, renderFeatureGridLarge, renderLogoWall, renderLogoScroll, renderLinkBlock } from './renderers/collections'
import { renderPricingCards } from './renderers/pricing'
import { renderTeamGrid, renderTestimonials } from './renderers/team'
import { renderCallToAction } from './renderers/cta'
import { renderContactForm, renderFaqSection } from './renderers/forms'
import { renderStatsSection, renderTimeline, renderCyberTimeline } from './renderers/statsTimeline'
import { renderCyberShowcase, renderCyberSuperCard } from './renderers/cyber'
import { renderNewsList, renderVideoPlayer } from './renderers/newsVideo'
import { renderRawHtml } from './renderers/rawHtml'

const renderers: RenderMap = {
  'hero': renderHero,
  'text-block': renderTextBlock,
  'image-block': renderImageBlock,
  'banner-carousel': renderBannerCarousel,
  'feature-grid': renderFeatureGrid,
  'feature-grid-large': renderFeatureGridLarge,
  'pricing-cards': renderPricingCards,
  'contact-form': renderContactForm,
  'team-grid': renderTeamGrid,
  'call-to-action': renderCallToAction,
  'faq-section': renderFaqSection,
  'stats-section': renderStatsSection,
  'timeline': renderTimeline,
  'cyber-timeline': renderCyberTimeline,
  'cyber-showcase': renderCyberShowcase,
  'cyber-super-card': renderCyberSuperCard,
  'testimonials': renderTestimonials,
  'news-list': renderNewsList,
  'logo-wall': renderLogoWall,
  'logo-scroll': renderLogoScroll,
  'link-block': renderLinkBlock,
  'video-player': renderVideoPlayer,
  'raw-html': renderRawHtml
}

export const generateHtmlFromComponents = (components: any[]): string => renderComponents(components, renderers)

export default generateHtmlFromComponents
