import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate, useParams } from '@tanstack/react-router';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState } from '@/components/ui/error-state';
import { retryOf } from '@/lib/query-error';
import { useWhoami } from '@/hooks/use-household';
import { DEFAULT_SETTINGS_TAB, SETTINGS_TABS } from '@/lib/settings-tabs';
import { PageHeader } from '@/components/ui/page-header';

/**
 * Layout for /household: the role-filtered tab strip plus the active tab's
 * route. The tab list comes from SETTINGS_TABS, so a contributed tab needs no
 * edit here (see `settings-tabs.ts`).
 */
export default function HouseholdPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab } = useParams({ strict: false });
  const whoamiQuery = useWhoami();
  const member = whoamiQuery.data?.data;
  const retry = retryOf(whoamiQuery);

  if (retry) {
    return (
      <div className="space-y-4">
        <PageHeader visuallyHidden title={t('nav.household')} />
        <ErrorState message={t('settings.loadError')} onRetry={retry} />
      </div>
    );
  }
  if (!member) {
    return (
      <div>
        <PageHeader visuallyHidden title={t('nav.household')} />
        <div className="text-sm text-ash">{t('common.loading')}</div>
      </div>
    );
  }

  const visible = SETTINGS_TABS.filter((entry) => entry.access(member).visible);

  return (
    <Tabs
      value={typeof tab === 'string' ? tab : DEFAULT_SETTINGS_TAB}
      onValueChange={(next) => navigate({ to: '/household/$tab', params: { tab: next } })}
      className="space-y-4"
    >
      <PageHeader visuallyHidden title={t('nav.household')} />
      <TabsList>
        {visible.map((entry) => (
          <TabsTrigger key={entry.id} value={entry.id}>{t(entry.labelKey)}</TabsTrigger>
        ))}
      </TabsList>
      <div className="mt-2"><Outlet /></div>
    </Tabs>
  );
}
