import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ServiceStatus } from '@/features/health/service-status';

export const Route = createFileRoute('/')({ component: Home });

/** 临时的首页，只用来确认各部分能一起工作 */
function Home() {
  const { t } = useTranslation();
  return (
    <>
      <h1 className="text-4xl font-extrabold">{t('appName')}</h1>
      <ServiceStatus />
    </>
  );
}
