import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CatalogService } from '../catalog/catalog.service';
import { SettingsService } from '../settings/settings.service';
import { OrdersService } from '../orders/orders.service';
import { CreatePublicOrderDto } from '../orders/dto/create-public-order.dto';
import { InMemoryRateLimitService } from '../common/rate-limit/in-memory-rate-limit.service';

@Injectable()
export class PublicMenuService {
  private readonly logger = new Logger(PublicMenuService.name);
  private readonly maxOrders = 5;
  private readonly windowMs = 10 * 60 * 1000;
  private readonly maxProofUploads = 10;
  private readonly proofWindowMs = 10 * 60 * 1000;

  constructor(
    private settingsService: SettingsService,
    private catalogService: CatalogService,
    private ordersService: OrdersService,
    private rateLimit: InMemoryRateLimitService,
  ) {}

  async getPublicLink() {
    const settings = await this.settingsService.getSettings();
    if (!settings.publicMenuEnabled) {
      throw new NotFoundException('Menú no disponible');
    }
    return {
      name: settings.name,
      slug: settings.slug,
      logoUrl: settings.logoUrl,
      publicMenuEnabled: settings.publicMenuEnabled,
    };
  }

  async getPublicBranding() {
    return this.settingsService.getPublicBranding();
  }

  async getMenu(slug: string) {
    const settings = await this.assertMenuAvailable(slug);

    const catalog = await this.catalogService.getCatalog();

    return {
      restaurant: {
        name: settings.name,
        slug: settings.slug,
        phone: settings.phone,
        logoUrl: settings.logoUrl,
        qrImageUrl: settings.qrImageUrl,
        openTime: settings.publicMenuOpenTime,
        closeTime: settings.publicMenuCloseTime,
      },
      categories: catalog.categories,
    };
  }

  assertProofUploadRateLimit(clientIp: string) {
    this.rateLimit.assertWithinLimit(
      `public-proof:${clientIp}`,
      this.maxProofUploads,
      this.proofWindowMs,
      'Demasiadas subidas. Intenta de nuevo en unos minutos.',
    );
  }

  async assertMenuAvailable(slug: string) {
    const settings = await this.settingsService.getBySlug(slug);

    // #region agent log
    const availabilityMessage = settings
      ? this.settingsService.getMenuAvailabilityMessage(settings)
      : null;
    const debugPayload = {
      sessionId: '228918',
      runId: 'pre-fix',
      hypothesisId: settings ? (availabilityMessage ? 'B-E' : 'OK') : 'A',
      location: 'public-menu.service.ts:assertMenuAvailable',
      message: 'public menu availability check',
      data: {
        requestedSlug: slug,
        settingsFound: Boolean(settings),
        configuredSlug: settings?.slug ?? null,
        publicMenuEnabled: settings?.publicMenuEnabled ?? null,
        openTime: settings?.publicMenuOpenTime ?? null,
        closeTime: settings?.publicMenuCloseTime ?? null,
        rejectReason: !settings
          ? 'slug_not_found'
          : availabilityMessage ?? null,
      },
      timestamp: Date.now(),
    };
    this.logger.warn(
      `[debug-228918] ${JSON.stringify(debugPayload.data)}`,
    );
    fetch('http://127.0.0.1:7395/ingest/9852dbd0-8392-43f5-8cd2-28f242792116', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Debug-Session-Id': '228918',
      },
      body: JSON.stringify(debugPayload),
    }).catch(() => {});
    // #endregion

    if (!settings) {
      throw new NotFoundException('Menú no disponible');
    }

    const closedMessage = availabilityMessage;
    if (closedMessage) {
      throw new NotFoundException(closedMessage);
    }

    return settings;
  }

  async createOrder(slug: string, dto: CreatePublicOrderDto, clientIp: string) {
    await this.assertMenuAvailable(slug);

    this.rateLimit.assertWithinLimit(
      `public-order:${clientIp}`,
      this.maxOrders,
      this.windowMs,
      'Demasiados pedidos. Intenta de nuevo en unos minutos.',
    );

    return this.ordersService.createFromPublicMenu(dto);
  }

  trackOrder(token: string) {
    return this.ordersService.getPublicOrderTracking(token);
  }
}
