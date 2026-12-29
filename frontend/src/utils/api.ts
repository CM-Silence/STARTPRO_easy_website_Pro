import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios'
import toast from 'react-hot-toast'
import { ApiResponse, PaginatedResponse, PageContent, Doc, News, NewsFormData } from '@/types'

const ACCESS_TOKEN_KEY = 'access_token'
let accessToken: string | null = null
// 隐私模式和部分内嵌浏览器读取 localStorage 本身就会抛错，不能阻止公共页面启动。
if (typeof window !== 'undefined') {
  try {
    accessToken = window.localStorage.getItem(ACCESS_TOKEN_KEY)
  } catch { /* 存储被禁用，仅在内存中维护会话 */ }
}

export const setAccessToken = (token: string | null) => {
  accessToken = token
  if (typeof window === 'undefined') return
  try {
    if (token) window.localStorage.setItem(ACCESS_TOKEN_KEY, token)
    else window.localStorage.removeItem(ACCESS_TOKEN_KEY)
  } catch { /* 仍可使用本次会话 */ }
}

export const getAccessToken = () => accessToken

export const clearAccessToken = () => setAccessToken(null)

class ApiClient {
  private client: AxiosInstance
  private refreshing: Promise<ApiResponse<{ token: string }>> | null = null

  constructor() {
    // 检查是否在浏览器环境中
    const isBrowser = typeof window !== 'undefined'
    
    this.client = axios.create({
      baseURL: isBrowser 
        ? '/api'  // 浏览器中使用相对路径，通过Next.js代理
        : process.env.NODE_ENV === 'production' 
          ? 'https://your-domain.com/api' 
          : 'http://localhost:3001/api', // 服务器端直接访问后端
      timeout: 60000,
      withCredentials: true, // 允许携带凭证
    })

    // 请求拦截器
    this.client.interceptors.request.use(
      (config) => {
        const token = getAccessToken()
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
        return config
      },
      (error) => {
        return Promise.reject(error)
      }
    )

    // 响应拦截器（401 时尝试 refresh）
    this.client.interceptors.response.use(
      (response: AxiosResponse<ApiResponse>) => {
        return response
      },
      async (error) => {
        const status = error.response?.status
        const originalRequest = error.config as (AxiosRequestConfig & { _retry?: boolean; url?: string })
        const url = typeof originalRequest?.url === 'string' ? originalRequest.url : ''
        const isAuthEndpoint =
          url.includes('/auth/login') ||
          url.includes('/auth/refresh') ||
          url.includes('/auth/sso-exchange')
        const suppressAuthToasts = isAuthEndpoint && status === 401

        if (status === 401 && typeof window !== 'undefined' && !isAuthEndpoint && !originalRequest._retry) {
          originalRequest._retry = true
          try {
            const { data } = await this.refreshSession()
            originalRequest.headers = {
              ...(originalRequest.headers || {}),
              Authorization: `Bearer ${data!.token}`
            }
            return this.client(originalRequest)
          } catch {
            clearAccessToken()
            window.location.href = '/admin/login'
            return Promise.reject(error)
          }
        }

        const message = error.response?.data?.message || '请求失败，请稍后重试'
        if (typeof window !== 'undefined' && !suppressAuthToasts) toast.error(message)
        return Promise.reject(error)
      }
    )
  }

  refreshSession(): Promise<ApiResponse<{ token: string }>> {
    if (this.refreshing) return this.refreshing
    const rotate = async () => {
      const result = await this.post<{ token: string }>('/auth/refresh')
      if (!result.data?.token) throw new Error('Missing refreshed token')
      setAccessToken(result.data.token)
      return result
    }
    // All same-origin tabs share the refresh cookie. Wait for the previous
    // response to install its rotated cookie before issuing another request.
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    const request = locks ? locks.request('pailink-session-refresh', rotate) : rotate()
    this.refreshing = Promise.resolve(request).finally(() => { this.refreshing = null })
    return this.refreshing
  }

  async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    const response = await this.client.get(url, config)
    return response.data
  }

  async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    const response = await this.client.post(url, data, config)
    return response.data
  }

  async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    const response = await this.client.put(url, data, config)
    return response.data
  }

  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<ApiResponse<T>> {
    const response = await this.client.delete(url, config)
    return response.data
  }

  async upload(url: string, file: File, onProgress?: (progress: number) => void, extraData?: Record<string, any>): Promise<ApiResponse> {
    const formData = new FormData()

    // 添加额外数据 first
    if (extraData) {
      Object.keys(extraData).forEach(key => {
        formData.append(key, extraData[key])
      })
    }

    // 然后添加文件
    formData.append('file', file)

    const response = await this.client.post(url, formData, {
      timeout: 300000, // 5分钟超时，大文件上传需要更长时间
      // 不设置 Content-Type，让浏览器自动设置 multipart/form-data 及边界
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total)
          onProgress(progress)
        }
      },
    })

    return response.data
  }
}

export const api = new ApiClient()

// API方法
export interface PendingSsoLink {
  code: string
  methodName: string
  preferredUsername: string
  email: string
}

export const authApi = {
  login: (credentials: { username: string; password: string; linkCode?: string }) =>
    api.post('/auth/login', credentials),

  logout: () => api.post('/auth/logout'),

  refresh: () => api.refreshSession(),

  getProfile: () => api.get('/auth/profile'),

  updateProfile: (data: any) => api.put('/auth/profile', data),

  checkAuth: () => api.get('/auth/check'),

  // 登录方法（登录页用，公开：仅返回已启用且配置完整的方法）
  getMethods: () => api.get('/auth/keycloak/methods'),
  pendingLink: () => api.get<PendingSsoLink | null>('/auth/keycloak/pending-link'),

  // Keycloak SSO：一次性 code 换取本地会话
  ssoExchange: (code: string) => api.post('/auth/sso-exchange', { code }),
}

export const pagesApi = {
  getAll: (params?: { page?: number; limit?: number; search?: string; category?: string; lang?: string; tagIds?: any }): Promise<PaginatedResponse<PageContent>> =>
    api.get('/pages', { params }) as Promise<PaginatedResponse<PageContent>>,

  getById: (id: string) => api.get(`/pages/${id}`),

  getComponents: (id: string) => api.get(`/pages/${id}/components`),

  getBySlug: (slug: string, lang?: string) => api.get(`/pages/slug/${slug}`, { params: { lang } }),

  create: (data: any) => api.post('/pages', data),

  update: (id: string, data: any) => api.put(`/pages/${id}`, data),

  delete: (id: string) => api.delete(`/pages/${id}`),
}

export const navigationApi = {
  getAll: (lang?: string) => api.get('/navigation', { params: { lang } }),

  getAdmin: (lang?: string) => api.get('/navigation/admin', { params: { lang } }),

  getById: (id: string) => api.get(`/navigation/${id}`),

  create: (data: any) => api.post('/navigation', data),

  update: (id: string, data: any) => api.put(`/navigation/${id}`, data),

  delete: (id: string) => api.delete(`/navigation/${id}`),

  updateSort: (items: { id: string; sort_order: number }[]) =>
    api.put('/navigation/batch/sort', { items }),
}

export const settingsApi = {
  get: (lang?: string, withSync?: boolean) => api.get('/settings', { params: { lang, withSync: withSync ? '1' : undefined } }),

  update: (data: any) => api.put('/settings', data),

  // 按单个 key 保存（走 /settings/:key，不受批量校验影响）
  setByKey: (key: string, value: any, lang?: string) => api.put(`/settings/${key}`, { value, lang }),
}

export const languagesApi = {
  getAll: () => api.get('/languages'),
  getEnabled: () => api.get('/languages/enabled'),
  create: (data: any) => api.post('/languages', data),
  update: (id: string | number, data: any) => api.put(`/languages/${id}`, data),
  delete: (id: string | number) => api.delete(`/languages/${id}`),
}

export const statsApi = {
  getDashboard: () => api.get('/stats/dashboard'),

  getAnalytics: (params?: { range?: string }) => api.get('/stats/analytics', { params }),

  getUserStats: () => api.get('/stats/users'),

  getSystemStats: () => api.get('/stats/system'),
}

export const notificationsApi = {
  getEmailSettings: () => api.get('/notifications/email'),
  updateEmailSettings: (data: any) => api.put('/notifications/email', data),
  sendTestEmail: (data: any) => api.post('/notifications/email/test', data),
  getMessages: (params?: any) => api.get('/notifications/messages', { params }),
  getMessage: (id: string | number) => api.get(`/notifications/messages/${id}`),
  markMessageRead: (id: string | number, status: 'new' | 'read') => api.put(`/notifications/messages/${id}/read`, { status }),
  deleteMessage: (id: string | number) => api.delete(`/notifications/messages/${id}`),
  resendMessage: (id: string | number) => api.post(`/notifications/messages/${id}/resend`)
}

export const uploadApi = {
  image: (file: File, onProgress?: (progress: number) => void, folder?: string) =>
    api.upload('/upload/image', file, onProgress, folder ? { folder } : undefined),

  file: (file: File, onProgress?: (progress: number) => void, folder?: string) =>
    api.upload('/upload/file', file, onProgress, folder ? { folder } : undefined),

  getFiles: (params?: { type?: string; folder?: string; page?: number; limit?: number; search?: string }) =>
    api.get('/upload/files', { params }),

  getFolders: () => api.get('/upload/folders'),

  getPreferences: () => api.get('/upload/preferences'),
  updatePreferences: (data: { image_compress_enabled: boolean; image_compress_level: 'light' | 'medium' | 'heavy' }) =>
    api.put('/upload/preferences', data),

  deleteFile: (fileId: string, folder?: string) =>
    api.delete(`/upload/file/${fileId}`, {
      params: folder ? { folder } : undefined
    }),

  renameFile: (filename: string, newFilename: string, type: string = 'images', folder?: string) =>
    api.put('/upload/file/rename', { filename, newFilename, type, folder }),

  batchDeleteFiles: (filenames: string[], type: string = 'images', folder?: string) =>
    api.delete('/upload/files/batch', { data: { filenames, type, folder } }),

  createFolder: (name: string, parentPath?: string) =>
    api.post('/upload/folder', { name, parentPath }),

  renameFolder: (folderPath: string, newFolderName: string) =>
    api.put('/upload/folder/rename', { folderPath, newFolderName }),

  deleteFolder: (folderPath: string) =>
    api.delete('/upload/folder', {
      params: { folderPath }
    }),

  copyFile: (sourceFilename: string, targetFilename: string, sourceFolder?: string, targetFolder?: string) =>
    api.post('/upload/file/copy', { sourceFilename, targetFilename, sourceFolder, targetFolder }),

  copyFolder: (sourceFolderPath: string, targetFolderName: string, targetParentPath?: string) =>
    api.post('/upload/folder/copy', { sourceFolderPath, targetFolderName, targetParentPath }),

  moveFile: (sourceFilename: string, targetFilename: string, sourceFolder?: string, targetFolder?: string) =>
    api.post('/upload/file/move', { sourceFilename, targetFilename, sourceFolder, targetFolder }),

  moveFolder: (sourceFolderPath: string, targetFolderName: string, targetParentPath?: string) =>
    api.post('/upload/folder/move', { sourceFolderPath, targetFolderName, targetParentPath }),
}

export const tagsApi = {
  getAll: async () => {
    const response = await api.get('/tags')
    return response
  },

  create: async (data: { name: string; slug: string; description?: string }) => {
    const response = await api.post('/tags', data)
    return response
  },

  update: async (id: string, data: { name: string; slug: string; description?: string }) => {
    const response = await api.put(`/tags/${id}`, data)
    return response
  },

  delete: async (id: string) => {
    const response = await api.delete(`/tags/${id}`)
    return response
  },

  getPageTags: async (pageId: string) => {
    const response = await api.get(`/tags/page/${pageId}`)
    return response
  },

  setPageTags: async (pageId: string, tagIds: string[]) => {
    const response = await api.post(`/tags/page/${pageId}`, { tagIds })
    return response
  }
}

// 后台用户管理行（账号/角色/密码由 Keycloak 管理，本地只读展示）
export interface AdminUserRow {
  id: number
  username: string
  email: string | null
  first_name: string | null
  last_name: string | null
  role: 'admin' | 'editor' | 'viewer'
  auth_provider: 'local' | 'keycloak'
  language: string | null
  created_at: string
  last_login: string | null
}

// 用户活动日志行
export interface UserActivityRow {
  id: number
  action: string
  resource_type: string | null
  resource_id: string | null
  description: string | null
  ip_address: string | null
  created_at: string
}

export const usersApi = {
  list: (params?: { page?: number; limit?: number; search?: string }) =>
    api.get('/users', { params }) as Promise<PaginatedResponse<AdminUserRow> & { canManage?: boolean }>,

  create: (data: { username: string; email: string; password: string; role: string; firstName?: string; lastName?: string }) =>
    api.post('/users', data),

  update: (id: number | string, data: { firstName?: string; lastName?: string; language?: string; email?: string; role?: string }) =>
    api.put(`/users/${id}`, data),

  delete: (id: number | string) =>
    api.delete(`/users/${id}`),

  activity: (id: number | string, params?: { limit?: number }) =>
    api.get(`/users/${id}/activity`, { params }),
}

// 登录方法管理（admin；Wiki.js 风格，方法实例存数据库）
export interface AuthMethodConfig {
  issuer: string
  clientId: string
  clientSecret: string
}

export interface AuthMethodRow {
  key: string
  type: 'local' | 'keycloak'
  displayName: string
  isEnabled: boolean
  sortOrder: number
  autoCreate: boolean
  autoCreateRole: 'admin' | 'editor' | 'viewer' | null
  config: AuthMethodConfig
  configured: boolean
}

export const authMethodsApi = {
  list: () => api.get('/auth-methods') as Promise<ApiResponse<AuthMethodRow[]>>,

  create: (data: { type: 'keycloak'; displayName?: string }) =>
    api.post('/auth-methods', data),

  update: (key: string, data: { displayName?: string; isEnabled?: boolean; sortOrder?: number; autoCreate?: boolean; autoCreateRole?: string | null; config?: Partial<AuthMethodConfig> }) =>
    api.put(`/auth-methods/${key}`, data),

  delete: (key: string) => api.delete(`/auth-methods/${key}`),
}

export const aiApi = {
  getSettings: () => api.get('/ai/settings'),
  updateSettings: (data: any) => api.put('/ai/settings', data),
  testSettings: (profileId?: number | string) => api.post('/ai/settings/test', profileId ? { profileId } : {}),

  listProfiles: () => api.get('/ai/settings/profiles'),
  createProfile: (data: any) => api.post('/ai/settings/profiles', data),
  updateProfile: (id: number | string, data: any) => api.put(`/ai/settings/profiles/${id}`, data),
  deleteProfile: (id: number | string) => api.delete(`/ai/settings/profiles/${id}`),
  setDefaultProfile: (id: number | string) => api.put(`/ai/settings/default/${id}`),

  listTemplates: () => api.get('/ai/templates'),
  createTemplate: (data: any) => api.post('/ai/templates', data),
  updateTemplate: (id: number | string, data: any) => api.put(`/ai/templates/${id}`, data),
  deleteTemplate: (id: number | string) => api.delete(`/ai/templates/${id}`),

  generate: (data: any) => api.post('/ai/generate', data),
  sync: (data: { type: string; ids: (string | number)[]; targetLangs: string[] }) => api.post('/ai/sync', data, { timeout: 600000 }),
  syncSettings: (data: { targetLangs: string[] }) => api.post('/ai/sync-settings', data, { timeout: 600000 }),

  listGlossary: () => api.get('/ai/glossary'),
  createGlossary: (data: any) => api.post('/ai/glossary', data),
  updateGlossary: (id: number | string, data: any) => api.put(`/ai/glossary/${id}`, data),
  deleteGlossary: (id: number | string) => api.delete(`/ai/glossary/${id}`),
}

export const docsApi = {
  getTree: (lang?: string) => api.get('/docs/tree', { params: { lang } }),
  list: (params?: { page?: number; limit?: number; search?: string; status?: 'draft' | 'published'; parent_id?: number | null; lang?: string }) =>
    api.get('/docs/list', { params }) as Promise<PaginatedResponse<Doc>>,
  getBySlug: (slugPath: string, lang?: string) => api.get(`/docs/${slugPath}`, { params: { lang } }),
  getById: (id: string | number) => api.get(`/docs/id/${id}`),
  create: (data: any) => api.post('/docs', data),
  update: (id: string | number, data: any) => api.put(`/docs/${id}`, data),
  delete: (id: string | number) => api.delete(`/docs/${id}`)
}

export const newsApi = {
  list: (params?: { page?: number; limit?: number; search?: string; published?: boolean; sort?: 'created' | 'date_asc' | 'date_desc'; lang?: string }) =>
    api.get('/news', { params }) as Promise<PaginatedResponse<News>>,
  latest: (params?: { limit?: number; pinFirst?: boolean; lang?: string }) =>
    api.get('/news/latest', { params }),
  index: (params?: { page?: number; limit?: number; search?: string; skip?: number; lang?: string }) =>
    api.get('/news/index', { params }) as Promise<PaginatedResponse<News>>,
  batch: (ids: (string | number)[], lang?: string) => api.get('/news/batch', { params: { ids: ids.join(','), lang } }),
  getById: (id: string | number) => api.get(`/news/id/${id}`),
  getFeatured: (lang?: string) => api.get('/news/latest', { params: { limit: 3, pinFirst: true, lang } }),
  create: (data: NewsFormData) => api.post('/news', data),
  update: (id: string | number, data: NewsFormData) => api.put(`/news/${id}`, data),
  delete: (id: string | number) => api.delete(`/news/${id}`)
}
