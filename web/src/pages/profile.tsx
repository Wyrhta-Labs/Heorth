import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import ProviderCard from '@/components/profile/provider-card';
import ApiKeysPanel from '@/components/household/api-keys-panel';
import { CalendarSyncSettings } from '@/components/settings/calendar-sync-settings';
import { PROVIDERS } from '@/lib/providers';
import { useWhoami } from '@/hooks/use-household';
import { MAINTENANCE_ADMIN_HANDLE } from '@/lib/constants';
import { PageHeader } from '@/components/ui/page-header';

type KnownErrorCode =
  | 'M365_CONSENT_DENIED'
  | 'M365_CALLBACK_INVALID'
  | 'M365_STATE_INVALID'
  | 'M365_EXCHANGE_FAILED'
  | 'GOOGLE_CONSENT_DENIED'
  | 'GOOGLE_CALLBACK_INVALID'
  | 'GOOGLE_STATE_INVALID'
  | 'GOOGLE_EXCHANGE_FAILED'
  | 'GOOGLE_NO_REFRESH_TOKEN'
  | 'ADMIN_NOT_A_MEMBER';

const KNOWN_ERROR_CODES: readonly KnownErrorCode[] = [
  'M365_CONSENT_DENIED',
  'M365_CALLBACK_INVALID',
  'M365_STATE_INVALID',
  'M365_EXCHANGE_FAILED',
  'GOOGLE_CONSENT_DENIED',
  'GOOGLE_CALLBACK_INVALID',
  'GOOGLE_STATE_INVALID',
  'GOOGLE_EXCHANGE_FAILED',
  'GOOGLE_NO_REFRESH_TOKEN',
  'ADMIN_NOT_A_MEMBER',
];

function isKnownErrorCode(code: string): code is KnownErrorCode {
  return (KNOWN_ERROR_CODES as readonly string[]).includes(code);
}

export default function ProfilePage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const whoamiQuery = useWhoami();
  const isMaintenanceAdmin = whoamiQuery.data?.data.handle === MAINTENANCE_ADMIN_HANDLE;
  const role = whoamiQuery.data?.data.role;
  const canDesignate = role === 'admin' || role === 'adult';
  // Same gate as the API: children get no programmatic credential.
  const canMintKeys = role === 'admin' || role === 'adult';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const connectError = params.get('connectError');

    if (connected) {
      toast(t('connections.connected'), 'success');
    } else if (connectError) {
      toast(
        isKnownErrorCode(connectError)
          ? t(`connections.error.${connectError}`)
          : t('connections.error.unknown'),
        'error',
      );
    }

    if (connected || connectError) {
      params.delete('connected');
      params.delete('connectError');
      const search = params.toString();
      const url = `${window.location.pathname}${search ? `?${search}` : ''}`;
      window.history.replaceState({}, '', url);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <PageHeader title={t('connections.pageTitle')} />
      {isMaintenanceAdmin ? (
        <Card>
          <CardHeader className="flex flex-row items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-muted shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <CardTitle className="text-base">{t('connections.maintenanceAdmin.title')}</CardTitle>
              <CardDescription>{t('connections.maintenanceAdmin.description')}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-fg">{t('connections.maintenanceAdmin.hint')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {PROVIDERS.map((provider) => (
            <ProviderCard key={provider.id} provider={provider} />
          ))}
          <CalendarSyncSettings canDesignate={canDesignate} />
          {canMintKeys && (
            <Card>
              <CardHeader><CardTitle className="text-base">{t('settings.apiKeys.title')}</CardTitle></CardHeader>
              <CardContent><ApiKeysPanel /></CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
