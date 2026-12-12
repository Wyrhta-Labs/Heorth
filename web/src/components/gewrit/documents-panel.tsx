import { useState } from 'react';
import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { SectionTitle, toneCard } from '@/components/ui/section-tone';
import { useFeatures } from '@/hooks/use-features';
import { useFormatters } from '@/hooks/use-formatters';
import { useElementDocuments } from '@/hooks/use-gewrit';
import { LINK_ROLES } from '@/lib/gewrit';
import { cn } from '@/lib/utils';
import type { GewritElement, GewritLink } from '@/lib/types';
import LinkDocumentDialog from './link-document-dialog';
import PreviewDialog from './preview-dialog';
import { useGewritError } from './use-gewrit-error';
import { EmptyState } from '@/components/ui/empty-state';
import { EntityList, ListRow } from '@/components/patterns/entity-list';

/** Gewrit's panel on an asset or place (ADR 0017). Renders nothing unless the
 *  deployment has Gewrit on. Write actions are not hidden by role — the server
 *  answers 403 and the member reads why (Ethel's convention). */
export default function DocumentsPanel({ element }: { element: GewritElement }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  const describe = useGewritError();
  const features = useFeatures();
  const enabled = features.data?.data.gewrit === true;
  const list = useElementDocuments(element, enabled);
  const [linkOpen, setLinkOpen] = useState(false);
  const [previewing, setPreviewing] = useState<GewritLink | null>(null);

  if (!enabled) return null;

  const links = list.data?.data ?? [];

  return (
    <Card className={toneCard('sage', 2)}>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <SectionTitle icon={FileText} tone="sage">{t('gewrit.title')}</SectionTitle>
        <Button type="button" size="sm" variant="outline" onClick={() => setLinkOpen(true)}>{t('gewrit.link')}</Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {list.isError && <p role="alert" className="text-xs text-warning">{describe(list.error)}</p>}
        {list.data?.meta.stale && (
          <p role="status" className="text-xs text-warning">
            {list.data.meta.staleReason === 'auth' ? t('gewrit.errors.PROVIDER_AUTH') : t('gewrit.stale')}
          </p>
        )}
        {list.isSuccess && links.length === 0 && <EmptyState compact title={t('gewrit.empty')} />}
        {LINK_ROLES.map((role) => {
          const group = links.filter((l) => l.role === role);
          if (group.length === 0) return null;
          return (
            <div key={role} className="space-y-1">
              <p className="text-xs font-medium uppercase text-muted">{t(`gewrit.roles.${role}`)}</p>
              <EntityList
                items={group}
                getKey={(l) => l.id}
                renderItem={(l) => (
                  <ListRow
                    className="rounded border-0 bg-transparent px-2 py-1"
                    onClick={() => setPreviewing(l)}
                    bodyClassName={cn(l.document.status === 'missing' && 'opacity-50')}
                    primary={<span className="font-medium">{l.document.title}</span>}
                    secondary={(
                      <>
                        {l.document.status === 'missing'
                          ? t('gewrit.missing')
                          : [l.document.documentType, l.document.correspondent, l.document.createdOn && formatDate(l.document.createdOn)].filter(Boolean).join(' · ')}
                        {l.note && <span className="block text-fg">{l.note}</span>}
                      </>
                    )}
                  />
                )}
              />
            </div>
          );
        })}
      </CardContent>
      <LinkDocumentDialog element={element} open={linkOpen} onClose={() => setLinkOpen(false)} />
      <PreviewDialog link={previewing} onClose={() => setPreviewing(null)} />
    </Card>
  );
}
