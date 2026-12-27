import React, { useMemo, useState } from 'react'
import { getImageProps } from 'next/image'

type ContentImageProps = React.ImgHTMLAttributes<HTMLImageElement> & {
  src: string
  alt: string
  onReady?: (src: string) => void
}

// 只把本地上传的静态位图交给 Next。保留外部链接、签名参数、动画与 SVG 原样。
function responsiveSource(src: string, sizes: string) {
  if (!/^\/uploads\/images\/[^?#%\\\u0000-\u001f]+\.(?:jpe?g|png|webp)$/i.test(src)
    || src.split('/').some(part => part === '..' || part === '.')) return undefined
  const { props } = getImageProps({ src, alt: '', fill: true, sizes })
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes }
}

export const ContentImage = React.memo(function ContentImage({
  src, alt, sizes = '100vw', fetchPriority, onError, onReady, ...attributes
}: ContentImageProps) {
  const [failedSource, setFailedSource] = useState<string>()
  const optimized = useMemo(() => responsiveSource(src, sizes), [src, sizes])
  const source = failedSource === src ? undefined : optimized
  // 图片可能在 React 接管 SSR 页面之前就已完成，此时不会再收到 load/error。
  const checkCached = React.useCallback((image: HTMLImageElement | null) => {
    if (!image?.complete) return
    if (image.naturalWidth) onReady?.(src)
    else if (source) setFailedSource(src)
  }, [onReady, source, src])
  // React 18 与 19 对这个 DOM 属性的大小写要求不同。
  const priority = 'use' in React ? { fetchPriority } : { fetchpriority: fetchPriority }
  return (
    <img
      key={src}
      ref={checkCached}
      alt={alt}
      loading="lazy"
      decoding="async"
      {...priority}
      {...attributes}
      onLoad={onReady ? () => onReady(src) : attributes.onLoad}
      onError={event => {
        // 兼容尚未启用图片优化服务的部署，原图也失败时才显示组件的错误态。
        if (source) setFailedSource(src)
        else onError?.(event)
      }}
      sizes={source?.sizes}
      srcSet={source?.srcSet}
      src={source?.src ?? src}
    />
  )
})
