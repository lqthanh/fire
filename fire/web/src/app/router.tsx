import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  stripSearchParams,
  type RouterHistory,
} from '@tanstack/react-router';
import { AddressesPage } from '../features/addresses/addresses-page';
import { addressesSearchSchema } from '../features/addresses/addresses-search';
import { RuleCreatePage } from '../features/rules/rule-create-page';
import { RuleDetailPage } from '../features/rules/rule-detail-page';
import { RuleEditPage } from '../features/rules/rule-edit-page';
import { RulesPage } from '../features/rules/rules-page';
import { rulesSearchSchema } from '../features/rules/rules-search';
import { AppLayout } from './app-layout';
import { NotFound, RouteError } from './route-errors';

interface RouterContext {
  queryClient: QueryClient;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: AppLayout,
  notFoundComponent: NotFound,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/rules' });
  },
});

const rulesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/rules',
  validateSearch: rulesSearchSchema,
  // Default paging stays out of the URL.
  search: { middlewares: [stripSearchParams({ page: 1, limit: 20 })] },
  component: function RulesRoute() {
    return <RulesPage search={rulesRoute.useSearch()} />;
  },
});

const ruleNewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/rules/new',
  component: RuleCreatePage,
});

const ruleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/rules/$ruleId',
  component: function RuleRoute() {
    const { ruleId } = ruleRoute.useParams();
    return <RuleDetailPage key={ruleId} ruleId={ruleId} />;
  },
});

const ruleEditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/rules/$ruleId/edit',
  component: function RuleEditRoute() {
    const { ruleId } = ruleEditRoute.useParams();
    return <RuleEditPage key={ruleId} ruleId={ruleId} />;
  },
});

const addressesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/addresses',
  validateSearch: addressesSearchSchema,
  search: { middlewares: [stripSearchParams({ page: 1, limit: 20 })] },
  component: function AddressesRoute() {
    return <AddressesPage search={addressesRoute.useSearch()} />;
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  rulesRoute,
  ruleNewRoute,
  ruleRoute,
  ruleEditRoute,
  addressesRoute,
]);

/** The app's router; tests pass a memory history. */
export function createAppRouter(
  queryClient: QueryClient,
  history?: RouterHistory,
) {
  return createRouter({
    routeTree,
    history,
    context: { queryClient },
    defaultErrorComponent: RouteError,
    defaultPreload: 'intent',
    scrollRestoration: true,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
