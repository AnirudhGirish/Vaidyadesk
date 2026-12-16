# nextjs
- When adding hover effects (onMouseEnter/onMouseLeave) to navigation elements in Next.js 16, wrap `<Link>` components in `<span>` elements that carry the event handlers instead of passing them directly to `<Link>`, since `<Link>` is a Server Component that rejects event handler props. Confidence: 0.70
- In Next.js 16, the middleware file is called `proxy.ts`, not `middleware.ts`. Confidence: 0.75
