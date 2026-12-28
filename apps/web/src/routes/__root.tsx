import { createRootRoute, Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { primaryActionSize } from '@/components/primary-action-size';
import { buttonVariants } from '@/components/ui/button';

export const Route = createRootRoute({ component: Layout, notFoundComponent: NotFound });

function Layout() {
  const { t } = useTranslation();
  return (
    <>
      <title>{t('appName')}</title>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
        <Outlet />
      </main>
    </>
  );
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="text-4xl font-extrabold">{t('notFound.title')}</h1>
      <p>{t('notFound.description')}</p>
      <Link to="/" className={buttonVariants({ className: [primaryActionSize, 'sm:self-start'] })}>
        {t('notFound.backToHome')}
      </Link>
    </>
  );
}
