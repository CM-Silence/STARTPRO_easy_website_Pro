const Joi = require('joi')

// 验证中间件生成器
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false
    })

    if (error) {
      const errors = {}
      error.details.forEach(detail => {
        const key = detail.path.join('.')
        errors[key] = [detail.message]
      })

      return res.status(400).json({
        success: false,
        message: '数据验证失败',
        errors
      })
    }

    req[property] = value
    next()
  }
}

// 用户验证规则
const userSchemas = {
  login: Joi.object({
    username: Joi.string().pattern(/^[a-zA-Z0-9_@.-]+$/).min(3).max(50).required(),
    password: Joi.string().min(6).max(100).required(),
    linkCode: Joi.string().pattern(/^[A-Za-z0-9_-]{43}$/).optional()
  }),

  updateProfile: Joi.object({
    email: Joi.string().email().optional(),
    currentPassword: Joi.string().min(6).when('newPassword', {
      is: Joi.exist(),
      then: Joi.required(),
      otherwise: Joi.optional()
    }),
    newPassword: Joi.string().min(6).max(100).optional()
  })
}

// 页面验证规则
const pageSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(200).required(),
    slug: Joi.string().pattern(/^[a-z0-9_-]+$/).min(1).max(200).required(),
    content: Joi.string().required(),
    excerpt: Joi.string().max(500).optional().allow(''),
    featured_image: Joi.string().uri().optional().allow(''),
    meta_title: Joi.string().max(200).optional().allow(''),
    meta_description: Joi.string().max(500).optional().allow(''),
    published: Joi.boolean().default(false),
    sort_order: Joi.number().integer().min(0).default(0),
    tags: Joi.array().single().items(
      Joi.number().integer().positive(), Joi.string().pattern(/^tag_[1-9]\d*$/)
    ),
    category: Joi.string().valid('general', 'product', 'about', 'news', 'help', 'legal').default('general'),
    lang: Joi.string().optional(),
    template_data: Joi.alternatives([
      Joi.string().allow('').allow(null),
      Joi.object({
        components: Joi.array().items(Joi.object({
          id: Joi.string().required(),
          type: Joi.string().required(),
          props: Joi.object().optional()
        })).optional()
      }).optional()
    ]).optional()
  }),

  update: Joi.object({
    title: Joi.string().min(1).max(200).optional(),
    slug: Joi.string().pattern(/^[a-z0-9_-]+$/).min(1).max(200).optional(),
    content: Joi.string().optional(),
    excerpt: Joi.string().max(500).optional().allow(''),
    featured_image: Joi.string().uri().optional().allow(''),
    meta_title: Joi.string().max(200).optional().allow(''),
    meta_description: Joi.string().max(500).optional().allow(''),
    published: Joi.boolean().optional(),
    sort_order: Joi.number().integer().min(0).optional(),
    category: Joi.string().valid('general', 'product', 'about', 'news', 'help', 'legal').optional(),
    lang: Joi.string().optional(),
    template_data: Joi.alternatives([
      Joi.string().allow('').allow(null),
      Joi.object({
        components: Joi.array().items(Joi.object({
          id: Joi.string().required(),
          type: Joi.string().required(),
          props: Joi.object().optional()
        })).optional()
      }).optional()
    ]).optional()
  })
}

const footerLinkSchema = Joi.object({
  id: Joi.string().max(100).allow('', null).optional(),
  label: Joi.string().max(100).required(),
  url: Joi.string().max(500).required(),
  target: Joi.string().valid('_self', '_blank', '_parent', '_top').default('_self')
})

const footerSectionSchema = Joi.object({
  id: Joi.string().max(100).allow('', null).optional(),
  title: Joi.string().max(100).required(),
  description: Joi.string().allow('', null).optional(),
  links: Joi.array().items(footerLinkSchema).default([])
})

// 设置验证规则
const settingsSchemas = {
  update: Joi.object({
    lang: Joi.string().optional(),
    site_name: Joi.string().max(100).optional(),
    company_name: Joi.string().max(100).optional(),
    site_description: Joi.string().max(500).optional(),
    site_keywords: Joi.string().max(500).optional().allow(''),
    site_statement: Joi.string().max(500).optional().allow(''),
    icp_link: Joi.string().uri().optional().allow(''),
    site_logo: Joi.string().optional().allow(''),
    site_favicon: Joi.string().optional().allow(''),
    site_font: Joi.string().max(100).optional().allow(''),
    site_font_custom_name: Joi.string().max(200).optional().allow(''),
    site_font_url: Joi.string().uri().optional().allow(''),
    contact_email: Joi.string().email().optional().allow(''),
    contact_phone: Joi.string().max(20).optional().allow(''),
    address: Joi.string().max(200).optional().allow(''),
    icp_number: Joi.string().max(50).optional(),
    allow_search_index: Joi.boolean().optional(),
    verification_tags: Joi.object({
      google: Joi.string().max(200).optional().allow('', null),
      bing: Joi.string().max(200).optional().allow('', null),
      baidu: Joi.string().max(200).optional().allow('', null)
    }).optional(),
    copyright: Joi.string().max(500).optional().allow(''),
    analytics_code: Joi.string().optional().allow(''),
    nav_color_style: Joi.string().valid('default', 'dark', 'blue', 'green').optional(),
    site_theme: Joi.string()
      .valid(
        'neo-futuristic',
        'classic-blue',
        'corporate-blue',
        'elegant-dark',
        'emerald-forest',
        'royal-amber',
        'mystic-purple',
        'minimal-pro',
        'serene-white',
        'starry-night',
        'custom'
      )
      .optional(),
    social_links: Joi.object({
      weibo: Joi.string().uri().optional().allow(''),
      wechat: Joi.string().optional().allow(''),
      qq: Joi.string().optional().allow(''),
      email: Joi.string().email().optional().allow('')
    }).optional(),
    quick_links: Joi.array().items(
      Joi.object({
        label: Joi.string().required(),
        href: Joi.string().required(),
        external: Joi.boolean().optional()
      })
    ).optional(),
    footer_layout: Joi.object({
      brand: Joi.object({
        name: Joi.string().max(100).allow('').required(),
        description: Joi.string().allow('', null).optional(),
        logo: Joi.string().allow('', null).optional()
      }).required(),
      sections: Joi.array().items(footerSectionSchema).default([])
    }).optional(),
    footer_social_title: Joi.string().max(100).optional().allow('', null),
    footer_social_links: Joi.array().items(
      Joi.object({
        id: Joi.string().max(100).required(),
        label: Joi.string().max(100).required(),
        url: Joi.string().max(500).allow('').required(),
        icon: Joi.string().allow('', null).optional(),
        target: Joi.string().valid('_self', '_blank').default('_blank'),
        color: Joi.string().allow('', null).optional(),
        show_hover_image: Joi.boolean().optional(),
        hover_image: Joi.string().allow('', null).optional()
      })
    ).optional(),
    theme_background: Joi.string()
      .valid('theme-default', 'starfield', 'gradient', 'pattern', 'mesh', 'grid')
      .optional(),
    page_transition: Joi.string().valid('fade', 'slide', 'none').optional(),
    transition_main_title: Joi.string().max(200).optional().allow('', null),
    transition_subtitle: Joi.string().max(200).optional().allow('', null),
    smooth_scroll: Joi.string().valid('on', 'off').optional(),
    smooth_scroll_duration: Joi.string().optional().allow(''),
    custom_theme: Joi.object({
      name: Joi.string().max(100).optional().allow('', null),
      description: Joi.string().max(200).optional().allow('', null),
      primary: Joi.string().max(20).required(),
      secondary: Joi.string().max(20).required(),
      accent: Joi.string().max(20).required(),
      background: Joi.string().max(20).required(),
      surface: Joi.string().max(20).required(),
      surfaceAlt: Joi.string().max(20).optional().allow('', null),
      border: Joi.string().max(20).optional().allow('', null),
      divider: Joi.string().max(20).optional().allow('', null),
      textPrimary: Joi.string().max(20).required(),
      textSecondary: Joi.string().max(20).required(),
      textMuted: Joi.string().max(20).required(),
      ctaPrimaryBg: Joi.string().max(20).optional().allow('', null),
      ctaPrimaryText: Joi.string().max(20).optional().allow('', null),
      heroBg: Joi.string().max(20).optional().allow('', null),
      heroAccent: Joi.string().max(20).optional().allow('', null),
      companyName: Joi.string().max(20).optional().allow('', null)
    }).optional(),
    verification_tags: Joi.object({
      google: Joi.string().max(200).optional().allow('', null),
      bing: Joi.string().max(200).optional().allow('', null),
      baidu: Joi.string().max(200).optional().allow('', null)
    }).optional()
  }).unknown(false)
}

// 通知/邮件与联系表单校验
const notificationSchemas = {
  emailSettings: Joi.object({
    smtp_host: Joi.string().hostname().required(),
    smtp_port: Joi.number().integer().min(1).max(65535).default(587),
    secure: Joi.boolean().default(false),
    username: Joi.string().required(),
    password: Joi.string().allow('', null).optional(),
    from_name: Joi.string().allow('', null).optional(),
    from_email: Joi.string().email().required(),
    default_recipients: Joi.array().items(Joi.string().email()).default([]),
    contact_enabled: Joi.boolean().default(false),
    contact_recipients: Joi.array().items(Joi.string().email()).default([]),
    status: Joi.string().valid('active', 'inactive').optional()
  }).unknown(true),
  testEmail: Joi.object({
    to: Joi.alternatives().try(
      Joi.string().email(),
      Joi.array().items(Joi.string().email()).min(1)
    ).optional(),
    subject: Joi.string().max(200).optional(),
    message: Joi.string().max(2000).optional(),
    config: Joi.object({
      smtp_host: Joi.string().hostname().optional(),
      smtp_port: Joi.number().integer().min(1).max(65535).optional(),
      secure: Joi.boolean().optional(),
      username: Joi.string().optional(),
      password: Joi.string().optional(),
      from_name: Joi.string().allow('', null).optional(),
      from_email: Joi.string().email().optional(),
      default_recipients: Joi.array().items(Joi.string().email()).optional()
    }).optional()
  }),
  contactSubmission: Joi.object({
    fields: Joi.array().items(
      Joi.object({
        name: Joi.string().max(100).allow('', null),
        label: Joi.string().max(100).allow('', null),
        type: Joi.string().max(30).allow('', null),
        value: Joi.string().max(1000).allow('', null),
        required: Joi.boolean().optional(),
        options: Joi.array().optional()
      }).unknown(true)
    ).max(30).required(),
    page: Joi.string().max(255).optional().allow(''),
    honeypot: Joi.string().max(100).optional().allow('')
  }),
  adminMessagesQuery: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    status: Joi.string().valid('new', 'read').optional(),
    keyword: Joi.string().max(200).optional().allow(''),
    source: Joi.string().max(255).optional().allow(''),
    start_date: Joi.date().iso().optional(),
    end_date: Joi.date().iso().optional()
  }).unknown(true),
  markRead: Joi.object({
    status: Joi.string().valid('new', 'read').required()
  }),
  resendMessage: Joi.object({}).optional()
}

// 查询参数验证规则
const querySchemas = {
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(500).default(100),
    search: Joi.string().max(100).optional().allow(''),
    lang: Joi.string().optional()
  }).unknown(true)
}

// 文档中心校验
const slugPathPattern = /^[a-z0-9]+(?:[a-z0-9-_]*[a-z0-9])?(?:\/[a-z0-9]+(?:[a-z0-9-_]*[a-z0-9])?)*$/
const docSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(255).required(),
    slug: Joi.string().pattern(slugPathPattern).min(1).max(255).required(),
    lang: Joi.string().optional(),
    type: Joi.string().valid('doc', 'folder').default('doc'),
    content_format: Joi.string().valid('html', 'markdown', 'pdf').default('markdown'),
    parent_id: Joi.alternatives().try(
      Joi.number().integer().positive(),
      Joi.valid(null, '')
    ).optional(),
    sort_order: Joi.alternatives().try(
      Joi.number().integer().min(0),
      Joi.string().trim().valid('')
    ).default(0),
    status: Joi.string().valid('draft', 'published').default('draft'),
    content: Joi.string().allow('').required(),
    summary: Joi.string().allow('', null).max(2000).optional(),
    cover: Joi.string().allow('', null).max(255).optional()
  }),
  update: Joi.object({
    title: Joi.string().min(1).max(255).optional(),
    slug: Joi.string().pattern(slugPathPattern).min(1).max(255).optional(),
    type: Joi.string().valid('doc', 'folder').optional(),
    content_format: Joi.string().valid('html', 'markdown', 'pdf').optional(),
    parent_id: Joi.alternatives().try(
      Joi.number().integer().positive(),
      Joi.valid(null, '')
    ).optional(),
    sort_order: Joi.alternatives().try(
      Joi.number().integer().min(0),
      Joi.string().trim().valid('')
    ).optional(),
    status: Joi.string().valid('draft', 'published').optional(),
    content: Joi.string().allow('').optional(),
    summary: Joi.string().allow('', null).max(2000).optional(),
    cover: Joi.string().allow('', null).max(255).optional()
  }).unknown(true),
  listQuery: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(10),
    search: Joi.string().allow('', null).max(255).optional(),
    status: Joi.string().valid('draft', 'published').optional(),
    parent_id: Joi.alternatives().try(
      Joi.number().integer().positive(),
      Joi.valid(null, '')
    ).optional()
  }).unknown(true),
  slugPath: Joi.object({
    slugPath: Joi.string().pattern(slugPathPattern).required()
  }).unknown(true)
}

// 新闻中心校验
// date 只用字符串校验(YYYY-MM-DD)且不做 Date 强转，避免 Joi 把值变成 Date 对象后无法入库
const dateLike = () =>
  Joi.alternatives().try(
    Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
    Joi.valid(null, '')
  )
const newsSchemas = {
  create: Joi.object({
    title: Joi.string().min(1).max(255).required(),
    date: dateLike().optional(),
    summary: Joi.string().allow('', null).max(5000).optional(),
    link: Joi.string().allow('', null).max(500).optional(),
    image: Joi.string().allow('', null).max(500).optional(),
    pinned: Joi.boolean().default(false),
    published: Joi.boolean().default(true)
  }).unknown(true),
  update: Joi.object({
    title: Joi.string().min(1).max(255).optional(),
    date: dateLike().optional(),
    summary: Joi.string().allow('', null).max(5000).optional(),
    link: Joi.string().allow('', null).max(500).optional(),
    image: Joi.string().allow('', null).max(500).optional(),
    pinned: Joi.boolean().optional(),
    published: Joi.boolean().optional()
  }).unknown(true)
}

// 登录方法管理校验
const authMethodSchemas = {
  update: Joi.object({
    displayName: Joi.string().max(100).optional(),
    isEnabled: Joi.boolean().optional(),
    sortOrder: Joi.number().integer().min(0).max(999).optional(),
    autoCreate: Joi.boolean().optional(),
    autoCreateRole: Joi.string().valid('admin', 'editor', 'viewer').allow(null, '').optional(),
    config: Joi.object({
      issuer: Joi.string().uri().max(255).allow('').optional(),
      clientId: Joi.string().max(128).allow('').optional(),
      clientSecret: Joi.string().max(255).allow('').optional()
    }).optional()
  }),
  create: Joi.object({
    type: Joi.string().valid('keycloak').required(),
    displayName: Joi.string().max(100).optional()
  }),
  methodKey: Joi.object({
    key: Joi.string().pattern(/^(local|[a-z0-9-]{6,32})$/).required()
  }).unknown(true)
}

// 用户管理与 SSO 校验
const userManageSchemas = {
  ssoExchange: Joi.object({
    code: Joi.string().pattern(/^[A-Za-z0-9_-]{32,128}$/).required()
  }),
  // 后台仅允许编辑非关键资料（账号/角色/密码归 Keycloak 管理）
  adminUpdateUser: Joi.object({
    firstName: Joi.string().max(50).allow('', null).optional(),
    lastName: Joi.string().max(50).allow('', null).optional(),
    language: Joi.string().max(10).allow('', null).optional(),
    // 以下字段仅在「本地登录-创建账号」开启时可传（users.js 内检查开关后生效）
    email: Joi.string().email().max(100).optional(),
    role: Joi.string().valid('admin', 'editor', 'viewer').optional()
  }),
  createUser: Joi.object({
    // 允许邮箱作为用户名（含 @ . - _）
    username: Joi.string().pattern(/^[a-zA-Z0-9_@.-]+$/).min(3).max(50).required(),
    email: Joi.string().email().max(100).required(),
    password: Joi.string().min(6).max(100).required(),
    role: Joi.string().valid('admin', 'editor', 'viewer').default('editor'),
    firstName: Joi.string().max(50).allow('', null).optional(),
    lastName: Joi.string().max(50).allow('', null).optional()
  }),
  idParam: Joi.object({
    id: Joi.number().integer().positive().required()
  }).unknown(true),
  userListQuery: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    search: Joi.string().max(100).allow('', null).optional()
  }).unknown(true),
  userActivityQuery: Joi.object({
    limit: Joi.number().integer().min(1).max(200).default(50)
  }).unknown(true)
}

module.exports = {
  validate,
  validateLogin: validate(userSchemas.login),
  validateUpdateProfile: validate(userSchemas.updateProfile),
  validateSsoExchange: validate(userManageSchemas.ssoExchange),
  validateAdminUpdateUser: validate(userManageSchemas.adminUpdateUser),
  validateCreateUser: validate(userManageSchemas.createUser),
  validateIdParam: validate(userManageSchemas.idParam, 'params'),
  validateAuthMethodUpdate: validate(authMethodSchemas.update),
  validateAuthMethodCreate: validate(authMethodSchemas.create),
  validateAuthMethodKey: validate(authMethodSchemas.methodKey, 'params'),
  validateUserListQuery: validate(userManageSchemas.userListQuery, 'query'),
  validateUserActivityQuery: validate(userManageSchemas.userActivityQuery, 'query'),
  validateCreatePage: validate(pageSchemas.create),
  validateUpdatePage: validate(pageSchemas.update),
  validateUpdateSettings: validate(settingsSchemas.update),
  validatePagination: validate(querySchemas.pagination, 'query'),
  validateId: validate(Joi.object({
    id: Joi.number().integer().positive().required()
  }), 'params'),
  validateSlug: validate(Joi.object({
    slug: Joi.string().pattern(/^[a-z0-9_-]+$/).required()
  }), 'params'),
  validateEmailSettings: validate(notificationSchemas.emailSettings),
  validateTestEmail: validate(notificationSchemas.testEmail),
  validateContactSubmission: validate(notificationSchemas.contactSubmission),
  validateAdminMessagesQuery: validate(notificationSchemas.adminMessagesQuery, 'query'),
  validateMarkRead: validate(notificationSchemas.markRead),
  validateResendMessage: validate(notificationSchemas.resendMessage),
  validateCreateDoc: validate(docSchemas.create),
  validateUpdateDoc: validate(docSchemas.update),
  validateDocListQuery: validate(docSchemas.listQuery, 'query'),
  validateDocSlugPath: validate(docSchemas.slugPath, 'params'),
  validateCreateNews: validate(newsSchemas.create),
  validateUpdateNews: validate(newsSchemas.update)
}
