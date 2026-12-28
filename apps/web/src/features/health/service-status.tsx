import { useQuery } from '@tanstack/react-query';
import { CircleAlertIcon, CircleCheckIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getHealth } from '@/api/client';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty';
import { primaryActionSize } from '@/components/primary-action-size';
import { Skeleton } from '@/components/ui/skeleton';

/** 确认 API 是否正常 */
export function ServiceStatus() {
  const { t } = useTranslation(['home', 'common']);
  const { isPending, isError, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    // 页面上有重试按钮，出错时立即告知
    retry: false,
  });

  if (isPending) {
    return (
      <div role="status" aria-busy="true">
        <span className="sr-only">{t('health.checking')}</span>
        <Skeleton className="h-6 w-40" />
      </div>
    );
  }

  if (isError) {
    return (
      <Empty role="alert">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleAlertIcon aria-hidden className="text-destructive" />
          </EmptyMedia>
          <EmptyTitle>{t('health.unavailable.title')}</EmptyTitle>
          <EmptyDescription>{t('health.unavailable.description')}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button className={primaryActionSize} onClick={() => void refetch()}>
            {t('common:retry')}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <p role="status" className="flex items-center gap-2">
      <CircleCheckIcon aria-hidden className="size-5 text-success" />
      {t('health.ok')}
    </p>
  );
}
