/** CloudFront 给所有响应加上的内容安全策略。前端的本地预览也使用它，提前发现被拦截的内容。 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  // 组件库会写入行内样式
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
