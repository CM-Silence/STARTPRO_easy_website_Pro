import type { ThemeBackgroundChoice } from '@/styles/themes'

export const backgroundOptions: ReadonlyArray<{
  value: ThemeBackgroundChoice
  label: string
  description: string
}> = [
  { value: 'theme-default', label: '跟随主题推荐', description: '切换主题时自动匹配背景样式与配色。' },
  { value: 'starfield', label: '星空粒子', description: '星群缓缓漂移，流星偶尔划过夜空。' },
  { value: 'gradient', label: '柔和渐变', description: '两道柔和的斜向光带随主题色缓慢交替。' },
  { value: 'pattern', label: '流动等高线', description: '两侧曲线错落起伏，中间保留阅读空间。' },
  { value: 'mesh', label: '流光网面', description: '三团柔光交错移动，融合主题主色和强调色。' },
  { value: 'grid', label: '精密网格', description: '细小的光点沿网格边缘相向流动。' }
]
