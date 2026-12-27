# 官网导航和页脚

在 `Layout` 中使用 `ThemeAwareHeader` 和 `ThemeAwareFooter`。旧的 `Header` 导入路径仍然可用。文档站和官网共用 `SiteLanguageMenu`，启用多种语言时才显示。

## 导航数据

```tsx
import ThemeAwareHeader from '@/components/ThemeAwareHeader'

<ThemeAwareHeader
  siteName="示例网站"
  logo="/uploads/logo.png"
  navigation={[
    { label: '首页', href: '/pages/home' },
    {
      label: '产品',
      href: '#',
      children: [
        { label: '产品介绍', href: '/pages/products' },
        { label: '使用手册', href: '/docs/guide' }
      ]
    }
  ]}
/>
```

- `logo` 和 `siteName` 未传入时读取站点设置。传入 `className` 可为页头追加样式。
- `navigation` 采用 [NavItem](../types/navigation.ts) 数组。常规页面由 `Layout` 提供导航，独立使用时组件会请求当前语言的 `/api/navigation`。传入空数组可以隐藏导航项。
- 有子项且 `href` 为 `#` 的栏目只展开菜单。有目标地址的栏目保留主链接，并提供独立的展开按钮。设置 `external: true` 会在新标签页打开链接。

## 主题与预览

[主题系统](../styles/themes.ts) 生成 CSS 变量。页头、下拉菜单和页脚直接继承各自容器的变量。设置页可将 `getThemeVariables(theme)` 作为预览容器的 `style`，同时展示多个配色。

| 用途 | 颜色变量 |
| --- | --- |
| 面板与正文 | `--color-surface`、`--color-text-primary` |
| 公司名称 | `--color-company-name` |
| 悬停与焦点 | `--color-primary`、`--color-accent` |
| 菜单选中项 | `--semantic-tag-bg`、`--semantic-tag-text` |

布局和交互状态见 [页头样式](ThemeAwareHeader.module.css) 与 [页脚样式](ThemeAwareFooter.module.css)。修改后可在 `/ThemeDemo` 预览主题，再用实际网页检查长标题、移动菜单、键盘焦点和语言切换。
