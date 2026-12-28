import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import type { i18n as I18n } from 'i18next';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { PageError } from './components/page-error';
import { routeTree } from './routeTree.gen';

const createAppRouter = (history?: RouterHistory) =>
  createRouter({ routeTree, defaultErrorComponent: PageError, ...(history && { history }) });

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

/** history 只在测试中指定；默认使用浏览器的网址 */
export function App({ i18n, history }: { i18n: I18n; history?: RouterHistory }) {
  const [router] = useState(() => createAppRouter(history));
  const [queryClient] = useState(() => new QueryClient());
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nextProvider>
  );
}
