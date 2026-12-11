import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
} from '@tanstack/react-router'
import { z } from 'zod'
import { WardListPage } from '@/features/ward/WardListPage'
import { AppShell } from './AppShell'

const rootRoute = createRootRoute({ component: AppShell })

const wardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: z.object({ q: z.string().optional(), risk: z.string().optional() }),
  component: WardListPage,
})

const patientRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/patients/$patientId',
  // The patient page brings in the chart library, so it loads on first visit only.
  component: lazyRouteComponent(() => import('@/features/patient/PatientPage'), 'PatientPage'),
})

const routeTree = rootRoute.addChildren([wardRoute, patientRoute])

/**
 * Hash history, because GitHub Pages cannot rewrite deep links to index.html.
 * Tests pass a memory history instead.
 */
export function createAppRouter(history: RouterHistory = createHashHistory()) {
  return createRouter({ routeTree, history, scrollRestoration: true })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
