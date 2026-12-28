import { useLocation } from '@tanstack/react-router';
import { CircleAlertIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { primaryActionSize } from './primary-action-size';
import { buttonVariants } from './ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from './ui/empty';

/**
 * 页面显示失败时的提示。
 * 用普通链接重新请求整个页面，因为发布新版本后，旧页面需要的文件可能已经不存在。
 * 网址不含 #，否则浏览器只在页内跳转。
 */
export function PageError() {
  const { t } = useTranslation();
  const href = useLocation({ select: ({ pathname, searchStr }) => pathname + searchStr });
  return (
    <Empty role="alert">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CircleAlertIcon aria-hidden className="text-destructive" />
        </EmptyMedia>
        <EmptyTitle>{t('pageError.title')}</EmptyTitle>
        <EmptyDescription>{t('pageError.description')}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <a href={href} className={buttonVariants({ className: primaryActionSize })}>
          {t('pageError.reload')}
        </a>
      </EmptyContent>
    </Empty>
  );
}
