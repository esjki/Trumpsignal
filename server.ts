import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getLiveMarketPrices } from './server/marketService.ts';
import {
  HISTORICAL_POLITICAL_TRADES,
  POLITICAL_DISCLOSURES,
  POLITICAL_PROFILES,
} from './server/politicalData.ts';
import { buildLiveSignals } from './server/signalEngine.ts';
import {
  closeCopiedTrade,
  copySignalTrade,
  getPortfolio,
  resetPortfolio,
  runAutoCopyBatch,
  updateAutoCopyRule,
  updateRiskSettings,
} from './server/portfolioStore.ts';
import {
  detectTelegramChatId,
  dispatchManualSignalAlert,
  getAlertDashboardState,
  recordGmailClientDispatch,
  runWatcherScan,
  startAlwaysOnWatcher,
  updateAlertConfig,
} from './server/alertService.ts';
import type { AlertConfig, AutoCopyRule, RiskSettings } from './src/types/trading.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const alertState = getAlertDashboardState();
    const lastMs = alertState.lastCheckAt ? Date.parse(alertState.lastCheckAt) : 0;
    const dueMs = Math.max(30, alertState.config.pollIntervalSec) * 1000;
    if (alertState.config.monitorEnabled && Date.now() - lastMs >= dueMs) {
      runWatcherScan(false).catch(() => {});
    }
    res.json({
      ok: true,
      watcherRunning: alertState.watcherRunning,
      lastCheckAt: alertState.lastCheckAt,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/dashboard', async (req: Request, res: Response) => {
    try {
      const force = req.query.refresh === '1';
      const market = await getLiveMarketPrices(force);
      const signals = buildLiveSignals(market.prices);
      const portfolio = getPortfolio();
      const alerts = getAlertDashboardState();

      res.json({
        prices: market.prices,
        updatedAt: market.updatedAt,
        liveSourcesOk: market.liveSourcesOk,
        profiles: POLITICAL_PROFILES,
        disclosures: POLITICAL_DISCLOSURES,
        historicalTrades: HISTORICAL_POLITICAL_TRADES,
        signals,
        portfolio,
        alerts,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'خطا در دریافت اطلاعات بازار',
      });
    }
  });

  app.post('/api/portfolio/copy', async (req: Request, res: Response) => {
    try {
      const { signalId, marginUsd, leverage, noteFa } = req.body as {
        signalId?: string;
        marginUsd?: number;
        leverage?: number;
        noteFa?: string;
      };

      if (!signalId || typeof marginUsd !== 'number' || typeof leverage !== 'number') {
        res.status(400).json({ error: 'پارامترهای معامله نامعتبر است.' });
        return;
      }

      const market = await getLiveMarketPrices(false);
      const signals = buildLiveSignals(market.prices);
      const signal = signals.find((s) => s.id === signalId);
      if (!signal) {
        res.status(404).json({ error: 'سیگنال انتخاب‌شده یافت نشد.' });
        return;
      }

      const { state, trade } = copySignalTrade(signal, marginUsd, leverage, noteFa);
      res.json({ portfolio: state, trade });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در ثبت کپی‌ترید',
      });
    }
  });

  app.post('/api/portfolio/close', async (req: Request, res: Response) => {
    try {
      const { tradeId } = req.body as { tradeId?: string };
      if (!tradeId) {
        res.status(400).json({ error: 'شناسه معامله الزامی است.' });
        return;
      }
      const market = await getLiveMarketPrices(false);
      const { state, trade } = closeCopiedTrade(tradeId, market.prices);
      res.json({ portfolio: state, trade });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در بستن معامله',
      });
    }
  });

  app.post('/api/portfolio/auto-copy-rule', (req: Request, res: Response) => {
    try {
      const rule = req.body as AutoCopyRule;
      if (!rule || !rule.profileId) {
        res.status(400).json({ error: 'قانون کپی خودکار نامعتبر است.' });
        return;
      }
      const portfolio = updateAutoCopyRule(rule);
      res.json({ portfolio });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در ذخیره قانون کپی خودکار',
      });
    }
  });

  app.post('/api/portfolio/run-auto-copy', async (_req: Request, res: Response) => {
    try {
      const market = await getLiveMarketPrices(false);
      const signals = buildLiveSignals(market.prices);
      const result = runAutoCopyBatch(signals);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'خطا در اجرای کپی خودکار',
      });
    }
  });

  app.post('/api/portfolio/risk-settings', (req: Request, res: Response) => {
    try {
      const settings = req.body as RiskSettings;
      const portfolio = updateRiskSettings(settings);
      res.json({ portfolio });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در به‌روزرسانی تنظیمات ریسک',
      });
    }
  });

  app.post('/api/portfolio/reset', (req: Request, res: Response) => {
    try {
      const { initialBalance } = (req.body ?? {}) as { initialBalance?: number };
      const portfolio = resetPortfolio(initialBalance ?? 10000);
      res.json({ portfolio });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در بازنشانی حساب',
      });
    }
  });

  app.post('/api/alerts/config', (req: Request, res: Response) => {
    try {
      const partial = (req.body ?? {}) as Partial<AlertConfig>;
      const alerts = updateAlertConfig(partial);
      res.json({ alerts });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات هشدار',
      });
    }
  });

  app.post('/api/alerts/scan', async (_req: Request, res: Response) => {
    try {
      const result = await runWatcherScan(true);
      res.json({ alerts: result.state, newAlertsCount: result.newAlertsCount });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'خطا در اسکن لحظه‌ای بازار',
      });
    }
  });

  app.post('/api/alerts/send', async (req: Request, res: Response) => {
    try {
      const { signalId } = (req.body ?? {}) as { signalId?: string };
      const result = await dispatchManualSignalAlert(signalId);
      res.json({ alerts: result.state, logItem: result.logItem });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در ارسال هشدار',
      });
    }
  });

  app.post('/api/alerts/telegram-detect', async (_req: Request, res: Response) => {
    try {
      const detected = await detectTelegramChatId();
      res.json(detected);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در شناسایی شناسه چت تلگرام',
      });
    }
  });

  app.post('/api/alerts/gmail-log', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        signalId?: string;
        recipientEmail?: string;
        titleFa?: string;
        messageFa?: string;
        symbol?: string;
        profileNameFa?: string;
        direction?: 'LONG' | 'SHORT';
        priceAtEvent?: number;
        decimals?: number;
        returnPct?: number;
      };
      if (!body.recipientEmail || !body.titleFa || !body.messageFa) {
        res.status(400).json({ error: 'اطلاعات گزارش ایمیل ناقص است.' });
        return;
      }
      const alerts = recordGmailClientDispatch({
        signalId: body.signalId,
        recipientEmail: body.recipientEmail,
        titleFa: body.titleFa,
        messageFa: body.messageFa,
        symbol: body.symbol,
        profileNameFa: body.profileNameFa,
        direction: body.direction,
        priceAtEvent: body.priceAtEvent,
        decimals: body.decimals,
        returnPct: body.returnPct,
      });
      res.json({ alerts });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'خطا در ثبت گزارش Gmail',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    startAlwaysOnWatcher();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
