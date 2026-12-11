import { bootApp } from './boot'

void bootApp('apply', async (basename) => {
  const { createAppRouter } = await import('./app/router/apply-entry')
  return createAppRouter(basename)
})
