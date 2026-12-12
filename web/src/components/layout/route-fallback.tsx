import { Link, type ErrorComponentProps } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

/** The router's not-found screen: a titled page (one h1) with a way home. */
export function RouteNotFound() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <PageHeader title={t('common.notFoundTitle')} />
      <EmptyState
        title={t('common.notFoundHint')}
        action={<Link to="/" className="text-sm text-ember underline">{t('common.backHome')}</Link>}
      />
    </div>
  );
}

/** The router's error screen: a titled page (one h1) with a retry. */
export function RouteError({ reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-xl space-y-4 p-6">
      <PageHeader title={t('common.errorTitle')} />
      <ErrorState onRetry={reset} />
    </div>
  );
}
