import { redirect } from 'next/navigation';
import { getApiUrl } from '@/lib/api-url';
import { Card } from '@/components/ui/Card';

export const dynamic = 'force-dynamic';

async function getMenuSlug(): Promise<string | null> {
  const apiUrl = getApiUrl();
  const linkUrl = `${apiUrl}/public/menu/link`;
  try {
    const res = await fetch(linkUrl, {
      cache: 'no-store',
    });
    // #region agent log
    fetch('http://127.0.0.1:7395/ingest/9852dbd0-8392-43f5-8cd2-28f242792116', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Debug-Session-Id': '228918',
      },
      body: JSON.stringify({
        sessionId: '228918',
        runId: 'pre-fix',
        hypothesisId: res.ok ? 'OK' : 'D-E',
        location: 'menu/page.tsx:getMenuSlug',
        message: 'server menu link fetch',
        data: { apiUrl, linkUrl, status: res.status, ok: res.ok },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    if (!res.ok) return null;
    const data = (await res.json()) as { slug?: string };
    return data.slug ?? null;
  } catch {
    // #region agent log
    fetch('http://127.0.0.1:7395/ingest/9852dbd0-8392-43f5-8cd2-28f242792116', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Debug-Session-Id': '228918',
      },
      body: JSON.stringify({
        sessionId: '228918',
        runId: 'pre-fix',
        hypothesisId: 'C-D',
        location: 'menu/page.tsx:getMenuSlug',
        message: 'server menu link fetch failed',
        data: { apiUrl, linkUrl },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
    // #endregion
    return null;
  }
}

export default async function MenuIndexPage() {
  const slug = await getMenuSlug();

  if (slug) {
    redirect(`/menu/${slug}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="text-center max-w-sm w-full" padding="lg">
        <h1 className="text-xl font-extrabold text-foreground mb-2 tracking-tight">
          Menú no disponible
        </h1>
        <p className="text-text-secondary text-sm leading-relaxed">
          El menú público está desactivado o no está configurado. La jefa puede
          activarlo en Configuración.
        </p>
      </Card>
    </div>
  );
}
