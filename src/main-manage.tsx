import { bootApp } from './boot'

void bootApp('manage', async (basename) => {
  const { createAppRouter } = await import('./app/router/manage-entry')
  return createAppRouter(basename)
})
