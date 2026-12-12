import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createRouter, createRoute, createRootRoute, RouterProvider, Outlet, redirect,
} from '@tanstack/react-router';
import { AuthProvider } from '@/hooks/use-auth';
import { I18nProvider } from '@/hooks/use-i18n';
import { TOKEN_KEY } from '@/api/client';
import '@/i18n';
import AppShell from '@/components/layout/app-shell';
import UpdateBanner from '@/components/pwa/update-banner';
import { rootFallbackOptions, routerFallbackOptions, StockNotFound } from '@/components/layout/route-fallback';
import LoginPage from '@/pages/login';
import DashboardPage from '@/pages/dashboard';
import CalendarPage from '@/pages/calendar';
import TasksPage from '@/pages/tasks';
import MealsPage from '@/pages/meals';
import FeohPage from '@/pages/feoh';
import HouseholdPage from '@/pages/household';
import SettingsTabPanel from '@/components/household/settings-tab-panel';
import { DEFAULT_SETTINGS_TAB } from '@/lib/settings-tabs';
import LibraryPage from '@/pages/library';
import EthelPage from '@/pages/ethel';
import WeorcPage from '@/pages/weorc';
import TodayPage from '@/pages/today';
import ShoppingPage from '@/pages/shopping';
import HearthPage from '@/pages/hearth';
import ProfilePage from '@/pages/profile';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

// UpdateBanner is mounted here (inside the router tree, at the root) rather
// than beside <RouterProvider> so it can read the current route (it needs
// router context to suppress itself on /hearth — see the component for why).
const rootRoute = createRootRoute({
  ...rootFallbackOptions,
  component: () => (
    <>
      <UpdateBanner />
      <Outlet />
    </>
  ),
});
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search['redirect'] === 'string' ? (search['redirect'] as string) : undefined,
  }),
  component: LoginPage,
});
const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth',
  beforeLoad: ({ location }) => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
  },
  component: AppShell,
});

// The Hearth wall is auth-gated like the app, but renders full-bleed OUTSIDE the
// AppShell chrome (no sidebar / mobile nav / top bar) — its own kiosk surface.
const hearthRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/hearth',
  beforeLoad: ({ location }) => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      throw redirect({ to: '/login', search: { redirect: location.href } });
    }
  },
  component: HearthPage,
});

// `?day=YYYY-MM-DD` focuses the start page on one day of its week strip.
const dashboardRoute = createRoute({
  getParentRoute: () => authRoute,
  path: '/',
  validateSearch: (search: Record<string, unknown>): { day?: string } => ({
    day: typeof search['day'] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search['day']) ? search['day'] : undefined,
  }),
  component: DashboardPage,
});
const calendarRoute = createRoute({ getParentRoute: () => authRoute, path: '/calendar', component: CalendarPage });
const tasksRoute = createRoute({ getParentRoute: () => authRoute, path: '/tasks', component: TasksPage });
const mealsRoute = createRoute({ getParentRoute: () => authRoute, path: '/meals', component: MealsPage });
const feohRoute = createRoute({ getParentRoute: () => authRoute, path: '/feoh', component: FeohPage });
// Household renders a PageHeader (the h1), so its not-found is the stock paragraph only.
const householdRoute = createRoute({
  getParentRoute: () => authRoute,
  path: '/household',
  component: HouseholdPage,
  notFoundComponent: StockNotFound,
});
// /household is a layout, not a leaf: it renders the tab strip plus the active
// tab's route. The index redirects so the URL always names a tab.
const householdIndexRoute = createRoute({
  getParentRoute: () => householdRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/household/$tab', params: { tab: DEFAULT_SETTINGS_TAB } });
  },
});
const householdTabRoute = createRoute({
  getParentRoute: () => householdRoute,
  path: '$tab',
  component: SettingsTabPanel,
});
const libraryRoute = createRoute({ getParentRoute: () => authRoute, path: '/library', component: LibraryPage });
const ethelRoute = createRoute({ getParentRoute: () => authRoute, path: '/ethel', component: EthelPage });
const weorcRoute = createRoute({ getParentRoute: () => authRoute, path: '/weorc', component: WeorcPage });
const todayRoute = createRoute({ getParentRoute: () => authRoute, path: '/today', component: TodayPage });
const shoppingRoute = createRoute({ getParentRoute: () => authRoute, path: '/shopping', component: ShoppingPage });
const profileRoute = createRoute({ getParentRoute: () => authRoute, path: '/profile', component: ProfilePage });

const routeTree = rootRoute.addChildren([
  loginRoute,
  hearthRoute,
  authRoute.addChildren([
    dashboardRoute, calendarRoute, tasksRoute, mealsRoute, feohRoute,
    householdRoute.addChildren([householdIndexRoute, householdTabRoute]),
    libraryRoute, ethelRoute, weorcRoute, todayRoute, shoppingRoute, profileRoute,
  ]),
]);

// Stock fallback output plus the route's one h1 (see route-fallback.tsx).
const router = createRouter({ routeTree, ...routerFallbackOptions });
declare module '@tanstack/react-router' {
  interface Register { router: typeof router; }
}

export default function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <RouterProvider router={router} />
        </I18nProvider>
      </QueryClientProvider>
    </AuthProvider>
  );
}
