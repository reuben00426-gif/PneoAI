> **Superseded for the current PneoFlow release:** This historical deployment guidance may contain outdated commands, URLs or integrations. Use `PNEOFLOW_RAILWAY_NETLIFY_RELEASE.md` for current supported setup.

# Frontend Production Configuration

## Environment Variables

Create `frontend/.env.production`:

```env
NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com
NEXT_PUBLIC_AUTH_SECRET=your-jwt-secret
NEXT_PUBLIC_APP_NAME=AutomationSaaS
```

## Production Build

```bash
cd frontend
npm run build
npm run start
```

## Deployment to Vercel

### Option 1: GitHub Integration (Recommended)

1. Push code to GitHub
2. Visit https://vercel.com/new
3. Select repository
4. Set environment variables:
   - `NEXT_PUBLIC_API_BASE_URL=https://api.yourdomain.com`
5. Deploy

Auto-deploys on push to main branch.

### Option 2: Vercel CLI

```bash
npm i -g vercel
cd frontend
vercel --prod
```

## Custom Domain Configuration

In Vercel dashboard:

1. Settings → Domains
2. Add custom domain `yourdomain.com`
3. Update DNS records with CNAME/A records shown
4. Wait for DNS propagation (up to 48 hours)

## Next.js Optimization Checklist

- [ ] Image optimization enabled (default)
- [ ] Static generation for marketing pages
- [ ] ISR (Incremental Static Regeneration) configured
- [ ] API routes optimized
- [ ] Environment variables not exposed in bundle
- [ ] Build size checked: `npm run build` shows size

## Performance Monitoring

Vercel provides:

- Core Web Vitals monitoring
- Lighthouse CI
- Usage analytics

Monitor in Vercel dashboard.

## Security Headers

Add to `next.config.js`:

```javascript
const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
];

module.exports = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};
```

## Error Handling

Frontend should handle:

- API errors gracefully
- Network timeouts
- Invalid tokens (redirect to login)
- Rate limiting (show message to user)

All errors should be logged but NOT expose internal details to users.
